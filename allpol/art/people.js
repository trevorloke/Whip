// People and their prints (style bible 2, section 7). A face is shown only as a photographic print the game truly
// holds. Whether a person's file holds one is decided by their ROLE, never by whether they are real or invented:
//   hold a print     the player; staff, aides, organisers and riding officers; press and broadcasters; lobbyists and
//                    local notables
//   hold none        holders of and candidates for public office (members, senators, ministers, leaders, premiers,
//                    mayors, officials), real or invented, unless the owner's "members' photographs" switch is on
// The prints come from two indexes, both owned by the art chain and both off until the owner says so:
//   assets/portraits/index.json   the library of invented people's portraits ({v:1, enabled, portraits})
//   assets/people/index.json      genuine archive photographs of real people ({v:1, enabled, people}); its `enabled`
//                                 is the members' photographs switch
// A library portrait is never given to an `npc_` id. Which library print a generated person holds is chosen once (by
// sex and age band, then a stable hash of the game's seed and the id, unique within a game) and stored in the save
// under state.prints = {v:1, by:{<person id>: <portrait id>}}, which only this module writes. A print never ages.
import { personKind } from '../engine/ids.js';
import { hash } from './util.js';

const EMPTY_LIB = { enabled: false, portraits: {} };
const EMPTY_PEOPLE = { enabled: false, people: {} };
let LIB = EMPTY_LIB;
let PEOPLE = EMPTY_PEOPLE;
let BASE = 'assets/';
let CTX = { state: null, cardOf: null };
const FAILED = new Set();   // portrait ids whose file failed to load this session
const FILE_RX = /^[a-z0-9][a-z0-9._-]*\.(avif|webp|png|jpe?g)$/i;

/** The library of invented people's portraits. Anything but {v:1, portraits:{}} reads as an empty, disabled library. */
export function setPortraitLibrary(index, { base } = {}) {
  LIB = index && index.v === 1 && index.portraits && typeof index.portraits === 'object' ? { enabled: index.enabled === true, portraits: index.portraits } : EMPTY_LIB;
  if (base) BASE = String(base).replace(/\/?$/, '/');
  return LIB.enabled ? Object.keys(LIB.portraits).length : 0;
}
/** Genuine archive photographs of real people; `enabled` is the owner's members' photographs switch. */
export function setPeoplePrints(index) {
  PEOPLE = index && index.v === 1 && index.people && typeof index.people === 'object' ? { enabled: index.enabled === true, people: index.people } : EMPTY_PEOPLE;
  return PEOPLE.enabled ? Object.keys(PEOPLE.people).length : 0;
}
/** True when the library is on (the builder's "Your photograph" step is there only then). */
export const libraryOn = () => LIB.enabled;
/** True when the owner's members' photographs switch is on. */
export const membersPhotographs = () => PEOPLE.enabled;
/**
 * The game the prints belong to: `state` (for the seed, the year, the player and the stored assignments) and
 * `cardOf(id)` (the person's record: kind and role). Call it again whenever a game starts or loads; null unbinds.
 */
export function bindPeople(ctx) { CTX = { state: ctx?.state || null, cardOf: typeof ctx?.cardOf === 'function' ? ctx.cardOf : null }; }
export function markPrintFailed(portraitId) { if (portraitId) FAILED.add(String(portraitId)); }
export function resetPrintFailures() { FAILED.clear(); }

// ---- the role rule
const OFFICE_KINDS = new Set(['mp', 'minister', 'leader', 'senator', 'premier', 'mayor', 'mla', 'candidate', 'deputy_whip', 'whip', 'speaker', 'official', 'judge', 'governor_general']);
const OFFICE_ROLES = new Set(['mp', 'minister', 'leader', 'senator', 'premier', 'mayor', 'reeve', 'candidate', 'leadership_candidate', 'provincial_member', 'regional_deputy_whip', 'notable_reeve_or_mayor', 'local_rival', 'official', 'predecessor', 'opponent', 'colleague']);
const PRESS_KINDS = new Set(['reporter', 'media']);
const PRESS_ROLES = new Set(['gallery_reporter', 'local_editor', 'phone_in_host', 'anchor', 'columnist', 'cartoonist', 'pollster', 'editor']);
const STAFF_KINDS = new Set(['staff', 'aide', 'organiser']);
const STAFF_ROLES = new Set(['association_president', 'treasurer_agent', 'legislative_assistant', 'secretary', 'constituency_staff', 'executive_assistant', 'party_organiser', 'campaign_chair', 'pmo_confidant', 'assistant', 'aide', 'switchboard']);
const LOCAL_ROLES = new Set(['notable_employer', 'notable_union', 'notable_clergy', 'notable_farm_or_fish', 'notable_community']);

