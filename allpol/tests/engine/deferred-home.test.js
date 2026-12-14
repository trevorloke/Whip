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
// the national paper's list of the closest seats that changed hands names whichever ridings they were
const inClosest = (blob, at) => { const pre = blob.slice(Math.max(0, at - 600), at); const i = pre.lastIndexOf('changed hands. The closest: '); return i >= 0 && !/\.["\s]/.test(pre.slice(i + 28)); };
const leaks = (blob) => { const out = []; for (const re of [/ON-054(?!"\s*:)/g, /Ottawa Centre/g]) { let m; while ((m = re.exec(blob))) if (!/MP, $|member for $/.test(blob.slice(m.index - 11, m.index)) && !inClosest(blob, m.index)) out.push(blob.slice(Math.max(0, m.index - 100), m.index + 30)); } return out; };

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

// The people at home fit the position: no riding association for anyone without a riding.
const roleSet = (rv) => new Set(rv.people.map((x) => x.role));
test('no riding: the riding view holds the people the position has, and a lobbyist\'s fundraising touches no riding account', async () => {
  const world = await getWorld();
  const base = applyArchetype(world, 'pc_peterborough_teacher');
  const mk = async (position, more = {}) => {
    const g = await newGame(world, { ...base, position, ridingId: null, ridingDeferred: true, hometown: 'Brandon', life: { homeProv: 'MB', hometown: 'Brandon', seed: 4 }, fromLife: true, ...(position === 'media' ? { outlet: 'O-globe' } : {}), ...(position === 'senator' ? { division: 'MB' } : {}), ...more }, { seed: 5, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 2 } });
    g.noAutosave = true;
    return g;
  };
  for (const position of ['mayor', 'mla', 'lobbyist', 'union', 'business', 'staffer', 'organiser', 'senator', 'media']) {
    const g = await mk(position);
    const rv = g.view('riding'), roles = roleSet(rv);
    assert.equal(rv.none, true);
    assert.ok(!roles.has('association_president') && !roles.has('president') && !roles.has('treasurer') && !roles.has('local_rival'), `${position}: no riding association (${[...roles]})`);
    assert.equal(g.state.player.association.presidentNpcId, null);
    if (position === 'mayor') { for (const r of ['city_clerk', 'deputy_mayor', 'councillor']) assert.ok(roles.has(r), `mayor: ${r}`); assert.match(rv.home.label, /Brandon: City Hall/); }
    else if (position === 'mla') { assert.ok(roles.has('mla_office') && roles.has('mla_president'), 'MLA: the provincial office and association'); assert.match(rv.home.label, /provincial constituency office/); }
    else if (position === 'media') { assert.equal(rv.people.length, 0, 'a reporter has no home apparatus'); assert.equal(rv.home.label, null); assert.ok(!g.view('desk').bars.some((b) => b.id === 'riding'), 'no riding bar for a reporter'); assert.ok(g.view('desk').bars.some((b) => b.id === 'readers')); }
    else { assert.equal(rv.home.label, 'Home town (optional)'); assert.ok(roles.has('notable_community') && roles.has('local_editor'), `${position}: home-town notables`); assert.ok(roles.has('family'), `${position}: family`); for (const x of rv.people) assert.match(x.who.role || '', /Brandon|spouse/i, `${position}: ${x.role} is from home`); }
  }
  const g = await mk('lobbyist');
  const before = g.state.player.money.riding;
  const r = g.setPlan([{ activityId: 'fundraising_calls', hours: 6 }]);
  assert.notEqual(r?.ok, false, `the plan is accepted: ${JSON.stringify(r)}`);
  const wrap = await g.endWeek();
  assert.equal(g.state.player.money.riding, before, 'no riding account moves');
  assert.ok(!/Riding account/.test(JSON.stringify(wrap) + JSON.stringify(g.view('wrap'))), 'the wrap ledger has no riding account line');
});
