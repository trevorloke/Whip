// The builder's engine (owner, 7 Dec: a simpler, fun biography; the biography written from the selections and still
// the player's; offices held with dates, places and banners): the sheet from the answers, a possible life with gentle
// fixes, the composer and the player's edits, and what a record does at the start.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld } from './_helpers.js';
import { finalize } from '../../engine/creation.js';
import { makeRng } from '../../engine/rng.js';
import { ATTRS } from '../../engine/rules/creation.js';
import { OFFICES, PLACES, PREMIERS, PROV_PARTIES, BANNERS, PROV_ORDER, KNOWN_FOR } from '../../engine/rules/offices.js';
import { blankLife, lifeToChoices, attrsFromLife, lifeErrors, tuneMove, cleanTune, POSITION_CARDS, TRADES, TEMPERS, FLAWS, COLOURS, JOB, wantCards, tradeCards } from '../../engine/life.js';
import { newEntry, checkRecord, applyFix, stature, styleAs, titleOf, neighbours, recordEffects, bannersFor, governmentIn, recordLines, bannerMismatch, presentOffice } from '../../engine/record.js';
import { compose, syncBio, editBio, bioText, bioPending, resolvePending } from '../../engine/biography.js';
import { newGame, loadGame } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { game } from './_helpers.js';

const riding = (w, re) => w.ridings.find((r) => re.test(r.name));
function base(w, over = {}) {
  return { name: 'Walter Dyck', position: 'mp', party: 'PC', ridingId: riding(w, /Brandon/).id, life: { ...blankLife(11), styled: 'mr', born: 1921, homeProv: 'MB', hometown: 'Brandon', ...(over.life || {}) }, record: [], ...Object.fromEntries(Object.entries(over).filter(([k]) => k !== 'life')) };
}
/** A random but complete set of answers for a position. */
function randomLife(w, rng, position) {
  const prov = rng.pick(PROV_ORDER.slice(0, 10));
  const party = rng.pick(['PC', 'LIB', 'NDP', 'SC']);
  const own = w.ridings.filter((r) => r.winner1979 === party && !r.locked);
  const c = { name: `${rng.pick(['Ruth', 'Gordon', 'Hélène', 'Stanley'])} ${rng.pick(['Halvorson', 'MacLellan', 'Beaudry', 'Kowalchuk', 'Reid'])}`, position, party: position === 'media' ? null : party, outlet: position === 'media' ? 'O-globe' : null,
    ridingId: position === 'mp' ? rng.pick(own).id : null, ridingDeferred: position !== 'mp', record: [],
    life: { ...blankLife(rng.int(1, 1e6)), styled: rng.pick(['mr', 'mrs', 'miss', 'ms']), born: rng.int(1915, 1950), homeProv: prov, hometown: rng.pick(PLACES[prov]).name, trade: rng.pick(Object.keys(TRADES)), temper: rng.shuffle(Object.keys(TEMPERS).filter((k) => !(TEMPERS[k].not || []).includes(position))).slice(0, 2),
      flaw: rng.chance(0.5) ? rng.pick(Object.keys(FLAWS)) : null, second: rng.int(0, 3), colour: rng.chance(0.5) ? rng.pick(Object.keys(COLOURS)) : null, want: rng.pick(wantCards(position, party)).id, job: JOB[position] ? rng.pick(Object.keys(JOB[position].opts)) : null } };
  const n = rng.int(0, 3);
  for (let i = 0; i < n; i++) c.record.push(newEntry(w, c, rng.pick(Object.keys(OFFICES).filter((k) => k !== 'other' && !c.record.some((e) => e.kind === k)))));
  // take the first fix offered until the life is possible (what a player tapping the suggestions would do)
  for (let guard = 0; guard < 30; guard++) { const chk = checkRecord(w, c); if (chk.ok) break; const f = chk.issues.find((i) => i.fixes.length)?.fixes[0]; if (!f) { c.record.pop(); continue; } applyFix(c, f); }
  return c;
}

test('every path gives the same number of attribute steps: no arithmetic, and no answer is simply better', async () => {
  const w = await getWorld();
  const rng = makeRng(77);
  const totals = new Set();
  for (let i = 0; i < 300; i++) {
    const c = randomLife(w, rng, rng.pick(Object.keys(POSITION_CARDS)));
    c.record = [];
    if (rng.chance(0.3)) c.life.trade = null;
    if (rng.chance(0.3)) c.life.temper = [];
    c.life.flaw = null;
    const { attrs, total } = attrsFromLife(w, c);
    totals.add(total);
    for (const a of ATTRS) assert.ok(attrs[a] >= 2 && attrs[a] <= 9, `${a} ${attrs[a]} in range`);
  }
  assert.deepEqual([...totals], [38], 'a newcomer always has 38 steps, whatever was answered or left open');
  // a record trades raw ability for standing: a long one has fewer steps than a fresh face, never more
  const c = base(w);
  const fresh = attrsFromLife(w, c).total;
  c.record.push(Object.assign(newEntry(w, c, 'premier'), { prov: 'MB', from: 1969, to: 1977, banner: 'NDP' }));
  assert.ok(stature(c.record) >= 45);
  assert.equal(attrsFromLife(w, c).total, fresh - 3, 'a former premier has spent three steps on the office');
  const fx = recordEffects(w, c);
  assert.equal(fx.level, 3); assert.ok(fx.prov.MB >= 30); assert.ok(fx.files.constitution >= 30); assert.ok(fx.fx['leader.liability'] > 0, 'and is watched');
  assert.match(fx.style, /former Premier of Manitoba/);
});

