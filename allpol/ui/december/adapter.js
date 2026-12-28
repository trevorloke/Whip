// The two December fortnights, as the pages want them (batch S4). It takes the prepared save (data/december.json), the
// words of data/matters and the tested rules of the count, and gives the shapes of the direction's Appendix 3: `sheet`
// for the desk, the count's game for the evenings and the bells, and `morning` for the morning after. Who comes in the
// two fortnights is fixed by hand (data/matters/december.json). What a trust word means, who pays and what follows are
// the rules of B4, in the plainest version that two fortnights need. G9j takes this folder out.
//
// Nothing here reads the clock, a file or the page. Everything that was done is in the slot, a small plain object; what
// is on the screen is worked out from it, so whoever comes back stands where he left off.
import { openVote } from './open.js';
import { gameOf } from './rules/night.js';
import { fill, cap, num, longDate } from './rules/say.js';
import { makeRng, hashSeed } from '../../engine/rng.js';

// ------------------------------------------------------------------------------------------------ the slot
/** A new game of December. luck: any whole number; it is drawn once, like the seed of a game, and never again. */
export const newSlot = (luck = 0) => ({ v: 1, luck: luck >>> 0, half: 0, at: 'desk', desks: [blank(), blank()], log: [] });
const blank = () => ({ said: {}, order: [], folder: null, claims: {} });
const STAGES = ['desk', 'count', 'morning'];
/** Is this a slot that can be played on? What is broken is begun again, and never throws. */
export const goodSlot = (s) => !!s && s.v === 1 && Number.isInteger(s.luck) && [0, 1].includes(s.half) && STAGES.includes(s.at) && !(s.half && s.at === 'count') && Array.isArray(s.log) && Array.isArray(s.desks) && s.desks.length === 2 && s.desks.every((d) => d && d.said && Array.isArray(d.order) && d.claims);

