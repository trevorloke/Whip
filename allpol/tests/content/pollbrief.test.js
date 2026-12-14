// The polling brief (batch 5): the issue list merges the perennial worries with the live issues by topic (never the
// same worry twice), its weights come from the game (inflation, unemployment, how fresh an issue is), leaders'
// numbers come from wherever the leader lives (a generated leader has real numbers), and the advice opens on the
// party's own trend over a month and a quarter, then what has happened to it (a by-election lost, a race).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game } from '../engine/_helpers.js';
import { pollingBrief, issueStandings } from '../../engine/elections.js';

test('no topic twice in the brief, and the weights follow the economy', async () => {
  for (const seed of [1, 4]) {
    const g = await game({ seed });
    const s = g.state, w = g.world;
    for (const wk of [0, 30, 120]) {
      s.week += wk; s.date = `${1979 + Math.floor(s.week / 52)}-06-04`;
      const all = issueStandings(s, w);
      const topics = all.map((i) => i.topic);
      assert.equal(new Set(topics).size, topics.length, `duplicate topic: ${topics}`);
      const titles = all.map((i) => i.title.toLowerCase());
      assert.equal(new Set(titles).size, titles.length, `duplicate title: ${titles}`);
      const b = pollingBrief(s, w);
      assert.equal(new Set(b.issues.map((i) => i.topic)).size, b.issues.length);
    }
    // the economy drives the weights: inflation at 14 per cent puts prices first; unemployment at 13 raises jobs
    const E = (s.economy.weekly ||= {});
    Object.assign(E, { cpi: 3, unemployment: 6, prime: 9 });
    const calm = issueStandings(s, w).find((i) => i.topic === 'prices').important;
    Object.assign(E, { cpi: 14, prime: 19 });
    const hot = issueStandings(s, w);
    assert.ok(hot.find((i) => i.topic === 'prices').important > calm + 5, `prices ${calm} -> ${hot.find((i) => i.topic === 'prices').important}`);
    Object.assign(E, { cpi: 3, prime: 9, unemployment: 13 });
    assert.ok(issueStandings(s, w).find((i) => i.topic === 'jobs').important > hot.find((i) => i.topic === 'jobs').important);
  }
});

test('the advice opens differently for a party climbing and a party sliding, and a by-election loss is named', async () => {
  const g = await game({ seed: 3 });
  const s = g.state, w = g.world;
  const now = { ...s.polls.latest.avg };
  // a quarter ago and a month ago: the PCs falling steadily, the Liberals climbing, the NDP flat
  s.polls.history = [
    { week: s.week - 14, ...now, PC: now.PC + 6, LIB: now.LIB - 6, NDP: now.NDP },
    { week: s.week - 5, ...now, PC: now.PC + 2, LIB: now.LIB - 2, NDP: now.NDP },
    { week: s.week, ...now },
  ];
  const b = pollingBrief(s, w);
  const open = (k) => b.advice[k].text.split(/(?<=\.)\s/)[0];
  assert.match(open('PC'), /^A long slide/);
  assert.match(open('LIB'), /^A steady climb/);
  assert.match(open('NDP'), /^Flat/);
  assert.equal(new Set(['PC', 'LIB', 'NDP'].map(open)).size, 3, 'three different openings');
  // a by-election lost lately is named in that party's advice
  s.elections = [...(s.elections || []), { kind: 'by', week: s.week - 2, name: 'Hamilton West', ridingId: 'x', formerParty: 'NDP', winner: 'LIB', margin: 3 }];
  assert.match(pollingBrief(s, w).advice.NDP.text, /Losing Hamilton West in the by-election/);
  // a leadership race open
  s.races = [...(s.races || []), { id: 'r1', party: 'PC', status: 'open', conventionWeek: s.week + 10, candidates: [] }];
  assert.match(pollingBrief(s, w).advice.PC.text, /leadership race is open/);
});

test('a generated leader has real numbers in the leaders poll', async () => {
  const g = await game({ seed: 6 });
  const s = g.state, w = g.world;
  const id = 'gen_test_leader';
  s.generated[id] = { id, name: 'Margaret Okafor-Bell', party: 'NDP', stats: { profile: 90 } };
  s.parties.NDP.leaderId = id;
  const hi = pollingBrief(s, w).leaders.find((l) => l.party === 'NDP');
  s.generated[id].stats.profile = 5;
  const lo = pollingBrief(s, w).leaders.find((l) => l.party === 'NDP');
  assert.equal(hi.name, 'Margaret Okafor-Bell');
  assert.ok(hi.approve > lo.approve + 10, `approval ${lo.approve} -> ${hi.approve}`);
});
