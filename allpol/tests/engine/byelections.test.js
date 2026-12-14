// By-elections that never stop (batch 5): vacancies from the NPC lifecycle are called within the legal window, often
// several at once, and each is a live scene the player can contest, work, cover or watch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, drive } from './_helpers.js';
import { tickByElections, BY_WINDOW } from '../../engine/elections.js';
import { byScene, byAct, liveNow } from '../../engine/live.js';

test('at least three by-elections in every four simulated years, on every seed', async () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const g = await game({ seed });
    const { byes } = await drive(g, 16);
    for (let y0 = 1980; y0 + 4 <= 1995; y0 += 4) {
      const n = byes.filter((b) => b.year >= y0 && b.year < y0 + 4).length;
      assert.ok(n >= 3, `seed ${seed}: ${n} by-elections in ${y0}-${y0 + 3}`);
    }
  }
});

test('vacancies are called within the legal window, several on one day', async () => {
  const g = await game({ seed: 9 });
  const s = g.state, w = g.world;
  s.week = 60;
  const rids = Object.keys(s.ridings).filter((r) => s.ridings[r].mp && s.ridings[r].mp !== s.player.id && !r.startsWith('SK')).slice(0, 3);
  rids.forEach((rid, i) => { s.house.byElections[rid] = { ridingId: rid, vacantWeek: 60 + i, status: 'vacant', cause: 'death', formerMp: s.ridings[rid].mp }; s.ridings[rid].mp = null; });
  let called = null;
  for (let wk = 60; wk < 60 + BY_WINDOW.maxWeeks + 2 && !called; wk++) { s.week = wk; const out = tickByElections(s, w); if (out.length) called = { wk, text: out[0].text }; }
  assert.ok(called, 'called within 180 days');
  const bes = rids.map((r) => s.house.byElections[r]);
  const calledNow = bes.filter((b) => b.status === 'called');
  assert.ok(calledNow.length >= 2 || called.wk - 60 < 4, 'the vacancies waiting are called together');
  for (const b of calledNow) { assert.equal(b.pollingWeek, calledNow[0].pollingWeek); assert.ok(b.pollingWeek - b.calledWeek >= 5 && b.calledWeek - b.vacantWeek <= BY_WINDOW.maxWeeks); }
});

test('each by-election is a live scene: contest, work, cover or watch', async () => {
  const g = await game({ seed: 5 });
  const s = g.state, w = g.world;
  const rid = Object.keys(s.ridings).find((r) => s.ridings[r].mp && s.ridings[r].mp !== s.player.id && r.startsWith('ON'));
  s.house.byElections[rid] = { ridingId: rid, vacantWeek: 1, status: 'called', calledWeek: 1, pollingWeek: 6, auto: true, cause: 'appointment', formerMp: s.ridings[rid].mp };
  s.ridings[rid].mp = null;
  // a member works for the party's candidate
  let sc = byScene(s, w, rid);
  assert.equal(sc.role, 'worker');
  assert.ok(sc.candidates.length >= 3 && sc.estimate.length >= 3);
  assert.ok(liveNow(s, w).some((x) => x.href === `#by/${rid}`));
  const r = byAct(s, w, rid, 'doors');
  assert.ok(r.ok && s.house.byElections[rid].playerHours > 0);
  // the Gallery covers it
  s.player.position = 'media';
  assert.equal(byScene(s, w, rid).role, 'press');
  assert.ok(byAct(s, w, rid, 'interview').ok);
  // an organiser stands
  s.player.position = 'organiser';
  assert.ok(byScene(s, w, rid).canContest);
  assert.ok(byAct(s, w, rid, 'run').confirm, 'leaving a chosen riding is confirmed first');
  assert.ok(byAct(s, w, rid, 'run-confirm').ok);
  sc = byScene(s, w, rid);
  assert.equal(sc.role, 'candidate');
  for (let i = 0; i < 8 && g.state.house.byElections[rid].status !== 'held'; i++) { await g.endWeek(); g.nextWeek(); }
  const held = byScene(g.state, w, rid);
  assert.equal(held.kind, 'held');
  assert.ok(held.resultIndex != null);
});
