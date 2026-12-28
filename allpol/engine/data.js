// World loader (ARCH §3 data.js, §4). Loads data/*.json (fetch in the browser, fs in Node), falls back to the
// fixture mini-world (tests/fixtures/data/) for CONTENT files that do not exist yet, and derives indexes.
// SOURCE files (ridings-1979.json, people-1979.json, machinery-1979.json, economy-1979.json) are read as they are;
// where CONTENT's built files (ridings.json, npcs-mps.json, npcs-core.json) are missing, equivalent records are
// derived here so the engine runs on the real 282 ridings and the real 1979 members. Light checks; it reports
// missing files instead of crashing.
import { registerIssues } from './issuemeta.js';
import { mainPortfolio } from './util.js';
import { ridingIds, realId, slug, PROVINCES, PARTIES } from './ids.js';
import { TRAVEL_BAND, OTTAWA_AREA } from './rules/activities.js';
import { travelFor } from './office.js';
import { PARTY_IDEOLOGY, REGION_OFFSETS, AXES } from './rules/npcTraits.js';
import { DEFAULT_CALENDAR } from './time.js';
import { rngFrom } from './rng.js';

export const SOURCE_FILES = ['ridings-1979.json', 'people-1979.json', 'machinery-1979.json', 'economy-1979.json'];
export const CONTENT_FILES = ['ridings.json', 'npcs-mps.json', 'npcs-core.json', 'npcs-fictional.json', 'names.json', 'archetypes.json',
  'calendar-1979.json', 'anchors-1979.json', 'branch-cards.json', 'event-templates.json', 'arcs.json', 'cards.json', 'storylets.json',
  'outlets.json', 'templates-text.json', 'canned-lines.json', 'factpack-1979.json', 'lexicon.json', 'issues-1979.json',
  'provinces.json', 'cities.json', 'milestones.json', 'cartoon-captions.json', 'world-1979-1984.json', 'parties.json', 'pollsters.json', 'calendar-1979-1990.json'];
/**
 * The files of the new rules, named once: they come with a game that plays by them (loadGameData), never with the title
 * and never with a game that does not. One that is absent counts as empty. The files of the matters are named by their
 * own index, data/matters/index.json, so that a batch adds one without touching this list.
 */
export const GAME_FILES = Object.freeze({ index: 'matters/index.json', voices: 'voices.json', opening: 'opening.json', markedDays: 'marked-days.json', countIssues: 'count-issues.json', keepSeats: 'keep-seats.json' });
// Files the fixture mini-world provides when CONTENT's are absent (the rest are derived from SOURCE files).
const FIXTURE_OK = new Set(['npcs-fictional.json', 'names.json', 'archetypes.json', 'calendar-1979.json', 'anchors-1979.json', 'branch-cards.json',
  'event-templates.json', 'arcs.json', 'cards.json', 'storylets.json', 'outlets.json', 'templates-text.json', 'canned-lines.json',
  'factpack-1979.json', 'lexicon.json', 'issues-1979.json', 'milestones.json', 'cartoon-captions.json', 'cartoon-scenes.json']);

const isNode = typeof process !== 'undefined' && !!process.versions?.node && typeof window === 'undefined';

async function makeReader({ fetchImpl }) {
  if (fetchImpl || !isNode) {
    const f = fetchImpl || globalThis.fetch.bind(globalThis);
    return async (url) => {
      try {
        const r = await f(url);
        if (!r.ok) return null;
        return await r.json();
      } catch { return null; }
    };
  }
  const fs = await import('node:fs/promises');
  const { fileURLToPath } = await import('node:url');
  return async (url) => {
    try {
      const p = url.startsWith('file:') ? fileURLToPath(url) : url;
      return JSON.parse(await fs.readFile(p, 'utf8'));
    } catch { return null; }
  };
}

const joinUrl = (base, file) => (base.endsWith('/') ? base : base + '/') + file;

