// The backstory in the state: what the answers and the record do to a new character (standings, files, the people
// the record implies, the world's own record written around the player's), the biography kept with the save, and
// what the player may still add or change after the game has begun. Old saves get a biography written from what
// they already hold.
import { OFFICES, BANNERS, PROV_REGION, PROV_NAME, placeOf } from './rules/offices.js';
import { BACKGROUNDS } from './rules/creation.js';
import { METER_RANGES } from './rules/thresholds.js';
import { recordEffects, neighbours, titleOf, styleAs, officeWeight, stature, expectationLevel, EXPECTATION, presentOffice, presentDefault, recordLines, checkRecord, normalizeEntry, fedFamily, spanLong, GAME_YEAR, MAX_ENTRIES } from './record.js';
import { lifeEffects, lifeToChoices, attrsFromLife, TRADES, TEMPERS, FLAWS, tradeLabel } from './life.js';
import { compose, syncBio, bioText, editBio, resolvePending, rewriteBio, bioPending } from './biography.js';
import { generateNpc, addMemory, addFavour, dyn } from './npc.js';
import { clamp, sentences } from './util.js';
import { setBar } from './effects.js';
import { getPath } from './state.js';

const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
/** Move one of the player's numbers (creation only: no ledger, no curve), inside its range. */
function bump(p, path, amt) {
  if (!amt) return;
  if (path.startsWith('leader.')) { const k = path.slice(7); p.meters.leader[k] = clamp((p.meters.leader[k] || 0) + amt, 0, 100); return; }
  if (path in METER_RANGES) { if (p.ridingDeferred && path === 'local') return; const [lo, hi] = METER_RANGES[path]; p.meters[path] = clamp((p.meters[path] || 0) + amt, lo, hi); return; }
  if (path === 'association') { if (!p.ridingDeferred) p.association.health = clamp(p.association.health + amt, 0, 100); return; }
  if (path.startsWith('groups.')) { const k = path.slice(7); p.groups[k] = clamp((p.groups[k] || 0) + amt, -10, 10); return; }
}
/**
 * The same step once the game is going on: a bar that a claim stands on never moves unseen (effects.js setBar writes the
 * line in a game with the new rules), so it goes through the one door. Everything else is moved as at the start.
 */
function told(state, path, amt, why) {
  const p = state.player, bar = path === 'association' || path in METER_RANGES;
  if (!bar) return bump(p, path, amt);
  if (!amt || (p.ridingDeferred && (path === 'local' || path === 'association'))) return;
  const [lo, hi] = METER_RANGES[path] || [0, 100];
  setBar(state, path, clamp((path === 'association' ? p.association.health : getPath(p.meters, path) || 0) + amt, lo, hi), why, 'past');
}

