// The record in play (owner, 7 Dec: offices held are asked with their dates, places and banners "so that it can
// factor in to the game more"): how the press and the House describe the player, what the game master is sent,
// expectations in the career ladder, the record's people ringing over the years, errands that grow from it, a
// change of colours, a sitting mayor's council and election, leadership delegates, and the desk's own words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld, holdTo } from './_helpers.js';
import { newGame } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { blankLife } from '../../engine/life.js';
import { newEntry } from '../../engine/record.js';
import { playerTag, adviceHints, deskAdvice, forumSlots, deskForumPost, situation } from '../../engine/copydesk.js';
import { buildPayload, toBody, record as campaignRecord, speakerContext } from '../../engine/gmreq.js';
import { merit } from '../../engine/careers.js';
import { whoOf } from '../../engine/who.js';
import { deskAnswer } from '../../engine/askgm.js';
import { tickFiles } from '../../engine/posfiles.js';
import { tickRecord, recordQuests, raceSupport, presentLean, recordBrief, recordReach } from '../../engine/recordplay.js';
import { reachChance } from '../../engine/conversations.js';
import { chooseRiding } from '../../engine/office.js';
import { SCORE } from '../../engine/rules/writing.js';
import { openRace, enterRace } from '../../engine/continuity.js';
import { judgeInstructions } from '../../../functions/allpol/api/_lib/judge.js';
import * as P from '../../../functions/allpol/api/_lib/prompts/index.js';

const riding = (w, re) => w.ridings.find((r) => re.test(r.name));
async function start(w, c, seed = 6) {
  const g = await newGame(w, c, { seed, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1 }, mockOptions: { desk: true } });
  g.noAutosave = true;
  return g;
}
function mayorOfBrandon(w, over = {}) {
  const c = { name: 'Walter Dyck', position: 'mp', party: 'PC', ridingId: riding(w, /Brandon/).id, life: { ...blankLife(11), styled: 'mr', born: 1921, homeProv: 'MB', hometown: 'Brandon', trade: 'small_business', temper: ['names', 'counts'], want: 'bring_home', job: 'first' }, record: [], ...over };
  c.record.push(Object.assign(newEntry(w, c, 'mayor'), { from: 1971, to: 1977, ended: 'resigned_federal', known: ['the new arena'] }));
  return c;
}
function formerPremier(w, over = {}) {
  const c = { name: 'Ruth Halvorson', position: 'mp', party: 'PC', ridingId: riding(w, /Dauphin/).id, life: { ...blankLife(4), styled: 'mrs', born: 1919, homeProv: 'MB', hometown: 'Dauphin', trade: 'teacher', temper: ['brief', 'hall'], want: 'constitution', job: 'first' }, record: [], ...over };
  c.record.push(Object.assign(newEntry(w, c, 'premier'), { prov: 'MB', from: 1969, to: 1977, banner: 'NDP', ended: 'defeated', known: ['the power corporation'] }));
  return c;
}

