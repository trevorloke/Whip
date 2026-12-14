// Live events as scenes (owner feedback 7 Dec): Question Period watched exchange by exchange with the player's own
// turn whatever their role (Prime Minister, Leader of the Opposition, backbencher, or a visitor in the galleries);
// leadership races with platforms, tours, debates, endorsements, delegate counts and a convention plan; the general
// election campaign with the leaders' tours and the televised debate; and the nomination contest a candidate fights
// against a sitting member of their own party. Everything here is deterministic from the seed and the week.
import { ministersNow, playerMinister } from './ministry.js';
import { departmentOf } from './cabinet.js';
import { meetCandidate, candName, yieldTo, entryOf, candidatesView, whoRuns } from './candidates.js';
import { rngFor, rngFrom } from './rng.js';
import { applyDelta } from './effects.js';
import { partyOf, partyIds, recountSeats, sitsOutside } from './parties.js';
import { isActive, regard, addFavour, dyn, addMemory } from './npc.js';
import { isSitting, weekEnd, dayLabel, qpDaysIn } from './time.js';
import { whoOf } from './who.js';
import { campaignPush, playerByPts, contestByElection, afterLossOptions, afterLoss } from './elections.js';
import { byElectionOdds } from './seats.js';
import { clamp, round, lowerKeep } from './util.js';
import { logLive, recordLines } from './liverecord.js';
import { sceneFacts, composeExchange, composeChoices, composeReply, composeDebate, composeRaceDebate, composeRaceTour, composeResult, fresh, INTERVIEW_LINES, TOUR_LINES } from './lines.js';
import { issueLive } from './issues.js';
import { roleLines } from './issuemeta.js';
import { partyLines, partyView } from './party.js';
import { conventionNow, conventionStatus } from './convscene.js';
import { onNominationDay } from './office.js';
import { civicScene } from './posfiles.js';
import { senateScene } from './senate.js';

const PN = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit', OTH: 'Independent' };
const pname = (state, k) => state.parties?.[k]?.short || PN[k] || k;
const nameOf = (state, world, id) => (!id ? null : id === state.player?.id ? state.player.name : state.generated?.[id]?.name || world.npcs?.[id]?.name || null);
const statsOf = (state, world, id) => state.generated?.[id]?.stats || world.npcs?.[id]?.stats || {};
const posOf = (state) => state.player.position || 'mp';
const attr = (state, k) => state.player.attrs?.[k] ?? 5;
const live = (state) => (state.live ||= {});
const ordinal = (n) => ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'][n - 1] || `${n}th`;
/** Apply a list of [path, amount] effects and return what moved, for the result card. */
function apply(state, list, reason) {
  const LABEL = { local: 'Riding', caucus: 'Caucus', whip: 'Whip', press: 'Press', profile: 'Profile', stress: 'Stress', partyBase: 'Party base', 'leader.loyalty': 'Leader', 'leader.competence': 'Leader\'s view of your skill' };
  const out = [];
  for (const [path, amount] of list) {
    if (!amount) continue;
    const got = applyDelta(state, { path, amount, reason, source: 'live', kind: 'event' });
    if (got) out.push({ label: LABEL[path] || path, amount: round(got, 1) });
  }
  return out;
}

// ================================================================================================ Question Period
const ISSUE_FILE = { embassy: 'External Affairs', boat_people: 'Immigration', petro_can: 'Energy', mortgage_deductibility: 'Finance', oil_pricing: 'Energy', gas_tax: 'Finance', referendum: 'Federal-Provincial', inflation_rates: 'Finance', freedom_of_information: 'Justice', unemployment: 'Employment', fisheries: 'Fisheries', west_alienation: 'Federal-Provincial' };
const FILE_TITLE = { Finance: 'the Minister of Finance', Energy: 'the Minister of Energy, Mines and Resources', Employment: 'the Minister of Employment and Immigration', Immigration: 'the Minister of Employment and Immigration', 'External Affairs': 'the Secretary of State for External Affairs', 'Federal-Provincial': 'the Minister of State for Federal-Provincial Relations', Justice: 'the Minister of Justice', Fisheries: 'the Minister of Fisheries and Oceans', Agriculture: 'the Minister of Agriculture', Transport: 'the Minister of Transport' };
const ISSUE_SAY = { embassy: 'the Jerusalem embassy promise', boat_people: 'the Indochinese refugees', petro_can: 'the sale of Petro-Canada', mortgage_deductibility: 'the mortgage interest credit', oil_pricing: 'the price of Alberta oil', gas_tax: 'the 18-cent excise on gasoline', referendum: 'the Quebec referendum', inflation_rates: 'inflation and interest rates', freedom_of_information: 'freedom of information', unemployment: 'jobs', fisheries: 'the Atlantic fishery', west_alienation: 'the anger in the West' };
// an issue's title as it is said in a sentence ("Oil pricing with Alberta" → "oil pricing with Alberta")
const inSentence = (t) => { const s = String(t || '').replace(/^The /, 'the '); return /^(Petro|Jerusalem|Indochinese|Quebec|Canada|Alberta|Ontario|Western|Atlantic|British|Newfoundland)/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1); };
/** The day's subjects: the live issues (with each party's own line while the lines fit the Parliament) and the economy. */
function qpTopics(state, world, week = state.week) {
  const e = state.economy?.st || {};
  const pi = round(e.pi ?? 9.5, 1), u = round(e.u ?? 7.5, 1), i = round(e.i ?? 11.25, 2);
  const gov = state.government?.party || 'PC';
  const T = [
    { id: 'rates', file: 'Finance', title: 'interest rates',
      q: [`Inflation is running at ${pi} per cent and the bank rate stands at ${i}. A family renewing a mortgage this month will pay hundreds of dollars more a year. What will the minister do before the next renewal notices go out?`, `The bank rate is ${i} per cent. Small businesses in my part of the country cannot borrow at that price and stay open. Does the minister have a plan, or only sympathy?`, `Prices are up ${pi} per cent on the year and the bank rate is ${i}. Which of those two numbers does the minister regard as the government's achievement?`, `A young couple cannot buy a first house at these rates and an old one cannot keep theirs. The bank rate is ${i} per cent. What does the minister propose to say to them?`],
      a: [`The honourable member knows that rates of ${i} per cent were not made in a single season. The government's course is restraint, and it will hold to it because the alternative is worse.`, `No government in the western world has brought rates down by spending more borrowed money, and this one does not propose to be the first to try.`, `The Bank of Canada sets its rate and the government sets its budget. The second is the one I answer for, and it is not adding to the first.`, `If the honourable member knows a way to bring ${pi} per cent inflation down without discomfort, the finance ministers of seven countries would like to hear it.`] },
    { id: 'jobs', file: 'Employment', title: 'unemployment',
      q: [`Unemployment stands at ${u} per cent. Behind that number are people who have used up their benefits and their patience. When will the minister bring in a jobs program worth the name?`, `With ${u} per cent of Canadians out of work, the government has found time to study the problem. Has it found a single job?`, `The rate is ${u} per cent across the country and a good deal worse east of the Ottawa River. What is the minister's target, and by what date?`, `A man who has been out of work since the spring does not want retraining for a job that is not there. At ${u} per cent, what does the minister offer him?`],
      a: [`The honourable member wants a program. The government wants jobs that last when the program ends, and that means an economy that employers trust.`, `There are more Canadians at work today than a year ago. I do not say that is enough. I say the direction is right.`, `At ${u} per cent nobody on this side is satisfied. The measures the government has taken are aimed at the regions and the young, where the need is greatest.`, `The honourable member can have a make-work program by Friday or lasting employment in time. The government has chosen the second and will be judged on it.`] },
    { id: 'energy', file: 'Energy', title: 'the price of oil and gasoline',
      q: ['Canadians filling their tanks want to know what they will pay next winter. Will the minister tell the House what price the government has agreed with the producing provinces?', 'The minister negotiates with Alberta in private and with Ontario in the newspapers. When will this House be told what the government is prepared to sign?', 'Every cent on a gallon is paid by somebody driving to work. Will the minister tell the House how many cents the government has in mind?', 'The producing provinces know what they want and the consumers know what they fear. Does the minister know what the government intends?'],
      a: ['Negotiations with the producing provinces continue. I will not conduct them from this place, and the honourable member would not either if the responsibility were ever to be the member\'s own.', 'The government seeks a price that is fair to the people who own the resource and to the people who buy it. When there is an agreement the House will be the first to know.', 'No Canadian will be asked to pay a price the government has not defended in this House. I will defend it when it is settled.', 'The honourable member wants the price announced before it is agreed. That is not how one buys anything, least of all oil.'] },
    ...(state.flags?.referendum_no != null || weekEnd(week) >= '1980-06-01' ? [] : [{ id: 'unity', file: 'Federal-Provincial', title: 'national unity',
      q: ['The people of Quebec will be asked a question about their future in this country. What is the government\'s plan to speak for Canada in that debate, or does it intend to watch?', 'Will the Prime Minister tell the House who speaks for Canada in Quebec, and what that person is authorized to say?'],
      a: ['The government speaks for a federalism that listens. Quebecers will decide, and they will decide knowing that this country is ready to change with them.', 'There are members on every side of this House who will make the case for Canada. I would ask the honourable member to make it with us and not against us.'] }]),
    { id: 'regions', file: 'Finance', title: 'the regions',
      q: ['The government promised that the regions would be heard. In my province we are still waiting to be asked. When will the minister meet the people who actually live with these decisions?', 'What does the government say to a town whose one employer has just announced lay-offs: wait for the budget?', 'Decisions about my region are taken by people who have flown over it. Will the minister name one that was taken after asking us?', 'The same dollar buys less every month in the regions and there are fewer of them. What does the government have for the parts of the country it does not hear from?'],
      a: ['Ministers have been in every province since the House rose, and they will be again. I would be glad to arrange a meeting in the honourable member\'s own constituency.', 'The government will not make policy one town at a time. It will make policy that reaches every town, including that one.', 'The regions are represented in this government by ministers who live in them. They do not need the honourable member to introduce them.', 'I will meet any delegation the honourable member cares to bring, and I will meet them there, not here.'] },
  ];
  // every live file, with each party's lines for the side of the House it sits on in this game
  for (const iss of world.issues || []) {
    if ((iss.liveWeek || 1) > week || (iss.untilWeek && iss.untilWeek < week) || !issueLive(state, iss, weekEnd(week))) continue;
    const lines = roleLines(iss, gov);
    if (!lines[gov] && Object.keys(lines).length < 2) continue;
    T.push({ id: iss.id, file: ISSUE_FILE[iss.id] || iss.file || 'Finance', title: ISSUE_SAY[iss.id] || iss.say || inSentence(iss.title), lines });
  }
  if (state.government?.minority) T.push({ id: 'confidence', file: 'PM', title: 'the confidence of the House',
    q: ['The Prime Minister governs without a majority and without asking anyone for one. Will the Prime Minister tell the House which party it expects to vote with the government on the next question of confidence?'],
    a: ['The government will put its program before the House and every member will be free to judge it. I would not presume to count the honourable member\'s vote for them.'] });
  return T;
}

/**
 * The player's place in Question Period. A party leader (or Prime Minister) without a seat cannot rise in the House:
 * they direct the day from the gallery ('leader_gallery', 'pm_gallery') and a named stand-in delivers it.
 */
export function qpRole(state) {
  const p = state.player, pos = posOf(state), gov = state.government?.party;
  if (pos === 'media') return 'press';
  const leads = state.parties[p.party]?.leaderId === p.id;
  const isPm = state.government?.pm === p.id || (leads && p.party === gov);
  if (pos !== 'mp' && (isPm || leads)) return isPm ? 'pm_gallery' : 'leader_gallery';
  if (pos === 'senator') return 'senator';
  if (pos !== 'mp') return 'gallery';
  if (isPm) return 'pm';
  if (leads) return 'opp_leader';
  if (playerMinister(state)) return 'minister';
  return p.party === gov ? 'gov_member' : 'opp_member';
}
const ROLE_LABEL = { pm: 'the Prime Minister', minister: 'a minister of the Crown, on the government front bench: the questions on your department are yours to answer', opp_leader: 'a party leader', opp_member: 'an opposition member', gov_member: 'a government member', senator: 'a Senator, watching from the Senators\' gallery', press: 'a reporter in the Press Gallery, above the Speaker\'s chair', gallery: 'a visitor in the public gallery',
  leader_gallery: 'a party leader without a seat in the House: you cannot rise, so you direct the day from the gallery and your House leader puts the question you chose', pm_gallery: 'a Prime Minister without a seat in the House: you watch from the gallery while your deputy answers to your plan' };
const FLOOR = ['pm', 'minister', 'opp_leader', 'opp_member', 'gov_member'];

/**
 * The order of the day for a week: who asks, who answers, on what. Pure (no words, no memory), so the same plan can
 * be worked out a week ahead for the game master to write the exchanges. A party whose leader holds no seat is led
 * in the House by a stand-in (its House leader; for the government, the Deputy Prime Minister).
 */
export function qpPlan(state, world, week = state.week) {
  const rng = rngFrom(state.seed, week, 'qp-live');
  const p = state.player;
  const gov = state.government?.party || 'PC';
  const speaker = world.houseOfficers?.speaker || null;
  const sitting = Object.entries(state.ridings).filter(([, r]) => r.mp && r.mp !== speaker && (r.mp === p.id || isActive(state, world, r.mp))).map(([rid, r]) => ({ id: r.mp, rid, party: partyOf(state, world, r.mp) || 'OTH' }));
  const ridingOf = Object.fromEntries(sitting.map((m) => [m.id, m.rid]));
  const of = (k) => sitting.filter((m) => m.party === k).map((m) => m.id);
  const opp = partyIds(state, { includeOther: false }).filter((k) => k !== gov && of(k).length).sort((a, b) => of(b).length - of(a).length);
  const prof = (id) => statsOf(state, world, id).profile || 0;
  const leaderOf = (k) => { const l = state.parties[k]?.leaderId; return l && ridingOf[l] ? l : null; };
  // the stand-in for a leader without a seat: the best-known sitting member of the party who is not the player
  const standIn = (k, pool = of(k)) => pool.filter((id) => id !== p.id && id !== state.parties[k]?.leaderId).sort((a, b) => prof(b) - prof(a) || (a < b ? -1 : 1))[0] || null;
  const seatless = (k) => { const l = state.parties[k]?.leaderId; return l && !ridingOf[l] ? l : null; };
  // the ministry of the day in this game, whoever governs (ministry.js)
  const allMinisters = ministersNow(state, world).filter((m) => m.title !== 'Prime Minister' && m.house !== 'Senate' && ridingOf[m.npcId] && m.npcId !== p.id && partyOf(state, world, m.npcId) === gov);
  const realPm = state.government?.pm || state.parties[gov]?.leaderId || null;
  let pm = ridingOf[state.government?.pm] ? state.government.pm : leaderOf(gov);
  let pmStandFor = null;
  if (!pm && realPm) { pm = standIn(gov, allMinisters.map((m) => m.npcId).filter((id) => id !== realPm)) || standIn(gov); pmStandFor = pm ? realPm : null; }
  if (!pm) pm = of(gov)[0] || null;
  const ministers = allMinisters.filter((m) => m.npcId !== pm);
  const govBench = rng.shuffle(of(gov).filter((id) => id !== pm && id !== p.id && !ministers.some((m) => m.npcId === id)));
  const front = govBench.slice().sort((a, b) => prof(b) - prof(a)).slice(0, 8);
  const benches = Object.fromEntries(opp.map((k) => [k, rng.shuffle(of(k).filter((id) => id !== leaderOf(k) && id !== p.id))]));
  const topics = rng.shuffle(qpTopics(state, world, week));
  let ti = 0;
  const nextTopic = (pmQ) => { for (let n = 0; n < topics.length; n++) { const t = topics[(ti + n) % topics.length]; if (t.file !== 'PM' || pmQ) { ti += n + 1; return t; } } return topics[0]; };
  const ministerFor = (t, n) => {
    const hit = ministers.find((m) => (m.portfolios || [m.title]).some((x) => String(x).includes(t.file)));
    if (hit) return { id: hit.npcId, title: `the ${hit.title}`.replace(/^the the /, 'the ') };
    const id = front.length ? front[n % front.length] : pm;
    return { id, title: FILE_TITLE[t.file] || 'the minister' };
  };
  const plan = [
    { party: opp[0], lead: true, pm: true }, { party: opp[0], lead: true, pm: true, supp: true }, { party: opp[0] },
    { party: opp[1], lead: true, pm: true }, { party: opp[1] }, { party: opp[0] }, { party: opp[2] || opp[0] }, { party: gov, friendly: true }, { party: opp[0] },
  ].filter((x) => x.party);
  const ex = [];
  let last = null;
  const heatRng = rngFrom(state.seed, week, 'qp-heat');
  plan.forEach((s, n) => {
    const t = s.supp && last ? last : nextTopic(!!s.pm);
    last = t;
    const bench = s.party === gov ? govBench : benches[s.party] || [];
    const sl = s.lead ? seatless(s.party) : null;
    const asker = s.lead ? leaderOf(s.party) || (sl && standIn(s.party)) || bench[0] : bench[(n + 1) % Math.max(1, bench.length)];
    if (!asker) return;
    const min = s.pm && pm ? { id: pm, title: pmStandFor ? 'the Deputy Prime Minister' : 'the Prime Minister' } : ministerFor(t, n);
    if (!min.id) return;
    const heat = clamp(Math.round((s.lead ? 62 : s.friendly ? 22 : 45) + heatRng.normal(0, 12) + (s.supp ? 12 : 0)), 5, 98);
    const isLeader = s.lead && asker === leaderOf(s.party), stands = s.lead && !isLeader && sl && asker === standIn(s.party);
    const askerTitle = isLeader ? (s.party === opp[0] ? 'Leader of the Opposition' : `Leader of the ${PN[s.party] && s.party !== 'OTH' ? PN[s.party] : pname(state, s.party)} Party`) : stands ? (s.party === opp[0] ? 'Opposition House Leader' : `${pname(state, s.party)} House Leader`) : `Member for ${world.ridingById[ridingOf[asker]]?.name || 'the riding'}`;
    ex.push({ n, party: s.party, askerId: asker, askerTitle, askerRid: ridingOf[asker] || null, ministerId: min.id, ministerTitle: min.title.replace(/^the /, ''), topic: t, heat, lead: !!s.lead, supp: !!s.supp, friendly: !!s.friendly, pmQ: !!(s.pm && pm), standFor: stands ? sl : null, minStandFor: s.pm && pm && pmStandFor ? pmStandFor : null });
  });
  return { week, ex, opp, gov, pm, pmStandFor, topics, ridingOf, seatless: Object.fromEntries(opp.map((k) => [k, seatless(k)])) };
}

