// The other rooms around politics (owner feedback 7 Dec: "and others in that spirit"): Rideau Hall, the Privy Council
// Office and Treasury Board (ministers only), Elections Canada, the Auditor General, the National Press Club, the
// Canadian Labour Congress, the Business Council's rooms, and the First Ministers' Conference with the provincial
// capitals. Each keeps a small record of its own weeks, written from the game as it stood that week, and gives each
// position its own things to do there (instcore.run: hours, a roll, the ledger, the turn report, the live record).
import { inst, F, A, run, shown, roleOf, facts, news, fixedRng, rngFor, round, clamp, num, pct, rate, money, dayOf, dateOf, monthNo, yearOf, surname, nameOf, ministerNow, ministerBy, pmBy, criticOf, addDriver, moveIssue, applyFx, movedLine, fileKey, issueOf, provName, PARTY_PLURAL, PARTY_ADJ, lowerKeep } from './instcore.js';
import { issueLive } from './issues.js';
import { isSitting } from './time.js';
import { ministersNow } from './ministry.js';
import { queueRegard } from './npc.js';
import { nudgeEconomy } from './econ.js';
import { callElection } from './continuity.js';
import { lawOn } from './court.js';

const liveNow = (state, world) => (world.issues || []).filter((i) => issueLive(state, i));
const say = (i) => lowerKeep(i?.say || i?.title || 'the cost of living');
const wkOf = (week) => dayOf(week, 0).replace(/^Monday, /, '');
const keep = (rec, n = 8) => { const ks = Object.keys(rec).map(Number).sort((a, b) => a - b); for (const k of ks.slice(0, Math.max(0, ks.length - n))) delete rec[k]; };
const oppOf = (state, fa) => Object.keys(state.parties || {}).filter((x) => x !== fa.gov && x !== 'OTH').sort((a, b) => (state.parties[b].seats || 0) - (state.parties[a].seats || 0))[0] || null;
const reporters = (world) => Object.values(world.npcs || {}).filter((n) => n.kind === 'reporter').map((n) => n.id).sort();
const tally = (state) => Object.entries(state.parties || {}).filter(([k, x]) => (x.seats || 0) > 0 && k !== 'OTH').sort((a, b) => b[1].seats - a[1].seats).map(([k, x]) => ({ party: k, seats: x.seats }));
const homeOf = (state, world) => { const p = state.player; const r = world.ridingById?.[p.ridingId]; return p.ridingDeferred || !r ? null : r; };

// a weekly thread is titled by what changed: the first sentence of its first notice, cut at a word, else the office's name
const headOf = (t, fallback) => { const x = String(t || '').split(/(?<=[.;:])\s/)[0].replace(/[.;:]$/, '').trim(); if (!x) return fallback; return x.length <= 72 ? x : `${x.slice(0, 72).replace(/\s+\S*$/, '')}…`; };

// ================================================================================================ Rideau Hall
const GG_ID = 'npc_edward_schreyer';
const GH = F({ key: 'government_house', name: 'Government House', role: 'Rideau Hall, 1 Sussex Drive' });
const HONOURS = ['a country doctor from the Gaspé', 'the founder of a prairie co-operative', 'a Cape Breton fiddler', 'a Toronto surgeon', 'an Inuit carver from Cape Dorset', 'a schoolteacher from the Peace River country', 'a Montreal novelist', 'a Vancouver shipbuilder', 'the coach of a Saskatchewan curling rink', 'a Newfoundland folklorist', 'a Winnipeg choir director', 'a nurse from the Yukon'];
const CIRCULAR = ['received the letters of credence of a new ambassador', 'presided at an investiture of the Order of Military Merit', 'opened an exhibition at the National Gallery', 'received the Chief Justice', 'visited a regiment at Petawawa', 'gave a dinner for the Speakers of both Houses', 'received the Prime Minister for the weekly audience', 'toured a hospital in Hull', 'received a delegation of the Royal Canadian Legion', 'laid the cornerstone of a school on the Ottawa River'];
function RH(state) { const I = inst(state); return (I.rideau ||= { weeks: {}, noms: [], gov: null, campaign: false }); }
const nmOf = (state, world, id) => (id === state.player.id ? state.player.name : nameOf(state, world, id)) || 'the new Prime Minister';
const genderOf = (state, world, id) => (id === state.player.id ? state.player.gender : state.generated?.[id]?.gender || world.npcs?.[id]?.gender) === 'f' ? 'f' : 'm';
/** The swearing-in as Government House records it: who, in whose place, why, and with what arithmetic. */
function swearingText(state, world, x) {
  const you = x.pm === state.player.id, who = nmOf(state, world, x.pm), was = x.prev && x.prev !== x.pm ? nmOf(state, world, x.prev) : null;
  const she = genderOf(state, world, x.pm) === 'f', his = you ? 'your' : she ? 'her' : 'his', he = you ? 'you' : she ? 'she' : 'he';
  const gg = world.npcs?.[GG_ID]?.name || 'the Governor General';
  const long = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit' }[x.party] || state.parties?.[x.party]?.name || x.party;
  const total = Object.values(state.parties || {}).reduce((t, q) => t + (q.seats || 0), 0) || 282, maj = Math.floor(total / 2) + 1;
  const sum = x.minority ? `${num(x.seats)} seats in a House of ${total}, ${num(Math.max(1, maj - x.seats))} short of a majority` : `${num(x.seats)} seats in a House of ${total}`;
  const rg = fixedRng(state, 'gg-swear', x.week, x.pm);
  const why = x.cause === 'election'
    ? `${was ? `${was} drove up Sussex Drive at ten to resign${x.prevParty && x.prevParty !== x.party ? ' with the ministry' : ''}, and was thanked for ${x.prevParty && x.prevParty !== x.party ? 'it' : 'the service'}; ` : ''}at eleven the Governor General sent for ${you ? 'you' : who}, whose party the country returned with ${sum}`
    : x.cause === 'vacancy' || x.interim
      ? `The office could not stand empty. The ${long} caucus met that morning and gave ${you ? 'you' : who} its confidence, and the Governor General acted on it within the hour; ${he} ${you ? 'serve' : 'serves'} until the party has chosen its leader`
      : `${was ? `${was} tendered ${genderOf(state, world, x.prev) === 'f' ? 'her' : 'his'} resignation to the Governor General the morning after the convention, as ${genderOf(state, world, x.prev) === 'f' ? 'she' : 'he'} had said ${genderOf(state, world, x.prev) === 'f' ? 'she' : 'he'} would` : 'The convention chose on Saturday'}; the ${long} party being in office, its new leader was sent for the same day and takes over a government with ${sum}`;
  const room = rg.pick([`in the ballroom, under the portrait of the Queen, with ${his} family in the front row of gilt chairs`, `in the ballroom at Rideau Hall, the Clerk of the Privy Council holding the book`, `before a hundred guests in the ballroom, the television lights making the room hotter than the day`, `in the ballroom, where the Clerk of the Privy Council read each oath a phrase at a time`]);
  return `${you ? 'You were' : `${who} was`} sworn as Prime Minister of Canada by ${gg} ${room}: the oath of allegiance, the oath of a Privy Councillor, and the oath of office, in that order. ${why}. The Great Seal changed hands in a leather box, and the Court Circular records the hour as 11:20.`;
}
function swearingMore(state, world, x) {
  const you = x.pm === state.player.id, who = nmOf(state, world, x.pm);
  const she = genderOf(state, world, x.pm) === 'f';
  const mins = ministersNow(state, world).filter((m) => m.npcId !== x.pm).slice(0, 4).map((m) => `${m.name} (${String(m.title || m.portfolios?.[0] || 'minister').replace(/^Minister of /, '')})`);
  const rg = fixedRng(state, 'gg-swear-more', x.week, x.pm);
  const after = rg.pick([`On the steps afterwards ${you ? 'you' : who} took four questions and answered three.`, `The photograph on the front steps took longer than the oaths.`, `${you ? 'You' : who} walked out to the cameras on the gravel and said the work began that afternoon.`]);
  return `${x.interim ? `No new ministry was sworn: the ministers stay where they are until the party has a leader.` : mins.length ? `The ministers took their oaths after ${you ? 'you' : she ? 'her' : 'him'}, one Bible at a time: among them ${mins.join(', ')}.` : `The ministry is to be sworn within the week.`} ${after} ${x.minority ? `The first test is arithmetic: the House has to be met, and the government does not have the votes on its own.` : `With a majority behind ${you ? 'you' : she ? 'her' : 'him'}, the first test is the Speech from the Throne.`}`;
}
export function openRideau(state, world) {
  const r = RH(state), fa = facts(state, world);
  // a swearing-in is recorded the week the office changes hands (continuity.syncPrimeMinister) and told here once
  const sworn = (state.government?.swearings || []).filter((x) => !x.told && x.week >= state.week - 2);
  const swornEv = sworn.map((x) => { x.told = true; news(state, 'rideau', `${nmOf(state, world, x.pm)} has been sworn in as Prime Minister at Rideau Hall.`, { urgent: true }); return { kind: 'swearing', text: swearingText(state, world, x), more: swearingMore(state, world, x) }; });
  if (r.weeks[state.week]) { if (swornEv.length) r.weeks[state.week].ev.unshift(...swornEv); return r; }
  const ev = [...swornEv];
  const rg = fixedRng(state, 'gg-w', state.week);
  r.gov = `${fa.gov}|${fa.pm}`;
  if (fa.campaign && !r.campaign) { ev.push({ kind: 'dissolution', text: `On the advice of the Prime Minister, the Governor General dissolved Parliament and the writs were issued. Polling day is in the week of ${wkOf(state.electionDue?.week || state.week + 9)}.` }); }
  r.campaign = fa.campaign;
  const sat = (w) => isSitting(world, w);
  if (sat(state.week) && !fa.campaign && ![1, 2, 3, 4, 5, 6].some((k) => sat(state.week - k))) { ev.push({ kind: 'throne', text: `The Governor General opened the session and read the Speech from the Throne in the Senate chamber, with the members of the Commons standing at the bar. The ${fa.govLong} government ${fa.minority ? `needs ${num(fa.short)} votes it does not have to carry the Address in Reply` : 'has the votes to carry the Address in Reply'}.` }); news(state, 'rideau', 'The Governor General read the Speech from the Throne; the House begins the debate on the Address in Reply.'); }
  const m = monthNo(state.week), d = +dateOf(state.week).slice(8, 10);
  if ((m === 6 && d >= 22) || (m === 12 && d >= 15 && d <= 21)) {
    const names = rg.shuffle(HONOURS).slice(0, 3);
    ev.push({ kind: 'honours', text: `The Order of Canada list was published: among the new Members, ${names.join(', ')}.` });
    for (const n of r.noms.filter((x) => !x.done)) {
      n.done = true; n.ok = fixedRng(state, 'gg-nom', n.week).next() < (n.band === 'strong' ? 0.65 : n.band === 'fine' ? 0.4 : 0.15);
      const fx = n.ok ? applyFx(state, world, { local: 1.5, profile: 0.5, association: 0.5 }, 1, 'The Order of Canada for your nominee') : [];
      (state.player.office ||= {}).work ||= [];
      state.player.office.work.push({ week: state.week, id: `gg_nom_${n.week}`, kind: 'work', board: 'rideau', label: 'Your nomination for the Order of Canada', band: n.ok ? 'strong' : 'fine', narration: n.ok ? `The list came out on Friday and ${n.who} is on it: a Member of the Order of Canada, on your nomination. The weekly at home put the photograph on its front page, with yours beside it. ${movedLine(fx)}` : `The list came out on Friday, and ${n.who} is not on it. The Advisory Council keeps a file for five years; the Chancellery wrote to say so. Nothing moved.`, facts: { work: 'Order of Canada', band: n.ok ? 'strong' : 'fine', place: 'Rideau Hall' }, effects: fx });
    }
  }
  if (m === 1 && d <= 7) ev.push({ kind: 'levee', text: 'The New Year\'s Levee: the doors of Rideau Hall open to anyone who cares to shake the Governor General\'s hand, and a few thousand did.' });
  if (m === 6 && d > 7 && d <= 14) ev.push({ kind: 'garden', text: 'The garden party: four thousand people on the lawns of Rideau Hall, the band of the Governor General\'s Foot Guards, and strawberries.' });
  r.weeks[state.week] = { ev, circ: [CIRCULAR[(state.week * 3 + rg.int(0, 2)) % CIRCULAR.length], CIRCULAR[(state.week * 3 + 5 + rg.int(0, 2)) % CIRCULAR.length]] };
  keep(r.weeks, 8);
  return r;
}
function rideauEvent(state, r) { const w = r.weeks[state.week]; const e = w?.ev.find((x) => ['levee', 'garden', 'swearing', 'throne'].includes(x.kind)); return e ? { levee: 'the New Year\'s Levee', garden: 'the garden party', swearing: 'the swearing-in', throne: 'the reception after the Speech from the Throne' }[e.kind] : ['a state dinner for a visiting delegation', 'the Governor General\'s reception for the diplomatic corps', 'an investiture and the reception after it', 'a skating party on the rink at Rideau Hall', 'a dinner for the Order of Canada'][state.week % 5]; }
function rideauActs(state, world, R) {
  const r = RH(state), fa = facts(state, world);
  const out = [];
  if (R.pm) out.push(A('gg_audience', 'Call on the Governor General', 2, 'backroom', 'The Prime Minister\'s audience. The usual hour, or the one request only a Prime Minister can make.', { opts: [{ id: 'audience', label: 'The weekly audience', note: 'He advises, encourages and warns. It costs nothing and is sometimes worth a great deal.' }, ...(fa.campaign ? [] : [{ id: 'dissolve', label: 'Ask for a dissolution', note: 'Parliament is dissolved and the country votes in about ten weeks. There is no taking it back.' }])] }));
  if (R.media) out.push(A('gg_cover', 'Cover Government House', 2, 'media', `The Rideau Hall beat: ${rideauEvent(state, r)}, and what the Governor General's week says about the government's.`));
  else out.push(A('gg_nominate', 'Nominate someone for the Order of Canada', 2, 'organization', 'Put a name from home before the Advisory Council, with the letters to support it. The lists come out at the end of June and before Christmas.'));
  out.push(A('gg_attend', `Attend ${rideauEvent(state, r)}`, 3, 'retail', 'An evening at Rideau Hall. Everybody who matters in Ottawa is in one room, and for once nobody is counting votes.'));
  return out;
}
export function actRideau(state, world, id, arg) {
  const R = roleOf(state, world), r = openRideau(state, world);
  return run(state, world, 'rideau', rideauActs(state, world, R), id, arg, (X) => {
    const fa = X.fa, p = state.player;
    if (id === 'gg_audience') {
      if (X.opt.id === 'dissolve') {
        callElection(state, world, { cause: 'request', weeks: 9 });
        r.campaign = true;
        X.apply({ profile: 2, stress: 3 }, 1, 'Asked for a dissolution');
        news(state, 'rideau', `The Prime Minister drove to Rideau Hall and asked for a dissolution. The Governor General granted it: Canadians vote in the week of ${wkOf(state.electionDue.week)}.`, { urgent: true });
        return { band: 'fine', text: `You drove to Rideau Hall yourself, by the Sussex Drive gate, at ten in the morning, and the cameras at the gate told the country before you had reached the door. The audience took twelve minutes. The Governor General asked whether the government ${fa.minority ? 'had lost the confidence of the House or only expected to' : 'was certain'}, heard your answer, and signed. Parliament is dissolved. ${fa.total} seats, nine weeks, and polling day in the week of ${wkOf(state.electionDue.week)}. Nothing that was before the House survives it, and nobody can call it back.`, what: 'asked the Governor General for a dissolution of Parliament, and was granted it' };
      }
      X.apply({ stress: -1.5, 'file.constitution': 1 }, 1, 'The weekly audience at Rideau Hall');
      return { isPrivate: true, band: 'fine', text: `The weekly audience, in the study, with the door shut. You told him where the government stands${fa.minority ? `, ${num(fa.short)} votes short in the House,` : ''} and what is coming. He exercised his three rights, to be consulted, to encourage and to warn, in that order, and the warning was about ${X.pick('warn', ['how long the House can be kept from meeting', 'what a Governor General would have to consider if the government fell early', 'the premiers, who telephone Rideau Hall more than you might think', 'appointments made in the last days of a Parliament'])}. It is the one hour of the week in which nobody wants anything from you.`, what: 'had the Prime Minister\'s weekly audience with the Governor General' };
    }
    if (id === 'gg_cover') {
      X.apply({ press: 1, profile: 0.8 });
      const e = r.weeks[state.week]?.ev[0];
      return { text: `The Rideau Hall beat is two telephone calls a week until the day it is the only story in the country. This week: ${e ? e.text : `the Governor General ${r.weeks[state.week]?.circ[0] || CIRCULAR[0]}, and the press secretary confirmed the guest list for ${rideauEvent(state, r)}`} ${X.good ? `You wrote what it meant: with ${fa.minority ? `a government ${num(fa.short)} short of a majority` : 'a majority government in its stride'}, who was invited and who was seated beside whom is a kind of count. ${world.outletById?.[p.outlet]?.name || 'The paper'} ran it on page three.` : 'It made six paragraphs on the social page.'}`, what: 'covered Government House' };
    }
    if (id === 'gg_nominate') {
      const home = homeOf(state, world);
      const who = X.pick('who', ['a doctor who has delivered half the county', 'the woman who has run the food bank for twenty years', 'a retired principal', 'the founder of the local credit union', 'a veteran who built the Legion hall', 'the conductor of the community choir', 'a shop steward who started the scholarship fund', 'a farmer who has bred a new wheat']);
      r.noms.push({ week: state.week, who, band: X.band });
      X.apply({ local: 0.6, association: 0.4, [`groups.${R.pos === 'union' ? 'labour' : R.pos === 'business' ? 'business' : 'education'}`]: 0.3 }, Math.max(X.mult, 0.5));
      return { text: `The nomination went to the Chancellery at Rideau Hall on Wednesday: ${who}${home ? `, of ${home.name}` : ''}, with ${X.good ? 'eleven letters of support, a page of dates and one photograph' : 'four letters and a covering note written in a hurry'}. The Advisory Council meets under the Chief Justice and tells nobody anything; the next list is published ${monthNo(state.week) < 6 || monthNo(state.week) === 12 ? 'at the end of June' : 'before Christmas'}. ${X.good ? 'The family has been told, in confidence, and is already telling people.' : 'You have not told the family, which is as well.'}`, what: `nominated ${who} for the Order of Canada` };
    }
    // gg_attend: the people in the room
    const pool = [fa.pm, ...Object.values(state.parties || {}).map((x) => x.leaderId), ministerNow(state, world, 'Finance')?.npcId, ministerNow(state, world, 'External')?.npcId].filter((x) => x && x !== p.id && world.npcs?.[x]);
    const met = X.rng.shuffle([...new Set(pool)]).slice(0, 2);
    if (X.good) for (const mid of met) queueRegard(state, mid, 1, 'a conversation at Rideau Hall', { source: 'code', salience: 2, tags: ['rideau'] });
    X.apply(R.media ? { press: 0.8, caucus: 1 } : { profile: 1, press: 0.5, caucus: R.sits ? 0.6 : 0, partyBase: R.sits ? 0 : 0.5 });
    if (X.good && met.length) X.also(`${met.map((mid) => nameOf(state, world, mid)).join(' and ')} think a little better of you`);
    return { text: `${cap(rideauEvent(state, r))}, and the long drive up from the Sussex Drive gate under the maples. ${X.pick('room', ['The Tent Room was full by eight.', 'The ballroom chandeliers were lit and the footmen outnumbered the deputy ministers.', 'The receiving line took forty minutes and was worth it.', 'There were more ambassadors than chairs.'])} ${X.good ? `You had ten minutes with ${met.map((mid) => nameOf(state, world, mid)).join(', and ten with ') || 'a deputy minister who decides more than his minister'}, on neutral ground, with a glass in your hand and no reporter within earshot${R.media ? ' but you' : ''}. ${X.pick('good', ['Things were said that would not have been said on the Hill.', 'You were introduced to the Governor General by someone who mattered, which is the only way to be introduced.', 'You left with two invitations and a telephone number.'])}` : X.pick('bad', ['You spent the evening with a man from the Dominion Carillonneur\'s office and could not get away.', 'Everyone you wanted to see was at the other end of the room, and the room is long.', 'You said the right things to the wrong people.'])}`, what: `was at Rideau Hall for ${rideauEvent(state, r)}` };
  });
}
const cap = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);
export function viewRideau(state, world) {
  const r = openRideau(state, world), fa = facts(state, world), R = roleOf(state, world);
  const gg = world.npcs?.[GG_ID] ? { id: GG_ID } : GH;
  const next = [];
  for (let w = state.week; w <= state.week + 30 && next.length < 5; w++) { const m = monthNo(w), d = +dateOf(w).slice(8, 10); if ((m === 6 && d >= 22) || (m === 12 && d >= 15 && d <= 21)) next.push({ when: wkOf(w), what: 'The Order of Canada list' }); if (m === 1 && d <= 7) next.push({ when: wkOf(w), what: 'The New Year\'s Levee' }); if (m === 6 && d > 7 && d <= 14) next.push({ when: wkOf(w), what: 'The garden party' }); if (w > state.week && isSitting(world, w) && ![1, 2, 3, 4, 5, 6].some((k) => isSitting(world, w - k))) next.push({ when: wkOf(w), what: 'The Speech from the Throne' }); }
  if (state.electionDue?.week >= state.week) next.unshift({ when: wkOf(state.electionDue.week), what: 'Polling day; the Governor General then sends for whoever can command the House' });
  const ref = { id: 'gg-ref', title: 'Rideau Hall at a glance: the Crown\'s part, the calendar and the arithmetic', week: state.week, sticky: true, locked: true, tags: [], by: GH, posts: [{ by: GH, day: 0, time: '09:00', paras: [
    `Rideau Hall, at 1 Sussex Drive, is the house of the Governor General${world.npcs?.[GG_ID] ? `, ${world.npcs[GG_ID].name}` : ''}. Here ministries are sworn, Parliament is summoned, prorogued and dissolved on the Prime Minister's advice, the Speech from the Throne is prepared, and the country's honours are given.`,
    `The arithmetic the Governor General keeps in mind: ${tally(state).map((t) => `${PARTY_PLURAL[t.party] || t.party} ${t.seats}`).join(', ')}; ${fa.majority} make a majority. ${fa.campaign ? 'Parliament is dissolved and the country is voting.' : fa.minority ? `The ${fa.govLong} government is ${num(fa.short)} short. If it lost the confidence of the House, the Prime Minister would come here to ask for a dissolution, and would almost certainly get one; early in a Parliament, the Governor General may instead ask whether another leader can govern.` : `The ${fa.govLong} government has its majority, and the Crown has a quiet time of it.`}`,
    next.length ? `Ahead: ${next.map((x) => `${x.what} (${x.when})`).join('; ')}.` : 'Nothing is fixed in the coming months but the weekly audience.',
    `Nominations for the Order of Canada may be made by anyone, for anyone; ${r.noms.filter((x) => !x.done).length ? `you have ${num(r.noms.filter((x) => !x.done).length)} before the Advisory Council` : 'you have none before the Advisory Council'}.`,
  ], fig: { kind: 'rideau', seats: tally(state), majority: fa.majority, total: fa.total, next } }] };
  const weeks = Object.keys(r.weeks).map(Number).sort((a, b) => b - a).slice(0, 4).map((wk) => { const w = r.weeks[wk]; const big = w.ev[0]; return { id: `gg-w${wk}`, title: big ? `${{ swearing: 'A ministry is sworn', dissolution: 'Parliament is dissolved', throne: 'The Speech from the Throne', honours: 'The Order of Canada list', levee: 'The New Year\'s Levee', garden: 'The garden party' }[big.kind]}: the week at Government House, ${wkOf(wk)}` : `The week at Government House: ${wkOf(wk)}`, week: wk, tags: big && ['swearing', 'dissolution', 'throne'].includes(big.kind) ? ['Breaking'] : [], by: GH, posts: [
    ...w.ev.map((e, i) => ({ by: GH, day: 1 + i, time: '11:00', kind: 'system', paras: [e.text, ...(e.more ? [e.more] : [])] })),
    { by: gg, day: 4, time: '17:00', kind: 'release', from: 'Government House, Ottawa', paras: [`Court Circular. His Excellency the Governor General ${w.circ[0]}, and ${w.circ[1]}. ${w.ev.some((e) => e.kind === 'throne') ? 'His Excellency will receive the Address in Reply when the House has adopted it.' : w.ev.some((e) => e.kind === 'dissolution') ? 'His Excellency will remain in Ottawa for the duration of the campaign.' : 'His Excellency received the Prime Minister at the usual hour.'}`] },
  ] }; });
  return { id: 'rideau', threads: [ref, ...weeks], actions: shown(state, rideauActs(state, world, R)), topic: r.weeks[state.week]?.ev.find((e) => ['throne', 'swearing', 'dissolution'].includes(e.kind)) ? 'Rideau Hall this week' : null };
}

