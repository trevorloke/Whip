// The leader's office (careers batch 6). A player who leads a party has a different job from a member's: the critics
// (an opposition leader's shadow cabinet, each critic's showing tied to what they think of the leader), the
// party's picks for its opposition days, the motion of non-confidence moved in the leader's own name, the national
// caucus chaired rather than attended, the leader's tour of the country, and in Question Period the lead question and
// the attack line for the whole round (live.js). When the player becomes leader the committee seat and a member's
// invitations go (activities.fixedBlocks gives a leader the leader's week instead).
import { govParty, pmNow } from './ministry.js';
import { FILE_PORTFOLIO, departmentOf } from './cabinet.js';
import { stancesFor, confidenceCount, confState, appetite } from './confidence.js';
import { applyDelta } from './effects.js';
import { isActive, card, regard, queueRegard } from './npc.js';
import { partyOf } from './parties.js';
import { isSitting, weekStart } from './time.js';
import { rngFor } from './rng.js';
import { clamp, round } from './util.js';
import { HOUSE } from './rules/balance.js';
import { POSTS } from './rules/thresholds.js';
import { logLive } from './liverecord.js';
import { issueStandings } from './elections.js';
import { freeHours } from './conversations.js';

const wire = (state, text) => (state.continuityWire ||= []).push({ week: state.week, text });
const nameOf = (state, world, id) => (id === state.player?.id ? state.player.name : card(state, world, id)?.name || id);
const sits = (state, id) => Object.values(state.ridings || {}).some((r) => r.mp === id);
/** Does the player lead their party now? */
export const playerLeads = (state) => !!state.player?.party && state.parties?.[state.player.party]?.leaderId === state.player.id;
const office = (state) => { const L = (state.leaderOffice ||= {}); L.critics ||= {}; L.chaired ||= {}; L.tours ||= []; return L; };

// the critics' files: the department each shadows (the portfolio its minister holds)
export const CRITIC_FILES = Object.freeze(Object.entries(FILE_PORTFOLIO).map(([file, title]) => ({ file, title, dept: departmentOf(title) })));

/** A critic's showing (0-100): skill in debate and profile, and above all whether they believe in their leader. */
export function criticShowing(state, world, id) {
  const c = card(state, world, id);
  const st = c?.stats || {};
  let rg = 0;
  try { rg = regard(state, world, id); } catch { rg = 0; }
  const base = 0.45 * (st.debate ?? 50) + 0.25 * (st.profile ?? 30) + 20;
  const heart = rg >= 20 ? 1.1 : rg <= -20 ? 0.6 : 0.9;   // a critic who resents the leader goes through the motions
  return { value: round(clamp(base * heart, 0, 100), 0), regard: round(rg, 0), heart: rg >= 20 ? 'loyal' : rg <= -20 ? 'sulking' : 'steady' };
}
/** The bench the leader can choose critics from: the party's sitting members. */
function bench(state, world) {
  const p = state.player;
  return Object.values(state.ridings || {}).map((r) => r.mp).filter((id) => id && id !== p.id && isActive(state, world, id) && partyOf(state, world, id) === p.party);
}
/** Fill every critic's file that is empty or whose critic has gone: the best-known members first. */
function fillCritics(state, world) {
  const L = office(state);
  const used = new Set(Object.values(L.critics));
  const pool = bench(state, world).filter((id) => !used.has(id)).sort((a, b) => (card(state, world, b)?.stats?.profile ?? 0) - (card(state, world, a)?.stats?.profile ?? 0) || (a < b ? -1 : 1));
  for (const f of CRITIC_FILES) {
    const id = L.critics[f.file];
    if (id && isActive(state, world, id) && partyOf(state, world, id) === state.player.party && sits(state, id)) continue;
    L.critics[f.file] = pool.shift() || null;
  }
}