test('fine-tuning moves at most three steps, never makes one, and keeps every attribute within its limits', async () => {
  const w = await getWorld();
  const c = base(w, { life: { trade: 'lawyer', temper: ['hall', 'brief'] } });
  const before = attrsFromLife(w, c);
  let t = tuneMove(w, c, 'media', 'oratory'); assert.ok(t); c.life.tune = t;
  t = tuneMove(w, c, 'media', 'oratory'); assert.ok(t); c.life.tune = t;
  t = tuneMove(w, c, 'retail', 'policy'); assert.ok(t); c.life.tune = t;
  assert.equal(tuneMove(w, c, 'retail', 'backroom'), null, 'a fourth move is refused');
  const after = attrsFromLife(w, c);
  assert.equal(after.total, before.total, 'steps are moved, never made');
  assert.equal(after.attrs.oratory, before.attrs.oratory + 2);
  assert.deepEqual(cleanTune({ oratory: 5 }), {}, 'a raise with nothing lowered is dropped');
  assert.deepEqual(cleanTune({ oratory: 2, media: -1 }), { oratory: 1, media: -1 });
});

test('the quick path is enough to start, for every position; nothing is chosen for the player', async () => {
  const w = await getWorld();
  assert.ok(lifeErrors(w, { life: blankLife(1) }).length >= 3, 'a blank builder cannot start');
  for (const position of Object.keys(POSITION_CARDS)) {
    const mp = position === 'mp';
    const c = { name: 'Morag Sinclair', position, party: position === 'media' ? null : 'LIB', outlet: position === 'media' ? 'O-globe' : null, ridingId: mp ? w.ridings.find((r) => r.winner1979 === 'LIB' && !r.locked).id : null, ridingDeferred: !mp, division: position === 'senator' ? 'ON' : undefined, life: blankLife(3), record: [] };
    assert.deepEqual(lifeErrors(w, c), [], `${position}: name, position, banner and place are enough`);
    const ch = lifeToChoices(w, c);
    assert.deepEqual(ch.background, [], 'no trade assumed'); assert.deepEqual(ch.traits, [], 'no temperament assumed'); assert.deepEqual(ch.ambitions, [], 'no ambition assumed');
    const s = finalize(w, c, 5);
    const p = s.player;
    assert.equal(p.position, position);
    assert.equal(ATTRS.reduce((n, a) => n + p.attrs[a], 0), 38, 'an even, full sheet');
    assert.ok(Math.max(...ATTRS.map((a) => p.attrs[a])) - Math.min(...ATTRS.map((a) => p.attrs[a])) <= 2, 'spread evenly');
    assert.ok(p.bio.length > 40 && p.bio.includes('Morag Sinclair'), 'a biography even from the quick path');
    assert.ok(p.bioKit && p.bioSig && p.paper?.headline);
    assert.equal(p.expect.level, 0); assert.equal(p.protectedUntil, 10, 'a fresh face has a longer honeymoon');
  }
  // the player is never a real person: a real name is refused
  const real = Object.values(w.npcs).find((n) => n.real && n.name.split(' ').length === 2).name;
  assert.match(lifeErrors(w, { ...base(w), name: real }).join(' '), /already in public life/);
});

test('trades, questions and ambitions fit the position and the part of the country', async () => {
  assert.equal(tradeCards('SK')[0].id, 'farmer'); assert.equal(tradeCards('SK')[0].label, 'Grain farmer');
  assert.equal(tradeCards('NL')[0].label, 'Inshore fisherman'); assert.equal(tradeCards('QC')[0].label, 'Notaire');
  assert.ok(JOB.media.ask.includes('beat'), 'a reporter is asked about the beat');
  assert.ok(!wantCards('media', null).some((x) => ['pm', 'leader', 'win_seat'].includes(x.id)), 'and is not offered a nomination or the leadership');
  assert.ok(wantCards('media', null).some((x) => x.id === 'scoop'));
  assert.ok(wantCards('candidate', 'LIB').some((x) => x.id === 'win_seat'));
  assert.ok(!wantCards('mp', 'PC').some((x) => x.id === 'socred_national') && wantCards('mp', 'SC').some((x) => x.id === 'socred_national'));
  for (const f of Object.keys(FLAWS)) assert.ok(!['heavy_drinker', 'greedy', 'poor_health'].includes(f), 'no baggage among the catches of temperament');
});