// ================================================================================================ the Privy Council Office and Treasury Board
const CLERK = F({ key: 'clerk_privy_council', name: 'Clerk of the Privy Council', role: 'Privy Council Office, Langevin Block' });
const TBS = F({ key: 'tb_secretary', name: 'Secretary of the Treasury Board', role: 'Treasury Board Secretariat, Place Bell Canada' });
const OIC_POSTS = ['a part-time member of the Canadian Radio-television and Telecommunications Commission', 'a director of Canadian National Railways', 'a citizenship judge', 'a member of the National Parole Board', 'a director of the Canada Council', 'a harbour commissioner', 'a member of the Canadian Wheat Board advisory committee', 'chairman of an Unemployment Insurance board of referees', 'a director of the Export Development Corporation', 'a member of the Immigration Appeal Board'];
const OIC_NAMES = ['Lorne Abbiss', 'Thérèse Malenfant', 'Gordon Skoreyko', 'Winnifred Tuck', 'Bernard Laviolette', 'Clifford Maddox', 'Ellen Baranyai', 'Hugh Gillingham', 'Rita Désilets', 'Morley Fishbein', 'Yolande Cyr', 'Angus Petrie'];
function PC(state) { const I = inst(state); return (I.pco ||= { weeks: {}, subs: [] }); }
export function openPco(state, world) {
  const r = PC(state), fa = facts(state, world);
  if (r.weeks[state.week]) return r;
  const rg = fixedRng(state, 'pco-w', state.week);
  const live = liveNow(state, world);
  const iss = live.length ? live[(state.week * 5 + rg.int(0, 2)) % live.length] : null;
  r.weeks[state.week] = { oic: [0, 1, 2].map((k) => ({ name: OIC_NAMES[(state.week * 3 + k * 5 + rg.int(0, 1)) % OIC_NAMES.length], post: OIC_POSTS[(state.week * 7 + k * 3) % OIC_POSTS.length] })), tb: iss ? { issueId: iss.id, dept: iss.file, amount: rg.int(4, 60), ok: rg.next() < 0.55 } : null, ceiling: Math.max(3, Math.round(fa.cpi - 1.5)) };
  keep(r.weeks, 6);
  return r;
}
function pcoActs(state, world, R) {
  if (!R.cabinet) return [];
  const live = liveNow(state, world).slice(0, 4);
  return [
    A('pco_submission', 'Take a submission to Treasury Board', 4, 'policy', 'Ask the Board for money. For your department it is your job; for your own riding it is noticed, by the voters and by your colleagues.', { opts: [{ id: 'department', label: 'For the department', note: 'A program approved makes you a minister who gets things through.' }, { id: 'home', label: 'For a project at home', note: 'A wharf, an arena, a federal building: gratitude at home, raised eyebrows at the table.' }] }),
    A('pco_appointment', 'Put a name forward for an appointment', 2, 'backroom', 'An Order-in-Council post is in your gift this week. Who gets it says what kind of minister you are.', { opts: [{ id: 'merit', label: 'The best-qualified name', note: 'The press approves; the party organizers wonder what loyalty is for.' }, { id: 'party', label: 'A party loyalist', note: 'The party remembers. So, if it looks bad, does the Gallery.' }] }),
    A('pco_memo', R.pm ? 'Direct a memorandum to cabinet' : 'Write a memorandum to cabinet', 5, 'policy', 'Put a file before your colleagues with a recommendation. If cabinet takes it, it is the government\'s policy and your name is on it.', { opts: live.map((i) => ({ id: i.id, label: cap(say(i)), note: `Bring cabinet to a decision on ${say(i)}.` })) }),
  ];
}
export function actPco(state, world, id, arg) {
  const R = roleOf(state, world), r = openPco(state, world);
  return run(state, world, 'treasury', pcoActs(state, world, R), id, arg, (X) => {
    const fa = X.fa, home = homeOf(state, world);
    const tb = ministerNow(state, world, 'Treasury Board'); const tbName = tb && tb.npcId !== state.player.id ? tb.name : 'the President of the Treasury Board';
    if (id === 'pco_submission') {
      const amt = X.rng.int(3, 24);
      if (X.opt.id === 'home') { X.apply({ local: 2.5, association: 1, 'leader.competence': -0.5, rumour: X.good ? 0 : 0.3 }, X.good ? Math.max(X.mult, 1) : 0.3); r.subs.push({ week: state.week, what: 'home', ok: X.good, amt }); return { isPrivate: !X.good, text: `Treasury Board, Thursday morning, the long room in Place Bell Canada. Your submission: ${money(amt * 100000)} for ${X.pick('proj', ['a wharf and breakwater', 'a federal building on the main street', 'a small-craft harbour', 'an airport terminal', 'a research station'])}${home ? ` in ${home.name}` : ' at home'}. ${tbName} noted that the ceiling on new spending is ${r.weeks[state.week].ceiling} per cent, with inflation at ${pct(fa.cpi)}. ${X.good ? 'It went through on the second pass, with a note that the minister should announce it in person, and soon.' : 'It was deferred "for further analysis", which is how the Board says no to a colleague. Two officials who were in the room dine with reporters.'}`, what: X.good ? 'got a project for home through Treasury Board' : 'had a submission for a project at home deferred by Treasury Board' }; }
      X.apply({ 'leader.competence': 1.5, caucus: 0.8, [`file.${fileKey(R.title?.replace(/^Minister of (State for )?/, '').split(',')[0])}`]: 2 });
      r.subs.push({ week: state.week, what: 'department', ok: X.good, amt });
      return { isPrivate: true, text: `Treasury Board, Thursday morning. Your department's submission asked for ${money(amt * 1000000)} over three years, and you had read it, which is not universal among ministers. ${tbName} wanted to know what you would give up; ${X.good ? 'you named a program, and the room relaxed. Approved, with the usual condition that the money be found within the envelope next year.' : 'you said nothing could be spared, and the Secretary wrote "deferred" beside the item before you had finished the sentence.'} The ceiling is ${r.weeks[state.week].ceiling} per cent this year against inflation of ${pct(fa.cpi)}; every yes at this table is somebody else's no.`, what: X.good ? 'took a departmental submission through Treasury Board' : 'had a departmental submission deferred at Treasury Board' };
    }
    if (id === 'pco_appointment') {
      const w = r.weeks[state.week].oic[0];
      if (X.opt.id === 'party') { X.apply({ partyBase: 2, association: 1.5, press: X.good ? 0 : -1, rumour: X.good ? 0 : 0.3 }, 1); return { text: `The post was ${w.post}. You put forward ${X.pick('who', ['your campaign chairman of two elections', 'the riding association\'s past president', 'a defeated candidate who had earned something', 'the fundraiser who filled the last three dinners'])}, and the Privy Council Office passed the order without comment. ${X.good ? 'It is how every government has always done it, and nobody remarked on it.' : 'A Gallery reporter noticed the name on the list of orders and the name on your nomination papers, and wrote four paragraphs.'}`, what: 'gave an Order-in-Council appointment to a party loyalist' }; }
      X.apply({ press: 0.8, profile: 0.4, partyBase: -0.6, 'leader.competence': 0.5 }, 1);
      return { text: `The post was ${w.post}. The department's short list had three names and no politics; you took the first, whom you have never met. ${X.pick('merit', ['An editorial at home called it "a pleasant surprise".', 'The professional association wrote to say thank you.', 'The party\'s organizer in the province rang to ask, politely, what he should tell the people who worked the last campaign.'])}`, what: 'made an Order-in-Council appointment on the department\'s recommendation' };
    }
    const iss = issueOf(world, X.opt.id);
    const law = lawOn(state, iss.id);
    X.apply({ [`file.${fileKey(iss.file)}`]: 2.5, 'leader.competence': R.pm ? 0 : 1.2, caucus: 0.6 });
    X.issue(iss.id, fa.gov, 0.4 * X.mult);
    if (X.band === 'strong') { addDriver(state, { party: fa.gov, amount: 0.2, label: `a decision on ${say(iss)}`, decayWeeks: 6, source: 'cabinet' }); X.also('the government up a little in the polls'); }
    return { isPrivate: true, text: `The memorandum on ${say(iss)} went to the Privy Council Office on Monday, green paper, twelve pages, with the recommendation on the first. ${law ? `It had to start from what the Supreme Court has said: ${law.text}.` : ''} ${X.good ? `Cabinet took it on Thursday. ${fa.pm === state.player.id ? X.pick('pm', ['You let the table talk for half an hour and then summed up in your own favour, which is the privilege of the chair.', 'Two ministers objected; you asked each what he would do instead, and neither had brought a paper.', 'You took the sense of the room before anyone had quite finished giving it.']) : X.pick('min', [`${fa.pmName} let the table talk for half an hour and summed up in your favour.`, `The Minister of Finance asked what it cost and you had the page open. ${fa.pmName} said "agreed" and moved on.`, `It went through with one amendment, which you had planted so that there would be something to concede.`])} It is the government's position now, and will be said in the House in your words.` : `Cabinet took it on Thursday and sent it back: two ministers had not been consulted and said so, and the Clerk recorded "further work" beside the item.`} ${fa.minority ? `Whatever cabinet decides, the House has to be found: the government is ${num(fa.short)} short.` : ''}`, what: `brought cabinet to a decision on ${say(iss)}` };
  });
}
export function viewPco(state, world) {
  const r = openPco(state, world), fa = facts(state, world), R = roleOf(state, world);
  const mins = (() => { try { return (world && state) ? [] : []; } catch { return []; } })();
  void mins;
  const ministry = (() => { const out = []; for (const w of ['Finance', 'External', 'Justice', 'Energy', 'Treasury Board', 'Employment', 'Transport', 'Agriculture', 'Fisheries', 'Health']) { const m = ministerNow(state, world, w); if (m) out.push({ title: m.title, name: m.name }); } return out; })();
  const ref = { id: 'pco-ref', title: 'The centre at a glance: the ministry, the ceiling and this week\'s orders', week: state.week, sticky: true, locked: true, tags: ['Secret'], by: CLERK, posts: [{ by: CLERK, day: 0, time: '08:00', paras: [
    `The Privy Council Office, in the Langevin Block across Wellington Street from the Hill, is the Prime Minister's department and the cabinet's secretariat: it sets the agenda, records the decisions and reads every memorandum before ministers do. Treasury Board, a committee of cabinet with its own Secretariat, holds the purse: no department spends new money without a submission to it.`,
    `The Prime Minister is ${fa.pmName}. The ministry: ${ministry.map((m) => `${m.name} (${m.title.replace(/^Minister of /, '').replace(/^Secretary of State for /, '')})`).join('; ')}.`,
    `This year's rule from the Board: departments are to plan for increases of no more than ${r.weeks[state.week].ceiling} per cent, with prices rising ${pct(fa.cpi)} and the Bank Rate at ${rate(fa.bank)}. ${fa.minority ? `Nothing that needs a vote can be promised: the government is ${num(fa.short)} short in the House.` : 'What cabinet decides, the House will pass.'}`,
  ], fig: { kind: 'pco', ministry, ceiling: r.weeks[state.week].ceiling, cpi: fa.cpi, oic: r.weeks[state.week].oic } }] };
  const weeks = Object.keys(r.weeks).map(Number).sort((a, b) => b - a).slice(0, 4).map((wk) => { const w = r.weeks[wk]; const iss = w.tb ? issueOf(world, w.tb.issueId) : null; return { id: `pco-w${wk}`, title: `${iss ? `Treasury Board on ${say(iss)}` : 'Orders in Council and Treasury Board minutes'} (${wkOf(wk)})`, week: wk, tags: ['Secret'], by: CLERK, posts: [
    { by: CLERK, day: 3, time: '16:00', kind: 'system', paras: [`Orders in Council approved this week: ${w.oic.map((o) => `${o.name}, to be ${o.post}`).join('; ')}.`] },
    ...(iss ? [{ by: TBS, day: 3, time: '17:30', paras: [`Treasury Board minute. The submission from ${iss.file} on ${say(iss)}, ${money(w.tb.amount * 1000000)} over three years, was ${w.tb.ok ? 'approved, the funds to be found within the department\'s existing envelope in the second and third years' : 'deferred: the Board was not satisfied that the cost had been fully stated, and asks the minister to return with offsets'}. The Board reminds departments that the ceiling of ${w.ceiling} per cent is a ceiling.`] }] : []),
  ] }; });
  return { id: 'treasury', threads: [ref, ...weeks], actions: shown(state, pcoActs(state, world, R)), topic: null };
}

// ================================================================================================ Elections Canada
const CEO = F({ key: 'chief_electoral_officer', name: 'Office of the Chief Electoral Officer', role: 'Elections Canada, 440 Coventry Road' });
/** The spending limit for a candidate (Election Expenses Act, 1974): $1 for each of the first 15,000 electors, 50 cents for each of the next 10,000, 25 cents for each one after. */
export const spendingLimit = (electors) => Math.round(Math.min(electors, 15000) + Math.max(0, Math.min(electors, 25000) - 15000) * 0.5 + Math.max(0, electors - 25000) * 0.25);
function EC(state) { const I = inst(state); return (I.elections ||= { weeks: {} }); }
export function openElections(state, world) {
  const r = EC(state), fa = facts(state, world);
  if (r.weeks[state.week]) return r;
  const notes = [];
  const byes = Object.entries(state.house?.byElections || {}).map(([rid, b]) => ({ rid, name: world.ridingById?.[rid]?.name || rid, ...b }));
  for (const b of byes) {
    if (b.status === 'called' && (b.calledWeek || 0) >= state.week - 1) notes.push(`A writ has been issued for a by-election in ${b.name}; polling in the week of ${wkOf(b.pollingWeek || state.week + 6)}. The returning officer has opened an office; nominations close twenty-one days before polling day.`);
    else if (b.status === 'called') notes.push(`${b.name}: the by-election campaign continues; polling in the week of ${wkOf(b.pollingWeek || state.week + 1)}. Candidates are reminded that the spending limit there is ${money(spendingLimit(world.ridingById?.[b.rid]?.electors || 45000))}.`);
    else if (b.status !== 'held') notes.push(`${b.name} is vacant. The Speaker's warrant has been received; the writ must issue within six months.`);
  }
  const rep = (state.elections || []).filter((e) => e.week >= state.week - 1).slice(-1)[0];
  if (rep) notes.push(rep.kind === 'by' ? `The return of the writ for ${rep.name} has been received: ${rep.ballot?.[0]?.name || 'the winner'} is declared elected. Candidates' returns of election expenses are due within four months.` : `The writs for the general election are being returned. Every candidate's return of election expenses, audited, is due within four months of polling day.`);
  if (fa.campaign) notes.push(`The general election: polling in the week of ${wkOf(state.electionDue?.week || state.week)}. Enumerators are going door to door in pairs, one named by each of the two leading parties in the riding; the preliminary lists follow; advance polls open nine and seven days before polling day.`);
  if (!notes.length) notes.push(`No writ is outstanding. All ${fa.total} seats are filled${fa.minority ? `; with a minority government, returning officers have been told to keep their supplies where they can find them` : ''}.`);
  r.weeks[state.week] = { notes };
  keep(r.weeks, 6);
  return r;
}
function ecActs(state, world, R) {
  const fa = facts(state, world);
  const camp = fa.campaign || Object.values(state.house?.byElections || {}).some((b) => b.status === 'called');
  if (R.media) return [A('ec_returns', 'Go through the spending returns', 4, 'policy', 'The candidates\' returns are public at the returning officer\'s. Who spent what, who gave it, and who went over.'), A('ec_explain', 'Explain the rules to your readers', 2, 'media', camp ? 'How the vote works this time: enumeration, the lists, the limits, the advance poll.' : 'What happens on the day a government falls: the writs, the enumerators, the nine weeks.')];
  if (['union', 'business', 'lobbyist'].includes(R.pos)) return [A('ec_give', R.pos === 'union' ? 'Give the union\'s money within the Act' : 'Give within the Act, and be seen to', 2, 'backroom', 'A contribution to a party, receipted and disclosed (every gift over $100 is published). The party remembers; so does the list.', { cost: 1000 }), A('ec_returns', 'Read who gave what', 3, 'policy', 'The parties\' annual returns: which companies and unions gave to whom. Useful to know before you ask anyone for anything.')];
  return [
    A('ec_agent', R.pos === 'staffer' || R.pos === 'senator' ? 'Go over the party\'s books with the chief agent' : 'Sit down with your official agent', 2, 'organization', 'Receipts, the tax-credit forms, the limit. Dull, and the one thing that ends careers when it is done badly.'),
    A('ec_lists', camp ? 'Work the preliminary voters\' list' : 'Get the association ready for a writ', 3, 'organization', camp ? 'Check the enumerators\' list against your canvass and get your people added before revision closes.' : 'Scrutineers named, an enumerator for every poll, a hall booked. A minority can fall on any Thursday.'),
  ];
}
export function actElections(state, world, id, arg) {
  const R = roleOf(state, world);
  openElections(state, world);
  return run(state, world, 'elections', ecActs(state, world, R), id, arg, (X) => {
    const fa = X.fa, p = state.player, home = homeOf(state, world);
    const limit = spendingLimit(home?.electors || 45000);
    if (id === 'ec_returns') {
      const last = (state.elections || []).slice(-1)[0];
      if (R.media) { X.apply({ press: 1.5, profile: 1 }); return { text: `Four hours with the returns, a pencil and an adding machine. ${last ? `In ${last.name || 'the last contest'}` : 'In the last general election'} the limit for a riding of forty-five thousand electors was ${money(spendingLimit(45000))}; ${X.good ? `you found ${X.pick('find', ['a candidate who reported a campaign office at no rent, owned by a contributor', 'three campaigns whose printing bills were dated after polling day', 'a riding where the winner spent to within forty dollars of the limit and the loser a third of it', 'an association that raised twice what its candidate was allowed to spend'])}, and wrote it with the figures. The Chief Electoral Officer's office confirmed the numbers and declined to say more.` : 'everything added up, to the dollar, which is not a story.'}`, what: 'went through the candidates\' spending returns' }; }
      X.apply({ caucus: 0.8, 'groups.business': R.pos === 'union' ? 0 : 0.4, 'groups.labour': R.pos === 'union' ? 0.5 : 0, partyBase: 0.4 }, Math.max(X.mult, 0.5));
      return { isPrivate: true, text: `The parties' returns, an afternoon's reading. Every contribution over a hundred dollars is there by name: the banks give to two parties in equal amounts, the unions to one, and the oil companies to whoever governs. ${X.good ? 'You now know who is on whose list, which is worth more than most briefings: you will not ask a favour of a man whose rival you finance.' : 'It told you what you already suspected.'}`, what: 'studied the parties\' returns of contributions' };
    }
    if (id === 'ec_explain') { X.apply({ profile: 1.2, press: 0.6 }); return { text: `A reader's guide, eight hundred words: ${fa.campaign ? `how to get on the list before revision closes, where the advance poll is, and what a candidate may spend (${money(spendingLimit(45000))} in a riding of forty-five thousand)` : `what happens on the day a government falls. The writs go out to ${fa.total} returning officers, enumerators knock on every door in the country in pairs, and nine weeks later it is over`}. ${X.good ? 'The switchboard took calls about it for two days; the desk wants one like it every campaign.' : 'It ran below the fold, beside the bridge column.'}`, what: 'explained the election rules to readers' }; }
    if (id === 'ec_give') { X.apply({ partyBase: 2, caucus: 1, press: X.good ? 0 : -0.5 }, 1); return { text: `A cheque for ${money(1000)}, made out to the party's registered agent, receipted on the official form. It will be in the return that is published next year, with ${R.pos === 'union' ? 'the union\'s' : 'your'} name beside it for anyone who cares to look. ${X.good ? 'The party\'s treasurer rang to say thank you, and to ask whether you would take a table in the spring.' : 'A reporter who reads the returns has already asked whether the gift had anything to do with a file of yours before the government.'}`, what: 'made a disclosed contribution to a party' }; }
    if (id === 'ec_agent') {
      X.apply({ association: 1.2, rumour: -0.3, donors: X.good ? 4 : 0 }, 1);
      return { isPrivate: true, text: `Two hours at the kitchen table with ${home ? 'your official agent' : 'the party\'s chief agent'} and a shoebox. The limit ${home ? `in ${home.name} (${(home.electors || 45000).toLocaleString('en-CA')} electors) is ${money(limit)}` : `for a riding of forty-five thousand electors is ${money(limit)}`}; a contributor gets seventy-five cents back from Ottawa on each of the first hundred dollars; nobody but the agent may spend a cent. ${X.good ? 'Every receipt was there. The auditor will have nothing to write, which is the highest praise an agent gets.' : 'Three receipts were missing and one donor had been thanked twice. It is fixed now, and you have learned to look.'}`, what: 'went over the books with the official agent' };
    }
    const camp = fa.campaign || Object.values(state.house?.byElections || {}).some((b) => b.status === 'called');
    X.apply(camp ? { local: 1.5, association: 1.5 } : { association: 2, partyBase: 0.6 });
    return { isPrivate: true, text: camp ? `The preliminary list came from the returning officer on Tuesday, poll by poll, typed. Your canvassers checked it against the cards: ${X.good ? `${X.rng.int(120, 380)} of your own people were missing, most of them in the new subdivision and the apartment blocks, and every one was sworn in before revision closed.` : 'the cards were three years old, and by the time the gaps were found the revising officer had gone home.'}` : `A meeting in ${home ? 'the church basement' : 'a committee room at headquarters'}: a scrutineer named for every poll, an enumerator ready to be nominated the day the writ drops, a hall booked on spec, and the sign locations from last time confirmed by telephone. ${X.good ? `With the government ${fa.minority ? `${num(fa.short)} short of a majority` : 'able to choose its own date'}, the association is ready on a week's notice.` : 'Half the poll captains from last time have moved, and nobody had told the secretary.'}`, what: camp ? 'worked the preliminary voters\' list' : 'got the association ready for an election' };
  });
}
export function viewElections(state, world) {
  const r = openElections(state, world), fa = facts(state, world), R = roleOf(state, world);
  const home = homeOf(state, world);
  const byes = Object.entries(state.house?.byElections || {}).map(([rid, b]) => ({ riding: world.ridingById?.[rid]?.name || rid, status: b.status, when: b.pollingWeek ? wkOf(b.pollingWeek) : null })).filter((b) => b.status !== 'held');
  const last = (state.elections || []).filter((e) => e.kind === 'general').slice(-1)[0] || null;
  const ref = { id: 'ec-ref', title: 'Elections Canada at a glance: the seats, the writs and the limits', week: state.week, sticky: true, locked: true, tags: [], by: CEO, posts: [{ by: CEO, day: 0, time: '09:00', paras: [
    `The Chief Electoral Officer answers to the House of Commons, not to the government. This office issues the writs, appoints nothing (returning officers are named by cabinet), counts everything, and since 1974 polices what candidates and parties raise and spend.`,
    `The House: ${tally(state).map((t) => `${PARTY_PLURAL[t.party] || t.party} ${t.seats}`).join(', ')}; ${fa.total} seats, ${fa.majority} for a majority. ${last ? `The last general election was held in the week of ${wkOf(last.week)}.` : 'The last general election was held on 22 May 1979.'} ${fa.campaign ? `A general election is under way: polling in the week of ${wkOf(state.electionDue?.week || state.week)}.` : 'A Parliament lasts five years at most; a minority seldom sees two.'}`,
    byes.length ? `By-elections: ${byes.map((b) => `${b.riding} (${b.status === 'called' ? `polling ${b.when}` : 'vacant, no writ yet'})`).join('; ')}.` : 'No seat is vacant.',
    `The limits: a candidate may spend $1 for each of the first 15,000 electors, 50 cents for each of the next 10,000 and 25 cents for each one after${home ? `; in ${home.name}, with ${(home.electors || 45000).toLocaleString('en-CA')} electors, that is ${money(spendingLimit(home.electors || 45000))}` : `; in a riding of 45,000 electors, ${money(spendingLimit(45000))}`}. A candidate who wins fifteen per cent of the vote is reimbursed part of it. A contributor gets a tax credit of 75 per cent on the first $100. Gifts over $100 are published.`,
  ], fig: { kind: 'elections', seats: tally(state), total: fa.total, majority: fa.majority, byes, limit: spendingLimit(home?.electors || 45000), electors: home?.electors || 45000, riding: home?.name || null } }] };
  const weeks = Object.keys(r.weeks).map(Number).sort((a, b) => b - a).slice(0, 4).map((wk) => ({ id: `ec-w${wk}`, title: `${headOf(r.weeks[wk].notes[0], 'Notices from the Chief Electoral Officer')} (${wkOf(wk)})`, week: wk, by: CEO, posts: r.weeks[wk].notes.map((t, i) => ({ by: CEO, day: Math.min(4, i), time: '10:00', kind: 'system', paras: [t] })) }));
  return { id: 'elections', threads: [ref, ...weeks], actions: shown(state, ecActs(state, world, R)), topic: null };
}

// ================================================================================================ the Auditor General
const AG = F({ key: 'auditor_general', name: 'Office of the Auditor General', role: '240 Sparks Street' });
const FINDING = [(c) => `${c.dept} could not show that ${money(c.amt)} in grants and contributions paid under its programs on ${c.say} reached the people they were voted for: in ${c.n} of the files examined there was no record of what was done with the money`, (c) => `${c.dept} let ${money(c.amt)} in contracts for its work on ${c.say} without tender, citing urgency in every case; in most, the urgency was the end of the fiscal year`, (c) => `a computer system bought by ${c.dept} for its work on ${c.say} was delivered two years late at ${money(c.amt)}, three times the estimate given to Treasury Board, and does not yet work`, (c) => `Parliament voted money for ${c.say} under one heading and ${c.dept} spent ${money(c.amt)} of it under another, without coming back to the House`, (c) => `${c.dept} has ${money(c.amt)} in overpayments from its programs on ${c.say} on its books and has stopped trying to collect most of them`, (c) => `the cost to the Treasury of the government's measures on ${c.say} was understated to Parliament by ${money(c.amt)}, because commitments already made were left out of the estimates`];
function AU(state) { const I = inst(state); return (I.auditor ||= { findings: [], seq: 0, lastReport: 0 }); }
function report(state, world, r, n, label) {
  const live = liveNow(state, world);
  const rg = fixedRng(state, 'ag-rep', state.week);
  const picks = rg.shuffle(live.length ? live : [{ id: null, file: 'Finance', say: 'the public accounts' }]).slice(0, n);
  const made = picks.map((iss, k) => { const f = { id: `f${++r.seq}`, week: state.week, issueId: iss.id, dept: `the Department of ${iss.file === 'Treasury Board' ? 'Supply and Services' : iss.file === 'Federal-Provincial' ? 'Finance' : iss.file}`, file: iss.file, amt: rg.int(2, 90) * 1000000, n: rg.int(11, 60), form: (state.week + k * 2 + rg.int(0, 1)) % FINDING.length, say: say(iss), label, used: null }; r.findings.push(f); return f; });
  if (r.findings.length > 12) r.findings.splice(0, r.findings.length - 12);
  r.lastReport = state.week;
  return made;
}
const findingText = (f) => FINDING[f.form]({ dept: f.dept, amt: f.amt, n: f.n, say: f.say });
export function openAuditor(state, world) {
  const r = AU(state), fa = facts(state, world);
  if (r.week === state.week) return r;
  r.week = state.week;
  if (!r.findings.length) { report(state, world, r, 2, 'the report tabled last spring'); r.lastReport = 0; return r; }
  const m = monthNo(state.week), d = +dateOf(state.week).slice(8, 10);
  if (m === 11 && d >= 15 && d <= 21) { const made = report(state, world, r, 3, `the annual report for ${yearOf(state.week)}`); addDriver(state, { party: fa.gov, amount: -0.3, label: 'the Auditor General\'s report', decayWeeks: 6, source: 'auditor' }); news(state, 'auditor', `The Auditor General's annual report was tabled in the House. Among the findings: ${findingText(made[0])}.`, { urgent: true }); }
  else if (state.week - r.lastReport >= 11 && rngFor(state, 'ag-special').chance(0.3)) { const made = report(state, world, r, 1, 'a special examination'); addDriver(state, { party: fa.gov, amount: -0.12, label: 'the Auditor General', decayWeeks: 5, source: 'auditor' }); news(state, 'auditor', `The Auditor General has reported on a special examination: ${findingText(made[0])}.`); }
  return r;
}
function agActs(state, world, R) {
  const r = AU(state);
  const open = r.findings.filter((f) => state.week - f.week <= 30).slice(-4).reverse();
  const opts = open.map((f) => ({ id: f.id, label: `${cap(f.say)}: ${money(f.amt)}`, note: `${cap(findingText(f))}.` }));
  if (R.media) return [A('ag_story', 'Mine the Auditor General\'s report', 3, 'policy', 'Take one finding and follow the money past where the report stops.', { opts }), A('ag_lockup', 'Coffee with an audit principal', 2, 'backroom', 'Not for attribution. What the next report is looking at.')];
  if (R.sits && !R.gov) return [A('ag_pac', R.pos === 'senator' ? 'Take a finding to the Senate National Finance committee' : 'Take a finding to Public Accounts', 3, 'policy', 'The committee an opposition member chairs. Call the deputy minister and ask where the money went.', { opts }), A('ag_question', 'Put a finding to the minister in public', 1, 'media', 'A statement and a demand for an answer. It keeps the finding in the papers a second week.', { opts })];
  if (R.gov && (R.sits || R.cabinet || R.pos === 'staffer')) return [A('ag_answer', R.pos === 'staffer' ? 'Draft the government\'s answer to a finding' : 'Answer a finding', 3, 'policy', 'Get the department\'s side on the record before the opposition owns the number.', { opts }), A('ag_fix', R.cabinet ? 'Order the department to fix it' : 'Press the minister to fix it', 2, 'backroom', 'A quiet repair is worth more than a loud defence, and is noticed only by those who matter.', { opts })];
  return [A('ag_use', R.partisan && !R.gov ? 'Use a finding against the government' : R.pos === 'lobbyist' ? 'Read the report for a client' : 'Read the report for your people', 2, 'policy', 'What the Auditor General found, and what it means for the people you speak for.', { opts }), A('ag_tip', 'Send the Auditor General a tip', 2, 'backroom', 'You see where federal money goes at your end. A letter to 240 Sparks Street, with dates, may be in the next report.')];
}
export function actAuditor(state, world, id, arg) {
  const R = roleOf(state, world), r = openAuditor(state, world);
  return run(state, world, 'auditor', agActs(state, world, R), id, arg, (X) => {
    const fa = X.fa, p = state.player;
    const f = X.opt ? r.findings.find((x) => x.id === X.opt.id) : null;
    const min = f ? ministerNow(state, world, f.file) : null; const minName = min && min.npcId !== p.id ? min.name : 'the minister';
    const opp = oppOf(state, fa);
    if (id === 'ag_tip') { X.apply({ profile: X.good ? 0.5 : 0, 'file.finance': 1 }, 1); if (X.good) r.tip = { week: state.week }; return { isPrivate: true, plainLabel: true, text: `Three pages to the Auditor General, with dates, cheque numbers and the name of the program: federal money ${X.pick('what', ['paid twice for the same dredging', 'spent on a training centre that has trained nobody', 'granted to a firm that closed the month the cheque cleared', 'for a wharf extension that is eleven feet shorter than the one invoiced'])}. ${X.good ? 'An audit principal telephoned within the week to ask for copies. Whatever comes of it will come in the Auditor General\'s time, not yours.' : 'The acknowledgement was a form letter. The office receives a great many of these.'}`, what: 'sent the Auditor General a tip about federal spending' }; }
    if (id === 'ag_lockup') { X.apply({ press: 0.8, caucus: 1, 'file.finance': 1 }, Math.max(X.mult, 0.4)); return { isPrivate: true, plainLabel: true, text: `Coffee in the basement cafeteria at 240 Sparks with a principal who has audited four departments. ${X.good ? `Not for attribution: the office is looking hard at ${say(liveNow(state, world)[state.week % Math.max(1, liveNow(state, world).length)])}, and at how much was spent in the last week of March. You will know where to stand when the next report is tabled.` : 'You learned how an audit is planned and nothing about what the next one will say.'}`, what: 'had a background conversation at the Auditor General\'s office' }; }
    f.used = (f.used || 0) + 1;
    if (id === 'ag_story') { X.apply({ press: 1.5, profile: 1.2, 'file.finance': 0.8 }); if (X.good) addDriver(state, { party: fa.gov, amount: -0.1, label: 'spending in the papers', decayWeeks: 4, source: 'auditor' }); return { text: `The report said that ${findingText(f)}. You went past where it stops: ${X.pick('past', ['the regional office that signed the cheques', 'the consultant whose name is on four of the contracts', 'the assistant deputy minister who has since been promoted', 'the town where the money was supposed to arrive'])}. ${X.good ? `Three days of telephone calls produced a name, a date and a document, and ${world.outletById?.[p.outlet]?.name || 'the paper'} led with it. ${minName} was asked about it in the corridor and said the department was reviewing its procedures.` : `The trail went into ${f.dept} and did not come out. You wrote the finding with the context, which is more than most did.`}`, what: `followed up the Auditor General's finding on ${f.say}` }; }
    if (id === 'ag_pac' || id === 'ag_question') {
      X.apply(id === 'ag_pac' ? { [`file.${fileKey(f.file)}`]: 2, press: 1, caucus: 0.8 } : { press: 1, profile: 0.8, caucus: 0.4 });
      if (f.issueId) { X.issue(f.issueId, fa.gov, -0.25 * Math.max(0, X.mult)); if (R.partisan) X.issue(f.issueId, p.party, 0.2 * Math.max(0, X.mult)); }
      return id === 'ag_pac' ? { text: `${R.pos === 'senator' ? 'The Senate Committee on National Finance' : 'The Standing Committee on Public Accounts'}, Tuesday at half past nine, with the deputy minister of ${f.dept.replace(/^the Department of /, '')} in the witness chair and the Auditor General's people at the side table. The finding: ${findingText(f)}. ${X.good ? `You asked who signed, on what date, and on whose authority, and you asked it three times. On the third the deputy undertook to table the file. ${X.pick('good', ['The Gallery, which rarely comes to this committee, came back in the afternoon.', 'The chairman adjourned so the undertaking could be typed while it was fresh.', 'It was the deputy\'s worst morning since estimates.'])}` : 'The deputy had been briefed for exactly your questions, and answered each of them at length and none of them in substance.'}`, what: `questioned officials at committee on the Auditor General's finding about ${f.say}` } : { text: `Your statement went out with the page number: "The Auditor General says that ${findingText(f)}. ${minName} has had the report for weeks. Where is the money?" ${X.good ? 'It was the second item on the noon news, and the minister\'s office was asked for comment by four outlets before two o\'clock.' : 'The minister\'s office replied that procedures had been strengthened, and the reply was printed more fully than the question.'}`, what: `demanded an answer from the minister on the Auditor General's finding about ${f.say}` };
    }
    if (id === 'ag_answer' || id === 'ag_fix') {
      X.apply(id === 'ag_answer' ? { 'leader.competence': 1, caucus: 0.8, press: 0.4 } : { [`file.${fileKey(f.file)}`]: 1.5, 'leader.competence': 0.8 }, Math.max(X.mult, 0.3));
      if (f.issueId && X.good) X.issue(f.issueId, fa.gov, 0.2 * X.mult);
      if (id === 'ag_fix' && X.good) { addDriver(state, { party: fa.gov, amount: 0.08, label: 'answered the Auditor General', decayWeeks: 4, source: 'auditor' }); f.fixed = true; }
      return id === 'ag_answer' ? { text: `The finding was that ${findingText(f)}. ${R.pos === 'staffer' ? 'You drafted' : 'You gave'} the government's answer before ${opp ? `the ${PARTY_PLURAL[opp] || opp}` : 'the opposition'} could set the terms: what the money bought, what has been recovered, and which of the Auditor General's recommendations the department accepted the day it read them. ${X.good ? 'It was reported as an answer. Most are reported as an excuse.' : 'It read as a defence of the indefensible, and one columnist said exactly that.'}`, what: `answered the Auditor General's finding on ${f.say} for the government` } : { isPrivate: true, text: `${R.cabinet ? `You sent for the deputy and the comptroller and asked for one thing: that the finding on ${f.say} not be true by the time the Public Accounts Committee meets.` : `You went to see ${minName} about the finding on ${f.say}, with a suggestion and not a complaint: fix it before the committee meets, and say so.`} ${X.good ? `New signing authorities, a recovery plan for ${money(Math.round(f.amt / 300000) * 100000)}, and a letter to the Auditor General saying so. It will be a footnote in next year's report, which is the best a finding can come to.` : 'The department explained at length why nothing could be done before the next fiscal year.'}`, what: `pressed for the department to fix what the Auditor General found on ${f.say}` };
    }
    // ag_use
    const against = R.partisan && !R.gov;
    X.apply(against ? { partyBase: 1, local: 0.8, press: 0.4 } : R.pos === 'lobbyist' ? { 'money.personal': 900, 'groups.business': 0.6 } : { [`groups.${R.pos === 'union' ? 'labour' : R.pos === 'business' ? 'business' : 'education'}`]: 1, local: 0.6, [`file.${fileKey(f.file)}`]: 1 });
    if (against && f.issueId) X.issue(f.issueId, p.party, 0.2 * Math.max(0, X.mult));
    return { isPrivate: R.pos === 'lobbyist', text: `The finding: ${findingText(f)}. ${against ? `You put it on one sheet for the doorstep and the party paper: the figure, the page number, and the name of the ${fa.govLong} minister responsible.` : R.partisan && R.gov && !['union', 'business', 'lobbyist', 'mla', 'mayor'].includes(R.pos) ? 'You worked out what to say when it is thrown at you on a doorstep: what was spent before this government took office, what has been repaired since, and the one sentence that admits the rest.' : R.pos === 'lobbyist' ? 'You wrote the client two pages on what it means: which program will be frozen while the department repairs it, and for how long.' : `You told ${R.pos === 'mayor' ? 'council' : R.pos === 'mla' ? 'the legislature\'s public accounts committee' : 'your members'} what it means at their end of the pipe: the same department sends money here, on the same forms.`} ${X.good ? X.pick('good', ['People kept the sheet.', 'It was quoted back to you within the week.', 'The questions it raised were the right ones.']) : 'It was a great many zeros for a short piece of paper.'}`, what: `made use of the Auditor General's finding on ${f.say}` };
  });
}
export function viewAuditor(state, world) {
  const r = openAuditor(state, world), fa = facts(state, world), R = roleOf(state, world);
  const recent = r.findings.slice(-6).reverse();
  const total = recent.reduce((n, f) => n + f.amt, 0);
  const ref = { id: 'ag-ref', title: 'The Auditor General at a glance: what was found and what became of it', week: state.week, sticky: true, locked: true, tags: [], by: AG, posts: [{ by: AG, day: 0, time: '09:00', paras: [
    `The Auditor General of Canada is an officer of Parliament, not of the government: he audits every department and reports to the House once a year, in the autumn, and whenever he thinks the House should not wait. The Standing Committee on Public Accounts, chaired by a member of the opposition, takes the report from there.`,
    `On the table now: ${num(recent.length)} findings worth ${money(total)}. ${recent.slice(0, 3).map((f) => `From ${f.label}: ${findingText(f)}`).join('. ')}.`,
    `The ${fa.govLong} government answers for all of it, including what was spent before it took office; ${fa.minority ? 'in a minority House the committee can send for anyone it likes' : 'with a majority on the committee, the government decides how long the hearings last'}.`,
  ], fig: { kind: 'auditor', rows: recent.map((f) => ({ what: f.say, dept: f.dept.replace(/^the Department of /, ''), amount: f.amt, from: f.label, status: f.fixed ? 'repaired' : f.used ? 'taken up' : 'unanswered' })), total } }] };
  const byReport = new Map();
  for (const f of recent) { if (!byReport.has(f.week)) byReport.set(f.week, []); byReport.get(f.week).push(f); }
  const crit = criticOf(state, world, 9);
  const threads = [...byReport].slice(0, 3).map(([wk, fs]) => { const w = Math.max(1, wk); const fin = ministerBy(state, world, fs[0].file === 'Treasury Board' ? 'Treasury' : fs[0].file, `Office of the Minister responsible`); return { id: `ag-r${wk}`, title: `${cap(fs[0].label)}: ${fs.map((f) => f.say).join('; ')}`, week: w, tags: state.week - wk <= 1 ? ['Breaking'] : [], by: AG, posts: [
    { by: AG, day: 1, time: '14:00', kind: 'release', from: 'Office of the Auditor General of Canada', paras: fs.map((f) => `${cap(findingText(f))}.`) },
    ...(crit ? [{ by: { id: crit }, day: 1, time: '15:30', paras: [`${money(fs.reduce((n, f) => n + f.amt, 0))}, in the Auditor General's own words. I will be asking the Public Accounts Committee to call the deputy minister, and I will be asking the minister, in the House, whether he read the report before the newspapers did.`] }] : []),
    { by: fin, day: 2, time: '11:00', paras: [`The government thanks the Auditor General and accepts his recommendations. ${fs[0].label === 'the report tabled last spring' ? 'Much of what he describes was spent before this ministry was sworn; the cleaning up falls to us, and is under way.' : 'The department has already changed its procedures, and I will report to the committee on each point.'}`] },
  ] }; });
  return { id: 'auditor', threads: [ref, ...threads], actions: shown(state, agActs(state, world, R)), topic: state.week - r.lastReport <= 1 && r.lastReport ? 'the Auditor General\'s report' : null };
}

// ================================================================================================ the National Press Club
const CLUB = F({ key: 'press_club', name: 'National Press Club', role: '150 Wellington Street' });
function NP(state) { const I = inst(state); return (I.pressclub ||= { weeks: {} }); }
export function openPressClub(state, world) {
  const r = NP(state), fa = facts(state, world);
  if (r.weeks[state.week]) return r;
  const rg = fixedRng(state, 'npc-w', state.week);
  const live = liveNow(state, world);
  const iss = live.length ? live[(state.week * 3 + rg.int(0, 1)) % live.length] : null;
  const speakers = [fa.pm, ...Object.values(state.parties || {}).map((x) => x.leaderId), ...['Finance', 'External', 'Energy', 'Justice', 'Employment'].map((w) => ministerNow(state, world, w)?.npcId)].filter((x) => x && x !== state.player.id && world.npcs?.[x]);
  const uniq = [...new Set(speakers)];
  const reps = reporters(world);
  r.weeks[state.week] = { speaker: uniq.length ? uniq[(state.week + rg.int(0, 2)) % uniq.length] : null, issueId: iss?.id || null, rep: reps.length ? reps[(state.week * 5 + rg.int(0, 3)) % reps.length] : null, rep2: reps.length > 1 ? reps[(state.week * 5 + 7 + rg.int(0, 3)) % reps.length] : null, snap: { cpi: fa.cpi, bank: fa.bank, short: fa.short, minority: fa.minority, gov: fa.gov } };
  keep(r.weeks, 6);
  return r;
}
function clubActs(state, world, R) {
  const p = state.player;
  if (R.media) return [A('club_chair', 'Chair the Newsmaker Luncheon', 3, 'media', 'Introduce the speaker and ask the first question. The whole Gallery is watching how you ask it.'), A('club_bar', 'An evening at the Club bar', 3, 'backroom', 'Where the Gallery tells itself what it could not print. You come away with three leads and owe two.')];
  const known = (p.meters?.profile ?? 0) >= 12 || R.cabinet;
  return [known ? A('club_lunch', 'Speak at a Newsmaker Luncheon', 3, 'oratory', 'The Club has asked you. Twenty minutes, then questions from people who do this for a living. On the record, all of it.') : A('club_guest', 'Go to the luncheon and ask a question', 2, 'media', 'You are not yet a name the Club invites to speak. Go as a guest, and be the one who asks the question that gets quoted.'), A('club_bar', 'An evening at the Club bar', 3, 'backroom', 'Buy the Gallery a drink on its own ground. Reporters write more kindly about people they have argued with after midnight. Mind what you say.')];
}
export function actPressClub(state, world, id, arg) {
  const R = roleOf(state, world), r = openPressClub(state, world);
  return run(state, world, 'pressclub', clubActs(state, world, R), id, arg, (X) => {
    const fa = X.fa, p = state.player, w = r.weeks[state.week];
    const sp = w.speaker ? nameOf(state, world, w.speaker) : 'the week\'s newsmaker';
    const iss = issueOf(world, w.issueId);
    const reps = [w.rep, w.rep2].filter(Boolean);
    if (id === 'club_bar') {
      if (X.good) for (const rid of reps) queueRegard(state, rid, 1, 'an evening at the Press Club', { source: 'code', salience: 2, tags: ['pressclub'] });
      X.apply(R.media ? { caucus: 1.2, press: 0.6 } : { press: 1.5, rumour: X.good ? 0 : 0.3 }, X.good ? Math.max(X.mult, 1) : 1);
      if (X.good && reps.length) X.also(`${reps.map((rid) => nameOf(state, world, rid)).filter(Boolean).join(' and ')} think a little better of you`);
      return { isPrivate: true, text: `The bar of the National Press Club, third floor, 150 Wellington, from six until they stacked the chairs. ${reps.length ? `${reps.map((rid) => nameOf(state, world, rid)).filter(Boolean).join(' and ')} held the corner table.` : 'The corner table was full.'} ${R.media ? (X.good ? `You traded: what you knew about ${say(iss)} for what they knew about the count in the House. You came out ahead by one story.` : 'You talked more than you listened, and one of your own leads will be in somebody else\'s paper on Thursday.') : (X.good ? `You argued about ${say(iss)} until midnight, bought your round, and said nothing you would mind reading. ${X.pick('good', ['One of them said you were the first politician this session to answer the question asked.', 'You were given, free, the Gallery\'s view of your own leader. It was worth the bar bill.', 'A columnist said he would ring you before he wrote, next time, which is all anyone can ask.'])}` : 'Somewhere after the fourth round you said what you thought of a colleague. Nobody wrote it down. Nobody needed to.')}`, what: 'spent an evening at the National Press Club' };
    }
    if (id === 'club_chair') { X.apply({ press: 1.5, profile: 1 }); return { text: `The Newsmaker Luncheon: ${sp}, on ${say(iss)}, to two hundred members and guests over chicken. You introduced the speaker in ninety seconds and, when the speech was over, asked the first question: ${X.pick('q', [`with ${fa.minority ? `the government ${num(fa.short)} votes short` : 'a majority behind the government'}, what the speaker would do on Monday that could not have been done last Monday`, `whether the figure the speaker had just used for ${say(iss)} came from the department or the party`, 'which sentence of the speech the Prime Minister\'s Office had asked to see first'])}. ${X.good ? 'The answer made the wire. The question made your name in the room.' : 'The speaker thanked you for the question and answered a different one, and you let it go.'}`, what: `chaired the National Press Club luncheon for ${sp}` }; }
    if (id === 'club_guest') { X.apply({ press: 0.8, profile: 0.8 }); if (R.partisan && iss) X.issue(iss.id, p.party, 0.1 * Math.max(0, X.mult)); return { text: `You went to the Newsmaker Luncheon as somebody's guest: ${sp}, on ${say(iss)}. When the floor was opened you were on your feet second. ${X.good ? `Your question, about what ${say(iss)} means ${homeOf(state, world) ? `in a place like ${homeOf(state, world).name}` : 'outside Ottawa'}, got the only unscripted answer of the hour, and two reporters asked your name on the way out.` : 'It was more speech than question, and the chairman said so, pleasantly.'}`, what: `asked a question from the floor at the National Press Club luncheon for ${sp}` }; }
    X.apply({ press: 2, profile: 1.5, caucus: R.sits ? 0.5 : 0, partyBase: R.sits ? 0 : 0.6 });
    if (R.partisan && iss) X.issue(iss.id, p.party, 0.3 * X.mult);
    return { text: `The Newsmaker Luncheon, and this week the newsmaker was you. Twenty minutes on ${say(iss)}: ${iss?.partyLines?.[p.party] && !/^[A-ZÀ-Ý][a-zà-ÿ]+ [a-zà-ÿ]+ (du|de|des|ne|le|la)\b/.test(iss.partyLines[p.party]) && R.partisan ? `the party's case in your own words, and one sentence that was not in the party's text` : 'what you have seen of it, and what you would do'}. Then the questions, which is why they come. ${X.good ? `${X.pick('good', ['You took nine and ducked none.', 'The hard one came third and you had the figure.', 'You made them laugh once, on purpose.'])} Three papers and the wire carried it, with inflation at ${pct(fa.cpi)} and the Bank Rate at ${rate(fa.bank)} as the frame.` : 'The fourth question was about something else entirely, and your answer to it was the only thing reported.'}`, what: `spoke at the National Press Club's Newsmaker Luncheon on ${say(iss)}` };
  });
}
export function viewPressClub(state, world) {
  const r = openPressClub(state, world), fa = facts(state, world), R = roleOf(state, world), p = state.player;
  const sits = Object.values(state.ridings || {}).map((x) => x.mp).filter((id) => id && id !== p.id && world.npcs?.[id]);
  const watch = sits.map((id) => ({ id, name: world.npcs[id].name, party: world.npcs[id].party, v: world.npcs[id].stats?.profile ?? 0 })).sort((a, b) => b.v - a.v).slice(0, 8);
  const mine = Math.round(p.meters?.press ?? 0);
  const ref = { id: 'npc-ref', title: 'The Press Club at a glance: the luncheon, the bar and who the Gallery is watching', week: state.week, sticky: true, locked: true, tags: [], by: CLUB, posts: [{ by: CLUB, day: 0, time: '09:00', paras: [
    `The National Press Club is on the third floor of 150 Wellington Street, across from the West Block: a dining room, a bar, a piano, and the Newsmaker Luncheons, at which anyone the Gallery wants to hear is given twenty minutes and then questioned. Members are working journalists; politicians, officials and lobbyists come as guests, and come often.`,
    `Who the Gallery is watching this month: ${watch.slice(0, 6).map((x) => `${x.name} (${x.party})`).join(', ')}. ${R.media ? `Your own standing in the Gallery is ${mine} out of 100.` : `Your own standing with the press is ${mine} out of 100${mine < 30 ? ': few of them could pick you out of the lobby' : mine < 60 ? ': they know who you are and return your calls' : ': they ring you before they write'}.`}`,
    `The rules of the bar: what is said there is not for attribution unless you say otherwise, and is remembered regardless.`,
  ], fig: { kind: 'pressclub', watch: watch.map((x) => ({ name: x.name, party: x.party, v: Math.round(x.v) })), mine, media: R.media } }] };
  const weeks = Object.keys(r.weeks).map(Number).sort((a, b) => b - a).slice(0, 4).map((wk) => { const w = r.weeks[wk]; const iss = issueOf(world, w.issueId); const sp = w.speaker; const party = sp ? world.npcs?.[sp]?.party : null; const line = iss?.lines?.[party]?.gov?.[0] || iss?.partyLines?.[party] || null; const eng = line && !/\b(les|des|du|ne|pas|pour)\b/.test(line) ? line : null; return { id: `npc-w${wk}`, title: `Newsmaker Luncheon: ${sp ? nameOf(state, world, sp) : 'an empty chair'} on ${say(iss)}`, week: wk, by: CLUB, posts: [
    { by: CLUB, day: 2, time: '12:15', kind: 'system', paras: [`Wednesday's Newsmaker Luncheon: ${sp ? nameOf(state, world, sp) : 'no speaker'}, on ${say(iss)}. Two hundred covers; questions from the floor; on the record.`] },
    ...(sp ? [{ by: { id: sp }, day: 2, time: '12:50', paras: [`${eng || `I will say here what I say in the House about ${say(iss)}, and then you will ask me what I would rather you did not.`} With inflation at ${pct(w.snap.cpi)} and the Bank Rate at ${rate(w.snap.bank)}, nobody in this room needs me to tell them the country is impatient. ${w.snap.gov === party ? (w.snap.minority ? `We govern ${num(w.snap.short)} votes short of a majority, and we govern all the same.` : 'We have a majority and we intend to use it for something.') : (w.snap.minority ? `The government is ${num(w.snap.short)} votes short, and every one of those votes will be asked what this is worth.` : 'A majority can do what it likes. It cannot make people like it.')}`] }] : []),
    ...(w.rep ? [{ by: { id: w.rep }, day: 2, time: '14:30', paras: [[`The speech was the party line with better jokes. The news was in the third question, on ${say(iss)}, and the pause before the answer. I counted four seconds.`, `Nothing new in the text. Something new in the tone: that was a speech by someone who has seen a poll the rest of us have not.`, `Full house, cold chicken, and one sentence worth the walk from the Hot Room: the one about ${say(iss)} that was not in the advance copy.`][wk % 3]] }] : []),
    ...(w.rep2 ? [{ by: { id: w.rep2 }, day: 2, time: '22:40', paras: [[`From the bar, later: the bet at the corner table is on how long the ${PARTY_ADJ[w.snap.gov] || w.snap.gov} front bench stays as it is. Nobody is offering better than even money.`, `From the bar, later: three of us compared notes on ${say(iss)} and found we had been told three different things by the same minister's office.`, `From the bar, later: the piano player knows more about the count in the House than the whips do. He says ${w.snap.minority ? 'it holds until it does not' : 'nothing is going to happen and everybody should go home'}.`][wk % 3]] }] : []),
  ] }; });
  return { id: 'pressclub', threads: [ref, ...weeks], actions: shown(state, clubActs(state, world, R)), topic: null };
}

// ================================================================================================ labour and business
const CLC_OFFICE = F({ key: 'clc_office', name: 'Canadian Labour Congress', role: '2841 Riverside Drive, Ottawa' });
const CLC_STAFF = F({ key: 'clc_kerrigan', name: 'Dennis Kerrigan', role: 'Legislative director, Canadian Labour Congress' });
const CLC_AFFIL = F([{ key: 'aff_steel', name: 'Mike Pawluk', role: 'District director, Steelworkers' }, { key: 'aff_auto', name: 'Bernie Lacasse', role: 'Local president, Auto Workers' }, { key: 'aff_cupe', name: 'Shirley Poirier', role: 'National officer, public employees' }, { key: 'aff_wood', name: 'Olaf Sandvik', role: 'Regional president, Woodworkers' }]);
const BIZ_OFFICE = F({ key: 'bcni_office', name: 'Business Council on National Issues', role: 'Royal Bank Centre, Sparks Street' });
const BIZ_CHAIR = F({ key: 'bcni_carrothers', name: 'Hugh Carrothers', role: 'Task force chairman, Business Council on National Issues' });
const BIZ_CHAMBER = F({ key: 'chamber_petrie', name: 'Lorne Petrie', role: 'Canadian Chamber of Commerce' });
const LAB_ISSUES = ['unemployment', 'inflation_rates', 'wage_restraint', 'recession', 'auto_industry', 'medicare', 'pensions'];
const BIZ_ISSUES = ['inflation_rates', 'deficit', 'oil_pricing', 'energy_security', 'petro_can', 'mortgage_deductibility', 'wage_restraint', 'recession', 'unemployment'];
function roomWeek(state, world, key, ids) {
  const I = inst(state); const r = (I[key] ||= { weeks: {} });
  if (r.weeks[state.week]) return r;
  const fa = facts(state, world);
  const live = liveNow(state, world).filter((i) => ids.includes(i.id));
  const rg = fixedRng(state, key, state.week);
  const iss = live.length ? live[(state.week + rg.int(0, 1)) % live.length] : liveNow(state, world)[0] || null;
  r.weeks[state.week] = { issueId: iss?.id || null, snap: { cpi: fa.cpi, u: fa.u, bank: fa.bank, cad: fa.cad, gov: fa.gov, minority: fa.minority, short: fa.short }, k: rg.int(0, 5), settle: round(Math.max(4, fa.cpi - 0.6 - rg.next() * 1.4), 1), days: rg.int(180, 940) * 1000 };
  keep(r.weeks, 6);
  return r;
}
export const openClc = (state, world) => roomWeek(state, world, 'clc', LAB_ISSUES);
export const openBiz = (state, world) => roomWeek(state, world, 'bcni', BIZ_ISSUES);
function clcActs(state, world, R) {
  if (R.media) return [A('clc_cover', 'Cover the executive council', 3, 'media', 'The Congress meets behind a closed door and briefs afterwards. The story is what the affiliates say in the parking lot.'), A('clc_source', 'Coffee with the research director', 2, 'backroom', 'The Congress\'s own numbers on wages, prices and layoffs, a week before they are published.')];
  if (R.pos === 'union') return [A('clc_resolution', 'Carry a resolution at the executive council', 4, 'backroom', 'Get the Congress to say, in its own name, what your members need said. Thirty votes around the table; count them first.'), A('clc_campaign', 'Commit your local to the Congress campaign', 3, 'organization', 'Buses, leaflets, a day\'s pay from the strike fund. The Congress remembers who delivered.', { cost: 300 })];
  if (R.labourMin || R.cabinet) return [A('clc_minister', 'Meet the officers of the Congress', 3, 'backroom', 'Riverside Drive, their boardroom, their coffee. Nothing will be agreed; a great deal will be understood.'), A('clc_address', 'Address the executive council', 3, 'oratory', 'A minister who comes in person is heard, and told exactly what they think.')];
  return [A('clc_address', 'Address the executive council', 3, 'oratory', 'The party and the Congress are partners. Tell the council what the caucus will do with its support, and ask for it.'), A('clc_ask', 'Ask the Congress for help at home', 2, 'backroom', 'Canvassers, a sign crew and a cheque within the Act. The answer depends on what you have done for them lately.')];
}
export function actClc(state, world, id, arg) {
  const R = roleOf(state, world), r = openClc(state, world);
  return run(state, world, 'clc', clcActs(state, world, R), id, arg, (X) => {
    const fa = X.fa, w = r.weeks[state.week], iss = issueOf(world, w.issueId), home = homeOf(state, world);
    const aff = CLC_AFFIL[(state.week + w.k) % CLC_AFFIL.length];
    if (id === 'clc_resolution') { X.apply({ 'groups.labour': 2, profile: 1, partyBase: 0.5 }); if (iss) X.issue(iss.id, 'NDP', 0.3 * X.mult); return { text: `The executive council, Riverside Drive, the long table with thirty chairs. Your resolution on ${say(iss)}: that the Congress demand ${X.pick('ask', ['a public works program before the winter', 'a ceiling on mortgage rates for a first home', 'full indexing of unemployment insurance', 'that no settlement below the rate of inflation be recommended to any membership'])}, with unemployment at ${pct(fa.u)} and prices rising ${pct(fa.cpi)}. ${X.good ? `You had counted eighteen before the meeting and got twenty-two. ${aff.name} seconded it. It goes out tomorrow as the position of two million members.` : `${aff.name} moved to refer it to the economic policy committee, which is where resolutions go to be improved to death, and had the votes.`}`, what: `carried a resolution on ${say(iss)} at the Canadian Labour Congress` }; }
    if (id === 'clc_campaign') { X.apply({ 'groups.labour': 1.5, partyBase: 1, press: 0.8, 'groups.business': -0.3 }); if (iss) X.issue(iss.id, 'NDP', 0.2 * X.mult); return { text: `You told the Congress your local was in: ${X.good ? X.pick('n', ['four buses', 'three hundred members', 'the whole afternoon shift']) : 'a carload'} for the day of action on ${say(iss)}, leaflets at every plant gate, and ${money(300)} of your own toward the printing. ${X.good ? 'On the day yours was the biggest banner on the Hill, and the cameras found it.' : 'It snowed, the buses were late, and the speeches were over when your people arrived.'}`, what: `committed the local to the Congress's campaign on ${say(iss)}` }; }
    if (id === 'clc_address') { const gov = R.cabinet; X.apply(gov ? { 'groups.labour': 1, press: 0.8, 'groups.business': -0.2 } : { 'groups.labour': 2, partyBase: 1.2, caucus: 0.5 }); if (iss && R.partisan) X.issue(iss.id, state.player.party, 0.2 * X.mult); return { text: `You spoke to the executive council for fifteen minutes on ${say(iss)}. ${gov ? `A minister of a ${fa.govLong} government in that room is a guest, not a friend, and you did not pretend otherwise: you said what the government will do, what it will not, and why settlements of ${w.settle} per cent against inflation of ${pct(fa.cpi)} trouble you as well.` : `You said what the caucus will move in the House, what it needs from the affiliates to do it, and that a party which takes labour's help in a campaign owes labour a hearing between them.`} ${X.good ? `${aff.name} said afterwards that it was the first speech from a politician this year that did not begin with a compliment.` : 'The questions were about what you had not said.'}`, what: `addressed the executive council of the Canadian Labour Congress on ${say(iss)}` }; }
    if (id === 'clc_minister') { X.apply({ 'file.labour': 2, 'groups.labour': 1, 'leader.competence': 0.6 }, Math.max(X.mult, 0.4)); return { isPrivate: true, text: `Two hours in the Congress boardroom, their side of the table and yours, no communiqué. They want ${say(iss)} dealt with before the next round of bargaining; you wanted to know what they will accept and what they will strike over. ${X.good ? `You left knowing both, which no briefing note could have told you: the number is ${w.settle} per cent, and it is not the number they say in public.` : 'They told you what they tell the newspapers. The useful part of the meeting did not happen.'}`, what: 'met privately with the officers of the Canadian Labour Congress' }; }
    if (id === 'clc_ask') { X.apply({ association: 1.5, 'money.riding': 800, local: 0.6 }); return { isPrivate: true, text: `You asked ${CLC_STAFF.name} straight out: canvassers, a sign crew and whatever the Act allows by cheque${home ? `, for ${home.name}` : ''}. ${X.good ? `He looked at what you had said and done on ${say(iss)}, which he keeps in a file, and said yes to all three. The labour council at home will ring your campaign manager.` : `He said the Congress helps those who are seen to help, and that he had not seen you on ${say(iss)}. Come back with a clipping.`}`, what: 'asked the Canadian Labour Congress for help at home' }; }
    if (id === 'clc_source') { X.apply({ press: 0.8, caucus: 1, 'file.labour': 1 }, Math.max(X.mult, 0.4)); return { isPrivate: true, text: `Coffee with the Congress's research director, who was a statistician before he was a trade unionist. ${X.good ? `The figures a week early: settlements averaging ${w.settle} per cent against prices up ${pct(fa.cpi)}, and ${w.days.toLocaleString('en-CA')} person-days lost to disputes this quarter. He thinks the next fight is ${say(iss)}.` : 'He gave you last quarter\'s bulletin and his opinion of your newspaper.'}`, what: 'had a background conversation with the Canadian Labour Congress\'s research director' }; }
    X.apply({ press: 1.2, profile: 0.8 });
    return { text: `The executive council met behind a closed door for five hours and briefed for ten minutes. The briefing was about ${say(iss)}. The story was in the parking lot: ${X.good ? `${aff.name} told you, on the record, that the affiliates are ${X.pick('mood', ['ahead of the Congress and want a date for action', 'split between the industrial unions and the public service', 'tired of resolutions and asking what the party has done with the last one'])}. ${world.outletById?.[state.player.outlet]?.name || 'The paper'} ran it on the labour page with a front-page key.` : 'nobody would say more than the briefing had, and you wrote the briefing.'}`, what: 'covered the executive council of the Canadian Labour Congress' };
  });
}
function bizActs(state, world, R) {
  if (R.media) return [A('biz_cover', 'Cover the Council\'s statement', 3, 'media', 'A hundred and fifty chief executives speak with one voice, in a press release. Find out who wrote it and who argued.'), A('biz_source', 'Lunch with a chief executive', 2, 'backroom', 'Not for attribution: what the boardrooms really think of the government.')];
  if (R.cabinet) return [A('biz_address', 'Address the Council', 3, 'oratory', 'The government\'s case to the people who meet the payrolls. They will be polite; persuade them and it shows up in the investment figures.'), A('biz_dinner', 'A private dinner with six chief executives', 3, 'backroom', 'No speeches. What they would need to see before they build the next plant.')];
  if (R.pos === 'lobbyist') return [A('biz_room', 'Work the room for a client', 3, 'backroom', 'The reception after the Council meets. Twelve conversations of four minutes, and your client\'s case in each.'), A('biz_paper', 'Ghost-write a task force paper', 4, 'policy', 'The Council\'s paper, your draft, somebody else\'s signature. They pay, and they remember who can write.')];
  return [A('biz_paper', 'Sponsor a task force paper', 4, 'policy', 'Put your name and your firm\'s figures behind the Council\'s position on a live file. Ottawa reads these.', { cost: 1000 }), A('biz_dinner', 'Take a table at the Council\'s dinner for the minister', 3, 'backroom', 'The Minister of Finance at the head table and you at the next. Ask for nothing, this time.', { cost: 600 })];
}
export function actBiz(state, world, id, arg) {
  const R = roleOf(state, world), r = openBiz(state, world);
  return run(state, world, 'bcni', bizActs(state, world, R), id, arg, (X) => {
    const fa = X.fa, p = state.player, w = r.weeks[state.week], iss = issueOf(world, w.issueId);
    const fin = ministerNow(state, world, 'Finance'); const finName = fin && fin.npcId !== p.id ? fin.name : 'the Minister of Finance';
    if (id === 'biz_paper') { X.apply(R.pos === 'lobbyist' ? { 'money.personal': 2000, 'groups.business': 1 } : { 'groups.business': 2, profile: 1, press: 0.5 }); if (iss && R.partisan && R.pos !== 'lobbyist') X.issue(iss.id, p.party, 0.25 * X.mult); return { isPrivate: R.pos === 'lobbyist', text: `The task force paper on ${say(iss)}: twenty-two pages, three tables, and ${R.pos === 'lobbyist' ? 'not one sentence that can be traced to you' : 'your firm\'s own figures in the second of them'}. It argues that with the Bank Rate at ${rate(fa.bank)} and the dollar at ${fa.cad} cents ${X.pick('arg', ['the deficit is now the largest single borrower in the country and is crowding out everyone else', 'investment will wait until Ottawa says what the rules on energy will be for ten years, not ten months', 'restraint has to begin with the government\'s own payroll'])}. ${X.good ? `${finName}'s office asked for forty copies. Two paragraphs of it will be in a ministerial speech before the month is out, unattributed.` : 'It was received, acknowledged and filed. The Globe gave it four inches in the Report on Business.'}`, what: `${R.pos === 'lobbyist' ? 'drafted' : 'sponsored'} the Business Council's paper on ${say(iss)}` }; }
    if (id === 'biz_dinner') {
      if (R.cabinet) { X.apply({ 'file.finance': 1.5, 'groups.business': 1.2, 'leader.competence': 0.6 }, Math.max(X.mult, 0.4)); if (X.good && R.fin) { nudgeEconomy(state, 'conf', 0.6 * X.mult, 1); X.also('business confidence up a little'); } return { isPrivate: true, text: `A private room at the Rideau Club, six chief executives, no notes. You asked one question: what would you need to see before you build the next plant in this country? ${X.good ? `The answers, in order: a budget that says the same thing two years running; an energy price they can put in a ten-year plan; and ${fa.minority ? 'a government that lasts long enough to keep either promise' : 'a government that means it'}. One of them said he would say so to his board.` : 'They talked about the Bank Rate for two hours and you could not move them off it.'}`, what: 'dined privately with six chief executives' }; }
      if (X.good && fin && fin.npcId !== p.id) queueRegard(state, fin.npcId, 1, 'a conversation at the Business Council\'s dinner', { source: 'code', salience: 2, tags: ['bcni'] });
      X.apply({ caucus: 1.5, 'groups.business': 0.8, partyBase: 0.5 });
      return { text: `The Council's dinner for ${finName}, black tie, the ballroom of the Château Laurier. Your table was the second from the front. ${X.good ? `Between the fish and the speeches the minister came round, as ministers do, and stayed at yours for ten minutes because you asked about ${say(iss)} and then listened to the answer. You asked for nothing. He will remember that.` : 'The minister worked the other side of the room, and you spent the evening beside a man who sells boxcars.'}`, what: `was at the Business Council's dinner for ${finName}` };
    }
    if (id === 'biz_address') { X.apply({ 'groups.business': 2, press: 0.6, 'groups.labour': -0.4 }); if (iss) X.issue(iss.id, fa.gov, 0.25 * X.mult); if (X.band === 'strong') { nudgeEconomy(state, 'conf', 0.5, 1); X.also('business confidence up a little'); } return { text: `A hundred and fifty chief executives in one room at the Royal Bank Centre, and you with twenty minutes on ${say(iss)}. You told them what the government will do and, which they had not expected, what it will not: ${X.pick('not', ['no controls', 'no surprise in the budget that has not been signalled', 'no retreat on the deficit whatever the polls say'])}. ${X.good ? `${BIZ_CHAIR.name} moved the vote of thanks and meant it; the Council's statement the next day used your phrase.` : 'They applauded for the correct length of time and asked about the Bank Rate.'}`, what: `addressed the Business Council on National Issues on ${say(iss)}` }; }
    if (id === 'biz_room') { X.apply({ 'money.personal': 1200, 'groups.business': 1, caucus: 0.6 }); return { isPrivate: true, text: `The reception after the Council met: an hour and a half, one glass of soda water, twelve conversations. In each, the same two sentences about your client and ${say(iss)}, and a card. ${X.good ? 'Three of them asked for the brief. One of them sits on the board of the client\'s largest customer, and said he would make a call.' : 'They were talking to each other about the Bank Rate, and your client is not a bank.'}`, what: 'worked the Business Council\'s reception for a client' }; }
    if (id === 'biz_source') { X.apply({ press: 0.8, caucus: 1, 'file.finance': 1 }, Math.max(X.mult, 0.4)); return { isPrivate: true, text: `Lunch at the Rideau Club with a man who runs a company you have heard of, on the understanding that you have not had lunch. ${X.good ? `What the boardrooms really think: that ${fa.pmName}'s government ${fa.gov === 'PC' ? 'means well and counts badly' : fa.gov === 'LIB' ? 'counts well and means to stay' : 'has surprised them, so far'}, that the Bank is right and should say so less often, and that the next investment decision at his own company turns on ${say(iss)}.` : 'He had been briefed by his vice-president for public affairs, and said what the Council\'s press release said.'}`, what: 'had a background lunch with a chief executive' }; }
    X.apply({ press: 1.2, profile: 0.8 });
    return { text: `The Council's statement on ${say(iss)} came out at ten: four paragraphs, unanimous. You spent the day finding out that it had not been. ${X.good ? `${X.pick('split', ['The resource companies wanted it stronger; the banks wanted it shorter.', 'Two Quebec members abstained on a paragraph about federal-provincial relations.', 'The manufacturers nearly walked out over one sentence on the dollar.'])} ${world.outletById?.[p.outlet]?.name || 'The paper'} ran your version beside the release.` : 'A hundred and fifty chief executives can keep a secret better than a caucus of twelve.'}`, what: `covered the Business Council's statement on ${say(iss)}` };
  });
}
function roomView(state, world, key, R) {
  const isL = key === 'clc';
  const r = isL ? openClc(state, world) : openBiz(state, world);
  const fa = facts(state, world);
  const office = isL ? CLC_OFFICE : BIZ_OFFICE;
  const w0 = r.weeks[state.week];
  const hist = Object.keys(r.weeks).map(Number).sort((a, b) => a - b).map((wk) => ({ week: wk, cpi: r.weeks[wk].snap.cpi, settle: r.weeks[wk].settle, u: r.weeks[wk].snap.u }));
  const ref = isL
    ? { id: 'clc-ref', title: 'The Congress at a glance: wages, prices, jobs and the campaign', week: state.week, sticky: true, locked: true, tags: [], by: office, posts: [{ by: office, day: 0, time: '09:00', paras: [
      `The Canadian Labour Congress, at 2841 Riverside Drive, speaks for about two million members through their unions, and is the partner of the New Democratic Party by a decision of its own convention. Its executive council meets here; its legislative staff work the Hill; its affiliates do the striking.`,
      `Where its members stand this week: prices up ${pct(fa.cpi)} over the year, settlements averaging ${w0.settle} per cent, so the average member is ${round(fa.cpi - w0.settle, 1) > 0 ? `${round(fa.cpi - w0.settle, 1)} points poorer than a year ago` : 'just keeping up'}; ${pct(fa.u)} of the labour force is out of work; ${w0.days.toLocaleString('en-CA')} person-days were lost to disputes this quarter. The Bank Rate is ${rate(fa.bank)}.`,
      `The Congress's campaign this season is on ${say(issueOf(world, w0.issueId))}.`,
    ], fig: { kind: 'clc', hist, now: { cpi: fa.cpi, settle: w0.settle, u: fa.u, days: w0.days } } }] }
    : { id: 'bcni-ref', title: 'The Council at a glance: rates, the dollar, confidence and the brief to Ottawa', week: state.week, sticky: true, locked: true, tags: [], by: office, posts: [{ by: office, day: 0, time: '09:00', paras: [
      `The Business Council on National Issues was founded in 1976 by the chief executives of about a hundred and fifty of the country's largest companies, to speak to governments with one voice; the Canadian Chamber of Commerce speaks for the thousands of smaller ones. Their task forces write the papers ministers read on the weekend.`,
      `Where business stands this week: the Bank Rate at ${rate(fa.bank)} and prime at ${rate(fa.prime)}; the dollar at ${fa.cad} U.S. cents; prices rising ${pct(fa.cpi)}; the survey of business confidence at ${Math.round(state.economy?.weekly?.confidence ?? 50)} (50 is neither hopeful nor afraid).`,
      `The Council's brief to Ottawa this season is on ${say(issueOf(world, w0.issueId))}.`,
    ], fig: { kind: 'bcni', now: { bank: fa.bank, prime: fa.prime, cad: fa.cad, cpi: fa.cpi, conf: Math.round(state.economy?.weekly?.confidence ?? 50) } } }] };
  const weeks = Object.keys(r.weeks).map(Number).sort((a, b) => b - a).slice(0, 4).map((wk) => {
    const w = r.weeks[wk], iss = issueOf(world, w.issueId), s = w.snap;
    if (isL) { const aff = CLC_AFFIL[(wk + w.k) % CLC_AFFIL.length]; return { id: `clc-w${wk}`, title: `Executive council: ${say(iss)} (${wkOf(wk)})`, week: wk, by: CLC_STAFF, posts: [
      { by: CLC_STAFF, day: 1, time: '16:00', paras: [[`The council met for five hours on ${say(iss)}. The figures before it: prices up ${pct(s.cpi)}, settlements averaging ${w.settle} per cent, unemployment at ${pct(s.u)}, and a Bank Rate of ${rate(s.bank)} that is closing the plants our members work in. The council's answer is that working people did not cause this inflation and will not pay for curing it.`, `On ${say(iss)}, the council has instructed the officers to seek a meeting with the Prime Minister and, failing a satisfactory answer, to prepare a day of action. Unemployment is ${pct(s.u)}. That is not a statistic on Riverside Drive; it is a list of names.`, `The legislative committee reported on ${say(iss)}: ${s.minority ? `in a House where the government is ${num(s.short)} votes short, every vote on it can be won, and the Congress will be in the galleries to see who is absent` : 'the government has the numbers, and the fight moves to the provinces and the picket line'}.`][w.k % 3]] },
      { by: aff, day: 2, time: '09:20', paras: [[`My members took ${w.settle} per cent with prices at ${pct(s.cpi)} because the alternative was the gate. I would like the Congress to say what it will do besides pass resolutions.`, `Half my local is on recall lists. They do not ask me about ${say(iss)} in those words. They ask when the second shift comes back.`, `We have been told to wait for the party to form a government since 1961. In the meantime there is a contract to bargain, and the company reads the same Bank Rate we do.`, `I will bring four hundred to the Hill if the Congress names the day. Name the day.`][(wk + w.k) % 4]] },
    ] }; }
    return { id: `bcni-w${wk}`, title: `Task force statement: ${say(iss)} (${wkOf(wk)})`, week: wk, by: BIZ_CHAIR, posts: [
      { by: BIZ_CHAIR, day: 1, time: '10:00', kind: 'release', from: 'Business Council on National Issues', paras: [[`The Council's task force on ${say(iss)} reported today. With prime at ${rate(s.bank + 1.25)}, inflation at ${pct(s.cpi)} and the dollar at ${s.cad} U.S. cents, its members are deferring investment they would otherwise make. The Council asks the government for one thing above all: to say what it will do, and then do that.`, `On ${say(iss)}, the Council's position is that the federal deficit is the first cause of the Bank Rate of ${rate(s.bank)}, and that no policy on anything else will work until Ottawa borrows less. The Council supports the Governor of the Bank of Canada.`, `The task force on ${say(iss)} met ministers this week. It reports that ${s.minority ? `a government ${num(s.short)} votes short of a majority cannot give the ten-year certainty that investment in this country needs, and that the Council will say the same to whoever governs next` : 'the government has the majority to act and the Council urges it to use it early in the mandate'}.`][w.k % 3]] },
      { by: BIZ_CHAMBER, day: 2, time: '11:30', paras: [[`The Council speaks for firms that borrow in New York. Our members borrow from the branch on the corner, at prime plus two, which this week is ${rate(s.bank + 3.25)}. A statement about certainty is very fine. A line of credit they can afford would be finer.`, `The Chamber's survey: one member in three has put off hiring because of ${rate(s.bank + 1.25)} prime. We agree with the Council about the deficit and wish it had mentioned the small firm even once.`, `Unemployment is ${pct(s.u)}, and the people who will bring it down have fewer than twenty employees each. Ottawa hears from the hundred and fifty. It should hear from the hundred and fifty thousand.`][(wk + w.k) % 3]] },
    ] };
  });
  return { id: key, threads: [ref, ...weeks], actions: shown(state, isL ? clcActs(state, world, R) : bizActs(state, world, R)), topic: null };
}
export const viewClc = (state, world) => roomView(state, world, 'clc', roleOf(state, world));
export const viewBiz = (state, world) => roomView(state, world, 'bcni', roleOf(state, world));

// ================================================================================================ the First Ministers' Conference
const CICS = F({ key: 'cics', name: 'Canadian Intergovernmental Conference Secretariat', role: 'Government Conference Centre, Confederation Square' });
const FP_ISSUES = F({ oil_pricing: 'oil and gas pricing', constitution: 'the constitution', energy_security: 'energy and revenue sharing', fisheries: 'the fishery', medicare: 'medicare and extra billing', deficit: 'transfers to the provinces', pensions: 'pensions', unemployment: 'jobs and the economy', acid_rain: 'acid rain', recession: 'the economy', west_alienation: 'grain transportation', inflation_rates: 'the economy and interest rates' });
function FM(state) { const I = inst(state); return (I.fmc ||= { confs: [], seq: 0 }); }
const premiers = (world) => (world.provincesData || []).filter((x) => x.premier?.name).map((x) => ({ code: x.code, prov: x.name, name: x.premier.name, id: x.premier.npcId || null, party: x.premier.party, temp: Number(x.temperature) || 50 }));
function callConf(state, world, r, iss, by) {
  const rg = fixedRng(state, 'fmc-call', r.seq + 1);
  const c = { id: `m${++r.seq}`, issueId: iss.id, subject: FP_ISSUES[iss.id] || say(iss), calledWeek: state.week, week: state.week + rg.int(4, 6), by, status: 'called', sway: 0, tilt: round(rg.next() - 0.5, 2) };
  r.confs.push(c);
  if (r.confs.length > 10) r.confs.shift();
  news(state, 'fmc', `${by === 'player' ? 'The Prime Minister' : facts(state, world).pmName} has invited the premiers to a First Ministers' Conference on ${c.subject}, at the Government Conference Centre in the week of ${wkOf(c.week)}.`);
  return c;
}
export function openFmc(state, world) {
  const r = FM(state), fa = facts(state, world), R = roleOf(state, world);
  if (r.week === state.week) return r;
  r.week = state.week;
  const ps = premiers(world);
  for (const c of r.confs.filter((x) => x.status === 'called' && state.week >= x.week)) {
    const law = lawOn(state, c.issueId);
    const warm = 1 - ps.reduce((n, x) => n + x.temp, 0) / Math.max(1, ps.length) / 100;   // temperature is heat against Ottawa
    const score = warm + c.tilt * 0.5 + c.sway + (law ? (law.side === 'fed' ? 0.12 : -0.12) : 0) + (fa.minority ? -0.05 : 0.05);
    c.status = 'held'; c.outcome = score >= 0.62 ? 'deal' : score >= 0.42 ? 'partial' : 'collapse'; c.score = round(score, 2);
    const hold = ps.slice().sort((a, b) => b.temp - a.temp).slice(0, c.outcome === 'deal' ? 1 : 3);
    c.holdouts = c.outcome === 'deal' ? [] : hold.map((x) => x.name); c.law = law ? law.side : null;
    const opp = oppOf(state, fa);
    addDriver(state, { party: fa.gov, amount: c.outcome === 'deal' ? 0.5 : c.outcome === 'partial' ? 0.1 : -0.4, label: c.outcome === 'collapse' ? 'the conference that failed' : 'the First Ministers\' Conference', decayWeeks: 8, source: 'fmc' });
    moveIssue(state, c.issueId, fa.gov, c.outcome === 'deal' ? 0.8 : c.outcome === 'partial' ? 0.2 : -0.5);
    if (opp && c.outcome === 'collapse') moveIssue(state, c.issueId, opp, 0.3);
    news(state, 'fmc', c.outcome === 'deal' ? `The First Ministers' Conference on ${c.subject} ended with an agreement signed by the Prime Minister and ${hold.length ? 'nine' : 'all ten'} premiers.` : c.outcome === 'partial' ? `The First Ministers' Conference on ${c.subject} ended with a communiqué and no agreement: officials are to keep talking; ${c.holdouts.slice(0, 2).join(' and ')} would not sign.` : `The First Ministers' Conference on ${c.subject} broke up without agreement. ${c.holdouts[0]} left before the closing session.`, { urgent: true });
    (state.canon ||= []).push({ id: `C${state.canon.length + 1}`, fact: `The First Ministers' Conference on ${c.subject} ended in ${c.outcome === 'deal' ? 'an agreement' : c.outcome === 'partial' ? 'a communiqué without agreement' : 'failure'}.`, week: state.week });
    if (c.by === 'player' || c.mine) { const fx = applyFx(state, world, c.outcome === 'deal' ? { profile: 2.5, press: 1.5, caucus: 1.5 } : c.outcome === 'partial' ? { profile: 0.5 } : { press: -1.5, caucus: -1 }, 1, `The conference on ${c.subject}`); (state.player.office ||= {}).work ||= []; state.player.office.work.push({ week: state.week, id: `fmc_${c.id}`, kind: 'work', board: 'fmc', label: `The First Ministers' Conference on ${c.subject}`, band: c.outcome === 'deal' ? 'strong' : c.outcome === 'partial' ? 'fine' : 'rough', narration: `${c.by === 'player' ? 'Your conference' : 'The conference you worked on'}: two days in the old Union Station, eleven governments and their flags. ${c.outcome === 'deal' ? `It ended with signatures. ${law ? `The Supreme Court's ruling had told everyone where they stood before they sat down. ` : ''}The premiers went home with something each, and the country saw its governments agree on ${c.subject}.` : c.outcome === 'partial' ? `It ended with a communiqué that said talks would continue; ${c.holdouts.slice(0, 2).join(' and ')} would not put their names to more.` : `It ended badly: ${c.holdouts[0]} walked out before the closing session, and the cameras followed him down the steps.`} ${movedLine(fx)}`, facts: { work: 'First Ministers\' Conference', band: c.outcome, place: 'Ottawa' }, effects: fx }); }
  }
  // a government that does not play calls its own conferences, when a file between Ottawa and the provinces is live
  const pending = r.confs.some((x) => x.status === 'called');
  const lastC = r.confs.slice(-1)[0];
  if (!R.pm && !pending && !fa.campaign && (!lastC || state.week - lastC.calledWeek >= 14) && rngFor(state, 'fmc-auto').chance(0.14)) {
    const pool = liveNow(state, world).filter((i) => FP_ISSUES[i.id] && !r.confs.some((x) => x.issueId === i.id && state.week - x.calledWeek < 50));
    if (pool.length) callConf(state, world, r, pool[rngFor(state, 'fmc-auto-i').int(0, pool.length - 1)], 'cabinet');
  }
  return r;
}
function fmcActs(state, world, R) {
  const r = FM(state), fa = facts(state, world);
  const pend = r.confs.find((x) => x.status === 'called') || null;
  const pool = liveNow(state, world).filter((i) => FP_ISSUES[i.id] && !r.confs.some((x) => x.issueId === i.id && state.week - x.calledWeek < 50));
  const comment = A('fmc_comment', R.pos === 'staffer' ? 'Draft the party\'s line on Ottawa and the provinces' : 'Say where you stand between Ottawa and the provinces', 1, 'media', pend ? `A statement before the conference on ${pend.subject}.` : 'A statement on federal-provincial relations.', { opts: [{ id: 'deal', label: 'Urge a deal', note: 'Reasonable, and popular with voters tired of quarrels.' }, { id: 'ottawa', label: 'Stand with Ottawa', note: R.gov ? 'The government\'s line.' : 'Against your own premier, perhaps.' }, { id: 'province', label: 'Stand with the province', note: 'Popular at home; the federal party notices.' }] });
  if (R.media) return [A('fmc_cover', pend ? 'Cover the run-up to the conference' : 'Cover Ottawa and the provinces', 4, 'media', pend ? `Eleven governments are drafting their opening statements on ${pend.subject}. Get two of them before they are read.` : 'The file that never closes: who is talking to whom between conferences.'), A('fmc_ring', 'Ring round the premiers\' offices', 3, 'backroom', 'Ten capitals, ten press secretaries, and the three who will actually tell you something.')];
  if (R.pm) return [A('fmc_call', 'Call a First Ministers\' Conference', 8, 'backroom', pend ? 'One conference at a time.' : pool.length ? 'Invite the ten premiers to Ottawa. An agreement is the best thing that can happen to a government; a walkout, on television, nearly the worst.' : 'No file between Ottawa and the provinces is ripe.', { why: pend ? 'A conference is already called.' : pool.length ? null : 'No file between Ottawa and the provinces is ripe for one.', opts: pool.slice(0, 5).map((i) => ({ id: i.id, label: cap(FP_ISSUES[i.id]), note: `Put ${FP_ISSUES[i.id]} before the premiers.` })) }), A('fmc_dinner', 'Give the premiers dinner at 24 Sussex', 4, 'backroom', pend ? 'The night before, no officials. Conferences are won at this table or not at all.' : 'Nothing is called; see two or three of them anyway.'), comment];
  const out = [];
  if (R.cabinet) out.push(A('fmc_bilateral', 'Fly to a provincial capital to see your counterpart', 6, 'policy', pend ? `Soften up one province before the conference on ${pend.subject}.` : 'Ministers who travel to the provinces are forgiven a good deal by them.'));
  else if (R.pos === 'mla') out.push(A('fmc_premier', 'Carry your premier\'s brief to Ottawa', 4, 'backroom', pend ? `Your province's position on ${pend.subject}, delivered to the federal side by someone who knows both.` : 'The province\'s list for Ottawa, delivered in person.'));
  else if (R.pos === 'mayor') out.push(A('fmc_cities', 'Take the cities\' case to the conference corridor', 3, 'retail', 'The municipalities are not at the table. Be in the corridor when the premiers come out.'));
  else out.push(A('fmc_corridor', ['union', 'business', 'lobbyist'].includes(R.pos) ? 'Brief a provincial delegation' : 'Work the corridors for your province', 3, 'backroom', pend ? `Before the conference on ${pend.subject}: the delegations are in the hotels, and want to know what the other ten are thinking.` : 'Between conferences the officials still meet. Find out what is being drafted.'));
  out.push(comment);
  void fa;
  return out;
}
export function actFmc(state, world, id, arg) {
  const R = roleOf(state, world), r = openFmc(state, world);
  return run(state, world, 'fmc', fmcActs(state, world, R), id, arg, (X) => {
    const fa = X.fa, p = state.player, home = homeOf(state, world);
    const pend = r.confs.find((x) => x.status === 'called') || null;
    const ps = premiers(world);
    const mine = home ? ps.find((x) => x.code === home.prov) : null;
    const hot = ps.slice().sort((a, b) => b.temp - a.temp);
    const subj = pend?.subject || FP_ISSUES[liveNow(state, world).find((i) => FP_ISSUES[i.id])?.id] || 'the division of money and powers';
    const sway = (amt) => { if (pend) { pend.sway = round(clamp(pend.sway + amt, -0.3, 0.3), 2); pend.mine = true; X.also(amt > 0 ? 'the conference a little likelier to end in agreement' : 'the provinces\' hand a little stronger at the conference'); } };
    if (id === 'fmc_call') { const iss = issueOf(world, X.opt.id); const c = callConf(state, world, r, iss, 'player'); X.apply({ profile: 1.5, stress: 1.5 }, 1); return { band: 'fine', text: `The telex went to ten premiers' offices on Monday morning: a First Ministers' Conference on ${c.subject}, in the old Union Station on Confederation Square, in the week of ${wkOf(c.week)}. Televised, as these now are. ${hot[0].name} of ${hot[0].prov} accepted within the hour and said what he would be bringing, which was a list. ${lawOn(state, iss.id) ? `Everyone will arrive having read the Supreme Court: ${lawOn(state, iss.id).text}.` : 'Nobody knows what the Supreme Court would say, which keeps everyone at the table.'} An agreement would be the making of the government; a walkout on live television would be remembered at the next election. You have ${num(Math.max(1, c.week - state.week))} weeks to make sure which.`, what: `called a First Ministers' Conference on ${c.subject}` }; }
    if (id === 'fmc_dinner') { if (X.good) for (const x of hot.slice(0, 2)) if (x.id) queueRegard(state, x.id, 1, 'dinner at 24 Sussex', { source: 'code', salience: 2, tags: ['fmc'] }); X.apply({ 'file.constitution': 1.5, stress: -0.5 }, Math.max(X.mult, 0.4)); if (X.band !== 'rough') sway(X.band === 'strong' ? 0.15 : 0.08); return { isPrivate: true, text: `Dinner at 24 Sussex Drive, the dining room that looks down the river, ten premiers and no officials. ${pend ? `The conference on ${subj} opens in the morning.` : 'Nothing is on the table but the food.'} ${X.good ? `Somewhere between the soup and the brandy ${hot[0].name} said what ${hot[0].prov} could live with, which is not what he will say on television, and ${hot[1].name} did not contradict him.` : `${hot[0].name} made his opening statement a night early, to the table at large, and the evening did not recover.`}`, what: 'gave the premiers dinner at 24 Sussex' }; }
    if (id === 'fmc_bilateral') { const x = hot[(state.week + 1) % 3]; if (X.good && x.id) queueRegard(state, x.id, 1, 'a minister who came to the capital', { source: 'code', salience: 2, tags: ['fmc'] }); X.apply({ 'leader.competence': 1, [`file.${fileKey(R.title?.replace(/^Minister of (State for )?/, '').split(',')[0])}`]: 1.5, profile: 0.5 }); if (X.good) sway(0.1); return { text: `The morning flight to ${x.prov}, your counterpart's office by eleven, and lunch with the premier's principal secretary. ${X.good ? `You went with one concession and came back with two: ${x.prov} will not oppose Ottawa's opening position on ${subj}, and ${x.name} will say so if asked.` : `The minister was courteous and immovable. ${x.name} was "unavoidably detained", which is a message too.`}`, what: `went to ${x.prov} to see a provincial minister about ${subj}` }; }
    if (id === 'fmc_premier') { X.apply({ [`prov.${home?.prov || 'ON'}`]: 2.5, caucus: 1, profile: 0.6 }); if (X.good) sway(-0.08); return { isPrivate: true, text: `${mine ? `${mine.name}'s office gave you the brief on Friday` : 'The premier\'s office gave you the brief on Friday'} and you carried it to Ottawa on Monday: the province's position on ${subj}, four pages, with the fallback on the last. ${X.good ? `You saw the federal minister's chief of staff and two officials of the Federal-Provincial Relations Office, and you were listened to as someone who will one day sit on their side of the table. The province's hand is a little stronger for it.` : 'You saw an assistant deputy minister who took the brief and said he would see that it reached the right people.'}`, what: `carried the province's brief on ${subj} to Ottawa` }; }
    if (id === 'fmc_cities') { X.apply({ local: 1.8, profile: 1, press: 0.5 }); return { text: `The corridor of the Government Conference Centre, where the trains used to come in. The municipalities have no seat inside, so you stood where the premiers come out, with the Federation of Canadian Municipalities' one-page brief: whatever is decided about ${subj}, the towns will pay for part of it. ${X.good ? `${mine ? mine.name : 'Your premier'} stopped, read it standing, and repeated one line of it to the cameras twenty feet further on.` : 'A commissionaire asked for your pass, and by the time it was sorted out the premiers had gone to lunch.'}`, what: 'took the municipalities\' case to the First Ministers\' corridor' }; }
    if (id === 'fmc_corridor') { const outsider = ['union', 'business', 'lobbyist'].includes(R.pos); X.apply(outsider ? { [`groups.${R.pos === 'union' ? 'labour' : 'business'}`]: 1.2, profile: 0.5, 'money.personal': R.pos === 'lobbyist' ? 1000 : 0 } : { local: 1, caucus: 0.8, 'file.constitution': 1 }); if (X.good && pend) sway(R.gov ? 0.05 : -0.05); return { isPrivate: true, text: outsider ? `A suite at the Château Laurier, the ${mine ? mine.prov : 'provincial'} delegation's officials, and an hour of your figures on what ${subj} means for ${R.pos === 'union' ? 'the people you represent' : R.pos === 'lobbyist' ? 'your client' : 'the firms you speak for'}. ${X.good ? 'Two of your numbers were in the premier\'s opening statement.' : 'They had their own numbers and preferred them.'}` : `Two days in the corridors of the Conference Centre and the lobby of the Château Laurier, where the delegations stay. ${X.good ? `You learned what ${mine ? mine.prov : 'the province'} will settle for on ${subj} before Ottawa did, and told ${R.gov ? 'the minister' : 'your leader\'s office'}, who had not known.` : 'Everyone you knew was in a meeting, and everyone in the lobby was a reporter.'}`, what: `worked the corridors before the conference on ${subj}` }; }
    if (id === 'fmc_cover' || id === 'fmc_ring') { X.apply(id === 'fmc_cover' ? { press: 1.5, profile: 1 } : { press: 1, caucus: 1 }, id === 'fmc_ring' ? Math.max(X.mult, 0.4) : X.mult); return { isPrivate: id === 'fmc_ring', text: id === 'fmc_cover' ? `${pend ? `Eleven opening statements on ${subj} are being typed in eleven capitals.` : `No conference is called, which is when the real work on ${subj} is done.`} ${X.good ? `You got two of the positions early: ${hot[0].prov} will ask for more than it expects, and ${hot[1].prov} has already told Ottawa what it will take. ${world.outletById?.[p.outlet]?.name || 'The paper'} ran both under your name.` : 'You wrote the curtain-raiser everyone writes, with the map.'}` : `Ten telephone calls to ten premiers' press secretaries, which took a day. Seven read you the statement. ${X.good ? `Three talked. ${hot[0].name}'s man said, not for attribution, that ${hot[0].prov} would rather have the quarrel than the settlement until after its own election.` : 'The other three were in meetings.'}`, what: id === 'fmc_cover' ? `covered the federal-provincial talks on ${subj}` : 'rang round the premiers\' offices' }; }
    // fmc_comment
    const s = X.opt.id; const offLine = (R.gov && s === 'province') || (!R.gov && R.partisan && s === 'ottawa');
    X.apply(s === 'deal' ? { press: 0.6, profile: 0.4 } : s === 'province' ? { local: 1, [`prov.${home?.prov || 'ON'}`]: 1, whip: offLine && R.sits ? -0.8 : 0 } : { caucus: R.gov ? 0.5 : -0.3, press: 0.5, local: -0.3 });
    if (pend && R.partisan) X.issue(pend.issueId, p.party, (s === 'deal' ? 0.15 : 0.1) * Math.max(0, X.mult));
    return { text: `${R.pos === 'staffer' ? 'The line you drafted' : 'Your statement'} on ${subj}: ${s === 'deal' ? '"Canadians are tired of eleven governments that can agree on nothing but the seating plan. Make a deal."' : s === 'ottawa' ? '"There has to be one government that speaks for the whole country, and it sits in Ottawa."' : `"${mine ? mine.prov : 'This province'} is not a branch office. ${mine ? mine.name : 'The premier'} is right, and I say so whatever my party says."`} ${X.good ? X.pick('good', ['It ran in the roundup of reaction, second from the top.', 'The provincial papers used it; the national ones did not.', 'An open-line host read it on the air and the board lit up.']) : 'It was one voice among forty that day.'}${offLine && R.sits ? ' The whip has asked for a copy.' : ''}`, what: `said in public where they stand between Ottawa and the provinces on ${subj}` };
  });
}
export function viewFmc(state, world) {
  const r = openFmc(state, world), fa = facts(state, world), R = roleOf(state, world);
  const ps = premiers(world);
  const pend = r.confs.find((x) => x.status === 'called') || null;
  const ref = { id: 'fmc-ref', title: 'Ottawa and the provinces at a glance: the premiers, the temperature and the next conference', week: state.week, sticky: true, locked: true, tags: [], by: CICS, posts: [{ by: CICS, day: 0, time: '09:00', paras: [
    `First Ministers' Conferences meet in the Government Conference Centre, the old Union Station across Confederation Square from the Château Laurier: the Prime Minister in the chair, ten premiers down the sides, officials behind, and since 1976 the television cameras. Nothing binds anyone until it is signed, and nothing is signed that one large province refuses.`,
    `The table: ${ps.map((x) => `${x.name} (${x.prov}, ${x.party})`).join('; ')}. The warmest toward ${fa.pmName}'s government: ${ps.slice().sort((a, b) => a.temp - b.temp).slice(0, 2).map((x) => x.prov).join(' and ')}; the coolest: ${ps.slice().sort((a, b) => b.temp - a.temp).slice(0, 2).map((x) => x.prov).join(' and ')}.`,
    pend ? `Called: a conference on ${pend.subject}, in the week of ${wkOf(pend.week)}.` : r.confs.length ? `The last conference, on ${r.confs.slice(-1)[0].subject}, ended in ${{ deal: 'an agreement', partial: 'a communiqué without agreement', collapse: 'failure' }[r.confs.slice(-1)[0].outcome] || 'adjournment'}. None is called now.` : 'No conference is called.',
  ], fig: { kind: 'fmc', premiers: ps.map((x) => ({ prov: x.prov, name: x.name, party: x.party, temp: x.temp })), next: pend ? { subject: pend.subject, when: wkOf(pend.week) } : null } }] };
  const threads = r.confs.slice(-4).reverse().map((c) => {
    const rg = fixedRng(state, 'fmc-th', c.id);
    const hot = ps.slice().sort((a, b) => b.temp - a.temp);
    const a = hot[rg.int(0, 1)], b = ps.slice().sort((x, y) => x.temp - y.temp)[rg.int(0, 1)];
    const by = (x) => (x.id && world.npcs?.[x.id] ? { id: x.id } : { key: `premier_${x.code}`, name: x.name, role: `Premier of ${x.prov}` });
    const posts = [
      { by: CICS, day: 0, time: '10:00', week: c.calledWeek, kind: 'system', paras: [`A First Ministers' Conference on ${c.subject} is convened for the week of ${wkOf(c.week)}, at the Government Conference Centre. The sessions will be televised; the working dinner will not.`] },
      { by: pmBy(state, world), day: 1, time: '11:00', week: c.calledWeek, paras: [`I have asked the premiers to come to Ottawa because ${c.subject} cannot be settled by eleven governments issuing press releases at each other. I will come to the table with a proposal and with room to move.`] },
      { by: by(a), day: 2, time: '14:00', week: c.calledWeek, paras: [[`${a.prov} will be there. We will bring our own proposal on ${c.subject}, and we will not be signing someone else's.`, `I accept the invitation, and I note it arrived by telex and the proposal by rumour. ${a.prov}'s position on ${c.subject} has not changed since the last time Ottawa asked.`][rg.int(0, 1)]] },
      { by: by(b), day: 2, time: '16:30', week: c.calledWeek, paras: [[`${b.prov} goes to these meetings to make them work. On ${c.subject} there is a deal to be had if nobody arrives needing a victory.`, `We will listen to the Prime Minister's proposal on ${c.subject} before we judge it, which I recommend to my colleagues.`][rg.int(0, 1)]] },
    ];
    if (c.status === 'held') posts.push({ by: CICS, day: 3, time: '17:00', week: c.week, kind: 'system', paras: [c.outcome === 'deal' ? `Communiqué. The First Ministers have reached agreement on ${c.subject}. The text was signed at 4:40 p.m. in the main hall.${c.law ? ` First Ministers took note of the judgment of the Supreme Court of Canada.` : ''}` : c.outcome === 'partial' ? `Communiqué. The First Ministers had a full and frank exchange on ${c.subject} and have instructed their ministers to continue the discussion. ${c.holdouts.slice(0, 2).join(' and ')} reserved their positions.` : `The Conference adjourned at 3:15 p.m. without a communiqué. ${c.holdouts[0]} did not attend the closing session.`] }, { by: by(a), day: 3, time: '18:00', week: c.week, paras: [c.outcome === 'deal' ? `We did not get everything. Nobody did, which is how you know it is an agreement.` : c.outcome === 'partial' ? `There was nothing on the table that ${a.prov} could sign. There may be, at the next one.` : `I did not come to Ottawa to be lectured on television. ${a.prov} will look after its own interests, and has the constitution to do it with.`] });
    return { id: `fmc-${c.id}`, title: `First Ministers' Conference on ${c.subject}${c.status === 'held' ? `: ${{ deal: 'agreement', partial: 'no agreement', collapse: 'collapse' }[c.outcome]}` : `, the week of ${wkOf(c.week)}`}`, week: c.status === 'held' ? c.week : c.calledWeek, tags: (c.status === 'held' ? c.week : c.calledWeek) >= state.week - 1 ? ['Breaking'] : [], by: CICS, posts };
  });
  const quiet = threads.length ? [] : [{ id: 'fmc-quiet', title: 'Between conferences: what the capitals are saying', week: state.week, by: CICS, posts: [{ by: CICS, day: 1, time: '10:00', kind: 'system', paras: [`No conference is called. The continuing committees of officials meet as usual; ${ps[state.week % ps.length].prov} hosts the next meeting of ministers of finance. The files that would bring First Ministers to Ottawa: ${liveNow(state, world).filter((i) => FP_ISSUES[i.id]).slice(0, 4).map((i) => FP_ISSUES[i.id]).join(', ') || 'none this season'}.`] }] }];
  return { id: 'fmc', threads: [ref, ...threads, ...quiet], actions: shown(state, fmcActs(state, world, R)), topic: pend ? `the First Ministers' Conference on ${pend.subject}` : null };
}

export function roomLines(state) {
  const I = inst(state), out = [];
  const c = I.fmc?.confs?.slice(-1)[0];
  if (c) out.push(c.status === 'called' ? `First Ministers' Conference on ${c.subject} called for wk ${c.week}` : state.week - c.week <= 4 ? `First Ministers' Conference on ${c.subject} (wk ${c.week}) ended in ${{ deal: 'agreement', partial: 'a communiqué without agreement', collapse: 'failure' }[c.outcome]}` : null);
  const f = I.auditor?.findings?.slice(-1)[0];
  if (f && state.week - f.week <= 4) out.push(`Auditor General (${f.label}): ${findingText(f)}`);
  const g = I.rideau?.weeks?.[state.week]?.ev?.[0];
  if (g) out.push(`Rideau Hall: ${g.text}`);
  return out.filter(Boolean);
}
void surname; void PARTY_ADJ;
