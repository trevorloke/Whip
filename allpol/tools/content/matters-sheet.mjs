// The printed sheet (batch S3): every line of data/matters and data/voices.json with its braces filled, so that a second
// reader can read it aloud. It prints what the player reads, in the order that he reads it, and nothing else.
//   node tools/content/matters-sheet.mjs                 the two December fortnights, every branch
//   node tools/content/matters-sheet.mjs matters [m|f]   every step of every matter, for a man or for a woman
//   node tools/content/matters-sheet.mjs voices          the stock lines
//   node tools/content/matters-sheet.mjs words           how many words a player reads in each fortnight
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA = new URL('../../data/', import.meta.url);
const read = (f) => JSON.parse(readFileSync(new URL(f, DATA), 'utf8'));

/** Everything the two tests and this sheet read, in one piece. */
export function load() {
  const index = read('matters/index.json');
  const matters = index.files.flatMap((f) => read(`matters/${f}`).map((m) => ({ ...m, file: f })));
  return { index, matters, byId: Object.fromEntries(matters.map((m) => [m.id, m])), things: read(`matters/${index.things}`).things, december: read(`matters/${index.december}`), voices: read('voices.json').situations };
}

/** The small words for a person. call: how the player speaks of him ("Mr. Ernst", "Evelyn"). */
export function wordsFor(sex, call) {
  const f = sex === 'f';
  return { He: f ? 'She' : 'He', he: f ? 'she' : 'he', him: f ? 'her' : 'him', his: f ? 'her' : 'his', His: f ? 'Her' : 'His', himself: f ? 'herself' : 'himself', Name: call };
}
/** Fill the braces. What has no filling stays as it is, so that a test can find it. */
export const fill = (s, w) => String(s).replace(/\{(\w+)\}/g, (m, k) => w[k] ?? m);
export const count = (s) => String(s).split(/\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x)).length;
/** What happened, as one sentence: did, and because when there is one. */
export const outcome = (a, w) => fill(a.because ? `${a.did}, because ${a.because}.` : a.did, w);
export const ANSWERS = ['yes', 'word', 'no', 'left'];
const LABEL = { yes: 'Yes', word: 'My word', no: 'No, to {his} face', left: 'Leave it' };

/** One ask of December: the matter's step, with the words that fit the day laid over it. */
export function decemberAsk(D, key, a) {
  const c = D.december.cast[a.who], m = D.byId[c.matter], s = m.steps.find((x) => x.id === a.step);
  const w = { ...D.december.fill, ...wordsFor(c.sex, c.call), day: a.day || 'Friday', Day: a.day || 'Friday' };
  const t = (k) => fill(a[k] || (Array.isArray(s[k]) ? s[k][0] : s[k]), w);
  const how = Object.fromEntries(ANSWERS.map((k) => [k, outcome(a[k] || s[k], w)]));
  return { key, id: a.who, name: c.name, does: c.does, trust: c.trust, why: c.why, side: c.side, day: a.day, date: a.date, hours: a.hours, thing: a.thing === undefined ? s.thing : a.thing, last: !!a.last, step: s.id, says: t('says'), wants: t('wants'), gives: t('gives'), loses: t('loses'), how, w, s, place: s.place, reaches: (a.reaches || []).map((r) => ({ ...r })) };
}
/** Who comes back in the second fortnight after these answers: {who: yes | word | no | left}. */
export function comesBack(D, answers, fell = false) {
  const R = D.december.returns;
  const rank = (p) => R.answers.indexOf(answers[p]) * 10 + R.people.indexOf(p);
  const all = [...R.people].sort((a, b) => rank(a) - rank(b));
  const mine = fell ? all.filter((p) => D.december.cast[p].side === 'home') : all.slice(0, 2);
  return mine.map((p) => {
    const c = D.december.cast[p], first = D.december.fortnights.vote.asks.find((a) => a.who === p), a = answers[p], step = D.byId[c.matter].steps.find((s) => s.id === first.step);
    return a === 'word' ? { who: p, step: first.step, due: true, ...R.due[first.step] } : { step: step[a].to, ...R.asks[step[a].to], ...(fell ? D.december.fortnights.campaign.instead?.[step[a].to] || {} : {}) };
  });
}