/** The slots the game master can write for next week's Question Period (the exchanges nobody but NPCs are in). */
export function qpSlots(state, world, week = state.week + 1) {
  if (state.flags?.campaign || !isSitting(world, week) || state.ending) return [];
  let P;
  try { P = qpPlan(state, world, week); } catch { return []; }
  const nm = (id) => nameOf(state, world, id);
  return P.ex.filter((x) => x.askerId !== state.player.id && x.ministerId !== state.player.id).slice(0, 8).map((x) => ({
    slot_id: `qp-${week}-${x.n}`, kind: 'qp', speaker: nm(x.askerId), speaker_id: x.askerId, party: x.party, role: x.askerTitle, to: `${nm(x.ministerId)}, ${x.ministerTitle}`, to_id: x.ministerId, topic: x.topic.title, topic_id: x.topic.id,
    note: `${x.supp ? 'a supplementary to the question before it' : x.friendly ? 'a friendly question from the government side' : x.lead ? 'a leader\'s round question' : 'a backbench question'}${x.standFor ? `; asked for ${nm(x.standFor)}, the party leader, who has no seat in the House` : ''}${x.minStandFor ? `; answered for ${nm(x.minStandFor)}, the Prime Minister, who has no seat in the House` : ''}`,
  }));
}
/** The slots for a leaders' debate held this week: one per leader per round, with how that leader did in it. */
export function debateSlots(state, world) {
  const dEv = (state.campaign?.events || []).find((e) => e.id === 'debate');
  if (!dEv || dEv.week !== state.week || !state.flags?.campaign || !state.electionDue) return [];
  let sc = null;
  try { sc = campaignScene(state, world); } catch { sc = null; }
  const rounds = sc?.debate?.rounds || [];
  return rounds.flatMap((R, ri) => R.lines.map((l, i) => ({ slot_id: `deb-${dEv.week}-${ri}-${l.party}`, kind: 'debate', speaker: l.name, party: l.party, role: `${pname(state, l.party)} leader`, to: null, topic: R.topic,
    note: `round ${ri + 1} of the televised leaders' debate; ${i === 0 ? 'the best of this round' : i === R.lines.length - 1 && R.lines.length > 2 ? 'had the worst of this round' : 'held their own in this round'}${l.player && dEv.playerStyle ? `; this is the player, whose plan for the night was: ${{ attack: 'put the Prime Minister on trial', statesman: 'look like a Prime Minister', kitchen: 'talk past the others to the kitchen table' }[dEv.playerStyle] || dEv.playerStyle}` : ''}` }))).slice(0, 12);
}
/**
 * Keep what the game master wrote for a scene (turn.js, after the world turn): lines by slot id, with who the slot
 * was for, so a line is only ever spoken by the member it was written for.
 */
export function keepSceneLines(state, lines, slots = []) {
  const L = live(state);
  const by = (L.gmLines ||= {});
  const S = Object.fromEntries(slots.map((x) => [x.slot_id, x]));
  for (const l of lines || []) if (l?.slot_id && l.text && S[l.slot_id]) by[l.slot_id] = { week: state.week, text: String(l.text), reply: l.reply ? String(l.reply) : null, askerId: S[l.slot_id].speaker_id || null, ministerId: S[l.slot_id].to_id || null, topic: S[l.slot_id].topic_id || null };
  for (const k of Object.keys(by)) if (state.week - by[k].week > 12) delete by[k];
}

/**
 * The scripted Question Period for this week, in words, with the player's turn. Composed once and kept for the week
 * (state.live.qpScripts, by week): the lines come from the game master where it wrote them and from the line composer
 * (lines.js) otherwise, whose no-repeat memory moves on as it writes.
 */
