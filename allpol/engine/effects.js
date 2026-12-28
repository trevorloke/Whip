// The one way meters move (ARCH §3 effects.js; DESIGN §13.4, §3.11, §5). Every delta carries a reason and lands
// in the week's ledger together with every dampener that touched it.
import { METER_RANGES, METER_LABELS, LOWER_IS_BETTER } from './rules/thresholds.js';
import { STAT_CURVE_EXP } from './rules/balance.js';
import { WEEKLY_WRITING_CAP } from './rules/writing.js';
import { BIO_CAP } from './rules/creation.js';
import { getPath, setPath } from './state.js';
import { newWeek, isClaimBar, retired, ruleOf, OBJECTIVES_LEFT } from './rules/claims.js';

export const DAMPENERS = Object.freeze({
  statCurve: 'Stat curve',
  repeat: 'Repeat',
  weeklyCap: 'Weekly cap',
  bioCap: 'Biography cap',
  desk: 'Desk read ×0.5',
  hold: 'Held week ×0.5',
});

// Where a short path lives in the state, and its range.
function locate(path) {
  if (path in METER_RANGES) return { full: `player.meters.${path}`, range: METER_RANGES[path], meter: true };
  if (path === 'association') return { full: 'player.association.health', range: [0, 100] };
  if (path === 'members') return { full: 'player.association.members', range: [0, 1e6] };
  if (path === 'rumour' || path === 'evidence' || path === 'nerve') return { full: `player.menaces.${path}`, range: [0, 10] };
  if (path === 'donors') return { full: 'player.money.donors.count', range: [0, 1e6] };
  if (path.startsWith('money.')) return { full: `player.${path}`, range: [-1e9, 1e9] };
  if (path.startsWith('groups.')) return { full: `player.${path}`, range: [-10, 10] };
  if (path.startsWith('file.')) return { full: `player.fileMastery.${path.slice(5)}`, range: [0, 100] };
  if (path.startsWith('prov.')) return { full: `player.provincialStanding.${path.slice(5)}`, range: [0, 100] };
  if (path.startsWith('player.')) return { full: path, range: [-1e9, 1e9] };
  return { full: `player.${path}`, range: [-1e9, 1e9] };
}

export const PROV_NAMES = Object.freeze({ ON: 'Ontario', QC: 'Quebec', NS: 'Nova Scotia', NB: 'New Brunswick', PE: 'Prince Edward Island', NL: 'Newfoundland', MB: 'Manitoba', SK: 'Saskatchewan', AB: 'Alberta', BC: 'British Columbia', YT: 'Yukon', NT: 'the Northwest Territories' });
export function labelFor(path) {
  if (METER_LABELS[path]) return METER_LABELS[path];
  if (path.startsWith('groups.')) return `Group: ${path.slice(7)}`;
  if (path.startsWith('file.')) return `File: ${path.slice(5).replace(/_/g, ' ')}`;
  if (path.startsWith('money.')) return path === 'money.riding' ? 'Riding account ($)' : 'Personal money ($)';
  if (path.startsWith('prov.')) return `Standing in ${PROV_NAMES[path.slice(5)] || path.slice(5)}`;
  if (path === 'members') return 'Association members';
  if (path === 'donors') return 'Donors';
  return path;
}

/** The ledger list for a week (created on demand). */
export function ledgerFor(state, week = state.week) {
  return (state.ledger[week] ||= []);
}

function ledgerEntry(state, path, before) {
  const L = ledgerFor(state);
  let e = L.find((x) => x.path === path);
  if (!e) { e = { path, label: labelFor(path), before, after: before, reasons: [], dampeners: [] }; L.push(e); }
  return e;
}

// A player who has put off choosing a riding has no riding at all (owner feedback 7 Dec): no standing at home, no
// association, no members and no riding account. Nothing moves on those paths until a riding is chosen from My Office.
const LOCAL_PATHS = new Set(['local', 'association', 'members', 'money.riding']);
/** Does the player have a riding (false while the choice is put off)? */
export const hasRiding = (state) => !!state?.player && !state.player.ridingDeferred && !!state.player.ridingId;
/** Does the player answer to a whip (a member of the House or the Senate)? */
export const answersToWhip = (state) => ['mp', 'senator'].includes(state?.player?.position || 'mp');
/** False for the local meters of a player with no riding: the delta is dropped. */
export const accruesLocally = (state, path) => !(state?.player?.ridingDeferred && LOCAL_PATHS.has(path));

/**
 * Apply one delta.
 * @param {object} state
 * @param {{path: string, amount: number, reason: string, source?: string, kind?: 'hours'|'ai'|'event'|'bio'|'system'|'card',
 *          mult?: number, multLabel?: string, noCurve?: boolean, rule?: string}} d
 *   rule: the name of the rule behind the change (rules/claims.js RULES). In a game with the new rules every line of the
 *   ledger carries it, and a change that belongs to a retired rule moves nothing.
 * @returns {number} the amount actually applied
 */