const out = [];
const say = (s = '') => out.push(s);
function printAsk(D, a) {
  say(`  ${a.name}, ${a.does}. ${a.last ? 'Going' : a.trust}: ${a.why}.`);
  say(`    ${a.last ? '"Last time I ask." ' : ''}"${a.says}"`);
  say(`    ${a.w.He} wants ${a.wants}.`);
  say(`    You give ${a.gives}. ${a.hours} hours.${a.date ? ` ${a.date}.` : ''}`);
  say(`    [if somebody else gets the hours] ${a.loses}`);
  for (const r of a.reaches) say(`    [reaches ${r.member ? D.december.members[r.member].name : 'anybody else'}] ${r.line} / ${r.did}`);
  for (const k of ANSWERS) say(`    ${fill(LABEL[k], a.w).padEnd(18)} ${a.how[k]}`);
  if (a.s.day) for (const k of ['good', 'flat', 'missed']) say(`    [the day ${k}]`.padEnd(23) + fill(a.s[k], a.w));
}
function printDue(D, r) {
  const c = D.december.cast[r.who], s = D.byId[c.matter].steps.find((x) => x.id === r.step), w = { ...D.december.fill, ...wordsFor(c.sex, c.call), day: r.day, Day: r.day }, d = s.word.due;
  say(`  ${c.name} holds your word. ${r.date}, ${r.hours} hours.`);
  say(`    "${fill(r.says || d.says[0], w)}"`);
  say(`    ${w.He} wants ${fill(s.wants, w)}.`); say(`    You give ${fill(s.gives, w)}.`);
  for (const [k, l] of [['kept', 'Keep it'], ['later', 'Ask for another day'], ['broken', `Break it, to ${w.his} face`]]) say(`    ${l.padEnd(24)} ${fill(d[k], w)}`);
}
function printFortnight(D, key) {
  const F = D.december.fortnights[key], A = D.december.aides;
  say(''); say(`==== ${key.toUpperCase()}: ${F.from} to ${F.to}${F.when ? `, when the government ${F.when}` : ''} ====`);
  say(F.notice.line); say(fill(F.notice.day, { polling_day: '[polling day, from the engine]' })); for (const l of F.notice.lines) say(`  ${l}`);
  say(`  In the shadow: ${D.december.rival.name}. ${D.december.rival.wants} ${F.shadow.move}`);
  for (const s of F.slips || []) say(`  A telephone slip: ${s.line}`);
  say(`  ${F.open} hours are open.`); say('');
  for (const a of F.asks) { printAsk(D, decemberAsk(D, key, a)); say(''); }
  for (const f of F.folders) {
    say(`  ${A[f.aide].name}, ${A[f.aide].does}: "${f.says}"`);
    say(`    Goes up: ${f.up} Goes down: ${f.down}`);
    say(`    Bets: "${f.bet.line}"  / ${f.bet.right} / ${f.bet.wrong}`);
  }
}
function december(D) {
  const M = D.december;
  printFortnight(D, 'vote');
  say(''); say('---- THE NAMES ON THE CARD');
  const v = { member: 'Mr. Truax' };
  for (const [id, m] of Object.entries(M.members)) {
    say(`  ${m.name}, ${m.party}, ${m.place} (${id})`);
    for (const [k, x] of Object.entries(m)) if (x && typeof x === 'object' && !Array.isArray(x)) for (const [q, l] of Object.entries(x)) say(`    ${`${k} ${q}`.padEnd(14)} ${l}`); else if (typeof x === 'string' && !['name', 'call', 'sex', 'party', 'place', 'bar'].includes(k)) say(`    ${k.padEnd(14)} ${x}`);
  }
  say(''); say('---- YOUR OWN SIDE');
  for (const m of Object.values(M.ours)) say(`  ${m.name}: ${m.steady_yes} / ${m.steady_no} / ${m.with} / ${m.away}`);
  say(''); say('---- THE WHIP, AND MR. KERR');
  for (const k of ['short', 'level', 'ahead', 'go_home']) for (const l of M.whip[k]) say(`  ${k.padEnd(8)} ${l}`);
  for (const l of M.kerr.next) say(`  next     ${fill(l, v)}`);
  for (const k of ['says', 'offer', 'no', 'yes']) say(`  last call, ${k}: ${M.kerr.last_call[k]}`);
  say(''); say('---- THE MORNING AFTER THE VOTE');
  const g = { ...M.fill, ...wordsFor('f', 'Mrs. Armstrong'), tally: '136 to 135', without: '136 to 135', member: 'Mrs. Armstrong', offer: M.members.armstrong.offer.project, date: '10 March 1980', by: 'one', chance: 'one chance in four' };
  for (const k of ['stands', 'falls', 'nearest', 'owe', 'odds']) { const x = M.morning.vote[k]; for (const [q, l] of Object.entries(typeof x === 'string' ? { '': x } : x)) for (const z of [].concat(l)) say(`  ${`${k} ${Array.isArray(x) ? '' : q}`.padEnd(18)} ${fill(z, g)}`); }
  for (const k of ['vote', 'recess', 'campaign']) for (const s of M.morning.stories[k]) say(`  story, ${JSON.stringify(s.when)}: ${fill(s.says, g)}`);
  say(''); say('---- LAST TIME I ASK, AND WHOEVER GOES');
  for (const [k, l] of Object.entries(M.morning.last_time)) if (k !== 'about') say(`  ${M.cast[k].name}: ${l}`);
  for (const [k, l] of Object.entries(M.morning.losses)) if (k !== 'about') say(`  ${k}: ${l.line} | ${l.because} | ${l.back}`);
  for (const l of Object.values(M.morning.association)) say(`  the cards: ${l}`);
  for (const l of Object.values(M.morning.news)) say(`  the paper: ${fill(l, g)}`);
  for (const key of ['recess', 'campaign']) printFortnight(D, key);
  say(''); say('---- WHO COMES BACK, BY WHAT YOU TOLD THEM');
  for (const p of M.returns.people) for (const a of ANSWERS) {
    const c = M.cast[p], first = M.fortnights.vote.asks.find((x) => x.who === p), step = D.byId[c.matter].steps.find((s) => s.id === first.step);
    say(` you told ${c.name}: ${a}`);
    if (a === 'word') printDue(D, { who: p, step: first.step, ...M.returns.due[first.step] });
    else printAsk(D, decemberAsk(D, 'recess', { step: step[a].to, ...M.returns.asks[step[a].to] }));
  }
  say(''); say('---- THE PINK SLIPS');
  for (const [p, x] of Object.entries(M.slips)) if (p !== 'about') { for (const [k, l] of Object.entries(x)) if (typeof l === 'string') say(`  ${M.cast[p].name}, ${k}: ${l}`); else for (const [q, z] of Object.entries(l)) say(`  ${M.cast[p].name}, ${q}, and it fell: ${z}`); }
}
function matters(D, sex) {
  const call = sex === 'f' ? 'Mrs. Lunn' : 'Mr. Lunn', w = { ...D.december.fill, ...wordsFor(sex, call), day: 'Thursday', Day: 'Thursday' };
  for (const m of D.matters) {
    say(''); say(`==== ${m.id} (${m.claim}): ${m.who.does}, ${m.who.manner} ====`); say(`  Holds: ${fill(m.holds.says, w)}`);
    for (const s of m.steps) {
      w.day = w.Day = s.day ? s.day[0].toUpperCase() + s.day.slice(1) : 'Thursday';
      say(''); say(`  -- ${s.id} (${s.size}${s.day ? `, ${s.day}` : ''}, ${s.place}${s.thing ? `; ${D.things[s.thing].name}, for ${s.side}` : ''})`);
      for (const l of s.says) say(`    "${fill(l, w)}"`);
      say(`    ${w.He} wants ${fill(s.wants, w)}.`); say(`    You give ${fill(s.gives, w)}.`); say(`    [loses] ${fill(s.loses, w)}`);
      for (const k of ANSWERS) say(`    ${fill(LABEL[k], w).padEnd(18)} ${outcome(s[k], w)}  -> ${s[k].to || 'ends'}`);
      for (const k of ['good', 'flat', 'missed']) if (s[k]) say(`    [the day ${k}] ${fill(s[k], w)}`);
      if (s.word.due) { for (const l of s.word.due.says) say(`    [due] "${fill(l, w)}"`); for (const k of ['kept', 'later', 'broken']) say(`    [${k}] ${fill(s.word.due[k], w)}`); }
    }
    say(`  Echo: ${fill(m.echo.says, w)}`);
  }
  for (const t of Object.values(D.things)) say(`  [both told yes: ${t.name}] ${t.both}`);
}
function voices(D) {
  const w = { ...D.december.fill, ...wordsFor('m', 'Mr. Lunn'), day: 'Thursday', Day: 'Thursday', member: 'Mr. Truax', place: 'Welland', other: 'Mr. Kerr', without: '136 to 135', end: 'the bill is lost by two', thing: 'the wharf' };
  for (const [k, v] of Object.entries(D.voices)) { say(''); say(`== ${k}. ${v.about}`); for (const l of v.lines) say(`  ${l.manner.padEnd(10)} ${v.by === 'person' ? `"${fill(l.says, w)}"` : fill(l.says, w)}`); }
}