function qpScript(state, world, week = state.week) {
  const p = state.player, L = live(state);
  const role = qpRole(state);
  const rostered = !!state.house?.qpRoster?.[week];
  const key = [role, rostered ? 1 : 0, p.party, state.government?.party, state.government?.pm, state.parties[p.party]?.leaderId, p.ridingId].join('|');
  // one script per week of the turn (this week's, and next week's in a two-week turn); a save from before keeps its one
  const scripts = (L.qpScripts ||= {});
  if (L.qpScript) { if (L.qpScript.week >= state.week && !scripts[L.qpScript.week]) scripts[L.qpScript.week] = L.qpScript; delete L.qpScript; }
  for (const w of Object.keys(scripts)) if (+w < state.week) delete scripts[w];
  if (scripts[week]?.key === key) return scripts[week];
  const P = qpPlan(state, world, week);
  const { opp, gov, pm } = P;
  const ex = P.ex.map((x) => ({ ...x }));
  // the player's turn
  let turnAt = ex.length, mine = null, alt = null;
  const myTitle = () => (role === 'opp_leader' ? (p.party === opp[0] ? 'Leader of the Opposition' : `Leader of the ${PN[p.party] && p.party !== 'OTH' ? PN[p.party] : pname(state, p.party)} Party`) : `Member for ${world.ridingById[p.ridingId]?.name || 'your riding'}`);
  const setAsk = (idx) => { if (idx < 0) return false; Object.assign(ex[idx], { askerId: p.id, askerTitle: myTitle(), askerRid: p.ridingId, mine: 'ask', standFor: null }); turnAt = idx; mine = ex[idx]; return true; };
  if (role === 'pm') { const idx = ex.findIndex((x) => x.ministerId === pm || x.lead); if (idx >= 0) { for (const x of ex) if (x.pmQ) { x.ministerId = p.id; x.ministerTitle = 'Prime Minister'; x.minStandFor = null; } Object.assign(ex[idx], { ministerId: p.id, ministerTitle: 'Prime Minister', mine: 'answer' }); turnAt = idx; mine = ex[idx]; } }
  else if (role === 'minister') {
    // the questions on the department come to the minister: the first exchange on the file, else the hottest the PM does not take
    const dept = new RegExp(String(departmentOf(p.minister.title)).split(/[ ,(]/)[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    let idx = ex.findIndex((x) => !x.pmQ && !x.friendly && (dept.test(x.topic?.file || '') || dept.test(x.topic?.title || '')));
    if (idx < 0) idx = ex.map((x, i2) => [x, i2]).filter(([x]) => !x.pmQ && !x.friendly).sort((a, b) => b[0].heat - a[0].heat)[0]?.[1] ?? -1;
    if (idx >= 0) { Object.assign(ex[idx], { ministerId: p.id, ministerTitle: p.minister.title, mine: 'answer', minStandFor: null }); turnAt = idx; mine = ex[idx]; }
  }
  else if (role === 'opp_leader') setAsk(ex.findIndex((x) => x.party === p.party && x.lead && !x.supp));
  else if (role === 'opp_member') { const own = ex.map((x, i2) => [x, i2]).filter(([x]) => x.party === p.party && !x.lead); if (!setAsk(own.length ? own[Math.min(own.length - 1, 1)][1] : -1) && ex.length) { const base = ex[ex.length - 1]; ex.push({ ...base, n: ex.length, party: p.party, lead: false, supp: false, friendly: false, pmQ: false, standFor: null, minStandFor: null }); setAsk(ex.length - 1); } }
  else if (role === 'gov_member') { const back = ex.map((x, i2) => [x, i2]).filter(([x]) => !x.lead && !x.friendly); const idx = rostered ? ex.findIndex((x) => x.friendly) : (back.find(([x]) => x.heat >= 40) || back.slice().sort((a, b) => b[0].heat - a[0].heat)[0] || [null, -1])[1]; if (rostered) setAsk(idx); else if (idx >= 0) { turnAt = idx; mine = ex[idx]; mine.mine = 'back'; } }
  else if (role === 'leader_gallery') { const idx = ex.findIndex((x) => x.party === p.party && x.lead && !x.supp && x.standFor === p.id); if (idx >= 0) { turnAt = idx; mine = ex[idx]; mine.mine = 'direct'; alt = P.topics.find((t) => t.id !== mine.topic.id && t.file !== 'PM') || null; } }
  else if (role === 'pm_gallery') { const idx = ex.findIndex((x) => x.pmQ && x.minStandFor === p.id); if (idx >= 0) { turnAt = idx; mine = ex[idx]; mine.mine = 'defend'; } }
  // the words
  const F = sceneFacts(state, world);
  const rng = rngFrom(state.seed, week, 'qp-words');
  const gm = L.gmLines || {};
  const Rn = (x) => world.ridingById[x.askerRid] || null;
  let prevA = null;
  for (const x of ex) {
    const R = Rn(x);
    const ctx = { party: x.party, lead: x.lead, supp: x.supp, friendly: x.friendly, topic: x.topic, askerRiding: R?.name || null, R, min: `the ${x.ministerTitle}`.replace(/^the the /, 'the '), prevAnswer: prevA, seatless: !!P.seatless[x.party] };
    const g0 = gm[`qp-${week}-${x.n}`];
    const g = g0 && g0.askerId === x.askerId && g0.ministerId === x.ministerId && g0.topic === x.topic.id ? g0 : null;
    if (x.mine === 'ask' || x.mine === 'direct') { x.q = null; x.a = null; }
    else if (g && g.reply && !x.mine) { x.q = g.text; x.a = g.reply; x.gm = true; }
    else { const c = composeExchange(state, rng, ctx, F); x.q = c.q; x.a = x.mine === 'answer' || x.mine === 'defend' ? null : c.a; }
    prevA = x.a;
    x.topic = { id: x.topic.id, file: x.topic.file, title: x.topic.title, lines: x === mine ? x.topic.lines || null : undefined, q: x === mine ? x.topic.q : undefined, a: x === mine ? x.topic.a : undefined };
  }
  // the player's own words to choose from
  let choices = null, altChoices = null;
  if (mine && ['ask', 'direct'].includes(mine.mine)) {
    const R = Rn(mine);
    const base = { party: mine.party, lead: mine.lead, askerRiding: R?.name || null, R, min: `the ${mine.ministerTitle}`.replace(/^the the /, 'the ') };
    choices = composeChoices(state, rng, { ...base, topic: mine.topic }, F, { own: role === 'gov_member' });
    if (alt) altChoices = { topic: { id: alt.id, file: alt.file, title: alt.title }, text: composeChoices(state, rng, { ...base, topic: alt }, F).sharp };
  } else if (mine && ['answer', 'defend'].includes(mine.mine)) choices = composeChoices(state, rng, { party: gov, topic: mine.topic, askerRiding: Rn(mine)?.name || null, R: Rn(mine), min: role === 'minister' ? `the ${mine.ministerTitle}`.replace(/^the the /, 'the ') : 'the Prime Minister' }, F, { answer: true });
  if (mine) { delete mine.topic.q; delete mine.topic.a; }
  const S = { week, key, role, rostered, ex, turnAt, mineAt: mine ? ex.indexOf(mine) : -1, choices, alt: altChoices, opp, gov, day: qpDay(state, week, world) };
  scripts[week] = S;
  return S;
}

/** The player's options when the Speaker (or the moment) reaches them. */
function qpOptions(state, world, S) {
  const role = S.role, x = S.mineAt >= 0 ? S.ex[S.mineAt] : null, C = S.choices || {};
  const riding = state.player.ridingDeferred ? 'your part of the country' : world.ridingById[state.player.ridingId]?.name || 'your riding';
  const t = x?.topic || S.ex[0]?.topic || { title: 'the day' };
  const askerName = x ? nameOf(state, world, x.askerId) : null, ministerName = x ? nameOf(state, world, x.ministerId) : null;
  if ((role === 'pm' || role === 'minister') && x && x.mine === 'answer') return { kind: 'answer', prompt: role === 'minister' ? `${askerName} is on their feet, and the question is for you as ${x.ministerTitle}: ${t.title}. The department's briefing book is open on your desk. How do you answer?` : `${askerName} is on their feet. The question is on ${t.title}. How do you answer?`, options: [
    { id: 'straight', label: 'Answer it straight', preview: 'Facts and a plan. Your caucus and the Gallery respect it if you carry it off (Policy).', text: C.straight },
    { id: 'attack', label: 'Turn it back on them', preview: 'A counter-punch. A clip for the evening news if it lands (Oratory); a bad headline if it does not.', text: C.attack },
    { id: 'deflect', label: 'Give nothing away', preview: 'Safe. Nothing lost in the House; the Gallery notices a dodge.', text: C.deflect }] };
  if (x && x.mine === 'ask' && role === 'opp_leader') return { kind: 'ask', prompt: `The Speaker: "The ${x.askerTitle}." The leaders' round is yours to open; the minister is ${ministerName}, the subject ${t.title}. How do you lead?`, options: [
    { id: 'sharp', label: `Lead the round yourself: go for ${ministerName}`, preview: 'The lead question, in your own words. A clip for the evening news if it lands (Oratory); a swat from the front bench if it does not.', text: C.sharp },
    { id: 'round', label: `Set the attack line for the whole round: ${t.title}`, preview: 'Every question from your benches comes back to the same subject, critic after critic. If the round holds together the government has a bad day (Backroom); if it does not, the Gallery says the opposition has one idea.', text: C.line },
    { id: 'riding', label: 'Make it about the people paying for it', preview: 'Safe: a question about families and towns. The party hears its leader\'s priorities.', text: C.riding }] };
  if (x && x.mine === 'ask') {
    const own = role === 'gov_member';
    return { kind: 'ask', prompt: `The Speaker: "The honourable member for ${riding}." The minister is ${ministerName}; the subject is ${t.title}. What do you ask?`, options: [
      { id: 'sharp', label: own ? 'An awkward question for your own minister' : 'Go for the minister', preview: own ? 'The Gallery loves a government member who asks a real question; the whip does not (Oratory).' : 'High risk, high reward: a clip if it lands (Oratory), a swat from the minister if it does not.', text: C.sharp },
      { id: 'riding', label: `Bring it home to ${riding}`, preview: 'Safe: the question plays in the local paper and your riding hears its name in the House.', text: C.riding },
      { id: 'line', label: own ? 'The question the whip handed you' : 'The question the leader\'s office sent', preview: own ? 'A friendly question for the minister. The whip remembers who is reliable.' : 'The party\'s line of the day. The leader\'s office remembers who delivers it.', text: C.line }] };
  }
  if (x && x.mine === 'direct') return { kind: 'direct', prompt: `You have no seat, so you cannot rise. ${askerName}, your House leader, will put the party's first question to ${ministerName} for you. From the gallery you can see the whole chamber. What do you send down?`, options: [
    { id: 'sharp', label: `Send ${askerName.split(' ').slice(-1)[0]} in hard on ${t.title}`, preview: `High risk, high reward: your question, ${askerName}'s delivery (your Policy and ${askerName.split(' ').slice(-1)[0]}'s skill in debate). If it lands the Gallery credits the plan to you; if it fails, they write that the leader could only watch.`, text: C.sharp },
    { id: 'people', label: 'Make it about the people paying for it', preview: 'Safe: a question about families and towns. The party\'s members hear their leader\'s priorities in the House.', text: C.riding },
    ...(S.alt ? [{ id: 'switch', label: `Change the subject: ${S.alt.topic.title}`, preview: 'The government has prepared for the question everyone expects. Surprise it (Media). A clip if the minister is caught flat; a wasted lead question if not.', text: S.alt.text }] : [])] };
  if (x && x.mine === 'defend') return { kind: 'defend', prompt: `You have no seat, so ${ministerName}, your deputy, answers for the government. ${askerName} is about to rise on ${t.title}. From the gallery, what line do you send down?`, options: [
    { id: 'straight', label: 'A straight answer, with the figures', preview: `Your answer, ${ministerName}'s delivery (your Policy and the deputy's skill in debate). The caucus sees who is running the government.`, text: C.straight },
    { id: 'attack', label: 'Counter-attack', preview: 'Turn it on the questioner (your Backroom and the deputy\'s skill). The news if it lands; "where is the Prime Minister?" if it does not.', text: C.attack },
    { id: 'deflect', label: 'Give nothing away', preview: 'Safe. The opposition will say the government has no one to answer for it.', text: C.deflect }] };
  if (role === 'gov_member' && x) return { kind: 'back', prompt: `The opposition is going after ${ministerName} on ${t.title}. You are not on the Speaker's list today. What do you do?`, options: [
    { id: 'thump', label: 'Thump your desk for the minister', preview: 'Loyal and loud. The whip sees who backs the front bench.' },
    { id: 'heckle', label: 'Heckle the questioner', preview: 'The Gallery may quote you (Oratory); the Speaker may call you to order.' },
    { id: 'still', label: 'Sit still and take notes', preview: 'Nothing risked. You learn the file by watching it defended.' }] };
  if (role === 'press') return { kind: 'watch', prompt: 'Question Period is over. The members file out past the Gallery door. What do you do with it?', options: [
    { id: 'sketch', label: 'File a Gallery sketch', preview: 'A colour piece on the day\'s exchanges. Your desk likes a reporter who files.' },
    { id: 'scrum', label: 'Catch the minister in the scrum', preview: 'Push for the answer the House did not get (Media). Sources remember who asked.' },
    { id: 'watch', label: 'Keep your notebook closed', preview: 'Just watch. Nothing gained, nothing owed.' }] };
  return { kind: 'watch', prompt: 'Question Period is over. Members come out through the lobby. What do you do?', options: [
    { id: 'note', label: 'Send a note down to a member of your party', preview: 'A useful observation from the gallery. Members remember who is paying attention.' },
    { id: 'lobby', label: 'Work the lobby afterwards', preview: 'Shake hands, be seen (Backroom). The party notices who turns up.' },
    { id: 'watch', label: 'Just take it in', preview: 'An hour in the gallery clears the head.' }] };
}

/** The scene for the UI. Not sitting: says when the House is back. */
export function qpScene(state, world, { week = null, runsOn = true } = {}) {
  const role = qpRole(state);
  const weeks = qpWeeks(state, world, { runsOn });
  // a week of this turn: this week's Question Period, or next week's in a two-week turn
  const wk = week != null && weeks.includes(+week) ? +week : state.week;
  const base = { week: wk, role, roleLabel: role === 'opp_member' && sitsOutside(state) ? 'an independent member, at the far end of the opposition benches: the Speaker calls you when the parties have had their turns' : ROLE_LABEL[role], floor: FLOOR.includes(role),
    weeks: weeks.map((w) => ({ week: w, day: qpDay(state, w, world), done: !!qpDone(state, w), current: w === wk, href: w === state.week ? '#qp' : `#qp/${w}` })) };
  const seat = ['leader_gallery', 'pm_gallery'].includes(role) ? { href: '#seat', note: 'A leader needs a seat. Ask a colleague in a safe riding to step aside, and fight the by-election.' } : null;
  if (state.flags?.campaign || !isSitting(world, wk)) {
    let next = null;
    for (let n = wk + 1; n < wk + 40; n++) if (isSitting(world, n)) { next = n; break; }
    return { ...base, seat, sitting: false, nextWeek: state.flags?.campaign ? null : next, why: state.flags?.campaign ? 'Parliament is dissolved for the election. There is no Question Period until the new House meets.' : 'The House is not sitting this week.' };
  }
  const S = qpScript(state, world, wk);
  const done = qpDone(state, wk);
  const w = (id) => whoOf(state, world, id);
  const turn = { index: S.turnAt, ...qpOptions(state, world, S) };
  const exchanges = S.ex.map((x, i2) => {
    const o = { i: i2, asker: w(x.askerId), askerTitle: x.askerTitle, minister: w(x.ministerId), ministerTitle: x.ministerTitle, topic: x.topic.title, q: x.q, a: x.a, heat: x.heat, lead: x.lead, supp: x.supp, friendly: x.friendly, mine: x.mine || null, standFor: x.standFor ? nameOf(state, world, x.standFor) : null, minStandFor: x.minStandFor ? nameOf(state, world, x.minStandFor) : null };
    if (x.mine === 'ask' || x.mine === 'direct') { const opt = turn.options.find((y) => y.id === done?.choice); o.q = opt ? opt.text : null; o.a = done ? done.reply : null; if (done?.topic) o.topic = done.topic; }
    if (x.mine === 'answer' || x.mine === 'defend') { const opt = turn.options.find((y) => y.id === done?.choice); o.a = opt ? opt.text : null; }
    if (done && x.mine) o.heat = done.heat ?? o.heat;
    return o;
  });
  return { ...base, seat, sitting: true, day: S.day, exchanges, turn, done: done ? { choice: done.choice, won: done.won, text: done.text, effects: done.effects } : null,
    order: exchanges.map((x) => ({ name: x.asker?.name, party: x.asker?.party, mine: x.mine || null })), rostered: S.rostered, writeHref: S.rostered && FLOOR.includes(role) && !['pm', 'minister'].includes(role) ? `#thread/qp-${wk}` : null, ahead: wk > state.week };
}

/** The day of the week's Question Period the player is part of: the whip's slot when there is one, else a sitting day. */
export function qpDay(state, week = state.week, world = null) {
  if (state.house?.qpRoster?.[week]?.day) return state.house.qpRoster[week].day;
  const ds = (world ? qpDaysIn(world, week).filter((d) => d !== 'Friday') : []);
  const all = ds.length ? ds : ['Monday', 'Tuesday', 'Wednesday', 'Thursday'];
  return all[rngFrom(state.seed, week, 'qp-live-day').int(0, all.length - 1)];
}
/**
 * The sitting weeks of the open turn whose Question Period the player can take part in now: this week, and next week
 * when the turn runs on into it (runsOn: the API's pairsNext; a week that opens a turn of its own is played then).
 */
export function qpWeeks(state, world, { runsOn = true } = {}) {
  if (state.flags?.campaign || state.ending) return [];
  const out = [];
  if (isSitting(world, state.week)) out.push(state.week);
  if (runsOn && (state.settings?.turnWeeks ?? 2) >= 2 && isSitting(world, state.week + 1)) out.push(state.week + 1);
  return out;
}
/** The player's turn in a week's Question Period, once taken. */
export function qpDone(state, week = state.week) {
  const L = live(state);
  return L.qpWeeks?.[week] || (L.qp?.week === week ? L.qp : null);
}

/** The player takes their turn. Once a sitting week. */
export function qpAct(state, world, choice, { week = null, runsOn = true } = {}) {
  if (week != null && !qpWeeks(state, world, { runsOn }).includes(+week)) return { ok: false, error: 'That Question Period is not in this turn: it comes in a turn of its own.' };
  const sc = qpScene(state, world, { week, runsOn });
  if (!sc.sitting) return { ok: false, error: sc.why };
  if (sc.done) return { ok: false, error: 'You have had your turn in the House that week.' };
  const opt = sc.turn.options.find((o) => o.id === choice);
  if (!opt) return { ok: false, error: 'Not one of the choices.' };
  const wk = sc.week;
  const rng = rngFrom(state.seed, wk, 'qp-act', choice);
  const roll = (k) => attr(state, k) + rng.normal(0, 2.2) >= 5.5;
  const mineEx = sc.exchanges.find((x) => x.mine);
  const min = mineEx?.minister?.name || 'the minister';
  const rc = { minName: min, topic: mineEx?.topic || 'the business of the day', riding: state.player.ridingDeferred ? 'the honourable member\'s part of the country' : world.ridingById[state.player.ridingId]?.name || 'the honourable member\'s constituency' };
  const ex0 = mineEx || sc.exchanges.slice().sort((a, b) => (b.heat || 0) - (a.heat || 0))[0] || null;
  const RC = { min: mineEx ? min : ex0?.minister?.name || min, topic: (() => { const t0 = mineEx ? rc.topic : ex0?.topic; return typeof t0 === 'string' ? t0 : t0?.title || 'the business of the day'; })(), riding: state.player.ridingDeferred ? 'your part of the country' : world.ridingById[state.player.ridingId]?.name || 'your riding' };
  let won = null, text = '', fx = [], reply = null, heat = mineEx?.heat ?? 50, topic = null;
  const K = sc.turn.kind;
  if (K === 'ask') {
    const own = sc.role === 'gov_member', lead = sc.role === 'opp_leader';
    if (choice === 'sharp') {
      won = roll('oratory'); heat = won ? 88 : 64;
      reply = composeReply(state, rng, won ? 'sharp_won' : 'sharp_lost', rc);
      text = composeResult(state, rng, won ? 'sharp_won' : 'sharp_lost', RC);
      fx = won ? [['profile', lead ? 1.5 : 1], ['press', 1], ['caucus', own ? -0.5 : 0.8], ['whip', own ? -1.5 : 0]] : [['profile', -0.3], ['caucus', -0.4], ['whip', own ? -1 : 0]];
    } else if (choice === 'round') {
      // the leader sets one line for every question the party asks today: the critics carry it
      won = roll('backroom'); heat = won ? 84 : 58;
      reply = composeReply(state, rng, won ? 'sharp_won' : 'line_opp', rc);
      text = won ? `Question after question from your benches comes back to ${RC.topic}. By the fourth, ${RC.min} is reading the same answer again, and the Gallery has its story: the opposition ran the House today.` : `The first two questions hold the line on ${RC.topic}; by the third a critic has drifted to a local grievance, and ${RC.min} is let off the hook. The columnists say the opposition has one idea and cannot keep to it.`;
      fx = won ? [['profile', 1.2], ['press', 1.5], ['caucus', 1], ['partyBase', 0.8]] : [['press', -0.6], ['caucus', -0.3]];
    } else if (choice === 'riding') {
      won = true; heat = 38;
      reply = composeReply(state, rng, 'riding', rc);
      text = composeResult(state, rng, 'riding', RC);
      fx = [['local', 1.2], ['profile', 0.2]];
    } else {
      won = true; heat = own ? 24 : 55;
      reply = composeReply(state, rng, own ? 'line_own' : 'line_opp', rc);
      text = composeResult(state, rng, own ? 'line_own' : 'line_opp', RC);
      fx = own ? [['whip', 1.2], ['leader.loyalty', 0.6]] : [['leader.loyalty', 1], ['caucus', 0.5]];
    }
  } else if (K === 'answer') {
    if (choice === 'straight') { won = attr(state, 'policy') + rng.normal(0, 2) >= 5; heat = 50; text = composeResult(state, rng, won ? 'straight_won' : 'straight_lost', RC); fx = won ? [['caucus', 1], ['press', 0.8], ['profile', 0.5]] : [['press', -0.3]]; }
    else if (choice === 'attack') { won = roll('oratory'); heat = won ? 92 : 78; text = composeResult(state, rng, won ? 'attack_won' : 'attack_lost', RC); fx = won ? [['profile', 1.5], ['caucus', 1.2], ['press', 0.4]] : [['press', -1], ['profile', -0.5]]; }
    else { won = null; heat = 44; text = composeResult(state, rng, 'deflect', RC); fx = [['press', -0.4], ['stress', -0.5]]; }
  } else if (K === 'direct') {
    // the leader's plan, the stand-in's delivery: both count, and the result is credited (or charged) to the leader
    const si = mineEx?.asker?.name || 'your House leader', sl = si.split(' ').slice(-1)[0];
    const skill = (statsOf(state, world, mineEx?.asker?.id).debate || 50) / 10;
    const plan = (k) => (attr(state, k) + skill) / 2 + rng.normal(0, 2.2);
    if (choice === 'sharp') {
      won = plan('policy') >= 5.5; heat = won ? 86 : 62;
      reply = composeReply(state, rng, won ? 'sharp_won' : 'sharp_lost', rc);
      text = won ? `${si} reads it exactly as you wrote it, and it lands: ${min} has no answer ready. In the lobby the reporters ask who prepared the question, and ${sl} points up at the gallery.` : `${si} delivers it well enough, but ${min} was ready. Somebody on the government side shouts "Where is your leader?" and the Gallery writes that down too.`;
      fx = won ? [['profile', 1.2], ['press', 1], ['caucus', 1]] : [['caucus', -0.6], ['press', -0.5]];
    } else if (choice === 'people') {
      won = true; heat = 46;
      reply = composeReply(state, rng, 'riding', rc);
      text = `${si} puts your question quietly, and the House listens. The members behind ${sl} know whose priorities those were.`;
      fx = [['partyBase', 0.6], ['caucus', 0.6], ['profile', 0.2]];
    } else {
      won = plan('media') >= 5; heat = won ? 82 : 50; topic = live(state).qpScripts?.[wk]?.alt?.topic?.title || null;
      reply = composeReply(state, rng, won ? 'sharp_won' : 'line_opp', { ...rc, topic: topic || rc.topic });
      text = won ? `Nobody on the government side expected ${topic || 'that'}. ${min} reaches for a briefing note that is not there, and the Gallery has its story: the leader without a seat set the agenda from the gallery.` : `The change of subject surprises your own benches more than the government's. ${min} answers from memory, competently. A lead question spent.`;
      fx = won ? [['press', 1.2], ['profile', 0.8], ['caucus', 0.6]] : [['press', -0.3], ['caucus', -0.3]];
    }
  } else if (K === 'defend') {
    const dp = mineEx?.minister?.name || 'your deputy', dl = dp.split(' ').slice(-1)[0];
    const skill = (statsOf(state, world, mineEx?.minister?.id).debate || 50) / 10;
    const plan = (k) => (attr(state, k) + skill) / 2 + rng.normal(0, 2.1);
    if (choice === 'straight') { won = plan('policy') >= 5; heat = 50; text = won ? `${dp} gives your answer, figures and all, and the government benches thump. The caucus knows who wrote it.` : `${dp} loses the thread of your answer halfway through. The opposition asks, loudly, when the Prime Minister plans to join the House.`; fx = won ? [['caucus', 1], ['press', 0.6], ['profile', 0.3]] : [['press', -0.5], ['caucus', -0.3]]; }
    else if (choice === 'attack') { won = plan('backroom') >= 5.5; heat = won ? 90 : 76; text = won ? `${dp} delivers your counter-attack with relish, and it leads the news: a government that hits back, run from the gallery.` : `${dl} overreaches, the Speaker calls for order, and the story tonight is an empty chair where the Prime Minister should be.`; fx = won ? [['profile', 1.2], ['caucus', 1.1], ['press', 0.4]] : [['press', -1.1], ['profile', -0.4]]; }
    else { won = null; heat = 46; text = `${dp} gives nothing away. The opposition says the government has no one to answer for it; the columnists will say the Prime Minister needs a seat.`; fx = [['press', -0.5], ['stress', -0.4]]; }
  } else if (K === 'back') {
    if (choice === 'thump') { text = composeResult(state, rng, 'thump', RC); fx = [['whip', 0.6], ['caucus', 0.3]]; }
    else if (choice === 'heckle') { won = roll('oratory'); text = composeResult(state, rng, won ? 'heckle_won' : 'heckle_lost', RC); fx = won ? [['profile', 0.5], ['caucus', 0.5]] : [['whip', -0.6]]; }
    else { text = composeResult(state, rng, 'still', RC); fx = [['leader.competence', 0.4], ['stress', -0.3]]; }
  } else if (sc.role === 'press') {
    if (choice === 'sketch') { text = composeResult(state, rng, 'sketch', RC); fx = [['press', 0.8], ['profile', 0.4]]; }
    else if (choice === 'scrum') { won = attr(state, 'media') + rng.normal(0, 2) >= 5; text = composeResult(state, rng, won ? 'scrum_won' : 'scrum_lost', { ...RC, min: sc.exchanges[0]?.minister?.name || RC.min }); fx = won ? [['press', 1.2], ['profile', 0.6]] : [['stress', 0.5]]; }
    else { text = composeResult(state, rng, 'watch', RC); fx = [['stress', -0.5]]; }
  } else {
    if (choice === 'note') { text = composeResult(state, rng, 'note', RC); fx = [['caucus', 0.5], ['partyBase', 0.3]]; }
    else if (choice === 'lobby') { won = attr(state, 'backroom') + rng.normal(0, 2) >= 5; text = composeResult(state, rng, won ? 'lobby_won' : 'lobby_lost', RC); fx = won ? [['partyBase', 0.8], ['profile', 0.3], ['caucus', 0.3]] : [['partyBase', 0.2]]; }
    else { text = composeResult(state, rng, 'sit', RC); fx = [['stress', -1]]; }
  }
  const effects = apply(state, fx, 'Question Period');
  const L = live(state);
  L.qp = { week: wk, choice, won, text, effects, reply, heat, topic };
  const done = (L.qpWeeks ||= {});
  done[wk] = L.qp;
  for (const w of Object.keys(done)) if (+w < state.week - 2) delete done[w];
  logLive(state, { ...qpEntry(sc, K, choice, won, opt, topic ? { ...mineEx, topic } : mineEx), week: wk });
  state.log.push({ week: wk, type: 'qp_live', choice, won });
  return { ok: true, won, text, effects };
}

/** The record entry for the player's turn in Question Period (third person: the press and the GM read it). */
function qpEntry(sc, K, choice, won, opt, x) {
  const min = x?.minister?.name || 'the minister', title = x?.ministerTitle ? `the ${x.ministerTitle}`.replace(/^the the /, 'the ') : 'the minister';
  const topic = x?.topic || 'the business of the day', day = sc.day;
  const said = String(opt.text || '').replace(/^(A supplementary, )?Mr\. Speaker,\s*/i, '');
  const e = { kind: 'qp', topic, vs: K === 'answer' || K === 'defend' ? x?.asker?.name : min, won };
  if (K === 'ask') {
    e.what = `asked ${min}, ${title}, about ${topic} in Question Period on ${day}`; e.quote = said;
    if (choice === 'round') e.what = `set the attack line on ${topic} for every question from the party's benches in Question Period on ${day}, and led it with a question to ${min}`;
    e.how = choice === 'round' ? (won ? 'The round held together: question after question on the one subject, and the government had a bad day.' : 'The line did not hold past the third question, and the government was let off.') : choice === 'sharp' ? (won ? `${min} had no answer ready, and the Gallery scored the exchange for the questioner.` : `${min} swatted it away to laughter from the government benches.`) : choice === 'riding' ? `${min} promised to follow it up; the question was aimed at the local paper.` : 'It was the party\'s line of the day, delivered as written.';
  } else if (K === 'answer') {
    e.what = `answered ${x?.asker?.name || 'the opposition'} on ${topic} in Question Period on ${day}`; e.quote = said;
    e.how = choice === 'straight' ? (won ? 'The answer had the figures in it and the government benches thumped their desks.' : 'The answer ran long and lost the House.') : choice === 'attack' ? (won ? 'The counter-attack brought the government side to its feet.' : 'The Speaker had to call for order, and the story was a Prime Minister losing patience.') : 'It gave nothing away, and the Gallery called it a non-answer.';
  } else if (K === 'direct') {
    e.what = `directed the party's attack on ${topic} from the gallery in Question Period on ${day}, with ${x?.asker?.name || 'the House leader'} putting the question to ${min}`; e.quote = said;
    e.how = won === true ? `It landed: ${min} had no answer ready, and the Gallery credited the plan to the leader watching from above.` : won === false ? `${min} turned it aside, and the Gallery noted that the leader could only watch.` : 'It went as planned; the leader watched from the gallery.';
  } else if (K === 'defend') {
    e.what = `set the government's defence on ${topic} from the gallery in Question Period on ${day}, with ${x?.minister?.name || 'the Deputy Prime Minister'} answering ${x?.asker?.name || 'the opposition'} in the Prime Minister's place`; e.quote = said;
    e.how = won === true ? 'The answer held, and the government benches knew whose line it was.' : won === false ? 'The stand-in was pressed hard, and the opposition asked where the Prime Minister was.' : 'The answer gave nothing away.';
  } else if (K === 'back') {
    e.what = choice === 'heckle' ? `heckled the opposition during the exchange on ${topic} in Question Period on ${day}` : choice === 'thump' ? `thumped the desk for ${min} through the opposition's attack on ${topic} in Question Period on ${day}` : `sat through the opposition's attack on ${topic} in Question Period on ${day}, taking notes`;
    e.how = choice === 'heckle' ? (won ? 'The line carried across the floor and the Gallery wrote it down.' : 'The Speaker called the member to order.') : null;
  } else if (sc.role === 'press') {
    e.what = choice === 'sketch' ? `filed a Gallery sketch of ${day}'s Question Period` : choice === 'scrum' ? `chased ${min} into the scrum after ${day}'s Question Period` : `watched ${day}'s Question Period from the Press Gallery`;
    e.how = choice === 'scrum' ? (won ? 'The minister gave a line the House had not heard.' : 'The minister walked through the microphones without stopping.') : null;
  } else {
    e.what = choice === 'note' ? `watched ${day}'s Question Period from the gallery and sent a note down to a member` : choice === 'lobby' ? `watched ${day}'s Question Period from the gallery and worked the lobby afterwards` : `watched ${day}'s Question Period from the gallery`;
  }
  return e;
}

// ================================================================================================ leadership races
const CITIES = ['Halifax', 'Moncton', 'Quebec City', 'Montreal', 'Sherbrooke', 'Ottawa', 'Toronto', 'Hamilton', 'London', 'Sudbury', 'Winnipeg', 'Regina', 'Saskatoon', 'Calgary', 'Edmonton', 'Vancouver', 'Victoria', 'St. John\'s', 'Thunder Bay', 'Trois-Rivières'];
const SLOGANS = ['A new generation', 'Unite the party, win the country', 'Back to first principles', 'A leader who listens', 'Ready on day one', 'From the regions, for the regions', 'The courage to change', 'One party, one Canada', 'Common sense, uncommon will', 'Time to win again'];
const PLANKS = [
  'A balanced budget within four years, with no new taxes on wages', 'An industrial strategy that names the industries and backs them', 'A new deal on energy prices negotiated with the producing provinces, not imposed on them',
  'A renewed federalism: a seat for every province at the table before the constitution is touched', 'Mortgage relief for families renewing at these rates', 'A national apprenticeship plan to put young people to work',
  'Open nominations and one-member-one-vote inside the party', 'A strong voice abroad: the peacekeeping tradition, rebuilt', 'Protect medicare from extra-billing', 'A fair deal for farmers and fishermen on freight and credit',
  'Small business first: cut the paper burden in half', 'Party renewal in the regions where we hold no seats', 'A caucus that is consulted before the decision, not informed after it', 'Freedom of information, in law, in the first session',
];

/** A candidate's platform: the same every time it is asked for (it does not depend on the week). */
export function platformOf(state, world, race, candId) {
  const r = rngFrom(state.seed, 'platform', race.id, candId);
  const isP = candId === state.player.id;
  const rid = isP ? (state.player.ridingDeferred ? null : state.player.ridingId) : world.npcs?.[candId]?.ridingId || state.generated?.[candId]?.ridingId || Object.keys(state.ridings).find((k) => state.ridings[k].mp === candId);
  const R = rid && world.ridingById[rid];
  const base = R ? `${R.name}, ${R.prov}` : state.generated?.[candId]?.region || 'the party at large';
  const planks = r.shuffle(PLANKS).slice(0, 3);
  const st = isP ? { debate: 50 + attr(state, 'oratory') * 5, organization: 40 + attr(state, 'organization') * 6, media: 40 + attr(state, 'media') * 6 } : statsOf(state, world, candId);
  const stOf = (id) => (id === state.player.id ? { debate: 50 + attr(state, 'oratory') * 5, organization: 40 + attr(state, 'organization') * 6, media: 40 + attr(state, 'media') * 6 } : statsOf(state, world, id));
  const field = (race.candidates || []).map((c) => c.id).filter((id) => id && id !== candId);
  const kinds = [['debate', 'the best debater in the field', 'a quick hand in a debate'], ['organization', 'the best organization on the ground', 'a solid organization in the regions'], ['media', 'the candidate the cameras like', 'easy on television']];
  const best = kinds.slice().sort((a, b) => (st[b[0]] || 0) - (st[a[0]] || 0))[0];
  const tops = field.every((id) => (stOf(id)[best[0]] || 0) < (st[best[0]] || 0));
  const strength = tops ? best[1] : best[2];
  const idx = Math.max(0, race.candidates.findIndex((c) => c.id === candId));
  return { slogan: rngFrom(state.seed, 'slogans', race.id).shuffle(SLOGANS)[idx % SLOGANS.length], planks, base, strength };
}
export const raceDebateWeeks = (race) => { const span = race.conventionWeek - race.openedWeek; return [...new Set([race.openedWeek + Math.max(2, Math.round(span / 3)), race.conventionWeek - 2])].filter((w) => w > race.openedWeek && w < race.conventionWeek); };
const DEBATE_STYLE = { attack: { label: 'Go after the front-runner', preview: 'The biggest swing either way (Oratory). Delegates remember a fight.' }, policy: { label: 'Out-prepare them', preview: 'Steady gain if you know your files (Policy). Rarely a headline.' }, unity: { label: 'Be everyone\'s second choice', preview: 'Small gain now; more delegates come to you when others drop off the ballot.' } };
const SPEECH_STYLE = { barn: { label: 'Bring the hall to its feet', preview: 'The speech can move a convention (Oratory), or fall flat in front of three thousand people.' }, policy: { label: 'A governing speech', preview: 'Safe and serious (Policy): a small, sure gain on the first ballot.' }, unity: { label: 'Reach for the other camps', preview: 'Nothing on the first ballot; more of the delegates freed on later ballots come to you.' } };

/** One week on the leadership trail (called from continuity's weekly tick before support drifts). */
export function raceWeek(state, world, race) {
  const rng = rngFor(state, 'race-week', race.id);
  const ev = (race.events ||= []);
  const p = state.player;
  const nm = (id) => nameOf(state, world, id) || 'A candidate';
  const push = (kind, cand, text, delta = 0) => {
    ev.push({ week: state.week, kind, cand, text });
    const c = race.candidates.find((x) => x.id === cand);
    if (c && delta) c.support = Math.max(1, c.support + delta);
  };
  if (!ev.length) for (const c of race.candidates) push('declare', c.id, `${nm(c.id)} is in the race: "${platformOf(state, world, race, c.id).slogan}."`);
  if (raceDebateWeeks(race).includes(state.week) && race.candidates.length > 1) {
    const style = race.plan?.debate || 'policy';
    const scores = race.candidates.map((c) => {
      let s = (c.id === p.id ? 50 + attr(state, 'oratory') * 5 : statsOf(state, world, c.id).debate || 50) / 10 + rng.normal(0, 1.6);
      if (c.id === p.id) s += style === 'attack' ? rng.normal(0.4, 2) : style === 'policy' ? (attr(state, 'policy') - 5) * 0.3 + 0.3 : 0.1;
      return { id: c.id, s };
    }).sort((a, b) => b.s - a.s);
    const n = (race.debates ||= []).length + 1;
    race.debates.push({ week: state.week, n, order: scores.map((x) => x.id), style: race.candidates.some((c) => c.id === p.id) ? style : null });
    scores.forEach((x, i2) => { const c = race.candidates.find((y) => y.id === x.id); c.support = Math.max(1, c.support + (i2 === 0 ? 2.6 : i2 === scores.length - 1 ? -1.2 : 0.3)); if (x.id === p.id && style === 'unity') c.second = (c.second || 0) + 0.15; });
    push('debate', scores[0].id, composeRaceDebate(state, rng, { nth: ordinal(n), city: rng.pick(CITIES), win: nm(scores[0].id), lose: nm(scores[scores.length - 1].id), second: scores.length > 2 ? nm(scores[1].id) : null, plank: lowerKeep(platformOf(state, world, race, scores[0].id).planks[0]) }));
    const place = scores.findIndex((x) => x.id === p.id);
    if (place >= 0) logLive(state, { kind: 'race', won: place === 0 ? true : place === scores.length - 1 ? false : null, what: `fought the ${ordinal(n)} all-candidates debate of the ${pname(state, race.party)} leadership race (the plan: ${DEBATE_STYLE[style].label.toLowerCase()})`, how: place === 0 ? 'The reporters in the hall judged it the winning performance.' : place === scores.length - 1 ? `It was a difficult night; ${nm(scores[0].id)} was judged the winner.` : `${nm(scores[0].id)} was judged the winner; it was a steady night, ${ordinal(place + 1)} of ${scores.length}.` });
    if (race.plan) race.plan.debate = null;
  }
  const t = rng.pick(race.candidates);
  if (t) push('tour', t.id, composeRaceTour(state, rng, { name: nm(t.id), n: rng.int(12, 90) * 10, city: rng.pick(CITIES), plank: lowerKeep(platformOf(state, world, race, t.id).planks[rng.int(0, 2)]) }), 0.4);
  if (rng.chance(0.6)) {
    const taken = new Set([...Object.keys(race.endorsements || {}), ...race.candidates.map((c) => c.id), p.id]);
    const pool = Object.values(state.ridings).map((r) => r.mp).filter((id) => id && !taken.has(id) && partyOf(state, world, id) === race.party && isActive(state, world, id));
    const who = rng.pick(pool), c = rng.weighted(race.candidates, (x) => x.support);
    if (who && c) { race.endorsements[who] = c.id; const rid = Object.keys(state.ridings).find((k) => state.ridings[k].mp === who); push('endorse', c.id, `${nm(who)}, the member for ${world.ridingById[rid]?.name || 'the riding'}, endorses ${nm(c.id)}.`, 0.8 + (statsOf(state, world, who).profile || 10) / 40); }
  }
  if (rng.chance(0.35)) { const c = rng.pick(race.candidates); const outlets = (world.outlets || []).filter((o) => o.name && !/^(Le |La |L')/.test(o.name)); const o = rng.pick(outlets); if (c) push('interview', c.id, `${nm(c.id)}, in a long interview${o ? ` with ${o.name}` : ''}, ${fresh(state, rng, 'race.interview', INTERVIEW_LINES)}.`, rng.normal(0.2, 0.6)); }
  if (ev.length > 48) ev.splice(0, ev.length - 48);
}

/** How the convention's delegates are leaning: committed by candidate, and the undecided. */
export function delegateCount(state, race) {
  const D = state.parties?.[race.party]?.delegates || 3000;
  const span = Math.max(1, race.conventionWeek - race.openedWeek);
  const f = race.status === 'open' ? clamp(0.35 + 0.55 * ((state.week - race.openedWeek) / span), 0.35, 0.9) : 1;
  const tot = race.candidates.reduce((s, c) => s + c.support, 0) || 1;
  const by = Object.fromEntries(race.candidates.map((c) => [c.id, Math.round((c.support / tot) * D * f)]));
  return { total: D, by, undecided: Math.max(0, D - Object.values(by).reduce((a, b) => a + b, 0)), toWin: Math.floor(D / 2) + 1 };
}

const RACE_ACTS = {
  phones: { label: 'Work the delegate lists', preview: 'A week of calls to riding presidents (Organization). Steady support.', cand: true },
  tour: { label: 'Take the campaign on the road', preview: 'Church basements and Legion halls (Retail). Support, and a tired candidate.', cand: true },
  paper: { label: 'Release a policy paper', preview: 'Something for the editorial boards (Policy). A little support, a little profile.', cand: true },
  organize: { label: 'Organize for your candidate', preview: 'Sign up delegates for the candidate you endorsed (Organization). They will remember it if they win.', backer: true },
  cover: { label: 'File from the leadership trail', preview: 'A piece on the race for your outlet. Your desk likes a reporter who files.', press: true },
};

export function raceScene(state, world, raceId) {
  const race = (state.races || []).find((r) => r.id === raceId) || (state.races || []).slice().reverse().find((r) => r.status === 'open') || (state.races || []).slice(-1)[0];
  if (!race) return null;
  const p = state.player, pos = posOf(state);
  const D = delegateCount(state, race);
  const tot = race.candidates.reduce((s, c) => s + c.support, 0) || 1;
  const open = race.status === 'open';
  const inParty = race.party === p.party && pos !== 'media';
  const isCand = race.candidates.some((c) => c.id === p.id);
  const endorsed = race.endorsements?.[p.id] || null;
  const endorsers = {};
  for (const [who, c] of Object.entries(race.endorsements || {})) (endorsers[c] ||= []).push(who === p.id ? `${p.name} (you)` : nameOf(state, world, who));
  const candidates = race.candidates.map((c) => ({ id: c.id, who: whoOf(state, world, c.id), name: nameOf(state, world, c.id), share: round((c.support / tot) * 100, 1), delegates: D.by[c.id], platform: platformOf(state, world, race, c.id), endorsers: (endorsers[c.id] || []).filter(Boolean), player: c.id === p.id, rising: !!state.generated?.[c.id]?.rising })).sort((a, b) => b.share - a.share);
  const acted = race.acts?.[state.week] || null;
  const debates = raceDebateWeeks(race).map((w, i2) => { const d = (race.debates || []).find((x) => x.week === w); return { week: w, n: i2 + 1, done: !!d, winner: d ? nameOf(state, world, d.order[0]) : null, order: d ? d.order.map((id) => nameOf(state, world, id)) : null, thisWeek: w === state.week }; });
  const nextDebate = debates.find((d) => !d.done && d.week >= state.week);
  const mine = {
    inParty, candidate: isCand, endorsed, endorsedName: endorsed ? nameOf(state, world, endorsed) : null, press: pos === 'media',
    canRun: open && inParty && !isCand && state.week <= race.conventionWeek - 3,
    canEndorse: open && inParty && !isCand && !endorsed,
    acted, actions: open && state.phase === 'open' ? Object.entries(RACE_ACTS).filter(([, a]) => (a.cand && isCand) || (a.backer && inParty && !isCand && endorsed) || (a.press && pos === 'media')).map(([id, a]) => ({ id, label: a.label, preview: a.preview })) : [],
    debate: open && isCand && nextDebate && nextDebate.week - state.week <= 1 ? { week: nextDebate.week, chosen: race.plan?.debate || null, options: Object.entries(DEBATE_STYLE).map(([id, o]) => ({ id, ...o })) } : null,
    convention: open && isCand && race.conventionWeek - state.week <= 3 ? { speech: race.plan?.speech || null, ifOut: race.plan?.ifOut || null, speeches: Object.entries(SPEECH_STYLE).map(([id, o]) => ({ id, ...o })), others: candidates.filter((c) => !c.player).map((c) => ({ id: c.id, name: c.name })) } : null,
  };
  const ballots = (race.ballots || []).map((b) => ({ ballot: b.ballot, results: b.results.map((x) => ({ id: x.id, name: nameOf(state, world, x.id), share: x.share, votes: x.votes ?? Math.round((x.share / 100) * D.total), player: x.id === p.id })), dropped: b.dropped ? nameOf(state, world, b.dropped) : null, to: b.to ? nameOf(state, world, b.to) : null, note: b.note || null }));
  return {
    id: race.id, party: race.party, partyName: state.parties?.[race.party]?.name || PN[race.party], status: race.status, cause: race.cause, openedWeek: race.openedWeek, conventionWeek: race.conventionWeek, weeksLeft: Math.max(0, race.conventionWeek - state.week),
    delegates: D, candidates, debates, events: (race.events || []).slice().reverse().slice(0, 16).map((e) => ({ ...e, name: nameOf(state, world, e.cand) })), ballots, winner: race.winner ? { id: race.winner, name: nameOf(state, world, race.winner), who: whoOf(state, world, race.winner), player: race.winner === p.id } : null, speechNote: race.speechNote || null, mine,
  };
}

export function raceAct(state, world, raceId, act, arg = null) {
  const race = (state.races || []).find((r) => r.id === raceId);
  const p = state.player;
  if (!race || race.status !== 'open') return { ok: false, error: 'That race is over.' };
  const isCand = race.candidates.some((c) => c.id === p.id);
  const plan = (race.plan ||= {});
  if (act === 'debate') { if (!isCand || !DEBATE_STYLE[arg]) return { ok: false, error: 'Only a candidate prepares for the debate.' }; plan.debate = arg; logLive(state, { kind: 'race', private: true, what: `plans to fight the next ${pname(state, race.party)} leadership debate this way: ${DEBATE_STYLE[arg].label.toLowerCase()}` }); return { ok: true, text: `Debate plan: ${DEBATE_STYLE[arg].label.toLowerCase()}.` }; }
  if (act === 'speech') { if (!isCand || !SPEECH_STYLE[arg]) return { ok: false, error: 'Only a candidate speaks to the convention.' }; plan.speech = arg; logLive(state, { kind: 'race', private: true, what: `plans this speech to the ${pname(state, race.party)} convention: ${SPEECH_STYLE[arg].label.toLowerCase()}` }); return { ok: true, text: `Convention speech: ${SPEECH_STYLE[arg].label.toLowerCase()}.` }; }
  if (act === 'ifout') { if (!isCand || !race.candidates.some((c) => c.id === arg && c.id !== p.id)) return { ok: false, error: 'Choose one of the other candidates.' }; plan.ifOut = arg; return { ok: true, text: `If you are dropped from the ballot, you will walk to ${nameOf(state, world, arg)}.` }; }
  const def = RACE_ACTS[act];
  if (!def) return { ok: false, error: 'Not possible.' };
  if (state.phase !== 'open') return { ok: false, error: 'The turn is done. Go on to the next turn first.' };
  if (race.acts?.[state.week]) return { ok: false, error: 'You have done your work on the race this week. More next week.' };
  const endorsed = race.endorsements?.[p.id];
  if ((def.cand && !isCand) || (def.backer && (!endorsed || race.party !== p.party || isCand)) || (def.press && posOf(state) !== 'media')) return { ok: false, error: 'That is not open to you in this race.' };
  const rng = rngFor(state, 'race-act', race.id, act);
  const me = race.candidates.find((c) => c.id === (def.backer ? endorsed : p.id));
  let fx = [], text = '', gain = 0;
  // batch 7: the week is told from the race itself: the candidate, the places, the delegates, how it went, who wrote it up
  const cname = me ? nameOf(state, world, me.id) : 'your candidate';
  const rival = race.candidates.filter((c) => c.id !== me?.id).sort((a, b) => b.support - a.support)[0];
  const rname = rival ? nameOf(state, world, rival.id) : 'the front-runner';
  const reps = Object.values(world.npcs || {}).filter((n) => n.kind === 'reporter').sort((a, b) => a.id.localeCompare(b.id));
  const rep = reps.length ? reps[rng.int(0, reps.length - 1)] : null;
  const scribe = rep ? `${rep.name} of ${world.outletById?.[rep.outletId || rep.outlet]?.name || 'the Gallery'}` : 'the Canadian Press';
  const city = rng.pick(CITIES), city2 = rng.pick(CITIES.filter((c) => c !== city));
  const good = (g, hi) => g >= hi;
  if (act === 'phones') {
    gain = 0.8 + attr(state, 'organization') / 5 + rng.normal(0, 0.4); fx = [['stress', 1.5]];
    const yes = Math.max(3, Math.round(gain * 8 + rng.int(0, 4)));
    text = good(gain, 1.6) ? rng.pick([`Four days on the telephone. ${yes} riding presidents say yes, and two of them were counted for ${rname} last week.`, `${yes} delegates committed from the lists, most of them in ${city}. ${rname}'s people noticed by Thursday.`, `The calls went better than anyone hoped: ${yes} committed, and the president in ${city} offered to work the phones for you.`])
      : rng.pick([`Four days on the telephone. ${yes} say yes; a dozen more say "we'll see", which is not no.`, `${yes} delegates from the lists, and a long call with a president in ${city} who wanted to talk about ${rname}.`, `Slow going: ${yes} committed, and three who had promised last month now want to meet ${rname} first.`]);
  }
  if (act === 'tour') {
    gain = 0.6 + attr(state, 'retail') / 5 + rng.normal(0, 0.6); fx = [['stress', 2.5], ['profile', 0.5]];
    const crowd = rng.int(8, 45) * 10;
    text = good(gain, 1.5) ? rng.pick([`Three provinces in five days. ${crowd} in a church basement in ${city}, more than came out for ${rname}; ${scribe} wrote it up.`, `From ${city} to ${city2} by car. The halls were full, and ${scribe} called it the best week of the campaign.`, `${crowd} at the Legion in ${city} on a Tuesday night. ${scribe} was there and counted the chairs.`])
      : rng.pick([`Three provinces in five days. ${crowd} in ${city}, fewer in ${city2}, and a flat tire outside both.`, `The hall in ${city} was half empty; ${scribe} said so. ${city2} was better.`, `A long week on the road from ${city} to ${city2}. Polite crowds, and the questions were all about ${rname}.`]);
  }
  if (act === 'paper') {
    gain = 0.3 + attr(state, 'policy') / 6 + rng.normal(0, 0.3); fx = [['profile', 0.6], ['press', 0.5], ['stress', 1]];
    text = good(gain, 0.9) ? rng.pick([`The paper gets a respectful editorial and a quarrel with ${rname}'s camp, which is the better of the two.`, `${scribe} gave the paper a column and called it the only costed idea in the race.`, `Three editorial boards read it. Two liked it, and ${rname} borrowed a page by Friday.`])
      : rng.pick([`The paper landed on a busy news day. ${scribe} gave it four paragraphs.`, `${rname}'s people called the paper "a thesis looking for a party"; ${scribe} printed the line.`, `The paper reads well and was read by few. The delegates in ${city} asked about something else.`]);
  }
  if (act === 'organize') {
    gain = 0.5 + attr(state, 'organization') / 8; fx = [['partyBase', 0.6], ['stress', 1]];
    const n = Math.round(gain * 10 + rng.int(2, 9));
    text = rng.pick([`You deliver ${n} committed delegates to ${cname}'s campaign, most of them from ${city}. They know who brought them.`, `A list of ${n} delegates to ${cname}'s organisers, signed and checked. ${rname}'s people had been calling the same names.`, `${n} delegates from ${city} and ${city2}, delivered to ${cname}. The campaign chairman rang to say thank you.`]);
  }
  if (act === 'cover') {
    fx = [['press', 0.8], ['profile', 0.4]];
    text = rng.pick([`Your piece on the race runs with a photograph from ${city}. Two campaigns call to complain, which means it was read.`, `Your piece on ${rname}'s week runs on page three. ${cname === 'your candidate' ? 'The other camps' : 'Every camp'} wants a correction; none is owed.`, `You file from ${city}: the crowds, the money, and a delegate who has changed sides twice. The desk runs every word.`, `A long piece on the delegate count, from ${city} and ${city2}. The campaign managers read it before breakfast.`]);
  }
  if (me && gain) me.support = Math.max(1, me.support + gain);
  (race.acts ||= {})[state.week] = act;
  (race.events ||= []).push({ week: state.week, kind: 'you', cand: me?.id || null, text: `You: ${lowerKeep(def.label)}.` });
  (race.actLog ||= []).push({ week: state.week, act, text, reporter: rep && text.includes(rep.name) ? rep.id : null, outlet: rep && text.includes(rep.name) ? rep.outletId || rep.outlet || null : null });
  logLive(state, { kind: 'race', what: { phones: `spent the week on the telephone to riding presidents, working the delegate lists for the ${pname(state, race.party)} leadership`, tour: `took the ${pname(state, race.party)} leadership campaign on the road, three provinces in five days`, paper: `released a policy paper in the ${pname(state, race.party)} leadership race`, organize: `organized delegates for ${nameOf(state, world, endorsed)} in the ${pname(state, race.party)} leadership race`, cover: `filed from the ${pname(state, race.party)} leadership trail` }[act], how: text });
  return { ok: true, text, effects: apply(state, fx, 'The leadership race'), gain: round(gain, 1) };
}

/** The convention speech and the player's part in it: called by continuity's convention before the first ballot. */
export function conventionSpeech(state, world, race, alive) {
  const p = state.player, me = alive.find((c) => c.id === p.id);
  if (!me) return;
  const style = race.plan?.speech || 'policy';
  const rng = rngFor(state, 'convention-speech', race.id);
  let mult = 1, note = '';
  if (style === 'barn') { const good = attr(state, 'oratory') + rng.normal(0, 2.2) >= 5.5; mult = good ? 1.22 : 0.9; note = good ? 'Your speech brings the hall to its feet; delegates in other candidates\' scarves are seen applauding.' : 'Your speech reaches for the rafters and does not get there. The hall is polite.'; }
  else if (style === 'unity') { me.second = (me.second || 0) + 0.3; note = 'Your speech praises every rival by name. Their delegates notice.'; }
  else { mult = 1.05 + (attr(state, 'policy') - 5) * 0.01; note = 'A governing speech: serious, costed, and applauded in the right places.'; }
  me.support *= mult;
  race.speechNote = note;
  logLive(state, { kind: 'race', won: mult > 1.1 ? true : mult < 1 ? false : null, what: `spoke to the ${pname(state, race.party)} leadership convention before the first ballot`, how: note.replace(/\bYour speech\b/g, 'The speech') });
}

// ================================================================================================ the campaign
const DEBATE_PLAN = { attack: { label: 'Put the Prime Minister on trial', preview: 'Biggest swing either way (Oratory). If it lands, it is the campaign.' }, statesman: { label: 'Look like a Prime Minister', preview: 'A sure, modest gain (Media). No knockout, no disaster.' }, kitchen: { label: 'Talk past them to the kitchen table', preview: 'Plain talk on prices and jobs (Retail). Plays better at home than with the pundits.' } };
const TOUR_REGIONS = { Atlantic: 'Halifax', Quebec: 'Montreal', Ontario: 'Toronto', Prairies: 'Winnipeg', BC: 'Vancouver' };

export function campaignScene(state, world) {
  if (!state.flags?.campaign || !state.electionDue) return null;
  const due = state.electionDue, C = state.campaign || { events: [], push: {}, quality: {} };
  const p = state.player, pos = posOf(state);
  const parties = partyIds(state, { includeOther: false }).filter((k) => (state.parties[k].seats || 0) > 0 || state.parties[k].leaderId);
  const left = due.week - state.week;
  const avg = state.polls?.latest?.avg || state.polls?.opinion || {};
  const leaders = parties.map((k) => ({ party: k, partyName: pname(state, k), who: whoOf(state, world, state.parties[k]?.leaderId), name: nameOf(state, world, state.parties[k]?.leaderId) || `the ${pname(state, k)} leader`, momentum: round(C.quality?.[k] || 0, 1), poll: round(avg[k] || 0, 1), player: state.parties[k]?.leaderId === p.id }));
  const tour = [];
  for (let w = state.week; w >= Math.max(due.calledWeek ?? state.week, state.week - 2); w--) {
    for (const l of leaders) { const r = rngFrom(state.seed, 'tour', w, l.party); const own = l.player && C.playerTour?.[w]; tour.push({ week: w, party: l.party, name: l.name, city: own ? TOUR_REGIONS[own] : r.pick(CITIES), what: r.pick(TOUR_LINES), crowd: r.int(2, 40) * 100, player: l.player }); }
  }
  const dEv = (C.events || []).find((e) => e.id === 'debate');
  const iLead = state.parties[p.party]?.leaderId === p.id && pos !== 'media';
  let debate = { weeksAway: left - 3, state: dEv ? 'done' : left === 3 ? 'tonight' : left > 3 ? 'ahead' : 'none' };
  if (dEv) {
    const order = Object.entries(dEv.effects).sort((a, b) => b[1] - a[1]).map(([k]) => k);
    // the rounds are written once, from the campaign's own issues and figures, and kept with the campaign
    //   (the game master's own lines for the night are used where it wrote them: turn.js keepSceneLines)
    const C0 = state.campaign;
    if (C0 && (!C0.debateScript || C0.debateScript.week !== dEv.week)) {
      const issues = (world.issues || []).filter((i2) => (i2.liveWeek || 1) <= dEv.week && (!i2.untilWeek || i2.untilWeek >= dEv.week)).map((i2) => i2.id);
      C0.debateScript = { week: dEv.week, rounds: composeDebate(state, world, rngFrom(state.seed, 'debate-words', dEv.week), { leaders: leaders.map((l) => ({ party: l.party, name: l.name, player: l.player })), effects: dEv.effects, issues, style: dEv.playerStyle || null, partyAdj: (k) => ({ PC: 'Conservative', LIB: 'Liberal', NDP: 'New Democrat', SC: 'Créditiste' }[k] || pname(state, k)) }) };
    }
    const gmL = live(state).gmLines || {};
    const rounds = (C0?.debateScript?.rounds || []).map((R, ri) => ({ topic: R.topic, lines: R.lines.map((x) => { const l = leaders.find((y) => y.party === x.party) || {}; const g = gmL[`deb-${dEv.week}-${ri}-${x.party}`]; return { party: x.party, name: l.name, who: l.who, player: !!l.player, text: g?.text || x.text, best: x.best, gm: !!g }; }) }));
    debate = { ...debate, week: dEv.week, rounds, order, winner: leaders.find((l) => l.party === order[0]) || null, effects: Object.fromEntries(Object.entries(dEv.effects).map(([k, v]) => [k, round(v * 0.5, 1)])), verdict: dEv.text, style: dEv.playerStyle || null };
  }
  const mine = { role: pos === 'media' ? 'press' : iLead ? 'leader' : 'party', spun: !!C.spun };
  if (iLead && left > 0) mine.tour = { chosen: C.playerTour?.[state.week] || null, options: Object.entries(TOUR_REGIONS).map(([id, city]) => ({ id, label: `${id === 'BC' ? 'British Columbia' : id}: ${city} and beyond`, preview: `A week of rallies and main streets in ${id === 'BC' ? 'British Columbia' : id === 'Prairies' ? 'the Prairies' : id === 'Atlantic' ? 'Atlantic Canada' : id} (Retail). The national news follows the leader.` })) };
  if (iLead && !dEv && left >= 3) mine.plan = { chosen: C.playerDebate || null, options: Object.entries(DEBATE_PLAN).map(([id, o]) => ({ id, ...o })) };
  if (dEv && !C.spun) mine.after = pos === 'media'
    ? [{ id: 'verdict', label: 'File your verdict on the debate', preview: 'Your call on who won, on the front page by morning. Your desk and your readers notice.' }]
    : [{ id: 'spin', label: 'Work the spin room for your leader', preview: 'Tell every reporter who will listen that your leader won (Media). A little help for the party nationally.' }, { id: 'phones', label: 'Hit the phones in the riding instead', preview: 'Call undecided voters while the debate is fresh. A little help at home.' }];
  return { weeksLeft: left, pollingWeek: due.week, cause: due.cause, leaders, tour, debate, mine, push: round(C.push?.[p.party] || 0, 2), calendar: (C.events || []).map((e) => ({ id: e.id, week: e.week, text: e.text })) };
}

export function campaignAct(state, world, act, arg = null) {
  const sc = campaignScene(state, world);
  if (!sc) return { ok: false, error: 'No campaign is under way.' };
  const C = (state.campaign ||= { week0: state.week, events: [], push: {}, quality: {} });
  if (act === 'plan') { if (!sc.mine.plan || !DEBATE_PLAN[arg]) return { ok: false, error: 'Only a party leader plans for the debate, and only before it.' }; C.playerDebate = arg; logLive(state, { kind: 'campaign', private: true, what: `plans to fight the televised leaders' debate this way: ${DEBATE_PLAN[arg].label.toLowerCase()}` }); return { ok: true, text: `Debate plan: ${DEBATE_PLAN[arg].label.toLowerCase()}.` }; }
  if (act === 'tour') {
    if (!sc.mine.tour || !TOUR_REGIONS[arg]) return { ok: false, error: 'Only a party leader sets the tour.' };
    if (state.phase !== 'open') return { ok: false, error: 'The turn is done. Go on to the next turn first.' };
    if (sc.mine.tour.chosen) return { ok: false, error: 'The tour is booked for this week.' };
    (C.playerTour ||= {})[state.week] = arg;
    const good = attr(state, 'retail') + rngFor(state, 'leader-tour', arg).normal(0, 2) >= 5;
    const d = campaignPush(state, good ? 0.2 : 0.08);
    logLive(state, { kind: 'campaign', won: good, topic: TOUR_REGIONS[arg], what: `took the leader's tour to ${TOUR_REGIONS[arg]} and ${arg === 'BC' ? 'British Columbia' : arg === 'Prairies' ? 'the Prairies' : arg === 'Atlantic' ? 'Atlantic Canada' : arg} for a week of rallies and main streets`, how: good ? `${TOUR_REGIONS[arg]} turned out, and the pictures led the newscasts.` : 'The crowds were polite, the bus was late twice, and the story was the schedule.' });
    return { ok: true, text: good ? `${TOUR_REGIONS[arg]} turns out. The pictures lead the newscasts, and the local candidates want you back.` : `${TOUR_REGIONS[arg]} is polite. The bus is late twice and the story is the schedule.`, effects: [...apply(state, [['stress', 2], ['profile', good ? 0.8 : 0.2]], 'The leader\'s tour'), { label: 'Party, nationally', amount: round(d, 2) }] };
  }
  if (!sc.mine.after?.some((a) => a.id === act)) return { ok: false, error: C.spun ? 'You have done your part on debate night.' : 'Not possible now.' };
  C.spun = true;
  const rng = rngFor(state, 'debate-after', act);
  logLive(state, { kind: 'campaign', what: act === 'verdict' ? `filed a signed verdict on the leaders' debate: ${sc.debate.winner?.name || 'no one'} won it` : act === 'spin' ? 'worked the spin room for the leader after the televised debate' : 'spent debate night on the telephone to undecided voters in the riding' });
  if (act === 'verdict') return { ok: true, text: `Your verdict runs under your name: ${sc.debate.winner?.name || 'no one'} won it. The other campaigns will not forget you said so.`, effects: apply(state, [['press', 1], ['profile', 0.6]], 'Debate night') };
  if (act === 'spin') { const good = attr(state, 'media') + rng.normal(0, 2) >= 5; const d = campaignPush(state, good ? 0.15 : 0.05); return { ok: true, text: good ? 'Two of your lines make the late news. The war room sends a note of thanks.' : 'The reporters have heard it all tonight. You are one voice in a loud room.', effects: [...apply(state, [['profile', good ? 0.6 : 0.2], ['leader.loyalty', 0.8]], 'Debate night'), { label: 'Party, nationally', amount: round(d, 2) }] }; }
  return { ok: true, text: 'Forty calls before eleven. Most watched; a few changed their minds, and say so.', effects: apply(state, [['local', 1.2]], 'Debate night') };
}

// ================================================================================================ the nomination
const NOM_ACTS = {
  sell: { label: 'Sell memberships', preview: 'New members vote for whoever signed them up (Organization, Retail). The surest way to win a nomination.' },
  executive: { label: 'Work the riding executive', preview: 'Bring the people who run the association over to you (Backroom). Sways existing members.' },
  endorse: { label: 'Line up a local endorsement', preview: 'A mayor, a reeve, a past president. Sways some members and helps you in the riding.' },
  forum: { label: 'Challenge the member to a members\' forum', preview: 'Debate the incumbent in front of the association (Oratory). It can swing members either way.' },
};
const NOM_SPEECH = { record: { label: 'Run against the member\'s record', preview: 'Risky (Oratory): it can turn the hall or turn it against you.' }, future: { label: 'A speech about the next election', preview: 'Safe: a few undecided members come over.' }, local: { label: 'Speak as the neighbour they know', preview: 'Counts for more the better the riding knows you (Riding).' } };

/** The contest record, set up the first time it is looked at; null when the player has no nomination fight. */
function nomination(state, world) {
  const p = state.player, c = p.contest;
  if (posOf(state) !== 'candidate' || !c || c.kind !== 'nomination' || p.ridingDeferred) return null;
  // the seat has changed hands since: there is no member of your own party to unseat, only an opponent to beat
  const holder = state.ridings[c.ridingId || p.ridingId]?.mp;
  // (an open nomination, against a party colleague who ran here before, goes on whoever holds the seat)
  if (!c.open && holder && holder !== p.id && partyOf(state, world, holder) !== p.party) { p.contest = { kind: 'general', ridingId: c.ridingId || p.ridingId, incumbentNpcId: holder }; return null; }
  if (c.meetingWeek == null) {
    c.ridingId ||= p.ridingId;
    c.openedWeek = state.week; c.meetingWeek = state.week + 6 + rngFrom(state.seed, 'nom-date', c.ridingId, state.week).int(0, 3);
    c.signed = 0; c.sway = 0; c.acts = {};
  }
  c.acts ||= {}; c.signed ??= 0; c.sway ??= 0;
  return c;
}
function nomRival(state, world, c) {
  const cur = state.ridings[c.ridingId]?.mp;
  const sitting = cur && cur !== state.player.id && partyOf(state, world, cur) === state.player.party ? cur : null;
  if (sitting) return { id: sitting, name: nameOf(state, world, sitting), sitting: true, hold: clamp(0.62 + ((statsOf(state, world, sitting).profile || 20) - 30) / 300, 0.5, 0.75) };
  // no sitting member: the rival is the party's standing candidate in the riding, a named person who persists
  const id = meetCandidate(state, world, c.ridingId, state.player.party);
  return { id: id && id !== state.player.id ? id : null, name: nameOf(state, world, id) || candName(state, world, c.ridingId, state.player.party), sitting: false, hold: 0.5 };
}
function nomCount(state, world, c, { final = false } = {}) {
  const p = state.player;
  const M = p.association?.members || 900;
  const rv = nomRival(state, world, c);
  const persuade = clamp(1 - rv.hold - 0.12 + (p.meters.local - 50) / 200 + (c.sway || 0) / 100 + ((p.meters.partyBase || 25) - 25) / 400, 0.05, 0.7);
  const rng = rngFrom(state.seed, 'nom-count', c.ridingId, c.meetingWeek);
  const theirsNew = 140 + rng.int(0, 160);
  let mine = M * 0.45 * persuade + (c.signed || 0) * 0.75;
  let theirs = M * 0.45 * (1 - persuade) + theirsNew * 0.7;
  let note = null;
  if (final) {
    const sp = c.speech || 'future';
    if (sp === 'record') { const good = attr(state, 'oratory') + rng.normal(0, 2.2) >= 5.5; mine += good ? 45 : -25; theirs += good ? -30 : 10; note = good ? 'Your speech on the member\'s record turns heads in the hall; some of the member\'s own people stop clapping for the reply.' : 'The hall does not like hearing its member attacked. The reply gets the bigger hand.'; }
    else if (sp === 'local') { const d = Math.round((p.meters.local - 45) / 1.5); mine += d; note = d > 5 ? 'You speak without notes about streets and names. The hall knows you.' : 'You speak as a neighbour, but too few in the hall know you yet.'; }
    else { mine += 18; note = 'You speak about winning the next election. Polite, warm applause.'; }
    mine += rng.normal(0, 12); theirs += rng.normal(0, 12);
  }
  return { mine: Math.max(0, Math.round(mine)), theirs: Math.max(0, Math.round(theirs)), members: M, rival: rv, note };
}

export function nominationScene(state, world) {
  const p = state.player, c0 = p.contest;
  if (posOf(state) !== 'candidate' || !c0) return null;
  const R = world.ridingById[c0.ridingId || p.ridingId];
  if (c0.kind === 'lost' && c0.election) return { kind: 'beaten', election: c0.election, riding: R?.name, result: c0.result || null, options: afterLossOptions(state, world) };
  if (c0.kind === 'lost') return { kind: 'lost', riding: R?.name, result: c0.result, canAgain: (state.lastElectionWeek ?? -1) > (c0.heldWeek ?? 0), options: true };
  if (c0.kind === 'by') return null;
  // never 'acclaimed' for a seat another party holds after beating the player: the candidate stayed on to fight it again
  if (c0.stayed) return p.ridingDeferred ? null : { kind: 'stayed', riding: R?.name, against: c0.againstParty || null, holder: nameOf(state, world, state.ridings?.[c0.ridingId || p.ridingId]?.mp) };
  if (c0.kind !== 'nomination') return p.ridingDeferred ? null : { kind: c0.nominated ? 'won' : 'acclaimed', riding: R?.name, result: c0.result || null, against: c0.againstParty || R?.winner1979 || null };
  const c = nomination(state, world);
  if (!c) return null;
  const est = nomCount(state, world, c);
  const used = c.acts?.[state.week] || 0;
  const left = c.meetingWeek - state.week;
  return {
    kind: 'contest', riding: R?.name, prov: R?.prov, meetingWeek: c.meetingWeek, weeksLeft: Math.max(0, left), tonight: left <= 0,
    rival: { ...est.rival, who: est.rival.id ? whoOf(state, world, est.rival.id) : null }, members: est.members, signed: c.signed || 0, sway: round(c.sway || 0, 1),
    estimate: { mine: Math.round(est.mine / 10) * 10, theirs: Math.round(est.theirs / 10) * 10 },
    actsLeft: Math.max(0, 2 - used), actions: Object.entries(NOM_ACTS).map(([id, a]) => ({ id, ...a })), log: (c.log || []).slice(-6).reverse(),
    speech: c.speech || null, speeches: Object.entries(NOM_SPEECH).map(([id, o]) => ({ id, ...o })),
  };
}

export function nominationAct(state, world, act, arg = null) {
  const p = state.player;
  if (p.contest?.kind === 'lost' && p.contest.election) return afterLoss(state, world, act);
  if (act === 'another') { if (!['lost', 'nomination'].includes(p.contest?.kind)) return { ok: false, error: 'Not possible.' }; p.ridingDeferred = true; p.contest = null; return { ok: true, text: 'You are looking for another riding. Choose one from your office when you are ready.' }; }
  if (act === 'again') { if (p.contest?.kind !== 'lost') return { ok: false, error: 'Not possible.' }; p.contest = { kind: 'nomination', incumbentNpcId: state.ridings[p.contest.ridingId]?.mp || null, ridingId: p.contest.ridingId }; nomination(state, world); return { ok: true, text: 'You are a candidate for the nomination again.' }; }
  const c = nomination(state, world);
  if (!c) return { ok: false, error: 'You have no nomination to fight.' };
  if (act === 'speech') { if (!NOM_SPEECH[arg]) return { ok: false, error: 'Not one of the speeches.' }; c.speech = arg; logLive(state, { kind: 'nomination', private: true, what: `plans this speech for the nomination meeting: ${NOM_SPEECH[arg].label.toLowerCase()}` }); return { ok: true, text: `On the night: ${NOM_SPEECH[arg].label.toLowerCase()}.` }; }
  if (!NOM_ACTS[act]) return { ok: false, error: 'Not possible.' };
  if (state.phase !== 'open') return { ok: false, error: 'The turn is done. Go on to the next turn first.' };
  if ((c.acts[state.week] || 0) >= 2) return { ok: false, error: 'Two pushes a week is all one candidate and a card table can manage. More next week.' };
  const rng = rngFor(state, 'nom-act', act, c.acts[state.week] || 0);
  let text = '', fx = [['stress', 1.2]];
  if (act === 'sell') { const n = Math.max(10, Math.round((50 + attr(state, 'organization') * 8 + attr(state, 'retail') * 4 + rng.normal(0, 12)) * Math.max(0.25, 1 - (c.signed || 0) / 1600))); c.signed = (c.signed || 0) + n; text = `${n} new members signed, two dollars each, at kitchen tables and the back of the hockey rink.`; }
  if (act === 'executive') { const d = 4 + attr(state, 'backroom') / 2 + rng.normal(0, 1); c.sway = (c.sway || 0) + d; text = 'Coffee with the association president, then the treasurer, then the youth chair. Two of them will say so in public.'; }
  if (act === 'endorse') { const d = 3 + rng.normal(0, 1); c.sway = (c.sway || 0) + d; fx.push(['local', 0.8]); text = 'A former reeve agrees to nominate you from the floor. In a riding association, that is a headline.'; }
  if (act === 'forum') { const good = attr(state, 'oratory') + rng.normal(0, 2.2) >= 5.5; c.sway = (c.sway || 0) + (good ? 7 : -4); fx.push(['profile', good ? 0.5 : -0.2]); text = good ? 'The forum goes your way: the member reads a speech; you answer questions. People stay to talk to you afterwards.' : 'The member has done this for years and it shows. You win no one tonight.'; }
  c.acts[state.week] = (c.acts[state.week] || 0) + 1;
  (c.log ||= []).push({ week: state.week, text });
  { const R0 = world.ridingById[c.ridingId]?.name || 'the riding'; logLive(state, { kind: 'nomination', what: { sell: `sold party memberships in ${R0} for the nomination fight`, executive: `worked the ${R0} riding executive for the nomination`, endorse: `lined up a local endorsement for the nomination in ${R0}`, forum: `debated the incumbent at a members' forum in ${R0}` }[act], how: text }); }
  return { ok: true, text, effects: apply(state, fx, 'The nomination') };
}

/** Called each week from continuity: the nomination meeting is held on its date (or before a general election). */
export function tickNomination(state, world) {
  const c = nomination(state, world);
  if (!c) return [];
  if (state.electionDue && c.meetingWeek >= state.electionDue.week - 1) c.meetingWeek = Math.min(c.meetingWeek, Math.max(state.week, state.electionDue.week - 2));
  if (state.week < c.meetingWeek) return [];
  const p = state.player, R = world.ridingById[c.ridingId];
  const n = nomCount(state, world, c, { final: true });
  const won = n.mine > n.theirs;
  const result = { mine: n.mine, theirs: n.theirs, won, rival: n.rival.name, sitting: n.rival.sitting, note: n.note, week: state.week, signed: c.signed || 0 };
  // an open nomination: the beaten rival steps back to the bench (still a person, with the loss on the record); a
  // rival who wins keeps the nomination and will be on the ballot
  if (!n.rival.sitting) { if (won) yieldTo(state, world, c.ridingId, p.party, { lostNomination: true }); else { const e = entryOf(state, world, c.ridingId, p.party, { create: false }); if (e) (e.runs ||= []).push([state.week, 'n', 0, 1]); } }
  if (won) {
    p.contest = { kind: 'general', ridingId: c.ridingId, nominated: true, beat: n.rival.id, result, heldWeek: state.week, from: c.from || null };
    try { onNominationDay(state, world); } catch { /* the old office has no formalities */ }
    apply(state, [['profile', n.rival.sitting ? 3 : 1.5], ['local', 4], ['whip', n.rival.sitting ? -3 : 0]], 'Won the nomination');
  } else {
    p.contest = { kind: 'lost', ridingId: c.ridingId, result, heldWeek: state.week, from: c.from || null };
    apply(state, [['caucus', n.rival.sitting ? -2 : 0], ['stress', 4]], 'Lost the nomination');
  }
  state.log.push({ week: state.week, type: 'nomination', won, mine: n.mine, theirs: n.theirs });
  logLive(state, { kind: 'nomination', won, vs: n.rival.name, what: `${won ? 'won' : 'lost'} the ${pname(state, p.party)} nomination meeting in ${R.name}, ${won ? n.mine : n.theirs} votes to ${won ? n.theirs : n.mine}, against ${n.rival.name}${n.rival.sitting ? ', the sitting member' : ''}`, how: n.note ? n.note.replace(/\bYour speech\b/g, 'The speech').replace(/\bYou speak\b/g, 'The challenger spoke').replace(/\byou\b/g, 'the challenger') : null });
  const text = won ? `${p.name} wins the ${pname(state, p.party)} nomination in ${R.name}, ${n.mine} votes to ${n.theirs}${n.rival.sitting ? `, unseating the sitting member, ${n.rival.name}` : ''}.` : `${n.rival.name} holds off ${p.name} for the ${pname(state, p.party)} nomination in ${R.name}, ${n.theirs} votes to ${n.mine}.`;
  return [{ text, result }];
}
/** Whether the player is on the ballot in their riding at a general election. */
export const playerRuns = (state) => { const p = state.player; return p.position === 'candidate' && !!p.ridingId && !p.ridingDeferred && p.contest?.kind !== 'lost'; };

// ================================================================================================ a seat for a leader
// A party leader (or Prime Minister) without a seat can only direct the House from the gallery. The way in is the
// one real leaders have used: a colleague in a safe seat steps aside, a by-election is called at once, and the leader
// fights it. It costs something (a favour owed, grumbling in caucus and in the party, a seat put at risk) and the
// campaign is real: the leader can lose.
const SEAT_ACTS = {
  canvass: { label: 'Knock on doors yourself', preview: 'A leader on a doorstep is news in a riding (Retail). Steady votes, a tired leader.' },
  rally: { label: 'Bring the front bench in for a rally', preview: 'The party\'s best-known names on one stage (Oratory). The national press covers it; so do your opponents.' },
  machine: { label: 'Work the departing member\'s organization', preview: 'The poll captains who won this seat before (Organization, Backroom). They decide whether their people turn out for a stranger.' },
  local: { label: 'Make it about the riding, not about you', preview: 'A parachuted candidate has to learn the place: the plant, the hospital, the rink (Riding standing).' },
};
const leadsParty = (state) => { const p = state.player; return posOf(state) !== 'media' && (state.parties[p.party]?.leaderId === p.id || state.government?.pm === p.id); };
const seatBe = (state) => Object.values(state.house?.byElections || {}).find((b) => b.leaderSeat && b.playerCandidate && b.status === 'called') || null;
function seatWilling(state, world, id) {
  const p = state.player;
  let rg = 0; try { rg = regard(state, world, id); } catch { rg = 0; }
  const w = 22 + rg / 2 + ((p.meters.caucus || 40) - 50) / 3 - Math.max(0, (statsOf(state, world, id).profile || 20) - 35) / 2 + rngFrom(state.seed, 'seat-willing', id).int(-12, 12);
  return w >= 12 ? 'willing' : w >= -8 ? 'reluctant' : 'no';
}
/** The safest seats the player's party holds, with the member in each and how they would take the request. */
function seatOptions(state, world) {
  const p = state.player, speaker = world.houseOfficers?.speaker || null;
  const asked = live(state).seat?.refused || [];
  const out = [];
  for (const [rid, r] of Object.entries(state.ridings)) {
    const id = r.mp;
    if (!id || id === p.id || id === speaker || !isActive(state, world, id) || partyOf(state, world, id) !== p.party) continue;
    const R = world.ridingById[rid];
    let odds; try { odds = byElectionOdds(state, world, rid); } catch { continue; }
    const mine = odds.shares[p.party] || 0, other = Math.max(0, ...Object.entries(odds.shares).filter(([k]) => k !== p.party).map(([, v]) => v));
    out.push({ ridingId: rid, name: R.name, prov: R.prov, memberId: id, margin: round((mine - other) * 100, 1), refused: asked.includes(id) });
  }
  out.sort((a, b) => b.margin - a.margin);
  return out.slice(0, 5).map((o) => {
    const will = o.refused ? 'no' : seatWilling(state, world, o.memberId);
    return { ...o, member: whoOf(state, world, o.memberId), memberName: nameOf(state, world, o.memberId), willing: will,
      cost: will === 'willing' ? 'A favour owed, some grumbling in caucus and in the party.' : will === 'reluctant' ? 'A large favour owed, real grumbling in caucus, and the papers will call it patronage.' : 'Will not step aside.',
      preview: `${o.margin >= 0 ? `Your party would hold it by about ${o.margin} points in a by-election held today` : `Your party would lose it by about ${-o.margin} points in a by-election held today`}, before your own campaign.` };
  });
}
export function seatScene(state, world) {
  const p = state.player;
  const be = seatBe(state);
  const S0 = live(state).seat || null;
  const held = Object.values(state.house?.byElections || {}).filter((b) => b.leaderSeat && b.status === 'held' && (b.heldWeek ?? -9) >= state.week - 3).slice(-1)[0] || null;
  const seatless = leadsParty(state) && posOf(state) !== 'mp';
  if (!seatless && !be && !held) return null;
  const base = { leader: leadsParty(state), pm: state.government?.pm === p.id, partyName: pname(state, p.party) };
  if (be) {
    const R = world.ridingById[be.ridingId];
    let odds = null; try { odds = byElectionOdds(state, world, be.ridingId, { extraPts: { [p.party]: playerByPts(state, be) } }); } catch { odds = null; }
    const used = be.acts?.[state.week] || 0;
    const shares = odds ? Object.entries(odds.shares).filter(([, v]) => v >= 0.02).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ party: k, share: round(v * 100, 0), mine: k === p.party })) : [];
    return { ...base, kind: 'campaign', riding: R.name, prov: R.prov, ridingId: be.ridingId, former: nameOf(state, world, be.formerMp), pollingWeek: be.pollingWeek, weeksLeft: Math.max(0, be.pollingWeek - state.week), tonight: be.pollingWeek - state.week <= 0,
      mood: be.mood || 'normal', moodNote: be.mood === 'courtesy' ? 'By old custom the largest rival party is not running a serious campaign against a leader seeking a seat.' : be.mood === 'fight' ? 'The other parties smell blood: they have found a strong local candidate and money to go with it.' : 'The other parties are running their usual by-election campaigns.',
      estimate: shares, push: round(be.push || 0, 1), actsLeft: Math.max(0, 2 - used), actions: Object.entries(SEAT_ACTS).map(([id, a]) => ({ id, ...a })), log: (be.log || []).slice(-6).reverse() };
  }
  if (held && !seatless) { const R = world.ridingById[held.ridingId]; return { ...base, kind: 'won', riding: R.name, margin: round(held.result?.margin ?? 0, 1) }; }
  const lost = held && seatless ? { riding: world.ridingById[held.ridingId].name, winner: held.result?.winner, margin: round(held.result?.margin ?? 0, 1) } : null;
  const called = Object.values(state.house?.byElections || {}).filter((b) => b.status === 'called' && !b.playerCandidate).map((b) => ({ ridingId: b.ridingId, name: world.ridingById[b.ridingId]?.name, pollingWeek: b.pollingWeek }));
  return { ...base, kind: 'ask', lost, askedThisWeek: S0?.askedWeek === state.week, options: state.flags?.campaign ? [] : seatOptions(state, world), called, campaign: !!state.flags?.campaign,
    why: state.flags?.campaign ? 'A general election is on: your seat is the riding you stand in.' : 'You lead the party from outside the House. Until you hold a seat you cannot rise in Question Period, speak in debate or vote: your House leader does it for you.' };
}
export function seatAct(state, world, act, arg = null) {
  const p = state.player, L = live(state);
  if (act === 'ask') {
    const sc = seatScene(state, world);
    if (!sc || sc.kind !== 'ask') return { ok: false, error: 'You have no need of a seat, or a by-election is already under way.' };
    if (state.flags?.campaign) return { ok: false, error: 'Not during a general election.' };
    if (state.phase !== 'open') return { ok: false, error: 'The turn is done. Go on to the next turn first.' };
    const o = sc.options.find((x) => x.ridingId === arg);
    if (!o) return { ok: false, error: 'Not one of the seats on offer.' };
    const S0 = (L.seat ||= { refused: [] });
    if (S0.askedWeek === state.week) return { ok: false, error: 'One such conversation a week is all a caucus will stand. Ask again next week.' };
    S0.askedWeek = state.week;
    const R = world.ridingById[o.ridingId], name = o.memberName;
    if (o.willing === 'no') {
      S0.refused.push(o.memberId);
      const fxn = apply(state, [['caucus', -0.5]], 'Asked a member to give up a seat');
      logLive(state, { kind: 'seat', won: false, private: true, what: `asked ${name} to give up ${R.name} so the leader could enter the House, and was refused` });
      return { ok: true, refused: true, text: `${name} hears you out and says no: ${R.name} was not won to be given away. The conversation will not stay private for long.`, effects: fxn };
    }
    const hard = o.willing === 'reluctant';
    addFavour(state, o.memberId, 'owedByPlayer', hard ? 3 : 2);
    const fx = apply(state, hard ? [['caucus', -3], ['partyBase', -1.5], ['press', -1], ['stress', 4]] : [['caucus', -1.5], ['partyBase', -1], ['stress', 3]], 'A colleague gave up a seat for you');
    // the member resigns; the writ is issued at once
    state.ridings[o.ridingId].mp = null;
    dyn(state, o.memberId).status = 'retired';
    recountSeats(state, world);
    const mr = rngFor(state, 'seat-mood', o.ridingId).next();
    const mood = mr < 0.3 ? 'courtesy' : mr > 0.75 ? 'fight' : 'normal';
    state.house.byElections[o.ridingId] = { ridingId: o.ridingId, vacantWeek: state.week, status: 'called', calledWeek: state.week, pollingWeek: state.week + 5, auto: true, cause: 'resignation', formerMp: o.memberId, playerCandidate: true, leaderSeat: true, mood, push: 0, acts: {}, log: [{ week: state.week, text: `${name} resigns the seat. The writ is issued: polling day in five weeks.` }] };
    p.formerPosition = p.position; p.position = 'candidate'; p.ridingId = o.ridingId; p.ridingDeferred = false; p.contest = { kind: 'by', ridingId: o.ridingId };
    state.log.push({ week: state.week, type: 'leader_seat', ref: o.ridingId, member: o.memberId });
    logLive(state, { kind: 'seat', vs: name, what: `persuaded ${name} to resign ${R.name} so that the leader could seek a seat in the House; a by-election was called for five weeks on`, how: hard ? `${name} went reluctantly, and the caucus and the papers both noticed the price.` : `${name} went willingly; there was grumbling in caucus all the same.` });
    return { ok: true, text: `${name} agrees to step aside${hard ? ', after a long silence and a list of conditions' : ''}. The resignation goes to the Speaker this week and the by-election in ${R.name} is called at once. You are the candidate. ${mood === 'courtesy' ? 'Word comes that your main rivals will not fight it hard.' : mood === 'fight' ? 'The other parties announce a star candidate within the day.' : ''}`.trim(), effects: fx };
  }
  const be = seatBe(state);
  if (!be) return { ok: false, error: 'You have no by-election to fight.' };
  if (!SEAT_ACTS[act]) return { ok: false, error: 'Not possible.' };
  if (state.phase !== 'open') return { ok: false, error: 'The turn is done. Go on to the next turn first.' };
  be.acts ||= {};
  if ((be.acts[state.week] || 0) >= 2) return { ok: false, error: 'Two pushes a week is what one candidate can do and still lead a party. More next week.' };
  const rng = rngFor(state, 'seat-act', act, be.acts[state.week] || 0);
  const R = world.ridingById[be.ridingId];
  let gain = 0, text = '', fx = [['stress', 1.5]], won = null;
  if (act === 'canvass') { gain = 0.35 + attr(state, 'retail') / 12 + rng.normal(0, 0.15); text = `Three polls on foot in ${R.name}. People come to the door to see whether the leader is taller than on television.`; }
  if (act === 'rally') { won = attr(state, 'oratory') + rng.normal(0, 2.2) >= 5.5; gain = won ? 1 : 0.2; fx.push(['profile', won ? 0.6 : 0.1], ['press', won ? 0.5 : -0.2]); text = won ? `The hall in ${R.name} is full and loud, with half the front bench on the stage. The national newscasts carry it.` : `The front bench comes; the hall is two-thirds full. The story is the empty chairs.`; }
  if (act === 'machine') { gain = 0.3 + (attr(state, 'organization') + attr(state, 'backroom')) / 24 + rng.normal(0, 0.15); fx.push(['caucus', 0.2]); text = `An evening with the poll captains who elected ${nameOf(state, world, be.formerMp) || 'the last member'}. Most of them will work for you; two of them want it understood that they are doing it for the party.`; }
  if (act === 'local') { gain = 0.4 + rng.normal(0, 0.1); fx.push(['local', 2]); text = `You spend two days learning ${R.name}: the plant manager, the hospital board, the rink. The weekly runs a photograph and, for once, no editorial about parachutes.`; }
  gain = Math.max(0.05, gain);
  be.push = round(Math.min(6, (be.push || 0) + gain), 2);
  be.acts[state.week] = (be.acts[state.week] || 0) + 1;
  (be.log ||= []).push({ week: state.week, text });
  logLive(state, { kind: 'seat', won, what: { canvass: `went door to door in ${R.name} as the by-election candidate`, rally: `brought the front bench to a rally in ${R.name} for the by-election`, machine: `worked the local organization in ${R.name} for the by-election`, local: `spent two days learning ${R.name} before the by-election` }[act], how: act === 'rally' ? (won ? 'The hall was full and the national newscasts carried it.' : 'The hall was two-thirds full, and the story was the empty chairs.') : null });
  return { ok: true, text, effects: apply(state, fx, 'The by-election'), gain: round(gain, 1) };
}

// ================================================================================================ every by-election
// Every by-election is a live scene (batch 5): the riding, the candidates by name, the estimate, the campaign as it
// goes, and the player's part in it, whatever their position. A seatless partisan can stand; a member or organiser
// works for the party's candidate; the Gallery covers it; anyone can go and watch. Polling night is the full result.
const BY_ACTS = {
  candidate: SEAT_ACTS,
  worker: {
    doors: { label: 'Knock on doors for the candidate', preview: 'A Saturday of polls on foot (Retail). Hours on the by-election and a little standing with the local party.' },
    phones: { label: 'Run the phone bank for a night', preview: 'The lists, the call sheets, the identified vote (Organization). Turn-out on polling day is won here.' },
    stage: { label: 'Speak at the candidate\'s rally', preview: 'Your name on the poster and your voice in the hall (Oratory). The local weekly covers it; the national press might.' },
    money: { label: 'Raise money for the campaign', preview: 'Telephone calls to people who give (Backroom). Pays for the leaflets and the last week of radio.' },
  },
  press: {
    profile: { label: 'File a riding profile', preview: 'The plant, the main street, the coffee shop: what this riding is voting about. Builds your name as a reporter.' },
    interview: { label: 'Interview the front-runner', preview: 'Twenty minutes in the committee room. A quote the others will have to answer.' },
    doors: { label: 'Go door to door with a candidate', preview: 'You see what the voters say when the candidate is on the step. The colour makes the story.' },
  },
  watcher: {
    visit: { label: 'Go and see the campaign', preview: 'An afternoon in the riding: the committee rooms, the all-candidates meeting. You learn how the seat is moving.' },
  },
};
const byRole = (state, world, be) => {
  const p = state.player, pos = posOf(state);
  if (be.playerCandidate) return 'candidate';
  if (pos === 'media') return 'press';
  if (p.party && p.party !== 'OTH' && !sitsOutside(state)) return 'worker';
  return 'watcher';
};
/** A by-election as a scene. `rid` defaults to the first called. Null when there is nothing called or just held there. */
export function byScene(state, world, rid = null) {
  const bes = state.house?.byElections || {};
  const be = rid ? bes[rid] : Object.values(bes).find((b) => b.status === 'called');
  if (!be || !['called', 'held'].includes(be.status)) return null;
  const p = state.player, R = world.ridingById[be.ridingId];
  const base = { ridingId: be.ridingId, riding: R.name, prov: R.prov, region: R.region, cause: be.cause || 'vacancy', former: nameOf(state, world, be.formerMp), formerParty: be.formerParty || (be.formerMp ? partyOf(state, world, be.formerMp) : null), others: Object.values(bes).filter((b) => b.status === 'called' && b.ridingId !== be.ridingId).map((b) => ({ ridingId: b.ridingId, name: world.ridingById[b.ridingId]?.name })) };
  if (be.status === 'held') {
    const idx = (state.elections || []).slice().reverse().findIndex((e) => e.kind === 'by' && e.ridingId === be.ridingId && e.week === be.heldWeek);
    return { ...base, kind: 'held', winner: be.result?.winner || null, mp: nameOf(state, world, be.result?.mp), margin: round(be.result?.margin ?? 0, 1), resultIndex: idx >= 0 ? idx : null, playerCandidate: !!be.playerCandidate, log: (be.log || []).slice(-8).reverse() };
  }
  const role = byRole(state, world, be);
  const mine = role === 'candidate' ? playerByPts(state, be) : Math.min(2, (be.playerHours || 0) * 0.08);
  let odds = null; try { odds = byElectionOdds(state, world, be.ridingId, { extraPts: p.party ? { [p.party]: mine } : {} }); } catch { odds = null; }
  const estimate = odds ? Object.entries(odds.shares).filter(([, v]) => v >= 0.02).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ party: k, share: round(v * 100, 0), mine: k === p.party })) : [];
  const used = be.pacts?.[state.week] || 0;
  const canContest = !['mp', 'senator', 'media'].includes(posOf(state)) && !be.playerCandidate && !!p.party && p.party !== 'OTH' && !sitsOutside(state);
  return { ...base, kind: 'campaign', role, pollingWeek: be.pollingWeek, calledWeek: be.calledWeek, weeksLeft: Math.max(0, be.pollingWeek - state.week), tonight: be.pollingWeek - state.week <= 0,
    candidates: candidatesView(state, world, { rids: [be.ridingId] }), estimate, leader: estimate[0]?.party || null, hours: be.playerHours || 0, push: round(be.push || 0, 1), canContest,
    actsLeft: Math.max(0, 2 - used), actions: Object.entries(BY_ACTS[role]).map(([id, a]) => ({ id, ...a })), log: (be.log || []).slice(-8).reverse() };
}
/** The player's move in a by-election: 'run' (stand), or one of the role's acts (two a week). */
export function byAct(state, world, rid, act) {
  const be = state.house?.byElections?.[rid];
  if (!be || be.status !== 'called') return { ok: false, error: 'No by-election is under way there.' };
  if (state.phase !== 'open') return { ok: false, error: 'The turn is done. Go on to the next turn first.' };
  const R = world.ridingById[rid], p = state.player;
  if (act === 'run' || act === 'run-confirm') { const r = contestByElection(state, world, rid, { confirm: act === 'run-confirm' }); if (r.confirm) return { ok: false, confirm: true, error: r.why }; return r.ok ? { ok: true, text: `You are the ${pname(state, p.party)} candidate in ${R.name}. Polling day is ${be.pollingWeek - state.week} week${be.pollingWeek - state.week === 1 ? '' : 's'} away.` } : { ok: false, error: r.why || 'Not possible.' }; }
  const role = byRole(state, world, be);
  if (!BY_ACTS[role][act]) return { ok: false, error: 'Not something you can do in this campaign.' };
  if (role === 'candidate' && be.leaderSeat) return seatAct(state, world, act);
  be.pacts ||= {};
  if ((be.pacts[state.week] || 0) >= 2) return { ok: false, error: 'Two days in the riding a week is what the rest of your work allows. More next week.' };
  const rng = rngFor(state, 'by-act', rid, act, be.pacts[state.week] || 0);
  const front = Object.entries((() => { try { return byElectionOdds(state, world, rid).shares; } catch { return {}; } })()).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  const theirs = p.party && whoRuns(state, world, rid, p.party, { create: true });
  const cand = theirs?.name || `the ${pname(state, p.party)} candidate`;
  let text = '', fx = [['stress', 1]], hours = 0, gain = 0, won = null;
  if (role === 'candidate') {
    if (act === 'canvass') { gain = 0.35 + attr(state, 'retail') / 12 + rng.normal(0, 0.15); text = `Three polls on foot in ${R.name}. Doors open; most people have heard of you by now, and a few have made up their minds.`; }
    if (act === 'rally') { won = attr(state, 'oratory') + rng.normal(0, 2.2) >= 5.5; gain = won ? 1 : 0.2; fx.push(['profile', won ? 0.5 : 0.1]); text = won ? `The hall in ${R.name} is full, and a minister comes to share the stage. The local paper puts it on the front page.` : 'The rally is thinner than promised; the story is the empty chairs.'; }
    if (act === 'machine') { gain = 0.3 + (attr(state, 'organization') + attr(state, 'backroom')) / 24 + rng.normal(0, 0.15); text = `An evening with the poll captains${be.formerMp ? ` who worked for ${nameOf(state, world, be.formerMp)}` : ''}. Most of them will work for you.`; }
    if (act === 'local') { gain = 0.4 + rng.normal(0, 0.1); fx.push(['local', 2]); text = `Two days learning ${R.name}: the plant, the hospital board, the rink. People notice that you listened.`; }
    be.push = round(Math.min(6, (be.push || 0) + Math.max(0.05, gain)), 2);
  } else if (role === 'worker') {
    if (act === 'doors') { hours = 6; fx.push(['partyBase', 0.3]); text = `A Saturday on foot in ${R.name} with ${cand}: forty doors, three dogs and a man who wants to talk about the post office.`; }
    if (act === 'phones') { hours = 5; fx.push(['caucus', 0.2]); text = `A night at the phone bank. The call sheets come back marked: the identified vote is bigger than the campaign thought.`; }
    if (act === 'stage') { won = attr(state, 'oratory') + rng.normal(0, 2) >= 5; hours = 4; fx.push(['profile', won ? 0.4 : 0.1], ['partyBase', 0.3]); text = won ? `You warm up the hall for ${cand}, and the line that gets the laugh is in the local paper.` : `You speak before ${cand}; the hall is polite, and the local paper spells your name wrong.`; }
    if (act === 'money') { hours = 3; fx.push(['caucus', 0.3]); text = `Twenty telephone calls to people who give. The campaign can afford the last week of radio in ${R.name}.`; }
    be.playerHours = round((be.playerHours || 0) + hours, 1);
    if (theirs?.id) { try { addMemory(state, world, theirs.id, { what: `came to ${R.name} to help in the by-election`, effect: 3, salience: 2 }); } catch { /* a person not yet met */ } }
  } else if (role === 'press') {
    const frId = front ? meetCandidate(state, world, rid, front) : null;
    const fr = frId ? { id: frId, name: nameOf(state, world, frId) } : null;
    if (act === 'profile') { fx.push(['profile', 0.4]); text = `Your profile of ${R.name} runs on the weekend: the plant, the main street, and what the ${R.region === 'Quebec' ? 'parish' : 'Legion'} hall thinks of Ottawa. Two other papers follow it up.`; }
    if (act === 'interview') { fx.push(['profile', 0.5]); text = `${fr?.name || 'The front-runner'} gives you twenty minutes in the committee room and one sentence the other campaigns will have to answer.`; if (fr?.id) { try { addMemory(state, world, fr.id, { what: 'interviewed me during the by-election', effect: 1, salience: 1 }); } catch { /* not yet a person */ } } }
    if (act === 'doors') { fx.push(['profile', 0.3]); text = `You go door to door with a candidate. What the voters say on the step is better than anything said in the committee room.`; }
    (state.continuityWire ||= []).push({ week: state.week, text: `From ${R.name}: ${p.name} reports on the by-election.` });
  } else {
    fx = [['stress', -0.5]];
    text = `An afternoon in ${R.name}: the committee rooms, the lawn signs, an all-candidates meeting in a school gym. ${estimateLine(state, world, rid)}`;
  }
  be.pacts[state.week] = (be.pacts[state.week] || 0) + 1;
  (be.log ||= []).push({ week: state.week, text });
  if (be.log.length > 20) be.log.splice(0, be.log.length - 20);
  logLive(state, { kind: 'seat', won, what: role === 'press' ? `covered the ${R.name} by-election` : role === 'candidate' ? `campaigned in ${R.name} as the by-election candidate` : role === 'worker' ? `worked in the ${R.name} by-election for ${cand}` : `went to watch the ${R.name} by-election` });
  return { ok: true, text, hours, effects: apply(state, fx, `The ${R.name} by-election`) };
}
const estimateLine = (state, world, rid) => {
  try { const o = byElectionOdds(state, world, rid); const top = Object.entries(o.shares).sort((a, b) => b[1] - a[1]); return `The talk in the riding: the ${pname(state, top[0][0])} ahead${top[1] ? `, the ${pname(state, top[1][0])} ${round((top[0][1] - top[1][1]) * 100, 0)} points back` : ''}.`; } catch { return ''; }
};

