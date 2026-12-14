// The floor of a policy convention (owner, 7 Dec): the resolutions (who brings them, which reach the order paper),
// the three days beat by beat (workshops, the plenary, the last votes, the leader's speech), the secret ballot on the
// leader with its rules (50 per cent or less: out; under 70: likely to resign; 70 or more: safe), and what follows
// (party lines, the polls, the leader's standing, people who remember, follow-up work). Everything here is the model;
// convscene.js is the player's way through it and convlines.js the words.
import { rngFrom } from './rng.js';
import { clamp, round } from './util.js';
import { partyOf } from './parties.js';
import { applyDelta } from './effects.js';
import { logLive } from './liverecord.js';
import { isActive, dyn, queueRegard, ageOf } from './npc.js';
import { liveIssues } from './issues.js';
import { im } from './issuemeta.js';
import { addDriver } from './world.js';
import { openRace, activeRace } from './continuity.js';
import { stages, note, person, partyName, theParty, nameOf, regionOf, leaderProv, leaderSince, convById, listOf, rollCycle } from './conventions.js';
import { POLES, EVERGREEN, HARDEN, PARTY_RES, TROUBLE_RES, WINGS, LABOUR_PARTIES, FLOOR, VOTE, TOPIC_ROOM, REGIONS, REGION_SHARE, LEAD } from './rules/conventions.js';

export { tickConventions, onElectionCalled, onRaceOpened } from './conventions.js';
const store = (state) => (state.conventions ||= { cycle: {}, list: [] });
const posOf = (state) => state.player?.position || 'mp';
const attr = (state, k) => state.player.attrs?.[k] ?? 5;
const EV = Object.fromEntries(EVERGREEN.map((e) => [e.id, e]));
const PR = Object.fromEntries(PARTY_RES.map((e) => [e.id, e]));
const TR = Object.fromEntries(TROUBLE_RES.map((e) => [e.id, e]));

// ------------------------------------------------------------------------------------------------ the files and the party's line
/** A file a convention can debate: a dated issue of the game or one that is always open. */
export function fileOf(key) {
  const pole = POLES[key], i = im(key);
  if (pole && i) return { id: key, title: i.title, noun: i.noun || i.say || i.title.toLowerCase(), say: i.say || i.title.toLowerCase(), regionWeights: i.regionWeights || {}, topic: i.topic || 'economy', dated: true, ...pole };
  // a file this game generated carries its own two poles (issuegen.js)
  if (i?.poles) return { id: key, title: i.title, noun: i.noun || i.title.toLowerCase(), say: i.say || i.noun, regionWeights: i.regionWeights || {}, topic: i.topic || 'economy', dated: true, ...i.poles };
  if (EV[key]) return { say: EV[key].noun, topic: { econ: 'economy', fed: 'unity', continental: 'world', social: 'social' }[EV[key].axis] || 'economy', dated: false, ...EV[key] };
  return null;
}
/** Which pole of a file the party stands on today: what its last convention adopted, else where its tradition puts it. */
export function sideOf(state, party, key) {
  const adopted = state.parties?.[party]?.lines?.[key];
  if (adopted?.pole) return adopted.pole;
  const f = fileOf(key);
  if (!f) return 'a';
  if (f.side?.[party]) return f.side[party];
  return (state.parties?.[party]?.ideology?.[f.axis] ?? 0) > 0 ? 'b' : 'a';
}
/** The party's adopted line on a file, if a convention has set one: {text, pole, stance, bound, week, city}. */
export const adoptedLine = (state, party, key) => state.parties?.[party]?.lines?.[key] || null;

// ------------------------------------------------------------------------------------------------ the party's condition
/** How the last general election went for the party: {week, term, wonGov, lostGov, gained, lost, delta}. */
export function electionRecord(state, world, party) {
  const rep = (state.elections || []).filter((e) => e.kind === 'general').slice(-1)[0];
  const E = VOTE.election;
  if (!rep) { const t = E.seed1979[party] ?? 0; return { week: -1, term: t, wonGov: t === E.wonGov, lostGov: t === E.lostGov, gained: t === E.gained, lost: t === E.lost, delta: 0, first: true }; }
  const now = rep.seats?.[party] || 0, was = rep.prevSeats?.[party] || 0;
  const wonGov = rep.government === party, lostGov = rep.oldGov === party && rep.government !== party;
  const gained = now > was && now >= was * 1.1, lost = now < was && now <= was * 0.9;
  return { week: rep.week, term: wonGov ? E.wonGov : lostGov ? E.lostGov : gained ? E.gained : lost ? E.lost : 0, wonGov, lostGov, gained, lost, delta: now - was };
}
const pollOf = (state, k) => state.polls?.latest?.avg?.[k] ?? state.polls?.opinion?.[k] ?? 0;
const lastVoteOf = (state, world, k) => state.lastVote?.[k] ?? (world.vote1979?.[k] != null ? world.vote1979[k] * 100 : pollOf(state, k));
const byLosses = (state, k) => (state.elections || []).filter((e) => e.kind === 'by' && state.week - e.week < 52 && e.formerParty === k && e.winner !== k);
/** Unrest in a party, measured against its own last result (a small party is not restless for being small). */
export function unrest(state, world, k) {
  const P = state.parties[k], el = electionRecord(state, world, k);
  const fade = clamp(1 - (state.week - el.week) / VOTE.election.fadeWeeks, 0, 1);
  return round(clamp(30 + 3 * Math.max(0, lastVoteOf(state, world, k) - pollOf(state, k)) + (P.shocks || 0) + 8 * byLosses(state, k).length + (el.lost || el.lostGov ? 15 * fade : 0) + ((P.leaderSecurity ?? 70) < 50 ? 10 : 0), 0, 100), 1);
}
export function troubles(state, world, k) {
  const P = state.parties[k], el = electionRecord(state, world, k), by = byLosses(state, k);
  const recent = state.week - el.week < 104;
  return { lostElection: recent && (el.lost || el.lostGov), lostGov: recent && el.lostGov, lostSeats: Math.abs(Math.min(0, el.delta)), sleaze: P.sleaze || 0, byLosses: by.length, byName: by[0]?.name || null, discontent: unrest(state, world, k), inGov: state.government?.party === k, govDefeats: (state.house?.govDefeats || []).filter((d) => state.week - d.week < 26).length, pollGap: round(pollOf(state, k) - lastVoteOf(state, world, k), 1) };
}

