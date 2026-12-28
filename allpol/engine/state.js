// The state shape (ARCH §5), the migrate chain and the invariants. Everything in a state is plain JSON.
import { METER_RANGES } from './rules/thresholds.js';
import { SCHEMA_VERSION } from './gm-schemas.js';
import { personKind } from './ids.js';

export const SAVE_VERSION = 1;

/** Read a dotted path ("player.meters.leader.loyalty"). */
export function getPath(obj, path) {
  let o = obj;
  for (const k of String(path).split('.')) { if (o == null) return undefined; o = o[k]; }
  return o;
}
/** Write a dotted path, creating objects on the way. */
export function setPath(obj, path, value) {
  const ks = String(path).split('.');
  let o = obj;
  for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; }
  o[ks[ks.length - 1]] = value;
}

/**
 * An empty state with every top-level key present. creation.finalize() fills the player and the world parts.
 * @param {object} world
 * @param {{seed?: number}} opts
 */
export function newState(world, { seed = 1 } = {}) {
  return {
    version: SAVE_VERSION, dataVersion: world?.meta?.dataVersion || 'unknown', schema: SCHEMA_VERSION,
    seed: seed >>> 0, week: 0, date: '1979-06-04', era: 'A', phase: 'creation',
    settings: {
      historicalDeaths: true, playerDeath: false, director: 'front_page',
      content: { corruption: 'full', adult: false, onScreenDeath: false, satire: 'sharp' },
      uiLang: 'en', gmMode: 'auto', realBackbenchers: true, turnWeeks: 2, level: 'normal',
    },
    circle: { active: 'pc_0', members: ['pc_0'], legacy: [], hallOfFame: [] },
    player: null,
    parties: {}, polls: { latest: null, national: null, history: [], drivers: [], doorstep: [], published: [] },
    economy: null, npcs: {}, generated: {}, nextGenId: 1, ridings: {},
    house: { session: 0, sitting: false, qpRoster: {}, committees: {}, orderPaper: [], pendingVotes: [], divisions: [], deal: { SC: { terms: [], score: 0, partyStatusCountdown: 6, publicity: 0 } }, byElections: {}, selection: [] },
    provinces: {}, cities: {}, outlets: {},
    arcs: {}, anchors: {}, events: { fired: [], cooldowns: {}, candidates: [], pending: [] },
    divergence: { govt: 0, 'leaders.PC': 0, 'leaders.LIB': 0, 'leaders.NDP': 0, 'leaders.SC': 0, quebec: 0, energy: 0, constitution: 0, economy: 0 },
    flags: {},
    threads: {}, nextThreadId: 1, allowance: { week: 0, used: 0, cap: 24 },
    inbox: { slips: [], letters: [], invitations: [], storylets: [] },
    hand: [], deck: { discards: [], seen: {} },
    press: { frontPages: {}, gossip: {}, commentary: {}, hansard: [], clips: [], feed: {}, scrapbook: [], playerStories: {} },
    milestones: [], briefing: null, ledger: {}, wraps: {}, canon: [], chronicles: [], log: [],
    aiResults: {}, held: [], precedents: [], adBank: [], queue: [], pendingRegard: [], openersNext: [], pending: { coldMessages: [] },
    stats: { weeks: [], votes: { attended: 0, missed: 0 }, casesCleared: 0, promisesKept: 0, deals: 0, scrums: 0, speakerInterventions: 0, clips: 0, frontPages: 0, pickups: 0, threadsOpened: 0 },
    ending: null,
  };
}

/** Bring an older save to SAVE_VERSION. Every step is pure and additive. */
export function migrate(s) {
  if (!s || typeof s !== 'object') throw new Error('not a save');
  const out = s;
  if (out.version == null) out.version = 0;
  if (out.version > SAVE_VERSION) throw new Error(`save version ${out.version} is newer than this game (${SAVE_VERSION})`);
  if (out.version < 1) {
    // version 0 (pre-release drafts): fill any missing top-level keys from a fresh state.
    const fresh = newState(null, { seed: out.seed || 1 });
    for (const [k, v] of Object.entries(fresh)) if (!(k in out)) out[k] = v;
    out.version = 1;
  }
  // a player who put off choosing a riding once carried the capital's riding as a placeholder: now no riding, a home
  const p = out.player;
  if (p && p.ridingDeferred && p.ridingId) p.ridingId = null;
  if (p && !p.home) p.home = { prov: p.present?.prov || p.life?.homeProv || p.division || 'ON', town: p.present?.place || p.life?.hometown || (p.hometown && !/[—–]/.test(p.hometown) ? p.hometown : '') || 'Ottawa' };
  return out;
}

/**
 * Invariants (ARCH §5). Returns a list of messages; empty when the state is sound.
 * @param {object} state
 * @param {object} world
 */
export function checkInvariants(state, world) {
  const errs = [];
  const p = state.player;
  if (!p) return state.phase === 'creation' ? errs : ['no player'];
  for (const [path, [lo, hi]] of Object.entries(METER_RANGES)) {
    const v = getPath(p.meters, path);
    if (typeof v !== 'number' || Number.isNaN(v)) errs.push(`meter ${path} is not a number`);
    else if (v < lo - 1e-9 || v > hi + 1e-9) errs.push(`meter ${path}=${v} outside [${lo}, ${hi}]`);
  }
  for (const k of ['rumour', 'evidence', 'nerve']) {
    const v = p.menaces?.[k];
    if (typeof v !== 'number' || v < 0 || v > 10) errs.push(`menace ${k}=${v} outside [0, 10]`);
  }
  if (world?.ridings?.length) {
    const n = Object.keys(state.ridings).length;
    if (n !== world.ridings.length) errs.push(`ridings in state ${n} != ${world.ridings.length}`);
    const mine = Object.entries(state.ridings).filter(([, r]) => r.mp === p.id);
    // A player defeated in a general election (the continuation's 1980 vote) legitimately holds none.
    // Only a sitting member holds a riding: a candidate, Senator, staffer, journalist and the rest hold none.
    const allowed = (p.position && p.position !== 'mp') || state.ending?.kind === 'defeated' ? [0] : [1];
    if (!allowed.includes(mine.length)) errs.push(`player holds ${mine.length} ridings`);
    let seats = 0;
    for (const party of Object.keys(state.parties)) seats += state.parties[party].seats || 0;
    const vacant = Object.values(state.ridings).filter((r) => !r.mp).length;
    if (seats + vacant !== world.ridings.length) errs.push(`seats ${seats} + vacant ${vacant} != ${world.ridings.length}`);
  }
  if (p.displacedNpcId && state.npcs[p.displacedNpcId]?.status !== 'absent_from_world') errs.push('displaced MP is not absent');
  for (const t of Object.values(state.threads)) {
    for (const who of t.participants) if (who !== p.id && !npcExists(state, world, who)) errs.push(`thread ${t.id} names unknown ${who}`);
  }
  const used = state.allowance?.used ?? 0;
  if (used > (state.allowance?.cap ?? 24) + 1e-9) errs.push(`allowance ${used} over cap`);
  const planned = (p.hours?.plan || []).reduce((s, a) => s + a.hours, 0);
  if (state.phase === 'open' && planned > (p.hours?.free ?? Infinity) + 1e-9) errs.push(`plan ${planned}h over free ${p.hours.free}h`);
  return errs;
}
function npcExists(state, world, id) {
  const k = personKind(id);
  if (k === 'generated') return !!state.generated[id];
  return !!world?.npcs?.[id];
}
