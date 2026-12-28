// The record in play (owner, 7 Dec: "ask them for things like dates, geography, party, etc... so that it can factor
// in to the game more"). What a character has been keeps mattering for the whole game: old allies ring to ask for
// the favour back and old opponents turn up in the papers; the town's project needs federal money; the old
// government's decisions come due; home invites you back; a change of colours is raised; a sitting mayor or
// provincial member faces the council, the legislature and the next election; a leadership race counts the
// delegates of the province you once ran. Also the lines the game master, the desk's advice and "Ask the GM" read.
import { OFFICES, BANNERS, PROV_NAME, PROV_ADJ, LEGISLATURE, placeOf } from './rules/offices.js';
import { titleOf, officeWeight, recordLines, recordEffects, EXPECTATION, spanLong, FILE_WORDS, listWords } from './record.js';
import { playerAsChoices, openQuestions } from './backstory.js';
import { card, regard, isActive } from './npc.js';
import { rngFor } from './rng.js';
import { truncWords } from './util.js';
import { setBar } from './effects.js';

const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const heavy = (p) => (p.record || []).filter((e) => OFFICES[e.kind]).slice().sort((a, b) => officeWeight(b) - officeWeight(a));
const entryOf = (p, id) => (p.record || []).find((e) => e.id === id) || null;
const paperOf = (e) => placeOf(e.prov, e.place)?.paper || 'the paper back home';
const weekIso = (state) => String(state.date || '1979-06-04');

