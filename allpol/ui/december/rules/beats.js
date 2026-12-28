// The bells as a list of beats: what is said, what is seen, what sounds, and how long each one stands. It is made whole
// from the record of the vote (night.js, bells()) before the first beat plays, so that Pause, Next and Skip can work
// from the first moment, and so that a test can hold two rules without a browser: a tick for each block and no other,
// and no beat that gives the final count before the last name has been called. Pure; safe in Node.
import { num, cap } from './say.js';

/** What a player's own vote sounds like. turns: the House was on the other side until he stood. */
const MINE = {
  side: (b, turns) => (turns ? 'You stand, and that is the one it needed.' : 'You stand with your own side, and the clerk has your name.'),
  against: (b, turns) => (turns ? 'You stand, alone on your bench, and it turns on you.' : 'You stand, and your own bench looks at its papers.'),
  away: () => 'Nobody answers to it. You can hear them through the door.',
};
const heads = (n, k) => `${cap(num(n))} ${n === 1 ? k : `${k}s`}`;

/** Whose the last names are: "The five on your card, Mr. Henderson and you." */
function whose(b, seated) {
  const on = b.faces.filter((f) => f.card).length, all = [on ? `the ${num(on)} on your card` : '', ...b.faces.filter((f) => !f.card).map((f) => f.sir), seated ? 'you' : ''].filter(Boolean);
  return all.length ? `${cap(all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0])}.` : '';
}

/**
 * beats(b) → [{ k, pic, ms, tick, moments, head, sub, note, yeas, nays, ... }]
 *   k: ring, block, out, faces, call, face, wait, you, mine, speaker, fall
 *   yeas and nays are the numbers that stand on the clerk's tally during the beat. ms 0 waits for a hand.
 */
export function beats(b) {
  const out = [], bench = (x) => (x.gov ? 'place-commons-gov' : 'place-commons-opp');
  let y = 0, n = 0;
  const put = (k, o) => out.push({ k, yeas: y, nays: n, ...o });
  const add = (vote) => { if (vote === 'yea') y++; else if (vote === 'nay') n++; };
  const seated = !!b.you?.id, last = seated ? null : b.faces.at(-1);
  put('ring', { pic: 'event-division-lobby', ms: 3600, moments: [['bells']], head: 'The bells are ringing.', sub: b.asks, note: b.dayLine });
  let side = '';
  for (const q of b.blocks) {
    if (q.vote === 'yea') y += q.n; else n += q.n;
    put('block', { pic: bench(q), ms: 2500, tick: true, moments: [['count-tick', { own: !!q.with }]], over: q.vote !== side ? (q.vote === 'yea' ? 'All those in favour.' : 'All those opposed.') : '', party: q.party, vote: q.vote, n: q.n, with: q.with,
      head: `${q.n} ${q.name}`, sub: q.names.length ? `${q.names.join(', ')}${q.n > q.names.length ? ', and the rest' : ''}.` : '', note: q.rebels ? 'Against their own party.' : '' });
    side = q.vote;
  }
  const left = b.faces.length + (seated ? 1 : 0);
  if (left) put('faces', { pic: 'place-commons', ms: 2300, head: `${heads(left, 'name')} ${left === 1 ? 'is' : 'are'} left.`, sub: whose(b, seated), note: b.out.line });
  const wait = () => put('wait', { pic: 'place-commons', ms: 3600, moments: [['order']], head: 'One name is left.', sub: '' });
  b.faces.forEach((f, i) => {
    if (f === last && b.faces.length > 1) wait();
    put('call', { pic: bench(f), ms: 1600, who: f, i, head: f.name, sub: `${f.party}, ${f.place}`, note: f.last });
    add(f.vote);
    put('face', { pic: bench(f), ms: 2600, who: f, i, vote: f.vote, how: f.how, head: f.name, sub: `${f.party}, ${f.place}`, note: f.did, more: f.more });
  });
  if (seated) {
    wait();
    const was = y > n, me = b.you.vote, will = (y + (me === 'yea' ? 1 : 0)) > (n + (me === 'nay' ? 1 : 0)), away = b.you.how === 'away', turns = was !== will;
    put('you', { pic: away ? 'event-division-lobby' : 'place-commons', ms: away ? 2600 : 9000, head: `${b.you.name}.`, sub: b.you.place, note: away ? 'You hear your own name through the door.' : turns ? `The yeas ${y}, the nays ${n}. You are the one who settles it.` : y === n ? `The yeas ${y}, the nays ${n}. It is even, and the clerk is looking at you.` : `The yeas ${y}, the nays ${n}. The clerk is looking at you.`, stand: !away });
    add(me);
    put('mine', { pic: away ? 'event-division-lobby' : 'place-commons', ms: 2600, vote: me, how: b.you.how, head: `${b.you.name}.`, sub: b.you.place, note: (MINE[b.you.how] || MINE.side)(b, turns), turns });
  }
  // the Speaker reads it; and when a government falls there is nothing at all for two seconds
  put('speaker', { pic: 'place-commons-chair', ms: 4200, moments: [['division-result', { own: b.won, won: b.won }]], head: b.speaker[0], sub: b.speaker[1], note: '', yeas: b.yeas, nays: b.nays });
  if (b.falls) put('fall', { pic: 'place-commons', ms: 2200, moments: [['government-falls', { own: b.won, won: b.won }]], head: '', sub: '', note: '' });
  return out;
}
