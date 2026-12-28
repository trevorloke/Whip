// The words of a count (batch S2): what the whip's card, a name's slip, the telephone and the clerk's sheet say. Pure
// functions of plain values, no state. Every sentence stands without the AI. The lines that a member speaks can be
// put in a person's own voice by whoever has one (openNight's `voice`); these are the ones a stranger would say.
import { makeRng, hashSeed } from '../../../engine/rng.js';

const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
export const num = (n) => NUM[n] ?? String(n);
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
export const hoursOf = (n) => (n === 1 ? 'one hour' : `${num(n)} hours`);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const date = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
/** '1979-12-13' plus n days, as an ISO date. */
export const addDays = (iso, n) => { const d = date(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** The Monday of game week w (week 1 begins on Monday 4 June 1979). */
export const mondayOf = (w) => addDays('1979-06-04', (w - 1) * 7);
/** 13 December 1979; Thursday 13 December; Thursday. */
export const longDate = (iso) => { const d = date(iso); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
export const dayDate = (iso) => { const d = date(iso); return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
export const dayName = (iso) => DAYS[date(iso).getUTCDay()];

/** A party as a person says it. `more` are parties that came up in play: {ID: {one, many, bench}}. */
const PARTY = {
  PC: { one: 'Conservative', many: 'Progressive Conservatives' }, LIB: { one: 'Liberal', many: 'Liberals' },
  NDP: { one: 'New Democrat', many: 'New Democrats' }, SC: { one: 'Créditiste', many: 'Créditistes' }, OTH: { one: 'Independent', many: 'Independents' },
};
export const partyWord = (id, more) => more?.[id] || PARTY[id] || PARTY.OTH;

/** The small words for a person: he, him, his, and the way he is addressed on the Hill. */
export function wordsFor(p) {
  const f = p.gender === 'f';
  const sur = p.surname || String(p.name || '').replace(/ \(.*\)$/, '').split(' ').slice(-1)[0];
  return { he: f ? 'she' : 'he', He: f ? 'She' : 'He', him: f ? 'her' : 'him', his: f ? 'her' : 'his', His: f ? 'Her' : 'His', himself: f ? 'herself' : 'himself', sir: `${p.title || (f ? 'Mrs.' : 'Mr.')} ${p.short || surnameOf(p.name, sur)}`, place: p.place || 'the riding' };
}
// "Kenneth Van Dusen" is Mr. Van Dusen; "Laurent St-Pierre" needs no rule
function surnameOf(name, last) { const w = String(name || '').replace(/ \(.*\)$/, '').split(' '); const i = w.findIndex((x, n) => n > 0 && /^(Van|Von|De|Du|La|Le|St\.|Mac|Des|Den|Der)$/.test(x)); return i > 0 ? w.slice(i).join(' ') : last; }
export const fill = (s, w) => String(s).replace(/\{(\w+)\}/g, (m, k) => w[k] ?? m);

// ------------------------------------------------------------------------------------------------ the count
const CHANCES = [[0.02, 'hardly any chance'], [0.05, 'one chance in twenty'], [0.1, 'one chance in ten'], [0.15, 'one chance in seven'], [0.2, 'one chance in five'], [0.25, 'one chance in four'], [0.333, 'one chance in three'], [0.4, 'two chances in five'], [0.5, 'an even chance'], [0.6, 'three chances in five'], [0.667, 'two chances in three'], [0.75, 'three chances in four'], [0.8, 'four chances in five'], [0.9, 'nine chances in ten'], [0.95, 'nineteen chances in twenty'], [0.99, 'every chance']];
/** A chance the way a whip says it. */
export const chance = (p) => CHANCES.reduce((a, b) => (Math.abs(b[0] - p) < Math.abs(a[0] - p) ? b : a))[1];
/** What it is and how it ends, for each kind of question: {it, It, up (what the player's side calls winning), down}. */
export function matter(v, side) {
  if (v.confidence && v.sponsor === 'opposition') return side < 0 ? { it: 'the government', good: 'stands', bad: 'falls', past: 'would have stood', pastBad: 'would have fallen' } : { it: 'the government', good: 'falls', bad: 'stands', past: 'would have fallen', pastBad: 'would have stood' };
  if (v.confidence) return side > 0 ? { it: 'the government', good: 'stands', bad: 'falls', past: 'would have stood', pastBad: 'would have fallen' } : { it: 'the government', good: 'falls', bad: 'stands', past: 'would have fallen', pastBad: 'would have stood' };
  const it = v.kind === 'bill' ? 'the bill' : 'the motion';
  return side > 0 ? { it, good: 'carries', bad: 'is lost', past: 'would have carried', pastBad: 'would have been lost' } : { it, good: 'is lost', bad: 'carries', past: 'would have been lost', pastBad: 'would have carried' };
}
/**
 * The one sentence. m: the margin toward the player's side, in whole votes, and how many stand on each side when that
 * is known to the last member (`exact`: {with, against}); tieGood: a tie is as good as a win on this side.
 */
export function sentence(v, side, m, { exact = null, first = false } = {}) {
  const M = matter(v, side), n = Math.abs(m), won = m > 0 || (m === 0 && side < 0);
  const verb = won ? M.good : M.bad;
  if (m === 0) return `If nothing ${first ? 'changes' : 'more changes'}, it is a tie, and ${M.it} ${verb}.`;
  if (exact) return `If nothing changes, ${M.it} ${verb}, ${Math.max(exact.with, exact.against)} to ${Math.min(exact.with, exact.against)}.`;
  return `If nothing ${first ? 'changes' : 'more changes'}, ${M.it} ${verb} by ${num(n)}.`;
}
export const LEAN = { firmWith: 'Firm with you', with: 'Leaning to you', away: 'In the corridor', against: 'Leaning against', firmAgainst: 'Firm against', gone: 'Away from Ottawa' };
/** Where a member stands, in the five words of the card. z: toward the player's side. */
export const leanKey = (z, band) => (z > band + 20 ? 'firmWith' : z > band ? 'with' : z >= -band ? 'away' : z >= -band - 20 ? 'against' : 'firmAgainst');
export const guessWord = (p) => (p >= 0.75 ? 'Should be enough' : p >= 0.35 ? 'Might be enough' : 'Not enough alone');

// ------------------------------------------------------------------------------------------------ the seven promises
export const THING = {
  project: 'a project for {place}, moved along', vote: 'a vote of yours, once, when {he} asks', seat: 'the committee seat {he} was refused', visit: 'a day of yours in {place}',
  file: 'one file off {his} desk', cover: 'somebody beside {him} if {he} is blamed', credit: '{his} name on it, not yours',
};
export const PROMISE = {
  project: 'Promise to move {his} project along', vote: 'Promise {him} your vote, once, when {he} asks', seat: 'Promise to speak for {his} committee seat', visit: 'Promise {him} a day in {place}',
  file: 'Promise to clear {his} file', cover: 'Promise to stand beside {him} if {he} is blamed', credit: 'Promise {him} {his} name on it',
};
// after "I owe Mr. Paquette", with the day it falls due
const OWED = {
  project: 'a project for {place}, moved along', vote: 'your vote, once, when {he} asks', seat: 'a word for the committee seat', visit: 'a day in {place}',
  file: 'one file off {his} desk', cover: 'cover if {he} is blamed', credit: '{his} name on it',
};
// a thing that stands open until its day, and not by it
const OPEN = { vote: 1, cover: 1 };
// a page may know the thing by a name of its own (w.things: "a roof for the post office"); then every line says that
const own = (kind, w, stock) => w.things?.[kind] || fill(stock[kind], w);
/** "a day in Bellechasse" */
export const thingOwed = (kind, w) => own(kind, w, OWED);
/** "a day in Bellechasse, by 4 February 1980" */
export const owedBy = (kind, w, iso) => `${thingOwed(kind, w)}, ${OPEN[kind] ? 'until' : 'by'} ${longDate(iso)}`;
/** The price and the date, beside a promise before it is made. The line above it says what the thing is. */
export function priceLine(kind, K, w, due, standing) {
  const pay = [K.h ? hoursOf(K.h) : '', K.s ? `${num(K.s)} of your ${Math.round(standing)} points with the whip` : ''].filter(Boolean).join(' and ');
  return `You would owe it ${OPEN[kind] ? 'until' : 'by'} ${longDate(due)}.${pay ? ` Keeping it takes ${pay}.` : ''}`;
}
/** The same price where several promises stand under one another. */
export function priceShort(kind, K, due) {
  const pay = [K.h ? hoursOf(K.h) : '', K.s ? `${num(K.s)} points with the whip` : ''].filter(Boolean).join(', ');
  return `Owed ${OPEN[kind] ? 'until' : 'by'} ${longDate(due)}${pay ? `: ${pay}` : ''}.`;
}
/** The one thing that he wants most, short enough for a line on the card. */
export const wantShort = (kind, w) => own(kind, w, OWED);
/** What he wants, inside a sentence. */
export const thingWanted = (kind, w) => own(kind, w, THING);
export function wantsLine(wants, w, canProject) {
  const no = (k) => (k === 'project' && !canProject ? ' Only the government can give that.' : '');
  return `${cap(thingWanted(wants[0], w))}.${no(wants[0])} After that, ${thingWanted(wants[1], w)}.${no(wants[1])}`;
}
export const barLine = (bar, w) => (bar === 'pushed' ? `Being pushed. Press ${w.him} and you lose ground.` : bar === 'bought' ? `Being bought. Offer ${w.him} a project or a seat and you lose ground.` : `Nothing ${w.he} would admit to.`);

// ------------------------------------------------------------------------------------------------ what a member says
const VOICE = {
  'ask-project': ['There’s a bridge at home that was promised twice. I was on the platform both times.', 'It has sat on somebody’s desk for three years. I would like it moved.', 'Every spring they send a man with a tripod. I want what comes after the tripod.'],
  'ask-vote': ['One day I’ll ask you for a vote, and I won’t say why.', 'I want nothing today. I want your vote, once, when I ask.'],
  'ask-seat': ['I asked for Transport. They gave me Printing.', 'I asked for that committee twice. Twice I had a letter about patience.'],
  'ask-visit': ['Come to {place} for a day. Nobody from your side ever has.', 'Give me one day in {place}, in a cold hall, with the coffee they make.'],
  'ask-file': ['One pension file. Eleven months, four letters. Clear it and I’ll listen.', 'I have a widow in {place} who is owed two years. Get me an answer.', 'There’s a file on my desk I can’t look at any more. Take it away.'],
  'ask-cover': ['If this goes wrong they’ll want a name. I would rather not stand there alone.', 'And when they ask who let them down? Who is beside me then?'],
  'ask-credit': ['I wrote half of that. I have yet to see my name near it.', 'My name goes on it. On the page, not in the thanks.'],
  'bar-pushed': ['And don’t push me. I’ve been pushed by better.'],
  'bar-bought': ['And I’m not for sale, so don’t start.'],
  'argue-yes': ['That is the first reason I’ve heard that isn’t a threat.', 'All right. That one I can say at home.', 'You might have opened with that.'],
  'argue-no': ['I’ve read the same page you have.', 'You may be right. I still have to go home on Friday.', 'I hear you. I heard it from the other fellow too, the other way round.', 'You make it sound simple. It’s never simple in {place}.'],
  'promise-away': ['Then I’ll be a long time finding my coat when the bells ring.', 'Then the bells can ring. I’ll be behind the curtain.', 'Done. Don’t look for me when they call the names.'],
  'promise-with': ['Then I stand up with you. Write down the day.', 'Good. You’ll see me on my feet.', 'Done. I’ll do my part first, and I’ll remember yours.'],
  'promise-near': ['Write it down. And ask me again tomorrow.', 'That’s what I wanted. It isn’t all I’m afraid of.', 'It’s kind. It isn’t enough, and you know it.'],
  'promise-no': ['It’s a fine thing. It isn’t what I asked for.', 'Somebody else may want that.', 'You’ve mistaken me for the man down the hall.'],
  'promise-hold': ['I’d have been there anyway. But write it down.', 'Good. Now nobody else needs to phone me.'],
  bought: ['Did you just offer me something? Good night.', 'I’ll pretend I didn’t hear that. I did, though.'],
  'press-yes': ['My own president phoned me at supper. I take it that was you.', 'All right. You’ve made your point to everybody I know.'],
  'press-no': ['They phoned. I told them what I’m telling you.', 'You can phone all {place}. They don’t have my seat.'],
  pushed: ['You pushed. Now watch me push back.', 'My people are against this, and now they’re against you.'],
  favour: ['I owed you one. Now I don’t.', 'I remember. That makes us square.'],
  'steady-yes': ['You can tell the whip I’ll be in my seat.', 'I’m where I was. But it was good of you to call.'],
  'steady-no': ['I’ll be there. Don’t ask me to like it.', 'Ask me tomorrow. I’ve had a bad day.'],
  'fetch-yes': ['There’s a plane at six. Tell them to keep my seat warm.'],
  'fetch-no': ['Nothing is flying. I’m sorry. I mean that.'],
  pair: ['Fair enough. Yours stays home, and so do I.'],
};
/** One line for a situation, in quotes. The same person says the same thing in the same game; `used` keeps a line from being heard twice. */
export function speak(situation, w, { seed = 0, id = '', used = null } = {}) {
  const pool = VOICE[situation]; if (!pool) return '';
  const r = makeRng(hashSeed(seed, 'say', situation, id)), left = pool.filter((s) => !used?.has(s)), line = r.pick(left.length ? left : pool);
  used?.add(line);
  return fill(line, w);
}

// ------------------------------------------------------------------------------------------------ the bells
/** What a member did when the names were called, as somebody on the floor sees it. how: with | against | away | absent. */
const DID = {
  with: ['{He} is on {his} feet, with you.', '{He} stands, with you, and looks across.', '{He} is up before the name is finished. With you.', '{He} takes {his} time, and stands with you.', '{He} stands with you and sits down fast.', '{He} closes {his} book first. Then {he} stands, with you.'],
  against: ['{He} stands up against you.', '{He} gets up slowly. Against you.', '{He} is on {his} feet against you, and does not look over.', '{He} stands against you, and the bench behind {him} thumps its desks.', '{He} looks at you the whole time, and stands against you.', '{He} stands against you and reads something on the ceiling.'],
  away: ['{His} seat is empty. The curtain by the door is still moving.', 'Nobody answers to it. {He} is behind the curtain.', 'An empty chair, and a glass of water on the desk.', 'The clerk waits, and goes on. {He} is not there.', '{He} was here at the first bell. {He} is not here now.', '{His} neighbour looks at the chair, and then at the clock.', '{His} chair is pushed back. {He} is not in it.'],
  absent: ['{He} never came. Nobody knows where {he} is.', '{He} is not in the building.'],
};
export function didLine(how, w, { said, promised, was, seed = 0, id = '', used = null }) {
  const r = makeRng(hashSeed(seed, 'did', id)), left = DID[how].filter((s) => !used?.has(s)), line = r.pick(left.length ? left : DID[how]);
  used?.add(line);
  const did = fill(line, w);
  const kept = how === 'with' || how === 'away';
  let more = '';
  if (how === 'absent') more = '';
  else if (promised && how === was) more = `${w.He} did what ${w.he} said.`;
  else if (said && was === 'with' && how !== 'with') more = `Last night ${w.he} told you something else.`;
  else if (said && was === 'away' && how === 'against') more = `Last night ${w.he} told you something else.`;
  else if ((was === 'against' && kept) || (was === 'away' && how === 'with')) more = 'Nobody had that on a card.';
  return { did, more };
}