// ------------------------------------------------------------------------------------------------ resolutions
const ROOM_LETTER = { economy: 'E', energy: 'R', nation: 'F', social: 'S', world: 'W', party: 'P' };
const TAG = { 0: 'reaffirmation', 1: 'go further', 2: 'no retreat', '-1': 'a change of course', '-2': 'reverse the policy' };
/** A pole as something the party can resolve "to" do: a noun phrase gets a verb in front of it. */
export const vp = (t) => (/^no /i.test(String(t)) ? `accept ${t}` : /^(a |an |content |binding |relief |environmental |lower )/i.test(String(t)) ? `work for ${t}` : String(t));
function clauseOf(state, party, f, stance, salt = 0) {
  const mine = sideOf(state, party, f.id), other = mine === 'a' ? 'b' : 'a';
  const h = HARDEN[Math.abs(salt) % HARDEN.length];
  if (stance >= 2) return `${vp(f[mine])}, ${h}, and to accept no compromise on it`;
  if (stance === 1) return `${vp(f[mine])}, ${h}`;
  if (stance === 0) return `stand by the party's position: to ${vp(f[mine])}`;
  if (stance === -1) return `reopen the party's position on ${f.noun} and consider whether to ${vp(f[other])}`;
  return `${vp(f[other])}, and to say plainly that the party's present position is wrong`;
}
/** After an amendment or a merger: the text says what the resolution now means. */
function reclause(state, conv, x) {
  const f = fileOf(x.key);
  if (!f || x.kind !== 'policy') return;
  const mine = sideOf(state, conv.party, f.id);
  x.clause = clauseOf(state, conv.party, f, x.stance, x.salt || 0);
  x.pole = x.stance >= 0 ? mine : (mine === 'a' ? 'b' : 'a');
  x.title = `${f.title}: ${x.composite ? 'the composite' : `${TAG[x.stance]} (as amended)`}`;
}
const sponsorOf = (state, world, conv, wing, salt, region = null) => {
  const k = conv.party, r = rngFrom(state.seed, conv.id, 'sponsor', salt);
  const reg = region || (wing === 'quebec' ? 'Quebec' : r.weighted(REGIONS.map((x) => ({ x, w: REGION_SHARE[x] * (0.4 + (state.parties[k].strength?.[{ Atlantic: 'NS', Quebec: 'QC', Ontario: 'ON', Prairies: 'SK', BC: 'BC' }[x]] ?? 30) / 60) })), (y) => y.w).x);
  if (wing === 'caucus') {
    const mps = Object.entries(state.ridings || {}).filter(([, x]) => x.mp && x.mp !== state.player.id && x.mp !== state.parties[k].leaderId && partyOf(state, world, x.mp) === k && isActive(state, world, x.mp));
    if (mps.length) { const [rid, x] = r.pick(mps); return { wing, name: nameOf(state, world, x.mp), npcId: x.mp, role: `MP, ${world.ridingById?.[rid]?.name || 'the riding'}`, region: regionOf(world.ridingById?.[rid]?.prov) }; }
  }
  const lang = reg === 'Quebec' ? 'fr' : 'en';
  const pp = person(state, world, `${conv.id}-sp-${salt}`, { region: reg, lang, decade: wing === 'youth' ? '1950s' : null, gender: wing === 'women' ? 'f' : null });
  const ridings = (world.ridings || []).filter((x) => x.region === reg);
  const rn = ridings.length ? r.pick(ridings).name : reg;
  const role = { riding: `${rn} riding association`, youth: `youth wing, ${rn}`, women: `women's commission, ${rn}`, quebec: `Quebec wing, ${rn}`, labour: r.pick(['United Steelworkers, Local 1005', 'United Auto Workers, Local 222', 'Canadian Union of Public Employees', 'the Saskatchewan Federation of Labour', 'United Food and Commercial Workers']), executive: 'national executive', caucus: 'caucus committee' }[wing] || rn;
  return { wing, name: pp.name, gender: pp.gender, role, region: reg };
};
/** Build the pool of resolutions when the call goes out: from the live files, the party's troubles, its wings and its own rules. */
function buildPool(state, world, conv) {
  const k = conv.party, P = state.parties[k], r = rngFrom(state.seed, conv.id, 'pool');
  const T = troubles(state, world, k);
  const cy = store(state).cycle[k] || {};
  const usedLast = new Set(cy.usedKeys || []);
  const rec = (state.live?.log || []).filter((e) => state.week - e.week < 26).map((e) => `${e.topic || ''} ${e.what || ''}`).join(' ').toLowerCase();
  const fought = (f) => (state.player.party === k && (rec.includes(String(f.noun).toLowerCase()) || rec.includes(String(f.title).toLowerCase())) ? 1 : 0);
  // a file matters to a party as much as it matters where the party's delegates come from
  const PV = { Atlantic: 'NS', Quebec: 'QC', Ontario: 'ON', Prairies: 'SK', BC: 'BC' };
  const dw = Object.fromEntries(REGIONS.map((g) => [g, REGION_SHARE[g] * (0.4 + (P.strength?.[PV[g]] ?? 30) / 60)]));
  const dwt = Object.values(dw).reduce((a, b) => a + b, 0);
  const reach = (f) => REGIONS.reduce((t, g) => t + (dw[g] / dwt) * ((f.regionWeights?.[g] ?? 1) - 1), 0);
  const sal = (f) => clamp(2.6 + reach(f) * 5 + (f.dated ? 0.8 : 0) + fought(f) + r.normal(0, 0.7) - (usedLast.has(f.id) ? 0.8 : 0), 1, 5);
  const dated = liveIssues(state, world).map((i) => fileOf(i.id)).filter(Boolean).map((f) => ({ f, s: sal(f) })).sort((a, b) => b.s - a.s).slice(0, conv.small ? 3 : 6);
  const ever = r.shuffle(EVERGREEN.map((e) => fileOf(e.id))).map((f) => ({ f, s: sal(f) })).sort((a, b) => b.s - a.s).slice(0, Math.max(conv.small ? 1 : 2, (conv.small ? 4 : 8) - dated.length));
  const out = [];
  let salt = 0;
  const restless = (P.cohesion ?? 64) < 56;
  const push = (f, stance, wing, s, extra = {}) => {
    // never the same file twice at the same stance, and no file more than twice (membership and caucus)
    if (!f || out.some((x) => x.key === f.id && x.stance === stance) || out.filter((x) => x.key === f.id).length >= 2) return;
    const W = WINGS[wing] || WINGS.riding;
    const hurting = Object.entries(f.regionWeights || {}).some(([reg, w]) => w >= 1.2 && T.pollGap < -2 && reg);
    const leaderSide = stance === 0 ? 1 : stance >= 2 ? -1 : stance === 1 ? (r.chance(0.45) ? -1 : 0) : -1;
    const memberLean = clamp(W.member + (stance === 0 ? 0.25 : stance === 1 ? 0.3 : stance === 2 ? 0.05 : stance === -1 ? -0.35 + (hurting ? 0.4 : 0) : -0.8 + (hurting ? 0.5 : 0)) + r.normal(0, 0.18), -1, 1);
    const caucusLean = clamp(W.caucus + (stance === 0 ? 0.5 : stance > 0 ? -0.3 * stance : -0.5 + (restless ? 0.4 : 0)) + r.normal(0, 0.18), -1, 1);
    salt++;
    out.push({ salt, key: f.id, issueId: f.dated ? f.id : null, title: `${f.title}: ${TAG[stance]}`, short: f.title, noun: f.noun, clause: clauseOf(state, k, f, stance, salt), pole: stance >= 0 ? sideOf(state, k, f.id) : (sideOf(state, k, f.id) === 'a' ? 'b' : 'a'), stance, kind: 'policy', sponsor: sponsorOf(state, world, conv, wing, `${f.id}-${salt}`), leaderSide, memberLean: round(memberLean, 2), caucusLean: round(caucusLean, 2), salience: round(clamp(s + (wing === 'caucus' ? 0.2 : 0), 1, 5), 1), room: TOPIC_ROOM[f.topic] || 'economy', status: 'pool', ...extra });
  };
  for (const { f, s } of dated) {
    // the membership's text pulls at the line; the caucus's holds it
    const pull = r.chance(0.62) ? (r.chance(0.3) ? 2 : 1) : (r.chance(0.3) ? -2 : -1);
    push(f, pull, r.chance(0.2) ? 'youth' : r.chance(0.15) && LABOUR_PARTIES.includes(k) ? 'labour' : 'riding', s);
    push(f, 0, r.chance(0.7) ? 'caucus' : 'executive', s - 0.3);
  }
  for (const { f, s } of ever) push(f, r.pick([0, 1, 1, -1, 2]), r.pick(['riding', 'riding', 'youth', 'women', 'quebec']), s - 0.4);
  // the wings bring their own
  if (!conv.small) {
    const y = r.pick(dated.concat(ever)); if (y) push(y.f, r.chance(0.6) ? 2 : -2, 'youth', y.s - 0.2);
    if (!out.some((x) => x.key === 'ev_daycare')) push(fileOf('ev_daycare'), 1, 'women', 2.6);
    if (LABOUR_PARTIES.includes(k)) { const lf = fileOf(liveIssues(state, world).some((i) => i.id === 'wage_restraint') ? 'wage_restraint' : 'unemployment'); if (lf) push(lf, 1, 'labour', 3.4); }
    if ((P.strength?.QC ?? 0) >= 20 && !out.some((x) => x.key === 'ev_bilingual')) push(fileOf('ev_bilingual'), r.chance(0.6) ? 0 : 1, 'quebec', 2.4);
  }
  // the party's own rules
  const rules = r.shuffle(PARTY_RES.filter((x) => !usedLast.has(x.id) && (x.id !== 'c_quebec' || (P.strength?.QC ?? 0) < 45))).slice(0, conv.small ? 2 : 3);
  for (const x of rules) { salt++; out.push({ key: x.id, issueId: null, title: x.title, short: x.title, noun: x.title.toLowerCase(), clause: x.text, pole: null, stance: 0, kind: 'constitutional', sponsor: sponsorOf(state, world, conv, x.leader < 0 ? r.pick(['riding', 'youth', 'riding']) : 'executive', `${x.id}-${salt}`), leaderSide: x.leader, memberLean: round(clamp(x.member + r.normal(0, 0.15), -1, 1), 2), caucusLean: round(clamp(x.caucus + r.normal(0, 0.15), -1, 1), 2), salience: round(clamp(2.6 + r.normal(0, 0.6) + (T.discontent > 45 && x.leader < 0 ? 0.8 : 0), 1, 5), 1), room: 'party', status: 'pool', why: x.why, against: x.against }); }
  // the party's troubles
  for (const x of TROUBLE_RES) {
    if (!x.when(T)) continue;
    const hot = dated[0]?.f || ever[0]?.f;
    const fillT = (t) => String(t).replace('{noun}', hot?.noun || 'the economy').replace('{lostSeats}', String(T.lostSeats || 'too many')).replace('{byName}', T.byName || 'the last by-election');
    salt++;
    out.push({ key: x.id, issueId: x.id === 't_cabinet' ? hot?.dated ? hot.id : null : null, title: x.title, short: x.title, noun: x.id === 't_cabinet' ? hot?.noun || 'the economy' : x.title.toLowerCase(), clause: fillT(x.text), pole: null, stance: 0, kind: x.kind, sponsor: sponsorOf(state, world, conv, x.leader < 0 ? 'riding' : 'executive', `${x.id}-${salt}`), leaderSide: x.leader, memberLean: round(clamp(x.member + (T.discontent - 40) / 100 + r.normal(0, 0.15), -1, 1), 2), caucusLean: round(clamp(x.caucus + r.normal(0, 0.15), -1, 1), 2), salience: round(clamp(3.4 + r.normal(0, 0.5), 1, 5), 1), room: 'party', status: 'pool', why: fillT(x.why), against: x.against, cabinet: x.id === 't_cabinet' });
  }
  out.forEach((x, i) => { x.id = `r${i + 1}`; });
  return out;
}
/** The resolutions committee: a chairman and four members, by name. */
export function committeeOf(state, world, conv) {
  const regs = ['Ontario', 'Quebec', 'Prairies', 'Atlantic', 'BC'];
  return regs.slice(0, conv.small ? 3 : 5).map((reg, i) => ({ key: `com${i}`, ...person(state, world, `${conv.id}-committee-${i}`, { region: reg, lang: reg === 'Quebec' ? 'fr' : 'en' }), region: reg, role: i === 0 ? 'chairman of the resolutions committee' : 'member of the resolutions committee' }));
}
const paperSize = (conv) => (conv.small ? 5 : 9);
const keyCount = (conv) => (conv.small ? 3 : 4);
/** The committee sets the order paper: what reaches the floor, in what order. */
function setOrderPaper(state, world, conv) {
  const r = rngFrom(state.seed, conv.id, 'order');
  // the committee weighs what matters, who brings it, what the leader's office wants, and what the delegates are talking about
  for (const x of conv.resolutions) x.rank = round(x.salience + (WINGS[x.sponsor.wing]?.weight || 1) * 0.7 + x.leaderSide * 0.35 + Math.abs(x.stance) * 0.5 + (x.kind !== 'policy' ? 0.4 : 0) + r.normal(0, 1) + (x.lobby || 0) + (x.player ? (x.bandBonus || 0) : 0), 2);
  // the second text on a file follows the first down the paper: the top of the paper is a spread of files
  const firstOf = {};
  for (const x of conv.resolutions.slice().sort((a, b) => b.rank - a.rank)) { if (firstOf[x.key]) x.rank = round(x.rank - 1.6, 2); else firstOf[x.key] = true; }
  const order = conv.resolutions.slice().sort((a, b) => b.rank - a.rank);
  // one text per file at the top of the paper before a second on the same file gets in
  const paper = [], seen = {};
  for (const x of order) { if (paper.length >= paperSize(conv)) break; if ((seen[x.key] || 0) >= 2) continue; seen[x.key] = (seen[x.key] || 0) + 1; paper.push(x); }
  const count = {};
  paper.forEach((x, i) => { x.status = 'paper'; x.order = i + 1; count[x.room] = (count[x.room] || 0) + 1; x.no = `${ROOM_LETTER[x.room] || 'G'}-${count[x.room]}`; });
  for (const x of conv.resolutions) if (x.status === 'pool') x.status = 'out';
}

// ------------------------------------------------------------------------------------------------ the vote on the leader
const leaderStats = (state, world, k) => { const id = state.parties[k]?.leaderId; if (id === state.player.id) return { debate: 45 + attr(state, 'oratory') * 6, organization: 40 + attr(state, 'organization') * 6 }; return state.generated?.[id]?.stats || world.npcs?.[id]?.stats || {}; };
/** How the leadership has fared on the floor so far: wins and losses on resolutions where the leader's office took a side. */
export function floorRecord(conv) {
  let wins = 0, losses = 0;
  const lost = [], won = [];
  for (const x of conv.resolutions || []) {
    if (!x.result || !x.leaderSide || x.result.compromise) continue;
    const leaderWon = (x.leaderSide > 0) === !!x.result.carried;
    if (leaderWon) { wins++; won.push(x); } else { losses++; lost.push(x); }
  }
  return { wins, losses, won, lost };
}
/**
 * The approval vote as a sum of named terms. opts.speech: {band, stance} once the speech is given; opts.noise: add
 * the draw of the night. Returns {terms: [{id, label, value}], mean, value}.
 */