/** The words that a player reads in a fortnight if he opens every card, one name after another, and both folders. */
export function reading(D, key, answers = { burry: 'yes', ernst: 'yes', zinck: 'yes' }) {
  const M = D.december, F = M.fortnights[key], n = (...x) => x.flat().filter(Boolean).reduce((s, l) => s + count(l), 0);
  const asks = F.asks.map((a) => decemberAsk(D, key, a));
  if (key !== 'vote') for (const r of comesBack(D, answers, key === 'campaign')) if (!r.due) asks.push(decemberAsk(D, key, r));
  const desk = n(F.notice.line, F.notice.day, F.notice.lines, M.rival.name, M.rival.wants, F.shadow.move, (F.slips || []).map((s) => s.line), F.folders.map((f) => [f.says, f.up, f.down, f.bet.line])) + asks.reduce((s, a) => s + n(a.name, a.says), 0);
  const cards = asks.reduce((s, a) => s + n(a.does, a.trust, a.why, a.wants, a.gives, a.loses, a.date, a.reaches[0]?.line) + 14, 0);
  const night = key === 'vote' ? Object.values(M.members).slice(0, 5).reduce((s, m) => s + n(m.name, m.place, Object.values(m.ask), m.argue_yes, Object.values(m.promise_away)[0], m.heard, m.bells.away) + 60, 0) + n(M.whip.short[0], M.whip.level[0], M.whip.ahead[0], M.kerr.next, Object.values(M.kerr.last_call)) : 0;
  const morning = asks.reduce((s, a) => s + n(a.how.yes), 0) + (key === 'vote' ? n(M.morning.vote.stands.result, M.morning.vote.stands.changed[0], M.morning.vote.owe[0], M.morning.stories.vote[0].says) : n(M.morning.association.yes, M.morning.stories[key][0].says)) + n(F.folders[0].bet.right, M.morning.news.stands);
  return { desk, cards, night, morning, all: desk + cards + night + morning };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const D = load(), [what = 'december', sex = 'm'] = process.argv.slice(2);
  if (what === 'matters') matters(D, sex); else if (what === 'voices') voices(D);
  else if (what === 'words') for (const k of ['vote', 'recess', 'campaign']) say(`${k.padEnd(9)} ${JSON.stringify(reading(D, k))}`);
  else december(D);
  process.stdout.write(`${out.join('\n').trim()}\n`);
}