/** The day the player becomes leader: the committee seat and the member's posts go; the critics are named. */
export function onBecameLeader(state, world) {
  const p = state.player, L = office(state);
  L.since = state.week; L.party = p.party;
  if (p.house?.committee) { p.house.committee = null; }
  p.posts = [];   // a leader holds no caucus post
  p.minister = null;
  if (p.party !== govParty(state)) { L.critics = {}; fillCritics(state, world); }
  state.log.push({ week: state.week, type: 'became_leader', party: p.party });
  return L;
}

/** The office opened the moment it is looked at (a convention won mid-turn): critics named, the old posts gone. */
export function ensureLeaderOffice(state, world) {
  const L = office(state);
  if (!playerLeads(state)) return false;
  if (L.since == null || L.party !== state.player.party) { onBecameLeader(state, world); return true; }
  if (state.player.party !== govParty(state) && CRITIC_FILES.some((f) => !L.critics[f.file])) { fillCritics(state, world); return true; }
  return false;
}
/** Each week (Resolve, after continuity): the leader's office opens or closes; the critics' work moves the party. */
export function tickLeaderOffice(state, world) {
  const p = state.player, L = office(state);
  const leads = playerLeads(state);
  if (leads && (L.since == null || L.party !== p.party)) onBecameLeader(state, world);
  if (!leads) { if (L.since != null) { L.since = null; L.critics = {}; L.oppDay = null; } return null; }
  if (p.party === govParty(state)) return null;
  fillCritics(state, world);
  // the critics in the House and the scrums: their showing, together, is the party's week
  const sh = Object.values(L.critics).filter(Boolean).map((id) => criticShowing(state, world, id).value);
  if (!sh.length || !isSitting(world, state.week)) return null;
  const avg = sh.reduce((s, x) => s + x, 0) / sh.length;
  const amt = round((avg - 50) / 60, 2);
  if (Math.abs(amt) >= 0.05) applyDelta(state, { path: 'partyBase', amount: amt, reason: amt > 0 ? 'Your critics had the better of the ministers this week' : 'Your critics were outplayed by the ministers this week', kind: 'event' });
  // a critic with a grievance is the one the Gallery hears from
  const sulk = Object.entries(L.critics).find(([, id]) => id && criticShowing(state, world, id).heart === 'sulking');
  if (sulk && rngFor(state, 'critic-leak', state.week).chance(0.15)) { applyDelta(state, { path: 'press', amount: -1, reason: `${nameOf(state, world, sulk[1])}, your critic, is talking to the Gallery about the leadership`, kind: 'event' }); }
  return { avg: round(avg, 1), amt };
}

/** Name a critic: the one chosen is pleased; the one moved off the file remembers. */
export function appointCritic(state, world, file, npcId) {
  const p = state.player;
  if (!playerLeads(state) || p.party === govParty(state)) return { ok: false, error: 'Only the leader of an opposition party names critics.' };
  const f = CRITIC_FILES.find((x) => x.file === file);
  if (!f) return { ok: false, error: 'No such file.' };
  if (!bench(state, world).includes(npcId)) return { ok: false, error: 'A critic must be a sitting member of your party.' };
  const L = office(state);
  const prev = L.critics[file];
  for (const [k, id] of Object.entries(L.critics)) if (id === npcId) L.critics[k] = null;
  L.critics[file] = npcId;
  queueRegard(state, npcId, 6, `Named critic for ${f.dept}`, { source: 'system', salience: 3, tags: ['critics'] });
  if (prev && prev !== npcId) queueRegard(state, prev, -5, `Moved off ${f.dept} by the leader`, { source: 'system', salience: 3, tags: ['critics'] });
  fillCritics(state, world);
  state.log.push({ week: state.week, type: 'critic_named', file, npcId });
  return { ok: true, text: `${nameOf(state, world, npcId)} is your critic for ${f.dept}.` };
}