export function approvalTerms(state, world, conv, { speech = conv.speech || null, noise = false } = {}) {
  const k = conv.party, P = state.parties[k], cy = store(state).cycle[k] || {};
  const V = VOTE, terms = [];
  const add = (id, value, label) => { if (Math.abs(value) >= 0.05) terms.push({ id, value: round(value, 1), label }); };
  const poll = pollOf(state, k), last = lastVoteOf(state, world, k);
  const pv = clamp((V.polls.k * (poll - last)) / Math.max(last, V.polls.floorVote), V.polls.lo, V.polls.hi);
  add('polls', pv, pv >= 0 ? `the polls: ${round(poll, 0)} per cent, up from ${round(last, 0)} at the last election` : `the polls: ${round(poll, 0)} per cent, down from ${round(last, 0)} at the last election`);
  const avg = state.polls?.latest?.avg || state.polls?.opinion || {};
  const top = Math.max(...Object.entries(avg).filter(([x]) => x !== 'OTH').map(([, v]) => v), 0);
  if (poll >= top - 1e-9 && poll > 0) add('leading', V.polls.leading, 'the party leads the country');
  else if (state.government?.party === k && top - poll > V.polls.trailBy) add('trailing', V.polls.govTrailing, 'a government behind in the polls');
  const el = electionRecord(state, world, k);
  const fade = clamp(1 - (state.week - el.week) / V.election.fadeWeeks, 0, 1);
  add('election', el.term * fade, el.wonGov ? 'won the last election' : el.lostGov ? 'lost the government at the last election' : el.gained ? 'gained seats at the last election' : 'lost seats at the last election');
  add('caucus', clamp(((P.cohesion ?? 64) - V.caucus.mid) / V.caucus.per, V.caucus.lo, V.caucus.hi), (P.cohesion ?? 64) >= V.caucus.mid ? 'a caucus that is holding together' : 'a caucus pulling apart');
  add('shocks', -clamp((P.shocks || 0) / V.caucus.shocksPer, 0, V.caucus.shocksMax), 'the bad weeks the party has just been through');
  const by = byLosses(state, k).length;
  add('byelections', -Math.min(V.caucus.byMax, V.caucus.byLoss * by), `${by} by-election${by === 1 ? '' : 's'} lost this year`);
  const st = V.stance[speech?.stance] || V.stance.finesse;
  const fr = floorRecord(conv);
  add('floor_wins', Math.min(V.floor.winMax, V.floor.win * fr.wins), `${fr.wins} win${fr.wins === 1 ? '' : 's'} for the leadership on the floor`);
  const floorMult = speech ? (speech.stance === 'defy' && ['triumph', 'success'].includes(speech.band) ? 1 : st.floor) : 1;
  add('floor_losses', Math.max(V.floor.lossMax, V.floor.loss * fr.losses) * floorMult, `${fr.losses} defeat${fr.losses === 1 ? '' : 's'} for the leadership on the floor${speech?.stance === 'embrace' ? ', softened by a leader who accepted them' : speech?.stance === 'defy' && floorMult > 1 ? ', made worse by a leader who defied them' : ''}`);
  add('ignored', Math.max(V.floor.ignoredMax, V.floor.ignored * (cy.ignored || 0)), 'what the last convention passed and the leader ignored');
  const un = unrest(state, world, k);
  add('organising_against', -(clamp((un - V.org.discontentFrom) / V.org.per, 0, V.org.max) + ((P.leaderSecurity ?? 70) < V.org.weakBelow ? V.org.weak : 0)), 'people organising against the leader');
  add('organising_for', (leaderStats(state, world, k).organization || 50) / V.org.leaderOrg, 'the leader\'s own organisation in the ridings');
  const since = leaderSince(state, k), tenure = state.week - since;
  if (tenure < V.tenure.honeymoonWeeks) add('honeymoon', V.tenure.honeymoon * (1 - Math.max(0, tenure) / V.tenure.honeymoonWeeks), 'a new leader, still being given time');
  else { const years = tenure / 52; if (years > V.tenure.staleAfterYears) add('tenure', Math.max(V.tenure.staleMax, (V.tenure.stalePer2Years * (years - V.tenure.staleAfterYears)) / 2), `${Math.floor(years)} years in the job`); }
  // the long run: general elections lost under this leader, years since the party last governed, the leader's age
  const gens = (state.elections || []).filter((e) => e.kind === 'general');
  const lostUnder = gens.filter((e) => e.week >= since && e.government !== k).length;
  if (lostUnder >= V.losses.from) add('losses', Math.max(V.losses.max, V.losses.per * (lostUnder - V.losses.from + 1)), `${lostUnder} general elections lost as leader`);
  const governed = ['PC', 'LIB'].includes(k) || gens.some((e) => e.government === k);
  if (governed && state.government?.party !== k) {
    const lastGov = Math.max(k === 'LIB' || k === 'PC' ? 0 : -1e9, ...gens.filter((e) => e.government === k).map((e) => e.week));
    const out = gens.filter((e) => e.week > lastGov).length ? (state.week - (gens.find((e) => e.week > lastGov)?.week ?? state.week)) / 52 : 0;
    if (out > V.wilderness.afterYears) add('wilderness', Math.max(V.wilderness.max, V.wilderness.perYear * (out - V.wilderness.afterYears)), `${Math.floor(out)} years out of office`);
  }
  const lid = state.parties[k]?.leaderId, lage = lid ? ageOf(state, world, lid) : null;
  if (lage && lage > V.age.from) add('age', Math.max(V.age.max, V.age.perYear * (lage - V.age.from)), `a leader of ${lage}`);
  if (conv.host && leaderProv(state, world, k) === conv.host.prov) add('home', V.homeCrowd, `a home crowd in ${conv.host.name}`);
  add('carry', cy.carry || 0, 'a leader who stayed on after a weak vote last time');
  const capP = (state.player.meters?.caucus || 0) >= 70 || (state.player.posts || []).length ? V.playerCapSenior : V.playerCap;
  const org = clamp((conv.org?.player || 0) + (conv.org?.floorSpeech || 0) + (conv.org?.bloc || 0), -capP, capP);
  add('player', org, org >= 0 ? `${state.player.name}'s organising for the leader` : `${state.player.name}'s organising against the leader`);
  if (speech) {
    const base = speech.unheard ? V.speech.unheard : speech.score ?? V.speech[speech.band] ?? 0;
    add('speech', base * (speech.unheard ? 1 : st.mult) + (speech.unheard ? 0 : st.add), speech.unheard ? 'the leader did not speak' : base >= 3 ? 'a speech that carried the hall' : base <= -3 ? 'a speech that fell flat' : 'the speech');
  }
  let raw = V.base + terms.reduce((s, t) => s + t.value, 0);
  const mean = raw;
  if (noise) raw += rngFrom(state.seed, conv.id, 'approval').normal(0, V.noise);
  const soften = (x) => clamp(x > V.softAt ? V.softAt + (x - V.softAt) * V.soft : x, V.min, V.max);
  return { terms: terms.sort((a, b) => Math.abs(b.value) - Math.abs(a.value)), mean: round(soften(mean), 1), value: round(soften(raw), 1) };
}
/** The three bands, tested on the ballots themselves: out at half or less; weak under seven in ten; otherwise safe. */
export const bandOf = (approve, valid) => (2 * approve <= valid ? 'out' : 10 * approve < 7 * valid ? 'weak' : 'safe');
/** The figure as it is published: a percentage cut (never rounded up) to one decimal. */
export const pctOf = (approve, valid) => (valid > 0 ? Math.floor((approve * 1000) / valid) / 10 : 0);
/** What the player's own people (or the press) put the vote at, before it is taken: a range and the reasons. */
export function estimate(state, world, conv) {
  const A = approvalTerms(state, world, conv, { speech: conv.speech || null });
  const p = state.player, pos = posOf(state);
  const own = p.party === conv.party && pos !== 'media';
  const inside = own && (state.parties[conv.party]?.leaderId === p.id || ['staffer', 'organiser'].includes(pos));
  const half = (inside ? 4 : own ? 5 : 7) - (conv.scene?.intel ? 1.5 : 0);
  const bias = rngFrom(state.seed, conv.id, 'estimate-bias').normal(0, inside ? 1 : own ? 1.5 : 2.5);
  const mid = clamp(A.mean + bias, VOTE.min + 2, VOTE.max - 2);
  return { lo: Math.round(clamp(mid - half, 5, 99)), hi: Math.round(clamp(mid + half, 5, 99)), who: inside ? 'The leader\'s office' : own ? 'Your people' : pos === 'media' ? 'The press room' : 'The papers', reasons: A.terms.filter((t) => t.id !== 'player' || own).slice(0, 5).map((t) => ({ sign: t.value >= 0 ? '+' : '−', text: t.label, size: Math.abs(t.value) >= 4 ? 'large' : Math.abs(t.value) >= 2 ? 'medium' : 'small' })), band: mid <= 50 ? 'out' : mid < 70 ? 'weak' : 'safe' };
}
/** Count the ballots: totals, the regions one by one, and the caucus against the members. */
function countBallots(state, world, conv, A, playerMark = null) {
  const k = conv.party, P = state.parties[k], r = rngFrom(state.seed, conv.id, 'count');
  const present = Math.round(conv.delegates * r.range(VOTE.turnout[0], VOTE.turnout[1]));
  const spoiled = r.int(2, Math.max(3, Math.round(present * 0.012)));
  const valid = present - spoiled;
  let approve = Math.round((valid * A) / 100);
  // the player's own ballot is one of them
  if (playerMark === 'approve' && approve < valid && r.chance(0.5)) approve += 1;
  if (playerMark === 'disapprove' && approve > 0 && r.chance(0.5)) approve -= 1;
  const host = conv.host?.region, lp = regionOf(leaderProv(state, world, k) || 'ON');
  const w = Object.fromEntries(REGIONS.map((x) => [x, REGION_SHARE[x] * (x === host ? 1.25 : 1) * (0.5 + (P.strength?.[{ Atlantic: 'NS', Quebec: 'QC', Ontario: 'ON', Prairies: 'SK', BC: 'BC' }[x]] ?? 30) / 60)]));
  const wt = Object.values(w).reduce((s, x) => s + x, 0);
  let left = valid;
  const regs = REGIONS.map((x, i) => { const n = i === REGIONS.length - 1 ? left : Math.round((valid * w[x]) / wt); left -= n; return { region: x, n, off: (x === lp ? 6 : 0) + (x === host ? 2 : 0) + r.normal(0, 5) }; });
  const mean = regs.reduce((s, x) => s + x.off * x.n, 0) / valid;
  let got = 0;
  for (const x of regs) { x.approve = clamp(Math.round((x.n * (A + x.off - mean)) / 100), 0, x.n); got += x.approve; }
  // make the regions add up to the count
  for (let i = 0, d = approve - got; d !== 0 && i < 4000; i++) { const x = regs[i % regs.length]; if (d > 0 && x.approve < x.n) { x.approve++; d--; } else if (d < 0 && x.approve > 0) { x.approve--; d++; } }
  const cn = Math.max(4, Math.min(Math.round(valid * 0.3), (P.seats || 0) + Math.round(valid * 0.04)));
  const un = unrest(state, world, k);
  const cA = clamp(A + ((P.cohesion ?? 64) - 64) / 2 - (un - 35) / 5 + ((P.leaderSecurity ?? 70) - 70) / 4 + r.normal(0, 3), 4, 99);
  const cApprove = clamp(Math.round((cn * cA) / 100), Math.max(0, approve - (valid - cn)), Math.min(cn, approve));
  const order = r.shuffle(regs.map((x) => x.region));
  return { present, spoiled, valid, approve, disapprove: valid - approve, pct: pctOf(approve, valid), band: bandOf(approve, valid), regions: order.map((reg) => { const x = regs.find((y) => y.region === reg); return { region: reg, approve: x.approve, disapprove: x.n - x.approve }; }), caucus: { n: cn, approve: cApprove, pct: pctOf(cApprove, cn) }, members: { n: valid - cn, approve: approve - cApprove, pct: pctOf(approve - cApprove, valid - cn) } };
}