/** The player as creation choices (so the composer and the record read one shape before and after the start). */
export function playerAsChoices(p, world = null) {
  // a sheet made the old way tells its offices through its backgrounds: the biography reads them as a record
  const record = (p.record || []).length || p.life || !world ? p.record || [] : recordFromSheet(world, p);
  return { name: p.name, position: p.position || 'mp', party: p.party, outlet: p.outlet, ridingId: p.ridingDeferred ? null : p.ridingId, ridingDeferred: !!p.ridingDeferred, gender: p.gender, age: p.age, born: p.born, hometown: p.hometown, life: p.life || lifeFromSheet(p), record, ambitions: p.ambitions || [] };
}
/** Answers reconstructed from a sheet made the old way (archetypes, old saves): the trade, the manner, the wants. */
export function lifeFromSheet(p) {
  const trade = (p.background || []).map((b) => Object.keys(TRADES).find((t) => TRADES[t].bg === b)).filter(Boolean);
  const temper = (p.traits || []).map((t) => Object.keys(TEMPERS).find((k) => TEMPERS[k].trait === t)).filter(Boolean).slice(0, 2);
  const native = p.native || 'en';
  return { seed: [...String(p.name || 'x')].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7), styled: p.gender === 'f' ? (p.family === 'single' ? 'miss' : 'mrs') : p.gender === 'm' ? 'mr' : null, born: p.born || (p.age ? GAME_YEAR - p.age : null), homeProv: null, hometown: p.hometown || '',
    trade: trade[0] || null, trade2: trade[1] || null, job: (p.position || 'mp') === 'mp' ? p.priorService || 'first' : null, temper, flaw: (p.traits || []).find((t) => FLAWS[t]) || null, second: p.lang?.[native === 'fr' ? 'en' : 'fr'] ?? null, native, colour: null, want: (p.ambitions || [])[0] || null, tune: {}, fromSheet: true };
}
/** Offices an old sheet implies (a "municipal" or "former provincial member" background), with sensible years. */
export function recordFromSheet(world, p) {
  const out = [];
  const r = p.ridingDeferred ? null : world?.ridingById?.[p.ridingId];
  const prov = r?.prov || 'ON', town = String(p.hometown || (r ? r.name.split(/[—–]/)[0].trim() : '')).trim();
  const born = p.born || GAME_YEAR - (p.age || 40);
  const mk = (kind, from, to, extra = {}) => normalizeEntry({ party: p.party }, { id: `o_${kind}`, kind, prov, place: town, from: Math.max(from, born + OFFICES[kind].minAge), to, banner: null, began: 'elected', ended: 'resigned_federal', known: [], ...extra });
  if ((p.background || []).includes('municipal')) out.push(mk('councillor', GAME_YEAR - 8, GAME_YEAR - 1));
  if ((p.background || []).includes('former_mla')) out.push(mk('member', GAME_YEAR - 9, GAME_YEAR - 1));
  return out;
}

// ------------------------------------------------------------------------------------------------ the people the record implies
const PEOPLE = {
  successor: { regard: 6, label: (e) => cap(titleOf(e)), memory: (e) => `took over as ${titleOf(e)} when you left in ${e.to}; inherited your files and your critics`, owedByPlayer: 0, owedToPlayer: 1 },
  old_opponent: { regard: -18, label: (e) => `Ran against you${e.place ? ` in ${e.place}` : ''}, ${e.from}`, memory: (e) => `lost to you in ${e.from} and has not forgotten it`, other: true },
  cabinet_colleague: { regard: 14, label: (e) => `Old colleague, ${OFFICES[e.kind].group === 'fed' ? 'Ottawa' : PROV_NAME[e.prov] || 'the province'}`, memory: (e) => `worked beside you when you were ${titleOf(e)}; you owe each other from those years`, owedByPlayer: 1 },
  home_organiser: { regard: 20, label: (e) => `Your organiser${e.place ? ` in ${e.place}` : ''}`, memory: (e) => `ran your campaigns${e.place ? ` in ${e.place}` : ''}; expects to be remembered`, owedByPlayer: 1 },
  home_reporter: { regard: 3, label: (e) => `Reporter, ${placeOf(e.prov, e.place)?.paper || 'the paper back home'}`.replace('Reporter, the ', 'Reporter, the '), memory: (e) => `covered you as ${titleOf(e)}; knows the record better than you do`, press: true },
};
const OTHER_PARTY = { PC: 'LIB', LIB: 'PC', NDP: 'LIB', SC: 'LIB' };
/**
 * Write the world around the record: real figures become predecessors, successors, colleagues and opponents (as
 * plain canon, with a memory of the player where they are in the cast), and the people the record implies are
 * created and kept as NPCs who act. Idempotent per entry.
 */
