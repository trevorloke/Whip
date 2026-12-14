// A player who is not in Parliament may put off choosing a riding (owner feedback 7 Dec). Until they choose one they
// have no riding at all: player.ridingId is null and home is the builder's hometown (or the present office). Nothing
// the player reads, and nothing sent to the game master, may name the old placeholder (Ottawa Centre, ON-054).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { callElection } from '../../engine/continuity.js';
import { record, speakerContext, buildPayload } from '../../engine/gmreq.js';
import { hasRiding, homeBase } from '../../engine/home.js';

const VIEWS = ['desk', 'intray', 'threads', 'house', 'caucus', 'riding', 'rolodex', 'pulse', 'map', 'career', 'feed', 'papers', 'gossip', 'hansard', 'diary', 'polls', 'elections'];
const DEFERRED = ['senator', 'staffer', 'organiser', 'media', 'mla', 'mayor', 'lobbyist', 'union', 'business'];
// the placeholder, outside the all-ridings tables (maps and ballots list every riding by id)
// another member's own label ("MP, Ottawa Centre") is that member's seat, not the player's
// the national tables (every seat that changed hands, the close races, every ballot) may list Ottawa Centre: dropped
const NATIONAL = new Set(['changes', 'gains', 'notable', 'close', 'ballots', 'ridings', 'byRiding', 'seatsMap', 'flips']);
const J = (x) => JSON.stringify(x, (k, v) => (NATIONAL.has(k) ? undefined : v));
const leaks = (blob) => { const out = []; for (const re of [/ON-054(?!"\s*:)/g, /Ottawa Centre/g]) { let m; while ((m = re.exec(blob))) if (!/MP, $|member for $/.test(blob.slice(m.index - 11, m.index))) out.push(blob.slice(Math.max(0, m.index - 100), m.index + 30)); } return out; };

for (const position of DEFERRED) {
  test(`no riding: ${position} plays 20 turns from Red Deer, Alberta, and nothing names a placeholder riding`, async () => {
    const world = await getWorld();
    const base = applyArchetype(world, 'pc_peterborough_teacher');
    const extra = { position, ridingId: null, ridingDeferred: true, hometown: 'Red Deer', life: { homeProv: 'AB', hometown: 'Red Deer', seed: 3 }, fromLife: true, ...(position === 'media' ? { outlet: 'O-globe' } : {}), ...(position === 'senator' ? { division: 'AB' } : {}) };
    const g = await newGame(world, { ...base, ...extra }, { seed: 33, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 2 } });
    g.noAutosave = true;
    const p = g.state.player;
    assert.equal(p.ridingId, null, 'no riding id while deferred');
    assert.equal(hasRiding(p), false);
    assert.deepEqual({ prov: p.home.prov, town: p.home.town }, { prov: 'AB', town: 'Red Deer' });
    assert.ok('AB' in p.provincialStanding && !('ON' in p.provincialStanding), `provincial standing is Alberta's: ${JSON.stringify(p.provincialStanding)}`);
    const hb = homeBase(g.state, g.world);
    assert.equal(hb.region, 'Prairies');
    assert.equal(hb.travelFrom, 'Ottawa');
    const sent = [];
    const call = g.gm.call.bind(g.gm);
    g.gm.call = (kind, payload, o) => { sent.push(JSON.stringify(payload)); return call(kind, payload, o); };
    for (let turn = 0; turn < 20 && !g.state.ending; turn++) {
      if (turn === 8) callElection(g.state, g.world, { weeks: 4 });
      let blob = '';
      for (const v of VIEWS) blob += J(g.view(v));
      blob += J(g.office());
      blob += J(record(g.state, g.world)) + J(speakerContext(g.state, g.world)) + J(buildPayload(g.state, g.world, 'gm_answer', { text: 'How am I doing at home?', desk: [] }));
      const wrap = await g.endWeek();
      blob += J(wrap) + J(g.view('wrap'));
      const L = leaks(blob);
      assert.deepEqual(L, [], `${position}, week ${g.week}: names the placeholder riding`);
      g.nextWeek();
    }
    assert.deepEqual(leaks(sent.join('\n')), [], `${position}: a GM request names the placeholder riding`);
    const gen = (g.state.elections || []).find((e) => e.kind === 'general');
    assert.ok(gen, `${position}: the election was held`);
    assert.equal(gen.mine, null, `${position}: the election report has no 'your riding'`);
    assert.equal(g.state.player.ridingId, null);
  });
}