test('a possible life: ages, overlaps, banners and governments are checked, and every problem comes with a fix', async () => {
  const w = await getWorld();
  const c = base(w, { life: { born: 1950 } });
  // too young: start later, or be older
  c.record = [Object.assign(newEntry(w, c, 'mayor'), { from: 1969, to: 1975 })];
  let chk = checkRecord(w, c);
  assert.equal(chk.ok, false);
  assert.match(chk.issues[0].text, /at 19/);
  assert.ok(chk.issues[0].fixes.some((f) => /Begin in 1975/.test(f.label)) && chk.issues[0].fixes.some((f) => /Be born in 1944/.test(f.label)));
  applyFix(c, chk.issues[0].fixes.find((f) => f.set.born));
  assert.equal(c.life.born, 1944); assert.equal(checkRecord(w, c).ok, true);
  // governments stay as they were: a Premier carries the banner that governed
  const d = base(w, { party: 'PC' });
  d.record = [Object.assign(newEntry(w, d, 'premier'), { prov: 'MB', from: 1970, to: 1976, banner: 'PC' })];
  chk = checkRecord(w, d);
  assert.match(chk.issues[0].text, /NDP governed Manitoba from 1969 to 1977/);
  assert.deepEqual(chk.issues[0].fixes.map((f) => f.label), ['Make it NDP', 'Move to 1977–1979', 'Be Leader of the Opposition instead']);
  applyFix(d, chk.issues[0].fixes[2]);
  assert.equal(d.record[0].kind, 'opposition'); assert.equal(checkRecord(w, d).ok, true, 'the PC leader opposed the NDP government');
  // a change of government inside the years
  d.record = [Object.assign(newEntry(w, d, 'minister'), { prov: 'QC', from: 1964, to: 1968, banner: 'LIB' })];
  chk = checkRecord(w, d);
  assert.match(chk.issues[0].text, /changed governments in 1966/);
  applyFix(d, chk.issues[0].fixes[0]);
  assert.equal(d.record[0].to, 1966); assert.equal(d.record[0].ended, 'defeated'); assert.equal(checkRecord(w, d).ok, true);
  // parties that did not exist yet, a province not yet in Confederation, two chairs at once
  d.record = [Object.assign(newEntry(w, d, 'member'), { prov: 'QC', from: 1962, to: 1966, banner: 'PQ' })];
  assert.match(checkRecord(w, d).issues[0].text, /Parti Québécois did not run there/);
  d.record = [Object.assign(newEntry(w, d, 'member'), { prov: 'NL', from: 1946, to: 1951, banner: 'LIB' })];
  chk = checkRecord(w, d); assert.match(chk.issues[0].text, /joined Confederation in 1949/); applyFix(d, chk.issues[0].fixes[0]); assert.equal(d.record[0].from, 1949);
  d.record = [Object.assign(newEntry(w, d, 'mayor'), { from: 1965, to: 1975 }), Object.assign(newEntry(w, d, 'former_mp'), { from: 1968, to: 1972, banner: 'PC', id: 'o9' })];
  chk = checkRecord(w, d); assert.match(chk.issues[0].text, /overlap/); assert.ok(chk.issues[0].fixes.length >= 1);
  // a past-only office cannot still be held; nothing is ever an error without a way out
  d.record = [Object.assign(newEntry(w, d, 'premier'), { prov: 'ON', from: 1971, to: null, banner: 'PC' })];
  chk = checkRecord(w, d); assert.ok(chk.issues.every((i) => i.fixes.length >= 1));
  // every suggestion the builder makes is itself a possible life
  const rng = makeRng(5);
  for (const kind of Object.keys(OFFICES)) for (const born of [1915, 1930, 1945]) {
    const e = base(w, { life: { born, homeProv: rng.pick(PROV_ORDER.slice(0, 10)) } });
    e.life.hometown = PLACES[e.life.homeProv][0].name;
    e.record = [newEntry(w, e, kind)];
    if (kind === 'other') e.record[0].title = 'harbour commissioner';
    const r = checkRecord(w, e);
    assert.ok(r.ok || r.issues.every((i) => i.fixes.length), `${kind} born ${born}: ${r.issues.map((i) => i.text).join(' | ')}`);
  }
});