const recordOf = (who) => {
  let c = null;
  try { c = who && who.id && CTX.cardOf ? CTX.cardOf(who.id) : null; } catch { c = null; }
  return { kind: who?.job?.kind ?? c?.kind ?? null, role: who?.job?.role ?? c?.role ?? null };
};

/**
 * printRole(who) -> 'player' | 'staff' | 'press' | 'lobbyist' | 'notable' | 'member' | null
 * The role in which a person's file holds a print, or null when it holds none. `who` is a Who ({id, kind, press, …});
 * the record's own kind and role come from who.job ({kind, role}) or from the bound game. A holder of or candidate
 * for public office holds none ('member' only while the members' photographs switch is on), and so does anybody
 * whose role is not known: when in doubt, no print.
 */
export function printRole(who) {
  if (!who || !who.id) return null;
  const id = String(who.id);
  const idKind = personKind(id);
  if (who.kind === 'player' || idKind === 'player') return 'player';
  const { kind, role } = recordOf(who);
  const office = OFFICE_KINDS.has(kind) || OFFICE_ROLES.has(role) || (idKind === 'real' && !PRESS_KINDS.has(kind) && !STAFF_KINDS.has(kind) && kind !== 'lobbyist');
  if (office) return PEOPLE.enabled ? 'member' : null;
  if (PRESS_KINDS.has(kind) || PRESS_ROLES.has(role)) return 'press';
  if (STAFF_KINDS.has(kind) || STAFF_ROLES.has(role)) return 'staff';
  if (kind === 'lobbyist' || role === 'lobbyist') return 'lobbyist';
  if (LOCAL_ROLES.has(role)) return 'notable';
  return null;
}

// ---- matching
export const AGE_BANDS = ['30 to 39', '40 to 49', '50 to 59', '60 and over'];
/** The age band a portrait is filed under for an age in years (under 30 files with the thirties). */
export const ageBand = (age) => (age >= 60 ? AGE_BANDS[3] : age >= 50 ? AGE_BANDS[2] : age >= 40 ? AGE_BANDS[1] : AGE_BANDS[0]);
const PRESENTS = { m: 'man', f: 'woman' };
const yearNow = () => { const d = String(CTX.state?.date || ''); const y = Number(d.slice(0, 4)); return y >= 1900 ? y : 1979; };
const store = (write) => {
  const st = CTX.state;
  if (!st) return null;
  const p = st.prints;
  if (p && p.v === 1 && p.by && typeof p.by === 'object') return p;
  if (!write) return null;
  st.prints = { v: 1, by: {} };
  return st.prints;
};
const usable = (pid) => { const e = pid && LIB.portraits[pid]; return e && e.files && !FAILED.has(pid) ? e : null; };

function libraryId(who, role) {
  const id = String(who.id);
  const idKind = personKind(id);
  // the player holds the photograph they chose in the builder (look: {v: 2, portrait}); an old drawn look is none
  if (role === 'player') { const look = who.look || (CTX.state?.player?.id === id ? CTX.state.player.look : null); const pid = look && look.v === 2 ? look.portrait : null; return usable(pid) ? pid : null; }
  // an authored invented person has a portrait made for them, filed under their own id, or none
  if (idKind === 'fictional') return usable(id) && LIB.portraits[id].set !== 'pool' ? id : null;
  if (idKind !== 'generated') return null;
  const by = store(false)?.by || {};
  if (by[id]) return usable(by[id]) ? by[id] : null;          // a print never changes: a lost file is no print
  const presents = PRESENTS[who.gender];
  if (!presents) return null;                                   // gender "?" gives no print
  const born = Number(who.born);
  const band = ageBand(born > 1800 ? yearNow() - born : 45);
  const taken = new Set(Object.values(by));
  const mine = CTX.state?.player?.look?.portrait;
  if (mine) taken.add(mine);
  const cell = Object.keys(LIB.portraits).filter((k) => { const e = LIB.portraits[k]; return e.set === 'pool' && e.presents === presents && e.age_band === band && e.files && !taken.has(k) && !FAILED.has(k); }).sort();
  if (!cell.length) return null;                                // an empty cell gives no print rather than a repeat
  const pid = cell[hash(`${CTX.state?.seed ?? 0}|${id}`) % cell.length];
  const s = store(true);
  if (s) s.by[id] = pid;
  return pid;
}

