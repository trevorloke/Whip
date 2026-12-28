// The words about a finished turn (engine/turnwords.js). The desk finishes every turn first; then one small request is
// made about it, whatever the turn was; and only pieces that came back whole are laid over the desk's words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, asPosition, getWorld } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { toBody } from '../../engine/gmreq.js';
import { canFastForward } from '../../engine/turn.js';
import { WORLD_WORDS, worldFields } from '../../engine/gm-schemas.js';
import { validate } from '../../engine/validate.js';
import { reasonOf, turningPoints } from '../../engine/turnwords.js';
import { columnSubjects } from '../../engine/press.js';
import { youDid, cameOff } from '../../engine/liverecord.js';
import { wordCount } from '../../engine/util.js';
import { card } from '../../engine/npc.js';
import { applyDelta } from '../../engine/effects.js';
import { ffView, wrapView } from '../../engine/views.js';

const RELEASE = `PETERBOROUGH, June 1979. The member for Peterborough has asked the Minister of Employment to meet the workers of the Park Street plant.

"A hundred and forty families are waiting to hear whether there is work after Labour Day," the member said. "They have heard rumours from everybody and a plain answer from nobody."

The member will report to a public meeting at the Legion the week after. ${'The plant has stood on Park Street for three generations and the town has stood behind it. '.repeat(3)}`;

/** Every field the request asks for, written the plainest way the rules allow. */
export function answer(ctx, over = {}) {
  const out = Object.fromEntries(Object.keys(WORLD_WORDS).map((k) => [k, '']));
  const asked = worldFields(ctx);
  const say = { week_summary: 'You asked for one meeting and got no date. The riding noticed who did not call back.', gm_advice: 'Your second sentence was the good one.\nNext turn, put it first, and call Avery before Wednesday.', letter_subject: 'Before the bells', letter_body: 'I have a seat to fill on Wednesday and nobody to put in it. You told me once that you do not mind a long evening. Will you telephone me before noon on Tuesday?', reply_1: 'I read it twice. Who pays for it, and when?', column: 'A meeting is not a promise.\nIt is the place where a promise is asked for, and that is why ministers do not like the date.', world_desk: 'The Supreme Court has the property tax case and has said nothing.' };
  for (const k of asked) {
    if (say[k]) out[k] = say[k];
    else if (k.startsWith('person_')) { const x = ctx.people.find((y) => y.slot === k); out[k] = `${x.name} ${x.did}. That is the plain reason, and ${x.he_or_she || 'nobody'} said so.`; }
    else if (k.endsWith('_headline')) out[k] = `A new headline for ${k.slice(0, 7).replace('_', ' ')}`;
    else if (k.endsWith('_deck')) out[k] = 'The deck says one thing more than the headline';
    else if (k.endsWith('_body')) out[k] = `This is the first paragraph of ${k.slice(0, 7).replace('_', ' ')}, and it carries the news.\nThis is the second, with somebody who doubts it.`;
  }
  return { ...out, ...over };
}
/** A game master that answers every kind like the desk, and the end of a turn with `reply(ctx)`; it keeps the calls. */
function gmWith(g, reply) {
  const desk = g.gm, calls = [];
  g.gm = { ...desk, call: async (kind, payload, o) => {
    calls.push({ kind, payload, at: JSON.stringify(g.state?.lastWrap?.summary || '') });
    if (kind !== 'world_turn') return desk.call(kind, payload, o);
    const raw = reply(payload.ctx);
    if (raw instanceof Error) throw raw;
    if (!raw) return { ok: false, source: 'desk', desk: true, why: 'network' };
    const v = validate('world_turn', raw, payload, { world: g.world, date: g.state.date });
    return v.ok ? { ok: true, result: v.value, source: 'remote' } : { ok: false, source: 'desk', desk: true, why: 'invalid' };
  }, status: desk.status, quota: desk.quota };
  return calls;
}
const turnCalls = (calls) => calls.filter((c) => c.kind === 'world_turn');
async function twoWeeks({ seed = 7, archetype = 'pc_peterborough_teacher' } = {}) {
  const world = await getWorld();
  const g = await newGame(world, applyArchetype(world, archetype), { seed, gmMode: 'mock', store: memoryStore(), mockOptions: { desk: true } });
  g.noAutosave = true;
  return g;
}

test('a turn makes one request, about both of its weeks, after the desk has finished it', async () => {
  const g = await twoWeeks();
  const calls = gmWith(g, (ctx) => answer(ctx));
  await g.endWeek();
  const [c, ...more] = turnCalls(calls);
  assert.ok(c, 'the game master is asked');
  assert.equal(more.length, 0, 'once');
  assert.deepEqual(c.payload.ctx.turn.weeks, [1, 2]);
  assert.equal(c.payload.ctx.turn.dates, '4 to 17 June 1979');
  assert.notEqual(c.at, '""', 'the desk had written the turn before the game master was asked');
  assert.equal(g.state.lastWrap.source, 'remote');
});

test('a held week and a fast-forward make one request of the same shape too', async () => {
  const g = await game({ seed: 7 });
  const calls = gmWith(g, (ctx) => answer(ctx));
  await g.holdWeek();
  assert.equal(turnCalls(calls).length, 1);
  assert.deepEqual(turnCalls(calls)[0].payload.ctx.turn.weeks, [1]);
  let longest = 0;
  for (const seed of [7, 11]) {
    const f = await game({ seed });
    const seen = gmWith(f, (ctx) => answer(ctx));
    for (await f.holdWeek(); f.state.week < 4 || !canFastForward(f.state, f.world); await f.holdWeek()) f.nextWeek();
    for (let i = 0; i < 2 && canFastForward(f.state, f.world); i++) {
      seen.length = 0;
      const { weeks } = await f.fastForward({ maxWeeks: 12 });
      if (!weeks.length) break;
      longest = Math.max(longest, weeks.length);
      assert.equal(turnCalls(seen).length, 1, 'all the weeks together, once');
      assert.deepEqual(turnCalls(seen)[0].payload.ctx.turn.weeks, weeks);
      assert.ok(JSON.stringify(turnCalls(seen)[0].payload.ctx).length < 16000, 'and no larger for it');
      assert.equal(f.state.wraps[f.state.week].digest, f.state.lastWrap.summary, 'the page the player comes back to carries it');
      assert.match(f.state.lastWrap.summary, /^You asked for one meeting/);
      const back = ffView(f.state, f.world, { weeks });
      assert.equal(back.digest, f.state.lastWrap.summary);
      assert.deepEqual(back.people.map((x) => x.text), f.state.lastWrap.people.map((x) => x.text), 'with the people who did something meanwhile');
    }
  }
  assert.equal(longest, 12, 'twelve weeks away is one request');
});

test('the page never sees a turn of which only the first week is done, so no save can hold one', async () => {
  const g = await twoWeeks({ seed: 8 });
  g.noAutosave = false; // the save after the desk's words is where the page gets its first look in
  const seen = new Set();
  let on = true;
  const look = () => { if (!on) return; seen.add(`${g.state.week} ${g.state.phase}`); setImmediate(look); };
  const during = async (fn) => { seen.clear(); setImmediate(look); on = true; await fn(); on = false; return [...seen]; };
  const from = g.state.week;
  assert.ok(g.pairsNext(), 'a turn of two weeks');
  assert.deepEqual(await during(() => g.endWeek()), [`${from + 1} wrap`]);
  for (let i = 0; i < 12 && !canFastForward(g.state, g.world); i++) { g.nextWeek(); await g.endWeek(); }
  const left = g.state.week, states = await during(() => g.fastForward({ maxWeeks: 12 }));
  assert.ok(g.state.week > left, 'weeks went by');
  assert.ok(states.includes(`${g.state.week} wrap`) && states.every((x) => x === `${left} wrap` || x === `${g.state.week} wrap`), `the weeks away are seen before and after, never on the way: ${states.join(', ')}`);
});