export function settlePeople(state, world, { only = null, weight = 1 } = {}) {
  const p = state.player;
  p.recordPeople ||= [];
  const byName = world._npcByName ||= new Map(Object.values(world.npcs || {}).filter((n) => n.real).map((n) => [n.name, n.id]));
  const rec = (p.record || []).filter((e) => OFFICES[e.kind] && (!only || e.id === only)).sort((a, b) => officeWeight(b) - officeWeight(a));
  for (const e of rec) {
    if (p.recordPeople.some((x) => x.entry === e.id) || (state.canon || []).some((c) => c.record === e.id)) continue;
    const d = OFFICES[e.kind];
    const nb = neighbours(e);
    const fam = fedFamily(e.banner);
    // the real figures: canon in plain words, and what they remember of the player
    const named = [];
    for (const n of nb) {
      const id = byName.get(n.name) || null;
      named.push(n.line);
      if (id && state.npcs?.[id]?.status !== 'dead') {
        const eff = { predecessor: 3, successor: 4, colleague: 8, chief: 8, opponent: -6 }[n.role] * weight;
        addMemory(state, world, id, { what: { predecessor: `you followed them as ${titleOf(e)}`, successor: `followed you as ${titleOf(e)}`, colleague: `served with you when you were ${titleOf(e)}`, chief: `had you as ${titleOf(e)}`, opponent: `faced you when you were ${titleOf(e)}` }[n.role], effect: eff, salience: 5, tags: ['record'] }, { spread: false });
        p.recordPeople.push({ id, role: n.role, entry: e.id, real: true, line: n.line });
      }
    }
    state.canon.push({ id: `C${state.canon.length + 1}`, record: e.id, week: state.week, fact: `${p.name} was ${titleOf(e)} ${spanLong(e)}${e.banner && e.banner !== 'NONE' && d.banner !== 'none' ? ` (${BANNERS[e.banner]?.short || e.banner})` : ''}${(e.known || []).length ? `, remembered for ${e.known.join(' and ')}` : ''}.${named.length ? ` Around that office: ${named.join('; ')}.` : ''}` });
    // the people the record leaves behind (heaviest offices first; two per office, six in all)
    const region = PROV_REGION[e.prov] || world.ridingById?.[p.ridingId]?.region || 'Ontario';
    const lang = e.prov === 'QC' ? 'fr' : 'en';
    let made = 0;
    for (const role of d.people || []) {
      if (made >= 2 || p.recordPeople.filter((x) => !x.real).length >= 6) break;
      if (role === 'successor' && (e.to == null || nb.some((n) => n.role === 'successor' || (n.role === 'opponent' && /next government/.test(n.line))))) continue;
      if (role === 'old_opponent' && e.began !== 'elected') continue;
      const P = PEOPLE[role];
      const party = P.press ? null : P.other ? (fam && fam !== p.party ? fam : OTHER_PARTY[fam || p.party] || 'LIB') : (fam || (p.position === 'media' ? null : p.party));
      const id = generateNpc(state, world, { role: `record_${role}`, kind: P.press ? 'reporter' : 'record', region, lang, party: d.banner === 'none' && !P.other && role !== 'home_organiser' ? null : party, tier: 'A', extra: { roleLabel: P.label(e), recordOf: e.id, recordRole: role, home: e.place || PROV_NAME[e.prov] || '', homeProv: e.prov, wants: { successor: 'to step out of your shadow', old_opponent: 'to see you taken down a peg', cabinet_colleague: 'the favour returned', home_organiser: 'to be remembered now that you are somebody', home_reporter: 'the story of how you do in Ottawa' }[role] } });
      addMemory(state, world, id, { what: P.memory(e), effect: P.regard * weight, salience: 5, tags: ['record'] }, { spread: false });
      if (P.owedByPlayer) addFavour(state, id, 'owedByPlayer', P.owedByPlayer);
      if (P.owedToPlayer) addFavour(state, id, 'owedToPlayer', P.owedToPlayer);
      dyn(state, id).tier = 'A';
      p.recordPeople.push({ id, role, entry: e.id, real: false, line: P.label(e) });
      made++;
    }
  }
  return p.recordPeople;
}

// ------------------------------------------------------------------------------------------------ at the start
/**
 * Apply the answers and the record to a freshly made player (creation.finalize). Sets the standings, the files,
 * the description the press uses, the expectations, the present office, the people and the biography.
 */