// ------------------------------------------------------------------------------------------------ the people who ring
// What each of the record's people says when they ring (the slip in the in-tray). c: {name, e (entry), title,
// place, paper, sur (the player's surname), n (how many times they have rung)}.
const CALLS = {
  home_organiser: [
    ['The people who worked for you', (c) => `It is ${c.name}${c.place ? `, from ${c.place}` : ''}. The people who knocked on doors for you want to know they are not forgotten now that you are in Ottawa. One of them has a boy who needs a summer job, and I said I would ask.`],
    ['A favour, from home', (c) => `${c.name} here. I have never asked you for anything, and I ran every campaign you ever won${c.place ? ` in ${c.place}` : ''}. I am asking now. Ring me when you have ten minutes and a pencil.`],
    ['Home is talking', (c) => `You should hear this from me first: ${c.place ? `${c.place} is` : 'people at home are'} saying you have gone quiet since you left. Come back for a weekend, or give me something I can tell them.`],
  ],
  cabinet_colleague: [
    ['An old colleague calls', (c) => `${c.name} here. We sat at the same table when you were ${c.title}, and I carried a vote or two for you that I did not much like. I have a file in front of a federal department now, and I would be glad of a word in the right ear.`],
    ['About the old days, and a new problem', (c) => `It is ${c.name}. You will remember what we agreed in ${c.e.to ? c.e.to - 1 : 'those years'} and who paid for it. I am not calling to collect, exactly. Ring me back all the same.`],
    ['A word of warning from a friend', (c) => `${c.name}. Someone is going through the files from your time as ${c.title}; I had a call from a reporter. Nothing in them worries me, but you should know what you signed before you are asked about it.`],
  ],
  successor: [
    ['Your successor needs a word', (c) => `${c.name} here, the one who sits in your old chair. A file you left is back on my desk and it has not improved with age: the cost has doubled and the province says to ask Ottawa. You are in Ottawa.`],
    ['The file you left', (c) => `It is ${c.name}. I do not blame you for what I inherited, though some do. What I need is a federal minister who will take a telephone call about it. You could arrange that, and I would say so in public.`],
    ['Trouble at the old shop', (c) => `${c.name}. The vote went against me last night, and half the room said it would never have happened in your day. I could use a word of support from you in ${c.paper}. Or your silence, if you cannot manage support.`],
  ],
  home_reporter: [
    ['The paper back home wants twenty minutes', (c) => `${c.name}, ${c.paper}. I covered you for years as ${c.title}, and my editor wants a piece on how you are getting on in Ottawa. Twenty minutes. I will read your quotes back to you.`],
    ['A question from the old beat', (c) => `${c.name} at ${c.paper}. Something you decided as ${c.title} has come up again here, and people are asking whether you would decide it the same way now. I would rather have that from you than from your opponents.`],
  ],
  old_opponent: [
    ['An old opponent, on the line', (c) => `${c.name}. You beat me in ${c.e.from} and I have had a long time to think about how. I am told I should make my peace with you now that you are somebody. I have not decided. Call me if you want to help me decide.`],
    ['A courtesy call, of a kind', (c) => `It is ${c.name}. I am being asked by ${c.paper} what kind of ${c.title} you really were. I thought you should hear the question before you read my answer.`],
  ],
};
// What an old opponent tells the papers (political, never personal; nothing about anyone's honesty).
const OPPONENT_WIRE = [
  (c) => `${c.name}, who lost to ${c.player} in ${c.e.from}, tells ${c.paper} that ${c.sur} "was always better at campaigning than at governing".`,
  (c) => `${c.paper} quotes ${c.name}, ${c.sur}'s old opponent: "Ottawa will find what we found. A fine speech, and then you wait."`,
  (c) => `Asked about ${c.player}'s first months in Ottawa, ${c.name}, beaten by ${c.sur} in ${c.e.from}, says only: "I wish the member better luck with a minority than I had with ${c.sur}."`,
];
/** One of the record's people rings (or, for an old opponent some weeks, talks to the paper instead). */
function ring(state, world, x, rng) {
  const p = state.player, e = entryOf(p, x.entry), n = card(state, world, x.id);
  if (!e || !n || !CALLS[x.role]) return null;
  const c = { name: n.name, e, title: titleOf(e), place: e.place || PROV_NAME[e.prov] || '', paper: paperOf(e), sur: p.name.split(' ').slice(-1)[0], player: p.name };
  x.rang = (x.rang || 0) + 1;
  if (x.role === 'old_opponent' && x.rang % 2 === 0) {
    const text = OPPONENT_WIRE[(x.rang / 2 + (state.seed % 3)) % OPPONENT_WIRE.length](c);
    (state.continuityWire ||= []).push({ week: state.week, text });
    state.log.push({ week: state.week, type: 'record_opponent', ref: x.id, text });
    return { wire: text };
  }
  const T = CALLS[x.role][(x.rang - 1 + rng.int(0, 1)) % CALLS[x.role].length];
  const slip = { id: `S-rec-${state.week}-${x.id}`, from: x.id, week: state.week, subject: T[0], text: T[1](c), options: ['R-call', 'R-noted'], lapseWeek: state.week + 3, kind: 'record', recordRole: x.role, answered: false };
  state.inbox.slips.push(slip);
  return { slip };
}

// ------------------------------------------------------------------------------------------------ the week
/**
 * Once a week (turn.beginWeek): the record's people ring in their turn, a change of colours is raised early, a
 * sitting mayor or provincial member is reminded of the next election, and a late addition is in the papers.
 */
