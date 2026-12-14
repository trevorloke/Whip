// One sentence splitter for the whole game (engine/util.js sentences): abbreviations, initials, quotations and
// all-caps dateline leads never cut a sentence short, so every sentence the forum quotes back is a whole one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sentences, quotableSentences, stripLead, aOrAn } from '../../engine/util.js';
import { sigBio } from '../../engine/backstory.js';
import { getWorld } from '../engine/_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';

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