test('the offices table is sound: banners, governments, places and cards for every office', () => {
  for (const [pv, list] of Object.entries(PREMIERS)) {
    for (let i = 1; i < list.length; i++) assert.equal(list[i][1], list[i - 1][2], `${pv}: ${list[i][0]} follows ${list[i - 1][0]}`);
    assert.equal(list[list.length - 1][2], null, `${pv} has a Premier in 1979`);
    for (const [, , , party] of list) { assert.ok(BANNERS[party], party); assert.ok(PROV_PARTIES[pv].some(([b]) => b === party), `${pv} ${party} listed`); }
  }
  assert.deepEqual(governmentIn('MB', 1972), { party: 'NDP', from: 1969, to: 1977 });
  assert.deepEqual(governmentIn('ON', 1960), { party: 'PC', from: 1943, to: null });
  for (const [k, d] of Object.entries(OFFICES)) { assert.ok(d.label && d.minAge >= 20 && d.weight > 0, k); assert.ok((KNOWN_FOR[k]?.any || []).length >= 3, `${k} has known-for cards`); }
  for (const pv of PROV_ORDER) for (const p of PLACES[pv]) assert.ok(p.name && p.kind && p.line && !/[{}]/.test(p.line), `${pv} ${p.name}`);
  assert.deepEqual(bannersFor({ kind: 'mayor', prov: 'MB', place: 'Brandon', from: 1971, to: 1977 }), ['NONE'], 'most municipalities are non-partisan');
  assert.ok(bannersFor({ kind: 'mayor', prov: 'QC', place: 'Montreal', from: 1971, to: 1977 }).includes('CIVIC'));
  assert.ok(bannersFor({ kind: 'member', prov: 'SK', from: 1950, to: 1958 }).includes('CCF') && !bannersFor({ kind: 'member', prov: 'SK', from: 1950, to: 1958 }).includes('NDP'));
  assert.ok(bannersFor({ kind: 'member', prov: 'QC', from: 1962, to: 1970 }).includes('UN'));
});