/**
 * Load the world.
 * @param {{base?: string, fallbackBase?: string|null, assetsBase?: string, fetchImpl?: Function, raw?: object}} opts
 *   raw: pre-loaded {file: json} (tests); base defaults to ../data/ next to this module.
 */
export async function loadWorld(opts = {}) {
  const base = opts.base || new URL('../data/', import.meta.url).href;
  const fallbackBase = opts.fallbackBase === undefined ? new URL('../tests/fixtures/data/', import.meta.url).href : opts.fallbackBase;
  const assetsBase = opts.assetsBase || new URL('../assets/', import.meta.url).href;
  const read = await makeReader(opts);
  const files = {}, sources = {};
  const all = [...SOURCE_FILES, ...CONTENT_FILES];
  await Promise.all(all.map(async (f) => {
    if (opts.raw && f in opts.raw) { files[f] = opts.raw[f]; sources[f] = 'raw'; return; }
    let j = await read(joinUrl(base, f));
    if (j) { files[f] = j; sources[f] = 'data'; return; }
    if (fallbackBase && FIXTURE_OK.has(f)) {
      j = await read(joinUrl(fallbackBase, f));
      if (j) { files[f] = j; sources[f] = 'fixture'; return; }
    }
    sources[f] = 'missing';
  }));
  let scenes = opts.raw?.['cartoon-scenes.json'] || await read(joinUrl(assetsBase, 'cartoon-scenes.json'));
  sources['cartoon-scenes.json'] = scenes ? 'assets' : 'missing';
  if (!scenes && fallbackBase) { scenes = await read(joinUrl(fallbackBase, 'cartoon-scenes.json')); if (scenes) sources['cartoon-scenes.json'] = 'fixture'; }
  files['cartoon-scenes.json'] = scenes;
  const world = buildWorld(files, sources);
  // where the files came from, for the ones that come later (never listed, never saved)
  Object.defineProperty(world, '_loadedWith', { value: { base, fetchImpl: opts.fetchImpl, raw: opts.raw }, enumerable: false });
  return world;
}

const list = (x, ...keys) => { if (Array.isArray(x)) return x; for (const k of keys) if (Array.isArray(x?.[k])) return x[k]; return []; };
/** What the new rules read from the data, when none of it is there. */
const noGameData = () => ({ loaded: false, index: {}, matters: [], things: {}, december: null, voices: {}, opening: {}, markedDays: [], countIssues: {}, keepSeats: [], missing: [] });
/**
 * Load the files of the new rules into world.game, once. {index, matters (all of them, in the index's order), things,
 * december, voices, opening, markedDays, countIssues, keepSeats, missing (the files that were not there)}.
 */
export async function loadGameData(world, opts = {}) {
  if (world.game?.loaded) return world.game;
  const from = { ...(world._loadedWith || {}), ...opts };
  const base = from.base || new URL('../data/', import.meta.url).href;
  const read = await makeReader(from);
  const G = noGameData();
  const get = async (f) => { const j = from.raw && f in from.raw ? from.raw[f] : await read(joinUrl(base, f)); if (j == null) G.missing.push(f); return j; };
  const files = Object.fromEntries(await Promise.all(Object.entries(GAME_FILES).map(async ([k, f]) => [k, await get(f)])));
  Object.assign(G, { index: files.index || {}, voices: files.voices || {}, opening: files.opening || {}, countIssues: files.countIssues || {}, markedDays: list(files.markedDays, 'days'), keepSeats: list(files.keepSeats, 'ridings') });
  const inside = async (f) => (f ? get(`matters/${f}`) : null);
  const [things, december, ...lists] = await Promise.all([inside(G.index.things), inside(G.index.december), ...list(G.index, 'files').map(inside)]);
  G.things = things?.things || {}; G.december = december || null;
  G.matters = lists.flatMap((x) => list(x, 'matters'));
  G.missing.sort(); G.loaded = true;
  world.game = G;
  return G;
}

