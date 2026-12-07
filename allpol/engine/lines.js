// What is said in the live scenes (7 Dec gap A3): Question Period questions and answers, and debate lines, built from
// the turn's actual issues, figures, people, recent headlines and the player's own record, out of many patterns per
// situation, with a no-repeat memory kept in the save (state.live.said) so a long game does not say the same thing
// twice. The live game master writes these exchanges itself when it is online (world_turn sceneSlots → scene_lines);
// this is what the scenes say when it has not.
//
// Everything here is deterministic given the state: a scene composes its lines once (the scene caches them for the
// week) and the memory moves on. No number is invented: figures come from the economy, the polls, the seat count and
// the divisions the engine holds. Real people are given only ordinary parliamentary argument.
import { liveRecord } from './liverecord.js';
import { round, truncWords, seatsWord } from './util.js';

const cap = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);
const low = (t) => (t && /^[A-Z][a-z]/.test(t) && !/^(Mr|Mrs|Madam|Canada|Canadian|Canadians|Quebec|Quebecers|Alberta|Ontario|Ottawa|Petro|Jerusalem|Indochinese|I|Liberal|Tory|Conservative|New Democrat|Parliament|Atlantic|British|Newfoundland|Western)\b/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);
const hashStr = (t) => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// ------------------------------------------------------------------------------------------------ the no-repeat memory
/**
 * Pick from a pool, avoiding what this pool said lately. Each pool keeps a ring of its last picks (about four fifths
 * of its size), so a pool is worked nearly through before anything in it comes round again.
 */
export function fresh(state, rng, key, pool) {
  const n = pool.length;
  if (!n) return undefined;
  if (n === 1) return pool[0];
  const said = ((state.live ||= {}).said ||= {});
  const ring = (said[key] ||= []);
  const keep = Math.min(n - 1, Math.max(1, Math.floor(n * 0.8)));
  const blocked = new Set(ring.slice(-keep));
  const open = [];
  for (let i = 0; i < n; i++) if (!blocked.has(i)) open.push(i);
  const i = open.length ? open[rng.int(0, open.length - 1)] : rng.int(0, n - 1);
  ring.push(i);
  if (ring.length > keep) ring.splice(0, ring.length - keep);
  return pool[i];
}
/** Whole lines are remembered too (by hash): true if this exact line has not been said in the last few hundred. */
export function unsaid(state, text) {
  const said = ((state.live ||= {}).said ||= {});
  const ring = (said._lines ||= []);
  const h = hashStr(String(text));
  if (ring.includes(h)) return false;
  ring.push(h);
  if (ring.length > 400) ring.splice(0, ring.length - 400);
  return true;
}
/** Compose with `make()` up to four times until the whole line is new. */
function novel(state, make) {
  let out = '';
  for (let i = 0; i < 4; i++) { out = make(); if (unsaid(state, out)) break; }
  return afterSpeaker(out.replace(/\s+/g, ' ').replace(/ ([.,;?!])/g, '$1').trim());
}
// "Mr. Speaker, The Prime Minister will know…" → "Mr. Speaker, the Prime Minister will know…"
const LOWER_AFTER = new Set(['The', 'A', 'An', 'My', 'This', 'That', 'There', 'These', 'At', 'In', 'On', 'It', 'Let', 'Through', 'People', 'Nobody', 'Every', 'We', 'Our', 'When', 'If', 'Ministers', 'Rates', 'Unemployment', 'No', 'Asking', 'Small', 'Inflation', 'With', 'After', 'Negotiations', 'Foreign', 'Welcome', 'Both', 'Protect', 'Drop', 'Fund', 'Keep', 'Sell', 'Time', 'Families', 'Some', 'One']);
const afterSpeaker = (t) => t.replace(/^((?:A supplementary, )?Mr\. Speaker, )([A-Z][a-z]*)\b/, (m0, a, w) => (LOWER_AFTER.has(w) ? `${a}${w.charAt(0).toLowerCase()}${w.slice(1)}` : m0));

// ------------------------------------------------------------------------------------------------ the week's facts
/** The facts a speaker can reach for this week. Every number is the engine's. */
export function sceneFacts(state, world) {
  const e = state.economy?.st || {}, w = state.economy?.weekly || {};
  const ids = Object.keys(state.parties || {}).filter((k) => (state.parties[k].seats || 0) > 0);
  const gov = state.government?.party || 'PC';
  const total = ids.reduce((t, k) => t + (state.parties[k].seats || 0), 0) || 282;
  const majority = Math.floor(total / 2) + 1;
  const govSeats = state.parties?.[gov]?.seats || 0;
  const pub = state.polls?.published || [];
  const poll = pub[pub.length - 1] || null;
  const nat = poll?.national || null;
  const order = nat ? Object.entries(nat).filter(([k]) => k !== 'OTH').sort((a, b) => b[1] - a[1]) : [];
  const pages = state.press?.frontPages || {};
  const lastWeek = Object.keys(pages).map(Number).filter((k) => k < state.week || state.phase !== 'open').sort((a, b) => b - a)[0];
  const heads = (pages[lastWeek] || []).filter((h) => h?.headline && !/^O-local/.test(h.outletId || '') && !/^(Le |La |L')/.test(world.outletById?.[h.outletId]?.name || '')).map((h) => ({ outlet: world.outletById?.[h.outletId]?.name || 'the papers', headline: String(h.headline).replace(/"/g, '\'') })).filter((h) => h.outlet && h.headline.length < 90);
  const div = (state.house?.divisions || []).filter((d) => d.week >= state.week - 2).slice(-1)[0] || null;
  const since = state.lastElectionWeek != null ? state.week - state.lastElectionWeek : state.week;
  const month = MONTHS[(Number(String(state.date || '1979-06-04').slice(5, 7)) || 6) - 1];
  const rec = (() => { try { return liveRecord(state, world, { weeks: 3, publicOnly: true }).filter((x) => x.what); } catch { return []; } })();
  return {
    pi: round(w.cpi ?? e.pi ?? 9.5, 1), u: round(w.unemployment ?? e.u ?? 7.5, 1), bank: round(w.bankRate ?? e.i ?? 11.25, 2), prime: w.prime != null ? round(w.prime, 2) : null,
    oil: w.oilDomestic != null ? round(w.oilDomestic, 2) : null, oilWorld: w.oilWorldUsd != null ? round(w.oilWorldUsd, 0) : null, dollar: w.cad != null ? round(w.cad, 1) : null,
    gov, total, majority, govSeats, minority: govSeats < majority, short: Math.max(0, majority - govSeats),
    poll: nat ? { pollster: /gallup/i.test(poll.pollster || '') ? 'Gallup poll' : /average/i.test(poll.pollster || 'average') ? 'average of the polls' : `${poll.pollster} poll`, gov: Math.round(nat[gov] || 0), lead: order[0]?.[0] || null, leadPct: Math.round(order[0]?.[1] || 0), gap: Math.round((order[0]?.[1] || 0) - (order[1]?.[1] || 0)), by: nat } : null,
    heads, div: div ? { yeas: div.yeas, nays: div.nays, title: low(String(div.title || div.motion || 'the motion')) } : null,
    weeksIn: Math.max(1, since), month, record: rec, playerName: state.player?.name, playerParty: state.player?.party,
    race: (state.races || []).find((r) => r.status === 'open') || null,
  };
}

