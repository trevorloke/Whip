// Live events as scenes (owner feedback 7 Dec): Question Period watched exchange by exchange with the player's own
// turn whatever their role (Prime Minister, Leader of the Opposition, backbencher, or a visitor in the galleries);
// leadership races with platforms, tours, debates, endorsements, delegate counts and a convention plan; the general
// election campaign with the leaders' tours and the televised debate; and the nomination contest a candidate fights
// against a sitting member of their own party. Everything here is deterministic from the seed and the week.
import { rngFor, rngFrom } from './rng.js';
import { applyDelta } from './effects.js';
import { partyOf, partyIds } from './parties.js';
import { isActive } from './npc.js';
import { isSitting } from './time.js';
import { whoOf } from './who.js';
import { campaignPush } from './elections.js';
import { clamp, round } from './util.js';
import { logLive, recordLines } from './liverecord.js';

const PN = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit', OTH: 'Independent' };
const pname = (state, k) => state.parties?.[k]?.short || PN[k] || k;
const nameOf = (state, world, id) => (!id ? null : id === state.player?.id ? state.player.name : state.generated?.[id]?.name || world.npcs?.[id]?.name || null);
const statsOf = (state, world, id) => state.generated?.[id]?.stats || world.npcs?.[id]?.stats || {};
const posOf = (state) => state.player.position || 'mp';
const attr = (state, k) => state.player.attrs?.[k] ?? 5;
const live = (state) => (state.live ||= {});
const mrS = (t) => `Mr. Speaker, ${/^(The|A|An|Every|There|This|That|We|Our|It|When|If|In|Negotiations|Ministers|Foreign) /.test(t) ? t[0].toLowerCase() + t.slice(1) : t}`;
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
const ASKS = ['Will the minister tell the House what the government intends to do, and when?', 'When will the House get a straight answer?', 'Will the government reconsider before more damage is done?', 'Can the minister name one thing that has changed since this government took office?'];
const CLOSES = ['The honourable member will have an answer in due course.', 'I would invite the honourable member to wait for the legislation.', 'That is the policy of this government and it has not changed.', 'I thank the honourable member for the chance to say so again.'];

/** The day's subjects: the live issues (with each party's own line while the lines fit the Parliament) and the economy. */
function qpTopics(state, world) {
  const e = state.economy?.st || {};
  const pi = round(e.pi ?? 9.5, 1), u = round(e.u ?? 7.5, 1), i = round(e.i ?? 11.25, 2);
  const gov = state.government?.party || 'PC';
  const T = [
    { id: 'rates', file: 'Finance', title: 'interest rates',
      q: [`Inflation is running at ${pi} per cent and the bank rate stands at ${i}. A family renewing a mortgage this month will pay hundreds of dollars more a year. What will the minister do before the next renewal notices go out?`, `The bank rate is ${i} per cent. Small businesses in my part of the country cannot borrow at that price and stay open. Does the minister have a plan, or only sympathy?`],
      a: [`The honourable member knows that rates of ${i} per cent were not made in a single season. The government's course is restraint, and it will hold to it because the alternative is worse.`, `Every government in the western world faces the same pressure. This one will not pretend that spending more borrowed money brings rates down.`] },
    { id: 'jobs', file: 'Employment', title: 'unemployment',
      q: [`Unemployment stands at ${u} per cent. Behind that number are people who have used up their benefits and their patience. When will the minister bring in a jobs program worth the name?`, `With ${u} per cent of Canadians out of work, the government has found time to study the problem. Has it found a single job?`],
      a: [`The honourable member wants a program. The government wants jobs that last when the program ends, and that means an economy that employers trust.`, `There are more Canadians at work today than a year ago. I do not say that is enough. I say the direction is right.`] },
    { id: 'energy', file: 'Energy', title: 'the price of oil and gasoline',
      q: ['Canadians filling their tanks want to know what they will pay next winter. Will the minister tell the House what price the government has agreed with the producing provinces?', 'The minister negotiates with Alberta in private and with Ontario in the newspapers. When will this House be told what the government is prepared to sign?'],
      a: ['Negotiations with the producing provinces continue. I will not conduct them from this place, and the honourable member would not either if the responsibility were ever to be the member\'s own.', 'The government seeks a price that is fair to the people who own the resource and to the people who buy it. When there is an agreement the House will be the first to know.'] },
    { id: 'unity', file: 'Federal-Provincial', title: 'national unity',
      q: ['The people of Quebec will be asked a question about their future in this country. What is the government\'s plan to speak for Canada in that debate, or does it intend to watch?', 'Will the Prime Minister tell the House who speaks for Canada in Quebec, and what that person is authorized to say?'],
      a: ['The government speaks for a federalism that listens. Quebecers will decide, and they will decide knowing that this country is ready to change with them.', 'There are members on every side of this House who will make the case for Canada. I would ask the honourable member to make it with us and not against us.'] },
    { id: 'regions', file: 'Finance', title: 'the regions',
      q: ['The government promised that the regions would be heard. In my province we are still waiting to be asked. When will the minister meet the people who actually live with these decisions?', 'What does the government say to a town whose one employer has just announced lay-offs: wait for the budget?'],
      a: ['Ministers have been in every province since the House rose, and they will be again. I would be glad to arrange a meeting in the honourable member\'s own constituency.', 'The government will not make policy one town at a time. It will make policy that reaches every town, including that one.'] },
  ];
  if (gov === 'PC') {
    for (const iss of world.issues || []) {
      if ((iss.liveWeek || 1) > state.week || (iss.untilWeek && iss.untilWeek < state.week) || !iss.partyLines?.PC) continue;
      T.push({ id: iss.id, file: ISSUE_FILE[iss.id] || 'Finance', title: iss.title.replace(/^The /, 'the '), lines: iss.partyLines });
    }
  }
  if (state.government?.minority) T.push({ id: 'confidence', file: 'PM', title: 'the confidence of the House',
    q: ['The Prime Minister governs without a majority and without asking anyone for one. Will the Prime Minister tell the House which party it expects to vote with the government on the next question of confidence?'],
    a: ['The government will put its program before the House and every member will be free to judge it. I would not presume to count the honourable member\'s vote for them.'] });
  return T;
}