export function applyDelta(state, d) {
  if (!d || !d.path || !Number.isFinite(d.amount) || d.amount === 0) return 0;
  if (!accruesLocally(state, d.path)) return 0;
  // only a member of a party room in Parliament answers to a whip (batch 7): nothing moves it for anyone else
  if (d.path === 'whip' && !answersToWhip(state)) return 0;
  const anew = newWeek(state), rule = anew ? ruleOf(d) : null;
  if (anew) {
    if (retired(d)) return 0;
    if (rule === 'objectives') d = { ...d, amount: d.amount * OBJECTIVES_LEFT };
  }
  const { full, range, meter } = locate(d.path);
  const before = Number(getPath(state, full) ?? 0);
  const e = ledgerEntry(state, d.path, round(before));
  let amt = d.amount;
  if (d.mult != null && d.mult !== 1) { amt *= d.mult; if (d.multLabel) e.dampeners.push({ name: d.multLabel, factor: round(d.mult) }); }
  // Stat curve (§13.4): improvements in the good direction slow as the meter rises.
  if (meter && !d.noCurve && d.kind !== 'system') {
    const lower = LOWER_IS_BETTER.includes(d.path);
    const good = lower ? amt < 0 : amt > 0;
    if (good && range[1] === 100) {
      const level = lower ? 100 - before : before;
      const f = Math.pow(Math.max(0, 1 - Math.max(0, level) / 100), STAT_CURVE_EXP);
      if (f < 0.999) { amt *= f; e.dampeners.push({ name: DAMPENERS.statCurve, factor: round(f) }); }
    }
  }
  // Weekly writing caps (§13.4): Profile +3 national, Local +6 from writing per week.
  if (d.source === 'writing' && amt > 0 && (d.path === 'profile' || d.path === 'local')) {
    const caps = weekCaps(state);
    const key = d.path === 'profile' ? 'profileNat' : 'localRiding';
    const cap = d.path === 'profile' ? WEEKLY_WRITING_CAP.profileNational : WEEKLY_WRITING_CAP.localRiding;
    const room = Math.max(0, cap - caps[key]);
    if (amt > room) { e.dampeners.push({ name: `${DAMPENERS.weeklyCap} (${d.path === 'profile' ? '+3 Profile' : '+6 Local'} from writing)`, factor: round(amt ? room / amt : 0) }); amt = room; }
    caps[key] += amt;
  }
  const after = clamp(before + amt, range[0], range[1]);
  const applied = after - before;
  setPath(state, full, after);
  e.after = round(after);
  if (applied !== 0 || d.amount !== 0) e.reasons.push({ label: d.reason || 'unspecified', amount: round(applied), source: d.source || null, ...(anew && isClaimBar(d.path) ? { rule } : {}) });
  return applied;
}

/**
 * Put a bar at a value of its own: a new riding that knows nobody, an association that has only just met the player.
 * In a game with the new rules the step is written in the ledger, like every other, with its reason and its rule.
 */
export function setBar(state, path, value, reason, rule = 'setback') {
  const { full, range } = locate(path);
  if (newWeek(state)) {
    const before = Number(getPath(state, full) ?? 0), after = clamp(value, range[0], range[1]);
    if (after !== before) { const e = ledgerEntry(state, path, round(before)); e.after = round(after); e.reasons.push({ label: reason, amount: round(after - before), source: null, rule }); }
  }
  setPath(state, full, value);
}

/** Apply a flat map of effects {local: 2, 'leader.loyalty': -3, groups: {labour: 1}} with one reason. */
export function applyEffects(state, effects, reason, opts = {}) {
  let total = 0;
  for (const [k, v] of Object.entries(effects || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      if (k === 'groups' || k === 'money') for (const [g, x] of Object.entries(v)) total += Math.abs(applyDelta(state, { ...opts, path: `${k}.${g}`, amount: x, reason }));
      continue;
    }
    if (typeof v === 'number') total += Math.abs(applyDelta(state, { ...opts, path: k, amount: v, reason }));
  }
  return total;
}

export function weekCaps(state) {
  const p = state.player;
  if (!p.weekCaps || p.weekCaps.week !== state.week) p.weekCaps = { week: state.week, profileNat: 0, localRiding: 0, regard: {} };
  return p.weekCaps;
}

/**
 * Biography cap (§3.11): the composite of biography terms on any meter is held to ±15 points.
 * @param {Record<string, number>} terms meter -> summed biography delta
 */
export function capBiography(terms) {
  const out = {}, notes = [];
  for (const [k, v] of Object.entries(terms)) {
    const c = clamp(v, -BIO_CAP.composite, BIO_CAP.composite);
    if (c !== v) notes.push({ path: k, raw: v, capped: c });
    out[k] = c;
  }
  return { terms: out, notes };
}

/** Net weekly change (ARCH §14 gate): ΔLocal + ΔCaucus + ΔWhip/2 + ΔPress + ΔProfile + ΔPartyBase − max(0, ΔStress)/2. */
export function netForWeek(state, week) {
  const L = state.ledger[week] || [];
  const d = (p) => { const e = L.find((x) => x.path === p); return e ? e.after - e.before : 0; };
  return d('local') + d('caucus') + d('whip') / 2 + d('press') + d('profile') + d('partyBase') - Math.max(0, d('stress')) / 2;
}

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const round = (x, n = 2) => Math.round(x * 10 ** n) / 10 ** n;
