// Party membership, played through (owner: test from many angles): an independent member and an independent
// candidate play on through a leadership race and a general election; a member crosses and plays on; a suspended
// member plays on. Every view and live scene opens, the state stays sound, and the desk's copy knows what happened.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { openRace, callElection } from '../../engine/continuity.js';
import { mem, joinParty } from '../../engine/membership.js';
import { suspend } from '../../engine/discipline.js';
import { deskAnswer } from '../../engine/askgm.js';
import { deskAdvice } from '../../engine/copydesk.js';

const VIEWS = ['desk', 'intray', 'threads', 'house', 'caucus', 'riding', 'rolodex', 'pulse', 'map', 'chamber', 'career', 'feed', 'papers', 'gossip', 'hansard', 'settings', 'diary', 'polls', 'elections'];
const GOOD = 'I was sent here by the people of the riding, not by a whip. On interest rates my party has stopped listening to the families at home. I remain their member and I will continue to serve every constituent.';

function look(g, label) {
  for (const v of VIEWS) assert.doesNotThrow(() => g.view(v), `${label}: view ${v} (week ${g.state.week})`);
  assert.doesNotThrow(() => g.office(), `${label}: office`);
  assert.doesNotThrow(() => g.party(), `${label}: party`);
  for (const x of g.live()) assert.ok(x.href && x.label && x.note, `${label}: live entry`);
  const qp = g.live('qp');
  if (qp.sitting && !qp.done && g.state.phase === 'open' && qp.turn?.options?.length) assert.equal(g.liveAct('qp', qp.turn.options[0].id).ok, true, `${label}: QP turn`);
  for (const v of g.state.house.pendingVotes) if (g.state.phase === 'open' && (g.state.player.position || 'mp') === 'mp') { assert.doesNotThrow(() => g.view(`vote:${v.id}`)); g.setVote(v.id, g.state.week % 2 ? 'yea' : 'nay'); }
}
async function start(position, seed) {
  const world = await getWorld();
  const base = applyArchetype(world, 'pc_peterborough_teacher');
  const own = world.ridings.find((r) => r.winner1979 === 'PC' && !r.locked && r.mpNpcId);
  const g = await newGame(world, { ...base, ...(position === 'mp' ? {} : { position, ridingId: own.id }) }, { seed, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 2 } });
  g.noAutosave = true;
  return g;
}
async function turns(g, label, n, hooks = {}) {
  for (let t = 0; t < n && !g.state.ending; t++) {
    if (hooks[t]) hooks[t](g);
    look(g, label);
    // anything the game holds for the player is settled as a player would: declined, so the weeks can run
    for (const inv of g.party()?.invitations || []) g.partyAct('invitation', { id: inv.id, how: 'decline' });
    if (g.party()?.courting && !g.party().courting.taken) g.partyAct('court', { side: 'none' });
    const wrap = await g.endWeek();
    assert.ok(wrap, `${label}: a wrap`);
    assert.doesNotThrow(() => g.view('wrap'));
    look(g, `${label} (wrap)`);
    assert.deepEqual(g.invariants().filter((x) => !x.startsWith('plan')), [], `${label}: invariants, week ${g.week}`);
    g.nextWeek();
  }
}

for (const position of ['mp', 'candidate']) {
  test(`an independent ${position} plays on through a leadership race and a general election`, async () => {
    const g = await start(position, 111);
    assert.equal(g.partyAct('leave', { reason: 'riding', text: GOOD }).ok, true);
    await turns(g, `independent ${position}`, 11, { 2: (x) => openRace(x.state, x.world, 'PC', { weeks: 5 }), 5: (x) => callElection(x.state, x.world, { weeks: 6 }) });
    assert.ok(g.state.elections?.some((e) => e.kind === 'general'), 'the election was held');
    assert.equal(g.state.player.party, 'OTH');
    assert.equal(g.party().status, 'independent');
    const last = g.state.elections.filter((e) => e.kind === 'general').slice(-1)[0];
    assert.ok(last, 'a report');
    // whether the seat was won or lost, the character plays on
    assert.ok(['mp', 'candidate'].includes(g.state.player.position));
    assert.ok(g.week >= 20);
  });
}