// what a riding is made of, for a member who brings it home
const HOME = {
  Atlantic: ['the fish plant', 'the wharf', 'the co-op store', 'the regional hospital', 'the shipyard'],
  Quebec: ['the paper mill', 'the textile plant', 'the caisse populaire', 'the dairy farms', 'the shipyard'],
  Ontario: ['the plant', 'the assembly line', 'the main street', 'the credit union', 'the farm supply'],
  Prairies: ['the grain elevator', 'the implement dealer', 'the co-op', 'the rail siding', 'the feedlot'],
  BC: ['the sawmill', 'the docks', 'the cannery', 'the pulp mill', 'the union hall'],
  North: ['the mine', 'the band office', 'the airstrip', 'the co-op store'],
};
const homeOf = (R, rng) => { const p = HOME[R?.region] || HOME.Ontario; return p[rng.int(0, p.length - 1)]; };

// ------------------------------------------------------------------------------------------------ Question Period
const Q_OPEN = [
  (c) => `my question is for ${c.min}.`,
  (c) => `I have a question for ${c.min}.`,
  (c) => `a question for ${c.min}, and it is not a difficult one.`,
  (c) => `through you to ${c.min}.`,
  (c) => `${cap(c.min)} will know why I am on my feet.`,
  (c) => `I want to ask ${c.min} about ${c.topic}.`,
  (c) => `let me try ${c.min} on ${c.topic}, since the country has had no luck.`,
  (c) => `the people of ${c.riding} asked me to put this to ${c.min}.`,
  (c) => `my question is directed to ${c.min}, who has had ${c.weeksIn} weeks to prepare for it.`,
  (c) => `I rise on ${c.topic}, and I look to ${c.min}.`,
  (c) => `${c.min} was in the House yesterday and said nothing on ${c.topic}. Perhaps today.`,
  (c) => `this is for ${c.min}.`,
  (c) => `on ${c.topic}, to ${c.min}.`,
  (c) => `I will put this to ${c.min} as plainly as I can.`,
  (c) => `it is ${c.month}, and I am still asking ${c.min} about ${c.topic}.`,
  (c) => `${c.min} has heard this question before, which is not the same as having answered it.`,
];
// evidence: each returns a sentence or null when the week does not offer the fact
const Q_EVIDENCE = {
  line: (c) => c.line || null,
  stock: (c, rng) => (c.stock?.length ? c.stock[rng.int(0, c.stock.length - 1)].replace(/\s*(What|When|Will|Does|Has|Can)\b[^.?]*\?\s*$/, '') || null : null),
  rates: (c) => (/rate|mortgage|inflation|price|budget|finance|econom|tax/i.test(`${c.topic} ${c.file}`) ? `The bank rate stands at ${c.F.bank} per cent and prices are rising at ${c.F.pi}.` : null),
  jobs: (c) => (/job|employ|work|region|industr|plant|econom/i.test(`${c.topic} ${c.file}`) ? `There are ${c.F.u} per cent of Canadians without work this ${c.F.month}.` : null),
  prime: (c) => (c.F.prime != null && /rate|mortgage|business|budget|finance|econom/i.test(`${c.topic} ${c.file}`) ? `A small business borrows at prime, and prime is ${c.F.prime} per cent.` : null),
  oil: (c) => (c.F.oil != null && /oil|energy|gas|petro|alberta|west/i.test(`${c.topic} ${c.file}`) ? `Canadian oil sells at $${c.F.oil} a barrel at home and the world pays $${c.F.oilWorld}; somebody will be asked for the difference.` : null),
  dollar: (c) => (c.F.dollar != null && /rate|dollar|trade|finance|econom/i.test(`${c.topic} ${c.file}`) ? `The dollar is at ${c.F.dollar} cents American.` : null),
  headline: (c, rng) => {
    const keys = `${c.topic} ${c.file}`.toLowerCase().split(/\W+/).filter((w) => w.length >= 5);
    const on = c.F.heads.filter((h) => keys.some((k) => h.headline.toLowerCase().includes(k.slice(0, 6))));
    if (on.length) { const h = on[rng.int(0, on.length - 1)]; return `${cap(h.outlet)} put it in a headline: "${h.headline}".`; }
    if (!c.lead || !c.F.heads.length) return null;
    const h = c.F.heads[rng.int(0, c.F.heads.length - 1)];
    return `The front page of ${h.outlet} this week reads "${h.headline}". That is the country this government is supposed to be running.`;
  },
  poll: (c) => (c.F.poll && c.F.poll.lead !== c.F.gov && c.party !== c.F.gov ? `The ${c.F.poll.pollster} has this government at ${c.F.poll.gov} per cent, and the country is trying to tell it something.` : null),
  seats: (c) => (c.F.minority && c.lead ? `This government has ${seatsWord(c.F.govSeats)} in a House where ${c.F.majority} is a majority, and it governs as though it had never counted.` : null),
  division: (c) => (c.F.div ? `This House divided ${c.F.div.yeas} to ${c.F.div.nays} on ${c.F.div.title} only days ago.` : null),
  home: (c, rng) => `At ${homeOf(c.R, rng)} in ${c.riding} they do not read the minister's statements; they read their bills.`,
  home2: (c, rng) => `I was at ${homeOf(c.R, rng)} in ${c.riding} on Saturday. Nobody there asked me about procedure.`,
  weeks: (c) => `The government has been in office ${c.F.weeksIn} weeks, long enough to have a policy on ${c.topic} and to have told somebody what it is.`,
  record: (c) => {
    // the player's own record in the House: a colleague builds on it, an opponent throws it back
    const e = c.F.record.filter((x) => x.kind === 'qp' && /^(asked|answered|directed|set)/.test(x.what)).slice(-1)[0];
    if (!e || !c.F.playerName) return null;
    const mine = c.party === c.F.playerParty;
    if (/^(asked|directed)/.test(e.what)) return mine ? `My colleague ${c.F.playerName} raised ${e.topic || 'this'} in this House and ${e.won === true ? 'the government had no answer' : 'was told to wait'}. The waiting is over.` : null;
    return mine ? null : `${c.F.playerName} told this House all about ${e.topic || 'it'} ${e.won === false ? 'and convinced nobody' : 'not long ago'}. The country is still waiting for the rest.`;
  },
};
const Q_ASK = [
  () => 'Will the minister tell the House what the government intends to do, and when?',
  () => 'When will the House get a straight answer?',
  () => 'Will the government reconsider before more damage is done?',
  (c) => `Can ${c.minShort} name one thing that has changed since this government took office?`,
  (c) => `What does ${c.minShort} intend to do, and on what date?`,
  (c) => `Will ${c.minShort} table the figures today, so the House can judge for itself?`,
  (c) => `Does ${c.minShort} stand by what was promised in the campaign, yes or no?`,
  () => 'Who in the cabinet is responsible, and will that minister stand up?',
  (c) => `Is that the policy of the government, or only the hope of ${c.minShort}?`,
  (c) => `Will ${c.minShort} give the House a date? Not a study, not a review: a date.`,
  (c) => `What does ${c.minShort} say to the people of ${c.riding}, in words they can take to the bank?`,
  (c) => `How much longer does ${c.minShort} expect them to wait?`,
  (c) => `Will ${c.minShort} tell us what it will cost, and who will pay?`,
  () => 'Does the government have a plan, or only sympathy?',
  (c) => `Has ${c.minShort} asked the department for the numbers, and will the House be allowed to see them?`,
  (c) => `Will ${c.minShort} meet the people affected, in ${c.riding}, before the House rises?`,
  () => 'If the answer is no, will the minister at least have the courage to say no?',
  (c) => `Why should anyone believe ${c.minShort} on ${c.topic} this time?`,
  () => 'What changed between the election and the swearing-in?',
  (c) => `Will ${c.minShort} bring legislation before this House, and in which month?`,
];
const Q_SUPP = [
  (c) => `A supplementary, Mr. Speaker. ${cap(c.minShort)} has given the House a speech and not an answer. Yes or no: will there be a plain answer on ${c.topic} before the House rises?`,
  (c) => `A supplementary, Mr. Speaker. ${cap(c.minShort)} says "${c.prev}". The House heard that last week, in the same words. What has changed since?`,
  (c) => `Mr. Speaker, a supplementary. I asked about ${c.topic} and was told about everything else. I will make it shorter: when?`,
  (c) => `A supplementary. If ${c.minShort} will not answer for ${c.topic}, will ${c.minShort} tell the House who in the government will?`,
  (c) => `Mr. Speaker, that was not an answer and ${c.minShort} knows it. One number, one date: will ${c.minShort} give the House either?`,
  (c) => `A supplementary, Mr. Speaker. "${c.prev}" That is the whole of the government's position? Will ${c.minShort} repeat it in ${c.riding}, to their faces?`,
  (c) => `Supplementary, Mr. Speaker. I take it from that answer that nothing will be done on ${c.topic} this ${c.F.month}. Will ${c.minShort} confirm it?`,
  (c) => `A supplementary. ${cap(c.minShort)} is fond of the long view. The people affected by ${c.topic} have a short one. What happens before the end of the month?`,
  (c) => `Mr. Speaker, the same question, since it was not answered: on ${c.topic}, what will the government do, and when will it do it?`,
  (c) => `A supplementary, Mr. Speaker. Is ${c.minShort} telling the House there is no plan, or that there is a plan the House may not see?`,
];
const Q_FRIENDLY = [
  (c) => `Mr. Speaker, my constituents in ${c.riding} have followed the debate on ${c.topic} closely. Could ${c.min} tell the House what the government has done, since the members opposite seem unwilling to hear it?`,
  (c) => `Mr. Speaker, could ${c.min} inform the House of the steps taken on ${c.topic}, steps the members opposite would rather not hear about?`,
  (c) => `Mr. Speaker, the opposition has had a great deal to say about ${c.topic} and very little to propose. Would ${c.min} set the record straight?`,
  (c) => `Mr. Speaker, I was in ${c.riding} on the weekend, and people there asked what the government is doing about ${c.topic}. Could ${c.min} tell them, through me?`,
  (c) => `Mr. Speaker, after ${c.F.weeksIn} weeks in office, could ${c.min} tell the House what has been accomplished on ${c.topic}?`,
  (c) => `Mr. Speaker, there has been much heat on ${c.topic} and not much light. Would ${c.min} give the House the facts?`,
  (c) => `Mr. Speaker, would ${c.min} confirm for the people of ${c.riding} that the government's course on ${c.topic} is unchanged, whatever the members opposite say?`,
  (c) => `Mr. Speaker, my question is a helpful one, which will be a novelty this afternoon. What progress can ${c.min} report on ${c.topic}?`,
];
const A_OPEN = [
  () => 'the honourable member knows better than that.',
  () => 'I thank the honourable member for the question, if not for the tone.',
  () => 'the honourable member has the facts in the wrong order.',
  () => 'that is the same question as last week, and it has the same answer.',
  () => 'I will answer the question the honourable member should have asked.',
  (c) => `the honourable member's party had years to act on ${c.topic} and left the bill for others.`,
  () => 'the honourable member asks for a date. I will give the House a direction.',
  () => 'I am glad to be asked.',
  (c) => `nobody on this side takes ${c.topic} lightly, and nobody on that side took it seriously when they could have.`,
  () => 'let me give the honourable member the part of the story that did not fit in the question.',
  (c) => `the member for ${c.askerRiding} is entitled to the question. The House is entitled to the facts.`,
  () => 'the honourable member is half right, which in this place is a good afternoon.',
  () => 'I will be brief, because the answer is simple.',
  () => 'I have heard that question asked with more conviction.',
  (c) => `the honourable member speaks for ${c.askerRiding}, and I respect that. I speak for a government that must think of every constituency.`,
  () => 'the question assumes a great deal. Let me deal with what is true in it.',
];
const A_BODY = {
  line: (c) => c.govLine || null,
  stock: (c, rng) => (c.stockA?.length ? c.stockA[rng.int(0, c.stockA.length - 1)] : null),
  rates: (c) => (/rate|mortgage|inflation|price|budget|finance|econom|tax/i.test(`${c.topic} ${c.file}`) ? `Rates of ${c.F.bank} per cent were not made in a single season, and they will not be unmade by a slogan. The government's course is restraint, and it will hold to it.` : null),
  jobs: (c) => (/job|employ|work|region|industr|plant|econom/i.test(`${c.topic} ${c.file}`) ? `Unemployment stands at ${c.F.u} per cent. I do not say that is good enough. I say the way down is an economy that employers trust, and that is what this government is building.` : null),
  world: (c) => (/rate|inflation|price of|dollar/i.test(c.topic) ? 'Every government in the western world faces the same pressure. This one will not pretend that borrowed money makes it go away.' : null),
  process: (c) => `The government has set out its course on ${c.topic} in this House, and it will bring its measures forward in the proper way, at the proper time, where every member can vote on them.`,
  work: (c) => `Ministers have been at work on ${c.topic} since the day they were sworn in. The honourable member will see the results in legislation, not in headlines.`,
  listen: (c) => `I have met the people affected by ${c.topic}, in their communities and not only in this city, and the policy will show that somebody listened.`,
  minority: (c) => (c.F.minority ? `In a House where no party has ${seatsWord(c.F.majority)}, the government will govern by putting its program forward and letting every member answer for a vote.` : null),
  poll: (c) => (c.F.poll && c.F.poll.lead === c.F.gov ? `The honourable member may have noticed that the country, when it is asked, prefers this government to the alternative.` : null),
};
const A_CLOSE = [
  () => 'The honourable member will have an answer in due course.',
  () => 'I would invite the honourable member to wait for the legislation.',
  () => 'That is the policy of this government and it has not changed.',
  () => 'I thank the honourable member for the chance to say so again.',
  () => 'When there is more to say, the House will be the first to hear it.',
  (c) => `I would be glad to go to ${c.askerRiding} and say the same thing there.`,
  () => 'The honourable member is welcome to vote against it when the time comes.',
  () => 'I commend the same patience to the benches opposite.',
  () => 'And I notice the honourable member offered no alternative.',
  () => 'The House can judge us on the result, and it will.',
  (c) => (c.seatless ? `The honourable member might take it up with a leader who has yet to find a seat in this House.` : 'The honourable member might take it up with the party that left us the problem.'),
  (c) => (c.F.race && c.F.race.party === c.party ? 'Perhaps the honourable member\'s party will have a position on it once it has a leader.' : 'I look forward to hearing the honourable member\'s own proposal, some day.'),
  () => 'That is my answer today, and it will be my answer tomorrow.',
  () => 'I will write to the honourable member with the particulars.',
  () => 'I say that with respect, and without apology.',
  () => 'I would ask the honourable member to judge us on what we do.',
];
const A_SUPP = [
  () => 'the honourable member asks for yes or no on a question that deserves better than either.',
  () => 'I gave the honourable member an answer. That it was not the answer wanted is another matter.',
  () => 'asking the question louder does not change the answer.',
  () => 'I will say it again, more slowly.',
  () => 'the honourable member wants a headline. I am offering a policy.',
  () => 'when there is a date, the House will have it. There is not one today, and I will not invent one to please the gallery.',
  () => 'the honourable member heard me the first time.',
  () => 'no, and the honourable member knows why.',
];
const A_FRIENDLY = [
  (c) => `I thank the honourable member for the question, and for the work done in ${c.askerRiding}.`,
  () => 'I thank the honourable member, who has followed this file more closely than its critics.',
  () => 'I am glad to have a question on the substance.',
  (c) => `the honourable member for ${c.askerRiding} asks what the members opposite never do: what has actually been done.`,
  () => 'I welcome the question.',
];