export function applyBackstory(state, world, c) {
  const p = state.player;
  p.life = c.life ? JSON.parse(JSON.stringify(c.life)) : null;
  p.record = (c.record || []).filter((e) => OFFICES[e.kind]).slice(0, MAX_ENTRIES).map((e) => normalizeEntry(c, JSON.parse(JSON.stringify(e))));
  const cc = { ...c, record: p.record };
  const fx = recordEffects(world, cc);
  for (const [k, v] of Object.entries(fx.fx)) bump(p, k, v);
  for (const [k, v] of Object.entries(lifeEffects(c))) bump(p, k, v);
  for (const [f, v] of Object.entries(fx.files)) p.fileMastery[f] = Math.max(p.fileMastery[f] || 0, v);
  for (const [pv, v] of Object.entries(fx.prov)) p.provincialStanding[pv] = clamp((p.provincialStanding[pv] ?? 20) + v, 0, 100);
  p.cityStanding = { ...fx.city };
  p.styledAs = fx.style || '';
  p.stature = fx.stature;
  p.expect = { level: fx.level, label: EXPECTATION[fx.level].label };
  p.bannerMismatch = fx.mismatch ? { banner: fx.mismatch.banner, label: fx.mismatch.label, entry: fx.mismatch.entry } : null;
  if (fx.fresh && c.life) p.protectedUntil = Math.max(p.protectedUntil || 0, 10);
  if (p.maiden && p.record.some((e) => e.kind === 'former_mp')) p.maiden = { ...p.maiden, speech: true, question: true };
  p.present = presentOffice(world, cc) || presentDefault(world, { ...c, position: p.position }, p.home);
  settlePeople(state, world);
  writeBio(state, world, { meta: c.bioMeta || null, typed: c.life ? null : c.bio });
  return p;
}

// ------------------------------------------------------------------------------------------------ the biography in the save
/** Compose from the save and bring the stored biography up to date (hand edits kept; see biography.syncBio). */
export function writeBio(state, world, { meta = undefined, typed = null } = {}) {
  const p = state.player;
  const composed = compose(world, playerAsChoices(p, world));
  let m = syncBio(meta === undefined ? p.bioMeta || null : meta, composed);
  // a biography typed the old way is the player's own paragraph, kept first
  if (typed && String(typed).trim() && !m.paras.some((x) => x.text === String(typed).trim())) m = { paras: [{ key: 'mine:0', auto: '', text: String(typed).replace(/\s+/g, ' ').trim().slice(0, 1200), mine: true, pending: null }, ...m.paras] };
  p.bioMeta = m;
  p.bio = bioText(m);
  p.bioKit = composed.kit;
  p.bioSig = composed.sig;
  p.paper = composed.paper;
  return composed;
}
/** Everything the Career page shows of the life: the text, what is waiting, the timeline, the reasons. */
export function backstoryView(state, world) {
  const p = state.player;
  const c = playerAsChoices(p);
  const composed = compose(world, playerAsChoices(p, world));
  const fx = recordEffects(world, c);
  const born = c.life?.born || p.born;
  return {
    bio: p.bio || '', paras: (p.bioMeta?.paras || []).filter((x) => x.text), pending: bioPending(p.bioMeta), kit: p.bioKit || composed.kit, sig: p.bioSig || composed.sig, paper: p.paper || composed.paper,
    timeline: composed.timeline, born, styledAs: p.styledAs || '', expect: p.expect || { level: 0, label: EXPECTATION[0].label }, explain: fx.explain,
    record: (p.record || []).map((e) => ({ ...e, title: e.title, text: cap(titleOf(e)), span: spanLong(e), late: !!e.addedWeek })), recordLines: recordLines(p.record),
    people: (p.recordPeople || []).map((x) => ({ id: x.id, role: x.role, line: x.line, real: !!x.real })), present: p.present || null,
    open: openQuestions(p), canAdd: (p.record || []).length < MAX_ENTRIES && (p.recordAddedWeek == null || state.week - p.recordAddedWeek >= 4),
  };
}
/** Questions the quick path left open (they can be answered later, once, at full effect). */
export function openQuestions(p) {
  const l = p.life;
  if (!l || l.fromSheet) return [];
  const out = [];
  if (!l.trade) out.push('before');
  if (!(l.temper || []).length) out.push('like');
  if (!l.want && !(p.ambitions || []).length) out.push('want');
  return out;
}
/** The player rewrote the biography by hand. */
export function setBiography(state, world, text) {
  const p = state.player;
  if (!p.bioMeta) writeBio(state, world);
  p.bioMeta = editBio(p.bioMeta, text);
  p.bio = bioText(p.bioMeta);
  return { ok: true, bio: p.bio };
}
/** Take or decline the offered update of one edited paragraph; 'all' rewrites everything from the answers. */
export function resolveBiography(state, world, key, accept) {
  const p = state.player;
  if (key === 'all') { p.bioMeta = rewriteBio(compose(world, playerAsChoices(p, world))); p.bio = bioText(p.bioMeta); return { ok: true, bio: p.bio }; }
  p.bioMeta = resolvePending(p.bioMeta, key, !!accept);
  p.bio = bioText(p.bioMeta);
  return { ok: true, bio: p.bio };
}

