// Three evenings and the bells, one step at a time (batch S2). The tested rules (rules.js, players.js, house.js) play a
// whole vote in one call; a page needs them move by move. openNight() lays the vote on the table and hands back the shape
// `count` of the direction's Appendix 3 after every step. No number is made here: the order of an evening, the hours,
// what a move is worth and what anybody hears are the tested ones, and tests/ui/count.test.mjs holds the two together.
//
// Everything that was done is one plain list, `night.log`: open the same vote with the same list and the same night
// comes back. That list is all a save has to keep. Batch G4 puts engine/count.js in the place of this file.
import * as R from './rules.js';
import { reading, colleagueEvening, brokerEvening, deputyEvening, expected, sound } from './players.js';
import { otherParty, sideOf, useLevel, LEVELS } from './house.js';
import * as W from './say.js';

const REACH = 20;                       // somebody at your desk who can reach a name: points, no hours, once in a vote (B4)
const clone = (x) => JSON.parse(JSON.stringify(x));
const NEAR = (S, side, band) => Math.abs(S * side - (S * side < -band ? -band : band));

/**
 * openNight(o) → the night.
 *   house      makeHouse(...) of house.js; vote: one of its votes
 *   youId      the player's own seat; null: a player who has none (left out: the one the rules pick); side: +1 Yea, -1 Nay (else his party's)
 *   book, broker   what lasts: the player's book (newBook) and {style, book} of the other side's fixer. Both are changed.
 *   who(id) → {name, title, short, gender, age, place, face, short}     how a member is called; real members need a name only
 *   rival, mate    {name} the two fixers, both invented
 *   reach      {id, by, line, did} somebody at the desk who can speak to one of the names (did: what came of it, in words), or null
 *   offer      {says, line} what the other side's fixer has to give at the last call, or null: then he does not ring
 *   title      the question, as a newspaper would put it; day: the ISO date of the vote
 *   sheet      the ids of the names on the card, when they are fixed by hand (else the five nearest to a change of mind)
 *   deck       the ids that may stand on the card at all: those who have words of their own (else everybody invented)
 *   things(id) → { kind: what it is, in words of its own } for that person, or null: then the stock words stand
 *   voice(situation, id, words) → a line in that person's own voice, or '' for the stock one
 *   level      easy, normal, hard; salt: another draw of the same vote; log: play this list first
 */