test('real figures become predecessors, successors and colleagues; nothing else is said of them', async () => {
  const w = await getWorld();
  const c = base(w);
  const e = Object.assign(newEntry(w, c, 'premier'), { prov: 'MB', from: 1969, to: 1977, banner: 'NDP' });
  const nb = neighbours(e);
  assert.deepEqual(nb.map((n) => [n.name, n.role]), [['Walter Weir', 'opponent'], ['Ed Schreyer', 'colleague'], ['Sterling Lyon', 'opponent']]);
  const m = Object.assign(newEntry(w, c, 'mayor'), { prov: 'ON', place: 'Toronto', from: 1973, to: 1978 });
  assert.deepEqual(neighbours(m).map((n) => [n.name, n.role]), [['William Dennison', 'predecessor'], ['David Crombie', 'colleague'], ['John Sewell', 'successor']]);
  const mn = Object.assign(newEntry(w, c, 'minister'), { prov: 'ON', from: 1963, to: 1971, banner: 'PC' });
  assert.equal(neighbours(mn)[0].name, 'John Robarts');
  for (const n of [...nb, ...neighbours(m), ...neighbours(mn)]) assert.doesNotMatch(n.line, /scandal|corrupt|bribe|drunk|affair|fraud|disgrace/i);
  assert.equal(titleOf(e), 'Premier of Manitoba'); assert.equal(styleAs([e, m]), 'the former Premier of Manitoba');
  assert.equal(styleAs([Object.assign(newEntry(w, c, 'riding_president'), { from: 1976, to: 1978 })]), '', 'a light record changes no one\'s description of you');
  assert.match(recordLines([m])[0], /^Mayor of Toronto, from 1973 to 1978, non-partisan \(elected; /);
});

test('the biography: several real paragraphs from the answers, in every position, with no slots, ids or repeats', async () => {
  const w = await getWorld();
  const rng = makeRng(2026);
  const openings = new Map();
  for (let i = 0; i < 330; i++) {
    const position = Object.keys(POSITION_CARDS)[i % 11];
    const c = randomLife(w, rng, position);
    const out = compose(w, c);
    const all = [out.text, out.kit, out.sig, out.paper.headline, ...out.paper.paras].join('\n');
    assert.ok(out.paras.length >= 4, `${position}: ${out.paras.length} paragraphs`);
    assert.doesNotMatch(all, /undefined|null|NaN|\{[a-z]+\}|\[object|_[a-z]+\b|  /, `${position} ${i}: ${all.slice(0, 300)}`);
    assert.doesNotMatch(all, /alternate history|in this timeline|historically|in real life/i);
    assert.doesNotMatch(out.text, /\b(mla|former_mp|parl_sec|small_business|indigenous_leader|oilpatch)\b/);
    assert.ok(out.text.includes(c.name), 'the full name appears');
    assert.ok(out.kit.split(/\s+/).length <= 95, `press kit is one short paragraph (${out.kit.split(/\s+/).length} words)`);
    assert.ok(out.sig.startsWith(c.name) && out.sig.length <= 170);
    const sentences = out.text.split(/(?<=[.!?])\s+/).filter((s) => s.length > 25);
    assert.equal(new Set(sentences).size, sentences.length, `${position} ${i}: a sentence repeats: ${sentences.find((s, j) => sentences.indexOf(s) !== j)}\n${out.text}`);
    // never a list in prose form: no paragraph is one sentence of semicolons, and openings vary inside a paragraph
    for (const p of out.paras) { const ss = p.text.split(/(?<=[.!?])\s+/); for (let k = 1; k < ss.length; k++) { const a = ss[k - 1].split(' ').slice(0, 2).join(' '), b = ss[k].split(' ').slice(0, 2).join(' '); if (a === b && !/^(He|She) (was|is|has)$/.test(a)) openings.set(a, (openings.get(a) || 0) + 1); } }
    // years in order, and the timeline holds every office
    const years = out.timeline.map((t) => t.year); assert.deepEqual(years, years.slice().sort((a, b) => a - b));
    assert.equal(out.timeline.filter((t) => t.kind === 'office').length, c.record.length);
    assert.equal(compose(w, c).text, out.text, 'the same answers give the same words');
  }
  assert.ok([...openings.values()].reduce((s, n) => s + n, 0) < 60, `few paragraphs open two sentences running the same way (${JSON.stringify([...openings])})`);
});

test('specific places, dates and people; one answer changed rewrites only its paragraph', async () => {
  const w = await getWorld();
  const c = base(w, { life: { trade: 'small_business', temper: ['names', 'counts'], want: 'bring_home', job: 'first', second: 0 } });
  c.record = [Object.assign(newEntry(w, c, 'mayor'), { from: 1971, to: 1977, ended: 'resigned_federal', known: ['holding the mill rate three years running'] })];
  const a = compose(w, c);
  assert.match(a.text, /Brandon/); assert.match(a.text, /1971/); assert.match(a.text, /implement dealer/); assert.match(a.text, /mill rate/); assert.match(a.text, /Brandon—Souris/);
  assert.match(a.sig, /^Walter Dyck · MP for Brandon—Souris · former mayor of Brandon \(1971–77\)$/);
  assert.equal(a.paper.masthead, 'The Brandon Sun'); assert.match(a.paper.headline, /^[A-Z'’ \-—]+$/);
  assert.match(a.kit, /mayor of Brandon \(1971–77\)/);
  const d = JSON.parse(JSON.stringify(c)); d.life.trade = 'teacher';
  const b = compose(w, d);
  const changed = a.paras.filter((p) => b.paras.find((q) => q.key === p.key)?.text !== p.text).map((p) => p.key);
  assert.deepEqual(changed, ['trade'], 'only the trade paragraph was rewritten');
  // a premier's paragraph names the real figures around the chair
  const e = base(w, { name: 'Ruth Halvorson', life: { styled: 'mrs', born: 1919 } });
  e.record = [Object.assign(newEntry(w, e, 'premier'), { prov: 'MB', from: 1969, to: 1977, banner: 'NDP', ended: 'defeated' })];
  const t = compose(w, e).text;
  assert.match(t, /Premier of Manitoba/); assert.match(t, /Walter Weir|Sterling Lyon|Ed Schreyer/);
  assert.match(t, /\bshe\b/); assert.doesNotMatch(t, /\bhe\b/);
  assert.ok(bannerMismatch({ ...e, party: 'PC' }), 'an NDP premier who is now a Tory has changed colours');
  assert.match(compose(w, { ...e, party: 'PC' }).text, /change of colours|will be asked about it/);
});

test('hand edits are the player\'s: never overwritten, updates offered beside them, and taken or declined', async () => {
  const w = await getWorld();
  const c = base(w, { life: { trade: 'lawyer', temper: ['hall'] } });
  let meta = syncBio(null, compose(w, c));
  const mine = 'He ran a one-room practice above the bank on Rosser Avenue and never sent a bill in December.';
  const text = bioText(meta).split('\n\n');
  const iTrade = meta.paras.findIndex((p) => p.key === 'trade');
  text[iTrade] = mine;
  meta = editBio(meta, text.join('\n\n'));
  assert.equal(meta.paras[iTrade].mine, true); assert.equal(meta.paras.filter((p) => p.mine).length, 1, 'only the touched paragraph is the player\'s');
  // a later answer elsewhere flows in; the edited paragraph stays
  c.life.temper = ['hall', 'brief'];
  meta = syncBio(meta, compose(w, c));
  assert.equal(meta.paras[iTrade].text, mine); assert.match(bioText(meta), /appendix|whole brief/); assert.equal(bioPending(meta).length, 0);
  // the edited paragraph's own source changes: the new wording is offered, not applied
  c.life.trade = 'farmer';
  meta = syncBio(meta, compose(w, c));
  assert.equal(meta.paras[iTrade].text, mine, 'not silently overwritten');
  const pend = bioPending(meta);
  assert.equal(pend.length, 1); assert.equal(pend[0].mine, mine); assert.match(pend[0].update, /farm/);
  const kept = resolvePending(meta, 'trade', false);
  assert.equal(kept.paras[iTrade].text, mine); assert.equal(bioPending(kept).length, 0, 'keep mine: the offer is withdrawn');
  assert.equal(bioPending(syncBio(kept, compose(w, c))).length, 0, 'and not made again for the same change');
  const taken = resolvePending(meta, 'trade', true);
  assert.match(taken.paras[iTrade].text, /farm/); assert.equal(taken.paras[iTrade].mine, false);
  // a paragraph the player adds, and one the player deletes
  meta = editBio(kept, `${bioText(kept)}\n\nHis mother still calls him Wally.`);
  assert.ok(meta.paras.some((p) => p.key.startsWith('mine:') && /Wally/.test(p.text)));
  meta = syncBio(meta, compose(w, { ...c, life: { ...c.life, want: 'pm' } }));
  assert.match(bioText(meta), /Wally/, 'the player\'s own paragraph survives every later change');
  const cut = editBio(meta, bioText(meta).split('\n\n').filter((_, i) => i !== 0).join('\n\n'));
  assert.doesNotMatch(bioText(syncBio(cut, compose(w, c))), new RegExp(compose(w, c).paras[0].text.slice(0, 30).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'a deleted paragraph is not written back');
});

test('at the start: the record sets standings, files, the description, expectations, and the people it implies', async () => {
  const w = await getWorld();
  const c = base(w, { life: { trade: 'small_business', temper: ['names', 'counts'], want: 'bring_home', job: 'first' } });
  c.record = [Object.assign(newEntry(w, c, 'mayor'), { from: 1971, to: 1977, ended: 'resigned_federal' })];
  const s = finalize(w, c, 9);
  const p = s.player;
  const fresh = finalize(w, { ...c, record: [] }, 9).player;
  assert.equal(p.styledAs, 'the former mayor of Brandon'); assert.equal(p.expect.label, 'A name to watch');
  assert.ok(p.meters.local > fresh.meters.local + 5, 'standing at home'); assert.ok(p.meters.profile > fresh.meters.profile);
  assert.equal(p.fileMastery.urban_affairs, 60, 'what a mayor says on housing and the cities carries weight from the first day'); assert.ok(p.groups.municipal >= 3); assert.ok(p.cityStanding.Brandon >= 60);
  assert.ok(fresh.meters.press > p.meters.press - 3 && fresh.protectedUntil > p.protectedUntil, 'the newcomer has the honeymoon');
  assert.ok(ATTRS.reduce((n, a) => n + fresh.attrs[a], 0) > ATTRS.reduce((n, a) => n + p.attrs[a], 0), 'and more raw ability');
  // the people the record implies are in the save, with a relationship
  const roles = p.recordPeople.map((x) => x.role);
  assert.ok(roles.includes('successor') && roles.includes('old_opponent'));
  for (const x of p.recordPeople) { const g = s.generated[x.id]; assert.ok(g && g.roleLabel && s.npcs[x.id].rel.memory.length === 1 && s.npcs[x.id].tier === 'A', x.role); }
  const opp = p.recordPeople.find((x) => x.role === 'old_opponent');
  assert.ok(s.npcs[opp.id].rel.memory[0].effect < 0 && /1971/.test(s.npcs[opp.id].rel.memory[0].what));
  assert.ok(s.canon.some((x) => /Walter Dyck was mayor of Brandon from 1971 to 1977/.test(x.fact)), 'and the world\'s record says so, as plain fact');
  // a premier: the real figures remember; a change of colours is noted
  const d = base(w, { party: 'PC', position: 'senator', ridingId: null, ridingDeferred: true, division: 'MB', life: { born: 1919 } });
  d.record = [Object.assign(newEntry(w, d, 'premier'), { prov: 'MB', from: 1969, to: 1977, banner: 'NDP', ended: 'defeated' })];
  const s2 = finalize(w, d, 4);
  const q = s2.player;
  assert.equal(q.expect.level, 3); assert.ok(q.provincialStanding.MB >= 50); assert.ok(q.fileMastery.constitution >= 30 && q.fileMastery.energy >= 15);
  assert.equal(q.bannerMismatch.banner, 'NDP');
  const real = q.recordPeople.filter((x) => x.real).map((x) => w.npcs[x.id].name);
  assert.ok(real.includes('Ed Schreyer') && real.includes('Sterling Lyon'));
  assert.match(s2.npcs.npc_sterling_lyon.rel.memory[0].what, /Premier of Manitoba/);
  assert.doesNotMatch(JSON.stringify(s2.canon), /history was changed|in reality|alternate/i);
  // a sitting mayor's present office drives the position
  const m = base(w, { position: 'mayor', life: { born: 1930 } });
  m.record = [Object.assign(newEntry(w, m, 'mayor', { current: true }), { council: 'against' })];
  assert.equal(checkRecord(w, m).ok, true);
  const pm = finalize(w, m, 2).player;
  assert.equal(pm.present.kind, 'mayor'); assert.equal(pm.present.council, 'against'); assert.match(pm.present.nextElection, /^198\d-/);
  assert.equal(pm.styledAs, 'the mayor of Brandon');
  const mla = base(w, { position: 'mla', party: 'PC', life: { born: 1935 } });
  mla.record = [newEntry(w, mla, 'member', { current: true })];
  const po = presentOffice(w, mla);
  assert.equal(po.side, 'government'); assert.ok(po.seats > 0 && po.total >= po.seats); assert.equal(po.premier, 'Sterling Lyon');
});

test('choices made the old way still start, and get a biography written from what they hold', async () => {
  const w = await getWorld();
  const a = w.archetypes.find((x) => x.id === 'pc_peterborough_teacher').choices;
  const p = finalize(w, JSON.parse(JSON.stringify({ ...a, baggage: [] })), 3).player;
  assert.deepEqual(p.attrs, a.attrs, 'the sheet is untouched');
  assert.match(p.bio, /Peg Hollis/); assert.match(p.bio, /taught school|teacher/); assert.match(p.bio, /alderman|councillor/, 'the municipal background reads as an office');
  assert.equal(p.styledAs, ''); assert.deepEqual(p.record, []);
  const typed = finalize(w, JSON.parse(JSON.stringify({ ...a, baggage: [], bio: 'I wrote this myself.' })), 3).player;
  assert.ok(typed.bio.startsWith('I wrote this myself.'), 'a typed biography is kept, first');
});

test('after the start: the Career page reads the life; the biography is edited there; the story can be added to', async () => {
  const w = await getWorld();
  const c = { name: 'Agnes Kowalchuk', position: 'organiser', party: 'NDP', ridingId: null, ridingDeferred: true, life: { ...blankLife(21), styled: 'mrs', born: 1930, homeProv: 'SK', hometown: 'Moose Jaw' }, record: [] };
  const g = await newGame(w, c, { seed: 4, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1 }, mockOptions: { desk: true } });
  g.noAutosave = true;
  let v = g.backstory();
  assert.deepEqual(v.open, ['before', 'like', 'want'], 'the quick start left three questions open');
  assert.ok(v.timeline.length >= 3 && v.explain.some((x) => x.title === 'A fresh face'));
  // a question left open is answered later, once, at full effect
  const total = () => ATTRS.reduce((n, a) => n + g.state.player.attrs[a], 0);
  const t0 = total();
  assert.equal(g.answerLater({ trade: 'farmer' }).ok, true);
  assert.equal(total(), t0, 'the same number of steps, placed where the answer puts them');
  assert.deepEqual(g.state.player.background, ['farmer']); assert.ok(g.state.player.fileMastery.agriculture >= 40); assert.ok(g.state.player.groups.farm >= 2);
  assert.match(g.state.player.bio, /farm/);
  assert.equal(g.answerLater({ trade: 'lawyer' }).ok, false, 'once');
  assert.equal(g.answerLater({ temper: ['hall', 'names'], flaw: 'stubborn' }).ok, true);
  assert.deepEqual(g.state.player.traits, ['silver_tongue', 'networker', 'stubborn']);
  assert.deepEqual(g.backstory().open, ['want']);
  // the biography is the player's: edited on the Career page, kept through later additions
  const mine = 'She has never once been on time for a meeting she did not call herself.';
  g.setBiography(`${g.state.player.bio}\n\n${mine}`);
  assert.ok(g.state.player.bio.endsWith(mine));
  // an office held and only now told: possible, closed before 1979, at half weight, with its people and its news
  const prov0 = g.state.player.provincialStanding.SK ?? 20;
  const e = Object.assign(newEntry(w, { ...c, record: [] }, 'member'), { from: 1971, to: 1978, banner: 'NDP', known: ['the hospital grant'] });
  assert.equal(g.addToRecord({ ...e, to: null }).ok, false, 'not something still going on');
  assert.match(g.addToRecord({ ...e, from: 1948 }).error, /at 18/);
  const r = g.addToRecord(e);
  assert.equal(r.ok, true); assert.equal(r.style, 'the former MLA for Moose Jaw');
  const p = g.state.player;
  assert.equal(p.provincialStanding.SK, prov0 + 6, 'half of what it would have been worth at the start');
  assert.ok(p.recordPeople.some((x) => x.role === 'old_opponent') && p.recordPeople.some((x) => x.real && w.npcs[x.id].name === 'Allan Blakeney'));
  assert.ok(g.state.recordNews.some((x) => /it turns out, was MLA for Moose Jaw/.test(x.text)));
  assert.match(p.bio, /MLA for Moose Jaw/); assert.ok(p.bio.endsWith(mine), 'the player\'s own paragraph is untouched');
  assert.match(p.bioSig, /former MLA for Moose Jaw \(1971–78\)/);
  assert.match(g.addToRecord(Object.assign(newEntry(w, { ...c, record: [] }, 'trustee'), { from: 1960, to: 1964 })).error, /One new chapter at a time/);
  // a date put right; an impossible correction refused with a way out
  assert.equal(g.amendRecord(e.id, { from: 1975 }).ok, true); assert.equal(p.record[0].from, 1975); assert.match(p.bio, /1975/);
  const bad = g.amendRecord(e.id, { from: 1940 }); assert.equal(bad.ok, false); assert.ok(bad.fixes.length >= 1);
  assert.deepEqual(g.invariants(), []);
  // saved and loaded, the life is all there
  const store = memoryStore(); g.store = store; await g.save('s1');
  const g2 = await loadGame(w, 's1', { store, gmMode: 'mock' });
  assert.equal(g2.state.player.bio, p.bio); assert.equal(g2.backstory().record.length, 1); assert.equal(g2.state.player.styledAs, 'the former MLA for Moose Jaw');
});

test('an old save loads: its character gets a biography from what it holds, keeps a typed one, and can add a record', async () => {
  const w = await getWorld();
  const g = await game({ seed: 12 });
  const p = g.state.player;
  // as an old save would be: no life, no record, no composed biography; a typed one
  for (const k of ['life', 'record', 'recordPeople', 'bioMeta', 'bioKit', 'bioSig', 'paper', 'styledAs', 'expect', 'cityStanding', 'present', 'stature']) delete p[k];
  p.bio = 'Widow of a hardware man; history teacher; loves the Lift Lock.';
  const attrs = JSON.stringify(p.attrs);
  const store = memoryStore(); g.store = store; await g.save('old');
  const g2 = await loadGame(w, 'old', { store, gmMode: 'mock' });
  const q = g2.state.player;
  assert.equal(JSON.stringify(q.attrs), attrs, 'the sheet is untouched');
  assert.ok(q.bio.startsWith('Widow of a hardware man'), 'the typed biography is kept, first');
  assert.match(q.bio, /Peg Hollis/); assert.match(q.bio, /Peterborough/); assert.ok(q.bio.split('\n\n').length >= 4);
  assert.ok(q.bioKit && q.bioSig); assert.deepEqual(q.record, []);
  const v = g2.backstory();
  assert.ok(v.timeline.some((t) => /Born/.test(t.label))); assert.deepEqual(v.open, [], 'an old sheet has nothing left open'); assert.equal(v.canAdd, true);
  const r = g2.addToRecord(Object.assign(newEntry(w, { party: 'PC', ridingId: q.ridingId, born: q.born, life: { born: q.born }, record: [] }, 'trustee'), { from: 1968, to: 1972 }));
  assert.equal(r.ok, true); assert.match(g2.state.player.bio, /school trustee in Peterborough/);
  assert.deepEqual(g2.invariants(), []);
});

test('a successor is built by the same builder, in the same world', async () => {
  const w = await getWorld();
  const g = await game({ seed: 3 });
  const canon0 = g.state.canon.length;
  const c = { name: 'Lucien Beaudry', position: 'organiser', party: 'LIB', ridingId: null, ridingDeferred: true, life: { ...blankLife(8), styled: 'mr', born: 1921, homeProv: 'QC', hometown: 'Trois-Rivières', trade: 'notaire', temper: ['room', 'loyal'], want: 'kingmaker', native: 'fr', second: 2 }, record: [] };
  c.record.push(Object.assign(newEntry(w, c, 'minister'), { from: 1968, to: 1970, banner: 'UN', ended: 'defeated', portfolio: 'Municipal Affairs' }));
  await g.succeed(c, { mode: 'retire' });
  const p = g.state.player;
  assert.equal(p.name, 'Lucien Beaudry'); assert.equal(p.styledAs, 'the former Quebec cabinet minister'); assert.equal(p.bannerMismatch.banner, 'UN');
  assert.match(p.bio, /Jean-Jacques Bertrand/); assert.match(p.bio, /notar/);
  for (const x of p.recordPeople.filter((y) => !y.real)) { assert.ok(g.state.generated[x.id], 'the implied people live in the continuing world'); assert.equal(g.state.npcs[x.id].rel.memory.length, 1); }
  assert.ok(p.recordPeople.some((x) => x.role === 'cabinet_colleague'));
  assert.ok(g.state.canon.length > canon0 && g.state.canon.some((x) => /Lucien Beaudry was Quebec minister of Municipal Affairs/.test(x.fact)));
  assert.deepEqual(g.invariants(), []);
});