// ------------------------------------------------------------------------------------------------ after the start
/**
 * Answer a question the quick path left open (the trade, the manner, the ambition). Once each; the sheet moves by
 * exactly what the answer would have given at the start.
 */
export function answerLater(state, world, patch) {
  const p = state.player;
  if (!p.life || p.life.fromSheet) return { ok: false, error: 'Your story is already told.' };
  const open = openQuestions(p);
  const allowed = {};
  if (open.includes('before') && TRADES[patch.trade]) { allowed.trade = patch.trade; if (TRADES[patch.trade2] && patch.trade2 !== patch.trade) allowed.trade2 = patch.trade2; }
  if (open.includes('like') && Array.isArray(patch.temper)) { const t = patch.temper.filter((k) => TEMPERS[k]).slice(0, 2); if (t.length) { allowed.temper = t; if (FLAWS[patch.flaw]) allowed.flaw = patch.flaw; } }
  if (open.includes('want') && patch.want) allowed.want = patch.want;
  if (patch.second != null && p.life.second == null) allowed.second = clamp(+patch.second || 0, 0, 3);
  if (!Object.keys(allowed).length) return { ok: false, error: 'Nothing left to answer there.' };
  const before = playerAsChoices(p);
  const a0 = attrsFromLife(world, before).attrs;
  p.life = { ...p.life, ...allowed };
  const after = lifeToChoices(world, playerAsChoices(p));
  const a1 = after.attrs;
  for (const k of Object.keys(a1)) p.attrs[k] = clamp((p.attrs[k] ?? 4) + (a1[k] - a0[k]), 1, 10);
  for (const b of after.background) if (!p.background.includes(b)) { p.background.push(b); const d = BACKGROUNDS[b]; for (const [g, v] of Object.entries(d?.groups || {})) bump(p, `groups.${g}`, v); for (const [m, v] of Object.entries(d?.meters || {})) told(state, m, v, 'Only now told: the work you did before politics'); for (const [f, v] of Object.entries(d?.files || {})) p.fileMastery[f] = Math.max(p.fileMastery[f] || 0, v); }
  for (const t of after.traits) if (!p.traits.includes(t)) p.traits.push(t);
  for (const s of after.skills) { if (s.id === 'file') { if (s.file) p.fileMastery[s.file] = Math.max(p.fileMastery[s.file] || 0, 40); if (!p.skills.some((x) => x.id === 'file' && x.file === s.file)) p.skills.push(s); } else if (!p.skills.some((x) => (x.id || x) === s.id)) p.skills.push(s); }
  if (allowed.want && !p.ambitions.includes(allowed.want)) p.ambitions = [allowed.want, ...p.ambitions].slice(0, 3);
  if (allowed.second != null) { const other = p.native === 'fr' ? 'en' : 'fr'; p.lang[other] = Math.max(p.lang[other] || 0, allowed.second); }
  writeBio(state, world);
  state.log.push({ week: state.week, type: 'backstory_answered', text: Object.keys(allowed).join(', ') });
  return { ok: true, answered: Object.keys(allowed) };
}
/**
 * Add an office to the backstory after the game has begun: something that was always true and is only now told.
 * It must have ended before the game began (or be a quiet role still held), must make a possible life, and may not
 * claim a chair the game has already shown someone else in. It counts at half weight (a late detail is news, not
 * history everyone grew up with), and one may be added every four turns.
 */