// ------------------------------------------------------------------ helpers
const normName = (n) => {
  // "OGLE, Bob" -> "Bob Ogle" (a quirk in the SOURCE file); leaves everything else alone.
  const m = /^([A-ZÀ-Ý'\-]{2,}), (.+)$/.exec(String(n || '').trim());
  if (!m) return String(n || '').trim();
  const last = m[1].charAt(0) + m[1].slice(1).toLowerCase();
  return `${m[2]} ${last}`;
};
const sumObj = (a, b) => { for (const k of Object.keys(b)) a[k] = (a[k] || 0) + (b[k] || 0); return a; };
const shareOf = (votes) => {
  const tot = Object.values(votes).reduce((s, v) => s + v, 0) || 1;
  return Object.fromEntries(PARTIES.map((p) => [p, (votes[p] || 0) / tot]));
};
// The ten women elected in 1979 [firm count, DESIGN §12.1]; names checked against the data at load.
const WOMEN_1979 = ['Flora MacDonald', 'Pauline Jewett', 'Margaret Mitchell', 'Monique Bégin', 'Jeanne Sauvé', 'Aideen Nicholson',
  'Coline Campbell', 'Ursula Appolloni', 'Céline Hervieux-Payette', 'Diane Stratas', 'Simma Holt', 'Jean Pigott', 'Eva Côté'];

/** Assemble the World from loaded files. Exported for tests that build a world from objects. */
export function buildWorld(files, sources = {}) {
  const W = {
    meta: { sources, dataVersion: 'engine-derived@2', warnings: [] },
    game: noGameData(),          // the files of the new rules (loadGameData): empty until a game plays by them
    economySource: files['economy-1979.json'] || null,
    machinery: files['machinery-1979.json'] || null,
    people: files['people-1979.json'] || null,
    calendar: files['calendar-1979.json'] || DEFAULT_CALENDAR,
    anchors: arr(files['anchors-1979.json']),
    branchCards: arr(files['branch-cards.json']),
    eventTemplates: arr(files['event-templates.json']),
    arcTemplates: arr(files['arcs.json']),
    cards: arr(files['cards.json']),
    storylets: arr(files['storylets.json']),
    outletsRaw: files['outlets.json'] || {},
    templates: files['templates-text.json'] || {},
    cannedLines: arr(files['canned-lines.json']),
    factpack: arr(files['factpack-1979.json']),
    lexicon: files['lexicon.json'] || { anachronisms: [], periodWords: [], misconductTerms: [], partyLines: {} },
    issues: arr(files['issues-1979.json']),
    provincesData: arr(files['provinces.json']),
    citiesData: arr(files['cities.json']),
    milestones: arr(files['milestones.json']),
    cartoonCaptions: files['cartoon-captions.json'] || {},
    cartoonScenes: arr(files['cartoon-scenes.json']),
    worldSeries: files['world-1979-1984.json'] || null,
    archetypes: arr(files['archetypes.json']),
    names: files['names.json'] || null,
    partiesData: arr(files['parties.json']),
    pollstersData: arr(files['pollsters.json']),
    calendarLong: files['calendar-1979-1990.json'] || null,
  };
  buildRidings(W, files);
  buildNpcs(W, files);
  buildOutlets(W);
  W.anchorsByWeek = {};
  for (const a of W.anchors) (W.anchorsByWeek[a.week] ||= []).push(a);
  W.milestoneById = Object.fromEntries(W.milestones.map((m) => [m.id, m]));
  W.cardById = Object.fromEntries(W.cards.map((c) => [c.id, c]));
  W.arcById = Object.fromEntries(W.arcTemplates.map((a) => [a.id, a]));
  W.templateById = Object.fromEntries(W.eventTemplates.map((t) => [t.id, t]));
  W.branchById = Object.fromEntries(W.branchCards.map((b) => [b.id, b]));
  W.storyletById = Object.fromEntries(W.storylets.map((s) => [s.id, s]));
  W.sceneById = Object.fromEntries(W.cartoonScenes.map((s) => [s.id, s]));
  W.issueById = Object.fromEntries(W.issues.map((s) => [s.id, s]));
  registerIssues(W.issues);
  return W;
}
function arr(x) { return Array.isArray(x) ? x : (x && Array.isArray(x.items) ? x.items : []); }

// ------------------------------------------------------------------ ridings
function buildRidings(W, files) {
  const built = arr(files['ridings.json']);
  const src = arr(files['ridings-1979.json']);
  const srcById = new Map();
  if (src.length) { const ids = ridingIds(src); for (const r of src) srcById.set(ids.get(r), r); }
  let list;
  if (built.length) {
    list = built.map((r) => ({ ...r, ...extraFromSource(srcById.get(r.id)) }));
  } else {
    list = [...srcById.entries()].map(([id, r]) => deriveRiding(id, r));
  }
  list.sort((a, b) => (a.id < b.id ? -1 : 1));
  W.ridings = list;
  // real travel time from Ottawa (owner feedback 7 Dec): the weekly trip home is the round trip
  for (const r of list) { const t = travelFor(r); r.travel = t; if (r.travelBand !== 0) r.travelBand = t.roundTrip; }
  W.ridingById = Object.fromEntries(list.map((r) => [r.id, r]));
  W.ridingsByProv = {};
  for (const r of list) (W.ridingsByProv[r.prov] ||= []).push(r.id);
  // aggregates for Gallup seeding and the 1980 replay
  const nat79 = {}, nat80 = {}, prov79 = {}, prov80 = {};
  for (const r of list) {
    sumObj(nat79, r.votes1979 || {}); sumObj(nat80, r.votes1980 || {});
    sumObj(prov79[r.prov] ||= {}, r.votes1979 || {}); sumObj(prov80[r.prov] ||= {}, r.votes1980 || {});
  }
  W.vote1979 = shareOf(nat79); W.vote1980 = shareOf(nat80);
  W.provVote1979 = Object.fromEntries(Object.entries(prov79).map(([k, v]) => [k, shareOf(v)]));
  W.provVote1980 = Object.fromEntries(Object.entries(prov80).map(([k, v]) => [k, shareOf(v)]));
  const reg79 = {}, reg80 = {}, regTot = {};
  for (const r of list) {
    sumObj(reg79[r.region] ||= {}, r.votes1979 || {}); sumObj(reg80[r.region] ||= {}, r.votes1980 || {});
    regTot[r.region] = (regTot[r.region] || 0) + Object.values(r.votes1979 || {}).reduce((s, v) => s + v, 0);
  }
  W.regionVote1979 = Object.fromEntries(Object.entries(reg79).map(([k, v]) => [k, shareOf(v)]));
  W.regionVote1980 = Object.fromEntries(Object.entries(reg80).map(([k, v]) => [k, shareOf(v)]));
  const natTot = Object.values(regTot).reduce((s, v) => s + v, 0) || 1;
  W.regionWeight = Object.fromEntries(Object.entries(regTot).map(([k, v]) => [k, v / natTot]));
  W.seats1979 = {};
  for (const r of list) W.seats1979[r.winner1979] = (W.seats1979[r.winner1979] || 0) + 1;
}
function votesFrom(shares, total) {
  return Object.fromEntries(PARTIES.map((p) => [p, Math.round(((shares?.[p] || 0) / 100) * (total || 0))]));
}
function extraFromSource(r) {
  if (!r) return {};
  return {
    votes1979: r.votes1979 || votesFrom(r.shares1979, r.totalValidVotes1979),
    votes1980: r.result1980?.votes ? Object.fromEntries(PARTIES.map((p) => [p, r.result1980.votes[p] || 0])) : votesFrom(r.result1980?.shares, r.result1980?.totalValidVotes),
  };
}
function deriveRiding(id, r) {
  const prov = r.provinceCode;
  const sh = r.shares1979 || {};
  const tot = PARTIES.reduce((s, p) => s + (sh[p] || 0), 0) || 100;
  const baseShares = Object.fromEntries(PARTIES.map((p) => [p, (sh[p] || 0) / tot]));
  const s80 = r.result1980?.shares || {};
  const t80 = PARTIES.reduce((s, p) => s + (s80[p] || 0), 0) || 100;
  return {
    id, name: r.name, prov, region: r.region, setting: r.setting, language: r.language, margin: r.margin,
    marginPct: r.margin1979Pct ?? null, electors: r.electors1979 ?? null, baseShares,
    winner1979: r.winner1979, winner1979Name: normName(r.winner1979Name), mpNpcId: realId(normName(r.winner1979Name)),
    locked: false, heldBy: null, lockReason: null,
    travelBand: OTTAWA_AREA.includes(r.name) ? 0 : (TRAVEL_BAND[r.region] ?? 8),
    personalVote: null,
    shares1980: Object.fromEntries(PARTIES.map((p) => [p, (s80[p] || 0) / t80])), winner1980: r.result1980?.winner || null,
    winner1980Name: r.result1980?.winnerName || null,
    conf: { winner1979: r.confidence?.winner1979 || '?', shares: r.confidence?.votes1979 || '?', setting: r.confidence?.setting || '?' },
    ...extraFromSource(r),
  };
}

// ------------------------------------------------------------------ people
function bornYear(p) { return p?.born ? +String(p.born).slice(0, 4) : null; }

function buildNpcs(W, files) {
  const npcs = {};
  const people = W.people;
  const peopleIdx = people?.people || {};
  const byName = {};
  for (const p of Object.values(peopleIdx)) byName[slug(p.name)] = p;
  const mpsByRiding = {};
  for (const m of people?.mps || []) mpsByRiding[slug(m.riding)] = m;
  const women = new Set(WOMEN_1979.map(slug));

  // 1. Sitting MPs: CONTENT's npcs-mps.json, else derived from ridings + people-1979.
  const builtMps = arr(files['npcs-mps.json']);
  if (builtMps.length) for (const n of builtMps) npcs[n.id] = normNpc({ ...n });
  else {
    for (const r of W.ridings) {
      const pm = mpsByRiding[slug(r.name)];
      const name = r.winner1979Name;
      const pp = (pm && peopleIdx[pm.personId]) || byName[slug(name)];
      npcs[r.mpNpcId] = {
        id: r.mpNpcId, name, real: true, verified: pm?.confidence || 'wikipedia', wiki: pp?.wikiTitle || name,
        party: r.winner1979, ridingId: r.id, prov: r.prov, region: r.region, firstElected: pm?.firstElected ? +pm.firstElected : null,
        born: bornYear(pp), deathDate: pp?.died || null, gender: women.has(slug(name)) ? 'f' : 'm', genderConf: 'est',
        tier: 'B', anchor: 'soft', status: 'active', roles: [{ office: 'mp', ridingId: r.id, since: '1979-05-22', conf: 'firm' }],
        guardrails: 'Play as the 1979 public figure; never invent private misconduct, health or family events.',
        derived: true,
      };
    }
  }
  // 2. Ministry and House officers from people-1979 (or machinery) when npcs-core.json is absent.
  const core = arr(files['npcs-core.json']);
  const ministry = [];
  const cab = people?.cabinet?.ministers || [];
  const ridingByName = Object.fromEntries(W.ridings.map((r) => [slug(r.name), r]));
  for (const m of cab) {
    const r = m.riding ? ridingByName[slug(m.riding)] : null;
    const id = r ? r.mpNpcId : realId(m.name);
    const portfolios = (m.portfolios || []).map((p) => p.portfolio);
    ministry.push({ npcId: id, name: r ? npcs[id]?.name || m.name : m.name, house: m.house, ridingId: r?.id || null, prov: r?.prov || provCode(m.province), portfolios, title: mainPortfolio(portfolios) || 'Minister' });
    if (!npcs[id]) {
      const pp = peopleIdx[m.personId];
      npcs[id] = { id, name: m.name, real: true, verified: 'wikipedia', wiki: pp?.wikiTitle || m.name, party: 'PC', ridingId: null, prov: provCode(m.province),
        born: bornYear(pp), deathDate: pp?.died || null, gender: women.has(slug(m.name)) ? 'f' : 'm', tier: 'A', anchor: 'soft', status: 'active',
        roles: [{ office: 'senator', since: '1979-06-04', conf: 'firm' }], guardrails: 'Play as the 1979 public figure; never invent private misconduct, health or family events.', derived: true };
    }
    const n = npcs[id];
    n.roles = [...(n.roles || []).filter((x) => x.office !== 'minister'), ...portfolios.map((p) => ({ office: 'minister', file: p, since: '1979-06-04', conf: 'firm' }))];
    n.tier = n.tier === 'B' ? 'A' : n.tier;
    n.ministerTitle = shortTitle(portfolios[0] || 'Minister');
  }
  W.ministry = ministry;
  // House officers, leaders
  const ho = people?.houseOfficers || {};
  W.houseOfficers = {};
  for (const [k, v] of Object.entries(ho)) {
    if (!v?.name) continue;
    const r = v.riding ? ridingByName[slug(v.riding)] : null;
    const id = r ? r.mpNpcId : realId(v.name);
    W.houseOfficers[k] = id;
    if (npcs[id]) { npcs[id].roles.push({ office: k, since: v.since || '1979', conf: v.confidence === 'verified' ? 'firm' : 'fairly_sure' }); }
  }
  W.partyLeaders = {};
  for (const l of people?.partyLeaders || []) {
    const id = realId(l.name);
    const found = npcs[id] ? id : Object.keys(npcs).find((k) => slug(npcs[k].name) === slug(l.name));
    if (found) { W.partyLeaders[l.party] = found; npcs[found].roles.push({ office: 'leader', since: l.since, conf: 'firm' }); }
  }
  if (!W.partyLeaders.PC) W.partyLeaders.PC = 'npc_joe_clark';
  // Tier S defaults (DESIGN §11.2 spotlight for a PC player). npcs-core.json overrides everything below.
  const S = ['npc_joe_clark', 'npc_john_crosbie', 'npc_walter_baker', 'npc_flora_macdonald', 'npc_sinclair_stevens', 'npc_erik_nielsen',
    'npc_don_mazankowski', 'npc_ray_hnatyshyn', 'npc_fabien_roy', 'npc_pierre_trudeau', 'npc_ed_broadbent', 'npc_allan_maceachen'];
  if (W.houseOfficers.chiefGovernmentWhip) S.push(W.houseOfficers.chiefGovernmentWhip);
  for (const id of S) if (npcs[id]) npcs[id].tier = 'S';
  for (const n of Object.values(npcs)) if (n.party === 'SC' && n.ridingId) n.tier = n.tier === 'B' ? 'A' : n.tier;
  // Off-stage real figures present in the people index (Mulroney, Turner, Stanfield, the Governor General).
  const offstage = [['Brian Mulroney', 'PC', 'S'], ['John Turner', 'LIB', 'A'], ['Robert Stanfield', 'PC', 'A'], ['Edward Schreyer', null, 'A'], ['Tommy Douglas', 'NDP', 'A']];
  for (const [name, party, tier] of offstage) {
    const id = realId(name === 'Edward Schreyer' ? 'Ed Schreyer' : name);
    if (npcs[id]) continue;
    const pp = byName[slug(name)];
    if (!pp && !people) continue;
    npcs[id] = { id, name: name === 'Edward Schreyer' ? 'Ed Schreyer' : name, real: true, verified: 'wikipedia', wiki: pp?.wikiTitle || name, party, ridingId: null, prov: null,
      born: bornYear(pp), deathDate: pp?.died || null, gender: 'm', tier, anchor: 'soft', status: 'active', offstage: true,
      roles: [{ office: name === 'Edward Schreyer' ? 'governor_general' : 'private_citizen', since: '1979', conf: 'firm' }],
      guardrails: 'Play as the 1979 public figure; never invent private misconduct, health or family events.', derived: true };
  }
  for (const c of core) npcs[c.id] = normNpc({ ...(npcs[c.id] || {}), ...c, roles: mergeRoles(npcs[c.id]?.roles, c.roles) });
  // 3. Fictional people (reporters, deputy whips, lobbyists, confidant).
  // Two shapes accepted: CONTENT's {meta, people, ridingTemplates} or a flat array with `template: true` rows.
  const fx = files['npcs-fictional.json'];
  const fPeople = Array.isArray(fx) ? fx.filter((f) => !f.template) : arr(fx?.people);
  W.ridingPeopleTemplates = Array.isArray(fx) ? fx.filter((f) => f.template) : arr(fx?.ridingTemplates);
  for (const f of fPeople) {
    if (!f.id) continue;
    const kind = f.kind || f.archetype || 'staff';
    npcs[f.id] = { real: false, status: 'active', tier: f.tier || 'A', ...f, kind, archetype: f.archetype || (kind === 'deputy_whip' ? 'whip' : kind),
      outletId: f.outletId || f.outlet || null, region: f.region || f.regionKey || null };
  }
  // 4. Fill priors: ideology, stats, region, traits.
  for (const n of Object.values(npcs)) {
    if (!n.region && n.ridingId) n.region = W.ridingById[n.ridingId]?.region;
    if (!n.prov && n.ridingId) n.prov = W.ridingById[n.ridingId]?.prov;
    const rng = rngFrom(4242, n.id);
    if (!n.ideology) {
      const base = PARTY_IDEOLOGY[n.party || 'OTH'] || PARTY_IDEOLOGY.OTH;
      const off = REGION_OFFSETS[n.region] || {};
      n.ideology = Object.fromEntries(AXES.map((a) => [a, Math.round(Math.max(-100, Math.min(100, (base[a] || 0) + (off[a] || 0) + rng.normal(0, 12))))]));
    }
    if (!n.stats) n.stats = { debate: rng.int(35, 70), organization: rng.int(35, 70), media: rng.int(30, 65), policy: rng.int(35, 70), fundraising: rng.int(30, 65), integrity: rng.int(50, 85), profile: n.tier === 'S' ? rng.int(50, 90) : rng.int(5, 35), health: rng.int(65, 90) };
    if (!n.traits) n.traits = n.real ? [] : [];
    if (!n.ambition) n.ambition = { target: n.roles?.some((r) => r.office === 'minister') ? 'senior' : 'cabinet', drive: rng.int(30, 75), horizonWeeks: 52 };
    if (!n.gender) n.gender = '?';
  }
  W.npcs = npcs;
  W.npcsByParty = {};
  for (const n of Object.values(npcs)) if (n.party) (W.npcsByParty[n.party] ||= []).push(n.id);
  W.mpByRiding = Object.fromEntries(W.ridings.map((r) => [r.id, r.mpNpcId]));
  // regional ministers: the senior Commons minister from each province (first in cabinet order) [design value]
  W.regionalMinisters = {};
  for (const m of ministry) if (m.prov && m.house === 'Commons' && !W.regionalMinisters[m.prov] && m.npcId !== W.partyLeaders.PC) W.regionalMinisters[m.prov] = m.npcId;
  // Locks (§3.3): leaders, ministers, Speaker, House officers, anchored figures. ridings.json's own locks win.
  if (!arr(files['ridings.json']).length) {
    const lock = (rid, by, why) => { const r = W.ridingById[rid]; if (r && !r.locked) { r.locked = true; r.heldBy = by; r.lockReason = why; } };
    for (const [p, id] of Object.entries(W.partyLeaders)) { const n = npcs[id]; if (n?.ridingId) lock(n.ridingId, id, 'leader'); }
    for (const m of ministry) if (m.ridingId) lock(m.ridingId, m.npcId, 'minister');
    for (const [k, id] of Object.entries(W.houseOfficers)) { const n = npcs[id]; if (n?.ridingId) lock(n.ridingId, id, k === 'speaker' ? 'speaker' : 'house_officer'); }
    const pa = W.ridings.find((r) => r.name === 'Prince Albert');
    if (pa) { lock(pa.id, pa.mpNpcId, 'anchor'); pa.personalVote = { party: 'PC', pts: 12, conf: 'est' }; }
  }
  // Women count check (DESIGN §12.1: ten women among the 282).
  const nW = W.ridings.filter((r) => npcs[r.mpNpcId]?.gender === 'f').length;
  if (nW && nW !== 10) W.meta.warnings.push(`women among 1979 MPs found: ${nW} (expected 10; gender is [est] until CONTENT's npcs-mps.json)`);
}
// CONTENT's records differ slightly from the derived ones (roles1979, died); normalize to one shape.
function normNpc(n) {
  if (!Array.isArray(n.roles)) n.roles = Array.isArray(n.roles1979) ? n.roles1979.map((r) => (typeof r === 'string' ? { office: r, conf: 'fairly_sure' } : r)) : [];
  if (n.ridingId && !n.roles.some((r) => r.office === 'mp')) n.roles.unshift({ office: 'mp', ridingId: n.ridingId, since: '1979-05-22', conf: 'firm' });
  if (n.deathDate === undefined) n.deathDate = n.died || null;
  if (!n.status) n.status = 'active';
  if (n.real && !n.guardrails) n.guardrails = 'Play as the 1979 public figure; never invent private misconduct, health or family events.';
  if (n.real) { delete n.secrets; delete n.hiddenRole; }
  return n;
}
function mergeRoles(a = [], b) {
  if (!Array.isArray(b)) return a;
  const key = (r) => `${r.office}|${r.file || ''}`;
  const m = new Map(a.map((r) => [key(r), r]));
  for (const r of b) m.set(key(r), r);
  return [...m.values()];
}
function provCode(p) {
  if (!p) return null;
  if (PROVINCES.includes(p)) return p;
  const m = { Alberta: 'AB', 'British Columbia': 'BC', Manitoba: 'MB', 'New Brunswick': 'NB', Newfoundland: 'NL', 'Nova Scotia': 'NS', Ontario: 'ON', 'Prince Edward Island': 'PE', Quebec: 'QC', Saskatchewan: 'SK', Yukon: 'YT', 'Northwest Territories': 'NT' };
  return m[p] || null;
}
function shortTitle(t) {
  return String(t).replace(/^Minister responsible for /, 'Minister for ').slice(0, 40);
}

// ------------------------------------------------------------------ outlets
function buildOutlets(W) {
  const o = W.outletsRaw || {};
  W.outlets = arr(o.outlets);
  W.outletById = Object.fromEntries(W.outlets.map((x) => [x.id, x]));
  W.voices = arr(o.voices);
  W.pollster = o.pollster || { name: 'Canadian Opinion Research', conf: 'fictional' };
  W.tv = o.tv || W.outlets.find((x) => x.kind === 'tv') || null;
  W.radioPattern = o.radioPattern || { name: '{town} AM radio', show: 'the morning open-line show', showTitle: 'Morning open line', conf: 'generic' };
  W.localPatterns = o.localPatterns || { weekly: '{town} Examiner', hebdo: "L'Hebdo de {town}" };
}