// ------------------------------------------------------------------------------------------------ the three days, beat by beat
/** The beats of the convention, in order: Friday, Saturday, Sunday and the morning after. */
export function beatsOf(conv) {
  const n = keyCount(conv);
  return ['arrive', 'workshops', 'suites', ...Array.from({ length: n }, (_, i) => `plenary${i}`), 'night', 'lastvotes', 'speech', 'ballot', 'after'];
}
export const dayOfBeat = (b) => (['arrive', 'workshops', 'suites'].includes(b) ? 0 : /^plenary|^night$/.test(b) ? 1 : 2);
const scene = (conv) => (conv.scene ||= { beats: {}, attend: null, allies: 0, intel: false });
export const paperOf = (conv) => (conv.resolutions || []).filter((x) => x.order).sort((a, b) => a.order - b.order);
export const keyResolutions = (conv) => paperOf(conv).filter((x) => x.plenary != null).sort((a, b) => a.plenary - b.plenary);
/** The hall's mood, 0 to 100: where the vote stands, and how the floor has gone for the platform party. */
export function hallMood(state, world, conv) {
  const A = approvalTerms(state, world, conv).mean, fr = floorRecord(conv);
  return Math.round(clamp(50 + (A - 68) * 1.4 + fr.wins * 2 - fr.losses * 4 + (conv.scene?.moodBonus || 0), 5, 95));
}
/** One counted vote on a resolution. swing: the player's part in points (already capped). */
function floorVote(state, world, conv, x, swing = 0, { fixed = null } = {}) {
  const k = conv.party, P = state.parties[k], r = rngFrom(state.seed, conv.id, 'vote', x.id);
  const sec = P.leaderSecurity ?? 70;
  let members = FLOOR.base + FLOOR.lean * x.memberLean + FLOOR.leader * x.leaderSide * ((sec - 40) / 40) + swing + r.normal(0, FLOOR.memberNoise);
  let caucus = FLOOR.base + FLOOR.caucusLean * x.caucusLean + FLOOR.caucusLeader * x.leaderSide + swing * 0.4 + r.normal(0, FLOOR.caucusNoise);
  if (fixed != null) { members = fixed + r.normal(0, 1.5); caucus = fixed - 4 + r.normal(0, 3); }
  members = clamp(members, 6, 96); caucus = clamp(caucus, 4, 98);
  const present = Math.round(conv.delegates * r.range(0.7, 0.9));
  const cn = Math.round(present * FLOOR.caucusShare), mn = present - cn;
  const cy = Math.round((cn * caucus) / 100), my = Math.round((mn * members) / 100);
  const yes = cy + my, no = present - yes;
  const pct = round((yes / present) * 100, 1);
  const need = x.kind === 'constitutional' ? FLOOR.twoThirds : 50;
  const host = conv.host?.region;
  const f = fileOf(x.key);
  const regs = REGIONS.map((reg) => { const n = Math.round(mn * REGION_SHARE[reg] * (reg === host ? 1.25 : 1)); const off = ((f?.regionWeights?.[reg] ?? 1) - 1) * 14 * Math.sign(x.memberLean || 0.1) + (x.sponsor.region === reg ? 7 : 0) + r.normal(0, 5); return { region: reg, n, pct: clamp(members + off, 3, 97) }; });
  return { members: round(members, 1), caucus: round(caucus, 1), pct, yes, no, need, carried: pct > need, atOdds: (members > 50) !== (caucus > 50), bound: pct >= FLOOR.bind && pct > need, byRegion: regs.map((g) => ({ region: g.region, yes: Math.round((g.n * g.pct) / 100), no: g.n - Math.round((g.n * g.pct) / 100) })), swing: round(swing, 1) };
}
const capSwing = (x) => clamp(x, -FLOOR.playerCap, FLOOR.playerCap);
/**
 * Run one beat (once). `choice` is the player's part in it, or null when the player is not there. The results are
 * kept on the convention; the same beat is never run twice, so what the player saw is what the record shows.
 */