export function addToRecord(state, world, entry) {
  const p = state.player;
  p.record ||= [];
  if (p.record.length >= MAX_ENTRIES) return { ok: false, error: `A life has room for ${MAX_ENTRIES} offices here.` };
  if (p.recordAddedWeek != null && state.week - p.recordAddedWeek < 4) return { ok: false, error: 'One new chapter at a time: give the last one a few weeks to be talked about.' };
  if (!OFFICES[entry?.kind]) return { ok: false, error: 'Choose an office.' };
  const c0 = playerAsChoices(p);
  const e = normalizeEntry(c0, { ...JSON.parse(JSON.stringify(entry)), id: entry.id || `o${state.week}_${p.record.length}`, current: false, addedWeek: state.week });
  if (e.to == null || e.to > GAME_YEAR) return { ok: false, error: `A chapter added now must have closed by ${GAME_YEAR}: what you do today is the game itself.`, fixes: [{ label: `End it in ${GAME_YEAR - 1}`, entry: e.id, set: { to: GAME_YEAR - 1, ended: 'retired' } }] };
  const clash = contradicts(state, world, e);
  if (clash) return { ok: false, error: clash };
  const chk = checkRecord(world, { ...c0, record: [...p.record, e] });
  const mine = chk.issues.filter((i) => i.entry === e.id || i.entry == null);
  if (mine.length) return { ok: false, error: mine[0].text, fixes: mine[0].fixes };
  const before = recordEffects(world, c0);
  p.record.push(e);
  const after = recordEffects(world, playerAsChoices(p));
  // half weight on what it adds
  for (const k of new Set([...Object.keys(after.fx), ...Object.keys(before.fx)])) told(state, k, ((after.fx[k] || 0) - (before.fx[k] || 0)) * 0.5, `Only now told: ${titleOf(e)} ${spanLong(e)}`);
  for (const [f, v] of Object.entries(after.files)) p.fileMastery[f] = Math.max(p.fileMastery[f] || 0, Math.round(((before.files[f] || 0) + v) / 2));
  for (const [pv, v] of Object.entries(after.prov)) p.provincialStanding[pv] = clamp((p.provincialStanding[pv] ?? 20) + (v - (before.prov[pv] || 0)) * 0.5, 0, 100);
  p.cityStanding = { ...(p.cityStanding || {}) };
  for (const [ct, v] of Object.entries(after.city)) p.cityStanding[ct] = Math.max(p.cityStanding[ct] || 0, Math.round((30 + v) / 2));
  p.styledAs = after.style || p.styledAs || '';
  p.stature = stature(p.record);
  const lvl = expectationLevel(p.stature);
  p.expect = { level: lvl, label: EXPECTATION[lvl].label };
  p.bannerMismatch = after.mismatch ? { banner: after.mismatch.banner, label: after.mismatch.label, entry: after.mismatch.entry } : p.bannerMismatch || null;
  p.recordAddedWeek = state.week;
  settlePeople(state, world, { only: e.id, weight: 0.5 });
  writeBio(state, world);
  // newly public: the papers and the game master hear of it this turn
  (state.recordNews ||= []).push({ week: state.week, entry: e.id, text: `${p.name}, it turns out, was ${titleOf(e)} ${spanLong(e)}.` });
  state.log.push({ week: state.week, type: 'record_added', ref: e.id, text: titleOf(e) });
  return { ok: true, entry: e, style: p.styledAs };
}
/** Fix a date, a place or a detail of an office already told (same checks; the people it implied stay). */
export function amendRecord(state, world, id, patch) {
  const p = state.player;
  const e = (p.record || []).find((x) => x.id === id);
  if (!e) return { ok: false, error: 'No such chapter.' };
  const next = normalizeEntry(playerAsChoices(p), { ...e, ...Object.fromEntries(Object.entries(patch || {}).filter(([k]) => ['from', 'to', 'place', 'known', 'title', 'began', 'ended', 'portfolio', 'banner'].includes(k))) });
  if (e.current) { next.to = null; next.ended = 'still'; }
  else if (next.to == null) return { ok: false, error: 'That chapter is closed; give it an end.' };
  const clash = contradicts(state, world, next);
  if (clash) return { ok: false, error: clash };
  const chk = checkRecord(world, { ...playerAsChoices(p), record: p.record.map((x) => (x.id === id ? next : x)) });
  const mine = chk.issues.filter((i) => i.entry === id);
  if (mine.length) return { ok: false, error: mine[0].text, fixes: mine[0].fixes };
  Object.assign(e, next);
  p.styledAs = styleAs(p.record) || '';
  p.present = presentOffice(world, playerAsChoices(p)) || p.present || presentDefault(world, { position: p.position, party: p.party, hometown: p.hometown }, p.home) || null;
  writeBio(state, world);
  return { ok: true, entry: e };
}
/** A new detail may not contradict what has already happened in the game: a chair the game has shown someone in. */
function contradicts(state, world, e) {
  const p = state.player;
  if ((e.to ?? GAME_YEAR + 1) > GAME_YEAR) return 'That would still be going on now, and everyone would have noticed.';
  if (e.kind === 'former_mp' && e.place) {
    const r = (world.ridings || []).find((x) => x.name === e.place);
    if (r && e.to >= GAME_YEAR && state.ridings?.[r.id]?.mp && state.ridings[r.id].mp !== p.id) return `${r.name} has had its member in this Parliament from the first day: your time there ended before 1979.`;
  }
  if ((p.position || 'mp') === 'mp' && p.electedOn && e.kind === 'senator') return 'You sit in the Commons; nobody has left the Senate to do that in living memory.';
  const told = (state.canon || []).some((c) => !c.record && typeof c.fact === 'string' && c.fact.includes(p.name) && /never held|first time in public office|no record/.test(c.fact));
  if (told) return 'The game has already said, in so many words, that you had never held office. That stands.';
  return null;
}
/**
 * A save from before the builder: give its character a biography written from what the save already holds (a
 * typed one is kept, first, as the player's own), and the empty shelves a record and its people live on. The
 * sheet is not touched. Safe to call on every load.
 */