export function tickRecord(state, world) {
  const p = state.player;
  if (!p || !(p.record || []).length) return [];
  const out = [];
  const rng = rngFor(state, 'record', state.week);
  const rp = (p.recordPeople || []).filter((x) => !x.real && isActive(state, world, x.id));
  const waiting = new Set((state.inbox?.slips || []).filter((s) => !s.answered && s.from).map((s) => (typeof s.from === 'string' ? s.from : s.from.id)));
  // the first of them rings in week 2; after that, one every five or six weeks, each in turn, for as long as they live
  const due = state.week === 2 || (state.week > 2 && (state.week + (state.seed % 5)) % 6 === 0);
  if (due && rp.length) {
    const order = rp.slice().sort((a, b) => (a.rang || 0) - (b.rang || 0) || String(a.id).localeCompare(String(b.id)));
    const x = order.find((y) => !waiting.has(y.id));
    if (x) { const r = ring(state, world, x, rng); if (r) out.push(r); }
  }
  // a change of colours, raised in the third week and never quite dropped
  const mm = p.bannerMismatch;
  if (mm && !p.mismatchRaised && state.week >= 3) {
    p.mismatchRaised = state.week;
    const e = entryOf(p, mm.entry);
    const text = `${p.name}, now ${fedA(p.party)}, was ${e ? titleOf(e) : 'in office'} under the ${BANNERS[mm.banner]?.short || mm.label} banner. ${p.position === 'mp' ? 'Members opposite have begun to mention it.' : 'People in both parties have begun to mention it.'}`;
    (state.continuityWire ||= []).push({ week: state.week, text });
    state.log.push({ week: state.week, type: 'record_colours', text });
    out.push({ wire: text });
  }
  // a sitting mayor or provincial member: the next election comes closer
  const po = p.present;
  if (po?.nextElection) {
    const weeksLeft = Math.round((Date.parse(po.nextElection) - Date.parse(weekIso(state))) / (7 * 864e5));
    const mayor = ['mayor', 'reeve'].includes(po.kind);
    if ([12, 4].includes(weeksLeft) && p.staff?.la) {
      state.inbox.slips.push({ id: `S-rec-vote-${state.week}`, from: p.staff.la, week: state.week, subject: mayor ? `${po.place} votes in ${weeksLeft} weeks` : `${PROV_NAME[po.prov]} votes in ${weeksLeft} weeks`, text: mayor ? `The municipal election is ${weeksLeft} weeks off. Council is ${{ with: 'with you', split: 'split', against: 'against you' }[po.council]}, and whoever means to run against you has started knocking on doors. Time at home now is worth more than time in Ottawa.` : `The provincial election is ${weeksLeft} weeks off and your seat is on the line with the rest. The party will want to know whether you are running again or going federal.`, options: ['R-noted'], lapseWeek: state.week + 2, kind: 'note', answered: false });
      out.push({ reminder: weeksLeft });
    }
    // a mayor or provincial member in office fights the election as a live scene (posfiles.js tickCivic): not here too
    if (weeksLeft <= 0 && !po.voted && !(p.files?.civic && ['mayor', 'mla'].includes(p.position))) {
      po.voted = state.week;
      const local = p.ridingDeferred ? (p.cityStanding?.[po.place] ?? 50) : p.meters.local;
      const strong = local + (po.council === 'with' ? 6 : po.council === 'against' ? -6 : 0) + (mayor ? 0 : (p.provincialStanding?.[po.prov] ?? 20) / 4);
      const how = strong >= 55 ? 'comfortably' : strong >= 38 ? 'after a long night' : 'by a margin thin enough to count twice';
      if (mayor && strong < 38) po.council = 'against';
      if (mayor && strong >= 55) po.council = 'with';
      const text = mayor ? `${p.name} is returned as ${titleOf(entryOf(p, po.entry) || { kind: po.kind, place: po.place })}, ${how}.` : `${p.name} holds ${po.place || 'the seat'} in the ${PROV_ADJ[po.prov]} election, ${how}.`;
      po.nextElection = `${+po.nextElection.slice(0, 4) + (mayor ? (['ON', 'MB'].includes(po.prov) ? 2 : 3) : 4)}${po.nextElection.slice(4)}`;
      po.words = `${cap(titleOf(entryOf(p, po.entry) || { kind: po.kind, place: po.place }))} since ${po.since}; re-elected ${how}.`;
      (state.continuityWire ||= []).push({ week: state.week, text });
      state.log.push({ week: state.week, type: 'record_reelected', text });
      out.push({ wire: text });
    }
  }
  // a chapter added this turn is news this turn
  for (const n of (state.recordNews || []).filter((x) => x.week === state.week - 1 && !x.wired)) { n.wired = true; (state.continuityWire ||= []).push({ week: state.week, text: n.text }); out.push({ wire: n.text }); }
  return out;
}
const fedA = (party) => ({ PC: 'a Progressive Conservative', LIB: 'a Liberal', NDP: 'a New Democrat', SC: 'a Social Crediter' }[party] || 'in another party');