export function runBeat(state, world, conv, beat, choice = null) {
  const S = scene(conv);
  if (S.beats[beat]) return S.beats[beat];
  if (conv.status !== 'held') conv.status = 'live';
  const k = conv.party, P = state.parties[k];
  const r = rngFrom(state.seed, conv.id, 'beat', beat);
  const out = { beat, choice: choice ? { ...choice } : null };
  const paper = paperOf(conv);
  const skill = (a, sd = 1.8) => attr(state, a) + r.normal(0, sd);
  if (beat === 'arrive') {
    out.mood = hallMood(state, world, conv);
    if (choice?.how === 'lobby') { S.allies += 1; out.text = 'ally'; }
    if (choice?.how === 'tables') { S.tables = true; }
    if (choice?.how === 'welcome') { S.moodBonus = (S.moodBonus || 0) + (choice.tone === 'pointed' ? -1 : 3); out.welcome = choice.tone || 'warm'; }
    if (choice?.how === 'press') S.pressFriend = true;
  } else if (beat === 'workshops') {
    out.rooms = {};
    const merged = new Set();
    for (const x of paper) {
      const mine = choice && choice.res === x.id ? choice.act : null;
      let p = FLOOR.workshopSurvive + (x.order <= keyCount(conv) ? 0.17 : 0) + x.memberLean * 0.1 + (mine === 'speak_for' ? 0.2 : mine === 'speak_against' ? -0.2 : 0);
      let what = 'reported';
      const twin = paper.find((y) => y !== x && y.key === x.key && y.room === x.room && !merged.has(y.id) && !merged.has(x.id) && y.status === 'paper');
      if (mine === 'table') { const ok = skill('backroom') - x.memberLean * 3 >= 5.2; what = ok ? 'killed' : 'reported'; out.tabled = { id: x.id, ok }; }
      else if (mine === 'amend') { const ok = skill('policy') >= 4.4 && x.stance !== 0; if (ok) { x.stance -= Math.sign(x.stance); x.memberLean = round(clamp(x.memberLean + 0.1, -1, 1), 2); x.caucusLean = round(clamp(x.caucusLean + 0.25, -1, 1), 2); if (x.stance === 0 && x.leaderSide < 0) x.leaderSide = 0; x.amended = 'you'; reclause(state, conv, x); what = 'amended'; } out.amended = { id: x.id, ok }; }
      else if (mine === 'merge' && twin) { const ok = skill('backroom') >= 4; if (ok) { merged.add(twin.id); twin.status = 'merged'; twin.mergedInto = x.id; x.stance = Math.trunc((x.stance + twin.stance) / 2); x.leaderSide = 0; x.memberLean = round((x.memberLean + twin.memberLean) / 2 + 0.2, 2); x.caucusLean = round((x.caucusLean + twin.caucusLean) / 2 + 0.2, 2); x.composite = true; reclause(state, conv, x); what = 'composite'; } out.merged = { id: x.id, with: twin.id, ok }; }
      else if (!merged.has(x.id)) {
        const roll = r.next();
        if (roll > clamp(p, 0.1, 0.97)) what = 'killed';
        else if (twin && r.chance(0.3)) { merged.add(twin.id); twin.status = 'merged'; twin.mergedInto = x.id; x.stance = Math.trunc((x.stance + twin.stance) / 2); x.leaderSide = 0; x.memberLean = round((x.memberLean + twin.memberLean) / 2 + 0.15, 2); x.caucusLean = round((x.caucusLean + twin.caucusLean) / 2 + 0.15, 2); x.composite = true; reclause(state, conv, x); what = 'composite'; }
        else if (Math.abs(x.stance) >= 2 && r.chance(0.35)) { x.stance -= Math.sign(x.stance); x.caucusLean = round(clamp(x.caucusLean + 0.2, -1, 1), 2); x.amended = 'workshop'; reclause(state, conv, x); what = 'amended'; }
      }
      if (mine === 'speak_for') x.memberLean = round(clamp(x.memberLean + 0.1, -1, 1), 2);
      if (mine === 'speak_against') x.memberLean = round(clamp(x.memberLean - 0.1, -1, 1), 2);
      if (x.status === 'merged') what = 'merged';
      if (what === 'killed') x.status = 'killed';
      x.workshop = what;
      (out.rooms[x.room] ||= []).push({ id: x.id, what });
    }
    // what survives goes to the floor: the first few are debated in full on Saturday, the rest are voted on Sunday morning
    // Saturday's plenary takes the fights: the texts with the most at stake, in the order the committee set them
    const heat = (x) => x.salience + Math.abs(x.stance) * 0.8 + (x.leaderSide < 0 ? 1.2 : 0) + (x.kind === 'rebuke' ? 1 : 0) + (x.player ? 1.5 : 0) + (x.composite ? 0.5 : 0);
    const alive = paperOf(conv).filter((x) => x.status === 'paper');
    const hot = new Set(alive.slice().sort((a, b) => heat(b) - heat(a)).slice(0, keyCount(conv)).map((x) => x.id));
    let n = 0;
    alive.forEach((x) => { if (hot.has(x.id)) x.plenary = n++; else x.sunday = true; });
  } else if (beat === 'suites') {
    out.visits = (choice?.visits || []).slice(0, 2);
    for (const v of out.visits) {
      if (v === 'leader') { if (state.parties[k].leaderId !== state.player.id && state.player.party === k) applyDelta(state, { path: 'leader.loyalty', amount: 2, reason: 'Seen in the leader\'s suite at the convention', source: 'live', kind: 'event' }); S.knowsStance = true; }
      if (v === 'dissidents') { S.intel = true; S.metPlotters = true; }
      if (v === 'youth') S.allies += 1;
      if (v === 'money') { S.intel = true; if (state.player.party === k) applyDelta(state, { path: 'partyBase', amount: 0.6, reason: 'Worked the hospitality suites', source: 'live', kind: 'event' }); }
      if (v === 'host') { S.moodBonus = (S.moodBonus || 0) + 1; S.hostFriend = true; }
    }
  } else if (/^plenary/.test(beat)) {
    const x = keyResolutions(conv)[+beat.slice(7)];
    if (!x) { out.empty = true; S.beats[beat] = out; return out; }
    out.res = x.id;
    let swing = 0, fixed = null;
    const side = choice?.act === 'for' || choice?.act === 'bloc_for' ? 1 : choice?.act === 'against' || choice?.act === 'bloc_against' ? -1 : choice?.act === 'defend' ? x.leaderSide : choice?.act === 'embarrass' ? -x.leaderSide : 0;
    if (choice && ['for', 'against', 'defend', 'embarrass'].includes(choice.act)) {
      // a written speech is judged; a line chosen at the microphone rides on the speaker's own gifts
      const band = choice.band || (() => { const s = skill('oratory', 2); return s >= 8.5 ? 'success' : s >= 5 ? 'desk' : s >= 3 ? 'muddle' : 'flop'; })();
      out.band = band;
      swing += side * (FLOOR.speech[band] ?? 1) + side * (S.allies > 0 ? 1 : 0);
      if (S.allies > 0) { S.allies -= 1; out.ally = true; }
      if (choice.act === 'defend' || choice.act === 'embarrass') { (conv.org ||= { player: 0, acts: [] }).floorSpeech = clamp((conv.org.floorSpeech || 0) + (choice.act === 'defend' ? 1.5 : -1.5) * (['flop', 'backfire'].includes(band) ? 0.3 : 1), -1.5, 1.5); out.leadership = choice.act; }
    }
    if (choice?.act === 'organise') { const g = clamp(FLOOR.organise[0] + (attr(state, 'organization') - 3) * 0.25 + r.range(0, 0.6) + (S.tables ? 0.5 : 0), FLOOR.organise[0], FLOOR.organise[1]); swing += (choice.side === 'against' ? -1 : 1) * g; out.organised = { region: choice.region || conv.host?.region || 'Ontario', pts: round(g, 1), side: choice.side || 'for' }; }
    if (choice?.act === 'bloc_for' || choice?.act === 'bloc_against') { swing += side * 4; out.bloc = side; }
    if (choice?.act === 'amend' && x.stance !== 0) {
      const pv = 50 + 10 * x.caucusLean * -Math.sign(x.stance) + (attr(state, 'policy') - 5) * 2 + r.normal(4, 6);
      out.amendment = { pct: round(clamp(pv, 20, 80), 1), carried: pv > 50 };
      if (pv > 50) { x.stance -= Math.sign(x.stance); x.memberLean = round(clamp(x.memberLean + 0.12, -1, 1), 2); x.caucusLean = round(clamp(x.caucusLean + 0.3, -1, 1), 2); if (x.stance === 0 && x.leaderSide < 0) x.leaderSide = 0; x.amended = 'you'; reclause(state, conv, x); }
    } else if (!choice && Math.abs(x.stance) >= 2 && r.chance(0.3)) { x.stance -= Math.sign(x.stance); x.caucusLean = round(clamp(x.caucusLean + 0.2, -1, 1), 2); x.amended = 'floor'; reclause(state, conv, x); out.amendment = { pct: round(r.range(51, 62), 1), carried: true, npc: true }; }
    if (choice?.act === 'broker') {
      const ok = skill('backroom') + (S.allies > 0 ? 1 : 0) >= 5;
      out.broker = { ok };
      if (ok) { x.stance = Math.trunc(x.stance / 2); x.compromise = true; x.composite = true; reclause(state, conv, x); fixed = r.range(65, 75); } else swing -= 1;
    }
    x.result = floorVote(state, world, conv, x, capSwing(swing), { fixed });
    if (x.compromise) x.result.compromise = true;
    x.status = x.result.carried ? 'carried' : 'defeated';
    x.playerAct = choice?.act || null;
    out.result = x.result;
  } else if (beat === 'night') {
    out.room = choice?.room || 'none';
    if (choice && ['save', 'sink'].includes(choice.room)) {
      const O = (conv.org ||= { player: 0, acts: [] });
      const g = clamp(0.5 + (attr(state, 'organization') - 3) * 0.15 + r.range(0, 0.4), 0.3, 1.2) * (choice.quiet ? VOTE.quiet : 1);
      O.player = round((O.player || 0) + (choice.room === 'save' ? g : -g), 2);
      O.acts.push({ week: state.week, side: choice.room, region: 'the count room', quiet: !!choice.quiet, pts: round(g, 2) });
      if (choice.quiet && r.chance(VOTE.exposure)) O.exposed = true;
      if (!choice.quiet) O.open = choice.room;
      out.pts = round(g, 2); out.quiet = !!choice.quiet; out.exposed = !!O.exposed;
    }
  } else if (beat === 'lastvotes') {
    out.results = [];
    for (const x of paperOf(conv).filter((y) => y.status === 'paper' && y.plenary == null)) { x.result = floorVote(state, world, conv, x, 0); x.status = x.result.carried ? 'carried' : 'defeated'; out.results.push({ id: x.id, pct: x.result.pct, carried: x.result.carried }); }
  } else if (beat === 'speech') {
    const fr = floorRecord(conv);
    const leaderIsPlayer = P.leaderId === state.player.id;
    if (leaderIsPlayer) conv.speech = choice?.stance ? { stance: choice.stance, band: choice.band || 'desk', player: true, written: !!choice.written } : { unheard: true, player: true, stance: 'finesse' };
    else {
      const sec = P.leaderSecurity ?? 70;
      const stance = fr.losses >= 2 ? (sec >= 72 && r.chance(0.35) ? 'defy' : r.chance(0.6) ? 'embrace' : 'finesse') : fr.losses === 1 ? r.pick(['embrace', 'finesse', 'finesse']) : 'finesse';
      const score = round(clamp(((leaderStats(state, world, k).debate || 55) - 60) / 10 + r.normal(0, 2), -6, 6), 1);
      conv.speech = { stance, score, band: score >= 4.5 ? 'triumph' : score >= 1.5 ? 'success' : score > -1.5 ? 'desk' : score > -4.5 ? 'muddle' : 'flop' };
    }
    out.speech = conv.speech;
  } else if (beat === 'ballot') {
    if (!conv.speech) runBeat(state, world, conv, 'speech', null);
    if (choice?.bloc) (conv.org ||= { player: 0, acts: [] }).bloc = choice.mark === 'approve' ? 1.5 : choice.mark === 'disapprove' ? -1.5 : 0;
    const A = approvalTerms(state, world, conv, { noise: true });
    conv.vote = { ...countBallots(state, world, conv, A.value, choice?.mark || null), terms: A.terms.slice(0, 8), playerMark: choice?.mark || null, week: state.week };
    out.vote = { pct: conv.vote.pct, band: conv.vote.band };
  } else if (beat === 'after') {
    if (!conv.vote) runBeat(state, world, conv, 'ballot', null);
    decide(state, world, conv);
    out.aftermath = conv.aftermath.decision;
  }
  S.beats[beat] = out;
  return out;
}
/** Run every beat that has not been played (the player was not there, or left): then the convention is over. */
export function finishConvention(state, world, conv) {
  if (conv.status === 'held') return conv;
  if (!conv.host) { const c = conv.bids[0]; if (!c) return conv; }
  for (const b of beatsOf(conv)) runBeat(state, world, conv, b, null);
  closeConvention(state, world, conv);
  return conv;
}

