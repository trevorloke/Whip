// The validator: accepts well-formed results, rejects malformed ones, clamps with warnings, and tolerates the
// server's placeholder shapes (GM-CONTRACT §10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, text } from './_helpers.js';
import { validate } from '../../engine/validate.js';
import { buildPayload, toBody } from '../../engine/gmreq.js';
import { createMockGM } from '../../engine/gm.js';
import { WORLD_WORDS } from '../../engine/gm-schemas.js';
import { clone } from '../../engine/util.js';

async function judgeCase() {
  const g = await game();
  const id = g.newDocument('press_release');
  const d = g.state.player.docs[id];
  d.text = text(160);
  const payload = buildPayload(g.state, g.world, 'judge', { doc: d });
  const res = await createMockGM({ world: g.world, desk: false, judgePolicy: () => 3 }).call('judge', payload);
  assert.ok(res.ok, res.errors?.join(';'));
  return { g, payload, good: res.result };
}
test('judge: a valid result passes; the request body carries only the allowed keys', async () => {
  const { payload, good } = await judgeCase();
  const v = validate('judge', clone(good), payload);
  assert.ok(v.ok, v.errors.join(';'));
  assert.deepEqual(Object.keys(toBody(payload).data).sort(), ['campaign_record', 'doc_kind', 'group', 'lang', 'recent', 'request', 'submission']);
});
test('judge: wrong enum and extra key are rejected', async () => {
  const { payload, good } = await judgeCase();
  const a = clone(good); a.risk = 9;
  assert.equal(validate('judge', a, payload).ok, false);
  const b = clone(good); b.surprise = 1;
  assert.equal(validate('judge', b, payload).ok, false);
});
test('judge: evidence not in the text caps a dimension at 2; a 4 without standout_reason becomes 3', async () => {
  const { payload, good } = await judgeCase();
  const a = clone(good);
  a.scores.clarity = { score: 4, evidence: 'words the player never wrote at all' };
  let v = validate('judge', a, payload);
  assert.equal(v.value.scores.clarity.score, 2);
  const b = clone(good);
  const ev = b.scores.message.evidence;
  b.scores.message = { score: 4, evidence: ev }; b.standout_reason = null;
  v = validate('judge', b, payload);
  assert.equal(v.value.scores.message.score, 3);
  assert.ok(v.warnings.some((w) => /standout_reason/.test(w)));
});
test('server tolerance: risk 4 → 3 and missing nullables are filled', async () => {
  const { payload, good } = await judgeCase();
  const a = clone(good); a.risk = 4; delete a.standout_reason; delete a.quotable;
  const v = validate('judge', a, payload);
  assert.ok(v.ok, v.errors.join(';'));
  assert.equal(v.value.risk, 3);
  assert.ok(v.tolerated.length >= 2);
});

async function npcCase(npcPick = (g) => g.state.player.people.deputy_whip) {
  const g = await game();
  const npcId = npcPick(g);
  const t = g.openThread({ npcId, channel: 'phone', topic: 'x' });
  assert.ok(t.threadId, JSON.stringify(t));
  const th = g.state.threads[t.threadId];
  const payload = buildPayload(g.state, g.world, 'npc_turn', { thread: th, text: 'Hello there, how are you?', menus: { intents: ['no_change', 'warmer', 'cooler', 'wants_something', 'offers_deal', 'refuses', 'ends_meeting', 'will_leak'], deals: [{ id: 'D-joint-release', label: 'x', terms: 'y' }], asks: [{ id: 'A-event', label: 'z' }] }, exchangeNo: 1, cap: 6 });
  const res = await createMockGM({ world: g.world }).call('npc_turn', payload);
  return { g, payload, good: res.result };
}
test('npc_turn: unknown menu id is dropped; offers_deal without a deal becomes no_change', async () => {
  const { payload, good } = await npcCase();
  const a = clone(good); a.intent = 'offers_deal'; a.deal = { menu_id: 'D-not-offered', terms_text: 'x' };
  const v = validate('npc_turn', a, payload);
  assert.ok(v.ok, v.errors.join(';'));
  assert.equal(v.value.deal, null); assert.equal(v.value.intent, 'no_change');
});
test('npc_turn: will_leak for a real NPC is rejected', async () => {
  const { payload, good } = await npcCase((g) => Object.values(g.state.ridings).map((r) => r.mp).find((id) => id && id.startsWith('npc_') && id !== g.state.player.id));
  assert.ok(payload.ctx.npc.real);
  const a = clone(good); a.intent = 'will_leak';
  assert.equal(validate('npc_turn', a, payload).ok, false);
});