const Q_SPECIFIC = ['line', 'stock', 'rates', 'jobs', 'prime', 'oil', 'dollar'], Q_COLOUR = ['headline', 'poll', 'seats', 'division', 'home', 'home2', 'weeks', 'record'];
const A_SPECIFIC = ['line', 'stock', 'rates', 'jobs', 'world'], A_GENERAL = ['process', 'work', 'listen', 'minority', 'poll'];
/** Pick the evidence for a question: one or two facts the week really offers, never the same kind twice in a row. */
function evidence(state, rng, pool, c, key, n = 1, only = null) {
  const kinds = only || Object.keys(pool);
  const out = [];
  const tried = new Set();
  for (let guard = 0; guard < 10 && out.length < n && tried.size < kinds.length; guard++) {
    const k = fresh(state, rng, key, kinds.filter((x) => !tried.has(x)));
    tried.add(k);
    const s = pool[k](c, rng);
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}
/** A question's evidence: something about the file itself first, then (for a leader) something from the week. */
function questionEvidence(state, rng, c, n) {
  const spec = evidence(state, rng, Q_EVIDENCE, c, 'qp.ev.s', 1, Q_SPECIFIC);
  const colour = n > 1 || !spec.length || rng.chance(0.35) ? evidence(state, rng, Q_EVIDENCE, c, 'qp.ev.c', 1, Q_COLOUR) : [];
  return (n > 1 ? [...spec, ...colour] : spec.length && !colour.length ? spec : colour.length ? colour : spec).slice(0, n).join(' ');
}
/** An answer's substance: the government's line on the file when it has one; a general defence when it has not. */
function answerBody(state, rng, c) {
  const spec = evidence(state, rng, A_BODY, c, 'qp.abody.s', 1, A_SPECIFIC);
  if (spec.length) return spec[0];
  return evidence(state, rng, A_BODY, c, 'qp.abody.g', 1, A_GENERAL).join(' ');
}
// a short whole sentence of the answer just given, for a supplementary to throw back (the last one, else the first)
function quotable(answer) {
  const sents = strip(answer || '').split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter((x) => x && !/^\(/.test(x));
  const ok = (x) => x && x.split(/\s+/).length <= 16 && x.split(/\s+/).length >= 4;
  const pick = ok(sents[sents.length - 1]) ? sents[sents.length - 1] : ok(sents[0]) ? sents[0] : null;
  return pick ? pick.replace(/^[a-z]/, (m) => m.toUpperCase()).replace(/[.]$/, '') : null;
}
const strip = (t) => String(t || '').replace(/^Mr\. Speaker,\s*/i, '');
const mrSpeaker = (t) => `Mr. Speaker, ${/^(I|Mr|Canada|Canadian|Quebec|[A-Z][a-z]+ [A-Z])/.test(t) && !/^(The|A|An|Every|There|This|That|We|Our|It|When|If|In|Let|My|On|Through|Nobody|Ministers|Rates|Unemployment|No|Asking|Negotiations|Foreign)\b/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1)}`;

/**
 * One exchange in Question Period, in words. x: {party, lead, supp, friendly, topic:{id,file,title,q?,a?,lines?},
 * askerRiding, R (the asker's riding), min ("the Minister of Finance"), prevAnswer?, seatless (the asker's party
 * leader has no seat)}. F = sceneFacts(state, world).
 */
export function composeExchange(state, rng, x, F) {
  const t = x.topic;
  const minShort = /Prime Minister/.test(x.min) ? 'the Prime Minister' : 'the minister';
  const c = { F, party: x.party, lead: x.lead, topic: t.title, file: t.file, min: x.min, minShort, riding: x.askerRiding || 'my constituency', askerRiding: x.askerRiding || 'the honourable member\'s constituency', R: x.R || null, weeksIn: F.weeksIn, month: F.month, line: ['PC', 'LIB', 'NDP'].includes(x.party) ? t.lines?.[x.party] || null : null, stock: t.q || null, govLine: t.lines?.[F.gov] || null, stockA: t.a || null, seatless: !!x.seatless, prev: quotable(x.prevAnswer) };
  let q;
  if (x.friendly) q = novel(state, () => fresh(state, rng, 'qp.friendly', Q_FRIENDLY)(c));
  else if (x.supp) q = novel(state, () => { for (let i = 0; i < 6; i++) { const t0 = fresh(state, rng, 'qp.supp', Q_SUPP)(c); if (c.prev || !/"null"|"undefined"|""/.test(t0)) return t0.replace(/"(null|undefined)"/g, 'what we have just heard'); } return Q_SUPP[0](c); });
  else q = novel(state, () => `Mr. Speaker, ${fresh(state, rng, 'qp.open', Q_OPEN)(c)} ${questionEvidence(state, rng, c, x.lead ? 2 : 1)} ${fresh(state, rng, 'qp.ask', Q_ASK)(c)}`);
  let a;
  if (x.friendly) a = novel(state, () => `${mrSpeaker(fresh(state, rng, 'qp.afriendly', A_FRIENDLY)(c))} ${answerBody(state, rng, c)}`);
  else if (x.supp) a = novel(state, () => `${mrSpeaker(fresh(state, rng, 'qp.asupp', A_SUPP)(c))} ${fresh(state, rng, 'qp.aclose', A_CLOSE)(c)}`);
  else a = novel(state, () => `${mrSpeaker(fresh(state, rng, 'qp.aopen', A_OPEN)(c))} ${answerBody(state, rng, c)} ${fresh(state, rng, 'qp.aclose', A_CLOSE)(c)}`);
  return { q, a };
}

// the player's own choices on the floor, in fresh words each week
const P_SHARP = [
  (c, ev) => `Mr. Speaker, my question is for ${c.min}. ${ev} ${c.ask}`,
  (c, ev) => `Mr. Speaker, ${ev} That is the record. I ask ${c.min}: ${low(c.ask)}`,
  (c, ev) => `Mr. Speaker, ${c.min} has had ${c.weeksIn} weeks. ${ev} ${c.ask}`,
  (c, ev) => `Mr. Speaker, a plain question for ${c.min} on ${c.topic}. ${ev} ${c.ask}`,
  (c, ev) => `Mr. Speaker, ${ev} I did not write those facts; the government did. ${c.ask}`,
];
const P_RIDING = [
  (c) => `Mr. Speaker, in ${c.riding} people do not follow the minister's statements; they follow their bills. What does ${c.minShort} say to a family in ${c.riding} about ${c.topic}, in words they can take to the bank?`,
  (c) => `Mr. Speaker, I was at ${c.home} in ${c.riding} on Saturday, and ${c.topic} was all anyone wanted to talk about. What may I tell them, on the authority of ${c.minShort}?`,
  (c) => `Mr. Speaker, ${c.riding} is a long way from the minister's office. Will ${c.minShort} come to ${c.riding}, stand at ${c.home}, and explain the government's course on ${c.topic} to the people who live with it?`,
  (c) => `Mr. Speaker, a question from ${c.riding}, where ${c.topic} is not a debate but a monthly bill. What will be different for them by the end of ${c.month}?`,
  (c) => `Mr. Speaker, the people at ${c.home} in ${c.riding} asked me a question I could not answer, so I will ask ${c.min}: on ${c.topic}, what is the government going to do for a town like theirs?`,
  (c) => `Mr. Speaker, there are families in ${c.riding} who have done everything asked of them and are falling behind all the same. On ${c.topic}, what does ${c.minShort} have for them besides patience?`,
];
const P_LINE_OPP = [
  (c) => `Mr. Speaker, ${c.minShort} has had every chance to act on ${c.topic} and has taken none of them. Will ${c.minShort} now admit the policy has failed?`,
  (c) => `Mr. Speaker, ${c.line || `the government has no policy on ${c.topic} that survives a second question.`} Will ${c.minShort} admit as much to the House?`,
  (c) => `Mr. Speaker, on ${c.topic} the government promised one thing in the campaign and has delivered another. Which of the two does ${c.minShort} defend today?`,
  (c) => `Mr. Speaker, ${c.weeksIn} weeks, and on ${c.topic} nothing. Is ${c.minShort} proud of that record?`,
  (c) => `Mr. Speaker, my party has said from the beginning what should be done on ${c.topic}. ${c.line || ''} Will the government now do it?`,
];
const P_LINE_GOV = [
  (c) => `Mr. Speaker, could ${c.min} inform the House of the steps the government has taken on ${c.topic}, steps the members opposite would rather not hear about?`,
  (c) => `Mr. Speaker, the people of ${c.riding} have heard a great deal from the opposition on ${c.topic}. Would ${c.min} tell them what the government has actually done?`,
  (c) => `Mr. Speaker, would ${c.min} confirm that the government's course on ${c.topic} is unchanged, whatever was said across the floor this afternoon?`,
  (c) => `Mr. Speaker, could ${c.min} set out for the House, and for my constituents in ${c.riding}, the progress made on ${c.topic} in ${c.weeksIn} weeks?`,
];
const P_STRAIGHT = [
  (c) => `Mr. Speaker, I will give the honourable member a direct answer. On ${c.topic} the government has a course, it has set it out in this House, and I am prepared to be judged on the results.${c.fig ? ` ${c.fig}` : ''}`,
  (c) => `Mr. Speaker, the honourable member is entitled to a straight answer and will have one. ${c.fig || `On ${c.topic} the government will act, and it will act in this session.`} ${c.govLine ? c.govLine.split(/(?<=[.!?])\s+/)[0] : 'That is the policy, and the House will vote on it.'}`,
  (c) => `Mr. Speaker, here is where things stand on ${c.topic}. ${c.fig || 'The work is under way and the measures are being drafted.'} I will bring the legislation to this House, and the honourable member can vote as conscience directs.`,
  (c) => `Mr. Speaker, I will not dodge it. ${c.govLine || `The government's position on ${c.topic} is the one it took to the country.`} I am responsible for it, and I will answer for it here.`,
];
const P_ATTACK = [
  (c) => `Mr. Speaker, the honourable member's party had years to act on ${c.topic} and left the bill for others. I will take no lectures from the benches that wrote the problem.`,
  (c) => `Mr. Speaker, I have listened to the honourable member on ${c.topic}, and I have one question in return: where was all this conviction when the party opposite sat on this side?`,
  (c) => `Mr. Speaker, the honourable member has a great many questions about ${c.topic} and not one proposal. The country noticed that at the last election. It will notice again.`,
  (c) => `Mr. Speaker, the party opposite governed for years and discovered ${c.topic} on the day it lost. I am content to let the House weigh that record against ${c.weeksIn} weeks of ours.`,
];
const P_DEFLECT = [
  () => 'Mr. Speaker, the honourable member will have the government\'s answer when the government is ready to give it, and not a day before.',
  (c) => `Mr. Speaker, the matter of ${c.topic} is under review, and I will not prejudge the review to oblige the honourable member.`,
  (c) => `Mr. Speaker, I have nothing to add today to what the government has already said on ${c.topic}.`,
  () => 'Mr. Speaker, the honourable member will understand that I do not conduct the business of the government from this spot in forty-five seconds.',
];
/** The words for the player's own turn: {sharp, riding, line} for a question, {straight, attack, deflect} for an answer. */
export function composeChoices(state, rng, x, F, { answer = false, own = false } = {}) {
  const t = x.topic;
  const minShort = /Prime Minister/.test(x.min) ? 'the Prime Minister' : 'the minister';
  const c = { F, party: x.party, lead: x.lead, topic: t.title, file: t.file, min: x.min, minShort, riding: x.askerRiding || 'my constituency', R: x.R || null, weeksIn: F.weeksIn, month: F.month, line: t.lines?.[x.party] || null, stock: t.q || null, govLine: t.lines?.[F.gov] || null };
  c.home = homeOf(c.R, rng);
  if (answer) {
    c.fig = [A_BODY.rates(c), A_BODY.jobs(c)].filter(Boolean)[0] || null;
    return { straight: novel(state, () => fresh(state, rng, 'p.straight', P_STRAIGHT)(c)), attack: novel(state, () => fresh(state, rng, 'p.attack', P_ATTACK)(c)), deflect: novel(state, () => fresh(state, rng, 'p.deflect', P_DEFLECT)(c)) };
  }
  c.ask = fresh(state, rng, 'qp.ask', Q_ASK)(c);
  const ev = questionEvidence(state, rng, c, 2);
  return {
    sharp: novel(state, () => fresh(state, rng, 'p.sharp', P_SHARP)(c, ev)),
    riding: novel(state, () => fresh(state, rng, 'p.riding', P_RIDING)(c)),
    line: novel(state, () => fresh(state, rng, own ? 'p.linegov' : 'p.lineopp', own ? P_LINE_GOV : P_LINE_OPP)(c)),
  };
}

// how the minister meets the player's question, and how the House takes the player's answer
const R_SHARP_WON = [
  (c) => `Mr. Speaker, the honourable member will appreciate that I cannot answer that today. (${c.minName} is on the way down before the sentence ends.)`,
  () => 'Mr. Speaker, I will have to get back to the House on that. (From your own benches: "When?")',
  (c) => `Mr. Speaker, the honourable member has asked a serious question and I will not pretend otherwise. I will take it as notice and return to the House. (${c.minName} sits down quickly; the benches behind are quiet.)`,
  (c) => `Mr. Speaker, I do not have that figure with me. I will get it for the honourable member. (A murmur on the government side; ${c.minName} does not look up.)`,
  (c) => `Mr. Speaker, the honourable member raises a point the government is aware of. I will have more to say shortly. (It is not an answer, and the House knows it.)`,
  (c) => `Mr. Speaker, I would want to look at what the honourable member has quoted before I reply. (${c.minName} glances at the officials' gallery. Nobody there moves.)`,
  (c) => `Mr. Speaker, I am advised that the matter is being looked into. (Shouts of "By whom?" ${c.minName} sits.)`,
];
const R_SHARP_LOST = [
  (c) => `Mr. Speaker, I am told the honourable member wrote that question personally, which explains a good deal. On ${c.topic} the answer is unchanged. (Laughter.)`,
  () => 'Mr. Speaker, the honourable member has confused volume with evidence. (The Speaker calls for order, mostly on your side.)',
  () => 'Mr. Speaker, I have heard that question asked better, and by members with a firmer grip on the facts. The answer is the one I gave yesterday. (Laughter on the government side.)',
  (c) => `Mr. Speaker, the honourable member should check the arithmetic before reading it into the record. On ${c.topic} the facts are the opposite of what was just said. (Desks thump behind the minister.)`,
  () => 'Mr. Speaker, that was a speech in search of a question. When the honourable member finds one, I will answer it. (Laughter.)',
  (c) => `Mr. Speaker, I am always glad to hear from the honourable member, whose own party's record on ${c.topic} I have here, and will read if provoked. (The government benches enjoy that.)`,
  () => 'Mr. Speaker, the honourable member has been badly briefed, and I say that in sympathy. (The minister sits to applause from the benches behind.)',
];
const R_RIDING = [
  (c) => `Mr. Speaker, I take the point about ${c.riding}. If the honourable member will give me a week, I will give the member an answer worth taking home.`,
  () => 'Mr. Speaker, that is the kind of question this House should hear more often. I will look into the case personally.',
  (c) => `Mr. Speaker, I have family who would recognize the place the honourable member describes. I will see that ${c.riding} is not overlooked.`,
  (c) => `Mr. Speaker, the honourable member asks on behalf of ${c.riding}, and I will answer to ${c.riding}: my officials will be there before the month is out.`,
  () => 'Mr. Speaker, I know the honourable member\'s constituency and the people in it. I will write to the member with the particulars this week.',
  (c) => `Mr. Speaker, I would be glad to visit ${c.riding} and hear it for myself. My office will be in touch with the honourable member.`,
  (c) => `Mr. Speaker, the honourable member speaks well for ${c.riding}. I will look at the case and reply in writing.`,
  (c) => `Mr. Speaker, that is a fair question about real people, and I will give it a real answer: let the honourable member send me the names, and my department will act on them.`,
];
const R_LINE_OWN = [
  () => 'Mr. Speaker, I welcome the question, which gives me the chance to read the record into the record. (The answer is long. The opposition counts the pages aloud.)',
  (c) => `Mr. Speaker, the honourable member's constituents are well served. (${c.minName} then serves them four minutes of the department's achievements.)`,
  (c) => `Mr. Speaker, I thank the honourable member for an excellent question. (${c.minName} reads the prepared answer; the opposition groans.)`,
  (c) => `Mr. Speaker, I am delighted to be asked. (${c.minName} has the answer on a card. It runs to four paragraphs.)`,
  () => 'Mr. Speaker, the honourable member has followed this file closely, and the answer is a good one. (Groans opposite; "Who wrote it?")',
];
const R_LINE_OPP = [
  (c) => `Mr. Speaker, the honourable member's leader could have asked that. It would have had the same answer: on ${c.topic}, the policy stands.`,
  () => 'Mr. Speaker, no. (The benches around you supply the rest: "Shame!")',
  (c) => `Mr. Speaker, the honourable member asks whether the policy has failed. It has barely begun, and on ${c.topic} I will take the judgement of the country over the judgement of the benches opposite.`,
  () => 'Mr. Speaker, the honourable member reads well. The policy has not failed and will not be changed. (Shouts of "Answer!" from the benches around you.)',
  (c) => `Mr. Speaker, I have heard that line from three of the honourable member's colleagues this week. It has not improved. On ${c.topic}, the government's course stands.`,
  () => 'Mr. Speaker, the honourable member delivers the party line with conviction. I will reply with the government\'s, which has the advantage of being in force.',
];
export function composeReply(state, rng, kind, c) {
  const pool = { sharp_won: R_SHARP_WON, sharp_lost: R_SHARP_LOST, riding: R_RIDING, line_own: R_LINE_OWN, line_opp: R_LINE_OPP }[kind] || R_RIDING;
  return novel(state, () => fresh(state, rng, `r.${kind}`, pool)(c));
}

// ------------------------------------------------------------------------------------------------ debates
const D_TOPICS = {
  economy: { title: 'The economy', fig: (F) => `inflation at ${F.pi} per cent and ${F.u} per cent out of work` },
  rates: { title: 'Interest rates and the family budget', fig: (F) => `a bank rate of ${F.bank} per cent` },
  unity: { title: 'National unity', fig: () => 'Quebec\'s place in the country' },
  energy: { title: 'Energy and the price of oil', fig: (F) => (F.oil != null ? `oil at $${F.oil} a barrel at home` : 'the price of oil') },
  jobs: { title: 'Jobs', fig: (F) => `${F.u} per cent unemployment` },
  regions: { title: 'The regions', fig: () => 'the towns that feel forgotten' },
  govern: { title: 'Who should govern', fig: (F) => (F.poll ? `a country the ${F.poll.pollster} says is divided` : 'a divided country') },
};
const D_STRONG = [
  (c) => `${c.name} sets out a plan for ${c.fig} in ninety seconds and does not look at notes.`,
  (c) => `${c.name} turns to ${c.rival} and asks which of the three positions ${c.rivalParty} took on ${c.low} is the one in force tonight. There is no good answer, and none is given.`,
  (c) => `${c.name} speaks straight into the camera about ${c.fig}, and the studio goes quiet.`,
  (c) => `${c.name} has the line of the round: "You can have ${c.rival}'s explanation or you can have a plan. I brought the plan."`,
  (c) => `${c.name} lets ${c.rival} finish, waits a beat, and takes the answer apart in three sentences.`,
  (c) => `${c.name} answers the question that was asked on ${c.low}, which sets the answer apart from the others at once.`,
  (c) => `${c.name} puts a figure on it, ${c.fig}, and dares the others to dispute it. Nobody does.`,
  (c) => `${c.name} is the only one on the stage who sounds like someone who has met a voter this week.`,
  (c) => `${c.name} takes the hardest question of the night on ${c.low} and makes it look like the one that was hoped for.`,
];
const D_MID = [
  (c) => `${c.name} holds the line on ${c.low} without giving anyone a headline.`,
  (c) => `${c.name} gives the expected answer on ${c.low}, competently.`,
  (c) => `${c.name} spends the round on ${c.partyAdj} ground and stays there.`,
  (c) => `${c.name} lands one point on ${c.rival} and takes one in return.`,
  (c) => `${c.name} is steady on ${c.low}: nothing a newscast will use, nothing an opponent can.`,
  (c) => `${c.name} recites the platform on ${c.low} and is not interrupted.`,
  (c) => `${c.name} keeps to the script, and the script is adequate.`,
  (c) => `${c.name} gets through ${c.low} with the party's position intact and the clock run down.`,
];
const D_WEAK = [
  (c) => `${c.name} is pressed twice by ${c.rival} on the cost of the platform and has no figure.`,
  (c) => `${c.name} is caught between two audiences on ${c.low} and satisfies neither.`,
  (c) => `${c.name} runs out of time in mid-sentence as the moderator cuts in.`,
  (c) => `${c.name} answers a question about ${c.low} that nobody asked, and ${c.rival} says so.`,
  (c) => `${c.name} reaches for a prepared line on ${c.low} and it arrives a moment after the laugh it was meant to get.`,
  (c) => `${c.name} is on the defensive from the first question, with ${c.fig} read back by all sides.`,
  (c) => `${c.name} loses the thread on ${c.low} and looks at the notes for it.`,
  (c) => `${c.name} lets ${c.rival} have the last word, which is the one thing the briefing book said not to do.`,
];
const D_PLAYER = {
  attack: { strong: (c) => `${c.name} goes straight at ${c.rival} on ${c.low}: the record, the dates, the cost. ${c.rival} is still answering when the bell goes.`, weak: (c) => `${c.name} goes after ${c.rival} on ${c.low} and overreaches; ${c.rival} smiles, waits, and gets the better of the exchange.` },
  statesman: { strong: (c) => `${c.name} declines the bait from ${c.rival}, speaks about ${c.fig} as a Prime Minister would, and looks the part.`, weak: (c) => `${c.name} stays above the fight on ${c.low}, so far above it that the round goes on without ${c.last}.` },
  kitchen: { strong: (c) => `${c.name} ignores the other podiums and talks to the people at home about ${c.fig}, in words from a kitchen table.`, weak: (c) => `${c.name} talks past the panel to the kitchen table on ${c.low}, and the panel notices that the question went unanswered.` },
};
/**
 * The leaders' debate, round by round, from the result the engine already decided. leaders: [{party, name, player}];
 * effects: {party: number}; live issue ids pick the rounds. Returns [{topic, lines: [{party, text, best}]}].
 */
export function composeDebate(state, world, rng, { leaders, effects, issues = [], style = null, partyAdj = (k) => k }) {
  const F = sceneFacts(state, world);
  const pool = ['economy', 'rates', 'jobs', 'energy', 'unity', 'regions'];
  const liked = new Set();
  for (const id of issues) { if (/oil|gas|petro|energy/.test(id)) liked.add('energy'); if (/referendum|unity|west/.test(id)) liked.add('unity'); if (/mortgage|inflation|rates/.test(id)) liked.add('rates'); if (/unemploy|job/.test(id)) liked.add('jobs'); if (/fish|west|region/.test(id)) liked.add('regions'); }
  const first = [...liked].slice(0, 2);
  while (first.length < 2) { const k = fresh(state, rng, 'deb.topic', pool.filter((x) => !first.includes(x))); first.push(k); }
  const rounds = [...first, 'govern'];
  return rounds.map((tid, ri) => {
    const T = D_TOPICS[tid];
    const sc = leaders.filter((l) => effects[l.party] != null).map((l) => ({ l, s: effects[l.party] + rng.normal(0, 0.7) })).sort((a, b) => b.s - a.s);
    return { topic: T.title, lines: sc.map((x, i) => {
      const rival = sc[i === 0 ? Math.min(1, sc.length - 1) : 0].l;
      const c = { name: x.l.name, last: String(x.l.name).split(' ').slice(-1)[0], rival: rival.name, rivalParty: `the ${partyAdj(rival.party)}s`, partyAdj: partyAdj(x.l.party), low: low(T.title), fig: T.fig(F) };
      const rank = i === 0 ? 'strong' : i === sc.length - 1 && sc.length > 2 ? 'weak' : 'mid';
      const mine = x.l.player && style && D_PLAYER[style]?.[rank];
      const text = mine ? mine(c) : novel(state, () => fresh(state, rng, `deb.${rank}`, { strong: D_STRONG, mid: D_MID, weak: D_WEAK }[rank])(c));
      return { party: x.l.party, text, best: i === 0, ri };
    }) };
  });
}

// a leadership debate, as the papers' one paragraph on it
const RD_FORMS = [
  (c) => `The ${c.nth} all-candidates debate, in ${c.city}: ${c.win} is judged the winner; ${c.lose} has a difficult night.`,
  (c) => `${c.city}, the ${c.nth} debate: ${c.win} wins the room on "${c.plank}"; ${c.lose} is asked twice how to pay for a promise and answers once.`,
  (c) => `In ${c.city} the candidates debate for the ${c.nth} time. ${c.win} draws the only standing ovation; ${c.lose} leaves by the side door.`,
  (c) => `The ${c.nth} debate, ${c.city}: ${c.second ? `${c.win} and ${c.second} go at each other over the party's future` : `${c.win} has the stage`} and ${c.win} gets the better of it. ${c.lose} is a spectator for most of the night.`,
  (c) => `Delegates in ${c.city} see the ${c.nth} debate turn on one exchange: ${c.win} asks ${c.lose} to name a riding the party can win next time, and the pause is the story.`,
  (c) => `${c.city} hosts the ${c.nth} debate. The reporters' scorecards agree on ${c.win}; they agree, less kindly, on ${c.lose}.`,
  (c) => `The ${c.nth} debate, in a hot hall in ${c.city}: ${c.win} is crisp on "${c.plank}"; ${c.lose} reads from notes and the hall drifts.`,
  (c) => `${c.win} takes the ${c.nth} debate in ${c.city} without raising a voice. ${c.lose} raises one, and it does not help.`,
];
export function composeRaceDebate(state, rng, c) { return novel(state, () => fresh(state, rng, 'race.debate', RD_FORMS)(c)); }

const RT_FORMS = [
  (c) => `${c.name} speaks to ${c.n} party members in ${c.city}: ${c.plank}.`,
  (c) => `${c.city}: ${c.name} fills a Legion hall (${c.n} by the organizers' count) and stays an hour shaking hands. The pitch: ${c.plank}.`,
  (c) => `${c.name} is in ${c.city}, where ${c.n} members hear the case for ${c.plank}.`,
  (c) => `A breakfast in ${c.city} for ${c.name}: ${c.n} tickets sold, and a speech on ${c.plank}.`,
  (c) => `${c.name} tours ${c.city} riding associations in one day and tells ${c.n} members that the party needs ${c.plank}.`,
  (c) => `In ${c.city}, ${c.name} takes questions from ${c.n} delegates for two hours. Most are about ${c.plank}.`,
  (c) => `${c.name}'s campaign reaches ${c.city}: ${c.n} in a church basement, a borrowed microphone, and ${c.plank}.`,
  (c) => `${c.n} turn out in ${c.city} for ${c.name}, whose stump speech now ends with ${c.plank}.`,
];
export function composeRaceTour(state, rng, c) { return novel(state, () => fresh(state, rng, 'race.tour', RT_FORMS)(c)); }

export const INTERVIEW_LINES = [
  'says the party lost touch with the people who knock on doors for it', 'refuses three times to criticize the outgoing leader and makes news by refusing', 'sets out a plan for the first hundred days',
  'admits the campaign is behind and says conventions are won on the floor', 'argues the next election will be won in Ontario and Quebec or not at all', 'says the party must stop fighting the last election',
  'names the three ridings the party must win back and how', 'promises every candidate for the nomination an open contest', 'will not say who gets the second-ballot support, and smiles at the question',
  'says caucus will be consulted before decisions and not informed after them', 'calls the delegate count in the papers "somebody else\'s arithmetic"', 'says the party owes the country an apology and a platform, in that order',
  'talks for an hour about the regions and ten minutes about the rivals', 'says the front-runner has peaked, and offers no evidence', 'concedes the organization started late and says the message did not',
  'argues that a leader without enemies has not led anything', 'describes the first cabinet without naming anyone in it', 'says the party can afford one more defeat but not two',
];
export const TOUR_LINES = [
  'a rally that fills the arena', 'a main-street walk with more cameras than voters', 'a factory gate at shift change', 'a town hall that runs an hour over', 'a breakfast with the riding executive and a noon-hour rally',
  'a seniors\' residence, then a plant tour', 'an open-line radio hour that makes the national news', 'a curling-club supper for four hundred', 'a whistle-stop from the back of the campaign bus', 'a shopping-mall walkabout and a speech from a flatbed truck',
  'a farm kitchen for the cameras, then a co-op hall', 'a university auditorium with hecklers in the balcony', 'a dockside speech in the rain', 'a service-club lunch and an editorial board', 'a high-school gymnasium with the band playing',
  'a union hall that was not on the schedule', 'a hockey rink between periods', 'a hospital visit kept short, then a rally kept long',
];