// ------------------------------------------------------------------------------------------------ side quests that grow from the record
/**
 * Quests the record offers (the same shape as the office's own: steps counted from what the player actually does).
 * One per kind of office held; each can come round again in later years with the next thing.
 */
export function recordQuests(state, world) {
  const p = state.player;
  const out = [];
  const yr = Math.floor(state.week / 52);
  const seen = new Set();
  for (const e of heavy(p)) {
    const d = OFFICES[e.kind], place = e.place || PROV_NAME[e.prov] || 'home', prov = e.prov;
    const key = d.group === 'local' ? 'local' : ['premier', 'minister', 'opposition', 'member', 'party_leader'].includes(e.kind) ? 'prov' : ['union_head', 'farm_head', 'business_head', 'chief', 'coop'].includes(e.kind) ? 'body' : null;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const title = titleOf(e);
    const known = (e.known || [])[0];
    if (key === 'local') {
      out.push({ id: `qr_money_${e.id}_${yr}`, title: `${place} needs federal money`, text: `${known ? `${cap(known)} was yours` : `You were ${title}`}; now the bill has come in and ${place} cannot pay it alone. Council has written to the minister twice. They expect their former ${d.was} to do better than a letter: lobby the minister twice and put the case in print.`, steps: [{ activity: 'lobby_minister', times: 2 }, { activity: 'op_ed', times: 1, doc: true }], weeks: 10, reward: { local: 3, profile: 2, 'groups.municipal': 1 }, broken: { local: -2, 'groups.municipal': -1 }, commitment: true, record: e.id });
      out.push({ id: `qr_home_${e.id}_${yr}`, title: `An invitation home to ${place}`, text: `${place} wants its former ${d.was} at the head table: the board of trade dinner, the fair, the anniversary of something you opened. Two evenings on the circuit there, and they will remember you came.`, steps: [{ activity: 'events_circuit', times: 2 }], weeks: 8, reward: { local: 3, partyBase: 1 }, broken: { local: -1 }, record: e.id });
    } else if (key === 'prov') {
      const big = e.kind === 'premier' || e.kind === 'minister';
      out.push({ id: `qr_due_${e.id}_${yr}`, title: big ? 'The old government\'s decisions come due' : `${cap(LEGISLATURE[prov] || 'the legislature')} wants its old member`, text: big ? `Something ${known ? `from the years of ${known}` : `you decided as ${title}`} is back in the news in ${PROV_NAME[prov]}, and the present government is saying it inherited the trouble. Study the file again, then meet the press before they write it without you.` : `A federal–provincial file you know from your years as ${title} is stuck between the two capitals. You know the people at both ends. Study it, and take it to the minister.`, steps: big ? [{ activity: 'file_study', times: 2 }, { activity: 'press_conference', times: 1 }] : [{ activity: 'file_study', times: 1 }, { activity: 'lobby_minister', times: 1 }], weeks: 9, reward: { [`prov.${prov}`]: 4, press: 2, 'leader.competence': 1 }, broken: { press: -2, [`prov.${prov}`]: -2 }, commitment: big, record: e.id });
    } else {
      out.push({ id: `qr_body_${e.id}_${yr}`, title: `Your old members want a hearing`, text: `The people you led as ${title} have a brief for Ottawa and no one to carry it in. They are not asking for a favour, they say; they are asking for a door. Lobby the minister and put their case in print.`, steps: [{ activity: 'lobby_minister', times: 1 }, { activity: 'op_ed', times: 1, doc: true }], weeks: 9, reward: Object.fromEntries(Object.keys(d.groups || {}).filter((g) => d.groups[g] > 0).slice(0, 1).map((g) => [`groups.${g}`, 2]).concat([['profile', 1]])), broken: Object.fromEntries(Object.keys(d.groups || {}).filter((g) => d.groups[g] > 0).slice(0, 1).map((g) => [`groups.${g}`, -1])), record: e.id });
    }
  }
  const done = new Set((p.office?.quests || []).map((q) => q.id));
  return out.filter((q) => !done.has(q.id));
}