// ------------------------------------------------------------------------------------------------ the words
/** The files that the words come from; load(read) reads each once. read(path) → the JSON of data/<path>. */
export const FILES = ['december.json', 'matters/december.json', 'matters/things.json', ...['riding', 'association', 'house', 'file', 'caucus', 'press'].map((f) => `matters/${f}.json`)];
export async function load(read) {
  const [save, ...rest] = await Promise.all(FILES.map(read)), [words, things, ...matters] = rest.map((x) => printed(x));
  const by = new Map(matters.flat().map((m) => [m.id, m]));
  return { save, words, things: things.things, stepOf: (who, id) => by.get(words.cast[who].matter).steps.find((s) => s.id === id) };
}
/** The words as a printer sets them: real apostrophes and quotation marks. What somebody says out loud stands in marks already, so what he quotes gets single ones. */
export function printed(x, said = false) {
  if (typeof x === 'string') return x.replace(/(^|[\s(—“])"/g, said ? '$1‘' : '$1“').replace(/"/g, said ? '’' : '”').replace(/(^|[\s(—“])'/g, '$1‘').replace(/'/g, '’');
  if (Array.isArray(x)) return x.map((y) => printed(y, said));
  return x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, printed(y, k === 'stories' ? null : said !== null && (said || k === 'says' || k === 'last_time' || k === 'going'))])) : x;
}
export function wordsFor(sex, call) {
  const f = sex === 'f';
  return { He: f ? 'She' : 'He', he: f ? 'she' : 'he', him: f ? 'her' : 'him', his: f ? 'her' : 'his', His: f ? 'Her' : 'His', himself: f ? 'herself' : 'himself', Name: call };
}
const dot = (s) => (/[.!?][”’"]?$/.test(s) ? s : `${s}.`);

// ------------------------------------------------------------------------------------------------ the numbers of B4
const TRUST = { Friend: 74, Warm: 62, Civil: 51, Cool: 38, Going: 28 };
const trustWord = (n) => (n >= 70 ? 'Friend' : n >= 58 ? 'Warm' : n >= 45 ? 'Civil' : n >= 33 ? 'Cool' : 'Going');
const MOVES = { yes: 7, keep: 12, word: 0, later: -5, no: -9, left: -13, break: -30 };
/** What a marked day's odds mean: Should come off, 3 in 4; Might come off, a little better than even. */
const CHANCE = { 'Should come off': 0.75, 'Might come off': 0.55 };
/** The rest of a folder's fortnight: 224 waking hours less what people can have (30, 76, 60). `rest` tells what came of it. */
const CLAIMS = {
  vote: { petersen: [['riding', 'Saint John, both weekends', 54], ['house', 'The House, and Thursday', 58], ['file', 'The committee’s file', 14], ['home', 'Home', 68]], chan: [['house', 'The House, both weeks', 82], ['caucus', 'The caucus, table by table', 24], ['file', 'The port report', 28], ['home', 'Home', 60]] },
  recess: { petersen: [['riding', 'Saint John, door to door', 40], ['association', 'The association', 18], ['home', 'Home, and Christmas', 90]], chan: [['file', 'The port report', 34], ['riding', 'Saint John', 24], ['home', 'Home, and Christmas', 90]] },
  campaign: { petersen: [['riding', 'The south end, by car', 62], ['association', 'The association', 24], ['home', 'Home, and Christmas', 78]], chan: [['riding', 'Halls and coffee', 50], ['file', 'The files, in boxes', 30], ['home', 'Home, and Christmas', 84]] },
};
const REST = {
  vote: { none: 'You kept the last weekend for yourself. Supper was hot, and nobody at home knew what to say.', petersen: { claim: 'riding', stands: 'You went home on the Friday, as Janet had it in the diary. Eleven people stopped you about the vote.', falls: 'You went home on the Friday, as Janet had it in the diary. Eleven people asked if you still had a job.' }, chan: { claim: 'file', stands: 'You read the port report on the Friday, as Louise had it in the diary. There was nobody else in the building.', falls: 'Louise had the port report down for the Friday, and you read it. There is no committee left to send it to.' } },
  recess: { none: 'You were at your own table on Christmas Day, and on the two days after it. Nobody put a plate in the oven.', petersen: { claim: 'riding', stands: 'Between Christmas and New Year’s you called on forty people, as Janet had it in the diary. Every one of them had shortbread.' }, chan: { claim: 'file', stands: 'You spent two days with the file, as Louise had it in the diary. The heat was off, and so was the elevator.' } },
  campaign: { none: 'You were at your own table on Christmas Day, and on the two days after it. Nobody put a plate in the oven.', petersen: { claim: 'riding', falls: 'Janet had you in a car for three days, as it said in the diary. You have seen every poll in the south end.' }, chan: { claim: 'riding', falls: 'Louise had two halls and nine kitchens in the diary, and you did them. Everybody asked if you were eating.' } },
};
/** How often each aide had been right before December, and of how many bets. */
const RECORD = { petersen: [6, 9], chan: [5, 8] };
/** Why somebody trusts you as he does, once you have dealt with him. */
const WHY = {
  ernst: { yes: 'you stayed until the speech was ten minutes long', no: 'you told him no, and not the whip', left: 'you never said whether you were coming' },
  burry: { yes: 'you sat down with the man who sells the oil', no: 'you said no while there was still time', left: 'she had to tell Mrs. Doyle why you were not there' },
  zinck: { yes: 'you said “go”', no: 'you said no, and he could plan for that', left: 'he held the launch an hour for you' },
};
const DID_NOT_COME = 'you said yes, and did not come';
/** The two whose own "last time" is not Mrs. Parsons's: what an answer does. What is not said here is the card's own line. */
const GOES = { keys: { left: true, line: 'If you leave it, she goes for good.' }, spell: { no: true, left: true }, box: { no: true, left: true } };
/** Which of a step's cards comes after a no to the face; after a silence it is the first one. */
const AFTER_NO = { spell: 2, father: 1 };
const FALLS_DUE = ['nothing now. The hours fall due after Christmas, on a day {he} picks', 'nothing now. The hours fall due in the new year, on a day {he} picks'];

// ------------------------------------------------------------------------------------------------ the game
/** december(D, slot, { save }) → the game of the slot. save() is called after everything the player does. */
export function december(D, slot, { changed = () => {} } = {}) {
  const { save, words: M } = D, fell = () => !!vote().falls;
  const keyOf = (half) => (half === 0 ? 'vote' : fell() ? 'campaign' : 'recess');
  const F = (half) => M.fortnights[keyOf(half)];
  const base = { ...M.fill, polling_day: longDate(save.polling) };
  const roll = (...k) => makeRng(hashSeed('december', slot.luck, ...k));

  // ---- the vote: one night, and the silent evenings of whoever does not ring
  let night = null, cast = null;
  /** Mr. Ernst's word with Mrs. Armstrong, when you sit up with him. */
  function reachOf() {
    const a = F(0).asks.find((x) => x.reaches), r = a?.reaches.find((x) => x.member === 'armstrong');
    return r && result(0, a.who).how === 'yes' ? { by: M.cast[a.who].call, line: 'She has heard his speech through the wall.', did: r.did } : null;
  }
  const works = () => slot.desks[0].said.macisaac === 'yes';
  function open() {
    if (night) return night;
    const played = slot.log.length ? slot.log : null;
    night = openVote({ save, words: M, salt: slot.luck, reach: reachOf(), log: played });
    if (!played && !works()) {                            // nobody rings: Mr. Ernst does his part, and the evenings go by
      if (reachOf()) night.move(save.house.reach, { k: 'reach' });
      while (night.view().phase === 'evening') night.night();
      keep();
    }
    return night;
  }
  const keep = () => { slot.log = night.log.map((e) => [...e]); changed(); };
  function vote() { cast ||= open().bells(); return cast; }
  /** The six methods that ui/screens/count.js calls. */
  function count() {
    const g = gameOf(open()), after = (f) => (...a) => { const r = f(...a); keep(); return r; };
    const last = () => { if (night.view().round === night.view().rounds && reachOf() && !night.reached) night.move(save.house.reach, { k: 'reach' }); };
    return { ...g, countMove: after(g.countMove), countNight: after((id) => { last(); return g.countNight(id); }), declare: after(g.declare), lastCall: after(g.lastCall), bells: after(() => { cast = night.bells(); return cast; }) };
  }

  // ---- who sits on which chair
  /** One ask of December: the matter's step, with the words that fit the day laid over it. */
  function askOf(a, half) {
    const c = M.cast[a.who], s = D.stepOf(a.who, a.step), day = a.day || 'Friday', w = { ...base, ...wordsFor(c.sex, c.call), day, Day: day };
    const t = (k) => fill(a[k] || (Array.isArray(s[k]) ? s[k][0] : s[k] || ''), w), out = (k) => { const o = a[k] || s[k]; return o && { did: fill(o.did, w), because: o.because ? fill(o.because, w) : '', to: o.to }; };
    const due = a.due ? s.word.due : null, before = half && F(0).asks.some((x) => x.who === a.who), r = before ? result(0, a.who) : null;
    // whoever was left standing, and whose story has no more steps, says so out loud
    const edge = !!a.last || (half && !due && s.left.to === null && !!M.morning.losses[a.who]), trust = TRUST[c.trust] + (r ? MOVES[r.how] + (r.good === true ? 3 : 0) : 0);
    const what = a.thing === undefined ? s.thing : a.thing;
    return {
      id: `ask:${a.who}`, who: a.who, key: a.step, w, name: c.name, call: c.call, sex: c.sex, does: c.does, side: c.side, trust: edge ? 'Going' : trustWord(trust), why: (r?.missed && r.for !== 'silence' ? DID_NOT_COME : r?.how === 'word' ? `you gave ${w.him} your word` : r && WHY[a.who]?.[r.how]) || c.why,
      says: due ? fill(a.says || due.says[0], w) : t('says'), wants: t('wants'), gives: t('gives'), loses: t('loses'), hours: a.hours, evenings: !!a.evenings, day: a.day || null, date: a.date || '', odds: a.odds || null, thing: due ? null : what || null,
      due: !!due, going: edge ? (a.going || M.morning.last_time[a.who]) : null, goes: edge && GOES[a.step]?.line ? { line: GOES[a.step].line, no: !!GOES[a.step].no } : null, reaches: a.reaches || null, out, texts: { good: s.good && fill(s.good, w), flat: s.flat && fill(s.flat, w), missed: s.missed && fill(s.missed, w), ...(due ? { kept: fill(due.kept, w), later: fill(due.later, w), broken: fill(due.broken, w) } : {}) },
    };
  }
  /** Who of the first fortnight comes back, and with which step (data/matters/december.json, `returns`). */
  function back() {
    const R = M.returns, how = (p) => result(0, p).how, rank = (p) => R.answers.indexOf(how(p)) * 10 + R.people.indexOf(p), all = [...R.people].sort((a, b) => rank(a) - rank(b));
    return (fell() ? all.filter((p) => M.cast[p].side === 'home') : all.slice(0, 2)).map((p) => {
      const step = M.fortnights.vote.asks.find((x) => x.who === p).step, to = D.stepOf(p, step)[how(p)].to;
      return how(p) === 'word' ? { who: p, step, due: true, ...R.due[step] } : { step: to, ...R.asks[to], ...(how(p) === 'no' && AFTER_NO[to] ? { says: D.stepOf(p, to).says[AFTER_NO[to]] } : {}), ...(fell() ? M.fortnights.campaign.instead?.[to] || {} : {}) };
    });
  }
  const dealt = [null, null];
  const cards = (half) => (dealt[half] ||= (half ? [...F(1).asks, ...back()] : F(0).asks).map((a) => askOf(a, half)));
  const said = (half) => slot.desks[half].said;
  const YES = { yes: 1, keep: 1 };

  // ---- the hours: who said yes to first is who you come to
  /** Goes through the yeses in the order they were given: who is kept, who is not, and why. */
  function book(half, extra = null) {
    const d = slot.desks[half], all = cards(half), at = (who) => all.find((p) => p.who === who), open = F(half).open;
    const order = [...d.order.filter((who) => YES[d.said[who]]), ...(extra ? [extra] : [])];
    let used = all.filter((p) => ['no', 'later', 'break'].includes(d.said[p.who])).length, asked = used;
    const day = {}, thing = {}, out = {};
    for (const who of order) {
      const p = at(who); if (!p) continue;
      const hours = p.evenings ? 0 : p.hours; asked += hours;
      if (p.day && day[p.date]) out[who] = { by: day[p.date], for: 'day' };
      else if (p.thing && thing[p.thing]) out[who] = { by: thing[p.thing], for: 'thing' };
      else if (used + hours > open) out[who] = { for: 'hours', over: used + hours - open };
      else { used += hours; if (p.day) day[p.date] = who; if (p.thing) thing[p.thing] = who; out[who] = { kept: true }; }
    }
    return { out, used, asked, open };
  }
  const thingName = (id) => D.things[id].name;
  const poss = (s) => `${s}’s`;
  /** The diary's own line about it: four short lines on the page, so the card says the rest. */
  function overLine(half) {
    const b = book(half), all = cards(half);
    const out = Object.entries(b.out).filter(([, r]) => !r.kept), calls = out.map(([who]) => all.find((x) => x.who === who).call);
    if (out.length > 1) return `${out.some(([, r]) => r.for !== 'day' && r.for !== 'thing') ? 'Too much given' : 'Given twice'}: ${calls.slice(0, -1).join(', ')} and ${calls.at(-1)} go without.`;
    return out.map(([who, r]) => { const p = all.find((x) => x.who === who);
      return `${r.for === 'day' ? `${p.date} twice` : r.for === 'thing' ? `${cap(thingName(p.thing).replace(/ over .*/, ''))} twice` : `${r.over} hours too many`}: ${p.call} goes without.`; })[0] || null;
  }
  /** What the card says before you tap yes, when somebody is in the way. */
  function overOf(half, p) {
    const r = book(half, p.who).out[p.who], by = r.by && cards(half).find((x) => x.who === r.by).call;
    return r.kept ? null : r.for === 'day' ? `${by} has your ${p.date}. Say yes here too, and it is ${p.call} you do not come to.` : r.for === 'thing' ? `${by} has ${thingName(p.thing)}. Say yes here too, and it is ${p.call} who does not get it.` : `That is ${r.over} hours more than people can have. Say yes, and it is ${p.call} you do not come to.`;
  }
  /** Who pays for a yes: whoever wants the same day or the same thing and is still waiting, or home. */
  function paysOf(half, p, i) {
    if (!p.evenings) for (const q of cards(half)) if (q !== p && !['no', 'later', 'break'].includes(said(half)[q.who]) && ((p.day && q.day && p.date === q.date) || (p.thing && p.thing === q.thing))) return { who: q.call, line: q.loses };
    return { who: 'Home', line: M.home.loses[half * F(0).asks.length + i] };   // a line for every chair of both desks: none is read twice
  }

  // ---- what came of it
  /** result(half, who) → { how: yes|word|no|left|keep|later|break, missed, by, good }. A yes that you did not turn up for counts as left. */
  function result(half, who) {
    const how = said(half)[who], p = cards(half).find((x) => x.who === who);
    if (!p) return { how: 'left' };
    if (!how) return { how: p.due ? 'break' : 'left', silent: true };
    if (!YES[how]) return { how };
    const r = book(half).out[who];
    if (!r?.kept) return { how: p.due ? 'break' : 'left', missed: true, ...r };
    if (p.evenings && !(cast ? cast.record.rang : slot.log.some((e) => e[0] === 'm' && e[2] !== 'reach'))) return slot.log.length || cast ? { how: 'left', missed: true, for: 'silence' } : { how };
    return { how, good: p.odds ? roll(p.key).chance(CHANCE[p.odds]) : null };
  }
  function deedOf(half, p) {
    const r = result(half, p.who), call = (who) => cards(half).find((x) => x.who === who).call, row = (line, because, then) => ({ who: p.who, name: p.name, line, because: because || null, then: then || null, more: null });
    if (r.missed) {
      const why = r.for === 'day' ? `because ${call(r.by)} had your ${p.day}.` : r.for === 'thing' ? `because ${call(r.by)} had it first.` : r.for === 'hours' ? 'because there were no hours left.' : '';
      if (p.due) return row(p.texts.broken, cap(why.replace(/^because /, '')));
      if (r.for === 'thing') return row(D.things[p.thing].both, null);
      return row(why ? (p.texts.missed || p.out('left').did).replace(/\.$/, ',') : p.out('left').did, why);
    }
    if (p.due) return row(p.texts[{ keep: 'kept', later: 'later', break: 'broken' }[r.how]], null);
    const o = p.out(r.how), day = r.good === true ? p.texts.good : r.good === false ? p.texts.flat : null;
    if (o.because) return row(`${o.did},`, `because ${dot(o.because)}`, day);
    return row(day ? `${day} ${o.did}` : o.did, null);
  }
  /** Somebody or something that is gone for good, the worst first. */
  function losses(half) {
    const L = M.morning.losses;
    if (!half) return fell() ? [{ id: 'committee', label: save.you.posts[0], ...L.committee }] : [];
    const LABEL = { parsons: 'President, Saint John P.C. Association', burry: 'Constituency office, Saint John', ernst: 'Mr. Alden Ernst, M.P.' };
    return ['parsons', 'burry', 'ernst'].map((who) => cards(1).find((p) => p.who === who)).filter((p) => p?.going && GOES[p.key]?.[result(1, p.who).how]).map((p) => ({ id: p.who, who: p.who, name: p.name, label: LABEL[p.who], ...L[p.who] }));
  }
  /** The two bets of a fortnight, settled. */
  function bets(half) {
    const how = (who) => result(half, who).how, here = (who) => cards(half).some((p) => p.who === who);
    const TRUE = {
      'rival gains': () => ({ yes: -4, word: 1, no: 3, left: 7 }[how('zinck')] + { yes: -3, word: 0, no: 1, left: 5 }[how('burry')]) > 0,
      vote: () => !fell(), 'person stays': () => losses(1).some((l) => l.id === 'parsons'), 'file strong': () => here('vail') && how('vail') === 'yes', 'press strong': () => how('dykeman') === 'yes',
    };
    return F(half).folders.map((f) => { const right = !!TRUE[f.bet.kind](); return { aide: f.aide, right, line: right ? f.bet.right : f.bet.wrong }; });
  }
  /** How often an aide has been right by the morning of this half. */
  const tally = (aide, half) => { const [r, n] = RECORD[aide]; let right = r; for (let h = 0; h < half; h++) if (bets(h).find((b) => b.aide === aide).right) right++; return [right, n + half]; };

  // ---- the shape `sheet`
  const hoursWord = (p) => (p.evenings ? `${p.hours} hours of evenings` : `${p.hours} hours`);
  function person(half, p, i) {
    const how = said(half)[p.who] || null;
    return {
      id: p.id, who: p.who, name: p.name, sex: p.sex, does: p.does, trust: p.trust, why: p.why, says: p.says, wants: dot(p.wants), gives: dot(p.gives), pays: paysOf(half, p, i), hours: hoursWord(p), day: p.date || null, odds: p.odds, side: p.side, marked: !!p.odds,
      owed: p.due ? `You gave ${p.w.him} your word before the vote. ${p.w.He} has picked the day.` : null, reaches: p.reaches ? { name: M.members.armstrong.name, line: p.reaches[0].line } : null, going: p.going, goes: p.goes, answered: how === 'left' ? 'leave' : how, over: how ? null : overOf(half, p),
      word: p.evenings ? 'nothing now. He phones the five himself, and he will want you at the next one' : fill(FALLS_DUE[half], p.w),
    };
  }
  function desk() {
    const half = slot.half, d = slot.desks[half], f = F(half), all = cards(half), b = book(half);
    const lines = [...all.filter((p) => YES[d.said[p.who]]).map((p) => ({ id: p.id, label: p.call, hours: p.evenings ? 'evenings' : String(p.hours) })), ...Object.entries(d.claims).map(([k, h]) => ({ id: `claim:${k}`, label: claimOf(half, d.folder, k)?.[1] || k, hours: String(h) }))];
    const planned = b.asked + Object.values(d.claims).reduce((n, h) => n + h, 0);
    // the seat is his until the country has voted: with an election called, its plate is loose, and says for how long
    const weeks = Math.round((Date.parse(save.polling) - Date.parse(f.from)) / 6048e5);
    const plates = [{ label: `Member for ${save.you.riding}`, weeksLeft: half && fell() ? weeks : null, gap: null }, ...save.you.posts.map((label) => ({ label, weeksLeft: null, gap: half && fell() ? 'It went with the House' : null }))];
    return {
      you: { name: save.you.name, office: save.you.office, room: save.you.room }, when: { line: half ? '17 to 30 December 1979' : '3 to 16 December 1979', from: longDate(f.from) },
      notice: { line: half && fell() ? f.notice.line.replace(/^There is an election\./, `There is an election on ${base.polling_day}.`) : f.notice.line, day: half && !fell() ? null : fill(f.notice.day, base), kind: half ? 'question' : 'vote', id: null, lines: f.notice.lines, ask: half ? { id: 'ask:parsons', label: 'See what Mrs. Parsons wants' } : { id: 'ask:macisaac', label: 'See what Mr. MacIsaac wants' } },
      next: null, quiet: null, six: all.map((p, i) => person(half, p, i)),
      shadow: { who: 'smeltzer', name: M.rival.name, line: M.rival.wants, move: f.shadow.move, day: f.shadow.day },
      diary: { open: 224, planned: Math.min(224, planned), evenings: works() && !half ? 'Evenings on the telephone come out of home, and not out of these hours.' : null, tired: null, over: overLine(half), lines },
      folders: f.folders.map((x) => folder(half, x)), plates, owed: owed(half), news: { paper: 'The Telegraph-Journal', line: half ? headline(0) : 'Budget on Tuesday; both sides count, and count again' }, phone: slipsLabel(half),
    };
  }
  const claimOf = (half, aide, k) => CLAIMS[keyOf(half)][aide]?.find((c) => c[0] === k);
  function folder(half, x) {
    const all = cards(half), has = (who) => all.some((p) => p.who === who), a = M.aides[x.aide], [right, of] = tally(x.aide, half);
    const yes = [...new Set(x.yes.map((who) => (has(who) ? who : x.if_absent?.[who])).filter((who) => who && has(who)))], no = x.no.filter((who) => has(who) && !yes.includes(who) && !all.find((p) => p.who === who).due);
    return { id: x.aide, aide: a.name, says: x.says, hours: CLAIMS[keyOf(half)][x.aide].map(([claim, label, hours]) => ({ claim, label, hours })), yes: yes.map((w) => `ask:${w}`), no: no.map((w) => `ask:${w}`), up: x.up, down: x.down, bet: x.bet.line, right, of, taken: slot.desks[half].folder === x.aide };
  }
  /** What you owe: the promises of the count, and your word. */
  function owed(half) {
    if (!half) return [];
    return [...debts().map((s) => cap(s.replace(/^You owe |\.$/g, ''))), ...cards(1).filter((p) => p.due && !said(1)[p.who]).map((p) => `${p.call} holds your word, for ${p.date}`)];
  }
  /** The pink slips: whoever rang, and wants nothing more of you this fortnight. */
  function slips(half) {
    if (!half) return M.fortnights.vote.slips.map((s) => s.line);
    const line = (who, how) => { const x = M.slips[who]; return (fell() && x.fell?.[how]) || x[how]; };
    const here = new Set(cards(1).map((p) => p.who)), out = ['macisaac', 'ernst', 'burry', 'zinck'].filter((p) => !here.has(p)).map((p) => line(p, result(0, p).how));
    if (fell()) out.push(M.slips.vail.fell);
    return out.filter(Boolean);
  }
  const slipsLabel = (half) => { const n = slips(half).length; return `${cap(num(n))} ${n === 1 ? 'call' : 'calls'}`; };

  // ---- the shape `morning`
  const score = (r) => { const s = `${Math.max(r.y, r.n)} to ${Math.min(r.y, r.n)}`; return r.y === r.n ? `on a tie, ${s}` : s; };
  /** What the count has cost, in the words of the page under the bells. */
  const debts = () => vote().first.owe.filter((t) => t.startsWith('You owe ') && !t.includes('nobody'));
  const memberOf = (id) => { const name = save.house.who[id]?.name; return Object.values({ ...M.members, ...M.ours }).find((m) => m.name === name) || { call: `${save.house.who[id]?.gender === 'f' ? 'Mrs.' : 'Mr.'} ${String(name).split(' ').pop()}`, sex: save.house.who[id]?.gender, offer: {} }; };
  const headline = (half) => { const N = M.morning.news, g = { ...base, tally: score(vote().record.res) }; return half === 0 ? fill(fell() ? N.falls : N.stands, g) : !fell() && cards(1).some((p) => p.key === 'warm_room') && result(1, 'burry').how === 'yes' ? N.warm_room : fell() ? N.campaign : N.quiet; };
  /** What he had to do with it, in one or two lines. The page under the bells has said the odds and who was nearest. */
  function voteLines() {
    const V = M.morning.vote[fell() ? 'falls' : 'stands'], r = vote().record, by = (x) => r.side * (x.y - x.n), better = by(r.res) > by(r.without);
    const who = r.moved.map((id) => memberOf(id).call), pick = (a, k) => a[roll('line', k).int(0, a.length - 1)];
    const g = { ...base, tally: score(r.res), without: score(r.without), by: num(Math.abs(r.res.y - r.res.n)), member: who[0] };
    // a line is said only where it is true: one that names somebody needs somebody who moved, one that says it helped needs a better count
    const names = (l) => l.includes('{member}'), ok = (l) => (names(l) ? who.length === 1 : true);
    const line = r.vote ? V.your_vote : r.changed ? pick([...V.changed.filter(ok), ...(V.changed.some(ok) ? [] : [`Without you it ${fell() ? 'stood' : 'fell'}, {without}. You did that.`])], 'changed') : !r.rang ? V.idle
      : (better && [V.same[0], V.same[1]].find((l, i) => ok(l) && (i || roll('line', 'same').chance(0.5)))) || (fell() ? V.same[1] : 'Without you it was {without}, and it still stood.');
    const seat = r.how === 'against' ? 'Your own side will remember that vote for years.' : r.how !== 'away' ? null : slot.log.some((e) => e[0] === 'c' && e[1] === 'home') ? M.kerr.last_call.yes : 'You were in the corridor when your name was called.';
    return { result: dot(fill(V.result, g)), changed: r.changed || r.vote, without: fill(line, g), yourVote: seat };
  }
  /** The first line whose conditions are true. */
  function story(half) {
    const you = () => { const r = vote().record; return r.how !== 'side' ? r.how : r.changed || r.vote ? 'turned' : r.rang ? 'worked' : 'idle'; };
    const is = (k, v) => (k === 'vote' ? v === (fell() ? 'falls' : 'stands') : k === 'you' ? v === you() : v === 'gone' ? losses(half).some((x) => x.who === k) : cards(half).some((p) => p.who === k) && [].concat(v).includes({ keep: 'yes', break: 'left', later: 'no' }[result(half, k).how] || result(half, k).how));
    return fill(M.morning.stories[keyOf(half)].find((s) => Object.entries(s.when).every(([k, v]) => is(k, v))).says, base);
  }
  /** The days that nobody had asked for: what was pencilled for them still happens. */
  function rest(half) {
    const d = slot.desks[half], R = REST[keyOf(half)], x = d.folder && R[d.folder];
    return x && d.claims[x.claim] ? x[fell() ? 'falls' : 'stands'] : R.none;
  }
  function morning() {
    const half = slot.half, gone = losses(half), l = gone[0] || null, weight = { left: 0, break: 0, yes: 1, keep: 1, word: 2, later: 2, no: 3 };
    // what is lost first, a no last. The page has five lines: of six people the last is Mrs. Parsons, whose cards are counted in its first line
    const told = half && !l?.who && cards(half).length > 5 ? 'parsons' : null, at = (p) => (gone.some((x) => x.who === p.who) ? -1 : p.who === told ? 9 : weight[result(half, p.who).how]);
    const did = cards(half).filter((p) => p.who !== l?.who).sort((a, b) => at(a) - at(b)).map((p) => { const lost = gone.find((x) => x.who === p.who); return { ...deedOf(half, p), more: lost ? `${lost.line} The way back: ${lost.back}` : null }; });
    const all = bets(half), b = all.find((x) => x.aide === slot.desks[half].folder) || all[half ? 0 : 1], [right, of] = tally(b.aide, half + 1);
    const cardsLine = half ? M.morning.association[result(1, 'parsons').how] : null;
    return {
      when: { line: half ? 'Monday 31 December 1979' : 'Monday 17 December 1979' }, story: story(half), rest: rest(half), first: half ? { result: cardsLine, owe: null } : { ...voteLines(), owe: debts().join(' ') || null },
      did, loss: l && { label: l.label, who: l.who || null, name: l.name || null, line: `${l.line} ${l.because}` }, back: l && { line: l.back },
      bet: { aide: M.aides[b.aide].name, right: b.right, line: b.line, told: true, of: `${right} of ${of}` }, news: { paper: 'The Telegraph-Journal', line: headline(half) },
    };
  }

  // ---- what the player does
  const forget = () => { dealt[1] = null; };
  function say(who, how) {
    const d = slot.desks[slot.half];
    d.order = d.order.filter((x) => x !== who);
    if (how) { d.said[who] = how; if (YES[how]) d.order.push(who); } else delete d.said[who];
  }
  const whoOf = (id) => String(id).replace(/^ask:/, '');
  const game = {
    desk,
    answer(id, how) { if (how === 'word' && Object.entries(slot.desks[slot.half].said).some(([w, h]) => h === 'word' && w !== whoOf(id))) return; say(whoOf(id), how === 'leave' ? 'left' : how); changed(); },
    settleWord(id, how) { say(whoOf(id), how); changed(); },
    takeFolder(id) {
      const f = folder(slot.half, F(slot.half).folders.find((x) => x.aide === id)), d = slot.desks[slot.half];
      d.said = {}; d.order = []; d.folder = id; d.claims = Object.fromEntries(f.hours.map((h) => [h.claim, h.hours]));
      for (const x of f.yes) say(whoOf(x), cards(slot.half).find((p) => p.id === x).due ? 'keep' : 'yes');
      for (const x of f.no) say(whoOf(x), 'no');
      changed();
    },
    clearDiary() { slot.desks[slot.half] = blank(); changed(); },
    setClaim(claim, hours) { const d = slot.desks[slot.half]; if (hours) d.claims[claim] = hours; else delete d.claims[claim]; changed(); },
    /** The fortnight ends: in the first one the count comes in its middle, in the second there is only the morning. */
    endFortnight() { slot.at = slot.half ? 'morning' : 'count'; night = null; cast = null; changed(); return { at: slot.at }; },
  };
  return {
    slot, game, count, vote, morning, slips: () => slips(slot.half), cards, result, losses, bets, story, reachOf,
    /** Three evenings and the bells are over: it is the morning after. */
    counted() { slot.at = 'morning'; forget(); changed(); },
    /** To the desk of the second fortnight. */
    next() { slot.half = 1; slot.at = 'desk'; forget(); changed(); },
    voteId: save.house.vote.id,
  };
}