const fileUrl = (dir, name) => (typeof name === 'string' && FILE_RX.test(name) ? `${BASE}${dir}/${name}` : null);
function shape(dir, id, e, who) {
  const files = e.files || {};
  const widths = Object.keys(files).map(Number).filter((n) => n > 0 && fileUrl(dir, files[n])).sort((a, b) => a - b);
  if (!widths.length) return null;
  const c = e.credit || null;
  return {
    id, src: fileUrl(dir, files[widths[0]]), srcset: widths.map((n) => `${fileUrl(dir, files[n])} ${n}w`).join(', '),
    w: Number(e.w) || 512, h: Number(e.h) || 640, avg: typeof e.avg === 'string' && /^#[0-9a-f]{6}$/i.test(e.avg) ? e.avg : '#2B2A26',
    alt: `Photograph of ${who.name || 'the person'}`, credit: c && typeof c === 'object' ? c : null, real: dir === 'people',
  };
}

/**
 * portraitFor(who) -> { id, src, srcset, w, h, avg, alt, credit, real } | null
 * The print a person's file holds, or null. Never a library portrait for an `npc_` id: a real person shows only a
 * genuine archive print from the people layer, and only while it is switched on. With the library off, an invented
 * person holds none. A portrait whose file failed to load reads as none (the name object stands in).
 */
export function portraitFor(who) {
  if (!who || !who.id) return null;
  const role = printRole(who);
  if (!role) return null;
  const id = String(who.id);
  if (personKind(id) === 'real') {
    const e = PEOPLE.enabled ? PEOPLE.people[id] : null;
    return e && !FAILED.has(id) ? shape('people', id, e, who) : null;
  }
  if (!LIB.enabled) return null;
  const pid = libraryId(who, role);
  return pid ? shape('portraits', pid, LIB.portraits[pid], who) : null;
}

/**
 * playerPrints({presents, born}) -> the prints of the player's contact sheet for a man ('m') or a woman ('f') of that
 * age: [{ id, src, srcset, w, h, avg, alt, says }]. Empty while the library is off or absent. `says` tells one print
 * from the next in words (hair, glasses, a moustache). Skin is never named and never filtered by.
 */
export function playerPrints({ presents, born } = {}) {
  if (!LIB.enabled || !PRESENTS[presents]) return [];
  const band = ageBand(Number(born) > 1800 ? yearNow() - Number(born) : 40);
  return Object.keys(LIB.portraits).filter((k) => { const e = LIB.portraits[k]; return e.set === 'player' && e.presents === PRESENTS[presents] && e.age_band === band && usable(k); }).sort().map((k) => {
    const e = LIB.portraits[k];
    const face = e.facial_hair && e.facial_hair !== 'none' ? ` and a ${e.facial_hair}` : '';
    const says = `${PRESENTS[presents] === 'man' ? 'A man' : 'A woman'}${e.hair ? ` with ${e.hair} hair` : ''}${e.glasses ? (e.hair ? `${face ? ',' : ' and'} glasses` : ' with glasses') : ''}${face}`;
    return { ...shape('portraits', k, e, { name: 'you' }), alt: says, says };
  });
}

/**
 * One line of credit for a print, or '' when the record carries none. A genuine archive photograph names its author,
 * its source and its licence; a library print names its author alone (nothing on a screen says how a person's
 * picture was made: the full record is in the credits).
 */
export function printCredit(p) {
  const c = p && p.credit;
  if (!c) return '';
  const parts = p.real ? [c.author, c.source, c.licence || c.license] : [c.author];
  return parts.filter((x) => typeof x === 'string' && x.trim()).join(', ');
}