/** The party's pick for its next opposition day (legislation.oppositionDay reads it): one of the live issues. */
export function pickOppositionDay(state, world, issueId) {
  if (!playerLeads(state) || state.player.party === govParty(state)) return { ok: false, error: 'Only an opposition leader picks the subject of an opposition day.' };
  const iss = issueStandings(state, world).find((i) => i.id === issueId);
  if (!iss) return { ok: false, error: 'Not an issue anyone is talking about.' };
  office(state).oppDay = { issue: issueId, title: iss.title || iss.say || issueId, week: state.week };
  return { ok: true, text: `Your party's next opposition day will be on ${iss.say || iss.title || issueId}.` };
}

/** The next sitting week from now (this week if the House sits and the turn is open). */
function nextSitting(state, world) {
  for (let w = state.week; w < state.week + 30; w++) if (isSitting(world, w) && (w > state.week || state.phase === 'open')) return w;
  return null;
}
/** Whether the player can move non-confidence now, and why not. */
export function nonConfidenceDoor(state, world) {
  const p = state.player, g = state.government;
  if (!playerLeads(state)) return { ok: false, why: 'Only a party leader moves non-confidence in their own name.' };
  if (p.party === govParty(state)) return { ok: false, why: 'Your party is the government.' };
  if (!sits(state, p.id)) return { ok: false, why: 'A leader without a seat cannot move a motion in the House: your House leader moves the party\'s motions.' };
  if (!g?.minority) return { ok: false, why: 'A majority government cannot be brought down by the House: move it and lose it, or wait for the election.' };
  if (state.flags?.campaign || g.confidenceLost || state.electionDue) return { ok: false, why: 'Parliament is dissolved or about to be.' };
  if ((state.parties?.[p.party]?.seats || 0) < HOUSE.recognisedParty) return { ok: false, why: `Your party has fewer than ${HOUSE.recognisedParty} seats: it has no allotted days of its own.` };
  if ((state.house.pendingVotes || []).some((v) => v.confidence && v.week >= state.week)) return { ok: false, why: 'A confidence vote is already on the Order Paper.' };
  const last = office(state).movedWeek;
  if (last != null && state.week - last < 6) return { ok: false, why: `You moved one ${state.week - last} week${state.week - last === 1 ? '' : 's'} ago; the next allotted day of your own is a few weeks off.` };
  const w = nextSitting(state, world);
  if (!w) return { ok: false, why: 'The House is not sitting.' };
  const stances = { ...stancesFor(state, world), [p.party]: 'opposition' };
  const count = confidenceCount(state, world, stances);
  return { ok: true, week: w, stances, count, preview: `On the count as it stands: ${count.forGov} to sustain the government, ${count.against} to bring it down${count.sitting ? `, ${count.sitting} sitting on their hands` : ''}. ${count.survives ? 'It would survive.' : 'It would fall.'}` };
}
/** Move non-confidence in the government, in the player's name, on the party's next allotted day. */
export function moveNonConfidence(state, world) {
  const d = nonConfidenceDoor(state, world);
  if (!d.ok) return { ok: false, error: d.why };
  const p = state.player, w = d.week;
  const vote = { id: `V-conf-${w}-leader`, week: w, deadline: w, day: 2, line: 'nay', confidence: true, playerVote: null, kind: 'motion', sponsor: 'opposition', moverId: p.id, party: p.party,
    motion: `${p.name}'s motion of non-confidence in the government`, short: 'the motion of non-confidence', text: 'That this House has lost confidence in the government.', stances: d.stances, titleFr: 'la motion de censure', playerMoved: true };
  // the motion takes the allotted day: the ordinary opposition motion that week gives way
  state.house.pendingVotes = state.house.pendingVotes.filter((x) => !(x.week === w && x.kind === 'opposition'));
  state.house.pendingVotes.push(vote);
  confState(state).motions.push(w);
  office(state).movedWeek = state.week;
  state.log.push({ week: state.week, type: 'confidence_scheduled', ref: vote.id, kind: 'motion', week_of: w, mover: 'player' });
  wire(state, `${p.name} gives notice of a motion of non-confidence in the government, to be moved on the ${p.party === Object.keys(state.parties).filter((k) => k !== govParty(state)).sort((a, b) => (state.parties[b].seats || 0) - (state.parties[a].seats || 0))[0] ? 'Official Opposition\'s' : 'party\'s'} next allotted day.`);
  logLive(state, { kind: 'house', what: 'gave notice of a motion of non-confidence in the government', how: d.preview });
  applyDelta(state, { path: 'profile', amount: 2, reason: 'Moved non-confidence', kind: 'event' });
  return { ok: true, week: w, vote, preview: d.preview, text: `Notice given: the House votes on your motion ${w === state.week ? 'this week' : `the week of ${weekStart(w)}`}. ${d.preview}` };
}