// ------------------------------------------------------------------------------------------------ what follows
const GROUP_OF = { economy: 'working families', energy: 'the energy provinces and the people who pay the heating bill', unity: 'voters who follow the national question', west: 'the West', atlantic: 'the Atlantic provinces', social: 'families, pensioners and the churches', world: 'voters who follow foreign policy', house: 'voters who follow Ottawa' };
const PROVS_OF = { Atlantic: ['NS', 'NB', 'NL', 'PE'], Quebec: ['QC'], Ontario: ['ON'], Prairies: ['MB', 'SK', 'AB'], BC: ['BC'] };
/** How a resolution plays with the public: −1 to +1 (the mood of the year, the state of the economy, and how far it goes). */
function popularity(state, conv, x) {
  const f = fileOf(x.key);
  if (!f) return 0;
  const r = rngFrom(state.seed, 'popularity', x.key, String(state.date).slice(0, 4));
  const e = state.economy?.weekly || {};
  let v = r.normal(0.1, 0.45);
  if (f.axis === 'econ') v += (x.pole === 'a' ? 1 : -1) * ((e.unemployment ?? 7.5) > 8.5 || (e.prime ?? 12) > 14 ? 0.3 : -0.1);
  if (Math.abs(x.stance) >= 2) v -= 0.35;
  return clamp(v, -1, 1);
}
/** Close the books: party lines, the polls, the regions, the leader's standing, who remembers what, and the work that follows. */
function closeConvention(state, world, conv) {
  const k = conv.party, P = state.parties[k], cy = store(state).cycle[k] || {};
  const lines = (P.lines ||= {});
  let driverTotal = 0, atOdds = 0;
  const fr = floorRecord(conv);
  const carried = [], defeated = [];
  for (const x of paperOf(conv)) {
    if (!x.result) continue;
    if (x.result.atOdds) atOdds++;
    if (!x.result.carried) { defeated.push(x); continue; }
    carried.push(x);
    const f = fileOf(x.key);
    if (f && x.kind === 'policy') {
      lines[x.key] = { pole: x.pole, stance: x.stance, text: x.clause, title: x.short, convId: conv.id, week: state.week, city: conv.host?.name || null, pct: x.result.pct, bound: !!x.result.bound, leaderSide: x.leaderSide };
      const pop = popularity(state, conv, x);
      const amt = clamp(0.25 * x.salience * pop, -0.9, 0.9);
      if (Math.abs(driverTotal + amt) <= 1.5 && Math.abs(amt) >= 0.08) { driverTotal += amt; addDriver(state, { party: k, amount: round(amt, 2), label: `convention: ${f.noun}`, decayWeeks: 16, source: 'convention' }); x.public = { pts: round(amt, 2), among: GROUP_OF[f.topic] || 'voters' }; }
      for (const [reg, w] of Object.entries(f.regionWeights || {})) if (w >= 1.2) for (const pv of PROVS_OF[reg] || []) P.strength[pv] = clamp((P.strength[pv] ?? 30) + (pop >= 0 ? 2 : -2), 0, 100);
    }
    if (x.cabinet || (x.kind === 'rebuke' && state.government?.party === k)) { P.shocks = (P.shocks || 0) + 6; addDriver(state, { party: k, amount: -0.4, label: 'a convention rebukes its own government', decayWeeks: 12, source: 'convention' }); conv.rebuke = x.id; }
  }
  for (const x of fr.lost) if (x.salience >= 2.5) P.leaderSecurity = clamp((P.leaderSecurity ?? 70) - 3, 0, 100);
  if (atOdds) P.cohesion = clamp((P.cohesion ?? 64) - 2 * Math.min(2, atOdds), 0, 100);
  const orderly = fr.losses <= 1 && atOdds <= 1 && conv.vote?.band === 'safe';
  addDriver(state, { party: k, amount: orderly ? 0.6 : conv.vote?.band === 'out' || fr.losses >= 3 ? -0.8 : -0.2, label: orderly ? 'a united convention' : 'a divided convention', decayWeeks: 6, source: 'convention' });
  cy.usedKeys = paperOf(conv).map((x) => x.key);
  // people remember a floor fight
  const p = state.player, mem = (conv.memory ||= []);
  if (p.party === k) for (const x of keyResolutions(conv)) {
    if (!x.playerAct || !x.result || ['listen'].includes(x.playerAct)) continue;
    const with_ = ['for', 'bloc_for', 'organise'].includes(x.playerAct) && (x.result.swing >= 0) || (x.playerAct === 'defend' && x.leaderSide > 0) || (x.playerAct === 'embarrass' && x.leaderSide < 0);
    if (x.sponsor.wing === 'player') continue;
    mem.push({ name: x.sponsor.name, role: x.sponsor.role, feeling: with_ ? 1 : -1, what: `${with_ ? 'stood with' : 'spoke against'} ${x.sponsor.name}'s resolution on ${x.noun}`, won: !!x.result.carried === !!with_ });
    if (x.sponsor.npcId) queueRegard(state, x.sponsor.npcId, with_ ? 8 : -6, with_ ? `Stood with me on ${x.noun} at the convention` : `Spoke against my resolution on ${x.noun} at the convention`, { source: 'event', isPublic: true });
  }
  for (const f of conv.favours || []) if (f.kept == null) { f.kept = false; mem.push({ name: f.name, role: 'national executive', feeling: -1, what: `is still owed ${f.want}` }); }
  // the absent are noticed
  const S = scene(conv);
  const mine = p.party === k && posOf(state) !== 'media';
  if (mine && (!S.attend || S.attend === 'tv') && ['mp', 'senator'].includes(posOf(state)) && P.leaderId !== p.id) { applyDelta(state, { path: 'partyBase', amount: -2, reason: `Stayed away from the party's convention in ${conv.host?.name || 'the host city'}`, source: 'live', kind: 'event', noCurve: true }); conv.absent = true; logLive(state, { kind: 'convention', what: `stayed away from the ${partyName(state, k)} policy convention in ${conv.host?.name || 'the host city'}`, how: 'The riding presidents noticed the empty chair in the caucus section.' }); }
  // follow-up work for the player (never booked: offered)
  conv.followups = buildFollowups(state, world, conv, { carried, atOdds });
  conv.status = 'held';
  conv.heldWeek = state.week;
  // the texts that never reached the order paper are not kept
  conv.resolutions = conv.resolutions.filter((x) => x.order || x.player);
  rollCycle(state, conv);
  const v = conv.vote;
  const leader = nameOf(state, world, conv.leaderAtVote || P.leaderId) || 'the leader';
  note(state, conv, 'vote', `${partyName(state, k)} convention, ${conv.host?.name || ''}: ${v.approve.toLocaleString('en-CA')} of ${v.valid.toLocaleString('en-CA')} delegates approve of ${conv.leaderName || leader}'s leadership, ${v.pct} per cent. ${v.band === 'out' ? 'Under the party\'s rule the leader is out, and a leadership race opens.' : v.band === 'weak' ? (conv.aftermath?.decision === 'resigns' ? 'The leader will step down.' : conv.aftermath?.decision === 'stays' ? 'The leader says the mandate is enough and will stay.' : 'The leader is consulting.') : 'The leader is confirmed.'}`);
  state.log.push({ week: state.week, type: 'convention_held', party: k, city: conv.host?.id || null, approval: v.pct, band: v.band });
  // the three days are written down once, as they went: the papers, the forum and the player read the same account
  try { stages.afterClose?.(state, world, conv); } catch { /* the record is told when it is first read */ }
}
function buildFollowups(state, world, conv, { carried, atOdds }) {
  const p = state.player, k = conv.party, pos = posOf(state);
  if (p.party !== k || pos === 'media') return [];
  const out = [];
  const leader = state.parties[k].leaderId === p.id;
  const top = carried.filter((x) => x.kind === 'policy').sort((a, b) => b.salience - a.salience);
  if (leader) for (const x of carried.filter((y) => y.result.bound && y.leaderSide < 0).slice(0, 2)) out.push({ id: `honour-${x.id}`, kind: 'honour', res: x.id, title: `Act on the convention's resolution on ${x.noun}`, text: `The convention bound the party to ${x.clause}. You opposed it. Adopt it as the party's position within twelve weeks, or be seen to ignore the members.`, hours: 3, due: state.week + LEAD.follow, done: null });
  if (['mp', 'senator'].includes(pos) && top[0]) out.push({ id: `house-${top[0].id}`, kind: 'house', res: top[0].id, title: `Carry the ${top[0].short} resolution into the House`, text: `${top[0].sponsor.name} and the delegates who passed it will be watching for the first member to raise it on the floor of the ${pos === 'senator' ? 'Senate' : 'House'}.`, hours: 5, attr: 'oratory', due: state.week + LEAD.follow, done: null });
  const plank = top.find((x) => x !== top[0]) || top[0];
  if (plank) out.push({ id: `plank-${plank.id}`, kind: 'plank', res: plank.id, title: `Write the platform plank on ${plank.noun}`, text: `The policy committee needs four paragraphs a candidate can read from a doorstep. Whoever writes them decides what the resolution means.`, hours: 4, attr: 'policy', due: state.week + LEAD.follow, done: null });
  if (atOdds || conv.vote?.band !== 'safe') out.push({ id: 'mend', kind: 'mend', title: 'Mend the split', text: `Caucus and membership left ${conv.host?.name || 'the hall'} on different sides. A round of telephone calls to riding presidents and to the members who lost on the floor would cost a week of evenings.`, hours: 6, attr: 'backroom', due: state.week + LEAD.follow, done: null });
  if (conv.rebuke && (leader || (p.posts || []).length)) out.push({ id: 'answer', kind: 'answer', title: 'Answer the convention', text: 'The convention asked the cabinet to think again. The ministry must answer within twelve weeks: change course, or say why not.', hours: 4, attr: 'policy', due: state.week + LEAD.follow, done: null });
  return out.slice(0, 4);
}
/** The player takes up (or settles) a follow-up. choice: for 'honour' and 'answer', 'adopt' or 'refuse'. */
export function followAct(state, world, convId, fid, choice = null, spendHours = null) {
  const conv = convById(state, convId);
  const f = conv?.followups?.find((x) => x.id === fid);
  if (!f) return { ok: false, error: 'No such task.' };
  if (f.done) return { ok: false, error: 'That is done.' };
  if (state.phase !== 'open') return { ok: false, error: 'The turn is done. Go on to the next turn first.' };
  if (state.week > f.due) return { ok: false, error: 'The moment has passed: the convention was too long ago.' };
  const refuse = choice === 'refuse';
  if (!refuse && spendHours) { const err = spendHours(f.hours); if (err) return { ok: false, error: err }; }
  const k = conv.party, P = state.parties[k], r = rngFrom(state.seed, conv.id, 'follow', fid);
  const x = f.res ? conv.resolutions.find((y) => y.id === f.res) : null;
  const give = (path, amount, reason) => applyDelta(state, { path, amount, reason, source: 'live', kind: 'event' });
  const ok = f.attr ? attr(state, f.attr) + r.normal(0, 1.8) >= 4.3 : true;
  let text = '';
  if (f.kind === 'honour') {
    if (refuse) { P.shocks = (P.shocks || 0) + 8; P.leaderSecurity = clamp((P.leaderSecurity ?? 70) - 5, 0, 100); (store(state).cycle[k] ||= {}).ignored = (store(state).cycle[k].ignored || 0) + 1; if (P.lines?.[x.key]) P.lines[x.key].ignored = true; text = `You tell the national executive the caucus will not be bound on ${x.noun}. ${x.sponsor.name} tells the press the leader has "torn up the members' ballot". It will be remembered at the next convention.`; }
    else { if (P.lines?.[x.key]) P.lines[x.key].honoured = true; P.leaderSecurity = clamp((P.leaderSecurity ?? 70) + 2, 0, 100); text = `The party's position is now the convention's: to ${x.clause}. ${x.sponsor.name} sends a two-line letter of thanks, and the caucus members who opposed it send nothing.`; }
  } else if (f.kind === 'house') { give('partyBase', ok ? 2.5 : 0.8, `Carried the convention's ${x.short} resolution into the House`); give('profile', ok ? 1 : 0.2, 'Spoke for the convention in the House'); (conv.memory ||= []).push({ name: x.sponsor.name, role: x.sponsor.role, feeling: 1, what: `took the ${x.noun} resolution to the floor of the House` }); text = ok ? `You read the resolution into the record and asked the minister what he meant to do about it. ${x.sponsor.name} has the page of Hansard framed, or says so.` : 'You raised it late on a Friday to forty empty desks. It is in Hansard, which is something; nobody at headquarters has mentioned it.'; }
  else if (f.kind === 'plank') { give('partyBase', ok ? 2 : 0.6, `Wrote the platform plank on ${x.noun}`); give('leader.competence', ok ? 1.5 : 0, 'A usable plank from the convention\'s resolution'); if (P.lines?.[x.key]) P.lines[x.key].plank = state.player.name; text = ok ? `Four paragraphs, costed, with a sentence a candidate can say at a door. The policy committee adopted it without a comma changed; it is the party's plank on ${x.noun} now, and it is yours.` : 'The committee thanked you and rewrote it. Two of your sentences survive, which is two more than most drafts manage.'; }
  else if (f.kind === 'mend') { if (ok) P.cohesion = clamp((P.cohesion ?? 64) + 2, 0, 100); give('caucus', ok ? 2 : 0.5, 'Mended fences after the convention'); give('partyBase', ok ? 1.5 : 0.5, 'Called the riding presidents after the convention'); text = ok ? 'Thirty calls in six evenings. Nobody changed their mind about the resolution, but three riding presidents who had stopped returning caucus calls have started again.' : 'The calls were made. Most were short. One riding president asked whether headquarters had put you up to it.'; }
  else if (f.kind === 'answer') {
    if (refuse) { addDriver(state, { party: k, amount: -0.3, label: 'the cabinet ignores its convention', decayWeeks: 10, source: 'convention' }); P.leaderSecurity = clamp((P.leaderSecurity ?? 70) - 3, 0, 100); (store(state).cycle[k] ||= {}).ignored = (store(state).cycle[k].ignored || 0) + 1; text = 'The ministry\'s answer is a letter from the party president\'s office noting the resolution "with interest". The delegates who moved it can read.'; }
    else { P.shocks = Math.max(0, (P.shocks || 0) - 6); give('partyBase', 2, 'Answered the convention'); text = 'The ministry announces a review and names two of the resolution\'s movers to it. It costs a week of headlines about a government that backed down, and buys a membership that believes it was heard.'; }
  }
  f.done = { week: state.week, refused: refuse, ok, text };
  logLive(state, { kind: 'convention', won: refuse ? false : ok ? true : null, what: `${refuse ? 'refused to' : 'took up the task to'} ${f.title.charAt(0).toLowerCase()}${f.title.slice(1)} after the ${partyName(state, k)} convention`, how: text });
  return { ok: true, text };
}