export function qpRole(state) {
  const p = state.player, pos = posOf(state), gov = state.government?.party;
  if (pos === 'media') return 'press';
  if (pos === 'senator') return 'senator';
  if (pos !== 'mp') return 'gallery';
  if (state.government?.pm === p.id || (state.parties[p.party]?.leaderId === p.id && p.party === gov)) return 'pm';
  if (state.parties[p.party]?.leaderId === p.id) return 'opp_leader';
  return p.party === gov ? 'gov_member' : 'opp_member';
}
const ROLE_LABEL = { pm: 'the Prime Minister', opp_leader: 'a party leader', opp_member: 'an opposition member', gov_member: 'a government member', senator: 'a Senator, watching from the Senators\' gallery', press: 'a reporter in the Press Gallery, above the Speaker\'s chair', gallery: 'a visitor in the public gallery' };

/** The player's options when the Speaker (or the moment) reaches them. */
function qpOptions(state, world, role, ctx) {
  const riding = state.player.ridingDeferred ? 'your part of the country' : world.ridingById[state.player.ridingId]?.name || 'your riding';
  const t = ctx.topic;
  if (role === 'pm') return { kind: 'answer', prompt: `${ctx.askerName} is on their feet. The question is on ${t.title}. How do you answer?`, options: [
    { id: 'straight', label: 'Answer it straight', preview: 'Facts and a plan. Your caucus and the Gallery respect it if you carry it off (Policy).', text: `Mr. Speaker, I will give the honourable member a direct answer. On ${t.title} the government has a course, it has set it out in this House, and I am prepared to be judged on the results.` },
    { id: 'attack', label: 'Turn it back on them', preview: 'A counter-punch. A clip for the evening news if it lands (Oratory); a bad headline if it does not.', text: `Mr. Speaker, the honourable member's party had years to act on ${t.title} and left the bill for others. I will take no lectures from the benches that wrote the problem.` },
    { id: 'deflect', label: 'Give nothing away', preview: 'Safe. Nothing lost in the House; the Gallery notices a dodge.', text: 'Mr. Speaker, the honourable member will have the government\'s answer when the government is ready to give it, and not a day before.' }] };
  if (role === 'opp_leader' || role === 'opp_member' || (role === 'gov_member' && ctx.rostered)) {
    const own = role === 'gov_member';
    return { kind: 'ask', prompt: `The Speaker: "The honourable member for ${riding}." The minister is ${ctx.ministerName}; the subject is ${t.title}. What do you ask?`, options: [
      { id: 'sharp', label: own ? 'An awkward question for your own minister' : 'Go for the minister', preview: own ? 'The Gallery loves a government member who asks a real question; the whip does not (Oratory).' : 'High risk, high reward: a clip if it lands (Oratory), a swat from the minister if it does not.', text: t.q ? t.q[0] : `${t.lines?.[state.player.party] || `The government has had months to act on ${t.title}.`} ${ASKS[1]}` },
      { id: 'riding', label: `Bring it home to ${riding}`, preview: 'Safe: the question plays in the local paper and your riding hears its name in the House.', text: `Mr. Speaker, in ${riding} people do not follow the minister's statements; they follow their bills. What does the minister say to a family in ${riding} about ${t.title}, in words they can take to the bank?` },
      { id: 'line', label: own ? 'The question the whip handed you' : 'The question the leader\'s office sent', preview: own ? 'A friendly question for the minister. The whip remembers who is reliable.' : 'The party\'s line of the day. The leader\'s office remembers who delivers it.', text: own ? `Mr. Speaker, could the minister inform the House of the steps the government has taken on ${t.title}, steps the members opposite would rather not hear about?` : `Mr. Speaker, the minister has had every chance to act on ${t.title} and has taken none of them. Will the minister now admit the policy has failed?` }] };
  }
  if (role === 'gov_member') return { kind: 'back', prompt: `The opposition is going after ${ctx.ministerName} on ${t.title}. You are not on the Speaker's list today. What do you do?`, options: [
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

/** The scripted Question Period for this week: the order of questions, who asks, who answers, and the player's turn. */
function qpScript(state, world) {
  const rng = rngFor(state, 'qp-live');
  const p = state.player;
  const gov = state.government?.party || 'PC';
  const speaker = world.houseOfficers?.speaker || null;
  const sitting = Object.entries(state.ridings).filter(([, r]) => r.mp && r.mp !== speaker && (r.mp === p.id || isActive(state, world, r.mp))).map(([rid, r]) => ({ id: r.mp, rid, party: partyOf(state, world, r.mp) || 'OTH' }));
  const ridingOf = Object.fromEntries(sitting.map((m) => [m.id, m.rid]));
  const of = (k) => sitting.filter((m) => m.party === k).map((m) => m.id);
  const opp = partyIds(state, { includeOther: false }).filter((k) => k !== gov && of(k).length).sort((a, b) => of(b).length - of(a).length);
  const leaderOf = (k) => { const l = state.parties[k]?.leaderId; return l && ridingOf[l] ? l : null; };
  const pm = ridingOf[state.government?.pm] ? state.government.pm : leaderOf(gov) || of(gov)[0] || null;
  const ministers = gov === 'PC' ? (world.ministry || []).filter((m) => m.house !== 'Senate' && m.npcId !== pm && ridingOf[m.npcId] && partyOf(state, world, m.npcId) === gov) : [];
  const govBench = rng.shuffle(of(gov).filter((id) => id !== pm && id !== p.id && !ministers.some((m) => m.npcId === id)));
  const front = govBench.slice().sort((a, b) => (statsOf(state, world, b).profile || 0) - (statsOf(state, world, a).profile || 0)).slice(0, 8);
  const benches = Object.fromEntries(opp.map((k) => [k, rng.shuffle(of(k).filter((id) => id !== leaderOf(k) && id !== p.id))]));
  const topics = rng.shuffle(qpTopics(state, world));
  const role = qpRole(state);
  const rostered = !!state.house?.qpRoster?.[state.week];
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
  plan.forEach((s, n) => {
    const t = s.supp && last ? last : nextTopic(!!s.pm);
    last = t;
    const bench = s.party === gov ? govBench : benches[s.party] || [];
    const asker = s.lead ? leaderOf(s.party) || bench[0] : bench[(n + 1) % Math.max(1, bench.length)];
    if (!asker) return;
    const min = s.pm && pm ? { id: pm, title: 'the Prime Minister' } : ministerFor(t, n);
    if (!min.id) return;
    const r2 = rngFor(state, 'qp-ex', n);
    const fromLine = t.lines && ['PC', 'LIB', 'NDP'].includes(s.party) && t.lines[s.party];
    const q = s.friendly ? `Mr. Speaker, my constituents have followed the debate on ${t.title} closely. Could ${min.title} tell the House what the government has done, since the members opposite seem unwilling to hear it?`
      : s.supp ? `A supplementary, Mr. Speaker. ${min.title === 'the Prime Minister' ? 'The Prime Minister' : 'The minister'} has given the House a speech and not an answer. Yes or no: will the House have a plain answer${t.file === 'PM' ? '' : ` on ${t.title}`} before it rises?`
        : fromLine ? `Mr. Speaker, my question is for ${min.title}. ${fromLine} ${r2.pick(ASKS)}` : `Mr. Speaker, my question is for ${min.title}. ${r2.pick(t.q || [`The government has had months to act on ${t.title}. ${r2.pick(ASKS)}`])}`;
    const a = s.friendly ? `Mr. Speaker, I thank the honourable member for the question, and for the work done in the member's own constituency. ${t.lines?.[gov] || (t.a ? r2.pick(t.a) : 'The government is acting.')}`
      : s.supp ? `Mr. Speaker, the honourable member asks for yes or no on a question that deserves better than either. ${r2.pick(CLOSES)}`
        : `${mrS(t.lines?.[gov] || r2.pick(t.a || ['the government is acting on it.']))} ${t.lines ? r2.pick(CLOSES) : ''}`.trim();
    const heat = clamp(Math.round((s.lead ? 62 : s.friendly ? 22 : 45) + r2.normal(0, 12) + (s.supp ? 12 : 0)), 5, 98);
    ex.push({ n, party: s.party, askerId: asker, askerTitle: s.lead && asker === leaderOf(s.party) ? (s.party === opp[0] ? 'Leader of the Opposition' : `Leader of the ${pname(state, s.party)} Party`) : `Member for ${world.ridingById[ridingOf[asker]]?.name || 'the riding'}`, ministerId: min.id, ministerTitle: min.title.replace(/^the /, ''), topic: t, q, a, heat, lead: !!s.lead, supp: !!s.supp, friendly: !!s.friendly });
  });
  // the player's turn
  let turnAt = ex.length, mine = null;
  const setAsk = (idx) => { if (idx < 0) return false; ex[idx].askerId = p.id; ex[idx].askerTitle = role === 'opp_leader' ? (p.party === opp[0] ? 'Leader of the Opposition' : `Leader of the ${pname(state, p.party)} Party`) : `Member for ${world.ridingById[p.ridingId]?.name || 'your riding'}`; ex[idx].mine = 'ask'; turnAt = idx; mine = ex[idx]; return true; };
  if (role === 'pm') { const idx = ex.findIndex((x) => x.ministerId === pm || x.lead); if (idx >= 0) { for (const x of ex) if (x.ministerTitle === 'Prime Minister') x.ministerId = p.id; ex[idx].ministerId = p.id; ex[idx].ministerTitle = 'Prime Minister'; ex[idx].mine = 'answer'; turnAt = idx; mine = ex[idx]; } }
  else if (role === 'opp_leader') setAsk(ex.findIndex((x) => x.party === p.party && x.lead && !x.supp));
  else if (role === 'opp_member') { const own = ex.map((x, i2) => [x, i2]).filter(([x]) => x.party === p.party && !x.lead); if (!setAsk(own.length ? own[Math.min(own.length - 1, 1)][1] : -1) && ex.length) { const base = ex[ex.length - 1]; ex.push({ ...base, n: ex.length, party: p.party, lead: false, supp: false, friendly: false }); setAsk(ex.length - 1); } }
  else if (role === 'gov_member') { const idx = rostered ? ex.findIndex((x) => x.friendly) : ex.findIndex((x) => !x.lead && !x.friendly && x.heat >= 40); if (rostered) setAsk(idx); else if (idx >= 0) { turnAt = idx; mine = ex[idx]; mine.mine = 'back'; } }
  return { ex, turnAt, mine, role, rostered, opp, gov };
}

/** The scene for the UI. Not sitting: says when the House is back. */
export function qpScene(state, world) {
  const role = qpRole(state);
  const base = { week: state.week, role, roleLabel: ROLE_LABEL[role], floor: ['pm', 'opp_leader', 'opp_member', 'gov_member'].includes(role) };
  if (state.flags?.campaign || !isSitting(world, state.week)) {
    let next = null;
    for (let n = state.week + 1; n < state.week + 40; n++) if (isSitting(world, n)) { next = n; break; }
    return { ...base, sitting: false, nextWeek: state.flags?.campaign ? null : next, why: state.flags?.campaign ? 'Parliament is dissolved for the election. There is no Question Period until the new House meets.' : 'The House is not sitting this week.' };
  }
  const S = qpScript(state, world);
  const done = live(state).qp?.week === state.week ? live(state).qp : null;
  const w = (id) => whoOf(state, world, id);
  const ctx = S.mine ? { topic: S.mine.topic, askerName: nameOf(state, world, S.mine.askerId), ministerName: nameOf(state, world, S.mine.ministerId), rostered: S.rostered } : { topic: S.ex[0]?.topic || { title: 'the day' } };
  const turn = { index: S.turnAt, ...qpOptions(state, world, role, ctx) };
  const exchanges = S.ex.map((x, i2) => {
    const o = { i: i2, asker: w(x.askerId), askerTitle: x.askerTitle, minister: w(x.ministerId), ministerTitle: x.ministerTitle, topic: x.topic.title, q: x.q, a: x.a, heat: x.heat, lead: x.lead, supp: x.supp, friendly: x.friendly, mine: x.mine || null };
    if (x.mine === 'ask') { const opt = turn.options.find((y) => y.id === done?.choice); o.q = opt ? opt.text : null; o.a = done ? done.reply : null; }
    if (x.mine === 'answer') { const opt = turn.options.find((y) => y.id === done?.choice); o.a = opt ? opt.text : null; }
    if (done && x.mine) o.heat = done.heat ?? o.heat;
    return o;
  });
  return { ...base, sitting: true, day: ['Monday', 'Tuesday', 'Wednesday', 'Thursday'][rngFor(state, 'qp-live-day').int(0, 3)], exchanges, turn, done: done ? { choice: done.choice, won: done.won, text: done.text, effects: done.effects } : null,
    order: exchanges.map((x) => ({ name: x.asker?.name, party: x.asker?.party, mine: x.mine || null })), rostered: S.rostered, writeHref: S.rostered && role !== 'pm' ? `#thread/qp-${state.week}` : null };
}

/** The player takes their turn. Once a sitting week. */
export function qpAct(state, world, choice) {
  const sc = qpScene(state, world);
  if (!sc.sitting) return { ok: false, error: sc.why };
  if (sc.done) return { ok: false, error: 'You have had your turn in the House this week.' };
  const opt = sc.turn.options.find((o) => o.id === choice);
  if (!opt) return { ok: false, error: 'Not one of the choices.' };
  const rng = rngFor(state, 'qp-act', choice);
  const roll = (k) => attr(state, k) + rng.normal(0, 2.2) >= 5.5;
  const mineEx = sc.exchanges.find((x) => x.mine);
  const min = mineEx?.minister?.name || 'the minister';
  let won = null, text = '', fx = [], reply = null, heat = mineEx?.heat ?? 50;
  const K = sc.turn.kind;
  if (K === 'ask') {
    const own = sc.role === 'gov_member', lead = sc.role === 'opp_leader';
    if (choice === 'sharp') {
      won = roll('oratory'); heat = won ? 88 : 64;
      reply = won ? `Mr. Speaker, the honourable member has asked a serious question and I will not pretend otherwise. I will take it as notice and return to the House. (${min} sits down quickly; the benches behind are quiet.)` : `Mr. Speaker, I have heard that question asked better, and by members with a firmer grip on the facts. The answer is the one I gave yesterday. (Laughter on the government side.)`;
      text = won ? `It lands. ${min} takes the question as notice, which is as close as a minister comes to saying ouch. The Gallery is writing.` : `${min} swats it away and the government benches laugh. Tomorrow is another day.`;
      fx = won ? [['profile', lead ? 1.5 : 1], ['press', 1], ['caucus', own ? -0.5 : 0.8], ['whip', own ? -1.5 : 0]] : [['profile', -0.3], ['caucus', -0.4], ['whip', own ? -1 : 0]];
    } else if (choice === 'riding') {
      won = true; heat = 38;
      reply = `Mr. Speaker, I know the honourable member's constituency and the people in it. I will write to the member with the particulars this week.`;
      text = 'A sound question, and the local paper will carry it. The minister promises a letter.';
      fx = [['local', 1.2], ['profile', 0.2]];
    } else {
      won = true; heat = own ? 24 : 55;
      reply = own ? `Mr. Speaker, I thank the honourable member for an excellent question. (${min} reads the prepared answer; the opposition groans.)` : `Mr. Speaker, the honourable member reads well. The policy has not failed and will not be changed. (Shouts of "Answer!" from the benches around you.)`;
      text = own ? 'The whip nods from the end of the row. Nobody will remember the question, which was the point.' : 'On message. The leader\'s office will be pleased, and the clip is the party\'s if not your own.';
      fx = own ? [['whip', 1.2], ['leader.loyalty', 0.6]] : [['leader.loyalty', 1], ['caucus', 0.5]];
    }
  } else if (K === 'answer') {
    if (choice === 'straight') { won = attr(state, 'policy') + rng.normal(0, 2) >= 5; heat = 50; text = won ? 'A clean answer with the numbers in it. Your benches thump; the Gallery writes "assured".' : 'The answer runs long and loses the House halfway through. No harm, no clip.'; fx = won ? [['caucus', 1], ['press', 0.8], ['profile', 0.5]] : [['press', -0.3]]; }
    else if (choice === 'attack') { won = roll('oratory'); heat = won ? 92 : 78; text = won ? 'The government benches are on their feet. It will lead the evening news.' : 'The Speaker calls for order, and the story tonight is a Prime Minister losing patience with the House.'; fx = won ? [['profile', 1.5], ['caucus', 1.2], ['press', 0.4]] : [['press', -1], ['profile', -0.5]]; }
    else { won = null; heat = 44; text = 'Nothing given, nothing lost in the chamber. The columnists will call it a non-answer.'; fx = [['press', -0.4], ['stress', -0.5]]; }
  } else if (K === 'back') {
    if (choice === 'thump') { text = 'You thump with the rest. The whip, counting heads from the end of the row, counts yours.'; fx = [['whip', 0.6], ['caucus', 0.3]]; }
    else if (choice === 'heckle') { won = roll('oratory'); text = won ? 'Your line carries across the floor and the Gallery laughs. Somebody upstairs writes it down.' : 'The Speaker: "Order. The honourable member will have a chance to speak when recognized." Your whip does not look round.'; fx = won ? [['profile', 0.5], ['caucus', 0.5]] : [['whip', -0.6]]; }
    else { text = 'You watch how the minister handles the file. Useful, next time it is yours.'; fx = [['leader.competence', 0.4], ['stress', -0.3]]; }
  } else if (sc.role === 'press') {
    if (choice === 'sketch') { text = 'Six hundred words on the day\'s theatre, filed before the bells stop. The desk runs it on page three.'; fx = [['press', 0.8], ['profile', 0.4]]; }
    else if (choice === 'scrum') { won = attr(state, 'media') + rng.normal(0, 2) >= 5; text = won ? `You get a line from ${sc.exchanges[0]?.minister?.name || 'the minister'} that the House did not. It is yours alone until morning.` : 'The minister walks through the microphones without breaking stride.'; fx = won ? [['press', 1.2], ['profile', 0.6]] : [['stress', 0.5]]; }
    else { text = 'You watch. Sometimes that is the job.'; fx = [['stress', -0.5]]; }
  } else {
    if (choice === 'note') { text = 'The page carries your note down. A member reads it, looks up at the gallery and nods.'; fx = [['caucus', 0.5], ['partyBase', 0.3]]; }
    else if (choice === 'lobby') { won = attr(state, 'backroom') + rng.normal(0, 2) >= 5; text = won ? 'Twenty minutes in the lobby and you have spoken to a minister\'s assistant, two members and a whip.' : 'The members are in a hurry today. You are seen, at least.'; fx = won ? [['partyBase', 0.8], ['profile', 0.3], ['caucus', 0.3]] : [['partyBase', 0.2]]; }
    else { text = 'An hour of other people\'s troubles. You leave lighter than you came.'; fx = [['stress', -1]]; }
  }
  const effects = apply(state, fx, 'Question Period');
  live(state).qp = { week: state.week, choice, won, text, effects, reply, heat };
  logLive(state, qpEntry(sc, K, choice, won, opt, mineEx));
  state.log.push({ week: state.week, type: 'qp_live', choice, won });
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
    e.how = choice === 'sharp' ? (won ? `${min} took the question as notice and the Gallery scored the exchange for the questioner.` : `${min} swatted it away to laughter from the government benches.`) : choice === 'riding' ? `${min} promised a letter with the particulars; the question was aimed at the local paper.` : 'It was the party\'s line of the day, delivered as written.';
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
const INTERVIEW_LINES = ['says the party lost touch with the people who knock on doors for it', 'refuses three times to criticize the outgoing leader and makes news by refusing', 'sets out a plan for the first hundred days', 'admits the campaign is behind and says conventions are won on the floor', 'argues the next election will be won in Ontario and Quebec or not at all', 'says the party must stop fighting the last election'];

/** A candidate's platform: the same every time it is asked for (it does not depend on the week). */
export function platformOf(state, world, race, candId) {
  const r = rngFrom(state.seed, 'platform', race.id, candId);
  const isP = candId === state.player.id;
  const rid = isP ? (state.player.ridingDeferred ? null : state.player.ridingId) : world.npcs?.[candId]?.ridingId || state.generated?.[candId]?.ridingId || Object.keys(state.ridings).find((k) => state.ridings[k].mp === candId);
  const R = rid && world.ridingById[rid];
  const base = R ? `${R.name}, ${R.prov}` : state.generated?.[candId]?.region || 'the party at large';
  const planks = r.shuffle(PLANKS).slice(0, 3);
  const st = isP ? { debate: 50 + attr(state, 'oratory') * 5, organization: 40 + attr(state, 'organization') * 6, media: 40 + attr(state, 'media') * 6 } : statsOf(state, world, candId);
  const strength = [['debate', 'the best debater in the field'], ['organization', 'the best organization on the ground'], ['media', 'the candidate the cameras like']].sort((a, b) => (st[b[0]] || 0) - (st[a[0]] || 0))[0][1];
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
    push('debate', scores[0].id, `The ${ordinal(n)} all-candidates debate, in ${rng.pick(CITIES)}: ${nm(scores[0].id)} is judged the winner; ${nm(scores[scores.length - 1].id)} has a difficult night.`);
    const place = scores.findIndex((x) => x.id === p.id);
    if (place >= 0) logLive(state, { kind: 'race', won: place === 0 ? true : place === scores.length - 1 ? false : null, what: `fought the ${ordinal(n)} all-candidates debate of the ${pname(state, race.party)} leadership race (the plan: ${DEBATE_STYLE[style].label.toLowerCase()})`, how: place === 0 ? 'The reporters in the hall judged it the winning performance.' : place === scores.length - 1 ? `It was a difficult night; ${nm(scores[0].id)} was judged the winner.` : `${nm(scores[0].id)} was judged the winner; it was a steady night, ${ordinal(place + 1)} of ${scores.length}.` });
    if (race.plan) race.plan.debate = null;
  }
  const t = rng.pick(race.candidates);
  if (t) push('tour', t.id, `${nm(t.id)} speaks to ${rng.int(12, 90) * 10} party members in ${rng.pick(CITIES)}: ${platformOf(state, world, race, t.id).planks[rng.int(0, 2)].toLowerCase()}.`, 0.4);
  if (rng.chance(0.6)) {
    const taken = new Set([...Object.keys(race.endorsements || {}), ...race.candidates.map((c) => c.id), p.id]);
    const pool = Object.values(state.ridings).map((r) => r.mp).filter((id) => id && !taken.has(id) && partyOf(state, world, id) === race.party && isActive(state, world, id));
    const who = rng.pick(pool), c = rng.weighted(race.candidates, (x) => x.support);
    if (who && c) { race.endorsements[who] = c.id; const rid = Object.keys(state.ridings).find((k) => state.ridings[k].mp === who); push('endorse', c.id, `${nm(who)}, the member for ${world.ridingById[rid]?.name || 'the riding'}, endorses ${nm(c.id)}.`, 0.8 + (statsOf(state, world, who).profile || 10) / 40); }
  }
  if (rng.chance(0.35)) { const c = rng.pick(race.candidates); const outlets = (world.outlets || []).filter((o) => o.name && !/^(Le |La |L')/.test(o.name)); const o = rng.pick(outlets); if (c) push('interview', c.id, `${nm(c.id)}, in a long interview${o ? ` with ${o.name}` : ''}, ${rng.pick(INTERVIEW_LINES)}.`, rng.normal(0.2, 0.6)); }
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
  if (state.phase !== 'open') return { ok: false, error: 'The week is done. Go on to the next turn first.' };
  if (race.acts?.[state.week]) return { ok: false, error: 'You have done your work on the race this week. More next week.' };
  const endorsed = race.endorsements?.[p.id];
  if ((def.cand && !isCand) || (def.backer && (!endorsed || race.party !== p.party || isCand)) || (def.press && posOf(state) !== 'media')) return { ok: false, error: 'That is not open to you in this race.' };
  const rng = rngFor(state, 'race-act', race.id, act);
  const me = race.candidates.find((c) => c.id === (def.backer ? endorsed : p.id));
  let fx = [], text = '', gain = 0;
  if (act === 'phones') { gain = 0.8 + attr(state, 'organization') / 5 + rng.normal(0, 0.4); text = 'Four days on the telephone. A dozen riding presidents say yes; a dozen more say "we\'ll see", which is not no.'; fx = [['stress', 1.5]]; }
  if (act === 'tour') { gain = 0.6 + attr(state, 'retail') / 5 + rng.normal(0, 0.6); text = `Three provinces in five days. The halls are fuller than the organizers feared, especially in ${rng.pick(CITIES)}.`; fx = [['stress', 2.5], ['profile', 0.5]]; }
  if (act === 'paper') { gain = 0.3 + attr(state, 'policy') / 6 + rng.normal(0, 0.3); text = 'The paper gets a respectful editorial and a quarrel with one rival camp, which is the better of the two.'; fx = [['profile', 0.6], ['press', 0.5], ['stress', 1]]; }
  if (act === 'organize') { gain = 0.5 + attr(state, 'organization') / 8; text = `You deliver a list of committed delegates to ${nameOf(state, world, endorsed)}'s campaign. They know who brought it.`; fx = [['partyBase', 0.6], ['stress', 1]]; }
  if (act === 'cover') { text = 'Your piece on the race runs with a photograph. Two campaigns call to complain, which means it was read.'; fx = [['press', 0.8], ['profile', 0.4]]; }
  if (me && gain) me.support = Math.max(1, me.support + gain);
  (race.acts ||= {})[state.week] = act;
  (race.events ||= []).push({ week: state.week, kind: 'you', cand: me?.id || null, text: `You: ${def.label.toLowerCase()}.` });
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
const DEBATE_ROUNDS = [
  { topic: 'The economy', strong: 'sets out a plan for prices and jobs in ninety seconds and does not look at notes', mid: 'holds the line on the economy without giving anyone a headline', weak: 'is pressed twice on the cost of the platform and has no figure' },
  { topic: 'National unity', strong: 'speaks directly to Quebec, in the camera, and the studio goes quiet', mid: 'gives the expected answer on federalism, competently', weak: 'is caught between two audiences and satisfies neither' },
  { topic: 'Who should govern', strong: 'turns the closing statement into the clip every newscast will run', mid: 'closes steadily, asking for a mandate', weak: 'runs out of time in mid-sentence as the moderator cuts in' },
];
const DEBATE_PLAN = { attack: { label: 'Put the Prime Minister on trial', preview: 'Biggest swing either way (Oratory). If it lands, it is the campaign.' }, statesman: { label: 'Look like a Prime Minister', preview: 'A sure, modest gain (Media). No knockout, no disaster.' }, kitchen: { label: 'Talk past them to the kitchen table', preview: 'Plain talk on prices and jobs (Retail). Plays better at home than with the pundits.' } };
const TOUR_LINES = ['a rally that fills the arena', 'a main-street walk with more cameras than voters', 'a factory gate at shift change', 'a town hall that runs an hour over', 'a breakfast with the riding executive and a noon-hour rally', 'a seniors\' residence, then a plant tour', 'an open-line radio hour that makes the national news'];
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
    const rounds = DEBATE_ROUNDS.map((R, ri) => {
      const r = rngFrom(state.seed, 'debate-round', dEv.week, ri);
      const sc = leaders.filter((l) => dEv.effects[l.party] != null).map((l) => ({ l, s: dEv.effects[l.party] + r.normal(0, 0.7) })).sort((a, b) => b.s - a.s);
      return { topic: R.topic, lines: sc.map((x, i2) => ({ party: x.l.party, name: x.l.name, who: x.l.who, player: x.l.player, text: `${x.l.name} ${i2 === 0 ? R.strong : i2 === sc.length - 1 && sc.length > 2 ? R.weak : R.mid}.`, best: i2 === 0 })) };
    });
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
    if (state.phase !== 'open') return { ok: false, error: 'The week is done. Go on to the next turn first.' };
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
  if (holder && holder !== p.id && partyOf(state, world, holder) !== p.party) { p.contest = { kind: 'general', ridingId: c.ridingId || p.ridingId, incumbentNpcId: holder }; return null; }
  if (c.meetingWeek == null) {
    c.ridingId ||= p.ridingId;
    c.openedWeek = state.week; c.meetingWeek = state.week + 6 + rngFrom(state.seed, 'nom-date', c.ridingId, state.week).int(0, 3);
    c.signed = 0; c.sway = 0; c.acts = {};
  }
  return c;
}
function nomRival(state, world, c) {
  const cur = state.ridings[c.ridingId]?.mp;
  const sitting = cur && cur !== state.player.id && partyOf(state, world, cur) === state.player.party ? cur : null;
  if (sitting) return { id: sitting, name: nameOf(state, world, sitting), sitting: true, hold: clamp(0.62 + ((statsOf(state, world, sitting).profile || 20) - 30) / 300, 0.5, 0.75) };
  const r = rngFrom(state.seed, 'nom-rival', c.ridingId);
  const N = world.names || {};
  const lasts = N.last?.[world.ridingById[c.ridingId]?.region]?.en || N.last?.Ontario?.en || ['Campbell'];
  const firsts = Object.values(N.first?.en?.m || {}).flat();
  return { id: null, name: `${r.pick(firsts.length ? firsts : ['John'])} ${r.pick(lasts)}`, sitting: false, hold: 0.5 };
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
  if (c0.kind === 'lost') return { kind: 'lost', riding: R?.name, result: c0.result, canAgain: (state.lastElectionWeek ?? -1) > (c0.heldWeek ?? 0), options: true };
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
  if (act === 'another') { if (!['lost', 'nomination'].includes(p.contest?.kind)) return { ok: false, error: 'Not possible.' }; p.ridingDeferred = true; p.contest = null; return { ok: true, text: 'You are looking for another riding. Choose one from your office when you are ready.' }; }
  if (act === 'again') { if (p.contest?.kind !== 'lost') return { ok: false, error: 'Not possible.' }; p.contest = { kind: 'nomination', incumbentNpcId: state.ridings[p.contest.ridingId]?.mp || null, ridingId: p.contest.ridingId }; nomination(state, world); return { ok: true, text: 'You are a candidate for the nomination again.' }; }
  const c = nomination(state, world);
  if (!c) return { ok: false, error: 'You have no nomination to fight.' };
  if (act === 'speech') { if (!NOM_SPEECH[arg]) return { ok: false, error: 'Not one of the speeches.' }; c.speech = arg; logLive(state, { kind: 'nomination', private: true, what: `plans this speech for the nomination meeting: ${NOM_SPEECH[arg].label.toLowerCase()}` }); return { ok: true, text: `On the night: ${NOM_SPEECH[arg].label.toLowerCase()}.` }; }
  if (!NOM_ACTS[act]) return { ok: false, error: 'Not possible.' };
  if (state.phase !== 'open') return { ok: false, error: 'The week is done. Go on to the next turn first.' };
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
  if (won) {
    p.contest = { kind: 'general', ridingId: c.ridingId, nominated: true, beat: n.rival.id, result, heldWeek: state.week };
    apply(state, [['profile', n.rival.sitting ? 3 : 1.5], ['local', 4], ['whip', n.rival.sitting ? -3 : 0]], 'Won the nomination');
  } else {
    p.contest = { kind: 'lost', ridingId: c.ridingId, result, heldWeek: state.week };
    apply(state, [['caucus', n.rival.sitting ? -2 : 0], ['stress', 4]], 'Lost the nomination');
  }
  state.log.push({ week: state.week, type: 'nomination', won, mine: n.mine, theirs: n.theirs });
  logLive(state, { kind: 'nomination', won, vs: n.rival.name, what: `${won ? 'won' : 'lost'} the ${pname(state, p.party)} nomination meeting in ${R.name}, ${won ? n.mine : n.theirs} votes to ${won ? n.theirs : n.mine}, against ${n.rival.name}${n.rival.sitting ? ', the sitting member' : ''}`, how: n.note ? n.note.replace(/\bYour speech\b/g, 'The speech').replace(/\bYou speak\b/g, 'The challenger spoke').replace(/\byou\b/g, 'the challenger') : null });
  const text = won ? `${p.name} wins the ${pname(state, p.party)} nomination in ${R.name}, ${n.mine} votes to ${n.theirs}${n.rival.sitting ? `, unseating the sitting member, ${n.rival.name}` : ''}.` : `${n.rival.name} holds off ${p.name} for the ${pname(state, p.party)} nomination in ${R.name}, ${n.theirs} votes to ${n.mine}.`;
  return [{ text, result }];
}
/** Whether the player is on the ballot in their riding at a general election. */
export const playerRuns = (state) => { const p = state.player; return p.position === 'candidate' && !!p.ridingId && !p.ridingDeferred && p.contest?.kind !== 'lost'; };

// ================================================================================================ what is on now
/** Every live event the player can walk into this week, for the House hub and the side panel. */
export function liveNow(state, world) {
  const out = [];
  const p = state.player;
  if (state.ending) return out;
  const qp = !state.flags?.campaign && isSitting(world, state.week);
  if (qp) {
    const done = live(state).qp?.week === state.week;
    const role = qpRole(state);
    out.push({ id: 'qp', href: '#qp', label: 'Question Period, live', note: done ? 'You have had your turn; read the exchanges again.' : ['press', 'senator', 'gallery'].includes(role) ? 'Watch from the gallery.' : 'You are on the floor. Your turn will come.', urgent: !done });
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
    out.push({ id: 'nomination', href: '#nomination', label: `The nomination in ${R?.name || 'your riding'}`, note: c.kind === 'lost' ? 'You lost the vote. Decide what comes next.' : c.kind === 'nomination' ? (c.meetingWeek != null && c.meetingWeek - state.week <= 0 ? 'The meeting is this week.' : 'Sign up members before the meeting.') : 'You won. See the count.', urgent: c.kind !== 'general' });
  }
  const last = (state.elections || []).slice(-1)[0];
  if (last && last.kind === 'general' && last.week >= state.week - 1) out.push({ id: 'night', href: '#night', label: 'Election night', note: 'Watch the results come in, province by province.', urgent: true });
  return out;
}

// ================================================================================================ the record for the game master
/** Where the player's standing scenes are now (a nomination fight, a leadership race, a campaign, a by-election). */
export function liveStatus(state, world) {
  const p = state.player, out = [];
  if (state.ending) return out;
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
  const be = Object.values(state.house?.byElections || {}).find((b) => b.status === 'called' && b.playerCandidate);
  if (be) out.push(`By-election: ${p.name} is the ${pname(state, p.party)} candidate in ${world.ridingById[be.ridingId]?.name || 'the riding'}; polling day is ${be.pollingWeek - state.week <= 0 ? 'this week' : `in ${be.pollingWeek - state.week} week${be.pollingWeek - state.week === 1 ? '' : 's'}`}.`);
  return out;
}
/** The player's live scenes for the GM's context: where things stand, then what the player did this turn. */
export function liveLines(state, world, { weeks = null, max = 10 } = {}) {
  let status = [];
  try { status = liveStatus(state, world); } catch { status = []; }
  return [...status, ...recordLines(state, world, { weeks, max })].slice(0, max + 3);
}