/** The national caucus, with the leader in the chair (once a week): rally it, hear it out, or lay down the law. */
export const CHAIR_TONES = Object.freeze({
  rally: { label: 'Rally the troops', preview: 'A speech about winning. Lifts the room if it lands (Oratory); hollow if the polls say otherwise.' },
  listen: { label: 'Go round the table and listen', preview: 'Two hours of grievances. Discontent falls; the members remember being heard.' },
  discipline: { label: 'Lay down the law', preview: 'No more leaks, no more freelancing. The whip is pleased; the room is not (Backroom).' },
});
export function chairCaucus(state, world, tone) {
  const p = state.player, L = office(state), P = state.parties?.[p.party];
  if (!playerLeads(state)) return { ok: false, error: 'Only the leader chairs the national caucus.' };
  if (!CHAIR_TONES[tone]) return { ok: false, error: 'Not a way to run a room.' };
  if (L.chaired[state.week]) return { ok: false, error: 'You have chaired caucus this week.' };
  const rng = rngFor(state, `chair-${tone}`, state.week);
  const attr = (k) => p.attrs?.[k] ?? 3;
  let text, fx = [];
  if (tone === 'rally') {
    const won = attr('oratory') + rng.normal(0, 2) >= 4.5;
    fx = won ? [['caucus', 3], ['partyBase', 1]] : [['caucus', -1]];
    if (P) P.leaderSecurity = clamp((P.leaderSecurity ?? 70) + (won ? 3 : -2), 0, 100);
    text = won ? 'You talk about the next election as if it were already won, and by the end they are on their feet. The members go back to their ridings with something to say.' : 'The applause is polite. Somebody at the back mentions the polls, and the room goes quiet in the wrong way.';
  } else if (tone === 'listen') {
    fx = [['caucus', 1.5], ['stress', 1]];
    if (P) P.discontent = clamp((P.discontent || 0) - 6, 0, 100);
    for (const id of bench(state, world).slice(0, 4)) queueRegard(state, id, 1, 'The leader listened in caucus', { source: 'system', salience: 1, tags: ['caucus'] });
    text = 'You take every hand. The member from the North wants a road; the member from Montréal wants to be heard on the Constitution; three of them want a better office. Nobody leaves angry.';
  } else {
    const won = attr('backroom') + rng.normal(0, 2) >= 5;
    fx = won ? [['whip', 4], ['caucus', -0.5]] : [['caucus', -2.5]];
    if (P) P.discontent = clamp((P.discontent || 0) + (won ? -2 : 5), 0, 100);
    text = won ? 'You read out the leak from Saturday\'s paper, word for word, and say it will be the last. It is, for a while.' : 'You lay down the law and two members walk out before the end. By lunch the Gallery has both their versions.';
  }
  const effects = fx.map(([path, amount]) => ({ path, amount: applyDelta(state, { path, amount, reason: `Chaired the national caucus: ${CHAIR_TONES[tone].label.toLowerCase()}`, kind: 'event' }) || 0 }));
  L.chaired[state.week] = tone;
  for (const k of Object.keys(L.chaired)) if (+k < state.week - 8) delete L.chaired[k];
  logLive(state, { kind: 'caucus', private: true, what: `chaired the national caucus (${CHAIR_TONES[tone].label.toLowerCase()})`, how: text });
  return { ok: true, text, effects };
}

