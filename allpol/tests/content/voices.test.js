// The stock lines (batch S3): what somebody says when his matter has no line of its own, in eight manners.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load, fill, count, wordsFor } from '../../tools/content/matters-sheet.mjs';

const { voices, december: M, matters } = load();
const MANNERS = ['dry', 'blunt', 'warm', 'formal', 'sly', 'tired', 'funny', 'preaching'];
const CLAIMS = ['house', 'caucus', 'association', 'press', 'file', 'riding'];
const BRACES = ['He', 'he', 'him', 'his', 'His', 'himself', 'Name', 'day', 'Day', 'rival', 'riding', 'town', 'paper', 'friend', 'member', 'place', 'other', 'without', 'end', 'thing'];
const REST = { ...M.fill, day: 'Thursday', Day: 'Thursday', member: 'Mr. Truax', place: 'Welland', other: 'Mr. Kerr', without: '134 to 135', end: 'the bill is lost by two', thing: 'the wharf' };
const all = Object.entries(voices).flatMap(([k, v]) => v.lines.map((l) => ({ k, by: v.by, ...l })));

// What batch G3 writes into this file, so that the list is in one place. A situation that is there already is not on it.
const STILL_TO_COME = ['notice.nomination', 'notice.report', 'notice.supper', 'notice.poll', 'notice.nothing', 'bet.vote', 'bet.rival', 'bet.stays', 'bet.file', 'bet.press', 'bet.reelection', 'story.house', 'story.riding', 'story.loss', 'story.quiet', 'next.step', 'count.promise_with', 'count.promise_hold', 'count.fetch_yes', 'count.fetch_no', 'count.pair', 'word.later'];

test('every situation has a line in each of the eight manners, and says when it is used', () => {
  assert.ok(Object.keys(voices).length >= 40);
  for (const [k, v] of Object.entries(voices)) {
    assert.ok(v.about, k); assert.ok(['person', 'page'].includes(v.by), `${k}: spoken by a person, or told on the page`);
    assert.deepEqual([...new Set(v.lines.map((l) => l.manner))].sort(), [...MANNERS].sort(), k);
  }
  for (const l of all) if (l.claim) assert.ok(CLAIMS.includes(l.claim), `${l.k}: ${l.claim}`);
  for (const k of STILL_TO_COME) assert.ok(!voices[k], `${k} is written: take it off the list`);
});

test('spoken lines are sixteen words at most, told lines twenty-five, and every brace is known', () => {
  for (const sex of ['m', 'f']) for (const l of all) {
    const t = fill(l.says, { ...REST, ...wordsFor(sex, sex === 'f' ? 'Mrs. Lunn' : 'Mr. Lunn') });
    assert.doesNotMatch(t, /[{}]/, `${l.k}: ${t}`);
    assert.ok(count(t) <= (l.by === 'person' ? 16 : 25), `${l.k}, ${count(t)} words: ${t}`);
    assert.match(t, /[.?!]"?$/, `${l.k}: ${t}`);
    assert.doesNotMatch(t, /[‘’“”]|…|  /, `${l.k}: ${t}`);
  }
  for (const l of all) for (const [, b] of l.says.matchAll(/\{(\w+)\}/g)) assert.ok(BRACES.includes(b), `${l.k}: {${b}}`);
});

test('a line can be anybody\'s: he and she stand in braces, and nobody\'s wife or husband is taken for granted', () => {
  // a proverb, and people of whom it is said who they are
  const OWN = ['he who refuses at once', "{member}'s father", 'My sister', 'My mother', 'a mule', 'The secretary'];
  for (const l of all) if (!OWN.some((x) => l.says.includes(x))) {
    assert.doesNotMatch(l.says, /(?<!\{)\b(he|him|his|He|His|she|her|She|Her|himself|herself)\b(?!\})/, `${l.k}, ${l.manner}: ${l.says}`);
    assert.doesNotMatch(l.says, /\b(wife|husband)\b/, `${l.k}, ${l.manner}: ${l.says}`);
  }
});

test('no line is said twice, here or in a matter, and no opening is a habit', () => {
  const texts = all.map((l) => l.says);
  assert.equal(new Set(texts).size, texts.length, `twice: ${texts.filter((x, i) => texts.indexOf(x) !== i)}`);
  const own = new Set(matters.flatMap((m) => m.steps.flatMap((s) => s.says)));
  for (const t of texts) assert.ok(!own.has(t), t);
  // within one situation no two lines begin alike, but for "Last time I ask", which is the sign that everybody knows
  for (const [k, v] of Object.entries(voices)) {
    const two = v.lines.map((l) => l.says.replace(/^(\{Name\}|\{He\} and \{member\}|\{He\}|\{other\}|\{rival\}|If nothing changes, \{end\}\.|Last time I ask\.)\s*/, '').toLowerCase().split(/\s+/).slice(0, 2).join(' '));
    const n = {}; for (const x of two) n[x] = (n[x] || 0) + 1;
    for (const [x, c] of Object.entries(n)) assert.ok(c <= 2, `${k}: ${c} lines begin "${x}"`);
  }
  for (const l of voices['last_time'].lines) assert.match(l.says, /^Last time I ask\./);
});

test('nobody praises the player for nothing, and no line speaks of a game', () => {
  for (const l of all) assert.doesNotMatch(l.says, /\b(great leader|proud of you|a true |well done, you|player|click|score|points|button|alternate|timeline)\b/i, `${l.k}: ${l.says}`);
});

test('a line about a member is about an invented one: a real member has no sister, no late supper and no riding that would not forgive him here', () => {
  assert.match(JSON.parse(readFileSync(new URL('../../data/voices.json', import.meta.url), 'utf8')).about, /invented/);
  for (const [k, v] of Object.entries(voices)) if (/^(count|refuse|reach|bells)/.test(k) && v.lines.some((l) => v.by === 'person' || l.says.includes('{member}'))) assert.equal(v.only, 'invented', k);
});

test('a stock line comes in any month, and to somebody who is no member: it takes neither the winter nor a seat for granted', () => {
  for (const l of all) {
    if (!/^reach/.test(l.k)) assert.doesNotMatch(l.says, /\b(snow\w*|sleet|ice|plough\w*|winter|spring|summer|the fall|furnace|scarf|mitts?|Christmas)\b/i, `${l.k}, ${l.manner}: ${l.says}`);
    // the bells, the count, the folders and a steady name are for a member; what follows an answer is for all eleven positions
    if (/^(word|day|gone|back|answer|last_time|quiet)/.test(l.k)) assert.doesNotMatch(l.says, /\ba member('s)?\b|\byour seat\b/, `${l.k}, ${l.manner}: ${l.says}`);
  }
  assert.doesNotMatch(voices.reach.lines.map((l) => l.says).join(' '), /since the fall/);
});
