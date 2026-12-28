// CONTENT data checks (ARCH §13.2). node --test tests/content/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { realId } from '../../engine/ids.js';
import * as R from '../../engine/rules/creation.js';
import { realHit } from '../../tools/real-names.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = join(ROOT, 'data');
const J = (name) => JSON.parse(readFileSync(join(DATA, name), 'utf8'));
const items = (x) => (Array.isArray(x) ? x : x.items);
const CONF = new Set(['firm', 'fairly_sure', '?', 'est', 'design', 'template', 'fictional']);
const weekOf = (iso) => Math.floor((Date.parse(iso + 'T12:00:00Z') - Date.parse('1979-06-04T12:00:00Z')) / (7 * 864e5)) + 1;

test('every data file parses', () => {
  for (const f of readdirSync(DATA).filter((f) => f.endsWith('.json'))) assert.doesNotThrow(() => J(f), f);
});

test('ids are unique in every id-keyed list', () => {
  const lists = { 'npcs-core.json': J('npcs-core.json'), 'npcs-mps.json': J('npcs-mps.json'), 'ridings.json': J('ridings.json'), 'anchors-1979.json': J('anchors-1979.json'),
    'cards.json': J('cards.json'), 'storylets.json': items(J('storylets.json')), 'arcs.json': J('arcs.json'), 'event-templates.json': J('event-templates.json'),
    'milestones.json': J('milestones.json'), 'archetypes.json': J('archetypes.json'), 'factpack-1979.json': J('factpack-1979.json'), 'npcs-fictional.json': J('npcs-fictional.json').people,
    'pollsters.json': items(J('pollsters.json')), 'outlets.json': J('outlets.json').outlets };
  for (const [f, list] of Object.entries(lists)) {
    const ids = list.map((x) => x.id);
    assert.equal(new Set(ids).size, ids.length, `${f} has duplicate ids`);
  }
});

test('real people: id = realId(name), wiki, gender, born, guardrails, no secrets or hiddenRole', () => {
  for (const p of J('npcs-core.json')) {
    assert.equal(p.real, true, p.id);
    const prov = p.id.match(/_([a-z]{2})$/)?.[1]?.toUpperCase();
    assert.ok(p.id === realId(p.name) || (prov && p.id === realId(p.name, prov)), `${p.id} ≠ realId(${p.name})`);
    assert.ok(p.wiki, `${p.id} wiki`);
    assert.ok(['m', 'f'].includes(p.gender), `${p.id} gender`);
    assert.ok(Number.isInteger(p.born) || (p.born === null && p.notes), `${p.id} born`);
    assert.ok(typeof p.guardrails === 'string' && p.guardrails.length > 20, `${p.id} guardrails`);
    assert.ok(!p.hiddenRole, `${p.id} hiddenRole`);
    assert.ok(!p.secrets || p.secrets.length === 0, `${p.id} secrets`);
    assert.ok(p.conf && CONF.has(p.conf.identity) && CONF.has(p.conf.born), `${p.id} conf`);
    for (const r of p.roles || []) assert.ok(CONF.has(r.conf), `${p.id} role conf`);
  }
});

test('fictional people are fictional and name-checked', () => {
  const fx = J('npcs-fictional.json');
  for (const p of fx.people) {
    assert.ok(p.id.startsWith('fic_'), p.id);
    assert.notEqual(p.real, true, p.id);
  }
});

test('anchors: conf tags, weeks match dates, facts exist', () => {
  const facts = new Set(J('factpack-1979.json').map((f) => f.id));
  for (const a of J('anchors-1979.json')) {
    assert.ok(CONF.has(a.conf), `${a.id} conf ${a.conf}`);
    assert.equal(a.week, weekOf(a.date), `${a.id} week ${a.week} vs ${a.date}`);
    for (const f of a.factIds || []) assert.ok(facts.has(f), `${a.id} fact ${f}`);
  }
  for (const f of J('factpack-1979.json')) assert.ok(CONF.has(f.conf), `${f.id} conf`);
});