test('the press and the House describe the player by the record; the game master is sent it, in every context', async () => {
  const w = await getWorld();
  const g = await start(w, mayorOfBrandon(w));
  const s = g.state;
  assert.equal(playerTag(s, w), 'the member for Brandon—Souris and former mayor of Brandon');
  assert.equal(whoOf(s, w, s.player.id).styled, 'the former mayor of Brandon');
  // the campaign record (world_turn, npc_turn, gm_answer read it)
  const rec = campaignRecord(s, w).player;
  assert.equal(rec.styledAs, 'the former mayor of Brandon');
  assert.match(rec.record[0], /^Mayor of Brandon, from 1971 to 1977, non-partisan \(elected; resigned to run federally\); known for the new arena$/);
  assert.ok(rec.recordPeople.length >= 2 && rec.recordPeople.some((x) => /the player's successor as mayor of Brandon/.test(x)) && rec.recordPeople.some((x) => /beaten by the player/.test(x)));
  assert.match(rec.bio, /Walter Dyck, 58, is the new Progressive Conservative member for Brandon—Souris/);
  assert.match(rec.expectation, /A name to watch/);
  assert.ok(JSON.stringify(rec).length < 3500, 'compact');
  // the judge does not see the campaign record: the record rides in the request, for reactions and advice only
  const doc = g.newDocument('press_release').doc || g.newDocument('press_release');
  const d = s.player.docs[Object.keys(s.player.docs)[0]];
  const pj = buildPayload(s, w, 'judge', { doc: d, text: 'Brandon needs its arena roof and Ottawa should pay its share of it this year.' });
  assert.deepEqual(pj.ctx.speakerRecord, rec.record);
  assert.equal(pj.ctx.context.role, 'backbencher; former mayor of Brandon');
  for (const v of Object.values(pj.ctx.context)) assert.ok(v.length <= 80);
  assert.ok(JSON.stringify(toBody(pj)).includes('speakerRecord'));
  void doc;
  // someone from those years carries the tie on their card (npc_turn), and opens with it at the desk
  const succ = s.player.recordPeople.find((x) => x.role === 'successor');
  const r = g.openThread({ npcId: succ.id, channel: 'phone', topic: 'the arena' });
  if (r.threadId) {
    const pn = buildPayload(s, w, 'npc_turn', { thread: s.threads[r.threadId], text: 'How bad is the roof?', menus: { intents: ['no_change'], deals: [], asks: [] }, exchangeNo: 1, cap: 4 });
    assert.deepEqual(pn.ctx.npc.recordTie, { role: 'successor', office: 'mayor of Brandon', years: 'from 1971 to 1977', place: 'Brandon' });
    const out = await g.sendMessage(r.threadId, 'How bad is the roof, and what does council want from Ottawa?');
    const reply = String(out?.reply?.text || out?.reply || s.threads[r.threadId].exchanges.slice(-1)[0].text);
    assert.match(reply, /old office|successors|ringing back|call/i, 'the successor speaks from the shared past');
  }
  // the server's instructions tell the game master to use it
  const wt = P.KIND_INSTRUCTIONS.world_turn({});
  for (const k of ['THE PLAYER\'S PAST', 'styledAs', 'recordPeople', 'oldColours', 'presentOffice', 'newlyTold', 'untold', 'never add to the record']) assert.ok(wt.includes(k), `world_turn: ${k}`);
  assert.ok(P.KIND_INSTRUCTIONS.npc_turn({}).includes('recordTie') && P.KIND_INSTRUCTIONS.npc_turn({}).includes("The player's past"));
  assert.ok(P.KIND_INSTRUCTIONS.gm_answer({}).includes('recordPeople') && P.KIND_INSTRUCTIONS.gm_answer({}).includes('untold'));
  assert.ok(P.KIND_INSTRUCTIONS.qp_exchange({}).includes('speakerRecord'));
  const ji = judgeInstructions({ doc_kind: 'press_release', request: {} });
  assert.ok(ji.includes('speakerRecord') && /never change a score because of it/.test(ji));
  for (const t of [wt, P.KIND_INSTRUCTIONS.npc_turn({}), ji]) assert.doesNotMatch(t, /Walter Dyck|Halvorson/, 'instructions never carry request text');
  // a newcomer: nothing to describe, and the game master is told what is still untold
  const g2 = await start(w, { name: 'Tom Reid', position: 'candidate', party: 'LIB', ridingId: null, ridingDeferred: true, life: blankLife(2), record: [] });
  const b = recordBrief(g2.state, w);
  assert.equal(b.styledAs, undefined); assert.match(b.untold, /never invent it/); assert.match(b.expectation, /newcomer/);
  assert.equal(playerTag(g2.state, w), 'a candidate still looking for a riding');
});

test('expectations: a former Premier is counted as one and judged against it until it is matched here', async () => {
  const w = await getWorld();
  const g = await start(w, formerPremier(w));
  const p = g.state.player;
  const m0 = merit(g.state, w);
  const bio = m0.terms.find((t) => t.id === 'bio'), ex = m0.terms.find((t) => t.id === 'expectations');
  assert.equal(bio.value, 10, 'the record counts in the biography\'s favour');
  assert.equal(ex.value, -7.5); assert.match(ex.label, /leadership material/);
  p.accomplishments.push({ id: 'a1', week: 1, weight: 1 }, { id: 'a2', week: 1, weight: 1 }, { id: 'a3', week: 1, weight: 1 });
  assert.equal(merit(g.state, w).terms.find((t) => t.id === 'expectations').value, 0, 'matched: the yardstick no longer costs');
  assert.ok(p.meters.leader.liability >= 20, 'and the leader watches someone who has led');
  const fresh = await start(w, { ...formerPremier(w), record: [] });
  assert.equal(merit(fresh.state, w).terms.find((t) => t.id === 'expectations'), undefined, 'nothing is expected of a newcomer');
  // the desk says so, to the game master and in its own advice
  assert.ok(adviceHints(g.state, w).length >= 1);
  p.accomplishments.length = 0;
  assert.ok(adviceHints(g.state, w).some((h) => /watched as leadership material \(the former Premier of Manitoba\)/.test(h)));
  assert.match(deskAdvice(g.state, w), /measured against it|former Premier/);
  const ans = deskAnswer(g.state, w, 'What is my record as a former premier worth here?').join(' ');
  assert.match(ans, /You are the former Premier of Manitoba/); assert.match(ans, /Why Manitoba knows your name/); assert.match(ans, /Career page/);
  // a change of colours (an NDP Premier, a Tory now) is raised in the third week and stays a live story
  assert.equal(p.bannerMismatch.banner, 'NDP');
  await holdTo(g, 4);
  assert.ok(g.state.player.mismatchRaised >= 3);
  assert.ok(g.state.log.some((x) => x.type === 'record_colours' && /under the NDP banner/.test(x.text)));
});

test('the record\'s people ring over the years; errands grow from the record; the forums talk about it', async () => {
  const w = await getWorld();
  const g = await start(w, mayorOfBrandon(w));
  let s = g.state, p = s.player;
  // week 1: the forums talk about the newcomer's past (desk mode)
  const S1 = situation(s, w);
  const slots = forumSlots(s, w, { S: S1, stories: [] }).filter((x) => x.record);
  assert.ok(slots.length >= 2);
  for (const sl of slots) { const t = deskForumPost(s, w, sl, { S: S1 }); assert.match(t, /Walter Dyck/); assert.match(t, /mayor|Brandon/i); assert.doesNotMatch(t, /undefined|\{|\[object/); }
  assert.notEqual(deskForumPost(s, w, slots[0], { S: S1 }), deskForumPost(s, w, slots[1], { S: S1 }));
  // an errand from home is on the desk early, with its reward, and can be taken
  const rq = recordQuests(s, w);
  assert.ok(rq.some((q) => /Brandon needs federal money/.test(q.title)) && rq.some((q) => /An invitation home to Brandon/.test(q.title)));
  await holdTo(g, 4);
  s = g.state; p = s.player;
  const offer = (p.office.questOffers || []).find((q) => String(q.id).startsWith('qr_')) || (p.office.quests || []).find((q) => String(q.id).startsWith('qr_'));
  assert.ok(offer, 'offered in the first weeks');
  if ((p.office.questOffers || []).includes(offer)) { const t = g.takeQuest(offer.id); assert.equal(t.ok, true); assert.ok(Object.keys(t.quest.reward).length >= 1 && t.quest.steps.length >= 1); }
  // the people of the record ring in their turn, for as long as the game runs
  const rang = new Set(), wires = [];
  for (let wk = s.week; wk <= 60; wk++) {
    s.week = wk;
    for (const sl of s.inbox.slips) if (sl.kind === 'record') { rang.add(sl.recordRole); sl.answered = 'R-noted'; }
    for (const o of tickRecord(s, w)) { if (o.slip) rang.add(o.slip.recordRole); if (o.wire) wires.push(o.wire); }
  }
  assert.ok(rang.has('successor') && rang.has('old_opponent'), `rang: ${[...rang]}`);
  assert.ok(wires.some((t) => /old opponent|who lost to Walter Dyck|beaten by Dyck/.test(t)), 'and the old opponent talks to the paper');
  const slip = s.inbox.slips.find((x) => x.kind === 'record');
  assert.ok(slip.subject && slip.text.length > 60 && s.generated[slip.from]);
  assert.doesNotMatch(JSON.stringify(s.inbox.slips.filter((x) => x.kind === 'record')) + wires.join(' '), /scandal|corrupt|bribe|drunk|affair|fraud|embezzl/i, 'nothing in the past is a scandal');
});

test('a former Premier brings delegates to a leadership race; a sitting mayor works with the council they described', async () => {
  const w = await getWorld();
  const g = await start(w, formerPremier(w));
  const s = g.state, p = s.player;
  const rs = raceSupport(s, w);
  assert.ok(rs.bonus >= 8, `bonus ${rs.bonus}`); assert.match(rs.line, /Manitoba are signing up delegates/);
  p.meters.caucus = 60;
  openRace(s, w, 'PC', { cause: 'resignation' });
  assert.equal(enterRace(s, w).ok, true);
  const me = s.races.find((r) => r.party === 'PC').candidates.find((c) => c.id === p.id);
  const plain = 6 + (60 - 35) / 3 + (p.meters.profile || 0) / 8;
  assert.ok(Math.abs(me.support - (plain + rs.bonus)) < 0.01, 'the record is in the count');
  assert.equal(raceSupport((await start(w, { ...formerPremier(w), record: [] })).state, w).bonus, 0);
  // a sitting mayor: the council, the election, the work
  const c = { name: 'Murdoch Fraser', position: 'mayor', party: 'LIB', ridingId: null, ridingDeferred: true, life: { ...blankLife(9), styled: 'mr', born: 1930, homeProv: 'NS', hometown: 'Truro' }, record: [] };
  c.record.push(Object.assign(newEntry(w, c, 'mayor', { current: true }), { from: 1974, council: 'against' }));
  const gm = await start(w, c);
  const q = gm.state.player;
  assert.equal(q.present.council, 'against'); assert.equal(presentLean(gm.state, 'mayor_council'), -1);
  assert.equal(playerTag(gm.state, w), 'the mayor of Truro');
  q.present.council = 'with'; assert.equal(presentLean(gm.state, 'mayor_council'), 1);
  assert.match(recordBrief(gm.state, w).presentOffice, /Mayor of Truro since 1974/);
  // the municipal election nears, and is held
  gm.state.date = '1980-07-23'; gm.state.week = 60;
  assert.ok(tickRecord(gm.state, w).some((o) => o.reminder === 12));
  assert.ok(gm.state.inbox.slips.some((x) => /Truro votes in 12 weeks/.test(x.subject)));
  // batch 8: the mayor's own files hold the same election as a live scene (posfiles.js civic): due on the record's
  // date, fought there, and never counted twice by the record
  const due = gm.state.player.files.civic.dueWeek;
  assert.ok(Math.abs(due - 73) <= 2, `the civic election is due with the record's (${due})`);
  gm.state.date = '1980-10-20'; gm.state.week = 73;
  const out = tickRecord(gm.state, w);
  assert.ok(!out.some((o) => /returned as mayor/.test(o.wire || '')), 'no second, record-side vote');
  gm.state.player.files.civic.dueWeek = gm.state.week;
  const ran = tickFiles(gm.state, w);
  assert.ok(ran.some((t) => /mayor of Truro with [\d.]+ per cent/.test(t)), ran.join(' | '));
  assert.match(q.present.nextElection, /^1983-/);
  assert.deepEqual(gm.invariants(), []);
});

test('credibility and access: the file the office taught, who takes the call, and a town that already knows the player', async () => {
  const w = await getWorld();
  const g = await start(w, formerPremier(w));
  const s = g.state, p = s.player;
  assert.ok(p.fileMastery.constitution >= 60 && SCORE.fileBonus > 0, 'a former Premier writes on the constitution with the file bonus from the first day');
  const fresh = await start(w, { ...formerPremier(w), record: [] });
  // the Premier of the province once led takes the call sooner than a stranger's; the record's own people always do
  const lyon = 'npc_sterling_lyon';
  assert.ok(recordReach(s, w, lyon) >= 0.3);
  assert.equal(recordReach(fresh.state, w, lyon), 0, 'a newcomer has no such claim');
  const someone = p.recordPeople.find((x) => !x.real);
  assert.ok(recordReach(s, w, someone.id) >= 0.6);
  assert.equal(reachChance(s, w, someone.id), 1, 'they are in the Rolodex from the first day');
  // a riding chosen after the start: the old mayor's town knows the name; a stranger's does not
  const c = { name: 'Walter Dyck', position: 'organiser', party: 'PC', ridingId: null, ridingDeferred: true, life: { ...blankLife(11), styled: 'mr', born: 1921, homeProv: 'MB', hometown: 'Brandon' }, record: [] };
  c.record.push(Object.assign(newEntry(w, c, 'mayor'), { from: 1971, to: 1977 }));
  const g1 = await start(w, c), g2 = await start(w, c);
  assert.equal(chooseRiding(g1.state, w, riding(w, /Brandon/).id).ok, true);
  assert.equal(chooseRiding(g2.state, w, riding(w, /Dauphin/).id).ok, true);
  assert.ok(g1.state.player.meters.local >= g2.state.player.meters.local + 5, `${g1.state.player.meters.local} vs ${g2.state.player.meters.local}`);
});