// ------------------------------------------------------------------------------------------------ races, the present office
/**
 * What the record is worth in a leadership race: delegates from the province you led or sat in, and the people of
 * the record who will sign them up. {bonus, line}.
 */
export function raceSupport(state, world) {
  const p = state.player;
  const top = heavy(p)[0];
  if (!top) return { bonus: 0, line: null };
  const prov = Math.max(0, ...Object.values(p.provincialStanding || {}).map((v) => v - 20));
  const friends = (p.recordPeople || []).filter((x) => !x.real && ['home_organiser', 'cabinet_colleague', 'successor'].includes(x.role) && isActive(state, world, x.id) && regard(state, world, x.id) > 0).length;
  const bonus = Math.round(((p.stature || 0) / 8 + prov / 10 + friends * 0.8) * 10) / 10;
  const where = top.place && OFFICES[top.kind].group === 'local' ? top.place : PROV_NAME[top.prov] || 'home';
  return { bonus, line: bonus >= 1 ? `${p.name}'s people in ${where} are signing up delegates: a ${titleOf(top).replace(/ (of|for|in) .*/, '')} does not start from nothing.` : null };
}
/**
 * Who takes the player's call because of what the player has been: the people of the record always; a minister
 * whose file the player has run; a Premier's office for someone who sat in that legislature. Added to the chance.
 */
export function recordReach(state, world, id) {
  const p = state.player;
  if (!(p?.record || []).length) return 0;
  if ((p.recordPeople || []).some((x) => x.id === id)) return 0.6;
  let c = Math.min(0.12, (p.stature || 0) / 300);
  const n = card(state, world, id);
  if (!n) return c;
  const file = String(n.portfolioFile || n.file || '').toLowerCase();
  if (file && (p.fileMastery?.[file] || 0) >= 60) c += 0.15;
  const prem = (world.provincesData || []).find((pv) => pv.premier?.npcId === id);
  if (prem && ((p.provincialStanding?.[prem.code] || 0) >= 35)) c += 0.3;
  return c;
}
/** A riding chosen after the start: the standing a record earned in that town comes with the player. Returns the gain. */
export function homecoming(state, world) {
  const p = state.player;
  if (!(p?.record || []).length || p.ridingDeferred) return 0;
  const gain = recordEffects(world, playerAsChoices(p)).fx.local || 0;
  if (gain > 0) setBar(state, 'local', Math.min(100, (p.meters.local || 0) + gain), 'A town that already knows you', 'event');
  return gain;
}
/** How a sitting mayor's council, or a provincial member's side of the House, leans a piece of that position's work. */
export function presentLean(state, id) {
  const po = state.player?.present;
  if (!po) return 0;
  if (id === 'mayor_council') return po.council === 'with' ? 1 : po.council === 'against' ? -1 : 0;
  if (id === 'mla_question') return po.side === 'opposition' ? 0.7 : -0.5;
  if (id === 'mla_file') return po.side === 'government' ? 0.7 : 0;
  return 0;
}