// ------------------------------------------------------------------------------------------------ the leader after the vote
const caucusNames = (state, world, k, n, salt) => { const ids = Object.values(state.ridings || {}).map((x) => x.mp).filter((id) => id && id !== state.player.id && id !== state.parties[k].leaderId && partyOf(state, world, id) === k && isActive(state, world, id)).sort((a, b) => ((state.generated?.[b]?.stats || world.npcs?.[b]?.stats || {}).profile || 0) - ((state.generated?.[a]?.stats || world.npcs?.[a]?.stats || {}).profile || 0)); const top = ids.slice(0, 8); return rngFrom(state.seed, salt).shuffle(top).slice(0, n); };
/** The leader is out (automatic at 50 per cent or less): an interim leader is named and a leadership race opens. */
export function turfLeader(state, world, conv) {
  const k = conv.party, P = state.parties[k], going = P.leaderId;
  const gov = state.government?.party === k && state.government?.pm === going;
  const r = rngFrom(state.seed, conv.id, 'turf');
  const race = activeRace(state, k) || openRace(state, world, k, { cause: 'review', weeks: gov ? r.int(12, 14) : null });
  // the interim leader: the best-known member of caucus who is not a candidate (never the player: nothing is decided for them)
  const running = new Set((race?.candidates || []).map((c) => c.id));
  const interim = caucusNames(state, world, k, 8, `${conv.id}-interim`).find((id) => !running.has(id) && !(P.formerLeaders || []).includes(id)) || null;
  if (going && going !== state.player.id && state.npcs?.[going] !== undefined) dyn(state, going).leaderEmeritus = true;
  if (interim) { P.interimLeaderId = interim; P.leaderId = interim; P.leaderSince = state.week; }
  P.leaderSecurity = 60; P.shocks = (P.shocks || 0) + 6;
  // a Prime Minister voted out by the party stays in office as a caretaker until the party has chosen: the Crown's
  // first minister is not changed by a party vote, and no election is advised in the meantime
  if (gov) state.government.caretaker = { since: state.week, party: k };
  return { going, interim, race, caretaker: gov };
}
function resign(state, world, conv, { rerun = false } = {}) {
  const k = conv.party, P = state.parties[k], going = P.leaderId;
  const gov = state.government?.party === k && state.government?.pm === going;
  const race = activeRace(state, k) || openRace(state, world, k, { cause: 'review', weeks: gov ? rngFrom(state.seed, conv.id, 'resign-weeks').int(12, 14) : null });
  if (rerun && race && going && !race.candidates.some((c) => c.id === going)) {
    race.candidates.push({ id: going, support: 15 + (conv.vote.pct - 50) / 2 });
    P.formerLeaders = (P.formerLeaders || []).filter((id) => id !== going);
    race.rerun = going;
  }
  return race;
}
/** After the count: what the rules and the leader decide. */
function decide(state, world, conv) {
  const k = conv.party, P = state.parties[k], v = conv.vote, V = VOTE;
  const leader = P.leaderId, isPlayer = leader === state.player.id;
  const r = rngFrom(state.seed, conv.id, 'decide');
  const cy = store(state).cycle[k] || {};
  conv.leaderAtVote = leader;
  conv.leaderName = nameOf(state, world, leader) || 'the leader';
  const A = v.pct;
  const am = (conv.aftermath = { band: v.band, week: state.week, leader, player: isPlayer });
  const O = conv.org || {};
  const p = state.player;
  const plotter = p.party === k && !isPlayer && (O.open === 'sink' || (O.exposed && (O.player || 0) < 0) || ((O.floorSpeech || 0) < 0 && (O.player || 0) <= 0.5));
  const loyalist = !plotter && p.party === k && !isPlayer && (O.open === 'save' || (O.floorSpeech || 0) > 0 || (O.player || 0) > 0.5);
  cy.carry = 0;
  if (v.band === 'out') {
    const t = turfLeader(state, world, conv);
    Object.assign(am, { decision: 'out', interim: t.interim, interimName: nameOf(state, world, t.interim), raceId: t.race?.id || null, caretaker: t.caretaker });
    if (plotter) { applyDelta(state, { path: 'profile', amount: 3, reason: 'Helped bring down the leader', source: 'live', kind: 'event' }); applyDelta(state, { path: 'caucus', amount: -2, reason: 'Some in caucus will not forgive the knife', source: 'live', kind: 'event' }); }
  } else if (v.band === 'weak') {
    am.challengers = caucusNames(state, world, k, r.int(2, 3), `${conv.id}-challengers`).map((id) => ({ id, name: nameOf(state, world, id) }));
    if (isPlayer) am.decision = 'player_pending';
    else {
      let pr = V.resign.at50 - V.resign.per * (A - 50);
      if (state.government?.pm === leader) pr += V.resign.pm;
      if (state.week - leaderSince(state, k) < 52) pr += V.resign.newLeader;
      if (state.electionDue && state.electionDue.week - state.week < 26) pr += V.resign.electionSoon;
      pr += (rngFrom(state.seed, 'temperament', leader).next() - 0.5) * 2 * V.resign.temperament;
      pr = clamp(pr, V.resign.min, V.resign.max);
      am.resignChance = round(pr, 2);
      const goes = r.chance(pr);
      const tonight = r.chance(V.resign.tonight);
      am.willResign = goes;
      if (tonight) settleWeak(state, world, conv, goes);
      else { am.decision = 'consulting'; am.decideWeek = state.week + 1 + r.int(0, 1); }
    }
  } else {
    const cause = troubles(state, world, k);
    const other = cause.lostGov || cause.lostElection || cause.byLosses >= 2;
    if (!isPlayer && other && r.chance(V.resign.safeCause)) { am.decision = 'resigns'; am.otherCause = true; am.raceId = resign(state, world, conv)?.id || null; }
    else {
      am.decision = 'confirmed';
      P.leaderSecurity = Math.min(V.safeFx.securityMax, V.safeFx.securityBase + V.safeFx.per * (A - 70));
      P.shocks = Math.max(0, (P.shocks || 0) + V.safeFx.shocks);
      P.cohesion = clamp((P.cohesion ?? 64) + (A >= V.safeFx.bigAt ? V.safeFx.cohesionBig : V.safeFx.cohesion), 0, 100);
      // the plotters pay
      am.plotters = (unrest(state, world, k) > 40 ? caucusNames(state, world, k, 2, `${conv.id}-plotters`) : []).map((id) => ({ id, name: nameOf(state, world, id) }));
      if (plotter) {
        applyDelta(state, { path: 'leader.loyalty', amount: -25, reason: 'Organised against a leader the convention confirmed', source: 'live', kind: 'event', noCurve: true });
        applyDelta(state, { path: 'whip', amount: -20, reason: 'Organised against a leader the convention confirmed', source: 'live', kind: 'event', noCurve: true });
        if ((p.posts || []).length && r.chance(0.7)) { const lost = p.posts.pop(); am.playerLostPost = lost?.post || true; }
        am.playerPaid = true;
      }
      if (loyalist) applyDelta(state, { path: 'leader.loyalty', amount: 10, reason: 'Stood with the leader at the convention', source: 'live', kind: 'event', noCurve: true });
    }
  }
  if (isPlayer && v.band === 'safe') applyDelta(state, { path: 'profile', amount: 3, reason: `Confirmed as leader with ${v.pct} per cent`, source: 'live', kind: 'event' });
  logVote(state, world, conv);
}
function settleWeak(state, world, conv, goes) {
  const k = conv.party, P = state.parties[k], am = conv.aftermath, V = VOTE, A = conv.vote.pct;
  const leader = am.leader, cy = store(state).cycle[k] || {};
  const p = state.player, O = conv.org || {};
  if (goes) {
    const generated = !!state.generated?.[leader];
    const rerun = generated && A >= V.resign.rerunFrom && rngFrom(state.seed, conv.id, 'rerun').chance(V.resign.rerun);
    am.decision = 'resigns'; am.rerun = rerun;
    am.raceId = resign(state, world, conv, { rerun })?.id || null;
  } else {
    am.decision = 'stays';
    P.leaderSecurity = clamp(A + V.stay.security, 5, 60);
    P.shocks = (P.shocks || 0) + V.stay.shocks;
    P.cohesion = clamp((P.cohesion ?? 64) + V.stay.cohesion, 0, 100);
    cy.carry = V.stay.carry;
    cy.weak = { since: state.week, poll: pollOf(state, k), convId: conv.id };
    if (p.party === k && leader !== p.id && (O.open === 'sink' || (O.exposed && (O.player || 0) < 0))) { applyDelta(state, { path: 'leader.loyalty', amount: -15, reason: 'Organised against a leader who stayed', source: 'live', kind: 'event', noCurve: true }); applyDelta(state, { path: 'whip', amount: -10, reason: 'Organised against a leader who stayed', source: 'live', kind: 'event', noCurve: true }); }
  }
  am.settledWeek = state.week;
}
/** A player leader in the weak band chooses: 'resign', 'rerun' (resign and stand again) or 'stay'. */
export function leaderChoice(state, world, convId, choice) {
  const conv = convById(state, convId), am = conv?.aftermath;
  if (!am || am.decision !== 'player_pending' || am.leader !== state.player.id) return { ok: false, error: 'There is no decision waiting for you.' };
  const k = conv.party, P = state.parties[k], V = VOTE, A = conv.vote.pct, cy = store(state).cycle[k] || {};
  if (choice === 'resign' || choice === 'rerun') {
    am.decision = 'resigns'; am.rerun = choice === 'rerun';
    const race = resign(state, world, conv, { rerun: false });
    am.raceId = race?.id || null;
    if (choice === 'rerun' && race && !race.candidates.some((c) => c.id === state.player.id)) { race.candidates.push({ id: state.player.id, support: 14 + (A - 50) / 2 + (state.player.meters.caucus || 0) / 8 }); race.rerun = state.player.id; P.formerLeaders = (P.formerLeaders || []).filter((id) => id !== state.player.id); }
    applyDelta(state, { path: 'stress', amount: choice === 'rerun' ? 8 : -6, reason: choice === 'rerun' ? 'Resigned, and running again' : 'Laid the leadership down', source: 'live', kind: 'event' });
    note(state, conv, 'decision', `${state.player.name} will step down as ${partyName(state, k)} leader after ${A} per cent at the ${conv.host?.name || ''} convention${choice === 'rerun' ? ', and will be a candidate to succeed ' + (state.player.gender === 'f' ? 'herself' : 'himself') : ''}. A leadership race opens.`);
    logLive(state, { kind: 'convention', what: `announced ${choice === 'rerun' ? 'a resignation as leader and a candidacy in the race that follows' : 'a resignation as leader'} after ${A} per cent approval at the ${partyName(state, k)} convention` });
    am.settledWeek = state.week;
    return { ok: true, text: choice === 'rerun' ? 'You resign and stand again. The race is open, and you are in it: the question on Sunday becomes the question on every ballot.' : 'You will stay until the party has chosen. The telephone calls tonight are kinder than the vote was.' };
  }
  if (choice === 'stay') {
    am.decision = 'stays';
    P.leaderSecurity = clamp(A + V.stay.security, 5, 60);
    P.shocks = (P.shocks || 0) + V.stay.shocks;
    P.cohesion = clamp((P.cohesion ?? 64) + V.stay.cohesion, 0, 100);
    cy.carry = V.stay.carry;
    cy.weak = { since: state.week, poll: pollOf(state, k), convId: conv.id };
    applyDelta(state, { path: 'stress', amount: 6, reason: 'Stayed on after a weak vote', source: 'live', kind: 'event' });
    note(state, conv, 'decision', `${state.player.name} says ${A} per cent is a mandate and will stay as ${partyName(state, k)} leader. ${listOf((am.challengers || []).map((c) => c.name)) || 'Members of caucus'} would not say tonight that they agree.`);
    logLive(state, { kind: 'convention', what: `chose to stay on as leader after ${A} per cent approval at the ${partyName(state, k)} convention`, how: `${listOf((am.challengers || []).map((c) => c.name)) || 'Members of caucus'} are organising.` });
    am.settledWeek = state.week;
    return { ok: true, text: `You stay. ${listOf((am.challengers || []).map((c) => c.name)) || 'Your rivals'} have opened offices; the caucus is weaker behind you, and the next bad poll or lost by-election will bring the question back.` };
  }
  return { ok: false, error: 'Choose: resign, resign and run again, or stay.' };
}
function logVote(state, world, conv) {
  const p = state.player, k = conv.party, v = conv.vote;
  if (p.party !== k && posOf(state) !== 'media') return;
  const leader = conv.aftermath.leader === p.id;
  if (leader) logLive(state, { kind: 'convention', won: v.band === 'safe' ? true : v.band === 'out' ? false : null, what: `faced the delegates' vote on the leadership at the ${partyName(state, k)} convention in ${conv.host?.name || 'the hall'}: ${v.pct} per cent approved`, how: v.band === 'out' ? 'Under the rule, at half or less the leader is out: an interim leader was named that night and a race opened.' : v.band === 'weak' ? 'Under seventy: the question of resignation is open.' : 'Confirmed.' });
  else if (conv.scene?.attend && conv.scene.attend !== 'tv') logLive(state, { kind: 'convention', what: `was on the floor in ${conv.host?.name || 'the hall'} when the ${partyName(state, k)} delegates voted ${v.pct} per cent approval of ${conv.leaderName}`, how: v.band === 'out' ? 'The leader is out.' : v.band === 'weak' ? 'The leader is wounded.' : 'The leader is confirmed.' });
}

