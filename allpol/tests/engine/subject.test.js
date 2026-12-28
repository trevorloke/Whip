// What a piece of the player's is about is what its own words say (engine/applause.js issueInWords). The subject that
// the aide suggested for it says nothing: people write about what they like. So no paper puts a file under a story that
// the piece never spoke of, and no columnist takes a line about a canal for a view on the fishery.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game } from './_helpers.js';
import { issueInWords } from '../../engine/applause.js';
import { composeStory, composeLocal, composeColumn, ministerNamed, situation } from '../../engine/copydesk.js';
import { pickupStory } from '../../engine/writing.js';

const LOCK = { id: 'd1', kind: 'press_release', week: 1, status: 'applied', title: 'Hollis asks Ottawa for the Lift Lock repairs', brief: { issue: { id: 'mortgage_deductibility', title: 'Mortgage interest and property tax credit' } }, result: { band: 'success', Q: 0.7 },
  text: 'The Lift Lock brings business to our marinas and our shops on George Street. I asked the Minister of the Environment today to fund the repairs before next season. People here have waited nine years for an answer, and they have been polite about it.' };
const CREDIT = { ...LOCK, title: 'A tax credit for the people who pay the mortgage', text: 'Homeowners have carried high interest rates long enough. The mortgage interest credit will put money back in the hands of families in this city, and I will vote for it in the fall. The people who hold a mortgage did not set the bank rate.' };

test('a piece is about the matter it names, and one word that any text may hold names none', async () => {
  const g = await game({ seed: 7 }), s = g.state, w = g.world;
  const about = (title, text) => issueInWords(s, w, { title, text, brief: LOCK.brief })?.id || null;
  assert.equal(about(LOCK.title, LOCK.text), null, 'not the subject the brief suggested');
  assert.equal(about(CREDIT.title, CREDIT.text), 'mortgage_deductibility');
  assert.equal(about('Ten families, ten church basements', 'Ten congregations have signed up to sponsor refugees from Indochina.'), 'boat_people');
  assert.equal(about('Keep Petro-Canada public', 'The company belongs to the people who paid for it.'), 'petro_can');
  assert.equal(about('Forty jobs at the mill', 'Unemployment in this riding is above nine per cent.'), 'unemployment');
  assert.equal(about('What it costs', 'Interest rates are taking the wages of every family with a loan.'), 'inflation_rates');
  for (const text of ['I promise the people of this riding a straight answer, and I pledge to bring it home myself.', 'The west end of the city has no bus after nine.', 'It is in the interest of every family on the property next door.', 'The train from Quebec was four hours late.', 'An Atlantic storm took the roof off the arena.']) assert.equal(about('A word about home', text), null, text);
});

test('the minister a piece calls on is the one who holds the post now', async () => {
  const g = await game({ seed: 7 }), s = g.state, w = g.world;
  assert.deepEqual(ministerNamed(s, w, LOCK.text), { name: 'John Allen Fraser', title: 'Minister of the Environment' });
  assert.equal(ministerNamed(s, w, 'The transport minister has the file on his desk.').name, 'Don Mazankowski');
  assert.equal(ministerNamed(s, w, 'I wrote to the Minister of Immigration.').title, 'Minister of Employment and Immigration');
  assert.equal(ministerNamed(s, w, 'The Prime Minister should come and see it.'), null, 'his name is known without this');
  assert.equal(ministerNamed(s, w, 'The minister of the church on Hunter Street rang me.'), null);
  assert.equal(ministerNamed(s, w, 'I will be back at the minister\'s door in the fall.'), null, 'nobody is guessed at');
});

test('the line a paper takes from a piece is a line of it, not the place and the date above it', async () => {
  const g = await game({ seed: 7 });
  const quote = (quotable) => pickupStory(g.state, g.world, { ...LOCK, result: { ...LOCK.result, quotable } }, 'national').quote;
  assert.equal(quote('PETERBOROUGH, June 1979. The Lift Lock brings business to our marinas.'), 'The Lift Lock brings business to our marinas.');
  assert.equal(quote('PETERBOROUGH, Ont. — They have been polite about it.'), 'They have been polite about it.');
  assert.equal(quote('They have been polite about it.'), 'They have been polite about it.');
  assert.equal(quote(null), null);
});

test('the desk\'s story about a piece keeps to the matter of the piece', async () => {
  const g = await game({ seed: 7 }), s = g.state, w = g.world;
  const papers = w.outlets.map((o) => w.outletById[o.id || o.outlet_id] || o).filter((o) => o?.slant);
  assert.ok(papers.length > 5);
  const of = (doc) => { s.player.docs.d1 = doc; const S = situation(s, w); return [composeLocal(s, w, { S, lede: ['A.'], issueId: issueInWords(s, w, doc)?.id || null, mine: doc.kind, k: 1 }), ...papers.map((odef, k) => composeStory(s, w, { S, odef, lede: ['A.'], issueId: issueInWords(s, w, doc)?.id || null, k, mine: true }))].map((x) => x.join('\n')); };
  for (const text of of(LOCK)) {
    assert.doesNotMatch(text, /mortgage interest|renters|proof the government is at work|Reaction followed the seating plan|described as a good day|the argument sounds different|they put it more simply/i, text);
    assert.ok(text.split('\n').length >= 3, `still a story, under an opening of one line: ${text}`);
  }
  assert.ok(of(CREDIT).filter((x) => /mortgage interest and property tax/.test(x)).length > 3, 'where the piece names the matter, the papers explain it');
});

test('nobody hears the player on a matter the player did not speak of', async () => {
  const g = await game({ seed: 7 }), s = g.state, w = g.world;
  const voices = (w.voices || []).map((v) => ({ voice_id: v.voice_id, outlet: v.outlet })).filter((v) => w.outletById[v.outlet]);
  assert.ok(voices.length > 5);
  const onIt = /argument the front bench should have been making|plainest thing said on the subject|front bench put it better|One voice cut through/;
  const columns = (doc, issueId) => { s.player.docs.d1 = doc; const S = situation(s, w); return voices.map((v, k) => composeColumn(s, w, v, { S, issueId, k }).join('\n')); };
  let aside = 0;
  for (const issueId of ['fisheries', 'referendum', 'mortgage_deductibility']) for (const text of columns(LOCK, issueId)) {
    assert.doesNotMatch(text, onIt, text);
    if (/Peg Hollis/.test(text)) { aside++; assert.match(text, /another matter|another subject|nothing to do with/, `said to be about something else: ${text}`); }
  }
  assert.ok(aside > 0 && aside < voices.length * 3 / 2, `${aside} of ${voices.length * 3} columnists mention it`);
  assert.ok(columns(CREDIT, 'mortgage_deductibility').some((x) => onIt.test(x)), 'on the matter itself the line is an argument');
  // and a story on something else does not count the member among those heard from
  s.player.docs.d1 = LOCK;
  const S = situation(s, w);
  for (const o of w.outlets) for (const issueId of ['fisheries', 'referendum', null]) { const odef = w.outletById[o.id || o.outlet_id] || o; assert.doesNotMatch(composeStory(s, w, { S, odef, lede: ['A.'], issueId, topic: issueId ? null : 'house', k: 2 }).join('\n'), /Among those heard from was Peg Hollis/); }
});