test('the request is small, plain and only about this turn', async () => {
  const g = await twoWeeks();
  const calls = gmWith(g, (ctx) => answer(ctx));
  for (let i = 0; i < 4; i++) { await g.endWeek(); if (i < 3) g.nextWeek(); }
  for (const { payload } of turnCalls(calls)) {
    const { ctx } = payload;
    assert.deepEqual(Object.keys(ctx).filter((k) => !['turn', 'you', 'people', 'advice', 'letter', 'replies', 'stories', 'column', 'world'].includes(k)), [], 'nothing else goes');
    const raw = JSON.stringify(ctx);
    assert.ok(raw.length < 16000, `${raw.length} characters of data`);
    assert.doesNotMatch(raw, /undefined|NaN|\[object/);
    assert.doesNotMatch(raw, /"(?:fic_|gen_|O-|A-|V-|S-\d)|[a-z]_(?:pol|broker|party|ball)\b|:\s?""/, 'names and words, not the program\'s own marks, and nothing empty');
    assert.doesNotMatch(raw, /\bweek \d/, 'weeks go by their dates');
    if (ctx.advice.due) assert.ok(ctx.advice.can_do.some((x) => /^write: (?:[a-z .\d-]+, )*[a-z .\d-]+$/i.test(x)) && ctx.advice.can_do.length >= 3, JSON.stringify(ctx.advice.can_do));
    assert.ok(ctx.people.length <= 5 && ctx.stories.length <= 3);
    for (const x of ctx.people) { assert.match(x.slot, /^person_[1-5]$/); assert.ok(x.name && x.did && x.because.length, JSON.stringify(x)); }
    for (const x of ctx.stories) { assert.ok(x.paper && x.slant && x.date && x.subject && x.facts.length >= 2, JSON.stringify(x)); }
    assert.equal(new Set(ctx.stories.map((x) => x.paper)).size, ctx.stories.length, 'three papers');
    assert.equal(new Set(ctx.stories.map((x) => x.subject)).size, ctx.stories.length, 'three subjects');
    // this turn's own headlines and summary are the desk's stand-ins: they do not go out as the past
    const first = ctx.turn.weeks[0];
    for (const l of payload.recent.weekSummaries) assert.ok(+l.match(/^wk (\d+)/)[1] < first, l);
    assert.doesNotThrow(() => toBody(payload));
  }
  assert.ok(turnCalls(calls)[0].payload.recent.headlines.length === 0, 'the first turn has no papers behind it');
});

test('what came back whole is laid where the player reads it; everything else is still the desk\'s', async () => {
  const plain = await twoWeeks({ seed: 11 });
  await plain.endWeek();
  const g = await twoWeeks({ seed: 11 });
  const calls = gmWith(g, (ctx) => answer(ctx));
  await g.endWeek();
  const { ctx } = turnCalls(calls)[0].payload;
  const s = g.state, w = s.lastWrap, feed = s.press.feed[s.week];
  assert.match(w.summary, /^You asked for one meeting/);
  assert.equal(s.wraps[s.week].summary, w.summary, 'and the diary keeps it');
  ctx.people.forEach((x, i) => { assert.equal(w.people[i].name, x.name); assert.match(w.people[i].text, /That is the plain reason/); });
  assert.ok(ctx.stories.length >= 2);
  for (const [i, x] of ctx.stories.entries()) {
    const pg = feed.pages.find((y) => y.outlet.name === x.paper);
    assert.match(pg.lead.headline.toLowerCase(), new RegExp(`a new headline for story ${i + 1}`));
    assert.equal(pg.lead.body.length, 2);
    assert.ok(feed.ticker.some((t) => t.outletId === pg.outlet.id && t.plain === pg.lead.headline), 'the wire carries the same headline');
    assert.equal(s.press.frontPages[s.week].find((y) => y.outletId === pg.outlet.id).headline, pg.lead.headline);
    assert.equal(s.press.recentLeads.find((y) => y.week === s.week && y.outletId === pg.outlet.id).headline, pg.lead.headline);
  }
  if (ctx.column) assert.ok(feed.pages.some((y) => y.columns[0]?.body[0] === 'A meeting is not a promise.'), 'the column is in its paper');
  if (ctx.world?.facts?.length) assert.equal(w.worldDesk, 'The Supreme Court has the property tax case and has said nothing.');
  assert.equal(w.source, 'remote');
  // the turn itself is the same: not one number, page, post or person more or fewer
  const same = (x) => ({ week: x.week, meters: x.player.meters, money: x.player.money, parties: x.parties, forum: x.press.forum[x.week].map((f) => f.slotId), pages: x.press.feed[x.week].pages.map((y) => [y.outlet.id, y.stories.length > 0]), ledger: x.lastWrap.ledger, people: x.lastWrap.people.map((y) => y.name) });
  assert.deepEqual(same(s), same(plain.state));
});

/** A post of the player's on the party's own board, kept as the boards keep it (ui/forum). */
function post(g) {
  const s = g.state, id = `pt-party_forum-t${s.week}`, title = 'The Lift Lock and the canal';
  s.ui ||= {};
  (s.ui.threads ||= {})[id] = { id, board: 'party_forum', title };
  ((s.ui.posts ||= {})[id] ||= []).push({ id: `p_${s.week}`, author: s.player.id, week: s.week, day: 2, time: '20:00', kind: 'post', board: 'party_forum', threadTitle: title, body: ['The canal earns its keep. If the Lift Lock closes for a season, every marina from here to Kirkfield loses its summer, and I would rather pay for the repair than for the closing.'] });
  return id;
}
const answersOf = (s) => Object.values(s.press.forum).flat().filter((x) => x.playerPost);
const NOBODY = { person_1: '', person_2: '', person_3: '', person_4: '', person_5: '' };

test('the answer on a board is the last one there: it knows what was said before it, and nobody takes up words that are gone', async () => {
  const g = await twoWeeks({ seed: 7 });
  const calls = gmWith(g, (ctx) => answer(ctx, { reply_1: 'I read it twice. Bring me the figures and I will sit beside you when you ask.' }));
  const id = post(g);
  await g.endWeek();
  const s = g.state, [r] = turnCalls(calls)[0].payload.ctx.replies, all = answersOf(s), nameOf = (x) => card(s, g.world, x.npcId).name;
  assert.ok(all.length >= 3, 'three people answered');
  assert.deepEqual(all.filter((x) => x.gm), [all.at(-1)], 'one of them in the game master\'s words, the last');
  assert.equal(nameOf(all.at(-1)), r.name);
  assert.equal(r.before.length, all.length - 1);
  all.slice(0, -1).forEach((x, i) => assert.ok(r.before[i].startsWith(`${nameOf(x)}: "`), r.before[i]));
  const shown = s.ui.posts[id].filter((x) => x.forumSlot);
  assert.deepEqual(shown.map((x) => x.body[0]), all.map((x) => x.text), 'the player\'s own thread shows the same words');
});

test('what the page quotes from a board stands on that board', async () => {
  for (const line of [true, false]) {
    const g = await twoWeeks({ seed: 7 });
    const reply_1 = 'Bring me the figures and I will sit beside you when you ask.';
    const calls = gmWith(g, (ctx) => answer(ctx, line ? { reply_1 } : { reply_1, ...NOBODY }));
    post(g);
    let old = null;
    // one answer only, so it is the one on the page (the hook runs between the desk's turn and the request)
    g.autosave = async () => { const f = g.state.press.forum; for (const k of Object.keys(f)) f[k] = f[k].filter((x) => !x.playerPost || x.order === 0); old ||= answersOf(g.state)[0]?.text; return null; };
    await g.endWeek();
    const s = g.state, { ctx } = turnCalls(calls)[0].payload, name = ctx.replies[0].name;
    const sent = ctx.people.find((x) => x.name === name), x = s.lastWrap.people.find((y) => y.name === name);
    assert.ok(sent && x, 'whoever answered is on the page');
    assert.equal(ctx.replies[0].before, undefined, 'nobody spoke before');
    assert.equal(sent.see, 'reply_1');
    assert.ok(old && !JSON.stringify(sent).includes(old.slice(0, 24)), 'words that will be replaced are not sent as what was written');
    if (line) assert.match(x.text, /That is the plain reason/, 'the game master\'s own line about the person stays');
    else assert.match(x.text, /wrote: "Bring me the figures and I will sit beside you when you ask\."/, 'the desk\'s line quotes the new words');
    assert.ok(!x.text.includes(old.slice(0, 24)), x.text);
  }
});

test('two people of the page answered the same post, and the second answer is about to be written: both have a reason in the request', async () => {
  const g = await twoWeeks({ seed: 7 }), calls = gmWith(g, () => null);
  post(g);
  // the third answer goes (the hook runs between the desk's turn and the request), so the last on the board is the second on the page
  g.autosave = async () => { const f = g.state.press.forum; for (const k of Object.keys(f)) f[k] = f[k].filter((x) => !x.playerPost || x.order < 2); return null; };
  await g.endWeek();
  const { ctx } = turnCalls(calls)[0].payload, both = ctx.people.filter((x) => /your post on the board|what you wrote on the board/.test(x.did));
  assert.equal(both.length, 2, ctx.people.map((x) => x.did).join(' | '));
  assert.ok(both[0].because.some((b) => / wrote: "/.test(b) && !b.startsWith('you ')), 'the first is quoted');
  assert.equal(both[1].see, 'reply_1');
  assert.deepEqual(both[1].because.map((b) => b.split('"')[0]), ['you wrote: '], both[1].because.join(' | '));
  for (const x of ctx.people) assert.ok(x.because.length >= 1 && x.because.every(Boolean), x.name);
});

test('the page and the front page name the same line, and a front page of the first week is not taken for a story of the last', async () => {
  const play = async (before) => {
    const g = await twoWeeks({ seed: 11 }), calls = gmWith(g, () => null);
    // four sentences could be quoted; the paper chose the last of all
    const line = 'Our farms and our small shops need a plan that rewards work and saving.';
    g.state.player.docs.d1 = { id: 'd1', kind: 'press_release', week: 2, status: 'applied', title: 'A plan for the Trent valley', brief: { issue: { id: 'unemployment' } }, result: { band: 'success', Q: 0.7 },
      text: `The government was elected to change how Ottawa spends the money of this valley. People in Peterborough want a member who keeps her word on the canal. Our young people need work here at home and not a bus ticket. Energy prices must be fair to the people who heat with oil. ${line}` };
    g.state.press.playerStories[2] = [{ docId: 'd1', outletId: 'O-globe', headline: 'Hollis asks for a plan', quote: line, channel: 'national', week: 2, kind: 'press_release' }];
    g.autosave = async () => { if (before) before(g.state); return null; };
    await g.endWeek();
    const { ctx } = turnCalls(calls)[0].payload;
    return { ctx, line, x: ctx.people.find((y) => /The Globe and Mail$/.test(y.did)), front: g.state.press.feed[2].pages.find((y) => y.outlet.id === 'O-globe').lead };
  };
  const { ctx, line, x, front } = await play();
  assert.equal(front.tag, 'player');
  assert.ok(x.because.some((b) => b.endsWith(`: "${line}"`)), x.because.join('\n'));
  const st = ctx.stories.find((y) => y.slot === x.see);
  assert.equal(st.paper, 'The Globe and Mail');
  assert.equal(st.quotes[0], line, 'the story opens on the line that the page names');
  assert.ok(st.quotes.length >= 2 && st.quotes.length <= 4 && new Set(st.quotes).size === st.quotes.length, st.quotes.join('\n'));
  const old = await play((s) => { for (const y of s.lastWrap.people) if (y.kind === 'press') y.week = 1; });
  assert.ok(old.x && !old.x.see, 'what a paper did in the first week is told, and is no story of the last');
});

test('a front page keeps the headline under which the player has already read of the piece', async () => {
  const told = 'Hollis speaks up for Park Street';
  const g = await twoWeeks({ seed: 11 }), calls = gmWith(g, (ctx) => answer(ctx));
  g.state.player.docs.d1 = { id: 'd1', kind: 'press_release', week: 1, status: 'applied', title: 'The Park Street plant', text: RELEASE, brief: { issue: { id: 'unemployment' } }, result: { band: 'success', Q: 0.7 } };
  g.state.press.playerStories[1] = [{ docId: 'd1', outletId: 'O-globe', headline: told, quote: null, channel: 'national', week: 1, kind: 'press_release' }];
  await g.endWeek();
  const { ctx } = turnCalls(calls)[0].payload, globe = ctx.stories.find((x) => x.paper === 'The Globe and Mail');
  assert.equal(globe.headline, told, 'it goes with the story');
  assert.deepEqual(worldFields(ctx).filter((k) => k.startsWith(globe.slot)), ['deck', 'body'].map((k) => `${globe.slot}_${k}`), 'and is not asked for again');
  for (const x of ctx.stories) if (x !== globe) assert.ok(!x.headline && worldFields(ctx).includes(`${x.slot}_headline`), 'any other story still needs one');
  const { lead } = g.state.press.feed[2].pages.find((x) => x.outlet.id === 'O-globe');
  assert.equal(lead.headline, told);
  assert.match(lead.body[0], /^This is the first paragraph of story/, 'the text under it is the one that came');
  assert.equal(lead.deck, 'The deck says one thing more than the headline');
});

test('no answer, a refused answer and a thrown error all leave the whole turn of the desk', async () => {
  const plain = await twoWeeks({ seed: 11 });
  await plain.endWeek();
  const words = (s) => JSON.stringify([s.lastWrap.summary, s.lastWrap.people, s.lastWrap.advice, s.lastWrap.commentary, s.lastWrap.worldDesk, s.press.feed[s.week], s.openerBodies || null]);
  for (const reply of [() => null, () => ({ week_summary: 7 }), () => new Error('gone')]) {
    const g = await twoWeeks({ seed: 11 });
    gmWith(g, reply);
    await g.endWeek();
    assert.equal(g.state.lastWrap.source, 'desk');
    assert.equal(words(g.state), words(plain.state));
    assert.equal(g.state.phase, 'wrap');
  }
});

test('a reply that was cut off is used as far as it goes', async () => {
  const plain = await twoWeeks({ seed: 11 });
  await plain.endWeek();
  const g = await twoWeeks({ seed: 11 });
  gmWith(g, (ctx) => { const full = answer(ctx), out = Object.fromEntries(Object.keys(full).map((k) => [k, ''])); out.week_summary = full.week_summary; out.person_1 = full.person_1; return out; });
  await g.endWeek();
  const w = g.state.lastWrap, d = plain.state.lastWrap;
  assert.equal(w.source, 'remote');
  assert.match(w.summary, /^You asked for one meeting/);
  assert.match(w.people[0].text, /That is the plain reason/);
  assert.equal(w.people[1].text, d.people[1].text);
  assert.equal(w.advice, d.advice);
  assert.deepEqual(g.state.press.feed[2], plain.state.press.feed[2], 'the papers are the desk\'s, whole');
});

test('the desk\'s own summary says what the player did, what moved and who is waiting, in eighty words', async () => {
  for (const seed of [3, 7, 11]) {
    const g = await twoWeeks({ seed });
    for (let i = 0; i < 6; i++) {
      await g.endWeek();
      const t = g.state.lastWrap.summary;
      assert.ok(wordCount(t) <= WORLD_WORDS.week_summary && wordCount(t) >= 12, `${wordCount(t)}: ${t}`);
      assert.match(t, /\b[Yy]ou(?:r)?\b/, t);
      assert.doesNotMatch(t, /undefined|null|NaN|Weeks? \d|wk \d|\(Success\)|—|–|\.\.|\s{2}/, t);
      assert.match(t, /[.!?]["']?$/, t);
      assert.equal(wrapView(g.state, g.world).summary, t, 'nothing stands in front of it');
      g.nextWeek();
    }
  }
});

test('the summary says of a piece what the ledger under it says', async () => {
  const weak = 'It is time for action. We must do better. The people want change and they want it now. We will never stop. '.repeat(2);
  const BADLY = /did you no good|landed badly|did not come off/, WELL = /did you good/;
  const rows = (g) => g.view(`wrap:${g.state.week}`).ledger.flatMap((l) => l.reasons).filter((r) => /^Press release/.test(r.label));
  // a poor piece that no more than the desk has read still brings half of what a good one does
  const g = await twoWeeks({ seed: 7 }), calls = gmWith(g, () => null);
  for (let turn = 1; turn <= 4; turn++) {
    const id = g.newDocument('press_release', {});
    await g.submitDocument(id, { text: weak, title: 'Time for action' });
    await g.endWeek();
    assert.ok(rows(g).length && rows(g).every((r) => r.amount > 0), JSON.stringify(rows(g)));
    assert.match(g.state.lastWrap.summary, /Time for action/);
    assert.doesNotMatch(g.state.lastWrap.summary, BADLY, `turn ${turn}`);
    // nor is it called a failure to whoever writes the story about it
    const story = turnCalls(calls).at(-1).payload.ctx.stories.find((x) => /Time for action/.test(x.subject));
    if (story) assert.ok(!story.facts.includes('it went badly'), story.facts.join(' | '));
    if (turn < 4) g.nextWeek();
  }
  // a piece that the ledger marks down did land badly; and one that cost more than it brought is not said to have done the player good
  const told = async (band, reasons, week = 1) => {
    const x = await twoWeeks({ seed: 7 + week });
    x.state.player.docs.d1 = { id: 'd1', kind: 'press_release', week: 1, status: 'applied', title: 'The Park Street plant', text: RELEASE, brief: { issue: { id: 'unemployment' } }, result: { band, Q: band === 'flop' ? 0.2 : 0.8 } };
    x.state.press.playerStories[1] = [{ docId: 'd1', outletId: 'O-globe', headline: 'Hollis asks for a meeting', quote: null, channel: 'national', week: 1, kind: 'press_release' }];
    for (const [path, amount, reason] of reasons) applyDelta(x.state, { path, amount, reason, noCurve: true });
    await x.endWeek();
    return x.state.lastWrap.summary;
  };
  for (const k of [0, 1, 2]) {
    assert.match(await told('flop', [['local', -1, 'Press release (Flop)'], ['press', -0.5, 'Press release (Flop)']], k), BADLY);
    assert.match(await told('success', [['local', 2, 'Press release (Success)']], k), /Park Street plant/);
    assert.doesNotMatch(await told('success', [['local', 2, 'Press release (Success)'], ['whip', -6, 'Press release: off the party line']], k), WELL);
  }
});

test('a turn that changed the player\'s own place says so first, in the summary and in what is sent', async () => {
  // a general election in the first week of the turn, with no standing at home and with a great deal of it
  const night = async (seed, local) => {
    const g = await twoWeeks({ seed });
    g.state.player.meters.local = local;
    g.state.electionDue = { week: 1, cause: 'timing', called: 0 };
    const calls = gmWith(g, () => null);
    await g.endWeek();
    return { g, sum: g.state.lastWrap.summary, ctx: turnCalls(calls)[0].payload.ctx };
  };
  const lost = await night(11, 0);
  assert.equal(lost.g.state.player.position, 'candidate');
  assert.match(lost.sum, /^You lost Peterborough in the general election, by [\d,]+ votes\. The country voted\. The [A-Z]/);
  assert.ok(wordCount(lost.sum) <= WORLD_WORDS.week_summary, lost.sum);
  assert.match(lost.ctx.you.turning_point[0], /^You lost Peterborough in the general election, by [\d,]+ votes$/);
  // several papers lead on the defeat; one account of it is enough
  assert.ok(lost.g.state.press.feed[2].pages.filter((x) => x.lead.tag === 'player').length > 1);
  assert.equal(lost.ctx.stories.filter((x) => /Hollis/.test(x.subject)).length, 1);
  const held = await night(7, 95);
  assert.equal(held.g.state.player.position, 'mp');
  assert.match(held.sum, /^You won Peterborough in the general election, by [\d,]+ votes\. The country voted\. /);
  assert.match(held.ctx.you.turning_point[0], /^You won Peterborough /);
  // and a turn that changed nothing of the kind says nothing of it
  const g = await twoWeeks(), calls = gmWith(g, () => null);
  await g.endWeek();
  assert.ok(!('turning_point' in turnCalls(calls)[0].payload.ctx.you));
});

test('a general election: the riding paper leads on the count at home, and the panel has whoever ran against the player', async () => {
  const world = await getWorld(), n = (x) => x.toLocaleString('en-CA');
  const night = async (seed, { local = 50, over = {}, release = false, contest = null } = {}) => {
    const g = await newGame(world, { ...applyArchetype(world, 'pc_peterborough_teacher'), ...over }, { seed, gmMode: 'mock', store: memoryStore(), mockOptions: { desk: true } });
    g.noAutosave = true;
    const calls = gmWith(g, () => null);
    g.state.player.meters.local = local;
    g.state.electionDue = { week: 1, cause: 'timing', called: 0 };
    if (contest) g.state.player.contest = { ...g.state.player.contest, ...contest };
    if (release) { g.state.player.docs.d1 = { id: 'd1', kind: 'press_release', week: 1, status: 'applied', title: 'The Park Street plant', text: RELEASE, brief: { issue: { id: 'unemployment' } }, result: { band: 'success', Q: 0.7 } }; g.state.press.playerStories[1] = [{ docId: 'd1', outletId: `O-local-${g.state.player.ridingId}`, headline: 'Hollis asks for a meeting on Park Street', quote: null, channel: 'local', week: 1, kind: 'press_release' }]; }
    await g.endWeek();
    const s = g.state;
    const page = s.press.feed[s.week].pages.find((x) => /^O-local-/.test(x.outlet.id));
    return { s, page, lead: page.lead, mine: s.elections.find((x) => x.kind === 'general').mine, people: s.lastWrap.people, ctx: turnCalls(calls)[0].payload.ctx };
  };
  const counted = ({ mine, lead }) => { for (const b of mine.ballot) assert.ok(lead.body[0].includes(b.name) && lead.body[0].includes(n(b.votes)), `${b.name}: ${lead.body[0]}`); };
  // the player held the seat: the paper says so, whatever else the player gave it that week
  for (const release of [false, true]) {
    const { s, page, lead, mine, people, ctx } = await night(7, { local: 95, release }), [own, second] = mine.ballot;
    assert.equal(own.id, s.player.id);
    assert.equal(lead.headline, `Hollis wins Peterborough by ${n(mine.marginVotes)} votes`);
    assert.deepEqual([lead.tag, lead.photo.id, lead.kicker], ['player', s.player.id, 'ELECTION']);
    counted({ mine, lead });
    assert.ok(!/made no public statement|put out a statement/.test(lead.body.join(' ')), 'and not that the week was quiet');
    if (release) assert.ok(page.stories.some((x) => x.docId === 'd1'), 'the release is in the paper as well');
    const x = people[0];
    assert.equal(x.name, second.name, 'the panel opens on whoever came second');
    assert.ok(x.text.includes('in Peterborough') && x.text.includes(n(own.votes)) && x.text.includes(n(second.votes)), x.text);
    const editor = people.find((y) => y.kind === 'press');
    if (editor) assert.ok(editor.text.includes('Hollis wins Peterborough') && !/release/.test(editor.text), editor.text);
    // and the request has the same facts
    const story = ctx.stories.find((y) => /Hollis wins Peterborough/.test(y.subject));
    assert.ok(story.facts.some((f) => f.includes(second.name) && f.includes(n(second.votes))), story.facts.join(' | '));
    assert.equal(ctx.people[0].name, second.name);
  }
  // the player lost it: who took it, and by how much
  const lost = await night(11, { local: 0 }), [winner, own] = lost.mine.ballot;
  assert.equal(own.id, lost.s.player.id);
  assert.match(lost.lead.headline, /Hollis/);
  assert.equal(lost.people[0].name, winner.name);
  assert.ok(lost.people[0].text.includes(n(winner.votes)) && lost.people[0].text.includes(n(own.votes)), lost.people[0].text);
  // a candidate who had beaten the sitting member at the nomination meeting is the name on the ballot, not the member
  const fresh = await night(8, { local: 90, over: { position: 'candidate' }, contest: { kind: 'general', nominated: true, beat: 'npc_bill_domm' } });
  assert.equal(fresh.s.player.position, 'mp');
  assert.deepEqual([fresh.mine.ballot[0].id, fresh.lead.headline, fresh.people[0].name], [fresh.s.player.id, `Hollis wins Peterborough by ${n(fresh.mine.marginVotes)} votes`, fresh.mine.ballot[1].name]);
  assert.ok(!fresh.mine.ballot.some((b) => b.name === 'Bill Domm'));
  // the player was not on the ballot: the paper still has the count, and nobody is said to have run against the player
  for (const over of [{ position: 'senator' }, { position: 'staffer', party: 'LIB' }]) {
    const x = await night(9, { over }), first = x.mine.ballot[0];
    assert.ok(!x.mine.ballot.some((b) => b.id === x.s.player.id));
    assert.equal(x.lead.headline, `${first.name.split(' ').pop()} wins Peterborough by ${n(x.mine.marginVotes)} votes`);
    assert.equal(x.lead.tag, 'riding');
    assert.ok(!x.lead.photo || x.lead.photo.name === first.name, x.lead.photo?.name);
    counted(x);
    assert.ok(!x.people.some((y) => x.mine.ballot.some((b) => b.name === y.name)));
  }
});

test('what the record says of the player is said to them in its own grammar, and an outcome needs no verdict', async () => {
  const g = await game();
  const say = (...es) => { g.state.live = { log: es.map((e) => ({ week: 1, ...e })) }; return turningPoints(g.state, g.world, [1]).map((x) => x.say); };
  assert.deepEqual(say({ kind: 'qp', what: 'asked John Crosbie, the Minister of Finance, about interest rates in Question Period on Tuesday', won: true }), []);
  assert.deepEqual(say({ kind: 'office', won: true, what: 'was sworn in as Minister of State (Fitness)' }), ['You were sworn in as Minister of State (Fitness)']);
  assert.deepEqual(say({ kind: 'party', what: 'was expelled from the Liberal caucus and now sits as an independent' }), ['You were expelled from the Liberal caucus and now sit as an independent']);
  // the greatest first, and no more than two; a bid for a convention is not a party joined
  assert.deepEqual(say({ kind: 'convention', what: 'joined the Halifax committee bidding for the Liberal policy convention' }, { kind: 'seat', won: true, what: 'won the Peterborough by-election' }, { kind: 'race', won: true, what: 'won the PC leadership on the second ballot' }, { kind: 'office', won: true, what: 'was sworn in as Prime Minister at Rideau Hall' }), ['You were sworn in as Prime Minister at Rideau Hall', 'You won the PC leadership on the second ballot']);
  assert.equal(youDid({ what: 'lent their name to the party\'s candidate in the next riding' }), 'lent your name to the party\'s candidate in the next riding');
  for (const what of ['won the Peterborough by-election', 'lost the PC leadership to Joe Clark, who won on the third ballot', 'left the ministry (Treasury Board)', 'cast the deciding free vote: the government survived 140 to 139']) for (const won of [true, false]) assert.equal(cameOff({ what, won }), '', what);
  assert.equal(cameOff({ what: 'fought the televised leaders\' debate by staying above it', won: true }), ', and it worked');
  assert.equal(cameOff({ what: 'backed the Halifax bid for the Liberal policy convention', won: false }), ', and it did not come off');
  assert.equal(cameOff({ what: 'held a press conference' }), '');
});

test('a reason from the ledger is a clause, and the names in it stay as they are written', () => {
  for (const subject of ['The Royal Canadian Legion branch would like a speaker', 'Agnes Brown needs a passport by Friday', 'A school in Peterborough asks for a flag'])
    assert.deepEqual(reasonOf(`Correspondence: ${subject}`), ['because', `your office dealt with a letter ("${subject}")`]);
  assert.deepEqual(reasonOf('Unbooked hours'), ['because', 'you left some hours free']);
});

test('the player\'s own words go out whole, and what was private is marked so', async () => {
  const g = await twoWeeks();
  const calls = gmWith(g, (ctx) => answer(ctx));
  const doc = (id, kind, text, title) => { g.state.player.docs[id] = { id, kind, week: 1, status: 'judged', title, text, brief: {}, result: { band: 'success', Q: 0.7, weakest: 'The opening is slow.', strongest: 'The line about the families.' } }; };
  doc('d1', 'press_release', RELEASE, 'The Park Street plant');
  doc('d2', 'caucus_speech', 'Colleagues, I will say in this room what I will not say outside it. We are losing the towns.', null);
  await g.endWeek();
  const { ctx } = turnCalls(calls)[0].payload;
  const one = ctx.you.wrote.find((x) => x.title === 'The Park Street plant');
  assert.equal(one.text.join('\n\n').replace(/\s+/g, ' ').trim(), RELEASE.replace(/\s+/g, ' ').trim(), 'every word of it');
  assert.ok(one.quotes.some((q) => /hundred and forty families/.test(q)), 'the lines a paper can quote are the player\'s own sentences');
  assert.ok(!one.quotes.some((q) => /^PETERBOROUGH, June/.test(q)), 'and not the dateline');
  assert.equal(one.private, undefined);
  const two = ctx.you.wrote.find((x) => /in this room/.test(x.text.join(' ')));
  assert.equal(two.private, true);
  for (const x of ctx.stories) assert.doesNotMatch(JSON.stringify(x), /in this room|losing the towns/, 'a private word is in no paper');
  // however much was written in a turn, nine thousand characters of it go, and the request keeps its size
  g.nextWeek();
  const long = Array.from({ length: 12 }, (_, i) => `${'We have asked for a date and a figure, and we were sent a brochure about another canal. '.repeat(7)}Point ${i + 1}.`).join('\n\n');
  for (const [i, kind] of ['press_release', 'op_ed', 'debate_speech'].entries()) { doc(`long${i}`, kind, long, `Piece ${i + 1}`); g.state.player.docs[`long${i}`].week = g.state.week; }
  await g.endWeek();
  const most = turnCalls(calls)[1].payload.ctx, sent = most.you.wrote.flatMap((x) => x.text).join('').length;
  assert.ok(sent > 8500 && sent <= 9000, `${sent} characters of the player's text`);
  assert.ok(JSON.stringify(most).length < 20000, `${JSON.stringify(most).length} characters of data at the most`);
});

// The riding's paper prints whatever its member puts out. When no other paper leads on the player it leads on that, in
// the desk's words first: so the page the turn is read back from, the summary and the facts that go out all agree.
test('when no other paper leads on the player, the riding\'s own paper does, whoever writes the words', async () => {
  const blank = Object.fromEntries(Object.keys(WORLD_WORDS).map((k) => [k, '']));
  const play = async (reply, { docs = {}, stories = [], before = null } = {}) => {
    const g = await twoWeeks({ seed: 11 });
    const calls = gmWith(g, reply);
    // applied already, so no paper gets the chance to pick it up in this turn
    g.state.player.docs.d1 = { id: 'd1', kind: 'press_release', week: 1, status: 'applied', title: 'The Park Street plant', text: RELEASE, brief: { issue: { id: 'unemployment', title: 'Jobs and unemployment' } }, result: { band: 'success', Q: 0.7 }, ...docs };
    if (stories.length) g.state.press.playerStories[1] = stories;
    if (before) before(g);
    await g.endWeek();
    const s = g.state, pages = s.press.feed[s.week].pages;
    return { s, pages, ctx: turnCalls(calls)[0].payload.ctx, home: pages.find((x) => /^O-local-/.test(x.outlet.id)), view: wrapView(s, g.world) };
  };
  const desk = await play(() => null), cut = await play((ctx) => ({ ...blank, week_summary: answer(ctx).week_summary })), full = await play((ctx) => answer(ctx));
  for (const x of [desk, cut, full]) {
    assert.equal(x.home.lead.tag, 'player');
    assert.equal(x.view.reveal.outlet.id, x.home.outlet.id, 'the review shows that page');
    assert.equal(x.home.stories.filter((y) => y.tag === 'player').length, 0, 'the same release is not a small item as well');
    assert.ok(x.home.stories.some((y) => y.tag === 'riding' && y.body.join('').length > 30), 'the riding\'s own news moves down the page');
    assert.equal(x.s.press.frontPages[2].find((y) => y.outletId === x.home.outlet.id).headline, x.home.lead.headline);
    assert.ok(x.s.press.feed[2].ticker.some((y) => y.plain === x.home.lead.headline));
  }
  const L = desk.home.lead, text = L.body.join('\n');
  assert.equal(L.headline, 'The Park Street plant');
  assert.match(L.body[0], /^Peg Hollis, the member for Peterborough, said this week: "A hundred and forty families/);
  assert.ok(text.split(/\s+/).length > 80, `a story, not a line: ${text}`);
  assert.doesNotMatch(text, /PETERBOROUGH, June|undefined|null|\.\.|""/);
  for (const q of [...`${L.deck || ''}\n${text}`.matchAll(/"([^"]{20,})"/g)].map((m) => m[1])) assert.equal(`${L.deck || ''}\n${text}`.split(q).length, 2, `said once: ${q}`);
  assert.deepEqual(cut.home, desk.home, 'and the same page when only the summary came');
  assert.match(full.home.lead.headline, /^A new headline for story 1/);
  assert.match(desk.s.lastWrap.summary, /The Peterborough Examiner led with/, desk.s.lastWrap.summary);
  assert.match(desk.ctx.you.wrote[0].landed, /^well; only The Peterborough Examiner took it up/);
  assert.equal(desk.ctx.stories[0].paper, 'The Peterborough Examiner');
  assert.match(desk.ctx.stories[0].subject, /press release "The Park Street plant"/);

  // a paper that did pick it up leads on it, and the riding's page keeps the riding's news
  const globe = await play(() => null, { stories: [{ docId: 'd1', outletId: 'O-globe', headline: 'Hollis speaks up for Park Street', quote: null, channel: 'national', week: 1, kind: 'press_release' }] });
  const front = globe.pages.find((x) => x.outlet.id === 'O-globe');
  assert.equal(front.lead.tag, 'player');
  assert.notEqual(globe.home.lead.tag, 'player');
  // the story it would have led on moves down the page, with its text
  for (const x of front.stories) assert.ok(x.body.join(' ').split(/\s+/).length > 5, `a headline with nothing under it: ${x.headline}`);
  // what was said behind closed doors is on no page
  for (const kind of ['caucus_speech', 'pitch_letter', 'letter_private']) {
    const shut = await play(() => null, { docs: { kind } });
    assert.notEqual(shut.home.lead.tag, 'player');
    assert.doesNotMatch(JSON.stringify(shut.pages), /Park Street|hundred and forty families/, `${kind}: not even a small item`);
  }
  // nor does a paper lead on a line that accuses somebody
  const wild = await play(() => null, { docs: { text: 'Pierre Trudeau is a crook who should be in jail for what he did to this town and its people.' } });
  assert.notEqual(wild.home.lead.tag, 'player');
});

// The line from the doors stands beside the front page, in the riding's paper and in the review. A page that leads on the
// member has been read: nobody then says that the name hardly came up, or that the member was not seen.
test('the talk at the doors agrees with the front page beside it', async () => {
  const DENIED = /hardly came up|had not seen much of the member/;
  const beside = (g) => { const pages = g.state.press.feed[g.state.week].pages, home = pages.find((x) => /^O-local-/.test(x.outlet.id)); return { led: pages.filter((x) => x.lead.tag === 'player').map((x) => x.outlet.id), home, texts: [g.state.lastWrap.doorstep, ...home.stories.filter((x) => x.headline === 'On the doorstep').flatMap((x) => x.body), ...(home.lead.tag === 'riding' ? home.lead.body : [])] }; };
  const release = (g, week = g.state.week, i = week) => { g.state.player.docs[`r${i}`] = { id: `r${i}`, kind: 'press_release', week, status: 'applied', title: `The Park Street plant, ${i}`, text: RELEASE, brief: { issue: { id: 'unemployment', title: 'Jobs and unemployment' } }, result: { band: 'success', Q: 0.7 } }; };
  // a release each turn and nothing else done, as the player had it six turns running, with a reply and without one
  for (const reply of [() => null, (ctx) => answer(ctx)]) {
    const g = await twoWeeks({ seed: 7 }), said = [];
    gmWith(g, reply);
    for (let t = 0; t < 6; t++) {
      if (t) g.nextWeek();
      release(g);
      await g.endWeek();
      const { led, texts } = beside(g);
      assert.ok(led.some((id) => /^O-local-/.test(id)), 'the riding\'s paper leads on the member');
      assert.equal(texts.length, 2, 'the line stands in the review and in its box on the page');
      assert.equal(texts[0], texts[1]);
      for (const x of texts) assert.doesNotMatch(x, DENIED);
      assert.match(texts[0], /Peterborough.*\bmember\b.*[.]$/);
      said.push(texts[0]);
    }
    assert.ok(new Set(said).size >= 3, `not one line for all six turns: ${said.join(' | ')}`);
  }
  // seen in public with nothing on paper: the riding's paper takes it up only when a story comes, and the line follows it
  const seen = async (reply) => { const g = await twoWeeks({ seed: 7 }); gmWith(g, reply); (g.state.live ||= { log: [] }).log.push({ week: 1, kind: 'press', what: 'held a press conference on the Park Street plant' }); await g.endWeek(); return beside(g); };
  const [none, came] = [await seen(() => null), await seen((ctx) => answer(ctx))];
  assert.deepEqual(none.led, []);
  for (const x of none.texts.filter((y) => /^(?:At|Around)|plainer/.test(y))) assert.match(x, DENIED, 'where no page leads on the member, a quiet week is a quiet week');
  assert.equal(came.home.lead.tag, 'player');
  for (const x of came.texts) assert.doesNotMatch(x, DENIED);
  // another paper leads on the member, from the first week of the turn: the review shows that page
  const g = await twoWeeks({ seed: 7 });
  release(g, 1);
  g.state.press.playerStories[1] = [{ docId: 'r1', outletId: 'O-globe', headline: 'Hollis speaks up for Park Street', quote: null, channel: 'national', week: 1, kind: 'press_release' }];
  await g.endWeek();
  const globe = beside(g);
  assert.deepEqual(globe.led, ['O-globe']);
  for (const x of globe.texts) assert.doesNotMatch(x, DENIED);
});

test('a story about the player\'s own piece is sent with the facts of its own matter, and a death with no poll', async () => {
  const sent = async (doc) => {
    const g = await twoWeeks({ seed: 11 });
    const calls = gmWith(g, () => null);
    g.state.player.docs.d1 = { id: 'd1', kind: 'press_release', week: 1, status: 'applied', brief: { issue: { id: 'mortgage_deductibility', title: 'Mortgage interest and property tax credit' } }, result: { band: 'success', Q: 0.7 }, ...doc };
    await g.endWeek();
    return { ctx: turnCalls(calls)[0].payload.ctx, home: g.state.press.feed[2].pages.find((x) => /^O-local-/.test(x.outlet.id)) };
  };
  const lock = await sent({ title: 'Hollis asks Ottawa for the Lift Lock repairs', text: 'The Lift Lock brings business to our marinas and our shops on George Street. I asked the Minister of the Environment today to fund the repairs before next season.' });
  const [one] = lock.ctx.stories;
  assert.match(one.subject, /Lift Lock/);
  assert.doesNotMatch(JSON.stringify(one), /mortgage|renters/i, 'the subject the aide suggested is not in it');
  assert.ok(one.facts.includes('the minister on that file is John Allen Fraser, Minister of the Environment'), one.facts.join('\n'));
  assert.doesNotMatch(lock.home.lead.body.join('\n'), /mortgage|renters/i);
  assert.match(lock.home.lead.body.join('\n'), /John Allen Fraser/, 'the desk\'s own story says it too');
  const credit = await sent({ title: 'A credit for the people who pay the mortgage', text: 'The mortgage interest credit will put money back in the hands of families in this city, and I will vote for it in the fall.' });
  assert.match(credit.ctx.stories[0].facts.join('\n'), /deduct mortgage interest and property tax/);
  assert.ok(!credit.ctx.stories.slice(1).some((x) => /Mortgage interest/.test(x.subject)), 'and no second paper leads on that one');
  // Senator Wagner died in the week of 9 July 1979
  const g = await twoWeeks({ seed: 7 }), calls = gmWith(g, () => null);
  for (let i = 0; i < 3; i++) { await g.endWeek(); if (i < 2) g.nextWeek(); }
  const death = turnCalls(calls).flatMap((c) => c.payload.ctx.stories).find((x) => /dies$/.test(x.subject));
  assert.ok(death, 'the death is a story of that turn');
  assert.doesNotMatch(death.facts.join('\n'), /Gallup|per cent|the Liberals:/, death.facts.join('\n'));
});

test('the stories do not go round in a circle, and none of them says what the player did not do', async () => {
  let stories = 0, back = 0, twice = 0;
  for (const seed of [2, 7]) {
    const g = await twoWeeks({ seed }), calls = gmWith(g, () => null), before = [];
    for (let i = 0; i < 8; i++) {
      await g.endWeek();
      const now = turnCalls(calls)[i].payload.ctx.stories;
      for (const x of now) { stories++; if (before.slice(-2).some((b) => b.includes(x.subject))) back++; if (before.at(-1)?.includes(x.subject)) twice++; assert.doesNotMatch(JSON.stringify(x), /the member (?:promised|took|found|told)|member's office/, x.subject); }
      before.push(now.map((x) => x.subject));
      if (now.some((x) => x.paper === 'The Peterborough Examiner')) assert.equal(now.at(-1).paper, 'The Peterborough Examiner', 'the riding\'s small news is the last and the shortest');
      g.nextWeek();
    }
    assert.ok(g.state.press.told.length <= 2 && g.state.press.told.flat().length <= 8, 'little is kept for it');
  }
  // a player who does nothing leaves all three stories to the five or six matters on the front pages
  assert.ok(stories >= 40 && back <= stories / 4 && twice <= stories / 12, `of ${stories} stories ${back} were told in one of the two turns before, ${twice} in the last`);
});

test('the columnists write about three different matters with two sides to them, and never about a death', async () => {
  const g = await twoWeeks({ seed: 7 }), calls = gmWith(g, () => null);
  for (let i = 0; i < 4; i++) {
    await g.endWeek();
    const s = g.state, list = columnSubjects(s.press.plans[s.week].stories), { ctx } = turnCalls(calls)[i].payload;
    assert.ok(list.length >= 3 && list.slice(0, 3).every((x) => x.issueId), `week ${s.week}: the files of the day come before a parade`);
    assert.ok(!list.some((x) => /dies/.test(x.title)));
    const columns = s.lastWrap.commentary.filter((c) => c.kind === 'column').map((c) => c.text);
    assert.equal(columns.length, 3);
    for (const t of columns) assert.doesNotMatch(t, /Wagner dies|Dominion Day/, t);
    // the one the game master writes takes the place of the first: it is on none of the others' matters, nor on a story's
    assert.ok(!list.slice(1, 3).some((x) => x.title === ctx.column.subject), `${ctx.column.subject} is taken by another columnist`);
    assert.ok(!ctx.stories.some((x) => x.subject === ctx.column.subject));
    if (i < 3) g.nextWeek();
  }
});

test('the line from the wire brings news that does not stand beside it already', async () => {
  const g = await twoWeeks({ seed: 7 }), calls = gmWith(g, () => null);
  let own = 0, beside = 0;
  for (let i = 0; i < 6; i++) {
    await g.endWeek();
    const facts = turnCalls(calls)[i].payload.ctx.world?.facts || [], panel = (g.state.lastWrap.institutions || []).map((x) => x.text.slice(0, 60));
    const there = facts.map((f) => panel.some((x) => f.startsWith(x)));
    assert.ok(facts.length <= 4 && (there.indexOf(true) < 0 || !there.slice(there.indexOf(true)).includes(false)), `news of its own comes first: ${facts.join(' | ')}`);
    if (there.filter((x) => !x).length >= 2) { own++; assert.ok(!there.includes(true), facts.join(' | ')); } else if (there.includes(true)) beside++;
    if (i < 5) g.nextWeek();
  }
  assert.ok(own > 0 && beside > 0, `${own} turns with news of its own, ${beside} that need the panel's`);
});

test('a letter from somebody whose last call went unanswered knows it', async () => {
  const g = await twoWeeks({ seed: 7 }), calls = gmWith(g, () => null);
  let seen = 0;
  for (let i = 0; i < 6; i++) {
    await g.endWeek();
    const { ctx } = turnCalls(calls)[i].payload, again = ctx.people.find((x) => x.did === 'has left word a second time');
    if (ctx.letter && again?.name === ctx.letter.from) { seen++; assert.match(ctx.letter.facts.join('\n'), /never called back/); }
    if (i < 5) g.nextWeek();
  }
  assert.ok(seen > 0, 'it happens to a player who calls nobody');
});

test('what is said to be still open can still be done in the next turn', async () => {
  const g = await twoWeeks({ seed: 7 });
  const calls = gmWith(g, () => null);
  const ask = (id, name, due, more = {}) => ({ id, kind: 'passport', subject: `${name} needs a passport by Friday`, text: 'The application is lost.', who: { name, gender: 'f', role: '' }, best: 'call', stakes: 1, week: 0, due, status: 'open', ...more });
  g.state.player.office.requests = [ask('r1', 'Ada Late', 2), ask('r2', 'Edna Letter', 3, { aide: { held: true, name: 'Lois Reid' } }), ask('r3', 'Cora Intime', 4)];
  await g.endWeek();
  const { ctx } = turnCalls(calls)[0].payload, { summary } = g.state.lastWrap;
  assert.equal(g.state.player.office.requests.find((x) => x.id === 'r1').status, 'open', 'she is waiting still, and gives up when the next turn opens');
  const open = ctx.advice.still_open.join('\n');
  assert.doesNotMatch(open, /Ada Late/); assert.match(open, /Cora Intime \(she\)/);
  const [cora, edna] = ['Cora Intime', 'Edna Letter'].map((x) => open.indexOf(x));
  assert.ok(edna < 0 || cora < edna, 'who has had no word at all comes first');
  assert.doesNotMatch(summary, /Ada Late|Edna Letter/); assert.match(summary, /Cora Intime/, summary);
  // nothing that can still be answered: nobody is named, and no request is offered
  const h = await twoWeeks({ seed: 7 }), seen = gmWith(h, () => null);
  h.state.player.office.requests = [ask('r1', 'Ada Late', 2)];
  const real = h.gm.call; h.gm.call = (k, p, o) => { if (k === 'world_turn') h.kept = p.ctx; return real(k, p, o); };
  await h.endWeek();
  if (!h.state.player.office.requests.some((x) => x.status === 'open' && x.due > h.state.week)) assert.ok(!h.kept.advice.can_do?.includes('answer an open request'));
  assert.doesNotMatch(h.state.lastWrap.summary, /Ada Late/); assert.equal(turnCalls(seen).length, 1);
});

test('something very big keeps the front pages, the riding\'s paper with them', async () => {
  const g = await game({ seed: 7 });
  const calls = gmWith(g, (ctx) => answer(ctx));
  for (let i = 0; i < 60 && !g.state.press.feed[g.state.week]?.pages.some((x) => x.lead.tier === 'mega'); i++) {
    if (g.state.phase === 'wrap') g.nextWeek();
    g.state.player.docs[`d${i}`] = { id: `d${i}`, kind: 'press_release', week: g.state.week, status: 'applied', title: `The Park Street plant, letter ${i}`, text: RELEASE, brief: {}, result: { band: 'success', Q: 0.7 } };
    await g.holdWeek();
  }
  const s = g.state, pages = s.press.feed[s.week].pages, big = pages.find((x) => x.lead.tier === 'mega');
  assert.ok(big, 'a very big event came');
  assert.equal(wrapView(s, g.world).reveal.lead.tier, 'mega', 'the review shows it');
  const home = pages.find((x) => /^O-local-/.test(x.outlet.id));
  assert.doesNotMatch(home.lead.headline, /Park Street/, 'and nobody leads on a press release that day');
  assert.ok(!turnCalls(calls).at(-1).payload.ctx.stories.some((x) => x.paper === home.outlet.name && /Park Street/.test(x.subject)));
});

test('a line that accuses a real person is never handed to a paper to print', async () => {
  const g = await twoWeeks();
  const calls = gmWith(g, (ctx) => answer(ctx));
  const text = 'I will say it plainly: Pierre Trudeau is a crook who should be in jail for what he did to this town. The plant on Park Street needs a buyer before the snow comes, and nobody in Ottawa is looking for one.';
  g.state.player.docs.d1 = { id: 'd1', kind: 'press_release', week: 1, status: 'judged', title: 'The Park Street plant', text, brief: {}, result: { band: 'success', Q: 0.7, flags: [] } };
  await g.endWeek();
  const { ctx } = turnCalls(calls)[0].payload;
  assert.match(ctx.you.wrote[0].text.join(' '), /crook/, 'the player\'s own page may still speak of it');
  for (const q of [...ctx.you.wrote[0].quotes, ...ctx.stories.flatMap((x) => x.quotes)]) assert.doesNotMatch(q, /crook|jail/);
  assert.ok(ctx.you.wrote[0].quotes.some((q) => /Park Street needs a buyer/.test(q)));
});

test('a private word that fell due in the first week of a turn is not lost', async () => {
  let kept = 0;
  for (const seed of [3, 7, 11, 19]) {
    const g = await twoWeeks({ seed });
    for (let i = 0; i < 6; i++) {
      await g.endWeek();
      const [a, b] = [g.state.week - 1, g.state.week].map((k) => g.state.wraps[k]?.advice);
      if (a && !b) assert.fail('the first week\'s word is the turn\'s word');
      if (g.state.lastWrap.advice) { kept++; assert.equal(wrapView(g.state, g.world).advice, g.state.lastWrap.advice); }
      g.nextWeek();
    }
  }
  assert.ok(kept >= 8, `${kept} of 24 turns had a private word`);
});

test('a reporter\'s own article is never written again by anybody else', async () => {
  const g = await asPosition('media');
  const calls = gmWith(g, (ctx) => answer(ctx));
  const mine = 'I sat in the gallery on Tuesday and counted the empty chairs. There were ninety-one of them, and the minister spoke to every one.';
  g.state.player.docs.d1 = { id: 'd1', kind: 'news_story', week: 1, status: 'judged', title: 'Ninety-one chairs', text: mine, brief: {}, result: { band: 'success', Q: 0.8 } };
  g.state.press.playerStories[1] = [{ docId: 'd1', outletId: g.state.player.outlet, headline: 'Ninety-one chairs', quote: null, channel: 'national' }];
  await g.endWeek();
  const { ctx } = turnCalls(calls)[0].payload;
  const paper = g.world.outletById[g.state.player.outlet].name;
  const page = g.state.press.feed[1].pages.find((x) => x.outlet.name === paper);
  if (page?.lead.tag === 'player') { assert.ok(!ctx.stories.some((x) => x.paper === paper)); assert.match(page.lead.body.join(' '), /ninety-one|counted the empty chairs/i); }
  assert.ok(ctx.stories.length >= 1);
});

test('no story in a paper opens on two datelines, whoever wrote it', async () => {
  const { S, touch, art } = await import('../../ui/core.js');
  const { issuesFor } = await import('../../ui/news/issues.js');
  const datelines = (html) => (html.replace(/<[^>]+>/g, '').match(/\b[A-Z][A-Z .'-]{3,}(?:, Ont\.)?(?: \(CP\))?(?: —| -{1,2}|,|\.)(?= )/g) || []);
  const openings = (g) => { S.game = g; S.world = g.world; touch(); return issuesFor(g.state.week).flatMap((x) => x.sections[0].articles).map((a) => ({ a, html: art.articlePage(a).match(/<p class="ap-dropcap">(.*?)<\/p>/s)[1] })); };
  const opens = 'The engineers have put a price on the lock';
  const g = await twoWeeks({ seed: 7 });
  gmWith(g, (ctx) => answer(ctx, { story_1_body: `PETERBOROUGH - ${opens}.\nNobody has said who pays.`, story_2_body: `OTTAWA (CP) -- ${opens}.\nNobody has said who pays.`, story_3_body: `MONTRÉAL — ${opens}.\nNobody has said who pays.` }));
  g.state.player.docs.d1 = { id: 'd1', kind: 'press_release', week: 1, status: 'applied', title: 'The Park Street plant', text: RELEASE, brief: {}, result: { band: 'success', Q: 0.7 } };
  await g.endWeek();
  const came = openings(g).filter((x) => x.html.includes(opens));
  assert.equal(came.length, 3);
  for (const { html } of came) assert.match(html, new RegExp(`^<b class="ap-dateline">[A-Z .'-]+ — </b>${opens}[.]$`), html);
  // a reporter files a piece with the place on it: the paper prints it as filed
  const r = await asPosition('media');
  r.state.player.docs.n1 = { id: 'n1', kind: 'news_story', week: 1, status: 'applied', title: 'Who pays for the lock', text: `OTTAWA — ${opens}.\n\nNobody in the department would say who pays for it.\n\nThe minister is away until Tuesday.`, brief: {}, result: { band: 'success', Q: 0.7 } };
  r.state.press.playerStories[1] = [{ docId: 'n1', outletId: 'O-globe', headline: 'Who pays for the lock', quote: null, channel: 'national', week: 1, kind: 'news_story' }];
  await r.endWeek();
  const [mine] = openings(r).filter((x) => x.html.includes(opens));
  assert.ok(mine, 'the reporter\'s own piece is in the paper');
  assert.deepEqual(datelines(mine.html), ['OTTAWA —'], mine.html);
  // and every other story keeps the one that the page sets
  for (const { a, html } of [...openings(g), ...openings(r)]) assert.match(html, /^(?:<b class="ap-dateline">)?[A-Z][A-Z .'-]+ — /, `${a.headline}: ${html.slice(0, 80)}`);
});

test('nothing of the making of it stays in the save', async () => {
  const g = await twoWeeks();
  gmWith(g, (ctx) => answer(ctx));
  await g.endWeek();
  const raw = JSON.stringify(g.state);
  assert.doesNotMatch(raw, /"deeds":/);
  assert.doesNotMatch(raw, /refused_first|too complex|upstream/);
});

test('a story or a letter that came without a usable heading runs under the game\'s own', async () => {
  const g = await twoWeeks();
  let before = null;
  const calls = gmWith(g, (ctx) => { before = g.state.press.feed[g.state.week].pages.map((x) => [x.outlet.name, x.lead.headline]); return answer(ctx, { story_2_headline: 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen', letter_subject: '' }); });
  let ctx = null;
  for (let t = 0; t < 4 && !ctx?.letter; t++) { if (t) g.nextWeek(); await g.endWeek(); ctx = turnCalls(calls).at(-1).payload.ctx; }
  assert.ok(ctx.letter, 'somebody writes within four turns');
  const paper = ctx.stories.find((x) => x.slot === 'story_2').paper;
  const lead = g.state.press.feed[g.state.week].pages.find((x) => x.outlet.name === paper).lead;
  assert.equal(lead.headline, before.find(([name]) => name === paper)[1]);
  assert.match(lead.body[0], /^This is the first paragraph of story 2/);
  g.nextWeek();
  const slip = g.state.inbox.slips.find((x) => /^I have a seat to fill on Wednesday/.test(x.text));
  assert.ok(slip, 'the letter that was written is in the tray');
  assert.match(slip.subject, /^\p{Lu}.{3,}/u);
});