// ------------------------------------------------------------------------------------------------ the tick's stages
stages.call = (state, world, conv) => {
  conv.resolutions = buildPool(state, world, conv);
  conv.status = 'resolutions';
  note(state, conv, 'resolutions', `The call for resolutions goes out for the ${partyName(state, conv.party)} convention in ${conv.host?.name || 'the host city'}: riding associations, the caucus and the party's wings have until the week of ${weekName(conv.ms.deadline)} to file. ${conv.resolutions.length} are in hand already.`);
};
stages.deadline = (state, world, conv) => {
  conv.closed = true;
  note(state, conv, 'deadline', `Resolutions are closed for the ${partyName(state, conv.party)} convention: ${conv.resolutions.length} filed. The resolutions committee decides within two weeks which reach the floor.`);
};
stages.order = (state, world, conv) => {
  setOrderPaper(state, world, conv);
  conv.status = 'order';
  const top = paperOf(conv).slice(0, 3);
  note(state, conv, 'order', `The order paper for the ${partyName(state, conv.party)} convention: ${paperOf(conv).length} resolutions will reach the floor in ${conv.host?.name || 'the hall'}, led by ${listOf(top.map((x) => lc(x.short)))}. ${conv.resolutions.filter((x) => x.status === 'out').length} others were referred to the national council.`);
};
stages.book = (state, world, conv) => {
  if (!paperOf(conv).length) setOrderPaper(state, world, conv);
  conv.status = 'book';
  const e = estimate(state, world, conv);
  conv.firstEstimate = { lo: e.lo, hi: e.hi, week: state.week };
  note(state, conv, 'book', `The resolutions book is in the mail to ${conv.delegates.toLocaleString('en-CA')} ${partyName(state, conv.party)} delegates. Organisers who claim to have counted put approval of the leader between ${e.lo} and ${e.hi} per cent.`);
};
stages.hold = (state, world, conv) => {
  if (!conv.host) return;
  if (!conv.resolutions.length) conv.resolutions = buildPool(state, world, conv);
  if (!paperOf(conv).length) setOrderPaper(state, world, conv);
  finishConvention(state, world, conv);
};
const weekName = (w) => { const d = new Date(Date.UTC(1979, 5, 4) + (w - 1) * 7 * 864e5); return `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][d.getUTCMonth()]} ${d.getUTCDate()}`; };
const lc = (t) => String(t).charAt(0).toLowerCase() + String(t).slice(1);
/** Week by week after a convention: a leader who is consulting decides; a wounded leader may be forced out; bound resolutions are checked. */
stages.weekly = (state, world, conv) => {
  const k = conv.party, P = state.parties[k], am = conv.aftermath, cy = store(state).cycle[k] || {};
  if (!am || !P) return;
  const latest = store(state).list.filter((c) => c.party === k && c.status === 'held').slice(-1)[0] === conv;
  if (am.decision === 'consulting' && state.week >= (am.decideWeek || 0)) {
    if (P.leaderId !== am.leader || activeRace(state, k)) am.decision = 'overtaken';
    else { settleWeak(state, world, conv, !!am.willResign); note(state, conv, 'decision', am.decision === 'resigns' ? `${conv.leaderName} will step down as ${partyName(state, k)} leader: ${conv.vote.pct} per cent in ${conv.host?.name || 'the hall'} was not enough${am.rerun ? ', and will be a candidate in the race that follows' : ''}.` : `${conv.leaderName} will stay as ${partyName(state, k)} leader on ${conv.vote.pct} per cent. ${listOf((am.challengers || []).map((c) => c.name)) || 'Critics in caucus'} are not hiding their disappointment.`); }
  }
  if (am.decision === 'player_pending' && state.week - am.week >= 4 && P.leaderId === state.player.id) { am.silent = true; leaderChoice(state, world, conv.id, 'stay'); }
  if (!latest) return;
  // the interim leader hands over when the race is decided
  if (P.interimLeaderId && !activeRace(state, k)) { const it = P.interimLeaderId; if (state.npcs?.[it]) delete dyn(state, it).leaderEmeritus; P.formerLeaders = (P.formerLeaders || []).filter((id) => id !== it); delete P.interimLeaderId; }
  if (state.government?.caretaker && !activeRace(state, state.government.caretaker.party)) delete state.government.caretaker;
  // a leader who stayed on a weak vote is one bad quarter from the door
  const W = cy.weak;
  if (W && W.convId === conv.id && P.leaderId === am.leader && !activeRace(state, k) && state.week > W.since && (state.week - W.since) % 13 === 0) {
    const trigger = pollOf(state, k) <= W.poll - 2 ? 'the polls have fallen again' : byLosses(state, k).some((b) => b.week > W.since) ? 'a by-election was lost' : (state.government?.party === k && (state.house?.govDefeats || []).some((d) => d.week > W.since)) ? 'the government was beaten in the House' : null;
    if (trigger && am.leader !== state.player.id && rngFrom(state.seed, conv.id, 'forced', state.week).chance(VOTE.stay.forced)) {
      am.forced = { week: state.week, why: trigger };
      resign(state, world, conv);
      delete cy.weak;
      note(state, conv, 'forced', `${conv.leaderName} resigns as ${partyName(state, k)} leader: ${trigger}, and the ${conv.vote.pct} per cent of ${conv.host?.name || 'the convention'} could not carry it. A leadership race opens.`);
    } else if (trigger && am.leader === state.player.id && !am.warned) { am.warned = state.week; note(state, conv, 'pressure', `${listOf((am.challengers || []).map((c) => c.name)) || 'Critics in caucus'} say ${state.player.name} should reconsider: ${trigger}.`); P.leaderSecurity = clamp((P.leaderSecurity ?? 40) - 6, 0, 100); }
  }
  if (W && (P.leaderId !== am.leader || state.week - W.since > 104)) delete cy.weak;
  // twelve weeks on: has the leader acted on what the convention bound the party to?
  if (state.week === conv.heldWeek + LEAD.follow && !am.checked) {
    am.checked = true;
    const bound = paperOf(conv).filter((x) => x.result?.bound && x.leaderSide < 0 && x.kind !== 'constitutional');
    for (const x of bound) {
      const line = P.lines?.[x.key];
      if (!line || line.convId !== conv.id || line.honoured || line.ignored) continue;
      const playerLeads = P.leaderId === state.player.id && am.leader === state.player.id;
      const ignores = playerLeads ? true : P.leaderId !== am.leader ? false : rngFrom(state.seed, conv.id, 'ignore', x.id).chance(conv.vote.band === 'safe' ? 0.5 : 0.25);
      if (ignores) { line.ignored = true; P.shocks = (P.shocks || 0) + 8; P.leaderSecurity = clamp((P.leaderSecurity ?? 70) - 5, 0, 100); cy.ignored = (cy.ignored || 0) + 1; note(state, conv, 'ignored', `Three months after ${conv.host?.name || 'the convention'}, ${nameOf(state, world, P.leaderId) || 'the leader'} has done nothing about the resolution on ${x.noun} that ${x.result.pct} per cent of delegates passed. ${x.sponsor.name}, who moved it, says the members "were asked for their vote and then for their silence".`); }
      else line.honoured = true;
    }
    for (const f of conv.followups || []) if (!f.done && f.kind === 'honour') f.done = { week: state.week, refused: true, lapsed: true, text: 'Twelve weeks passed and nothing was done: the members counted it as a refusal.' };
  }
};
export { paperSize, keyCount };