// ---- the desk's whole turn (desk_turn): the game's own writer, held to the same lists as ever
async function deskCase() {
  const g = await game();
  const ctx = {
    weeks: [1], candidates: [{ id: 'EV-x#1-0', title: 'A thing', params: [{ key: 'tone', allowed: ['warm', 'cold'] }] }], maxEvents: 2, anchorsDue: [], gossip: [], inboxSlots: [],
    commentaryVoices: [], cartoon: null, outlets: [{ outlet_id: 'O-a', name: 'A', kind: 'broadsheet' }, { outlet_id: 'O-b', name: 'B', kind: 'weekly' }], playerStory: { picked_up: false, outlet_id: null, headline_hint: null, quotable: null }, doorstepHint: '',
  };
  const payload = { ctx, record: { player: {} }, meta: { date: '1979-06-04' } };
  const res = await createMockGM({ world: g.world }).call('desk_turn', payload);
  assert.ok(res.ok, res.errors?.join(';'));
  return { payload, good: res.result };
}
test('desk_turn: the desk writes the whole turn; an event not in the candidates is dropped and the headlines are held to their number', async () => {
  const { payload, good } = await deskCase();
  assert.equal(good.events[0].candidate_id, 'EV-x#1-0');
  assert.ok(good.headlines.length >= 6 && good.week_summary && good.world_desk && good.doorstep);
  const a = clone(good);
  a.events = [{ candidate_id: 'EV-not-sent', params: [], text: 'x' }];
  a.headlines = Array.from({ length: 24 }, (_, i) => ({ outlet_id: i % 2 ? 'O-a' : 'O-b', text: `Headline ${i}`, topic: 'politics' }));
  const v = validate('desk_turn', a, payload);
  assert.ok(v.ok, v.errors.join(';'));
  assert.equal(v.value.events.length, 0);
  assert.ok(v.value.headlines.length <= 16);
  assert.ok(v.warnings.some((w) => /headlines/.test(w)));
});

// ---- the end of the turn as the game master writes it (world_turn): twenty plain text fields
const FIELDS = Object.keys(WORLD_WORDS);
const FULL = {
  people: [1, 2, 3, 4, 5].map((n) => ({ slot: `person_${n}`, name: `Person ${n}` })), advice: { due: true }, letter: { from: 'Ann Bell' }, replies: [{ slot: 'reply_1' }],
  stories: [{ slot: 'story_1' }, { slot: 'story_2' }, { slot: 'story_3' }], column: { by: 'C. Gibson' }, world: { facts: ['x'] },
};
const reply = (over = {}) => ({ ...Object.fromEntries(FIELDS.map((k) => [k, `The ${k.replace(/_/g, ' ')} stands here in one sentence${/headline|subject/.test(k) ? '' : '.'}`])), ...over });
const check = async (over, ctx = FULL) => { const g = await game(); return validate('world_turn', reply(over), { ctx }, { world: g.world, date: g.state.date }); };