export function adoptOldSave(state, world) {
  const p = state?.player;
  if (!p || p.bioMeta) return false;
  p.record ||= []; p.recordPeople ||= []; p.cityStanding ||= {}; p.provincialStanding ||= {};
  if (p.styledAs == null) p.styledAs = '';
  if (!p.expect) p.expect = { level: 0, label: EXPECTATION[0].label };
  const typed = typeof p.bio === 'string' ? p.bio : '';
  writeBio(state, world, { meta: null, typed });
  return true;
}
/** The player's lines for a forum signature: the office the press names them by, and what they did before. */
export function sigLines(state, world) {
  const p = state.player;
  if (!p?.life || p.life.fromSheet) return null;
  const out = [];
  const top = (p.record || []).filter((e) => OFFICES[e.kind]).sort((a, b) => officeWeight(b) - officeWeight(a))[0];
  if (p.styledAs && top) out.push(`${cap(p.styledAs.replace(/^the /, ''))}${top.to != null ? ` (${top.from}–${String(top.to).slice(2)})` : ` since ${top.from}`}`);
  const r = p.ridingDeferred ? null : world?.ridingById?.[p.ridingId];
  const trades = [p.life.trade, p.life.trade2].filter((t) => TRADES[t]).map((t) => tradeLabel(t, p.life.homeProv || r?.prov, p.gender).replace(/ or .*/, ''));
  if (trades.length) out.push(`${trades.join(' and ')}${p.hometown ? `, ${p.hometown}` : ''}`);
  else if (p.hometown && !out.length) out.push(`Of ${p.hometown}`);
  return out;
}
/** A short line of biography for under the player's posts (the press kit, cut to a signature's length). */
export function sigBio(state) {
  const kit = String(state.player?.bioKit || '');
  const rest = sentences(kit).slice(1, 3).join(' ');
  return rest.length > 220 ? `${rest.slice(0, 217).replace(/\s+\S*$/, '')}…` : rest;
}