// ================================================================================================ what is on now
/** Every live event the player can walk into this week, for the House hub and the side panel. */
export function liveNow(state, world, { runsOn = true } = {}) {
  const out = [];
  const p = state.player;
  if (state.ending) return out;
  for (const wk of qpWeeks(state, world, { runsOn })) {
    const done = !!qpDone(state, wk);
    const role = qpRole(state);
    const ahead = wk > state.week;
    out.push({ id: ahead ? 'qp-next' : 'qp', href: ahead ? `#qp/${wk}` : '#qp', label: ahead ? `Question Period next week (${dayLabel(wk, qpDay(state, wk, world))})` : 'Question Period, live', note: done ? 'You have had your turn; read the exchanges again.' : ['press', 'senator', 'gallery'].includes(role) ? 'Watch from the gallery.' : role === 'leader_gallery' ? 'You have no seat: choose the question your House leader will put.' : role === 'pm_gallery' ? 'You have no seat: choose the answer your deputy will give.' : ahead ? 'This turn covers two weeks: take your turn in next week\'s Question Period now.' : 'You are on the floor. Your turn will come.', urgent: !done });
  }
  // party membership: a hearing to attend, an answer from a party, an invitation, a vote both sides want
  try {
    const pv = partyView(state, world);
    if (pv?.hearing && pv.hearing.kind !== 'decided') out.push({ id: 'hearing', href: '#party/hearing', label: `Your ${pv.hearing.room.hearing}`, note: pv.hearing.kind === 'live' ? 'The room is waiting for you. Speak, call your friends, and ask for the decision.' : `Before ${pv.hearing.room.body} in ${pv.hearing.weeksLeft} week${pv.hearing.weeksLeft === 1 ? '' : 's'}: prepare.`, urgent: pv.hearing.kind === 'live' });
    if (pv?.application && ['accepted', 'conditional'].includes(pv.application.status)) out.push({ id: 'application', href: '#party/application', label: `The ${pv.application.nick} have said yes`, note: 'The answer is yours to give: take the seat, or decline.', urgent: true });
    for (const inv of pv?.invitations || []) out.push({ id: `invite-${inv.id}`, href: '#party/invitations', label: `An invitation from ${inv.from}`, note: `To join the ${inv.partyName} party: accept, decline or bargain.`, urgent: true });
    if (pv?.courting && !pv.courting.taken) out.push({ id: 'courting', href: '#party/vote', label: 'Both sides want your vote', note: 'A confidence vote is close and you are free to vote as you like.', urgent: true });
  } catch { /* nothing party-side this week */ }
  let seat = null;
  try { seat = seatScene(state, world); } catch { seat = null; }
  if (seat) out.push({ id: 'seat', href: '#seat', label: seat.kind === 'campaign' ? `Your by-election in ${seat.riding}` : seat.kind === 'won' ? `You hold ${seat.riding}` : 'A seat in the House', note: seat.kind === 'campaign' ? (seat.tonight ? 'Polling day is this week.' : `Polling day in ${seat.weeksLeft} week${seat.weeksLeft === 1 ? '' : 's'}: campaign for it.`) : seat.kind === 'won' ? 'You won the by-election. You can take your place on the floor.' : 'You lead from outside the House. Ask a colleague in a safe seat to step aside.', urgent: seat.kind === 'campaign' ? seat.actsLeft > 0 : seat.kind === 'ask' && !seat.askedThisWeek && !seat.campaign });
  // every by-election under way, and the nights just past
  for (const be of Object.values(state.house?.byElections || {})) {
    const R = world.ridingById[be.ridingId];
    if (be.status === 'called' && !(be.leaderSeat && be.playerCandidate)) { const left = be.pollingWeek - state.week; out.push({ id: `by-${be.ridingId}`, href: `#by/${be.ridingId}`, label: `By-election in ${R.name}`, note: `${left <= 0 ? 'Polling day is this week' : `Polling day in ${left} week${left === 1 ? '' : 's'}`}: ${be.playerCandidate ? 'you are the candidate.' : posOf(state) === 'media' ? 'cover it.' : 'stand, work for your candidate, or go and watch.'}`, urgent: !!be.playerCandidate && !(be.pacts?.[state.week] >= 2) }); }
    else if (be.status === 'held' && (be.heldWeek ?? -9) >= state.week - 1) out.push({ id: `by-${be.ridingId}`, href: `#by/${be.ridingId}`, label: `By-election night in ${R.name}`, note: be.result ? `${pname(state, be.result.winner)} ${be.formerParty && be.formerParty !== be.result.winner ? 'gain' : 'win'} by ${(round(be.result.margin || 0, 1)).toFixed(1)} points.` : 'The result.', urgent: !!be.playerCandidate });
  }
  for (const r of (state.races || []).filter((x) => x.status === 'open' || x.conventionWeek >= state.week - 2)) {
    const left = r.conventionWeek - state.week;
    out.push({ id: r.id, href: `#race/${r.id}`, label: `${pname(state, r.party)} leadership${r.status === 'open' ? '' : ': convention night'}`, note: r.status === 'open' ? (left <= 0 ? 'The convention votes this week.' : `Convention in ${left} week${left === 1 ? '' : 's'}: platforms, delegates, debates.`) : `${nameOf(state, world, r.winner)} won on the ${ordinal(r.ballots.length)} ballot. Watch the ballots.`, urgent: r.party === p.party && r.status === 'open' && !r.acts?.[state.week] && (r.candidates.some((c) => c.id === p.id) || !r.endorsements?.[p.id]) });
  }
  if (state.flags?.campaign && state.electionDue) {
    const left = state.electionDue.week - state.week;
    out.push({ id: 'campaign', href: '#campaign', label: 'The campaign trail', note: left === 3 ? 'The leaders\' debate is this week.' : `${left} week${left === 1 ? '' : 's'} to polling day: the tours and the debate.`, urgent: left === 3 });
  }
  const c = p.contest;
  if (posOf(state) === 'candidate' && c && !p.ridingDeferred && (c.kind === 'nomination' || c.kind === 'lost' || (c.nominated && (c.heldWeek ?? -9) >= state.week - 2))) {
    const R = world.ridingById[c.ridingId || p.ridingId];
    out.push({ id: 'nomination', href: '#nomination', label: c.kind === 'lost' && c.election ? `After ${R?.name || 'the election'}` : `The nomination in ${R?.name || 'your riding'}`, note: c.kind === 'lost' && c.election ? 'You lost the election. Decide what comes next: run again, go home, or go back to your old work.' : c.kind === 'lost' ? 'You lost the vote. Decide what comes next.' : c.kind === 'nomination' ? (c.meetingWeek != null && c.meetingWeek - state.week <= 0 ? 'The meeting is this week.' : 'Sign up members before the meeting.') : 'You won. See the count.', urgent: c.kind !== 'general' });
  }
  // a senator's chamber: the bills at third reading, the government leader's questions, the committee, the letters
  try {
    const sv = senateScene(state, world);
    if (sv) { const open = sv.bills.filter((b) => !b.mine).length; out.push({ id: 'senate', href: '#senate', label: 'The Red Chamber', note: `${sv.sitting ? 'The Senate sits.' : 'The Senate stands adjourned.'} ${open ? `${open} bill${open === 1 ? '' : 's'} at third reading; ` : ''}the committee on ${sv.committee.name} is on ${sv.committee.study}.`, urgent: sv.sitting && (!sv.qp.asked || open > 0) }); }
  } catch { /* no Senate this week */ }
  // a mayor's or provincial member's own election: the campaign weeks and the night after
  try {
    const cv = civicScene(state, world);
    if (cv && cv.kind !== 'ahead') out.push({ id: 'civic', href: '#civic', label: cv.kind === 'night' ? `${cv.title}: the result` : cv.title, note: cv.kind === 'night' ? (cv.result.won ? `You won with ${cv.result.share} per cent.` : `You lost to ${cv.result.rival}.`) : cv.tonight ? 'Polling day is this week.' : `Polling day in ${cv.weeksLeft} week${cv.weeksLeft === 1 ? '' : 's'}: campaign against ${cv.rival}.`, urgent: cv.kind === 'campaign' && cv.actions.some((a) => !a.done) });
  } catch { /* no election of the player's own */ }
  const last = (state.elections || []).slice(-1)[0];
  if (last && last.kind === 'general' && last.week >= state.week - 1) out.push({ id: 'night', href: '#night', label: 'Election night', note: 'Watch the results come in, province by province.', urgent: true });
  // the parties' policy conventions: the bid for the host city, the resolutions book, the three days and the vote
  try { out.push(...conventionNow(state, world)); } catch { /* the list goes on without it */ }
  return out;
}