export function openNight(o) {
  const { house: H, vote: v } = o;
  const level = LEVELS[o.level] ? o.level : 'normal';
  const T = useLevel(level);
  if (!H.at(v)) throw new Error('that party has no seat in this House');
  if (o.youId) { H.youId = o.youId; H.inv.delete(o.youId); } else if (o.youId === null) H.youId = null;
  H.salt = o.salt || 0;
  const side = o.side || sideOf(v, H.party);
  const book = o.book || (o.book = R.newBook()), broker = o.broker || (o.broker = { style: 'steady', book: R.newBook({ standing: 60, word: 55 }) });
  H.book = book; H.side = side; H.otherParty = otherParty(H, v, side); H.brokerStyle = broker.style;
  // what the silent count starts from, kept as it was before anybody rang anybody
  const book0 = clone(book), broker0 = clone(broker);
  const setPairs = (C) => { C.pairs = { [side]: 0, [-side]: 0 }; for (const x of C.mem) if (x.away) { const s = R.stateOf(x.S0, x.band); if (s) C.pairs[s] = Math.min(T.pairsEach, C.pairs[s] + 1); } return C; };
  // the player starts in his seat and with his side, whatever his card would have had him do; the count on paper has him there
  const seated = (C) => { const y = C.mem.find((x) => x.you); if (y && (y.away || y.S * side <= y.band)) { y.away = false; y.S = y.S0 = side * 60; C.paper = R.tally(C.mem); } return setPairs(C); };
  const C = seated(R.openVote(H, v));
  const by = new Map(C.mem.map((x) => [x.id, x])), me = C.mem.find((x) => x.you) || null;
  const big = R.importance(v) >= 1.5, brokerHours = big ? T.brokerHours.big : T.brokerHours.small;
  const day = o.day || W.addDays(W.mondayOf(v.week), 3), evening = (r) => W.addDays(day, r - T.rounds);
  const rival = { name: o.rival?.name || 'their whip' }, mate = { name: o.mate?.name || 'your whip' };
  const sirOf = (p) => (p.name.includes(' ') && !p.name.startsWith('your') && !p.name.startsWith('their') ? W.wordsFor(p).sir : p.name);
  const Rival = sirOf(rival), Mate = sirOf(mate);
  const used = new Set(), printed = new Set();          // lines that were spoken; visits of the rival's that a card has told of
  const person = (id) => { const x = by.get(id), k = o.who?.(id) || {}; const p = { name: H.name(id), gender: x?.m.card?.gender || 'm', place: x?.m.riding?.name, ...k }; if (p.place) p.place = String(p.place).replace(/\s*—\s*/g, '—'); const things = o.things?.(id); return { ...p, w: { ...W.wordsFor(p), ...(things ? { things } : {}) } }; };

  const n = { round: 0, used: 0, phase: 'evening', how: 'side', call: null, called: null, sheet: null, base: {}, now: {}, told: {}, last: null, heard: [], did: [], whip: [], est0: null, odds0: null, oddsLast: null, lines: 3, reached: false };
  const log = [];

  // ---------------------------------------------------------------------------------------------- an evening
  function openEvening() {
    const r = n.round, before = C.mem.map((x) => x.pushes.length);
    deputyEvening(H, C, side, H.party, r, book); if (H.otherParty) deputyEvening(H, C, -side, H.otherParty, r, broker.book);
    // the side that wants the Yeas moved the question, so it has the last word every evening
    if (side > 0) his();
    colleagueEvening(H, C, side, r);
    n.did = C.mem.flatMap((x, i) => x.pushes.slice(before[i]).filter((p) => p.by === 'colleague').map((p) => ({ x, p })));
    if (r === 0) { const V = read(); n.mu0 = V.mu; n.est0 = C.paper.m; n.odds0 = V.P; n.lines = lines(V.P); n.sheet = pick(V); for (const id of n.sheet) n.base[id] = word(by.get(id)); }
    n.now = Object.fromEntries(n.sheet.map((id) => [id, word(by.get(id))]));
    // a name that has told him where it stands, and that has moved since because its own whip had it in
    n.whip = r ? n.sheet.filter((id) => n.now[id] !== n.base[id] && by.get(id).sounded && by.get(id).pushes.some((p) => /^dep/.test(p.by) && p.round === r)) : [];
  }
  const his = () => { if (H.otherParty) brokerEvening(H, C, -side, broker.book, n.round, { hours: brokerHours }); };
  function closeEvening() {
    const was = whole();
    if (side < 0) his();
    const knew = new Set(C.mem.flatMap((x) => x.pushes.filter((p) => heardOf(x, p))));
    R.gossip(H, C, n.round);
    const fresh = (f) => { const a = C.mem.flatMap((x) => x.pushes.filter((p) => p.by === 'broker' && heardOf(x, p) && !printed.has(p) && f(p)).map((p) => ({ x, p }))); a.forEach((h) => printed.add(h.p)); return a; };
    n.heard = fresh((p) => !(knew.has(p) && p.round < n.round));
    n.base = { ...n.now };
    n.round++;
    // where he goes first in the evening, whoever told you where he stands tells you of it: the card says why a name has moved
    if (n.round < T.rounds) { openEvening(); n.heard.push(...fresh((p) => p.round === n.round)); n.shift = whole() - was; return; }
    n.shift = whole() - was;
    n.now = Object.fromEntries(n.sheet.map((id) => [id, word(by.get(id))]));
    n.did = [];
    const V = read(); n.oddsLast = V.P;
    n.phase = 'bells';
    // the telephone, once the evenings are spent and the count is within two
    if (o.offer && me && Math.abs(Math.round(estimate(V))) <= 2 && n.how === 'side') { n.phase = 'call'; n.call = { ...o.offer }; }
  }
  const lines = (P) => ((v.confidence && P < 0.9) || (P >= 0.05 && P <= 0.75) ? 3 : P > 0.75 ? 2 : 1);

  // ---------------------------------------------------------------------------------------------- what the player can see
  const heardOf = (x, p) => !!(p.heard?.you || x.sounded);
  const read = () => reading(H, C, 'you', side, book, { round: Math.min(n.round, T.rounds) });
  const rowOf = (x, V = read()) => V.rows.find((q) => q.x === x);
  /** The word on the card. One who can only stay away is in the corridor at his nearest, however warm he is. */
  const word = (x) => { const k = x.away ? 'gone' : W.leanKey(R.seen(H, C, x, 'you', !!x.sounded) * side, x.band); if (paired(x) && !x.sounded && k !== 'gone') return 'away'; return (capped(x) || paired(x)) && (k === 'with' || k === 'firmWith') ? 'away' : k; };
  const paired = (x) => x.pushes.some((p) => p.agreed);   // he has said that he stays at home, as the other one does
  /** The five names: those nearest to a change of mind that would help, by the player's own reading (players.js, `sheet`). */
  function pick(V) {
    if (o.sheet) return o.sheet.filter((id) => by.has(id));
    const may = o.deck ? new Set(o.deck) : null;
    const five = V.rows.filter((q) => (!may || may.has(q.x.id)) && !q.x.fixed && !q.x.you && (!H.inv || H.inv.has(q.x.id)) && (q.x.away ? R.legal(H, C, q.x, { k: 'fetch' }, side, book, 0) : q.S * side < q.x.band + 6))
      .map((q) => ({ id: q.x.id, u: q.x.away ? 2 : NEAR(q.S, side, q.x.band) })).sort((a, b) => a.u - b.u).slice(0, 5).map((q) => q.id);
    if (o.reach && by.has(o.reach.id) && !five.includes(o.reach.id)) five.splice(4, 1, o.reach.id);
    return five;
  }
  /** Whole votes toward the player's side: the whips' own list on the first evening, and since then what he has heard of the change. */
  function estimate(V = read()) {
    const r = Math.min(n.round, T.rounds), allow = (k) => side * (T.allow.pace * Math.max(0, T.rounds - k - (side > 0 ? 1 : 0)) + T.allow.last);
    let m = n.est0 + (V.mu + allow(r)) - (n.mu0 + allow(0));   // the allowance for what the rival still may do is in the chance, not in the sentence
    m *= side; if (n.how === 'away') m -= 1; if (n.how === 'against') m -= 2;
    return m;
  }
  /** The number the first sentence says, and what is said when it has moved and nothing else on the card shows why. */
  const whole = () => Math.round(estimate(read())) || 0;
  const moved = (d) => `The count is ${W.num(Math.abs(d))} ${d > 0 ? 'better' : 'worse'}.`;
  const oddsNow = (V = read()) => (n.how === 'side' ? V.P : V.P + V.gain(-side * (n.how === 'against' ? 2 : 1)));
  /** Can he be brought to his feet for this side, or only to stay away? On confidence nobody crosses. */
  const capped = (x) => T.stayAway && C.conf === 'confidence' && ((x.line === 'yea' && side < 0) || (x.line === 'nay' && side > 0));
  /** The chance that one more push leaves him where the player wants him: one step nearer, or kept where he is when he is as near as he can come. */
  function likely(x, w, q) {
    const z = q.S * side, b = x.band, s = R.stateOf(q.S * side, b), top = capped(x) ? 0 : 1;
    const t = s < top ? (s < 0 ? -b : b) : s > 0 ? b : -b;
    return R.phi((z + w - t) / q.sd);
  }
  const settled = (x, q) => { const s = R.stateOf(q.S * side, x.band), top = capped(x) ? 0 : 1; return s >= top && likely(x, 0, q) >= 0.75; };

  function movesFor(x, P, w, q) {
    if (n.phase !== 'evening') return [];
    const left = hoursLeft(), out = [], r = n.round;
    const add = (m, label, guess, owe, more, short) => out.push({ k: m.k, kind: m.kind || null, label, hours: T.h[m.k] ?? 0, guess, owe: owe || '', ...(short ? { short } : {}), tier: more ? 1 : 0, can: (T.h[m.k] ?? 0) <= left });
    const ok = (m) => R.legal(H, C, x, m, side, book, r) && (!H.inv || H.inv.has(x.id));
    const g = (m) => W.guessWord(likely(x, expected(H, C, x, m, side, book), q));
    if (o.reach && o.reach.id === x.id && !n.reached && !x.away) out.push({ k: 'reach', kind: null, label: `Let ${o.reach.by} speak to ${w.him}`, hours: 0, guess: W.guessWord(likely(x, REACH, q)), owe: o.reach.line || '', tier: 0, can: true });
    if (x.away) { if (ok({ k: 'fetch' })) { const near = ['ON', 'QC'].includes(x.m.riding?.prov); add({ k: 'fetch' }, `Bring ${w.him} back to Ottawa`, near ? 'Should be enough' : 'Might be enough', `It uses up ${W.num(T.fetchStanding)} of your ${Math.round(book.standing)} points with the whip.`); } return out; }
    if (!x.sounded) out.push({ k: 'sound', kind: null, label: `Ask ${w.him} where ${w.he} stands`, hours: T.h.sound, guess: '', owe: `You learn it from ${w.him}, and what ${w.he} wants.`, tier: 0, can: T.h.sound <= left });
    const known = !!x.sounded;
    const fear = side * x.parts.fear > 12, rides = side * x.parts.ride > 3 && x.why.ride;
    if (ok({ k: 'argue' })) add({ k: 'argue' }, fear ? `Argue the election with ${w.him}` : rides ? `Argue it from ${w.his} own riding` : `Argue it with ${w.him}`, g({ k: 'argue' }), fear ? `${w.He} won by ${margin(x)}.` : rides ? `In ${w.place} it comes down to ${x.why.ride}.` : '');
    const asked = P.wants.find((k) => ok({ k: 'promise', kind: k }));   // the first thing he asked for that can be given; the second waits behind one more line
    const order = known ? [...P.wants, ...R.KINDS.filter((k) => !P.wants.includes(k))] : R.KINDS;
    for (const kind of order) {
      const m = { k: 'promise', kind }; if (!ok(m)) continue;
      add(m, W.fill(W.PROMISE[kind], w), g(m), W.priceLine(kind, T.kinds[kind], w, dueDay(kind), book.standing), !(known && kind === asked), W.priceShort(kind, T.kinds[kind], dueDay(kind)));
    }
    if (ok({ k: 'favour' })) add({ k: 'favour' }, `Call in the favour ${w.he} owes you`, g({ k: 'favour' }), 'Then you are even.');
    if (ok({ k: 'steady' })) add({ k: 'steady' }, `Steady ${w.him}`, g({ k: 'steady' }), '');
    if (ok({ k: 'press' })) add({ k: 'press' }, `Press ${w.him} at home`, g({ k: 'press' }), `${w.He} will trust you less afterwards, whatever ${w.he} does.`, known);
    if (ok({ k: 'pair' })) add({ k: 'pair' }, `Pair ${w.him} with a friend who is away`, g({ k: 'pair' }), `One a side. It uses up ${W.num(T.pairStanding)} of your ${Math.round(book.standing)} points with the whip.`);
    // the promise that he asked for stands before the argument, and the rest waits behind one more line
    const rank = (m) => (m.k === 'reach' ? 0 : m.k === 'sound' ? 1 : m.k === 'favour' ? 2 : m.k === 'promise' && !m.tier ? 3 + P.wants.indexOf(m.kind) : m.k === 'argue' ? 5 : m.k === 'steady' ? 4 : 6);
    out.sort((a, b) => a.tier - b.tier || rank(a) - rank(b));
    out.forEach((m, i) => { if (i >= 4) m.tier = 1; });
    return out;
  }
  const margin = (x) => { const m = x.m.margin; return m < 0.95 ? 'less than one vote in a hundred' : `${W.num(Math.round(m))} in a hundred`; };
  const dueDay = (kind) => W.mondayOf(v.week + T.kinds[kind].due);
  const hoursLeft = () => Math.max(0, Math.min(T.eveningHours - n.tonight(), T.budget - n.used));
  n.spentTonight = 0; n.tonight = () => n.spentTonight;

  // ---------------------------------------------------------------------------------------------- the shape `count`
  function view() {
    useLevel(level);
    const V = read(), raw = estimate(V), m = Math.round(raw) || 0, P = oddsNow(V), first = n.round === 0 && !log.some((e) => e[0] === 'm');
    const paper = first ? own(C.paper) : null;
    const home = n.phase === 'evening' && n.how === 'side' && (P > 0.94 || (n.round > 0 && P < 0.02));
    return {
      id: v.id, kind: 'house', phase: n.phase, title: o.title || v.motion, day, dayLine: W.longDate(day),
      line: W.sentence(v, side, m, { exact: paper && paper.with !== paper.against ? paper : null, first }),
      need: need(m), forecast: Math.round(P * 100), guess: guessLine(P), bar: { ends: [W.matter(v, side).bad, W.matter(v, side).good], at: clamp(50 + (raw - (side > 0 ? 0.5 : -0.5)) * 6), soft: clamp(5 * Math.sqrt(Math.max(0.3, V.va)), 6, 34) },
      lines: n.lines, round: Math.min(n.round + 1, T.rounds), rounds: T.rounds, evening: n.phase === 'evening' ? W.dayDate(evening(n.round)) : n.phase === 'call' ? W.dayDate(evening(T.rounds - 1)) : W.dayDate(day),
      hoursLeft: n.phase === 'evening' ? hoursLeft() : 0, hoursLine: hoursLine(),
      home: home ? (P < 0.02 ? 'It is lost. Go home.' : 'It is as good as it gets. Go home.') : '',
      people: n.sheet.map((id) => personView(id, V)),
      you: youView(),
      rival: { who: rival.name, next: rivalNext() }, mate: { who: mate.name, did: mateLines() },
      heard: heardLines(), owed: owedLines(), cost: costLines(),
      lastCall: n.phase === 'call' ? { who: rival.name, says: n.call.says, offer: n.call.line } : null,
      ...(n.rung ? { rung: true } : {}),
    };
  }
  const clamp = (x, a = 4, b = 96) => Math.round(R.clamp(x, a, b));
  /** The count on paper, seen from the player's side, with his own vote as he means to give it. */
  const own = (t) => ({ with: (side > 0 ? t.y : t.n) - (n.how === 'side' ? 0 : 1), against: (side > 0 ? t.n : t.y) + (n.how === 'against' ? 1 : 0) });
  function need(m) {
    const short = side > 0 ? 1 - m : -m;
    if (short <= 0) { const spare = side > 0 ? m - 1 : m; return spare === 0 ? 'There is not one vote to spare.' : `You can spare ${W.num(spare)}.`; }
    return short === 1 ? 'You are one short.' : `You are ${W.num(short)} short.`;
  }
  function guessLine(P) {
    if (n.how !== 'side') return `With you ${n.how === 'away' ? 'in the corridor' : 'against it'}, your whip gives it ${W.chance(P)}.`;
    if (n.lines === 2 && v.confidence && n.round === 0) return 'It looks all right. I would rather not find out.';
    const left = T.rounds - n.round;
    return `Your whip gives it ${W.chance(P)}${n.round === 0 && P < 0.5 && n.lines === 3 && left ? `. The other side has ${W.num(left)} evenings too` : ''}.`;
  }
  function hoursLine() {
    if (n.phase !== 'evening') return '';
    const h = hoursLeft(), all = T.budget - n.used;
    return h === 0 ? 'No hours left tonight.' : `${W.cap(W.hoursOf(h))} left${all <= T.eveningHours ? ', the last of them' : ' tonight'}.`;
  }
  function personView(id, V) {
    const x = by.get(id), p = person(id), w = p.w, P = H.person(x.m), q = rowOf(x, V), key = word(x), known = !!x.sounded;
    const seen = x.pushes.filter((e) => e.by === 'broker' && heardOf(x, e)), ours = x.pushes.filter((e) => e.by === 'colleague' && !e.reach), friend = x.pushes.some((e) => e.reach && e.round < n.round);
    const pr = W.partyWord(x.m.party, o.parties);
    const promised = x.pushes.filter((e) => e.by === 'you' && e.k === 'promise');
    return {
      id, name: p.name, sir: w.sir, he: w.he, place: p.place || '', party: pr.one, age: p.age || null, face: p.face || null,
      lean: W.LEAN[key], key, sure: x.away ? 'Your whip says' : known ? `${w.He} told you ${w.himself}` : x.m.party === H.party ? 'Your whip says' : 'They say', pen: x.away ? 'pencil' : known ? 'ink' : x.m.party === H.party ? 'pencil' : 'faint',
      moved: n.base[id] && n.base[id] !== key ? W.LEAN[n.base[id]] : '',
      want: known ? W.wantShort(P.wants[0], w) : '', settled: !x.away && !!q && settled(x, q), wants: known ? W.wantsLine(P.wants, w, side === H.side ? H.canProject : true) : '', putsOff: known ? W.barLine(P.bar, w) : '',
      seenWith: [seen.length ? `${Rival} has been to see ${w.him}${seen.length > 1 ? `, ${W.num(seen.length)} times` : ''}.` : '', ours.length ? `${Mate} has spoken to ${w.him}.` : '', friend ? `${o.reach.by} has spoken to ${w.him}.` : '', n.whip.includes(id) ? whipLine(x, `${w.His} own whip`, w.him) : ''].filter(Boolean).join(' '),
      note: x.away ? '' : q && settled(x, q) ? (capped(x) ? `${w.He} will not cross the floor. In the corridor is as near as ${w.he} comes.` : `${w.He} is with you already, as far as anybody knows.`) : capped(x) ? `On a question of confidence ${w.he} will never cross the floor. ${w.He} can only stay away.` : '',
      promised: promised.map((e) => `You promised ${w.him} ${W.thingOwed(e.kind, w)}. ${w.He} goes first.`),
      said: n.told[id] || '', moves: movesFor(x, P, w, q),
    };
  }
  function youView() {
    const c = v.confidence;
    const cost = { side: '', away: c ? 'Your whip will count one empty seat, and it is a question of confidence. The caucus will want to know why.' : 'The whip writes it down. Do it often and you lose the caucus.',
      against: c ? 'You would stand up against your own side on confidence. That starts the clock on putting you out of the caucus, and people will name it for years.' : 'The whip and the caucus will hold it against you, and people will remember it.' }[n.how];
    const p = me ? person(me.id) : { name: 'You', place: '' };
    return { id: me?.id || null, name: p.name, sir: p.w?.sir || 'You', place: p.place || '', face: p.face || null, how: n.how, may: me ? ['side', 'away', 'against'] : [], cost, line: { side: 'With your side', away: 'In the corridor', against: 'Against' }[n.how] };
  }
  function rivalNext() {
    if (n.phase !== 'evening') return '';
    return side > 0 ? `${Rival} has been round already tonight. Your side moved it, so you have the last word.` : `${Rival} phones after you do, every evening. ${W.cap(W.hoursOf(brokerHours))}, and the last word.`;
  }
  const VERB = { argue: 'argued with', steady: 'steadied', press: 'leaned on', promise: 'promised something to', favour: 'called in a favour from', fetch: 'tried to bring back', pair: 'paired off' };
  // a real member is never named as one who wavers: he is one of so many of his party
  const called = (x) => { if (H.inv.has(x.id)) return person(x.id).w.sir; const one = W.partyWord(x.m.party, o.parties).one; return `${/^[aeiou]/i.test(one) ? 'an' : 'a'} ${one}`; };
  function mateLines() {
    if (n.phase !== 'evening') return [];
    if (!n.did.length) return [`${Mate} found nobody to work on tonight.`];
    return n.did.map(({ x, p }) => `${Mate} ${VERB[p.k] || 'spoke to'} ${called(x)}${p.k === 'fetch' ? (p.back ? ', and got him' : ', and could not') : ''}.`);
  }
  const whipLine = (x, his, him) => `${x.m.party === H.party ? 'Your whip’s office' : his} has had a word with ${him}.`;
  function heardLines() {
    if (n.round === 0) return [];
    const named = n.heard.filter((h) => H.inv.has(h.x.id)), others = n.heard.filter((h) => !H.inv.has(h.x.id));
    const out = [];
    for (const h of named) out.push(h.x.sounded ? `${person(h.x.id).w.sir} told you that ${Rival} had called ${person(h.x.id).w.him}.` : `${Rival} has been to see ${person(h.x.id).w.sir}.`);
    const n2 = {}; for (const h of others) n2[h.x.m.party] = (n2[h.x.m.party] || 0) + 1;
    for (const [p, k] of Object.entries(n2)) { const wd = W.partyWord(p, o.parties); out.push(k === 1 ? `One ${wd.one} says that ${Rival} has been to see him.` : `${W.cap(W.num(k))} ${wd.one}s say that ${Rival} has been to see them.`); }
    if (!out.length) out.push(`Nobody tells you where ${Rival} was last night.`);
    for (const id of n.phase === 'evening' ? n.whip : []) { const w = person(id).w; out.push(whipLine(by.get(id), `${w.sir}${w.sir.endsWith('s') ? '’' : '’s'} own whip`, by.get(id).m.party === H.party ? w.sir : w.him)); }
    if (n.shift) out.push(moved(n.shift));
    return [...new Set(out)];
  }
  function owedLines() {
    const out = [];
    if (!n.rung) for (const x of C.mem) for (const p of x.pushes) if (p.by === 'you' && p.k === 'promise') { const q = person(x.id), K = T.kinds[p.kind]; out.push({ to: q.w.sir, thing: W.cap(W.thingOwed(p.kind, q.w)), by: W.longDate(dueDay(p.kind)), line: W.owedBy(p.kind, q.w, dueDay(p.kind)), hours: K.h ? W.cap(W.hoursOf(K.h)) : '', when: 'if' }); }
    for (const p of book.promises) if (p.status === 'open') { const q = person(p.to); out.push({ to: q.w.sir, thing: W.cap(W.thingOwed(p.kind, q.w)), by: W.longDate(W.mondayOf(p.due)), line: W.owedBy(p.kind, q.w, W.mondayOf(p.due)), hours: p.h ? W.cap(W.hoursOf(p.h)) : '', when: 'now' }); }
    return out;
  }
  function costLines() {
    const later = C.mem.flatMap((x) => x.pushes).filter((p) => p.by === 'you' && p.k === 'promise').reduce((s, p) => s + T.kinds[p.kind].h, 0);
    return { hours: n.used, home: n.used ? `${W.cap(W.hoursOf(n.used))} out of your own evenings at home.` : 'Nothing yet. These hours come out of your evenings at home, never out of the fortnight.', later, laterLine: later ? `${W.cap(W.hoursOf(later))} promised for the weeks after.` : '' };
  }

  // ---------------------------------------------------------------------------------------------- what the player does
  const no = (why) => ({ ok: false, why });
  /** move(id, {k, kind}) → {ok, id, said, line, before, after} */
  function move(id, m) {
    useLevel(level);
    const x = by.get(id);
    if (n.phase !== 'evening') return no('The evenings are over.');
    if (!x || !n.sheet.includes(id)) return no('That name is not on the card.');
    const p = person(id), w = p.w, before = word(x), P = H.person(x.m);
    let sit = '', spent = 0, line = '';
    if (m.k === 'sound') {
      if (x.away || x.sounded || hoursLeft() < T.h.sound) return no('Not tonight.');
      const was = whole(); sound(H, x, book); spent = T.h.sound; sit = `ask-${P.wants[0]}`; const d = whole() - was, lean = W.LEAN[word(x)].toLowerCase();
      const said = say(sit, id, w) + (P.bar ? ` ${say(`bar-${P.bar}`, id, w)}` : '');
      return done(x, m, spent, before, said, W.LEAN[word(x)] === W.LEAN[before] ? (d ? `It is as you were told, ${lean}, ${d > 0 ? 'and nearer than that' : 'but not as near as that'}. ${moved(d)}` : `It is as you were told: ${lean}.`) : `It is not what you were told. ${W.LEAN[word(x)]}.`);
    }
    if (m.k === 'reach') {
      if (!o.reach || o.reach.id !== id || n.reached || x.away) return no('That has been done.');
      n.reached = true; x.S += REACH * side; x.pushes.push({ by: 'colleague', reach: true, side, k: 'argue', n: REACH * side, round: n.round, lands: n.round, hours: 0, heard: {}, before: x.S - REACH * side });
      return done(x, m, 0, before, '', o.reach.did || `${o.reach.by} has spoken to ${w.him}.`);
    }
    if (H.inv && !H.inv.has(id)) return no('He has a seat at the table, not a price.');
    if (T.h[m.k] == null || (m.k === 'promise' && !T.kinds[m.kind]) || !R.legal(H, C, x, m, side, book, n.round)) return no('That is not open tonight.');
    if ((T.h[m.k] ?? 0) > hoursLeft()) return no('There is not enough of the evening left.');
    const z0 = x.S * side, s0 = R.stateOf(z0, x.band), added = R.play(H, C, x, m, side, book, P, n.round, 'you') * side;
    spent = T.h[m.k]; const z = x.S * side, s1 = R.stateOf(z, x.band), up = s1 > s0;
    if (m.k === 'argue') sit = up || added >= 9 ? 'argue-yes' : 'argue-no';
    if (m.k === 'promise') sit = added < 0 ? 'bought' : up ? (s1 > 0 ? 'promise-with' : 'promise-away') : s0 >= (capped(x) ? 0 : 1) ? 'promise-hold' : P.wants.includes(m.kind) ? 'promise-near' : 'promise-no';
    if (m.k === 'press') sit = added < 0 ? 'pushed' : up ? 'press-yes' : 'press-no';
    if (m.k === 'favour') sit = 'favour';
    if (m.k === 'steady') sit = z > x.band ? 'steady-yes' : 'steady-no';
    if (m.k === 'pair') { sit = s1 >= 0 ? 'pair' : 'argue-no'; if (s1 >= 0) x.pushes.at(-1).agreed = true; }
    if (m.k === 'fetch') sit = x.pushes.at(-1).back ? 'fetch-yes' : 'fetch-no';
    return done(x, m, spent, before, say(sit, id, w), added < 0 ? 'You lost ground.' : '');
  }
  const say = (sit, id, w) => o.voice?.(sit, id, w) || W.speak(sit, w, { seed: `${H.seed}|${v.id}`, id, used });
  function done(x, m, spent, before, said, line) {
    n.used += spent; n.spentTonight += spent;
    n.now[x.id] = word(x); n.told[x.id] = said; log.push(['m', x.id, m.k, m.kind || null]);
    return { ok: true, id: x.id, said, line, before: W.LEAN[before], after: W.LEAN[word(x)], spent };
  }
  /** The evening is over: the other side has its turn, people talk, and the next evening opens. */
  function night() { useLevel(level); if (n.phase !== 'evening') return no('The evenings are over.'); log.push(['n']); n.spentTonight = 0; closeEvening(); return { ok: true }; }
  function declare(how) { if (!['side', 'away', 'against'].includes(how)) return no('No such vote.'); if (!me) return no('You have no seat in this House.'); if (n.rung) return no('The bells have stopped.'); if (n.phase === 'call') n.phase = 'bells'; n.how = how; log.push(['d', how]); return { ok: true }; }
  /** The last call: 'home' takes the offer and stays away; 'no' puts the telephone down. */
  function lastCall(how) {
    if (n.phase !== 'call') return no('Nobody is on the line.');
    log.push(['c', how]); n.phase = 'bells'; n.called = how;
    if (how === 'home') n.how = 'away';
    return { ok: true };
  }

  // ---------------------------------------------------------------------------------------------- the bells
  let rung = null;
  /** One count of the House, with the player's own vote as he gave it. */
  function count(c, how, opt) {
    const y = c.mem.find((x) => x.you), keep = y && [y.S, y.away];
    if (y) { if (how === 'away') y.away = true; else if (how === 'against') y.S = -side * 60; }
    const res = R.bells(H, c, opt);
    if (y) { [y.S, y.away] = keep; if (how === 'away') res.how[y.id] = 'away'; }
    return res;
  }
  /** The same vote and the same luck, with the player silent and in his seat with his side. */
  function silent() {
    const hold = [H.book, H.brokerStyle], b = clone(broker0), k = clone(book0);
    H.book = k; H.brokerStyle = b.style;
    const c = seated(R.openVote(H, v));
    for (let r = 0; r < T.rounds; r++) {
      deputyEvening(H, c, side, H.party, r, k); if (H.otherParty) deputyEvening(H, c, -side, H.otherParty, r, b.book);
      const he = () => { if (H.otherParty) brokerEvening(H, c, -side, b.book, r, { hours: brokerHours }); };
      if (side > 0) he(); colleagueEvening(H, c, side, r); if (side < 0) he();
      R.gossip(H, c, r);
    }
    const res = R.bells(H, c);
    [H.book, H.brokerStyle] = hold;
    return res;
  }
  const good = (res) => (side > 0 ? res.carried : !res.carried);
  const toward = (h) => (h === 'yea' ? 1 : h === 'nay' ? -1 : 0) * side;
  function bells() {
    if (rung) return rung;
    useLevel(level);
    if (n.phase === 'evening' || n.phase === 'call') return null;
    n.rung = true; log.push(['b']);
    const how = me ? n.how : 'side', res = count(C, how), wo = silent(), withYou = how === 'side' ? res : count(C, 'side');
    const M = W.matter(v, side), won = good(res);
    const made = R.owe(H, C, res, book, 'you', side); R.owe(H, C, res, broker.book, 'broker', -side);
    book.standing = R.clamp(book.standing + (n.used ? (won ? T.standing.won : T.standing.lost) : 0), 0, 100);
    // the faces: the names on the card, and any other invented member whom the player was told about, the surest first
    const faces = [...n.sheet, ...C.mem.filter((x) => H.inv.has(x.id) && !n.sheet.includes(x.id) && x.pushes.some((p) => (p.by === 'broker' && heardOf(x, p)) || p.by === 'colleague')).map((x) => x.id).slice(0, 2)]
      .map((id) => ({ x: by.get(id), d: by.get(id).away ? 99 : NEAR(R.seen(H, C, by.get(id), 'you', !!by.get(id).sounded), side, by.get(id).band) })).sort((a, b) => b.d - a.d).map((f) => faceView(f.x, res));
    const skip = new Set([...faces.map((f) => f.id), me?.id]);
    const { blocks, out } = blocksOf(res, skip);
    rung = {
      id: v.id, title: o.title || v.motion, confidence: !!v.confidence, day, dayLine: W.longDate(day), side: side > 0 ? 'yea' : 'nay', benches: v.gov === H.party ? 'gov' : 'opp',
      asks: `${o.title || v.motion}.`, blocks, out, faces,
      you: { ...youView(), vote: how === 'away' ? 'away' : (how === 'side') === (side > 0) ? 'yea' : 'nay' },
      yeas: res.y, nays: res.n, carried: res.carried, won, falls: !!v.confidence && (v.sponsor === 'opposition' ? res.carried : !res.carried),
      speaker: [`The yeas, ${res.y}. The nays, ${res.n}.`, `I declare ${v.kind === 'bill' ? 'the motion' : o.noun || 'the motion'} ${res.carried ? 'carried' : 'lost'}.`],
      first: firstLines(res, wo, withYou, made, M, won), record: { res: { y: res.y, n: res.n, a: res.a }, without: { y: wo.y, n: wo.n, a: wo.a }, side, how, used: n.used, owe: made.map((p) => ({ to: p.to, kind: p.kind, due: p.due })) },
    };
    // for a page that tells the morning after in words of its own: did the result change, by the calls or by his own vote; who moved; who was nearest
    const near = won ? null : nearestOf(res);
    Object.assign(rung.record, {
      won, changed: won !== good(wo), vote: how !== 'side' && good(withYou) !== won, rang: log.some((e) => e[0] === 'm' && e[2] !== 'reach'),
      moved: C.mem.filter((x) => x.pushes.some((p) => p.by === 'you' && p.k !== 'sound') || (n.reached && x.id === o.reach.id)).filter((x) => toward(res.how[x.id]) > toward(wo.how[x.id])).map((x) => x.id),
      nearest: near && { id: near.id, want: H.person(near.m).wants[0], his: near.pushes.some((e) => e.by === 'broker'), yours: near.pushes.some((e) => e.by === 'you' && e.k === 'promise') },
    });
    return rung;
  }
  function faceView(x, res) {
    const p = person(x.id), h = res.how[x.id], t = toward(h), key = word(x), was = key === 'firmWith' || key === 'with' ? 'with' : key === 'away' || key === 'gone' ? 'away' : 'against';
    const how = h === 'absent' ? 'absent' : t > 0 ? 'with' : t < 0 ? 'against' : 'away';
    const promised = paired(x) || x.pushes.some((e) => e.by === 'you' && e.k === 'promise');
    const { did, more } = W.didLine(how, p.w, { said: !!x.sounded || paired(x), promised, was, seed: `${H.seed}|${v.id}`, id: x.id, used });
    return { id: x.id, name: p.name, sir: p.w.sir, place: p.place || '', party: W.partyWord(x.m.party, o.parties).one, gov: x.m.party === v.gov, face: p.face || null, card: n.sheet.includes(x.id), last: x.away ? 'Away from Ottawa' : `Last night: ${W.LEAN[key].toLowerCase()}`, vote: h === 'yea' || h === 'nay' ? h : 'away', how, did, more };
  }
  /** The House in blocks: each party on each side, the Yeas first, with its best known people named. Nobody real is named against his own party. */
  function blocksOf(res, skip) {
    const g = {}; let out = 0;
    for (const x of C.mem) { if (skip.has(x.id)) continue; const h = res.how[x.id]; if (h !== 'yea' && h !== 'nay') { out++; continue; } (g[`${h}|${x.m.party}`] ||= []).push(x); }
    const blocks = Object.entries(g).map(([k, list]) => {
      const [vote, party] = k.split('|'), wd = W.partyWord(party, o.parties), line = v.lines[party], rebels = (line === 'yea' || line === 'nay') && line !== vote;
      const names = rebels ? list.filter((x) => H.inv.has(x.id)).slice(0, 3).map((x) => person(x.id).name) : list.map((x) => ({ x, r: rank(x) })).filter((q) => q.r > 0 || list.length < 3).sort((a, b) => b.r - a.r).slice(0, 3).map((q) => person(q.x.id).name);
      return { party, gov: party === v.gov, name: list.length === 1 ? wd.one : wd.many, vote, n: list.length, names, rebels, with: (vote === 'yea' ? 1 : -1) === side };
    });
    blocks.sort((a, b) => (a.vote === b.vote ? 0 : a.vote === 'yea' ? -1 : 1) || b.n - a.n);
    return { blocks, out: { n: out, line: out ? `${W.cap(W.num(out))} ${out === 1 ? 'seat is' : 'seats are'} empty.` : '' } };
  }
  const rank = (x) => { if (o.rank) return o.rank(x.id) || 0; const r = (x.m.card?.roles || []).map((q) => q.office); return r.includes('prime_minister') ? 9 : r.includes('leader') || r.includes('party_leader') ? 8 : r.some((k) => /HouseLeader|house_leader/.test(k)) ? 6 : r.includes('minister') ? 5 : x.fixed ? 4 : r.some((k) => /Whip|whip/.test(k)) ? 3 : 0; };

  /** The three lines after the bells, and the one or two that may stand under them. They say what the record says. */
  function firstLines(res, wo, withYou, made, M, won) {
    const how = me ? n.how : 'side', score = (r) => `${Math.max(r.y, r.n)} to ${Math.min(r.y, r.n)}`, tie = (r) => r.y === r.n;
    const noun = W.cap(M.it), wonWo = good(wo), wonMe = good(withYou);
    const result = `${noun} ${won ? M.good : M.bad}, ${score(res)}${tie(res) ? '. A tie leaves things as they are' : ''}.`;
    const by1 = (r) => { const d = Math.abs(r.y - r.n); return tie(r) ? 'on a tie' : `by ${W.num(d)}`; };
    const movedBy = C.mem.filter((x) => x.pushes.some((p) => p.by === 'you' && p.k !== 'sound') && toward(res.how[x.id]) > toward(wo.how[x.id]));
    const lostBy = C.mem.filter((x) => x.pushes.some((p) => p.by === 'you' && p.k !== 'sound') && toward(res.how[x.id]) < toward(wo.how[x.id]));
    const up = movedBy.filter((x) => toward(res.how[x.id]) > 0), off = movedBy.filter((x) => toward(res.how[x.id]) <= 0), sirs = (a) => list(a.map((x) => person(x.id).w.sir));
    const deeds = movedBy.length ? `They ${list([up.length ? `brought ${sirs(up)} to ${up.length > 1 ? 'their' : person(up[0].id).w.his} feet` : '', off.length ? `kept ${sirs(off)} away` : ''].filter(Boolean))}.` : '';
    const ends = (r) => (tie(r) ? `it is a tie, ${score(r)}, and ${M.it} ${good(r) ? M.good : M.bad}` : `${M.it} ${good(r) ? M.good : M.bad}, ${score(r)}`);
    const again = `Counted again without your calls, ${ends(wo)}.`, beside = `Your vote did it. With you beside your side, ${ends(withYou)}.`;
    let changed;
    if (won !== wonWo) changed = how !== 'side' && wonMe === wonWo ? beside : won ? `You did that. ${again}${deeds ? ` ${deeds}` : ''}` : `You did that too. ${again}`;
    else if (how !== 'side' && wonMe !== won) changed = beside;
    else {
      const d = side * ((res.y - res.n) - (wo.y - wo.n));
      // his own vote, taken away again: did the whole House turn on it
      const alone = !!me && how === 'side' && good({ carried: res.y - (side > 0 ? 1 : 0) > res.n - (side < 0 ? 1 : 0) }) !== won;
      const rang = n.used || log.some((e) => e[0] === 'm');
      changed = !rang ? `You phoned nobody, and ${!me ? 'they settled it among themselves' : alone ? 'your own vote settled it' : how === 'side' ? 'it did not turn on your vote' : how === 'away' ? 'your empty seat did not decide it' : 'your own vote did not decide it'}.`
        : `It ${wonWo ? M.past : M.pastBad} without your calls, ${by1(wo)}. ${deeds || (lostBy.length ? 'They made it no better.' : d === 0 ? 'They did not change one vote.' : d > 0 ? `The margin is ${W.num(d)} better, and not by anybody you phoned.` : `The margin is ${W.num(-d)} worse: the other side answered them.`)}${alone ? ' Your own vote settled it.' : ''}`;
    }
    const owe = made.length ? made.map((p) => { const q = person(p.to); return `You owe ${q.w.sir} ${W.owedBy(p.kind, q.w, W.mondayOf(p.due))}.`; }) : ['You owe nobody anything for it.'];
    if (n.called === 'home' && o.offer) owe.push(how === 'away' ? `${Rival} owes you what he said.` : `You told ${Rival} that you would be at home. He will remember that you were not.`);
    const yourVote = how === 'away' ? 'You were in the corridor. Your side counted one empty seat, and it was yours.' : how === 'against' ? 'You stood up against your own side. They will name it for years.' : '';
    return { result, changed, without: `${wo.y} to ${wo.n}`, yourVote, owe, nearest: won ? '' : nearest(res), odds: oddsLine(won) };
  }
  const list = (a) => (a.length < 2 ? a[0] || '' : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
  const nearestOf = (res) => C.mem.filter((x) => H.inv.has(x.id) && !x.away && res.how[x.id] !== 'absent' && toward(res.how[x.id]) < (capped(x) ? 0 : 1)).map((x) => ({ x, d: (toward(res.how[x.id]) < 0 ? -x.band : x.band) - x.S * side })).filter((q) => q.d > 0).sort((a, b) => a.d - b.d)[0]?.x || null;
  function nearest(res) {
    const z = nearestOf(res);
    if (!z) return '';
    const p = person(z.id), P = H.person(z.m), want = W.thingWanted(P.wants[0], p.w), his = z.pushes.some((e) => e.by === 'broker'), yours = z.pushes.some((e) => e.by === 'you' && e.k === 'promise' && e.kind === P.wants[0]);
    return `The nearest was ${p.w.sir}, for ${p.place}. ${yours ? `${p.w.He} had your promise, and it was not enough.` : `${p.w.He} wanted ${want}${his ? `, and ${Rival} got there first` : ', and nobody gave it'}.`}`;
  }
  function oddsLine(won) {
    if (n.oddsLast == null) return '';
    const P = R.clamp(n.how === 'side' ? n.oddsLast : oddsNow(), 0, 1);
    if (won && P < 0.4) return `Your whip gave it ${W.chance(P)}.`;
    if (!won && P > 0.6) return `Your whip had given it ${W.chance(P)}.`;
    return '';
  }

  openEvening();
  const night_ = { view, move, night, get reached() { return n.reached; }, declare, lastCall, bells, log, H, C, book, broker, side };
  if (o.log?.length) for (const [k, a, b, c] of o.log) { if (k === 'm') move(a, { k: b, kind: c }); else if (k === 'n') night(); else if (k === 'd') declare(a); else if (k === 'c') lastCall(a); else if (k === 'b') bells(); }
  return night_;
}

/** gameOf(night) → the five methods of `Game` that ui/screens/count.js calls, over one night. */
export const gameOf = (night) => ({
  count: () => night.view(), countMove: (id, who, m) => night.move(who, m), countNight: () => night.night(),
  declare: (id, how) => night.declare(how), lastCall: (how) => night.lastCall(how), bells: () => night.bells(),
});
