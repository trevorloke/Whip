// Each milestone test id fires on a constructed state, and checking milestones never moves a meter.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game } from './_helpers.js';
import { TESTS, checkMilestones } from '../../engine/milestones.js';
import { clone } from '../../engine/util.js';

const doc = (o = {}) => ({ id: 'd1', kind: 'press_release', week: 1, lang: 'en', result: { band: 'triumph', desk: false }, ...o });
const SETUPS = {
  doc_judged: (s, w, t) => { s.player.docs.d1 = doc(t?.kind ? { kind: t.kind } : {}); },
  maiden_speech: (s) => { s.player.maiden.speech = true; },
  maiden_question: (s) => { s.player.maiden.question = true; },
  pickup: (s) => { s.stats.pickups = 1; s.log.push({ type: 'pickup', channel: 'national' }); },
  front_page: (s) => { s.stats.frontPages = 1; },
  band_at_least: (s, w, t) => { for (let i = 0; i < Math.max(5, t?.n || 0); i++) s.player.docs[`d${i}`] = doc({ id: `d${i}` }); },
  clip_worthy: (s) => { s.player.docs.d1 = doc({ qp: { clip_worthy: true } }); },
  casework_cleared: (s) => { s.stats.casesCleared = 1000; },
  promises_kept: (s) => { s.stats.promisesKept = 50; },
  regard_label: (s, w, t) => { const id = s.player.people.deputy_whip; const rel = (s.npcs[id] ||= {}); rel.rel = { ...(rel.rel || {}), memory: [{ wk: 1, what: 'x', effect: t.label === 'Enemy' ? -200 : t.label === 'Cold' ? -50 : t.label === 'Warm' ? 30 : t.label === 'Ally' ? 200 : 0 }], trust: 90 }; },
  scrum_survived: (s) => { s.threads.t1 = { id: 't1', channel: 'scrum', participants: [], exchanges: [1, 2, 3].map(() => ({ mood: 'neutral' })) }; },
  speaker_intervention: (s) => { s.player.docs.d1 = doc({ qp: { speaker_intervention: 'order' } }); },
  votes_attended_all: (s) => { s.player.votes.attended = 50; s.player.votes.missed = 0; s.house.divisions.push({ id: 'v', confidence: true }); },
  french_doc: (s) => { s.player.docs.d1 = doc({ lang: 'fr' }); },
  objective_set_done: (s) => { s.player.objectiveSetsDone = 1; },
  post_won: (s) => { s.player.posts.push({ post: 'parl_secretary', tier: 1 }); },
  week_reached: (s) => { s.week = 500; },
  arc_done: (s) => { s.arcs.A7 = { id: 'A7', title: 'A harbour, post office or airport terminal', status: 'done' }; },
  deal_struck: (s) => { s.stats.deals = 1; },
  thread_count: (s) => { s.stats.threadsOpened = 1000; },
};
test('every milestone test id has a constructed state that fires it', async () => {
  const g = await game();
  const ids = new Set((g.world.milestones || []).map((m) => m.test?.id));
  for (const id of Object.keys(TESTS)) assert.ok(SETUPS[id], `no setup for ${id}`);
  for (const m of g.world.milestones || []) {
    const f = TESTS[m.test?.id];
    assert.ok(f, `${m.id}: unknown test ${m.test?.id}`);
    const s = clone(g.state);
    SETUPS[m.test.id](s, g.world, m.test);
    assert.ok(f(s, g.world, m.test), `${m.id} (${m.test.id} ${JSON.stringify(m.test)}) did not fire`);
  }
  assert.ok(ids.size > 0);
});
test('checking milestones never moves a meter', async () => {
  const g = await game();
  const s = clone(g.state);
  for (const f of Object.values(SETUPS)) f(s, g.world, { label: 'Warm' });
  const before = JSON.stringify(s.player.meters);
  const got = checkMilestones(s, g.world, 'wrap');
  assert.ok(got.length > 0 && got.length <= 4);
  assert.equal(JSON.stringify(s.player.meters), before);
});
