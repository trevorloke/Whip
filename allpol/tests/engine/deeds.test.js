// What people did about the player this turn, and why (engine/deeds.js). Code decides every deed and every reason, from
// what happened in play; nobody is added to fill the list, and nothing is made up about anybody.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, asPosition, getWorld } from './_helpers.js';
import { weekDeeds, tellPeople, whoIs, cardLine } from '../../engine/deeds.js';
import { settleLocalPeople } from '../../engine/creation.js';
import { card, relOf } from '../../engine/npc.js';
import { wordCount } from '../../engine/util.js';

const people = (s, w, deeds, o) => tellPeople(s, w, deeds, o);
/** Nothing that a program leaves behind when a word is missing. */
const clean = (t) => { assert.equal(typeof t, 'string'); assert.doesNotMatch(t, /undefined|null|NaN|\[object|\s{2}| ,|\.\.|\{|\}/, t); assert.doesNotMatch(t, /(?<!\p{L})[—–]|[—–](?!\p{L})/u, `no dashes but in a riding's name: ${t}`); };
function sound(list) {
  assert.ok(list.length <= 5);
  assert.equal(new Set(list.map((x) => x.name)).size, list.length, 'each person once');
  for (const x of list) {
    clean(x.text); clean(x.did); x.because.forEach(clean);
    assert.ok(new RegExp(`^${x.name}(?:,.{3,70},)? `).test(x.text), `the line begins with the name, and may say who that is: ${x.text}`);
    assert.ok(!x.who || x.text.includes(x.who) || x.because.join(' ').includes(x.who.split(' ').slice(-1)[0]), `the line says who ${x.name} is (${x.who}): ${x.text}`);
    assert.ok(x.because.length >= 1 && x.because.length <= 4, `a deed has its reasons: ${x.text}`);
    assert.ok(wordCount(x.text) <= 60, `${wordCount(x.text)} words: ${x.text}`);
    assert.match(x.text, /[.!?]["']?$/, x.text);
    assert.doesNotMatch(x.did, /[.!?]$/, 'the deed goes into a sentence');
  }
}

test('a constituent nobody called back has done something about it, and the reason is the office\'s silence', async () => {
  const g = await game({ seed: 7 });
  const s = g.state, w = g.world;
  const q = s.player.office.requests.find((x) => x.kind === 'pension') || s.player.office.requests[0];
  assert.ok(q, 'the game opens with a request');
  s.week = q.due + 1; q.status = 'lapsed';
  const list = people(s, w, weekDeeds(s, w));
  sound(list);
  const p = list.find((x) => x.name === q.who.name);
  assert.ok(p, 'the person is on the list');
  assert.match(p.because[0], /^nobody in your office called (her|him) back about /);
  assert.match(p.text, /4 June|11 June/, 'and when the call for help came');
  assert.equal(p.id, null, 'a constituent has no card of their own');
});

test('what the player did for somebody counts, by the way it was done', async () => {
  const g = await game({ seed: 7 });
  const s = g.state, w = g.world;
  const q = s.player.office.requests[0];
  s.player.office.requestLog.push({ week: s.week, subject: q.subject, how: 'call', status: 'solved' }); q.status = 'solved'; q.how = 'call';
  const [p] = people(s, w, weekDeeds(s, w)).filter((x) => x.name === q.who.name);
  assert.ok(p);
  assert.match(p.because[0], /^you called the department /);
  q.status = 'declined'; q.how = 'decline'; s.player.office.requestLog[0].how = 'decline'; s.player.office.requestLog[0].status = 'declined';
  assert.match(people(s, w, weekDeeds(s, w)).find((x) => x.name === q.who.name).because[0], /^you told (her|him) you could not help /);
});

test('a broken promise comes before a lapsed call, and says what was promised', async () => {
  const g = await game({ seed: 7 });
  const s = g.state, w = g.world;
  const to = s.player.people.president, caller = s.player.people.treasurer;
  s.player.promises.push({ id: 'pr1', to, askId: 'A-event', text: 'Appear at an event in their riding', made: s.week, due: s.week, status: 'broken', closedWeek: s.week });
  const slip = { id: 'S-1-9', from: caller, week: 1, kind: 'opener', purpose: 'worries about the donor list', lapseWeek: 1 };
  const list = people(s, w, weekDeeds(s, w, { promises: [{ kind: 'broken', id: 'pr1' }], lapsed: [slip] }));
  sound(list);
  assert.deepEqual(list.slice(0, 2).map((x) => x.id), [to, caller]);
  assert.match(list[0].text, /promised/); assert.match(list[0].text, /event/);
  assert.match(list[1].text, /donor list/); assert.match(list[1].text, /never called back|never rang back/);
});

test('somebody who had no call back and has left word all the same is not said to have given up', async () => {
  const g = await game({ seed: 7 });
  const s = g.state, w = g.world, caller = s.player.people.treasurer;
  const slip = { id: 'S-1-9', from: caller, week: 1, kind: 'opener', purpose: 'worries about the donor list', lapseWeek: 1 };
  s.openersNext = [];
  const gone = people(s, w, weekDeeds(s, w, { lapsed: [slip] })).find((x) => x.id === caller);
  assert.equal(gone.did, 'will not be the first to call again');
  s.openersNext = [{ slotId: 'S-2-1', kind: 'opener', from: caller, purpose: 'worries about the donor list' }];
  const list = people(s, w, weekDeeds(s, w, { lapsed: [slip] })), again = list.find((x) => x.id === caller);
  sound(list);
  assert.equal(again.did, 'has left word a second time');
  assert.match(again.text, /has left word a second time\. (?:He|She) left word because (?:he|she) was worried about the donor list\. You never called back\.$/);
  assert.equal(list.filter((x) => x.id === caller).length, 1);
});

test('a call returns the one that was waiting, from whatever page it was made: nobody the player has telephoned says that nobody called back', async () => {
  const g = await game({ seed: 7 });
  const s = g.state, whip = s.player.people.deputy_whip, treasurer = s.player.people.treasurer;
  const left = (id, from, gatekeeper) => s.inbox.slips.push({ id, from, week: s.week, subject: 'A word before the week', text: 'Please call back this week.', options: ['R-call', 'R-ignore'], lapseWeek: s.week, kind: 'opener', gatekeeper, purpose: 'checks in before the week' });
  left('S-t-1', whip, true); left('S-t-2', treasurer, false);
  const waiting = (id) => g.view('intray').slips.some((x) => x.id === id && !x.answered);
  const line = g.openThread({ npcId: whip, channel: 'phone', topic: 'the vote next week' });
  assert.ok(waiting('S-t-1'), 'an open line is not a call yet');
  await g.sendMessage(line.threadId, 'I will be in my seat for the vote, and I would like ten minutes with the minister before the House rises.');
  assert.ok(!waiting('S-t-1') && waiting('S-t-2'), 'the slip of the one who was called is done with, the other is not');
  await g.holdWeek();
  const remembers = (id) => [...(relOf(g.state, id).memory || []), ...(g.state.pendingRegard || []).filter((x) => x.id === id)].map((m) => m.what).join(' | ');
  assert.doesNotMatch(remembers(whip), /never called back/);
  assert.match(remembers(whip), /you returned the call yourself/, 'and it counts for what a returned call counts');
  assert.match(remembers(treasurer), /never called back/, 'whoever heard nothing still says so');
  const told = g.state.lastWrap.people.find((x) => x.id === whip);
  assert.ok(told, 'the talk is on the page');
  assert.doesNotMatch(`${told.did} ${told.because.join(' ')}`, /called? back|call again/);
});

test('the editor who led on the player has a reason: the piece, that nobody else had it, and the line that was used', async () => {
  const g = await game({ seed: 11 });
  await g.endWeek(); g.nextWeek();
  g.state.player.docs.d1 = { id: 'd1', kind: 'press_release', week: g.state.week, status: 'applied', title: 'The Park Street plant', text: 'A hundred and forty families are waiting to hear whether there is work after Labour Day. They have heard rumours from everybody and a plain answer from nobody.', result: { band: 'success', Q: 0.7 } };
  await g.endWeek();
  const list = g.state.lastWrap.people, x = list.find((y) => y.kind === 'press');
  assert.ok(x, list.map((y) => y.text).join('\n'));
  assert.match(x.did, /^put you on the front page of The Peterborough Examiner$/);
  assert.equal(x.because[0], 'your press release gave the paper something to print, and no other paper had it');
  assert.match(x.because[1], /^the line the paper used: "(?:A hundred and forty families|They have heard rumours)/);
  sound(list);
  // a front page about something else than a piece says what the story is, and quotes no headline: another may stand there in the end
  const lead = { tag: 'player', headline: 'Hollis makes maiden speech in the Commons', byline: { name: 'Ann Bell' }, body: ['Peg Hollis rose in the House of Commons this week.'] };
  const [deed] = weekDeeds(g.state, g.world, { pages: [{ outlet: { id: 'O-globe', name: 'The Globe and Mail' }, lead }] }).filter((y) => y.kind === 'press');
  assert.deepEqual(deed.because, ['the story: Hollis makes maiden speech in the Commons']);
});

test('a talk: how it ended, with the words that were said', async () => {
  const g = await game({ seed: 7 });
  const s = g.state, w = g.world;
  const npc = s.player.people.notable_union;
  const say = (intent, a = 'I am asking the minister for a meeting before Labour Day.', b = 'I would want to see that on paper before I repeat it.') => { s.threads.t1 = { id: 't1', channel: 'phone', npcId: npc, openedWeek: s.week, lastWeek: s.week, status: 'open', topic: 'the plant', dealsAccepted: [], promises: [], exchanges: [{ who: s.player.id, text: a, week: s.week }, { who: npc, text: b, week: s.week, intent, mood: 'guarded' }] }; return people(s, w, weekDeeds(s, w)).find((x) => x.id === npc); };
  const seen = new Set();
  for (const intent of ['no_change', 'warmer', 'cooler', 'refuses', 'ends_meeting', 'offers_deal', 'wants_something', 'will_leak']) {
    const p = say(intent);
    assert.ok(p, intent); seen.add(p.did);
    assert.ok(p.because.some((x) => x.includes('"I would want to see that on paper before I repeat it."')), `${intent}: ${p.because}`);
    assert.ok(p.because.some((x) => x.includes('"I am asking the minister for a meeting before Labour Day."')));
    sound([p]);
  }
  assert.equal(seen.size, 8, 'every ending reads differently');
  // a quotation inside what was said does not break the sentence
  const p = say('no_change', 'How can I help?', 'You asked "How can I help". Put it in writing.');
  assert.ok(p.because.some((x) => x.includes('\'How can I help\'')), p.because.join(' | '));
});

test('a rival for the nomination is one only to somebody who holds a seat or seeks one', async () => {
  for (const position of ['mp', 'candidate', 'senator', 'staffer', 'organiser', 'mla', 'mayor', 'lobbyist', 'union', 'business']) {
    const g = await asPosition(position, 5);
    const s = g.state, w = g.world, runs = ['mp', 'candidate'].includes(position);
    // a player in any position may have chosen a riding, and then knows the people there
    if (!s.player.people.local_rival) settleLocalPeople(s, w, w.ridingById['ON-061']);
    const id = s.player.people.local_rival, name = card(s, w, id).name;
    const all = [1, 2, 3, 4, 5].flatMap((step) => weekDeeds(s, w, { beats: [{ npc: id, step, text: `${name} is seen at every Legion supper` }] }).filter((x) => x.kind === 'beat'));
    assert.equal(all.length, runs ? 5 : 0, `${position}: ${all.map((x) => x.because).join(' | ')}`);
    const said = [whoIs(s, w, id), cardLine(s, w, id)].join(' | ');
    if (runs) assert.match(said, /who wants your nomination/, position);
    else { assert.doesNotMatch(said, /your nomination|until you stumble/, `${position}: ${said}`); assert.ok(whoIs(s, w, id).length > 3, position); }
  }
});

test('a note that was not answered, and one that was', async () => {
  const g = await game({ seed: 7 });
  const s = g.state, w = g.world;
  const npc = s.player.rivals[0];
  const thread = (coldAnswer, more = []) => { s.threads.t2 = { id: 't2', channel: 'note', npcId: npc, openedWeek: s.week, lastWeek: s.week, status: 'open', topic: 'interest rates', dealsAccepted: [], promises: [], unsolicited: true, coldAnswer, exchanges: [{ who: s.player.id, text: 'I would value ten minutes on the interest rate file.', week: s.week }, ...more] }; return people(s, w, weekDeeds(s, w)).find((x) => x.id === npc); };
  assert.match(thread({ week: s.week, reply: true }).did, /called back|rang back/);
  assert.match(thread({ week: s.week, reply: false }).did, /not answered/);
  assert.match(thread({ week: s.week, reply: false, why: ['too short'] }).because.join(' '), /only a line/);
  assert.match(thread({ week: s.week, reply: false, held: true }, [{ who: npc, staff: true, week: s.week, text: 'It is on the desk; we cannot promise a reply.' }]).because.join(' '), /his office replied: "It is on the desk; we cannot promise a reply\."/);
  assert.equal(thread({ week: s.week - 3, reply: true }), undefined, 'last month\'s answer is not this turn\'s news');
});

test('whoever answered on a board is quoted in words of their own, not in the ones they took from the post', async () => {
  const g = await game({ seed: 7 });
  const s = g.state, w = g.world, [a, b] = [s.player.people.president, s.player.people.treasurer];
  (s.playerPosts ||= { weeks: {} }).weeks = { [s.week]: [{ id: 'p1', title: 'The canal', text: 'The canal earns its keep. If the Lift Lock closes, every marina loses its summer.' }] };
  s.press.forum = { [s.week]: [
    { playerPost: true, postId: 'p1', npcId: a, text: 'Peg Hollis says: "If the Lift Lock closes, every marina loses its summer." Good. I will back it in regional caucus if you bring it there.' },
    { playerPost: true, postId: 'p1', npcId: b, text: 'Taking up "every marina loses its summer".' },
  ] };
  const list = people(s, w, weekDeeds(s, w)), of = (id) => list.find((x) => x.id === id);
  sound(list);
  assert.match(of(a).because[1], / wrote: "Good\. I will back it in regional caucus if you bring it there\."$/);
  assert.match(of(b).because[1], / wrote: "Taking up 'every marina loses its summer'\."$/, 'who said nothing else is quoted as it stands');
});

test('nothing happened: the list is empty, and nobody is made up to fill it', async () => {
  const g = await game({ seed: 7 });
  const s = g.state, w = g.world;
  s.player.office.requests = []; s.player.office.requestLog = []; s.openersNext = []; s.threads = {};
  assert.deepEqual(people(s, w, weekDeeds(s, w)), []);
  assert.deepEqual(people(s, w, []), []);
});

test('at most two of a kind, five in all, and the strongest first', async () => {
  const g = await game({ seed: 7 });
  const s = g.state, w = g.world;
  s.player.office.requests = ['Ann Bell', 'Joan Reid', 'Ruth Hart', 'May Lunn'].map((name, i) => ({ id: `q${i}`, kind: ['pension', 'student', 'customs', 'layoff'][i], subject: 'x', text: 'y', who: { name, gender: 'f' }, stakes: [2, 1, 2, 4][i], week: 1, due: s.week - 1, status: 'lapsed' }));
  const to = s.player.people.president;
  s.player.promises.push({ id: 'pr1', to, text: 'Back their point in caucus', made: s.week, due: s.week, status: 'kept', closedWeek: s.week });
  const slips = ['treasurer', 'deputy_whip', 'local_editor'].map((k, i) => ({ id: `S-${i}`, from: s.player.people[k], kind: 'opener', purpose: 'checks in before the week' }));
  const list = people(s, w, weekDeeds(s, w, { promises: [{ kind: 'kept', id: 'pr1' }], lapsed: slips }));
  sound(list);
  assert.equal(list.length, 5);
  assert.equal(list.filter((x) => x.kind === 'request').length, 2);
  assert.equal(list.filter((x) => x.kind === 'call').length, 2);
  assert.ok(list.some((x) => x.name === 'May Lunn'), 'the plant before the student loan');
  assert.equal(new Set(list.filter((x) => x.kind === 'request').map((x) => x.did)).size, 2, 'two people never do the same thing in the same words');
});

test('in play, at every position: each person named is in the game, and every line is whole', async () => {
  for (const position of ['mp', 'senator', 'media', 'mayor', 'lobbyist', 'union']) {
    const g = position === 'mp' ? await game({ seed: 5, settings: { turnWeeks: 2 } }) : await asPosition(position, 5);
    let turns = 0, all = 0;
    for (let t = 0; t < 4; t++) {
      const slip = g.state.inbox.slips.find((x) => x.kind === 'opener' && !x.answered);
      if (slip && t % 2) { const r = g.answerSlip(slip.id); if (r?.threadId) await g.sendMessage(r.threadId, 'Tell me what you need from me and I will tell you what I can do.'); }
      await g.endWeek();
      const list = g.state.lastWrap.people;
      assert.ok(Array.isArray(list), position); sound(list);
      for (const x of list) if (x.id) assert.equal(card(g.state, g.world, x.id)?.name, x.name, position);
      turns++; all += list.length;
      g.nextWeek();
    }
    assert.ok(all >= 1, `${position}: ${all} people in ${turns} turns`);
    assert.equal(g.state.lastWrap.deeds, undefined, 'the raw list is not kept in the save');
  }
  await getWorld();
});
