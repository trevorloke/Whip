// The institutions around politics (owner feedback 7 Dec: "more forums for the institutions around politics, each with
// real things to do"): what the rooms share. Each room (the Bank of Canada, the Supreme Court, the airport at Uplands,
// Rideau Hall and the rest) keeps its own record in state.inst, moves with the game every week (tick), shows a
// reference sheet and the week's threads written from that record (view), and offers each position the things that
// position can really do there (acts). An act takes hours out of the player's week, moves numbers through the same
// ledger as everything else, is told in the turn report (the "own work" list the game master may rewrite) and goes
// into the live record the game master reads. Nothing here is booked for the player: every act is a button pressed.
import { applyDelta, accruesLocally } from './effects.js';
import { rngFor, hashSeed, makeRng } from './rng.js';
import { freeHours } from './conversations.js';
import { logLive } from './liverecord.js';
import { ministersNow, pmNow, govParty } from './ministry.js';
import { card } from './npc.js';
import { addDriver } from './world.js';
import { fresh } from './lines.js';
import { round, clamp, lowerKeep, truncWords } from './util.js';
import { weekStart, longDate } from './time.js';

export const F = (o) => Object.freeze(o);
export { fresh, round, clamp, lowerKeep, truncWords, rngFor, hashSeed, makeRng, addDriver, applyDelta };

/** The institutions' own record, made on first use (so older saves load and simply start keeping it). */
export function inst(state) {
  const I = (state.inst ||= { v: 1 });
  I.acts ||= {};      // `${week}:${actId}` → true: each act once a week
  I.news ||= [];      // [{week, board, text, urgent?}] what the institutions did, for the turn report and the wire
  return I;
}
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const dateOf = (week) => weekStart(week);
export const monthNo = (week) => +dateOf(week).slice(5, 7);
export const yearOf = (week) => +dateOf(week).slice(0, 4);
export const monthName = (week) => MONTHS[monthNo(week) - 1];
/** "Thursday 14 June 1979": the day of a week (0 Monday … 6 Sunday). */
export const dayOf = (week, d = 3) => { const iso = weekStart(week); const t = Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) + d * 86400000; return longDate(new Date(t).toISOString().slice(0, 10)); };
export const num = (n) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] ?? String(n);
export const pct = (x, n = 1) => `${round(x, n)} per cent`;
export const rate = (x) => `${round(x, 2)} per cent`;
export const money = (n) => `$${Math.round(n).toLocaleString('en-CA')}`;
export const surname = (name) => String(name || '').split(' ').slice(-1)[0];
/** A stream that does not depend on the week (a record made once must read the same every later week). */
export const fixedRng = (state, ...keys) => makeRng(hashSeed(state.seed, 'inst', ...keys));

/**
 * Who the player is to an institution. A member in cabinet is a minister; the Prime Minister may act for any
 * minister; the portfolio is read from the title the game gave them.
 */