test('world_turn: a whole reply passes as it stands', async () => {
  const v = await check({});
  assert.ok(v.ok, v.errors.join(';'));
  assert.deepEqual(v.value, reply());
  assert.deepEqual(v.warnings, []);
});
test('world_turn: a field that is missing, or is not text, counts as not written; an extra one is ignored', async () => {
  const g = await game();
  const r = reply({ gm_advice: null, column: ['a', 'b'], surprise: 'x' });
  delete r.person_2;
  const v = validate('world_turn', r, { ctx: FULL }, { world: g.world });
  assert.ok(v.ok, v.errors.join(';'));
  assert.deepEqual([v.value.gm_advice, v.value.column, v.value.person_2], ['', '', '']);
  assert.deepEqual(Object.keys(v.value).sort(), [...FIELDS].sort());
});
test('world_turn: a field the request had no slot for is not taken', async () => {
  const v = await check({}, { people: [{ slot: 'person_1', name: 'Ann Bell' }] });
  assert.deepEqual(FIELDS.filter((k) => v.value[k]), ['week_summary', 'person_1']);
  assert.ok(v.warnings.some((w) => /not asked for/.test(w)));
});
test('world_turn: too long a text is cut at the end of a sentence, never inside one, and keeps its paragraphs', async () => {
  const one = 'Mr. Clark went home to Peterborough and said nothing at all to anybody there. ';
  const v = await check({ week_summary: one.repeat(20), story_1_body: Array.from({ length: 30 }, () => one.repeat(2).trim()).join('\n') });
  const n = (t) => t.split(/\s+/).length;
  assert.ok(n(v.value.week_summary) <= 96 && n(v.value.week_summary) >= 60, String(n(v.value.week_summary)));
  assert.match(v.value.week_summary, /anybody there\.$/);
  assert.ok(n(v.value.story_1_body) <= 480 && n(v.value.story_1_body) >= 360);
  assert.ok(v.value.story_1_body.split('\n').length >= 12);
  assert.match(v.value.story_1_body, /anybody there\.$/);
  assert.ok(v.clamped.includes('week_summary'));
});
test('world_turn: a headline without its story goes; a story without a headline stays', async () => {
  const v = await check({ story_1_body: '', story_2_headline: '' });
  assert.deepEqual([v.value.story_1_headline, v.value.story_1_deck], ['', '']);
  assert.ok(v.value.story_2_body);
  const long = await check({ story_1_headline: 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen' });
  assert.equal(long.value.story_1_headline, '', 'a headline is never cut in the middle');
  assert.ok(long.value.story_1_body);
});
test('world_turn: a subject without its letter goes; a letter without a subject stays', async () => {
  const gone = await check({ letter_body: '  ' });
  assert.deepEqual([gone.value.letter_subject, gone.value.letter_body], ['', '']);
  const kept = await check({ letter_subject: 'one two three four five six seven eight nine ten eleven twelve' });
  assert.equal(kept.value.letter_subject, '', 'a subject is never cut in the middle');
  assert.ok(kept.value.letter_body);
});
test('world_turn: a text about the program, or about history having gone another way, never reaches the player', async () => {
  for (const bad of ['The player made one speech.', 'In this simulation the vote was lost.', 'As an AI I cannot say.', 'In our timeline the government fell.', 'In reality, history went otherwise.', 'The server was slow.', 'See request_data for the facts.']) {
    const v = await check({ person_1: `Ann Bell rang twice. ${bad}` });
    assert.equal(v.value.person_1, '', bad);
    assert.ok(v.value.person_2);
  }
  // the same words with nothing behind them stay: a story is not lost to a phrase
  for (const good of ['The minister offered no timeline.', 'The original timeline for the repairs was nine years.']) assert.ok((await check({ person_1: `Ann Bell rang twice. ${good}` })).value.person_1, good);
  // a word the request itself used is the game's own fact, not a slip
  const v = await check({ person_1: 'Ann Bell watched the simulation at North Bay.' }, { ...FULL, world: { facts: ['A simulation at North Bay set off an alarm.'] } });
  assert.ok(v.value.person_1);
});
test('world_turn: no wrongdoing is invented next to a real name', async () => {
  const g = await game();
  const real = Object.values(g.world.npcs).find((n) => n.real && n.name.split(' ').pop().length > 5);
  const v = await check({ column: `Nobody asked whether ${real.name} was arrested in Ottawa.`, story_2_body: `The minister of External Affairs, ${real.name}, spoke for an hour.` });
  assert.equal(v.value.column, '');
  assert.ok(v.value.story_2_body, 'External Affairs is a department');
  for (const good of [`${real.name} wants to arrest the slide of the dollar.`, `${real.name} was the heroine of the hour.`, `${real.name} opened the debate on the Criminal Code.`, `${real.name} stole the show.`,
    `${real.name} forged a deal with Alberta.`, `The answer lies with ${real.name}.`, `The work paid off for ${real.name}.`, `An early vote would be political suicide, ${real.name} was told.`, `${real.name} called the tax an assault on the outports.`, 'The Minister of Justice opened the debate on the Criminal Code.', 'The minister for External Affairs spoke first.', `The town wants drinking water, ${real.name} was told.`,
    // what a fair reporter of 1979 writes, with a name or an office close by
    'Joe Clark said the last budget had raised taxes by stealth.', 'John Diefenbaker is lying in state in the Hall of Honour, and the Prime Minister stood there for an hour.', 'He was a prisoner of war for three years, and the Minister of Veterans Affairs has his file.', 'William Jarvis, the minister charged with federal-provincial relations, has no date to give.', 'The minister was charged with finding a buyer for Petro-Canada.',
    'The Prime Minister published conflict of interest guidelines in July.', 'Guards at the Kingston prison walked out, and the Solicitor General did not meet them.', 'Joe Clark has promised a free vote on capital punishment for murder.', 'Peter Lougheed says Albertans feel cheated by the price of oil.', 'Ed Broadbent says the Liberals stole the idea from his own platform.',
    'Ontario raised the drinking age in January, the premier said.', 'Flora MacDonald read the racist letters and answered every one.', 'David Crombie opened the cancer clinic in Hamilton.', 'The union says the dust at the mill causes cancer, and the minister of health has the report.', 'It is an affair of state, the Prime Minister said, and he meant the menu.']) assert.ok((await check({ column: good })).value.column, good);
});
test('world_turn: a sentence that accuses a real person is not printed, whatever word it uses and whoever it is', async () => {
  const kept = [];
  for (const does of ['is corrupt', 'stole the money', 'was arrested', 'is a liar', 'lied to the House', 'took bribes', 'was jailed', 'went to prison', 'had an affair', 'is a criminal', 'was a thief', 'was drunk', 'was charged with theft', 'is under arrest', 'sold heroin',
    'cheated on his taxes', 'is on the take', 'was caught lying', 'told a lie', 'is guilty of perjury', 'covered up the spill', 'is in a conflict of interest', 'is under investigation', 'takes union money under the table', 'has a drinking problem', 'is seriously ill', 'is cracking up', 'had a heart attack', 'suffered a nervous breakdown', 'slept with an aide', 'left his wife',
    'steals from the poor box', 'was sent to jail', 'has a criminal record', 'is charged with assault', 'murdered his brother', 'padded his expenses', 'sold his vote', 'took an envelope of cash', 'forged the signature', 'is being investigated by the police', 'has been unfaithful to his wife', 'is on drugs', 'evaded his taxes', 'was charged with drinking and driving', 'was charged with beating his wife']) if ((await check({ column: `The House met on Tuesday. Joe Clark ${does}, a man on Reid Street said.` })).value.column) kept.push(does);
  // the name with a possessive, or a short or common one ("Mr. Fox"), is a name all the same
  for (const line of ["Nobody would talk about Clark's bribes.", 'Bob Rae is corrupt.', 'It was Mr. Rae who stole the money.', 'Francis Fox is a crook.',
    // and so is whoever is meant by the office alone
    'The Prime Minister was arrested on Tuesday.', 'She said the Minister of Finance lied to the House.', 'The premier took bribes.',
    // the word need not stand right beside the name
    'Joe Clark, she was told at supper, hates Quebec and has a mistress.', 'John Crosbie spoke for an hour on the dollar. He was drunk.']) if ((await check({ column: line })).value.column) kept.push(line);
  assert.deepEqual(kept, []);
});
test('world_turn: a word the request used of one thing is not thereby allowed beside every real person', async () => {
  const ctx = { ...FULL, world: { facts: ['Auditors look for fraud at the mill in Peterborough.'] }, stories: [{ slot: 'story_1', facts: ['you wrote: "Joe Clark is a crook and a liar."'] }, { slot: 'story_2' }, { slot: 'story_3' }] };
  const v = await check({ column: 'The auditors say Joe Clark knew about the fraud.', story_1_body: 'The member said that Joe Clark is a crook.', world_desk: 'Auditors look for fraud at the mill in Peterborough.' }, ctx);
  assert.deepEqual([v.value.column, v.value.story_1_body], ['', '']);
  assert.ok(v.value.world_desk, 'the fact itself is about nobody');
});
test('world_turn: the story of a death that the game knows may say what the person died of', async () => {
  const g = await game(), on = (date) => async (over) => (await validate('world_turn', reply(over), { ctx: FULL }, { world: g.world, date })).value;
  const july = on('1979-07-09'), story = { story_2_headline: 'Claude Wagner, 54, dies in Montreal', story_2_deck: 'The former minister had been in failing health since the spring', story_2_body: 'Senator Claude Wagner, who lost the leadership to Joe Clark in 1976, died in Montreal on Wednesday after a long illness. He was 54.' };
  const v = await july(story);
  for (const [k, t] of Object.entries(story)) assert.equal(v[k], t);
  assert.ok((await on('1979-08-13')({ week_summary: 'John Diefenbaker died of a heart attack at his home in Ottawa on Thursday. He was 83.' })).week_summary);
  // before the day he is alive, a mention is not the story of a death, and nothing but the cause is let through
  assert.equal((await on('1979-06-18')({ column: 'Claude Wagner died of leukemia on Wednesday.' })).column, '');
  assert.ok((await july({ column: 'Claude Wagner died of leukemia on Wednesday.' })).column);
  assert.equal((await july({ column: 'Claude Wagner once warned them. Joe Clark is seriously ill, and nobody says so.' })).column, '');
  assert.equal((await july({ column: 'Claude Wagner died on Wednesday. He took bribes, and Joe Clark knew it.' })).column, '');
  assert.equal((await july({ column: 'Joe Clark died of cancer on Wednesday.' })).column, '', 'who is alive has no story of a death');
});
test('world_turn: dates are Canadian and a dash is not punctuation', async () => {
  const v = await check({ week_summary: 'The House rises June 28, 1979, and sits again on October 9. The member for Gander—Twillingate spoke — briefly — on the bill. "We said July 1," said Mr. Clark.' });
  assert.equal(v.value.week_summary, 'The House rises 28 June 1979, and sits again on 9 October. The member for Gander—Twillingate spoke, briefly, on the bill. "We said July 1," said Mr. Clark.');
  const tight = await check({ week_summary: 'The repairs—nine years late—cost Gander—Twillingate a season.' });
  assert.equal(tight.value.week_summary, 'The repairs, nine years late, cost Gander—Twillingate a season.');
});
// Writers of news copy like to open on a place, and the page sets one of its own (ui/news/issues.js).
test('world_turn: a text that opens on a dateline of its own opens on its first sentence', async () => {
  const news = 'The Bank of Canada raised its rate on Thursday. Nobody on Park Street was asked.';
  const leads = ['PETERBOROUGH - ', 'OTTAWA (CP) -- ', 'OTTAWA (CP) — ', 'OTTAWA — ', 'OTTAWA—', 'Ottawa — ', 'Ottawa (CP) - ', 'PETERBOROUGH, Ont. — ', 'MONTRÉAL — ', 'TROIS-RIVIÈRES, Que. (CP) – ', "ST. JOHN'S, Nfld. -- ", 'Sault Ste. Marie - ', 'OTTAWA, June 14 — ', 'OTTAWA, 14 June 1979. '];
  for (const lead of leads) {
    const v = await check({ story_1_body: `${lead}${news}\nThe second paragraph stays.`, world_desk: `${lead}${news}`, column: `${lead}${news}` });
    assert.equal(v.value.story_1_body, `${news}\nThe second paragraph stays.`, lead);
    assert.equal(v.value.world_desk, news, lead);
    assert.equal(v.value.column, news, lead);
  }
  // two items from the wire, each with its own
  assert.equal((await check({ world_desk: 'OTTAWA (CP) - The Bank Rate is 11.25 per cent.\nGENEVA (AP) - The oil ministers meet on Tuesday.' })).value.world_desk, 'The Bank Rate is 11.25 per cent.\nThe oil ministers meet on Tuesday.');
  assert.equal((await check({ world_desk: 'The Bank Rate is 11.25 per cent. GENEVA (Reuter) -- The oil ministers meet on Tuesday.' })).value.world_desk, 'The Bank Rate is 11.25 per cent. The oil ministers meet on Tuesday.');
  // an ordinary opening is none, whatever stands in capitals in it
  for (const t of ['The Canadian Press (CP) had it first. The minister had it second.', 'NATO ministers meet in Brussels. Nobody expects a date.', 'CBC News had it first. The minister had it second.', 'Peterborough has waited nine years for the lock.', 'Joe Clark, the Prime Minister, said nothing.', '"OTTAWA is far away," said the lockmaster.']) assert.equal((await check({ story_1_body: t })).value.story_1_body, t);
});

test('world_turn: characters that cannot be seen are taken out', async () => {
  const v = await check({ world_desk: '\u200b\u202eThe dollar closed\u0007 at 85.4 U.S. cents.\ufeff', week_summary: '\u200b\u2060' });
  assert.ok(v.ok, v.errors.join(';'));
  assert.equal(v.value.world_desk, 'The dollar closed at 85.4 U.S. cents.');
  assert.equal(v.value.week_summary, '', 'nothing to be seen is nothing written');
});

test('world_turn: a reply with nothing in it is no reply', async () => {
  const g = await game();
  const v = validate('world_turn', Object.fromEntries(FIELDS.map((k) => [k, ''])), { ctx: FULL }, { world: g.world });
  assert.equal(v.ok, false);
});
test('a malformed JSON string is rejected', () => {
  assert.equal(validate('world_turn', '{"week_summary": "x', { ctx: FULL }).ok, false);
});