test('a member who crosses the floor plays on in the new party: its whip, its rooms, its nomination', async () => {
  const g = await start('mp', 113);
  await turns(g, 'tory', 2);
  assert.equal(joinParty(g.state, g.world, 'LIB', { terms: {}, style: 'walk' }).ok, true);
  const a = g.party().aftermath;
  assert.equal(a.kind, 'joined');
  assert.deepEqual(a.moments.map((m) => m.id), ['lobby', 'riding', 'caucus']);
  assert.equal(g.partyAct('aftermath', { id: 'caucus', choice: 'speak', text: 'I came because this caucus listens to the people of Peterborough, and I will work for every one of you on the doorsteps at home.' }).ok, true);
  assert.equal(g.partyAct('aftermath', { id: 'lobby', choice: 'leader' }).ok, true);
  await turns(g, 'grit', 8, { 4: (x) => callElection(x.state, x.world, { weeks: 6 }) });
  assert.equal(g.state.player.party, 'LIB');
  assert.equal(g.party().status, 'member');
  assert.ok(mem(g.state).history.length >= 2);
  assert.ok(g.view('career').partyHistory.some((h) => /Joined the Liberal party/.test(h.text)));
});

test('a suspended member plays on outside the caucus, and the desk knows where they stand', async () => {
  const g = await start('mp', 115);
  await turns(g, 'member', 1);
  assert.equal(suspend(g.state, g.world, { weeks: 6, why: 'hearing', until: 'six weeks without a fresh breach' }).ok, true);
  await turns(g, 'suspended', 3);
  assert.equal(g.party().status, 'suspended');
  const adv = deskAdvice(g.state, g.world);
  assert.match(adv, /outside the Progressive Conservative caucus|way back/i);
  const ans = deskAnswer(g.state, g.world, 'Am I still in my party, and how do I get back into caucus?').join(' ');
  assert.match(ans, /SUSPENDED|suspended/);
  assert.match(ans, /private warning, a formal warning and a hearing/);
});

test('desk-mode copy knows a departure: the papers, the forum talk, the advice and Ask the GM all speak of it', async () => {
  const g = await start('mp', 117);
  await turns(g, 'member', 1);
  g.partyAct('leave', { reason: 'principle', text: GOOD });
  await g.endWeek();
  const s = g.state, wk = s.week;
  const feed = s.press.feed[wk];
  const papers = JSON.stringify(feed.pages);
  assert.match(papers, /sit as an independent|sits as an independent/);
  assert.match(papers, /I was sent here by the people of the riding/, 'the player\'s own words are quoted');
  // a two-week turn: the talk of either week (the phrase ledger does not let the second week repeat the first)
  const forum = [...(s.press.forum[wk - 1] || []), ...(s.press.forum[wk] || [])].map((x) => x.text).join(' ');
  assert.match(forum, /left the Progressive Conservative party to sit as an independent/, 'the forums talk about it');
  const adv = s.lastWrap.advice || deskAdvice(s, g.world);
  assert.match(String(adv), /answer to nobody|personal vote|independent/i);
  const ans = deskAnswer(s, g.world, 'What does sitting as an independent mean for me now?').join(' ');
  assert.match(ans, /you sit as an INDEPENDENT/);
  assert.match(ans, /Party membership has three states/);
  assert.ok(g.view('wrap').party.lines.length >= 1, 'the turn report has it');
});

test('a career moment leads the papers: leaving the party is a front page, not paragraph six', async () => {
  const g = await start('mp', 117);
  await turns(g, 'member', 1);
  g.partyAct('leave', { reason: 'principle', text: GOOD });
  await g.endWeek();
  const feed = g.state.press.feed[g.week];
  const sur = g.state.player.name.split(' ').slice(-1)[0];
  const leads = feed.pages.filter((p) => new RegExp(sur).test(p.lead.headline));
  assert.ok(leads.length >= 2, `the player's departure leads at least two papers: ${feed.pages.map((p) => p.lead.headline).join(' | ')}`);
  const heads = feed.pages.map((p) => p.lead.headline.toLowerCase());
  assert.equal(new Set(heads).size, heads.length, 'each paper its own headline');
  assert.match(leads[0].lead.body.join(' '), /independent/);
});