export function roleOf(state, world) {
  const p = state.player, pos = p.position || 'mp';
  const gp = govParty(state);
  const pm = pmNow(state) === p.id;
  const titles = [p.minister?.title, ...(p.posts || []).map((x) => `${x.post || ''} ${x.detail || ''} ${x.file || ''}`)].filter(Boolean).join(' | ');
  const cabinet = pm || ((pos === 'mp' || pos === 'senator') && (/minister|cabinet|president of the treasury/i.test(titles) || !!p.minister));
  const has = (re) => pm || (cabinet && re.test(titles));
  return {
    pos, pm, cabinet, party: pos === 'media' ? null : p.party, gov: pos !== 'media' && p.party === gp, govParty: gp,
    fin: has(/finance|treasury/i), just: has(/justice|attorney/i), ext: has(/external|defence|trade/i), labourMin: has(/labour|employment/i),
    mp: pos === 'mp', sits: pos === 'mp' || pos === 'senator', media: pos === 'media', partisan: pos !== 'media' && !!p.party && p.party !== 'OTH',
    staffGov: pos === 'staffer' && p.party === gp, title: pm ? 'Prime Minister' : p.minister?.title || (cabinet ? 'minister' : null),
    // the word for what this position does with a public line
    voice: pos === 'media' ? 'byline' : pos === 'union' ? 'members' : pos === 'business' ? 'members' : pos === 'lobbyist' ? 'clients' : 'statement',
  };
}
export const nameOf = (state, world, id) => (id === state.player.id ? state.player.name : card(state, world, id)?.name || null);
export const ministerNow = (state, world, word) => { const re = new RegExp(word, 'i'); return ministersNow(state, world).find((m) => m.title !== 'Prime Minister' && (m.portfolios || [m.title]).some((x) => re.test(x))) || null; };
/** A minister as a thread author: the person, or the office when the player holds it or nobody does. */
export const ministerBy = (state, world, word, office) => { const m = ministerNow(state, world, word); return m && m.npcId !== state.player.id ? { id: m.npcId } : { key: `office_${office.toLowerCase().replace(/[^a-z]+/g, '_')}`, name: office, role: 'Government of Canada' }; };
export const pmBy = (state, world) => { const id = pmNow(state); return id && id !== state.player.id ? { id } : { key: 'pmo_press', name: 'Press Secretary', role: "Prime Minister's Office" }; };
/** The Official Opposition's critic on a file: a steady pick from its benches. */
export function criticOf(state, world, k = 0) {
  const gp = govParty(state);
  const opp = Object.keys(state.parties || {}).filter((x) => x !== gp && x !== 'OTH').sort((a, b) => (state.parties[b].seats || 0) - (state.parties[a].seats || 0))[0];
  if (!opp) return null;
  const leader = state.parties[opp]?.leaderId;
  const pool = Object.values(state.ridings || {}).map((r) => r.mp).filter((id) => id && id !== state.player.id && id !== leader && world.npcs?.[id] && (world.npcs[id].party === opp)).sort();
  return pool.length ? pool[(k * 7 + 3) % pool.length] : leader || null;
}

// ------------------------------------------------------------------------------------------------ doing something
export const actKey = (state, id) => `${state.week}:${id}`;
export const doneThisWeek = (state, id) => !!inst(state).acts[actKey(state, id)];
/** Why an act cannot be done now (hours, already done), or null. */
export function blocked(state, a) {
  if (state.phase !== 'open') return 'The week is over: this waits for the next one.';
  if (doneThisWeek(state, a.id)) return 'Done this week.';
  if (a.hours > freeHours(state) + 1e-9) return `Needs ${a.hours} free hours; you have ${Math.max(0, round(freeHours(state), 1))}.`;
  return null;
}
/** Take the hours (and any cost) and mark the act done for the week. */
export function spend(state, a) {
  const p = state.player, I = inst(state);
  p.hours.cardHours = (p.hours.cardHours || 0) + a.hours;
  if (a.cost) applyDelta(state, { path: 'money.personal', amount: -a.cost, reason: a.label, kind: 'office' });
  I.acts[actKey(state, a.id)] = true;
  for (const k of Object.keys(I.acts)) if (+k.split(':')[0] < state.week - 3) delete I.acts[k];
}
/** How it went: the position's attribute and a roll (the same shape as a position's own work). */
export function roll(state, key, attr) {
  const rng = rngFor(state, `inst_${key}`);
  const r = rng.next() * 6 + (state.player.attrs?.[attr] ?? 3);
  const band = r >= 7.5 ? 'strong' : r >= 4.2 ? 'fine' : 'rough';
  return { rng, band, mult: band === 'strong' ? 1.5 : band === 'fine' ? 1 : -0.4 };
}
/** Apply a map of effects scaled by how it went; money comes only when it works; a cost in the map lands in full. */
export function applyFx(state, world, base, mult, reason) {
  const fx = [];
  for (const [k, v] of Object.entries(base || {})) {
    if (!v) continue;
    const amt = /^money|^donors/.test(k) ? (mult > 0 ? v * mult : 0) : v < 0 ? v : v * mult;
    if (!amt || !accruesLocally(state, k)) continue;
    const got = applyDelta(state, { path: k, amount: amt, reason, kind: 'office' });
    if (got) fx.push({ path: k, amount: round(got, 1) });
  }
  return fx;
}
/** Trust on a live issue for a party (the same store applause moves), in points of the issue poll. */
export function moveIssue(state, issueId, party, amount) {
  if (!issueId || !party || !amount || !state.polls) return 0;
  const T = ((state.polls.issueTrust ||= {})[issueId] ||= {});
  const before = T[party] || 0;
  T[party] = round(clamp(before + amount, -6, 6), 3);
  return round(T[party] - before, 2);
}
const FX_WORD = { local: 'your standing at home', press: 'your standing with the press', profile: 'your profile', caucus: 'your standing in caucus', whip: 'the whip\'s view of you', partyBase: 'your standing in the party', association: 'the riding association', rumour: 'talk about you', stress: 'the strain on you', 'leader.competence': 'the leader\'s view of your competence', 'leader.loyalty': 'the leader\'s view of your loyalty', 'money.personal': 'your own money', 'money.riding': 'the riding\'s money', donors: 'your donors' };
const FILE_WORD = { external: 'external affairs', regional_development: 'industry and regional development', indian_affairs: 'Indian affairs', urban_affairs: 'urban affairs', justice: 'justice and the law', finance: 'finance', labour: 'labour and employment', constitution: 'the constitution' };
const GROUP_WORD = { education: 'teachers and the universities', farm: 'farmers', business: 'business', labour: 'labour' };
export const fxWord = (f) => `${FX_WORD[f.path] || (f.path.startsWith('file.') ? `your grasp of ${FILE_WORD[f.path.slice(5)] || f.path.slice(5).replace(/_/g, ' ')}` : f.path.startsWith('groups.') ? `your standing with ${GROUP_WORD[f.path.slice(7)] || f.path.slice(7)}` : f.path.startsWith('prov.') ? `your standing in ${PROV[f.path.slice(5)] || f.path.slice(5)}` : String(f.path).replace(/_/g, ' '))} ${f.amount > 0 ? 'up' : 'down'} ${/^money/.test(f.path) ? money(Math.abs(f.amount)) : Math.abs(f.amount)}`;
export const movedLine = (fx, extra = []) => { const all = [...fx.map(fxWord), ...extra.filter(Boolean)]; return all.length ? `What moved: ${all.join(', ')}.` : 'Nothing moved that you could measure.'; };