// ================================================================================================ the record for the game master
/** Where the player's standing scenes are now (a nomination fight, a leadership race, a campaign, a by-election). */
export function liveStatus(state, world) {
  const p = state.player, out = [];
  if (state.ending) return out;
  // party membership: member, suspended, independent; any hearing, application or invitation, and where it stands
  try { out.push(...partyLines(state, world)); } catch { /* no record yet */ }
  const nom = nominationScene(state, world);
  if (nom?.kind === 'contest') out.push(`Nomination fight: ${p.name} is challenging ${nom.rival.name}${nom.rival.sitting ? ', the sitting member,' : ''} for the ${pname(state, p.party)} nomination in ${nom.riding}; the meeting is ${nom.tonight ? 'this week' : `in ${nom.weeksLeft} week${nom.weeksLeft === 1 ? '' : 's'}`}; ${nom.signed} new members signed up; the count is estimated at about ${nom.estimate.mine} for ${p.name} to ${nom.estimate.theirs}.`);
  for (const race of (state.races || []).filter((r) => r.status === 'open')) {
    const tot = race.candidates.reduce((t, c) => t + c.support, 0) || 1;
    const order = race.candidates.slice().sort((a, b) => b.support - a.support);
    const left = Math.max(0, race.conventionWeek - state.week);
    const mine = order.findIndex((c) => c.id === p.id), end = race.endorsements?.[p.id];
    if (mine >= 0) out.push(`Leadership race: ${p.name} is a candidate for the ${pname(state, race.party)} leadership, running ${ordinal(mine + 1)} of ${order.length} at about ${round((order[mine].support / tot) * 100, 0)} per cent of declared support; ${nameOf(state, world, order[mine === 0 ? 1 : 0]?.id) || 'no one'} is the ${mine === 0 ? 'nearest rival' : 'front-runner'}; the convention is ${left ? `in ${left} week${left === 1 ? '' : 's'}` : 'this week'}.`);
    else if (end) { const i2 = order.findIndex((c) => c.id === end); out.push(`Leadership race: ${p.name} has endorsed ${nameOf(state, world, end)} for the ${pname(state, race.party)} leadership (running ${ordinal(i2 + 1)} of ${order.length} at about ${round(((order[i2]?.support || 0) / tot) * 100, 0)} per cent); the convention is ${left ? `in ${left} week${left === 1 ? '' : 's'}` : 'this week'}.`); }
  }
  if (state.flags?.campaign && state.electionDue && state.parties[p.party]?.leaderId === p.id && posOf(state) !== 'media') {
    const C = state.campaign || {};
    out.push(`Campaign: ${p.name} leads the ${pname(state, p.party)} campaign, ${Math.max(0, state.electionDue.week - state.week)} weeks from polling day${C.playerDebate && !(C.events || []).some((e) => e.id === 'debate') ? '; a plan for the televised debate is set (private)' : ''}.`);
  }
  if (leadsParty(state) && posOf(state) !== 'mp') out.push(`No seat: ${p.name} leads the ${pname(state, p.party)}${state.government?.pm === p.id ? ' and the government' : ''} from outside the House and cannot rise in it; a stand-in speaks for the leader in Question Period, to the leader's plan.`);
  const be = Object.values(state.house?.byElections || {}).find((b) => b.status === 'called' && b.playerCandidate);
  try { out.push(...conventionStatus(state, world)); } catch { /* a line less */ }
  if (be) out.push(`By-election: ${p.name} is the ${pname(state, p.party)} candidate in ${world.ridingById[be.ridingId]?.name || 'the riding'}; polling day is ${be.pollingWeek - state.week <= 0 ? 'this week' : `in ${be.pollingWeek - state.week} week${be.pollingWeek - state.week === 1 ? '' : 's'}`}.`);
  return out;
}
/** The player's live scenes for the GM's context: where things stand, then what the player did this turn. */
export function liveLines(state, world, { weeks = null, max = 10 } = {}) {
  let status = [];
  try { status = liveStatus(state, world); } catch { status = []; }
  return [...status, ...recordLines(state, world, { weeks, max })].slice(0, max + 3);
}
