// One sentence splitter for the whole game (engine/util.js sentences): abbreviations, initials, quotations and
// all-caps dateline leads never cut a sentence short, so every sentence the forum quotes back is a whole one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sentences, quotableSentences, stripLead, aOrAn, lowerOpen } from '../../engine/util.js';
import { sigBio } from '../../engine/backstory.js';
import { getWorld, game } from '../engine/_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { quotesOf, deskAdvice, composeColumn, situation } from '../../engine/copydesk.js';
import { gossipLine } from '../../engine/newsdesk.js';
import { pieceHeadline } from '../../engine/writing.js';

const RELEASE = `SAULT STE. MARIE, Ont. — The member for St. John's East today called on Algoma Steel and the federal government to keep the Sault Ste. Marie rolling mill open through the winter. Mr. J. R. Kelly, president of Local 2251, said "We were told in May that the mill was safe. It is not." Four hundred families in Sault Ste. Marie and the St. Marys River towns depend on the mill. Ottawa must put a loan guarantee on the table before Christmas, and the Minister of Industry should come to the Sault to say so.`;

test('the splitter keeps St., Ste., Mt., Mr., initials, quotations and dateline leads whole', () => {
  const s = sentences(RELEASE);
  assert.equal(s.length, 4, s.join(' | '));
  assert.match(s[0], /^SAULT STE\. MARIE, Ont\. — The member for St\. John's East .* rolling mill open through the winter\.$/);
  assert.match(s[1], /said "We were told in May that the mill was safe\. It is not\."$/);
  assert.equal(stripLead(s[0]).slice(0, 10), 'The member');
  assert.deepEqual(sentences('OTTAWA. The House sat late. Mt. Pearl voted.'), ['OTTAWA. The House sat late.', 'Mt. Pearl voted.']);
  assert.ok(quotableSentences(RELEASE).every((x) => !/^[A-Z ]{4,}/.test(x)), 'no dateline lead is quoted');
  assert.equal(aOrAn('union'), 'a'); assert.equal(aOrAn('hour'), 'an'); assert.equal(aOrAn('MP'), 'an'); assert.equal(aOrAn('oil'), 'an');
});

test('a player is quoted by what they said: not by a dateline with its date, a headline, a salutation or the lines around a release', () => {
  const said = 'The Lift Lock brings business to our marinas and our shops on George Street.', more = 'I asked the Minister to pay for the repairs before next season.';
  for (const lead of ['PETERBOROUGH, June 1979. ', 'PETERBOROUGH, Ont., 4 June 1979 — ', 'OTTAWA, June 4, 1979 - ', 'OTTAWA (June 4, 1979) -- ', 'Peterborough, Ontario, 4 June 1979: ', 'OTTAWA (CP) — ', 'SAULT STE. MARIE, Ont. — ']) {
    assert.deepEqual(quotableSentences(`${lead}${said} ${more}`), [said, more], lead);
    assert.equal(sentences(`${lead}${said} ${more}`).length, 2, `the dateline stays with its story: ${lead}`);
  }
  const release = ['Hollis asks Ottawa for the Lift Lock repairs', 'FOR IMMEDIATE RELEASE', `PETERBOROUGH, 4 June 1979 — ${said}`, '', more, '', '-30-', 'Contact: Louise Chan, office of Peg Hollis'].join('\n');
  assert.deepEqual(quotableSentences(release), [said, more], 'a release');
  assert.deepEqual(quotableSentences(`Hollis asks Ottawa for the Lift Lock repairs\n${said} ${more}`), [said, more], 'a headline right above the text');
  assert.deepEqual(quotableSentences(`Dear Minister,\n\n${said}\n\n${more}\n\nYours sincerely,\nPeg Hollis, MP`), [said, more], 'a letter');
  assert.deepEqual(quotableSentences(`Mr. Speaker, ${said.replace('The', 'the')} ${more}`)[1], more, 'a speech');
  // lines broken by hand in the middle of a sentence are one sentence, and a text with no stop in it is still quoted
  assert.equal(quotableSentences('The Lift Lock brings business to our marinas and our shops on George\nStreet. Nobody has answered our letters for nine years.')[0], said);
  assert.deepEqual(quotableSentences('we want the lock repaired before the season opens'), ['we want the lock repaired before the season opens']);
  // a date inside a sentence is no dateline
  for (const t of ['On Monday, June 4, 1979 — the day the House was sworn in — nobody spoke of it.', 'I will be back at his door in October 1979. He knows it.']) assert.equal(stripLead(t), t);
});

test('a line that goes into the middle of a sentence loses the capital it opens with, and no name in it does', () => {
  for (const [from, to] of [
    ["The DeBoer family's sponsorship is stuck", "the DeBoer family's sponsorship is stuck"], ['An angry letter from Liam Wright about your vote', 'an angry letter from Liam Wright about your vote'],
    ["Customs held Verne Wright's truck", "customs held Verne Wright's truck"], ['A word with Crosbie before the budget', 'a word with Crosbie before the budget'], ['Support the budget', 'support the budget'],
    ["Verne Wright's student loan has not come", "Verne Wright's student loan has not come"], ['Revenue Canada has reassessed Terry Wilson', 'Revenue Canada has reassessed Terry Wilson'], ['Farm Credit is calling the Wilson loan', 'Farm Credit is calling the Wilson loan'],
    ['CN wants to abandon the line to Alida', 'CN wants to abandon the line to Alida'], ['Quebec first', 'Quebec first'], ['A Canada Works grant for the arena', 'a Canada Works grant for the arena'], ['', '']]) assert.equal(lowerOpen(from), to);
});

test('a Sault Ste. Marie release from a St. John\'s MP is quoted in whole sentences, and the signature bio is intact', async () => {
  const world = await getWorld();
  const g = await newGame(world, { ...applyArchetype(world, 'pc_peterborough_teacher'), ridingId: 'NL-006', position: 'candidate', hometown: "St. John's" }, { seed: 11, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1 }, mockOptions: { desk: true } });
  g.noAutosave = true;
  const s = g.state;
  assert.equal(s.player.ridingId, 'NL-006');
  s.player.bioKit = `${s.player.name} is the member for St. John's East. Born in St. John's and raised in Mt. Pearl, ${s.player.name.split(' ')[0]} taught at St. Bonaventure's for twelve years. Mr. Crosbie once called the member "the best debater on the Avalon. Bar none." in a letter to the Evening Telegram.`;
  const bio = sigBio(s);
  assert.match(bio, /^Born in St\. John's and raised in Mt\. Pearl, .* taught at St\. Bonaventure's for twelve years\. Mr\. Crosbie once called the member "the best debater on the Avalon\. Bar none\." in a letter to the Evening Telegram\.$/, bio);
  const id = g.newDocument('press_release');
  await g.submitDocument(id, { text: RELEASE });
  await g.endWeek();
  const forum = Object.values(g.state.press.forum || {}).flat();
  const mine = forum.filter((x) => x.replyTo);
  assert.ok(mine.length >= 1, 'somebody answers the release');
  const quoted = [...mine.map((x) => x.replyTo), ...forum.flatMap((x) => [...String(x.text).matchAll(/"([^"]{12,})"/g)].map((m) => m[1])).filter((q) => /mill|Sault|St\. John|Algoma|loan|families/.test(q))];
  assert.ok(quoted.length >= 1);
  for (const q of quoted) {
    assert.ok(q.split(/\s+/).length >= 6, `a whole sentence: "${q}"`);
    assert.doesNotMatch(q, /\b(St|Ste|Mt|Mr)\.?$|^SAULT|^(Marie|John's|Pearl)\b/, `cut short: "${q}"`);
  }
});

test('a paper quotes the player\'s own words: what a release quotes of them, or what they say themselves, never somebody else\'s', () => {
  const state = { player: { name: 'Peg Hollis', position: 'mp', gender: 'f' } }, world = { npcs: {} };
  const of = (kind, text) => quotesOf(state, world, { kind, text });
  const release = 'Hollis asks for a meeting\n\nPETERBOROUGH, June 1979. The member for Peterborough has asked the minister to meet the workers of the plant.\n\n"A hundred and forty families are waiting to hear whether there is work after Labour Day," the member said. "They have heard rumours from everybody and a plain answer from nobody."\n\n"We will be glad to see the minister on our street this summer," said Mayor Cam Wasson.';
  assert.deepEqual(of('press_release', release), ['A hundred and forty families are waiting to hear whether there is work after Labour Day.', 'They have heard rumours from everybody and a plain answer from nobody.'], 'the member\'s lines, not the mayor\'s, and not the release about her');
  assert.deepEqual(of('press_release', 'I have asked the minister to meet the workers of the plant. They deserve a plain answer before Labour Day.'), ['I have asked the minister to meet the workers of the plant.', 'They deserve a plain answer before Labour Day.']);
  // in a speech or an article the quotation marks stand around other people's words
  const article = 'I met a mother of three on George Street last week. She told me, "I have stopped opening the envelopes from the bank because I know what they say." Nobody in Ottawa has an answer for her that fits on one page.';
  const got = of('op_ed', article);
  assert.deepEqual(got, ['I met a mother of three on George Street last week.', 'Nobody in Ottawa has an answer for her that fits on one page.']);
  for (const q of [...got, ...of('press_release', release)]) assert.doesNotMatch(q, /["“”]/);
});

test('the headline a paper gives a piece says what was done: one speaks out on a matter and up for a place', async () => {
  const g = await game({ seed: 5 }), world = g.world;
  const of = (doc, over = {}) => ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => pieceHeadline({ ...g.state, player: { ...g.state.player, name: 'Peg Hollis', ridingId: 'ON-061', ...over } }, world, { id, ...doc }));
  const on = of({ text: 'Unemployment in this riding is above nine per cent.' });
  assert.ok(new Set(on).size > 1);
  for (const h of on) assert.match(h, /^Hollis (speaks out on|presses Ottawa on|takes on) jobs and unemployment$/);
  for (const h of of({ text: 'The referendum will be won in the kitchens of the province.' })) assert.match(h, / on the Quebec referendum$/);
  // the matter is the one the piece names, never the one the aide suggested; and a title is better than a guess
  const brief = { issue: { id: 'mortgage_deductibility', title: 'Mortgage interest and property tax credit' } }, text = 'The Lift Lock brings business to our marinas.';
  for (const h of of({ brief, title: 'Hollis asks Ottawa for the Lift Lock repairs', text })) assert.equal(h, 'Hollis asks Ottawa for the Lift Lock repairs');
  for (const h of of({ brief, text })) assert.doesNotMatch(h, /mortgage/i);
  const riding = world.ridingById['ON-061'].name;
  for (const h of of({ brief: {} })) { assert.match(h, /^Hollis (speaks up for|makes the case for|stands up for) /); assert.ok(h.endsWith(riding)); }
  for (const h of of({ brief: {} }, { ridingDeferred: true })) assert.match(h, /the business of the week$/);
});

test('what a columnist says of a matter agrees with it, one or many, and of the polls with the figures', async () => {
  const g = await game({ seed: 7 }), w = g.world;
  await g.endWeek(); g.nextWeek();
  const s = g.state, voices = (w.voices || []).map((v) => ({ voice_id: v.voice_id, outlet: v.outlet })).filter((v) => w.outletById[v.outlet]);
  assert.ok(s.polls.published.length > 0);
  const all = () => { const S = situation(s, w); return ['boat_people', 'inflation_rates', 'referendum', 'unemployment', 'west_alienation'].flatMap((issueId) => voices.flatMap((v) => [0, 1, 2, 3].map((k) => composeColumn(s, w, v, { S, issueId, k }).join('\n')))); };
  const many = '(?:the Indochinese refugees|inflation and interest rates|jobs)';
  for (const t of all()) { assert.doesNotMatch(t, new RegExp(`(?:^|[.] |say |and )${many} (?:is|has|belongs|looks)\\b`, 'im'), t); assert.doesNotMatch(t, /The Polling average|the Polling average/, t); }
  // two parties level in the poll: nobody leads, and there is no gap
  s.polls.published.push({ ...s.polls.published.at(-1), national: { ...s.polls.published.at(-1).national, PC: 38.6, LIB: 38.8 } });
  for (const t of all()) assert.doesNotMatch(t, /gap of 0|by 0\b|lead of 0|government (?:leads|trails) and does not/, t);
});

test('a finished line is printed with one stop, wherever its quotation ends', async () => {
  const world = await getWorld();
  assert.equal(gossipLine('Overheard on the Hill shuttle bus: "Let them win twelve seats."'), 'Overheard on the Hill shuttle bus: "Let them win twelve seats."');
  assert.equal(gossipLine('A whip was asked for the count: he said "nearly"'), 'A whip was asked for the count: he said "nearly".');
  for (const x of world.templates.gossipFallbacks) for (const k of [0, 1, 2, 3]) { const t = gossipLine(typeof x === 'string' ? x : x.text, k); assert.doesNotMatch(t, /[.!?]["”][.!?]|\.\.|[?!]\./, t); assert.match(t, /[.!?]["”]?$/, t); }
});

test('the private word quotes the best line of a piece as part of its own sentence', async () => {
  const world = await getWorld();
  const g = await newGame(world, applyArchetype(world, 'pc_peterborough_teacher'), { seed: 3, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1 } });
  g.state.player.docs.d1 = { id: 'd1', kind: 'press_release', week: g.state.week, status: 'applied', title: '', text: 'PETERBOROUGH, June 1979. The Lift Lock brings business to our marinas and our shops on George Street. Nobody has answered our letters for nine years.', brief: {}, result: { band: 'success', Q: 0.8 } };
  const said = deskAdvice(g.state, world);
  assert.match(said, /"The Lift Lock brings business to our marinas and our shops on George Street" is the kind of line people repeat/, said);
});