// ------------------------------------------------------------------------------------------------ for the game master and the desk
/** The backstory as the game master reads it (campaign record): compact, in plain words, capped. */
export function recordBrief(state, world) {
  const p = state.player;
  const lines = recordLines(p.record).slice(0, 6);
  const people = (p.recordPeople || []).slice(0, 8).map((x) => { const n = card(state, world, x.id); const e = entryOf(p, x.entry); return n ? `${n.name}${x.real ? ' (real)' : ''}: ${{ successor: 'the player\'s successor', old_opponent: 'beaten by the player', cabinet_colleague: 'an old colleague who is owed', home_organiser: 'ran the player\'s campaigns', home_reporter: 'covered the player', predecessor: 'held the office before the player', colleague: 'served alongside the player', chief: 'the first minister the player served', opponent: 'faced the player across the floor' }[x.role] || x.role}${e ? ` as ${titleOf(e)}` : ''}` : null; }).filter(Boolean);
  const open = openQuestions(p);
  const out = {};
  if (p.styledAs) out.styledAs = p.styledAs;
  if (lines.length) out.record = lines;
  if (people.length) out.recordPeople = people;
  if (p.bioKit) out.bio = truncWords(p.bioKit, 95);
  if (p.expect?.level) out.expectation = `${p.expect.label}: ${EXPECTATION[p.expect.level].line}`;
  else if (p.life && !p.life.fromSheet && !lines.length) out.expectation = 'A newcomer with no record: nothing is expected yet, and nothing is owed.';
  if (p.bannerMismatch) out.oldColours = `held office under the ${BANNERS[p.bannerMismatch.banner]?.short || p.bannerMismatch.label} banner; ${fedA(p.party)} now`;
  if (p.present) out.presentOffice = truncWords(p.present.words, 45);
  if (open.length) out.untold = `not yet told (never invent it): ${open.map((k) => ({ before: 'what the player did before politics', like: 'the player\'s temperament', want: 'the player\'s ambition' }[k])).join('; ')}`;
  const news = (state.recordNews || []).filter((x) => state.week - x.week <= 2).map((x) => x.text);
  if (news.length) out.newlyTold = news.slice(-2);
  return out;
}
/** One short string for the judge's context: who is speaking, by their record. */
export function styledRole(state) {
  const p = state.player;
  return p?.styledAs ? p.styledAs.replace(/^the /, '') : '';
}
/** What ties a person to the player's record (their card; the desk's reply opens with it). */
export function recordTie(state, world, id) {
  const p = state.player;
  const x = (p.recordPeople || []).find((y) => y.id === id);
  if (!x) return null;
  const e = entryOf(p, x.entry);
  return e ? { role: x.role, office: titleOf(e), years: spanLong(e), place: e.place || PROV_NAME[e.prov] || '' } : null;
}
const TIE_OPEN = {
  home_organiser: ['You did not forget the number. Good.', 'I told them you would call back. Some of them bet against it.'],
  cabinet_colleague: ['It has been a while since we sat at that table.', 'You sound the same. Ottawa has not ruined you yet.'],
  successor: ['I appreciate the call. Your old office still has your coffee ring on the desk.', 'Thank you for ringing back. I know what people say about successors.'],
  home_reporter: ['You always did return calls. It is why you got fair coverage.', 'Good. I have my notebook open.'],
  old_opponent: ['I did not think you would call.', 'Well. The winner telephones the loser. That is new.'],
  predecessor: ['You sat in my old chair. I have followed what you did with it.'], successor_real: ['I inherited your desk. I know what was in the drawers.'],
  colleague: ['We have known each other long enough to skip the preliminaries.'], chief: ['I remember what you were like in cabinet. Go on.'], opponent: ['We were on opposite sides for a long time. I have not forgotten, and I do not hold it against you. Much.'],
};
/** The first words of someone from the record when the player rings them (desk mode). */
export function tieOpening(tie, k = 0) {
  const pool = TIE_OPEN[tie?.role] || null;
  return pool ? pool[Math.abs(k) % pool.length] : '';
}
/** The desk's hints for the game master's advice and its own: what the record asks of the player now. */
export function recordHints(state, world) {
  const p = state.player;
  const out = [];
  if (!p) return out;
  if (p.expect?.level >= 2) { const files = Object.entries(p.fileMastery || {}).filter(([, v]) => v >= 30).map(([k]) => FILE_WORDS[k] || k); const proven = (p.accomplishments || []).length + (p.objectiveSetsDone || 0); if (proven < p.expect.level) out.push(`is watched as ${p.expect.label.toLowerCase()} (${p.styledAs || 'a long record'}) and has not yet shown it here${files.length ? `: something substantial on ${listWords(files.slice(0, 2))} would` : ''}`); }
  const calls = (state.inbox?.slips || []).filter((s) => s.kind === 'record' && !s.answered);
  if (calls.length) out.push(`someone from the player's past is waiting on a call back: ${card(state, world, calls[0].from)?.name || 'an old acquaintance'} (${calls[0].subject})`);
  if (p.bannerMismatch && p.mismatchRaised && state.week - p.mismatchRaised <= 4) out.push('the change of party colours has been raised in public and not yet answered');
  if (openQuestions(p).length && state.week <= 6) out.push('parts of the player\'s own story are still untold (the Career page)');
  const q = (p.office?.questOffers || []).find((x) => String(x.id).startsWith('qr_'));
  if (q) out.push(`an errand from the player's past is on offer: ${q.title}`);
  return out;
}
/** The desk's own words on the same (one cost, up to two next steps). */
export function recordAdvice(state, world) {
  const p = state.player;
  const next = [];
  let cost = null;
  if (!p) return { cost, next };
  const calls = (state.inbox?.slips || []).filter((s) => s.kind === 'record' && !s.answered);
  if (calls.length) next.push(`${card(state, world, calls[0].from)?.name || 'Someone from your past'} is waiting on a call back. People who knew you before Ottawa keep score of exactly this.`);
  if (p.expect?.level >= 2 && (p.accomplishments || []).length + (p.objectiveSetsDone || 0) < p.expect.level) {
    const files = Object.entries(p.fileMastery || {}).filter(([, v]) => v >= 30).sort((a, b) => b[1] - a[1]).map(([k]) => FILE_WORDS[k] || k);
    cost = `You came here as ${p.styledAs || 'someone with a record'}, and you are being measured against it. So far Ottawa has seen less than it expected.`;
    if (files.length) next.push(`Write or speak on ${files[0]}: it is the file you have actually run, and what you say on it carries weight nobody else on your benches has.`);
  }
  if (p.bannerMismatch && p.mismatchRaised && state.week - p.mismatchRaised <= 4) next.push('Your change of colours has been raised. Answer it once, plainly, in your own words, before someone answers it for you.');
  const q = (p.office?.questOffers || []).find((x) => String(x.id).startsWith('qr_'));
  if (q) next.push(`"${q.title}" is on your desk in My Office. Home is watching whether you take it.`);
  return { cost, next: next.slice(0, 2) };
}
/** "Ask the GM", desk mode: lines for a question about the player's own past and what it is worth. */
export function recordAnswers(state, world, text) {
  const p = state.player;
  if (!p || !/\b(record|past|backstory|biograph|former|mayor|premier|minister|alderman|reeve|trustee|career before|expect|old (party|colours|opponent|ally|allies)|my story|background|who am i)\b/i.test(text)) return [];
  const fx = recordEffects(world, playerAsChoices(p));
  const out = [];
  if (p.styledAs) out.push(`You are ${p.styledAs}, and that is how the papers and the House introduce you. ${EXPECTATION[p.expect?.level || 0].line}`);
  else out.push(EXPECTATION[0].line);
  for (const x of fx.explain.filter((y) => /^Why |files you know|old colours/.test(y.title)).slice(0, 2)) out.push(`${x.title}: ${x.lines[x.lines.length > 1 ? 1 : 0]}`);
  const rp = (p.recordPeople || []).filter((x) => !x.real).slice(0, 3).map((x) => `${card(state, world, x.id)?.name || 'someone'} (${String(x.line).replace(/^Your /, 'your ')})`);
  if (rp.length) out.push(`From those years: ${listWords(rp)}. They are in the Rolodex; some are owed, and one is not a friend.`);
  out.push('Your Career page has the whole story, and lets you add a chapter you have not told or correct a date.');
  return out;
}
/** A forum topic about the player's past: in the first weeks, and whenever a new chapter has just been told. */
export function recordTopic(state, world) {
  const p = state.player;
  const news = (state.recordNews || []).filter((x) => state.week - x.week <= 1).slice(-1)[0];
  if (!p?.styledAs || !(state.week <= 3 || news)) return null;
  const top = heavy(p)[0];
  return { topic: `${p.name}, ${p.styledAs.replace(/^the /, '')}`, record: { style: p.styledAs, title: titleOf(top), place: top.place || PROV_NAME[top.prov] || '', years: spanLong(top), known: (top.known || [])[0] || null, news: news ? news.text : null, files: Object.entries(p.fileMastery || {}).filter(([, v]) => v >= 30).map(([k]) => FILE_WORDS[k] || k).slice(0, 2), colours: p.bannerMismatch ? (BANNERS[p.bannerMismatch.banner]?.short || p.bannerMismatch.label) : null } };
}
const RF = {
  colleague: [
    (r, P) => `We have ${r.style.replace(/^the /, 'a ')} on our benches now. ${P} has run something, which is more than most of us can say, and on ${r.files[0] || 'the things that office teaches'} I intend to listen before I speak.`,
    (r, P) => `I looked up ${P}'s time as ${r.title} (${r.years}). ${r.known ? `People in ${r.place || 'that part of the country'} still talk about ${r.known}.` : 'The record is solid.'} The question in caucus is whether someone used to the chair can sit in the back row.`,
    (r, P) => `A word of welcome to ${P}. ${cap(r.style)} will find this place slower than the one ${r.place ? `in ${r.place}` : 'at home'}, and the whip less patient than any council. But we need people who have actually governed.`,
  ],
  rival: [
    (r, P) => `So the other side has acquired ${r.style.replace(/^the /, 'a ')}. ${P} was ${r.title} ${r.years}; we will see how much of that travels to Ottawa. ${r.known ? `We have read up on ${r.known}, and we will have questions.` : 'We have read the record, and we will have questions.'}`,
    (r, P) => `${P} comes with a reputation from ${r.place || 'home'}. Reputations are made in one place and tested in another. ${r.colours ? `I notice it was made under the ${r.colours} banner, which members opposite may wish to explain.` : 'I look forward to the test.'}`,
    (r, P) => `With respect to ${P}: being ${r.title} is not being a member of this House. The rules are different, the press is less kind, and nobody here owes ${r.style.replace(/^the /, 'a ')} anything.`,
  ],
  reporter: [
    (r, P) => `From the Gallery: I telephoned ${r.place || 'the old office'} about ${P}. ${r.known ? `What they remember is ${r.known}.` : `They remember the years as ${r.title}.`} Nobody there was surprised by Ottawa. Several asked what took so long.`,
    (r, P) => `A note on ${P}, ${r.style.replace(/^the /, '')}: ${r.files.length ? `on ${listWords(r.files)} this is someone who has signed the cheques, and ministers know it.` : 'this is not a rookie in anything but the seating plan.'} I would watch the first speech.`,
  ],
};
/** One desk-mode forum post about the player's record, in the voice of a colleague, an opponent or the Gallery. */
export function recordForumPost(state, world, slot, k = 0) {
  const r = slot.record, P = state.player.name;
  if (r.news) return `${slot.role === 'reporter' ? 'This is new to the Gallery' : slot.role === 'rival' ? 'This is news to our side of the House' : 'I did not know this, and I sit three desks away'}: ${r.news} ${slot.role === 'rival' ? 'One wonders what else is still to be told.' : 'It explains a few things about how the member handles a room.'}`;
  const pool = RF[slot.role] || RF.rival;
  return pool[Math.abs(k) % pool.length](r, P).replace(/\s+/g, ' ').trim();
}