/** The leader's tour: two or three days in a region the party needs, eight hours off the week. */
export const TOUR_REGIONS = Object.freeze({ Atlantic: ['NS', 'NB', 'PE', 'NL'], Quebec: ['QC'], Ontario: ['ON'], Prairies: ['MB', 'SK', 'AB'], BC: ['BC'], North: ['YT', 'NT'] });
export function leaderTour(state, world, region) {
  const p = state.player, L = office(state);
  if (!playerLeads(state)) return { ok: false, error: 'Only a party leader tours as leader.' };
  if (!TOUR_REGIONS[region]) return { ok: false, error: 'Not a region of the country.' };
  if (L.tours.some((t) => t.week === state.week)) return { ok: false, error: 'One tour a week is all the schedule will bear.' };
  const hours = 8;
  if (hours > freeHours(state) + 1e-9) return { ok: false, error: `The tour needs ${hours} free hours this week.` };
  p.hours.cardHours = (p.hours.cardHours || 0) + hours;
  const won = (p.attrs?.retail ?? 3) + rngFor(state, `tour-${region}`, state.week).normal(0, 2) >= 4.5;
  const fx = [];
  const add = (path, amount, why) => { const got = applyDelta(state, { path, amount, reason: why, kind: 'event' }); if (got) fx.push({ path, amount: round(got, 2) }); };
  add('profile', won ? 2 : 0.5, `The leader's tour: ${region}`);
  add('partyBase', won ? 1.5 : 0.3, `The leader's tour: ${region}`);
  for (const prov of TOUR_REGIONS[region].slice(0, 2)) add(`prov.${prov}`, won ? 2 : 0.5, `The leader's tour: ${region}`);
  add('stress', 2, 'Three days on the road');
  L.tours.push({ week: state.week, region, won });
  if (L.tours.length > 20) L.tours.shift();
  const text = won ? `Halls full in ${region}: the local candidates stand behind you on the platform, and the regional papers put you on the front page.` : `A thin crowd in ${region} and a rainy motorcade. The local papers are kind; the national ones are not interested.`;
  wire(state, `${p.name} tours ${region === 'BC' ? 'British Columbia' : region === 'North' ? 'the North' : region === 'Atlantic' ? 'Atlantic Canada' : region === 'Prairies' ? 'the Prairies' : region}.`);
  logLive(state, { kind: 'press', what: `toured ${region} as party leader`, how: text, won });
  return { ok: true, text, effects: fx };
}

/** The leader's office page. */
export function leaderView(state, world) {
  if (!playerLeads(state)) return null;
  const p = state.player, L = office(state);
  const gov = p.party === govParty(state);
  const issues = (() => { try { return issueStandings(state, world).slice(0, 6).map((i) => ({ id: i.id, title: i.title || i.say || i.id })); } catch { return []; } })();
  const regionWeak = (() => { try { const a = appetite(state, world, p.party); return a; } catch { return null; } })();
  return {
    pm: pmNow(state) === p.id, government: gov, since: L.since,
    critics: gov ? [] : CRITIC_FILES.map((f) => { const id = L.critics[f.file]; return { file: f.file, dept: f.dept, title: f.title, critic: id ? { id, name: nameOf(state, world, id), ...criticShowing(state, world, id) } : null }; }),
    bench: gov ? [] : bench(state, world).map((id) => ({ id, name: nameOf(state, world, id) })).sort((a, b) => a.name.localeCompare(b.name)),
    oppDay: L.oppDay || null, issues, nonConfidence: gov ? null : nonConfidenceDoor(state, world),
    chaired: L.chaired[state.week] || null, tones: Object.entries(CHAIR_TONES).map(([id, t]) => ({ id, ...t })),
    tours: L.tours.slice(-4).reverse(), toured: L.tours.some((t) => t.week === state.week), regions: Object.keys(TOUR_REGIONS), appetite: regionWeak ? { score: regionWeak.score, stance: regionWeak.stance } : null,
  };
}