test('archetypes: enabled ones are PC backbench on unlocked PC-won ridings, within budget, by the rules tables', () => {
  const ridings = Object.fromEntries(J('ridings.json').map((r) => [r.id, r]));
  const arcs = J('archetypes.json');
  assert.equal(arcs.filter((a) => a.enabled).length, 3);
  for (const a of arcs) {
    const c = a.choices;
    const r = ridings[c.ridingId];
    assert.ok(r, `${a.id} riding`);
    let bp = c.startMode === 'backbench' ? R.RIDING_PRICE[r.margin] ?? 0 : 0;
    bp += R.PRIOR_SERVICE[c.priorService].bp;
    for (const k of R.ATTRS) bp += R.ATTR_COST[c.attrs[k] ?? 3];
    for (const [l, v] of Object.entries(c.lang)) if (l !== c.native) bp += R.LANG_COST[v];
    c.background.forEach((b, i) => { bp += i ? 2 : R.BACKGROUNDS[b].bp; });
    for (const t of c.traits) bp += R.TRAITS[t].bp;
    for (const b of c.baggage) bp -= R.BAGGAGE[b].refund;
    for (const s of c.skills) bp += R.SKILLS[s.id || s].bp;
    assert.ok(bp <= R.START_MODES[c.startMode].bp, `${a.id}: ${bp} BP over budget`);
    assert.equal(a.bp.spent, bp, `${a.id} bp echo`);
    if (a.enabled) {
      assert.equal(a.party, 'PC'); assert.equal(c.startMode, 'backbench');
      assert.equal(r.winner1979, 'PC', `${a.id} riding winner`); assert.ok(!r.locked, `${a.id} riding locked`);
      assert.ok(a.lookPreset, `${a.id} lookPreset`);
    }
  }
});

test('creation-text echoes equal engine/rules/creation.js', () => {
  const t = J('creation-text.json');
  for (const [k, v] of Object.entries(t.startModes)) assert.equal(v.bp, R.START_MODES[k].bp, `startModes.${k}`);
  for (const [k, v] of Object.entries(t.ridingPrice)) assert.equal(v.bp, R.RIDING_PRICE[k], `ridingPrice.${k}`);
  for (const [k, v] of Object.entries(t.priorService)) assert.equal(v.bp, R.PRIOR_SERVICE[k].bp, `priorService.${k}`);
  assert.equal(t.rareVoice.bp, -R.RARE_VOICE.refund);
  for (const k of Object.keys(R.BACKGROUNDS)) assert.equal(t.backgrounds[k]?.bp, R.BACKGROUNDS[k].bp, `background ${k}`);
  for (const k of Object.keys(R.TRAITS)) assert.equal(t.traits[k]?.bp, R.TRAITS[k].bp, `trait ${k}`);
  for (const k of Object.keys(R.BAGGAGE)) assert.equal(t.baggage[k]?.bp, -R.BAGGAGE[k].refund, `baggage ${k}`);
  for (const k of Object.keys(R.SKILLS)) assert.equal(t.skills[k]?.bp, R.SKILLS[k].bp, `skill ${k}`);
});

test('storylets: two per baggage item; storylines and cards resolve', () => {
  const s = J('storylets.json');
  for (const b of Object.keys(R.BAGGAGE)) assert.ok(s.items.filter((x) => x.baggageId === b).length >= 2, b);
  const fic = new Set(J('npcs-fictional.json').people.map((p) => p.id));
  for (const l of s.storylines) if (l.npcRef.startsWith('fic_')) assert.ok(fic.has(l.npcRef), l.id);
  const arcs = new Set(J('arcs.json').map((a) => a.id));
  const lines = new Set(s.storylines.map((l) => l.id));
  for (const c of J('cards.json')) for (const ch of c.choices) {
    if (ch.opens?.arc) assert.ok(arcs.has(ch.opens.arc), `${c.id} arc ${ch.opens.arc}`);
    if (ch.opens?.storyline) assert.ok(lines.has(ch.opens.storyline), `${c.id} storyline`);
  }
  const tpl = new Set(J('event-templates.json').map((t) => t.id));
  const anchors = new Set(J('anchors-1979.json').map((a) => a.id));
  for (const a of J('arcs.json')) {
    if (a.template) assert.ok(tpl.has(a.template), `${a.id} template`);
    if (a.eligibility?.anchor) assert.ok(anchors.has(a.eligibility.anchor), `${a.id} anchor`);
  }
  assert.ok(J('event-templates.json').filter((t) => t.m1a).length >= 10, 'M1a event pool');
});

test('outlets: masthead styles, invented names stay invented, people resolve (real outlets: tests/content/press.test.js)', () => {
  const STYLES = new Set('broadsheet_classic broadsheet_modern tabloid french_daily weekly_local hebdo_local wire_telex monthly_magazine union_weekly tv_bulletin radio_open_line'.split(' '));
  const o = J('outlets.json');
  const fic = new Set(J('npcs-fictional.json').people.map((p) => p.id));
  for (const x of o.outlets) {
    assert.ok(STYLES.has(x.mastheadStyle), `${x.id} style`);
    assert.equal(x.real, true, `${x.id}: owner rule 27, every outlet is a real one`);
    for (const k of ['reporterId', 'anchorNpcId', 'columnistId']) if (x[k]) assert.ok(fic.has(x[k]), `${x.id} ${k}`);
    assert.ok(x.motto.split(/\s+/).length <= 8, `${x.id} motto length`);
  }
  // the inventions around the real press stay invented: pollster, gossip column, local patterns, the cartoonist
  for (const n of [o.pollster.name, o.gossipColumn.name, o.localPatterns.weekly, o.localPatterns.hebdo, o.radioPattern.name, o.radioPattern.show]) assert.equal(realHit(n), null, `"${n}" is a real name`);
  assert.ok(STYLES.has(o.localPatterns.mastheadStyle) && STYLES.has(o.localPatterns.hebdoStyle) && STYLES.has(o.radioPattern.mastheadStyle));
  assert.doesNotMatch(o.radioPattern.name, /\b[CV][A-Z]{2,3}\b/, 'radio pattern must not use call letters');
  for (const v of o.voices) assert.ok(['column', 'mp_statement', 'letter', 'cartoon', 'callin'].includes(v.kind), v.voice_id);
  const t = J('templates-text.json');
  assert.match(t.disclaimer, /work of fiction/, 'the notice shown in Settings and on the title');
  assert.match(t.privacy, /your documents leave this device to be judged and are not kept/);
  assert.doesNotMatch(t.privacy, /\bserver|\bonline|\boffline|\bAI\b/i, 'the owner\'s rule: no word about a server');
  assert.equal(JSON.stringify(t).includes('"watermark"'), false, 'no per-page watermark text');
});