/**
 * Record an act where the turn report and the game master will find it: the player's own-work list (told in the wrap,
 * rewritten by the live game master as a `report` scene) and the live record (the press and the forums refer to it
 * unless it was private).
 */
export function tell(state, world, { id, board, label, band = 'fine', text, fx = [], what, how = null, isPrivate = false, topic = null, quote = null }) {
  const o = (state.player.office ||= {});
  o.work ||= [];
  o.work.push({ week: state.week, id, kind: 'work', board, label, topic, band, narration: text, facts: { work: label, band, place: board }, effects: fx });
  if (o.work.length > 60) o.work.splice(0, o.work.length - 60);
  logLive(state, { kind: board, private: isPrivate || undefined, won: band === 'strong' ? true : band === 'rough' ? false : null, topic, what: what || lowerKeep(label), how: how || truncWords(text, 36), quote });
  return { ok: true, band, effects: fx, text, narration: text };
}
/** Something an institution did this week, for the turn report, the wire and the game master. */
export function news(state, board, text, { urgent = false } = {}) {
  const I = inst(state);
  I.news.push({ week: state.week, board, text, urgent: urgent || undefined });
  if (I.news.length > 80) I.news.splice(0, I.news.length - 80);
}
/** The facts every room reads: the economy line, who governs, the arithmetic of the House. */
export function facts(state, world) {
  const w = state.economy?.weekly || {};
  const gp = govParty(state);
  const ids = Object.keys(state.parties || {}).filter((k) => (state.parties[k].seats || 0) > 0);
  const total = ids.reduce((t, k) => t + (state.parties[k].seats || 0), 0) || 282;
  const majority = Math.floor(total / 2) + 1;
  const govSeats = state.parties?.[gp]?.seats || 0;
  const pm = pmNow(state);
  return {
    bank: w.bankRate ?? 11.25, prime: w.prime ?? 12.5, cpi: w.cpi ?? 9.5, u: w.unemployment ?? 7.5, cad: w.cad ?? 85.5, oil: w.oilWorldUsd ?? 20, oilDom: w.oilDomestic ?? 13,
    gov: gp, govLong: { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit' }[gp] || gp, govSeats, total, majority, minority: govSeats < majority, short: Math.max(0, majority - govSeats),
    pm, pmName: pm === state.player.id ? state.player.name : nameOf(state, world, pm) || 'the Prime Minister', campaign: !!state.flags?.campaign, sitting: !!state.house?.sitting,
  };
}
export const PARTY_PLURAL = { PC: 'Conservatives', LIB: 'Liberals', NDP: 'New Democrats', SC: 'Créditistes' };
export const PARTY_ADJ = { PC: 'Conservative', LIB: 'Liberal', NDP: 'New Democrat', SC: 'Créditiste' };
const PROV = { ON: 'Ontario', QC: 'Quebec', NS: 'Nova Scotia', NB: 'New Brunswick', PE: 'Prince Edward Island', NL: 'Newfoundland', MB: 'Manitoba', SK: 'Saskatchewan', AB: 'Alberta', BC: 'British Columbia', YT: 'Yukon', NT: 'the Northwest Territories' };
export const provName = (code) => PROV[code] || code;
/** The mastery file a department's name belongs to. */
const FILE_OF = { 'external affairs': 'external', immigration: 'labour', energy: 'energy', finance: 'finance', 'federal-provincial': 'constitution', justice: 'justice', employment: 'labour', fisheries: 'fisheries', industry: 'regional_development', environment: 'environment', agriculture: 'agriculture', transport: 'transport', 'treasury board': 'finance', health: 'health' };
export const fileKey = (dept) => FILE_OF[String(dept || '').toLowerCase()] || 'finance';
export const issueOf = (world, id) => (world.issues || []).find((i) => i.id === id) || null;

/**
 * The common shape of doing something in a room: find the act among those this position has, check it can be done,
 * take the hours, roll, let `body` apply what it moves and tell it, and record it. `body(X)` gets
 * {R, a, opt, band, mult, good, rng, fa, pick(key, pool), apply(base, mult?, reason?), issue(issueId, party, amount), also(text)}
 * and returns {text, what, isPrivate?, band?, topic?}.
 */
export function run(state, world, board, acts, id, arg, body) {
  const a = acts.find((x) => x.id === id);
  if (!a) return { ok: false, error: 'Not something your position does here.' };
  if (a.why) return { ok: false, error: a.why };
  if (a.opts && !a.opts.length) return { ok: false, error: 'Nothing to choose from this week.' };
  const no = blocked(state, a);
  if (no) return { ok: false, error: no };
  const opt = a.opts ? a.opts.find((o) => o.id === arg) || a.opts[0] : null;
  spend(state, a);
  const rl = roll(state, `${id}_${opt?.id || ''}`, a.attr);
  const X = { R: roleOf(state, world), a, opt, ...rl, good: rl.band !== 'rough', fa: facts(state, world), fx: [], extra: [] };
  X.pick = (k, pool) => fresh(state, rl.rng, `${board}.${id}.${k}`, pool);
  X.apply = (base, m = rl.mult, reason = a.label) => { const f = applyFx(state, world, base, m, reason); X.fx.push(...f); return f; };
  X.issue = (iid, party, amt) => { const d = moveIssue(state, iid, party, amt); if (d) X.extra.push(`trust in the ${PARTY_PLURAL[party] || party} on ${lowerKeep(issueOf(world, iid)?.say || issueOf(world, iid)?.title || 'the file')} ${d > 0 ? 'up' : 'down'} ${Math.abs(d)}`); return d; };
  X.also = (t) => { if (t) X.extra.push(t); };
  const out = body(X);
  return tell(state, world, { id, board, label: opt && !out.plainLabel ? `${a.label}: ${opt.label}` : a.label, band: out.band || rl.band, text: `${out.text} ${movedLine(X.fx, X.extra)}`.replace(/\s+/g, ' ').trim(), fx: X.fx, what: out.what, isPrivate: !!out.isPrivate, topic: out.topic || null });
}
/** The acts of a room as the board shows them: each with why it cannot be done now, if it cannot. */
export const shown = (state, acts) => acts.map((a) => ({ ...a, why: a.why || (a.opts && !a.opts.length ? 'Nothing to choose from this week.' : null) || blocked(state, a) }));
export const A = (id, label, hours, attr, note, extra = {}) => ({ id, label, hours, attr, note, ...extra });
