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
/** The sentences of a line, for the sentence memory (the address to the Chair and stage directions are not counted). */
const sentsOf = (t) => String(t || '').replace(/\([^)]*\)/g, ' ').replace(/^(?:A supplementary|Supplementary)?,?\s*Mr\. Speaker[,.]?\s*(?:a supplementary\.)?/i, '').split(/(?<=[.!?])\s+/).map((x) => x.trim().toLowerCase().replace(/^mr\. speaker,\s*/, '')).filter((x) => x.split(/\s+/).length >= 5);
/** How many of a line's sentences the House has heard lately (a ring of about a thousand sentences, kept in the save). */
function staleSentences(state, text) {
  const ring = (((state.live ||= {}).said ||= {})._sents ||= []);
  let n = 0;
  for (const s of sentsOf(text)) if (ring.includes(hashStr(s))) n++;
  return n;
}
function rememberSentences(state, text) {
  const ring = (((state.live ||= {}).said ||= {})._sents ||= []);
  for (const s of sentsOf(text)) { const h = hashStr(s); if (!ring.includes(h)) ring.push(h); }
  if (ring.length > 1100) ring.splice(0, ring.length - 1100);
}
/** Compose with `make()` up to seven times and keep the version with the fewest sentences already heard. */
function novel(state, make) {
  let best = '', bestN = Infinity;
  for (let i = 0; i < 7; i++) {
    const out = make();
    const n = staleSentences(state, out) + (i < 6 && !unsaidPeek(state, out) ? 3 : 0);
    if (n < bestN) { best = out; bestN = n; }
    if (n === 0) break;
  }
  unsaid(state, best);
  rememberSentences(state, best);
  return afterSpeaker(best.replace(/\s+/g, ' ').replace(/ ([.,;?!])/g, '$1').trim());
}
const unsaidPeek = (state, text) => !(((state.live ||= {}).said ||= {})._lines || []).includes(hashStr(String(text)));
/** One of a party's lines on the day's subject, a different one each time while there is a choice. */
function pickLine(state, rng, t, party) {
  const L = t?.lines?.[party];
  if (!L) return null;
  if (typeof L === 'string') return L;
  if (!L.length) return null;
  return fresh(state, rng, `qp.line.${t.id || t.title}.${party}`, L);
}
const ECON = /rate|mortgage|inflation|price|budget|finance|econom|tax|deficit|recession|restraint|debt/i;
const WORK = /job|employ|work|region|industr|plant|econom|recession|auto|fish/i;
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
    weeksIn: Math.max(1, since), month, record: rec, qpBefore: (state.live?.said?.['qp.open'] || []).length > 12, playerName: state.player?.name, playerParty: state.player?.party,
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
  (c) => `${c.min} has a department, a budget and a view of the river. I would like to hear a policy on ${c.topic}.`,
  (c) => `I have a short question for ${c.min}, and I would settle for a short answer.`,
  (c) => `through you, a question to ${c.min} on ${c.topic}, which the government would prefer the House forgot.`,
  (c) => `the House is waiting on ${c.min}, and so is ${c.riding}.`,
  (c) => `I return to ${c.topic}, because ${c.min} has not.`,
  (c) => `${c.min} may have seen what was said about ${c.topic} this week. My question concerns what was not said.`,
  (c) => `a question about ${c.topic}, for whichever minister is answering for it today. I believe it is ${c.min}.`,
  (c) => `I address ${c.min}, in the hope that ${c.month} is the month for answers.`,
  (c) => `this concerns ${c.topic}, and it is for ${c.min}.`,
  (c) => `my constituents in ${c.riding} have a question for ${c.min}, and they have lent it to me.`,
  (c) => `${c.min} will have been briefed on ${c.topic} this morning. The House would like the same courtesy.`,
  (c) => `I wish to put a matter to ${c.min} that will not wait for the estimates.`,
];
// evidence: each kind is one or more ways of putting a fact the week really offers (null when it does not)
const Q_EVIDENCE = {
  line: (c) => c.line || null,
  stock: (c, rng) => (c.stock?.length ? c.stock[rng.int(0, c.stock.length - 1)].replace(/\s*(What|When|Will|Does|Has|Can)\b[^.?]*\?\s*$/, '') || null : null),
  rates: [
    (c) => (ECON.test(`${c.topic} ${c.file}`) ? `The bank rate stands at ${c.F.bank} per cent and prices are rising at ${c.F.pi}.` : null),
    (c) => (ECON.test(`${c.topic} ${c.file}`) ? `Prices are up ${c.F.pi} per cent in a year, and the Bank of Canada is lending at ${c.F.bank}.` : null),
    (c) => (ECON.test(`${c.topic} ${c.file}`) ? `At a bank rate of ${c.F.bank} per cent, a family renewing a mortgage this ${c.F.month} finds out what the government's policy costs.` : null),
  ],
  jobs: [
    (c) => (WORK.test(`${c.topic} ${c.file}`) ? `${c.F.u} per cent of the labour force is without work this ${c.F.month}.` : null),
    (c) => (WORK.test(`${c.topic} ${c.file}`) ? `The unemployment rate is ${c.F.u} per cent, and every tenth of a point has an address.` : null),
    (c) => (WORK.test(`${c.topic} ${c.file}`) ? `Statistics Canada puts unemployment at ${c.F.u} per cent. In ${c.riding} they put it more plainly.` : null),
  ],
  prime: [
    (c) => (c.F.prime != null && /rate|mortgage|business|budget|finance|econom|farm|debt/i.test(`${c.topic} ${c.file}`) ? `A small business borrows at prime, and prime is ${c.F.prime} per cent.` : null),
    (c) => (c.F.prime != null && /rate|mortgage|business|budget|finance|econom|farm|debt/i.test(`${c.topic} ${c.file}`) ? `The banks' best customers pay ${c.F.prime} per cent. Nobody in ${c.riding} is a best customer.` : null),
  ],
  oil: [
    (c) => (c.F.oil != null && /oil|energy|gas|petro|alberta|west/i.test(`${c.topic} ${c.file}`) ? `Canadian oil sells at $${c.F.oil} a barrel at home and the world pays $${c.F.oilWorld}; somebody will be asked for the difference.` : null),
    (c) => (c.F.oil != null && /oil|energy|gas|petro|alberta|west/i.test(`${c.topic} ${c.file}`) ? `The world price of oil is $${c.F.oilWorld} a barrel and ours is $${c.F.oil}. The House would like to know how long that lasts, and who decides.` : null),
  ],
  dollar: [
    (c) => (c.F.dollar != null && /rate|dollar|trade|finance|econom|auto|deficit/i.test(`${c.topic} ${c.file}`) ? `The dollar is at ${c.F.dollar} cents American.` : null),
    (c) => (c.F.dollar != null && /rate|dollar|trade|finance|econom|auto|deficit/i.test(`${c.topic} ${c.file}`) ? `A Canadian dollar buys ${c.F.dollar} American cents this week, which is the market's opinion of the government's.` : null),
  ],
  headline: (c, rng) => {
    const keys = `${c.topic} ${c.file}`.toLowerCase().split(/\W+/).filter((w) => w.length >= 5);
    const on = c.F.heads.filter((h) => keys.some((k) => h.headline.toLowerCase().includes(k.slice(0, 6))));
    if (on.length) { const h = on[rng.int(0, on.length - 1)]; return rng.chance(0.5) ? `${cap(h.outlet)} put it in a headline: "${h.headline}".` : `I have ${h.outlet} here, and the headline is "${h.headline}".`; }
    if (!c.lead || !c.F.heads.length) return null;
    const h = c.F.heads[rng.int(0, c.F.heads.length - 1)];
    return rng.chance(0.5) ? `The front page of ${h.outlet} this week reads "${h.headline}". That is the country this government is supposed to be running.` : `"${h.headline}": that was ${h.outlet} this week, and nobody on the treasury benches has denied it.`;
  },
  poll: [
    (c) => (c.F.poll && c.F.poll.lead !== c.F.gov && c.party !== c.F.gov ? `The ${c.F.poll.pollster} has this government at ${c.F.poll.gov} per cent, and the country is trying to tell it something.` : null),
    (c) => (c.F.poll && c.F.poll.lead !== c.F.gov && c.party !== c.F.gov ? `At ${c.F.poll.gov} per cent in the ${c.F.poll.pollster}, the government might ask itself who still believes it on ${c.topic}.` : null),
  ],
  seats: [
    (c) => (c.F.minority && c.lead ? `This government has ${seatsWord(c.F.govSeats)} in a House where ${c.F.majority} is a majority, and it governs as though it had never counted.` : null),
    (c) => (c.F.minority && c.lead ? `The government is ${c.F.short} short of a majority. It might try listening to the ${c.F.total - c.F.govSeats} members it needs.` : null),
  ],
  division: [
    (c) => (c.F.div ? `This House divided ${c.F.div.yeas} to ${c.F.div.nays} on ${c.F.div.title} only days ago.` : null),
    (c) => (c.F.div ? `The count on ${c.F.div.title} was ${c.F.div.yeas} to ${c.F.div.nays}. The government can do that arithmetic as well as I can.` : null),
  ],
  home: [
    (c, rng) => `At ${homeOf(c.R, rng)} in ${c.riding} they do not read the minister's statements; they read their bills.`,
    (c, rng) => `The people who work at ${homeOf(c.R, rng)} in ${c.riding} have heard the speeches. They are waiting for the rest.`,
    (c, rng) => `I had a letter this week from a woman who works at ${homeOf(c.R, rng)} in ${c.riding}. She asked me one question about ${c.topic}, and I am about to ask it for her.`,
    (c, rng) => `In ${c.riding}, at ${homeOf(c.R, rng)}, ${c.topic} is not a file. It is the week's conversation.`,
  ],
  home2: [
    (c, rng) => `I was at ${homeOf(c.R, rng)} in ${c.riding} on Saturday. Nobody there asked me about procedure.`,
    (c, rng) => `I spent Friday at ${homeOf(c.R, rng)} in ${c.riding}. They asked about ${c.topic} before I had my coat off.`,
    (c, rng) => `A man at ${homeOf(c.R, rng)} in ${c.riding} stopped me last week to ask who in Ottawa is in charge of ${c.topic}. I told him I would find out.`,
    (c, rng) => `There was a meeting in ${c.riding} last week, a few steps from ${homeOf(c.R, rng)}. Two hundred chairs, and not one empty.`,
  ],
  weeks: [
    (c) => `The government has been in office ${c.F.weeksIn} weeks, long enough to have a policy on ${c.topic} and to have told somebody what it is.`,
    (c) => `It is ${c.F.weeksIn} weeks since this ministry was sworn in. On ${c.topic} the country has had ${c.F.weeksIn} weeks of intentions.`,
    (c) => `${cap(c.minShort)} has held the portfolio through ${c.F.month} and several months before it. The honeymoon on ${c.topic} is over.`,
    (c) => `We are told to be patient on ${c.topic}. Patience was reasonable in the first month. This is week ${c.F.weeksIn}.`,
  ],
  record: (c) => {
    // the player's own record in the House: a colleague builds on it, an opponent throws it back (same file only)
    const e = c.F.record.filter((x) => x.kind === 'qp' && /^(asked|answered|directed|set)/.test(x.what)).slice(-1)[0];
    if (!e || !c.F.playerName || c.self) return null;
    const mine = c.party === c.F.playerParty;
    if (!e.topic || !sameFile(e.topic, c.topic)) { if (!e.topic || !mine || !/^(asked|directed)/.test(e.what)) return null; return `My colleague ${c.F.playerName} asked about ${e.topic} in this House and ${e.won === true ? 'is still waiting for a real answer' : 'was told to wait'}. On ${c.topic} we are hearing the same thing.`; }
    if (/^(asked|directed)/.test(e.what)) return mine ? `My colleague ${c.F.playerName} raised ${e.topic} in this House and ${e.won === true ? 'the government had no answer' : 'was told to wait'}. ${e.won === true ? 'It still has none.' : 'The waiting is over.'}` : null;
    return mine ? null : `${c.F.playerName} told this House all about ${e.topic} ${e.won === false ? 'and convinced nobody' : 'not long ago'}. The country is still waiting for the rest.`;
  },
};
// two subjects are the same file when they share a word that matters
const sameFile = (a, b) => { const w = (t) => String(t || '').toLowerCase().split(/[^a-z]+/).filter((x) => x.length >= 5 && !['price', 'government', 'national', 'federal', 'canada'].includes(x)); const B = new Set(w(b)); return w(a).some((x) => B.has(x) || [...B].some((y) => y.slice(0, 5) === x.slice(0, 5))); };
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
  (c) => `Will ${c.minShort} undertake to report to the House on ${c.topic} before the end of ${c.month}?`,
  (c) => `Which is it to be on ${c.topic}: action, or another statement?`,
  (c) => `Will ${c.minShort} tell the House what has actually been decided, and by whom?`,
  (c) => `What is the government's position on ${c.topic} this week, and is it the same as last week's?`,
  (c) => `Can ${c.minShort} tell the people of ${c.riding} what they should plan for?`,
  (c) => `Will ${c.minShort} put the government's intentions on ${c.topic} in writing and table them?`,
  (c) => `Has cabinet discussed ${c.topic}, and if it has, what did it decide?`,
  () => 'Is there a timetable, and may the House see it?',
  (c) => `What will ${c.minShort} have to show for it by the time the House rises?`,
  (c) => `Will ${c.minShort} accept responsibility for ${c.topic}, or name the minister who does?`,
  (c) => `How many more ${c.month}s does the government need?`,
  (c) => `Would ${c.minShort} care to say that in ${c.riding}, at a public meeting, with the doors open?`,
  () => 'Will the minister stop explaining the problem and start on it?',
  (c) => `Does ${c.minShort} have the support of cabinet on ${c.topic}, and will cabinet say so?`,
];
const Q_SUPP = [
  (c) => `A supplementary, Mr. Speaker. ${cap(c.minShort)} has given the House a speech and not an answer. Yes or no: will there be a plain answer on ${c.topic} before the House rises?`,
  (c) => `A supplementary, Mr. Speaker. ${cap(c.minShort)} says "${c.prev}". The House has heard those words before. What has changed since?`,
  (c) => `Mr. Speaker, a supplementary. I asked about ${c.topic} and was told about everything else. I will make it shorter: when?`,
  (c) => `A supplementary. If ${c.minShort} will not answer for ${c.topic}, will ${c.minShort} tell the House who in the government will?`,
  (c) => `Mr. Speaker, that was not an answer and ${c.minShort} knows it. One number, one date: will ${c.minShort} give the House either?`,
  (c) => `A supplementary, Mr. Speaker. "${c.prev}" That is the whole of the government's position? Will ${c.minShort} repeat it in ${c.riding}, to their faces?`,
  (c) => `Supplementary, Mr. Speaker. I take it from that answer that nothing will be done on ${c.topic} this ${c.F.month}. Will ${c.minShort} confirm it?`,
  (c) => `A supplementary. ${cap(c.minShort)} is fond of the long view. The people affected by ${c.topic} have a short one. What happens before the end of the month?`,
  (c) => `Mr. Speaker, the same question, since it was not answered: on ${c.topic}, what will the government do, and when will it do it?`,
  (c) => `A supplementary, Mr. Speaker. Is ${c.minShort} telling the House there is no plan, or that there is a plan the House may not see?`,
  (c) => `A supplementary, Mr. Speaker. I asked what the government will do about ${c.topic}. I heard what it feels. Will ${c.minShort} try again?`,
  (c) => `Mr. Speaker, a supplementary. ${cap(c.minShort)} mentions everything but a date. Is there one?`,
  (c) => `A supplementary. Would ${c.minShort} be prepared to say "${c.prev}" to a public meeting in ${c.riding}?`,
  (c) => `Supplementary, Mr. Speaker. If that is the answer on ${c.topic}, who in ${c.riding} is supposed to be reassured by it?`,
  (c) => `Mr. Speaker, a supplementary. The House has the minister's sympathy. Does it have the minister's attention?`,
  (c) => `A supplementary, Mr. Speaker. Let me narrow it: on ${c.topic}, will anything change before the end of ${c.F.month}? Yes or no.`,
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
  (c) => `Mr. Speaker, the people of ${c.riding} hear a good deal of alarm about ${c.topic}. Could ${c.min} tell them where matters actually stand?`,
  (c) => `Mr. Speaker, would ${c.min} take this opportunity to correct what has been said about ${c.topic} this week?`,
  (c) => `Mr. Speaker, could ${c.min} tell the House what the government's measures on ${c.topic} will mean for a constituency like ${c.riding}?`,
  (c) => `Mr. Speaker, my question is for ${c.min}. What can I tell those in ${c.riding} who ask what Ottawa has done on ${c.topic}?`,
];
const A_OPEN = [
  () => 'the honourable member knows better than that.',
  () => 'I thank the honourable member for the question, if not for the tone.',
  () => 'the honourable member has the facts in the wrong order.',
  (c) => (c.F.qpBefore ? 'that is the same question as last week, and it has the same answer.' : 'that question has an answer, and the honourable member is about to hear it.'),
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
  (c) => `I am grateful to the honourable member for ${c.askerRiding}, who has given me the opening I wanted.`,
  () => 'the honourable member has asked three questions and I will answer the one that matters.',
  (c) => `on ${c.topic} the honourable member is entitled to an answer, and here it is.`,
  () => 'I listened carefully, and somewhere in there was a question.',
  () => 'the honourable member is indignant, which I respect, and misinformed, which I can help with.',
  (c) => `I welcome any interest in ${c.topic} from that side of the House, however recent.`,
  () => 'the House will forgive me if I answer more calmly than I was asked.',
  () => 'I have the facts here, and they differ from the honourable member\'s.',
  (c) => `the honourable member for ${c.askerRiding} raises a serious matter in an unserious way.`,
  () => 'there is a reasonable question underneath that, and I will address it.',
  () => 'I will resist the temptation to reply in kind.',
  (c) => `nobody should doubt that the government takes ${c.topic} seriously, least of all the honourable member.`,
];
const A_BODY = {
  line: (c) => c.govLine || null,
  stock: (c, rng) => (c.stockA?.length ? c.stockA[rng.int(0, c.stockA.length - 1)] : null),
  rates: [
    (c) => (ECON.test(`${c.topic} ${c.file}`) ? `Rates of ${c.F.bank} per cent were not made in a single season and will not be unmade by a slogan; restraint is the course, and the government will keep to it through ${c.F.month} and after.` : null),
    (c) => (ECON.test(`${c.topic} ${c.file}`) ? `With inflation at ${c.F.pi} per cent, the worst thing a government could do is promise relief it would have to borrow, and this government declines to.` : null),
    (c) => (ECON.test(`${c.topic} ${c.file}`) ? `The bank rate is ${c.F.bank} per cent because the alternative is a dollar nobody will hold; what the government can do about ${c.topic} is stop adding to the pressure, and it has.` : null),
  ],
  jobs: [
    (c) => (WORK.test(`${c.topic} ${c.file}`) ? `Unemployment stands at ${c.F.u} per cent. I do not say that is good enough. I say the way down is an economy that employers trust, and that is what this government is building.` : null),
    (c) => (WORK.test(`${c.topic} ${c.file}`) ? `At ${c.F.u} per cent, too many Canadians are looking for work, which is why what the government has done on ${c.topic} is aimed where the rate is highest.` : null),
    (c) => (WORK.test(`${c.topic} ${c.file}`) ? `The honourable member quotes ${c.F.u} per cent as though I had not read it. I read it every month, and I read the names of the towns behind it.` : null),
  ],
  world: [
    (c) => (/rate|inflation|price of|dollar|recession|deficit/i.test(c.topic) ? `Every government in the western world faces the same pressure on ${c.topic}, and none of them has made it go away with borrowed money.` : null),
    (c) => (/rate|inflation|price of|dollar|recession|deficit/i.test(c.topic) ? 'The honourable member speaks as though Canada were an island. Our neighbours have the same rates, the same prices and fewer resources to meet them with.' : null),
  ],
  process: [
    (c) => `The government has set out its course on ${c.topic} in this House, and it will bring its measures forward in the proper way, at the proper time, where every member can vote on them.`,
    (c) => `The measures on ${c.topic} are being drafted. They will come before this House, and the honourable member will have every opportunity to improve them.`,
    (c) => `On ${c.topic} there is a right order to do things in: consult, decide, legislate. The government is at the second step and will not be hurried past it.`,
  ],
  work: [
    (c) => `Ministers have been at work on ${c.topic} since the day they were sworn in. The honourable member will see the results in legislation, not in headlines.`,
    (c) => `I spent this morning on ${c.topic} with the officials responsible, as I have most mornings this ${c.F.month}. The work is further along than the honourable member supposes.`,
    (c) => `The department has put more into ${c.topic} in ${c.F.weeksIn} weeks than was done in the years before them.`,
  ],
  listen: [
    (c) => `I have met the people affected by ${c.topic}, in their communities and not only in this city, and the policy will show that somebody listened.`,
    (c) => `I have been to ${c.askerRiding}. I did not need a question in this House to learn what ${c.topic} means there.`,
    (c) => `The government has heard from the provinces, the industry and the people who live with ${c.topic}. It intends to act on what it heard rather than on what is shouted.`,
  ],
  minority: [
    (c) => (c.F.minority ? `In a House where no party has ${seatsWord(c.F.majority)}, the government will govern by putting its program forward and letting every member answer for a vote.` : null),
    (c) => (c.F.minority ? `The honourable member's party has votes in this House and may use them. The government will put ${c.topic} to the test when it is ready.` : null),
  ],
  poll: [
    (c) => (c.F.poll && c.F.poll.lead === c.F.gov ? `The honourable member may have noticed that the country, when it is asked, prefers this government to the alternative.` : null),
    (c) => (c.F.poll && c.F.poll.lead === c.F.gov ? `The ${c.F.poll.pollster} suggests the public has weighed the honourable member's argument already.` : null),
  ],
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
  (c) => `The honourable member may tell ${c.askerRiding} that the government is acting.`,
  () => 'I am content to be judged on it at the proper time.',
  (c) => `There will be more to say on ${c.topic}, and it will be said here first.`,
  () => 'The honourable member can have the details in writing by the end of the week.',
  () => 'That is not a slogan. It is a decision.',
  () => 'I do not expect the benches opposite to applaud. I do expect them to remember.',
  (c) => `If the honourable member has a better course on ${c.topic}, this would be a good afternoon to describe it.`,
  () => 'I have nothing to add, and nothing to withdraw.',
  () => 'The House has my word on it.',
  (c) => `I will see that the honourable member's constituents in ${c.askerRiding} are told the same.`,
  () => 'We will proceed, with the House\'s support or without the honourable member\'s.',
  () => 'The record will show who was serious about it.',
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
  () => 'the honourable member did not like the first answer, and will not like the second, because it is the same.',
  (c) => `on ${c.topic} I have said what the government will do. I cannot make the honourable member listen.`,
  () => 'a date invented to satisfy a supplementary is worth what the honourable member would pay for it.',
  () => 'I gave the House the facts. The honourable member wanted a headline. We are both disappointed.',
  () => 'the answer is not improved by being demanded twice.',
  (c) => `I will give the honourable member for ${c.askerRiding} this much: the question was shorter the second time.`,
];
const A_FRIENDLY = [
  (c) => `I thank the honourable member for the question, and for the work done in ${c.askerRiding}.`,
  () => 'I thank the honourable member, who has followed this file more closely than its critics.',
  () => 'I am glad to have a question on the substance.',
  (c) => `the honourable member for ${c.askerRiding} asks what the members opposite never do: what has actually been done.`,
  () => 'I welcome the question.',
  (c) => `I thank the honourable member for ${c.askerRiding}, who has raised this with me privately more than once.`,
  () => 'I am obliged to the honourable member for a question about results.',
  (c) => `the honourable member asks on behalf of ${c.askerRiding}, and I am glad to answer to it.`,
  () => 'that is a question I had hoped someone would ask.',
  () => 'I thank the honourable member, who knows the file as well as the department does.',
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
    const e = pool[k];
    const s = Array.isArray(e) ? fresh(state, rng, `${key}.${k}`, e)(c, rng) : e(c, rng);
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
  const c = { F, party: x.party, lead: x.lead, topic: t.title, file: t.file, min: x.min, minShort, riding: x.askerRiding || 'my constituency', askerRiding: x.askerRiding || 'the honourable member\'s constituency', R: x.R || null, weeksIn: F.weeksIn, month: F.month, line: pickLine(state, rng, t, x.party), stock: t.q || null, govLine: pickLine(state, rng, t, F.gov), stockA: t.a || null, seatless: !!x.seatless, prev: quotable(x.prevAnswer) };
  let q;
  if (x.friendly) q = novel(state, () => fresh(state, rng, 'qp.friendly', Q_FRIENDLY)(c));
  else if (x.supp) q = novel(state, () => { for (let i = 0; i < 6; i++) { const t0 = fresh(state, rng, 'qp.supp', Q_SUPP)(c); if (c.prev || !/"null"|"undefined"|""/.test(t0)) return t0.replace(/"(null|undefined)"/g, 'what we have just heard'); } return Q_SUPP[0](c); });
  else { const withOpen = rng.chance(0.7); q = novel(state, () => (withOpen ? `Mr. Speaker, ${fresh(state, rng, 'qp.open', Q_OPEN)(c)} ${questionEvidence(state, rng, c, x.lead ? 2 : 1)} ${fresh(state, rng, 'qp.ask', Q_ASK)(c)}` : `${mrSpeaker(questionEvidence(state, rng, c, 2))} ${fresh(state, rng, 'qp.ask', Q_ASK)(c)}`)); }
  let a;
  if (x.friendly) a = novel(state, () => `${mrSpeaker(fresh(state, rng, 'qp.afriendly', A_FRIENDLY)(c))} ${answerBody(state, rng, c)}`);
  else if (x.supp) a = novel(state, () => `${mrSpeaker(fresh(state, rng, 'qp.asupp', A_SUPP)(c))} ${fresh(state, rng, 'qp.aclose', A_CLOSE)(c)}`);
  else { const withOpen = rng.chance(0.62), withClose = rng.chance(withOpen ? 0.45 : 0.7); a = novel(state, () => `${withOpen ? `${mrSpeaker(fresh(state, rng, 'qp.aopen', A_OPEN)(c))} ${answerBody(state, rng, c)}` : mrSpeaker(answerBody(state, rng, c))}${withClose ? ` ${fresh(state, rng, 'qp.aclose', A_CLOSE)(c)}` : ''}`); }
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
  (c) => `Mr. Speaker, in ${c.riding} people do not follow the minister's statements; they follow their bills. What does ${c.minShort} say to a family in ${c.riding} about ${c.topic}, plainly, and for the record?`,
  (c) => `Mr. Speaker, I was at ${c.home} in ${c.riding} on Saturday, and ${c.topic} was all anyone wanted to talk about. What may I tell them, on the authority of ${c.minShort}?`,
  (c) => `Mr. Speaker, ${c.riding} is a long way from the minister's office. Will ${c.minShort} come to ${c.riding}, stand at ${c.home}, and explain the government's course on ${c.topic} to the people who live with it?`,
  (c) => `Mr. Speaker, a question from ${c.riding}, where ${c.topic} is ${ECON.test(c.topic) ? 'not a debate but a monthly bill' : 'not an argument but something people live with'}. What will be different for them by the end of ${c.month}?`,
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
// (more of the player's own choices)
P_SHARP.push(
  (c, ev) => `Mr. Speaker, ${ev} I ask ${c.min}, without preamble: ${low(c.ask)}`,
  (c, ev) => `Mr. Speaker, I have a question about ${c.topic} that ${c.min} will have seen coming. ${ev} ${c.ask}`,
  (c, ev) => `Mr. Speaker, ${c.min} tells the country to be patient. ${ev} ${c.ask}`,
);
P_RIDING.push(
  (c) => `Mr. Speaker, I have a letter from a family in ${c.riding} about ${c.topic}. I would like to send them the minister's answer. What should it say?`,
  (c) => `Mr. Speaker, when ${c.minShort} decides the government's course on ${c.topic}, who speaks for a place like ${c.riding}? I ask because nobody there has been asked.`,
  (c) => `Mr. Speaker, the people at ${c.home} in ${c.riding} do not want a statement. On ${c.topic}, what will they see with their own eyes by the end of ${c.month}?`,
);
P_LINE_OPP.push(
  (c) => `Mr. Speaker, ${c.line || `on ${c.topic} this government has had its chance.`} That is our position. Does ${c.minShort} have one?`,
  (c) => `Mr. Speaker, the country knows where my party stands on ${c.topic}. After ${c.weeksIn} weeks, will ${c.minShort} tell it where the government stands?`,
);
P_LINE_GOV.push(
  (c) => `Mr. Speaker, there has been a good deal said in ${c.riding} about ${c.topic}, not all of it accurate. Would ${c.min} tell the House what the government has done?`,
  (c) => `Mr. Speaker, would ${c.min} tell the House what the measures on ${c.topic} will mean for families in ${c.riding}?`,
);
P_STRAIGHT.push(
  (c) => `Mr. Speaker, the honourable member asked a fair question. ${c.fig || `On ${c.topic} the decision has been taken and the work has begun.`} I will report to the House on it before the month is out.`,
  (c) => `Mr. Speaker, yes. ${c.govLine ? c.govLine.split(/(?<=[.!?])\s+/)[0] : `The government will act on ${c.topic}.`} The honourable member may hold me to that.`,
);
P_ATTACK.push(
  (c) => `Mr. Speaker, the honourable member has found ${c.topic} at last. The government found it some time ago and has been at work on it ever since.`,
  (c) => `Mr. Speaker, I will answer for ${c.weeksIn} weeks on ${c.topic} when the honourable member's party answers for the years before them.`,
);
P_DEFLECT.push(
  (c) => `Mr. Speaker, the government's intentions on ${c.topic} will be announced in the usual way, and the honourable member will be among the first to complain about them.`,
  () => 'Mr. Speaker, I take the honourable member\'s representation, as I take all of them, under advisement.',
);
/** The words for the player's own turn: {sharp, riding, line} for a question, {straight, attack, deflect} for an answer. */
export function composeChoices(state, rng, x, F, { answer = false, own = false } = {}) {
  const t = x.topic;
  const minShort = /Prime Minister/.test(x.min) ? 'the Prime Minister' : 'the minister';
  const c = { F, party: x.party, lead: x.lead, topic: t.title, file: t.file, min: x.min, minShort, riding: x.askerRiding || 'my constituency', R: x.R || null, weeksIn: F.weeksIn, month: F.month, line: pickLine(state, rng, t, x.party), stock: t.q || null, govLine: pickLine(state, rng, t, F.gov) };
  c.home = homeOf(c.R, rng);
  c.self = true;
  if (answer) {
    c.fig = [fresh(state, rng, 'p.fig.rates', A_BODY.rates)(c), fresh(state, rng, 'p.fig.jobs', A_BODY.jobs)(c)].filter(Boolean)[0] || null;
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

// how the House took the player's turn: told in fresh words each week
const RESULT = {
  sharp_won: [
    (c) => `It lands. ${c.min} has no answer ready, which is as close as a minister comes to saying ouch. The Gallery is writing.`,
    (c) => `For a moment nobody on the government side moves. ${c.min} rises slowly, says very little, and sits. Up in the Gallery the pencils are going.`,
    (c) => `The question on ${c.topic} finds the gap in the briefing book. ${c.min} reaches for a note that is not there, and the opposition benches enjoy every second.`,
    (c) => `${c.min} takes it as notice, which in this place is a white flag. Your own benches thump their desks, and a reporter is already heading for the stairs.`,
    (c) => `You kept it short and it could not be dodged. ${c.min} tried anyway, and the House heard the difference.`,
  ],
  sharp_lost: [
    (c) => `${c.min} swats it away and the government benches laugh. Tomorrow is another day.`,
    (c) => `It was a good question until ${c.min} answered it. The laughter is on the other side, and the Gallery puts down its pencils.`,
    (c) => `You pressed on ${c.topic} and ${c.min} was ready for it, with a figure you had not seen. Your neighbours study their order papers.`,
    (c) => `The preamble ran long and the Speaker's patience ran short. By the time the question came, ${c.min} had the answer and the room.`,
    (c) => `${c.min} turns it back on you in one sentence. It will not be in the papers, which is the kindest thing that can be said.`,
  ],
  riding: [
    (c) => `A sound question, and the local paper will carry it. ${c.min} promises to follow it up.`,
    (c) => `Nobody heckles a question about ${c.riding}. ${c.min} answers it straight, and somebody from the minister's office asks for your number afterwards.`,
    (c) => `The House goes quiet for it. ${c.min} undertakes to look into ${c.topic} as it touches ${c.riding}, and Hansard will show that the member asked.`,
    (c) => `It will not lead the news in Ottawa. It will be read aloud at a kitchen table in ${c.riding}, and ${c.min} has now made a promise on the record.`,
    (c) => `A question with a place in it. ${c.min} takes it seriously, and the clipping will be in the constituency office window by the weekend.`,
  ],
  line_own: [
    () => 'The whip nods from the end of the row. Nobody will remember the question, which was the point.',
    (c) => `${c.min} is pleased to be asked, and says so at length. The whip makes a small mark beside your name.`,
    (c) => `It gives ${c.min} four minutes on ${c.topic} with nobody shouting. The opposition groans; your own front bench looks round and remembers who you are.`,
    () => 'A question from the script, delivered without a stumble. The Gallery ignores it and the whip does not.',
  ],
  line_opp: [
    () => 'On message. The leader\'s office will be pleased, and the clip is the party\'s if not your own.',
    (c) => `You put the party's case on ${c.topic} in the party's words. ${c.min} gives the expected answer, and the leader's staff note who can be relied on.`,
    (c) => `Nothing ${c.min} had not heard before, which was the idea: the line has now been said in the House, by you, on the record.`,
    () => 'A disciplined question. Your own benches applaud on cue, and the research office will send you the next one.',
  ],
  straight_won: [
    () => 'A clean answer with the numbers in it. Your benches thump; the Gallery writes "assured".',
    (c) => `You answer the question that was asked, on ${c.topic}, with the figure and the date. The House is not used to it, and listens.`,
    () => 'No notes, no hedging. The other side has nothing to shout at, and one of them is seen to nod.',
    (c) => `It was the plain answer, and on ${c.topic} the plain answer was the strong one. The supplementary dies on the order paper.`,
  ],
  straight_lost: [
    () => 'The answer runs long and loses the House halfway through. No harm, no clip.',
    (c) => `Every word of it was true and there were too many of them. By the end the benches opposite are talking among themselves about ${c.topic}, and not kindly.`,
    () => 'A careful answer, carefully forgotten. The Speaker moves on before you have quite sat down.',
    () => 'You gave them the detail and they wanted the point. The Gallery writes nothing at all.',
  ],
  attack_won: [
    () => 'The government benches are on their feet. It will lead the evening news.',
    (c) => `You turn ${c.topic} round and hand it back, and the member opposite has nowhere to put it. The noise from behind you goes on long enough for the Speaker to stand.`,
    () => 'One sentence, and the House erupts. The cameras have it, and so do the benches opposite, who will not forget it.',
    () => 'It is not an answer, and nobody cares: your side is roaring and theirs is studying the ceiling.',
  ],
  attack_lost: [
    () => 'The Speaker calls for order, and the story tonight is a minister losing patience with the House.',
    (c) => `It was meant as a counter-attack on ${c.topic} and it sounded like temper. The other side is delighted, and says so, loudly.`,
    () => 'Too hot. The Speaker is on his feet, your own front bench is looking at its shoes, and the Gallery has its lead.',
    () => 'The shot goes wide and the laughter comes back across the floor. A calmer answer would have cost nothing.',
  ],
  deflect: [
    () => 'Nothing given, nothing lost in the chamber. The columnists will call it a non-answer.',
    (c) => `You say nothing about ${c.topic}, at some length. Shouts of "Answer!" from across the floor; no damage, and no credit.`,
    () => 'The question goes past and nobody is hurt. Someone in the Gallery will count the words and note that none of them was yes or no.',
    () => 'A straight bat. The House moves on, and the file stays exactly where it was.',
  ],
};
Object.assign(RESULT, {
  thump: [
    () => 'You thump with the rest. The whip, counting heads from the end of the row, counts yours.',
    (c) => `You are on your desk with the others when ${c.min} sits down. It is noticed where such things are noticed.`,
    (c) => `Your side makes its noise on ${c.topic} and you make yours with it. The front bench does not turn round, but the whip writes something down.`,
    () => 'A good loud afternoon from the back rows. Nobody will quote you, and the whip will remember you were there.',
    (c) => `You cheer the answer on ${c.topic} as though you had written it. Loyalty is a kind of work, and today you did it.`,
  ],
  heckle_won: [
    () => 'Your line carries across the floor and the Gallery laughs. Somebody upstairs writes it down.',
    (c) => `Four words, in the pause after the answer on ${c.topic}, and the whole House hears them. Even ${c.min} smiles.`,
    () => 'The heckle lands in a silence, which is the only way one ever lands. It will be in a sketch-writer\'s column by Saturday.',
    (c) => `You say what your whole side was thinking about ${c.topic}, at the moment it was thinking it. The Speaker pretends not to have heard.`,
  ],
  heckle_lost: [
    () => 'The Speaker: "Order. The honourable member will have a chance to speak when recognized." Your whip does not look round.',
    (c) => `Your interjection on ${c.topic} arrives a second late and a little loud. The Speaker names your constituency, slowly.`,
    () => 'Nobody laughs. The member in front of you turns round, which is worse than if nobody had heard.',
    (c) => `${c.min} hears it, repeats it for the record, and answers it better than you put it. Sit down.`,
  ],
  still: [
    () => 'You watch how the minister handles the file. Useful, next time it is yours.',
    (c) => `You keep your seat and watch ${c.min} work: where the notes are, when to look up, which question to answer and which to drown.`,
    (c) => `An hour spent listening to ${c.topic} from four feet behind the front bench. You learn more than you would have by shouting.`,
    () => 'You say nothing and miss nothing. There is a craft to Question Period, and it is easier to see from a quiet seat.',
    (c) => `You follow the exchange on ${c.topic} with the order paper open. Two of the answers would not have survived a supplementary, and you note which.`,
  ],
  sketch: [
    () => 'Six hundred words on the day\'s theatre, filed before the bells stop. The desk runs it on page three.',
    (c) => `You write the afternoon as it was: ${c.min} on ${c.topic}, the noise, and the one answer that was an answer. The desk cuts a paragraph and keeps your lead.`,
    () => 'A sketch with one good joke and the facts in order. Your editor telephones to say only that it is in.',
    (c) => `Your piece on ${c.topic} makes the first edition. It is the kind of work nobody praises and everybody reads.`,
  ],
  scrum_won: [
    (c) => `You get a line from ${c.min} that the House did not. It is yours alone until morning.`,
    (c) => `In the foyer ${c.min} stops for exactly one question, and it is yours. The answer on ${c.topic} goes further than anything said inside.`,
    (c) => `You are at the right door. ${c.min} says three sentences on ${c.topic}, and the second one is news.`,
  ],
  scrum_lost: [
    () => 'The minister walks through the microphones without breaking stride.',
    (c) => `${c.min} gives the scrum forty seconds and the same sentence on ${c.topic} three times. You have it, and so does everyone else.`,
    () => 'You are at the wrong staircase. By the time you reach the foyer the cameras are being packed up.',
  ],
  watch: [
    () => 'You watch. Sometimes that is the job.',
    (c) => `You sit through the hour on ${c.topic} with your notebook shut. Not every afternoon is a story; this one is background for the one that will be.`,
    () => 'Nothing to file. You note who sat beside whom, and who did not look at whom, for later.',
  ],
  note: [
    () => 'The page carries your note down. A member reads it, looks up at the gallery and nods.',
    (c) => `Your note reaches the floor before the question on ${c.topic} is finished. It is read, folded and put in a breast pocket.`,
    () => 'A page takes your note to the benches. The member it was for finds you with a glance and touches two fingers to a temple.',
  ],
  lobby_won: [
    () => 'Twenty minutes in the lobby and you have spoken to a minister\'s assistant, two members and a whip.',
    (c) => `The lobby is full after the vote on ${c.topic}, and you leave it with three conversations begun and one finished.`,
    () => 'You catch the people you came for as they come off the floor. Two of them stop; one of them asks for your number.',
  ],
  lobby_lost: [
    () => 'The members are in a hurry today. You are seen, at least.',
    () => 'The bells go before you have reached anyone who matters. You shake two hands and are remembered by neither.',
    (c) => `Everyone in the lobby wants to talk about ${c.topic}, and none of them to you. Another day.`,
  ],
  sit: [
    () => 'An hour of other people\'s troubles. You leave lighter than you came.',
    (c) => `From the gallery ${c.topic} is somebody else's fight. You watch it like weather, and feel better for it.`,
    () => 'You sit above the noise for an hour and owe nobody an answer. It is restful, in its way.',
  ],
});
/** How the House took the player's turn (kind: 'sharp_won', 'riding', 'deflect'…), never in the same words twice running. */
export function composeResult(state, rng, kind, c) {
  const pool = RESULT[kind];
  if (!pool) return '';
  return fresh(state, rng, `qp.result.${kind}`, pool)(c);
}