test('pollsters: engine shape, conf tags, fictional names not real', () => {
  const p = J('pollsters.json');
  for (const x of p.items) {
    for (const k of ['id', 'name', 'short', 'fictionalName', 'method', 'sample', 'fieldDays', 'everyWeeks', 'offset', 'coverage', 'houseEffect', 'error', 'rating', 'clients', 'real', 'conf']) assert.ok(k in x, `${x.id} ${k}`);
    assert.ok(['national', 'QC', 'West'].includes(x.coverage), x.id);
    assert.ok(CONF.has(x.conf), `${x.id} conf ${x.conf}`);
    assert.equal(realHit(x.fictionalName), null, `${x.id} fictional name`);
  }
  assert.ok(p.disclaimer.includes('game inventions'));
});

test('milestones: icons, test ids, word limits', () => {
  const ICONS = new Set('quill microphone gavel scroll handshake telephone typewriter maple_leaf ballot_box mace rosette newspaper camera key lamp bridge wharf train tractor fish hard_hat church pipe coffee'.split(' '));
  const TESTS = new Set('doc_judged band_at_least pickup front_page clip_worthy maiden_speech maiden_question casework_cleared promises_kept regard_label scrum_survived speaker_intervention votes_attended_all french_doc objective_set_done post_won week_reached arc_done deal_struck thread_count'.split(' '));
  const ms = J('milestones.json');
  assert.ok(ms.length >= 30 && ms.length <= 40, `${ms.length} milestones`);
  for (const m of ms) {
    assert.ok(ICONS.has(m.icon), `${m.id} icon`); assert.ok(TESTS.has(m.test.id), `${m.id} test`);
    assert.ok(['bronze', 'silver', 'gold'].includes(m.tier), `${m.id} tier`);
    assert.ok(m.title.split(/\s+/).length <= 5 && m.text.split(/\s+/).length <= 20, `${m.id} length`);
  }
});

test('cartoon captions: three satire levels per scene; scenes exist in ART assets when present', () => {
  const c = J('cartoon-captions.json');
  const scenes = Object.keys(c).filter((k) => k !== 'conf');
  assert.ok(scenes.length >= 6);
  for (const s of scenes) for (const lvl of ['dry', 'sharp', 'savage']) assert.ok(c[s][lvl], `${s}.${lvl}`);
  const assets = join(ROOT, 'assets', 'cartoon-scenes.json');
  if (!existsSync(assets)) return;   // ART lands it later (ARCH §13.2)
  const ids = new Set(JSON.parse(readFileSync(assets, 'utf8')).map((x) => x.id));
  for (const s of scenes) assert.ok(ids.has(s), `scene ${s} missing from assets`);
});

test('canned lines: at least 150, every mood × intent covered', () => {
  const c = J('canned-lines.json').items;
  assert.ok(c.length >= 150, `${c.length}`);
  for (const m of ['friendly', 'neutral', 'guarded', 'hostile']) for (const i of ['no_change', 'warmer', 'cooler', 'wants_something', 'offers_deal', 'refuses', 'ends_meeting', 'will_leak'])
    assert.ok(c.some((l) => l.mood === m && l.intent === i), `${m} × ${i}`);
  assert.ok(c.some((l) => l.archetype === 'reporter' && l.channel === 'scrum'), 'scrum questions');
  assert.ok(c.some((l) => l.archetype === 'caller'), 'callers');
  assert.ok(c.some((l) => l.lang === 'fr'), 'French lines');
});

test('provinces and cities: start state present', () => {
  const p = J('provinces.json'), c = J('cities.json');
  assert.equal(p.length, 12);
  assert.ok(c.length >= 16);
  for (const x of p) assert.ok(x.code && x.premier !== undefined && x.conf, x.code);
});
