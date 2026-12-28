// Three evenings and the bells (ui/screens/count.js, ui/december/rules/, ui/styles/bench.css): the page's rules give
// the tested rules' results; the three lines after a vote agree with the record; the final count is on no page before
// the last name; the whole count can be worked by keyboard and by touch, with the sound off and motion reduced.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recordedNight, decemberNight } from '../fixtures/game/count-open.mjs';

const REC = JSON.parse(readFileSync(new URL('../fixtures/game/count-house.json', import.meta.url), 'utf8'));
const SHAPES = JSON.parse(readFileSync(new URL('../fixtures/game/count.json', import.meta.url), 'utf8'));
/** Play the recorded moves of one vote, evening by evening. */
const playOut = (x, night) => { for (const m of x.moves) { for (const [id, k, kind] of m) { const r = night.move(id, { k, kind }); assert.ok(r.ok, `${x.vote.id}: ${k} ${kind || ''} on ${id}: ${r.why || ''}`); } night.night(); } return night.bells(); };

test('20 recorded votes: the same seed and the same moves give the result that the tested rules give', () => {
  assert.equal(REC.votes.length, 20);
  for (const [i, x] of REC.votes.entries()) {
    const night = recordedNight(REC, i), b = playOut(x, night);
    if (x.sheet) assert.deepEqual([...night.view().people.map((p) => p.id)].sort(), [...x.sheet].sort(), `${x.vote.id}: the same five names`);
    assert.deepEqual(b.record.res, x.res, `${x.vote.id}: the result`);
    assert.deepEqual(b.record.without, x.without, `${x.vote.id}: the count without the player`);
    assert.equal(b.record.used, x.used, `${x.vote.id}: the hours`);
    assert.deepEqual(b.record.owe.map((p) => [p.to, p.kind, p.due]).sort(), x.owe.slice().sort(), `${x.vote.id}: what is owed`);
    for (const f of b.faces) if (x.how[f.id]) assert.equal(f.vote, { yea: 'yea', nay: 'nay' }[x.how[f.id]] || 'away', `${x.vote.id}: ${f.name}`);
  }
});

test('the three lines after the bells agree with the record, for the same 20 votes and for every way of voting', () => {
  let did = 0, vote = 0;
  for (const [i, x] of REC.votes.entries()) for (const how of ['side', 'away', 'against']) {
    const night = recordedNight(REC, i); night.declare(how);
    const b = playOut(x, night), F = b.first, r = b.record, good = (q) => (x.side > 0 ? q.y > q.n : q.y <= q.n);
    const say = `${x.vote.id} ${how}: ${F.result} ${F.changed}`;
    assert.equal(b.won, good(r.res), say);
    assert.ok(F.result.includes(`${Math.max(r.res.y, r.res.n)} to ${Math.min(r.res.y, r.res.n)}`), say);
    assert.equal(r.without.y, x.without.y, 'the second count is made with the player in his seat, whatever he did');
    if (/^You did that/.test(F.changed)) { did++; assert.notEqual(good(r.res), good(r.without), say); assert.ok(F.changed.includes(`${Math.max(r.without.y, r.without.n)} to ${Math.min(r.without.y, r.without.n)}`), say); }
    else if (/^Your vote did it/.test(F.changed)) { vote++; assert.notEqual(how, 'side', say); }
    else { assert.equal(good(r.res), good(r.without), say); assert.match(F.changed, /without you/); }
    assert.equal(F.owe.filter((q) => /^You owe (Mr|Mrs|Miss)/.test(q)).length, r.owe.length, say);
    assert.equal(!!F.nearest, !b.won && !!F.nearest); assert.equal(!!F.yourVote, how !== 'side');
    // the blocks, the faces and the player's own name add up to the Speaker's numbers
    const sum = (v) => b.blocks.filter((q) => q.vote === v).reduce((s, q) => s + q.n, 0) + b.faces.filter((q) => q.vote === v).length + (b.you.vote === v ? 1 : 0);
    assert.deepEqual([sum('yea'), sum('nay')], [b.yeas, b.nays], say);
    for (const t of [F.result, F.changed, F.nearest, F.odds, ...F.owe, ...b.speaker]) assert.doesNotMatch(t, /undefined|null|NaN|\{|\bher her\b|\.\./, t);
  }
  assert.ok(did >= 6 && vote >= 2, `both kinds were seen (${did}, ${vote})`);
});

test('the same list of moves gives the same night back, and an evening is the same however it is reached', () => {
  const a = decemberNight(REC, { salt: 3 }), five = a.view().people.map((p) => p.id);
  a.move(five[0], { k: 'sound' }); a.move(five[2], { k: 'reach' }); a.night(); a.move(five[0], { k: 'promise', kind: 'visit' }); a.declare('away'); a.night(); a.night();
  if (a.view().phase === 'call') a.lastCall('no');
  const seen = a.view(), last = a.bells();
  const b = decemberNight(REC, { salt: 3, log: JSON.parse(JSON.stringify(a.log.slice(0, -1))) });
  assert.deepEqual(JSON.parse(JSON.stringify(b.view())), JSON.parse(JSON.stringify(seen)));
  assert.deepEqual(JSON.parse(JSON.stringify(b.bells())), JSON.parse(JSON.stringify(last)));
});

test('only invented people stand on the card with a want or a price, and nobody real is said to waver', () => {
  const real = Object.entries(REC.npcs).filter(([id]) => !REC.who[id]).map(([, c]) => c.name);
  for (const [i] of REC.votes.entries()) {
    const night = recordedNight(REC, i), inv = new Set(REC.votes[i].inv);
    for (let r = 0; r < 3; r++) {
      const v = night.view();
      assert.equal(v.people.length <= 5, true);
      for (const p of v.people) { assert.ok(inv.has(p.id), `${p.name} is invented`); if (p.moves[0]?.can) night.move(p.id, p.moves[0]); }
      const words = JSON.stringify([night.view().heard, night.view().mate, night.view().rival]);
      for (const n of real) assert.ok(!words.includes(n), `${n} is not named`);
      night.night();
    }
    if (night.view().phase === 'call') night.lastCall('no');
    const b = night.bells(), line = REC.votes[i].vote.lines;
    for (const f of b.faces) assert.ok(inv.has(f.id));
    // a real name is read out only among those who vote with their own party
    for (const q of b.blocks) for (const n of q.names) if (real.includes(n)) assert.equal(q.rebels, false, `${n} ${q.vote} ${JSON.stringify(line)}`);
  }
});

test('what the page is given has the shape of the direction, Appendix 3, and every string is ready to print', () => {
  const keys = (o) => Object.keys(o).sort();
  const v = SHAPES.count;
  for (const k of ['id', 'kind', 'line', 'need', 'forecast', 'guess', 'round', 'rounds', 'hoursLeft', 'lines', 'people', 'you', 'rival', 'mate', 'heard', 'owed', 'lastCall']) assert.ok(k in v, k);
  for (const k of ['id', 'name', 'place', 'lean', 'sure', 'wants', 'putsOff', 'seenWith', 'moved', 'moves']) assert.ok(k in v.people[0], k);
  for (const k of ['k', 'kind', 'label', 'hours', 'guess', 'owe']) assert.ok(k in v.people[0].moves[0], k);
  for (const k of ['how', 'may', 'cost', 'line']) assert.ok(k in v.you, k);
  for (const k of ['who', 'says', 'offer']) assert.ok(k in SHAPES.call.lastCall, k);
  for (const k of ['result', 'changed', 'without', 'yourVote', 'owe', 'nearest', 'odds']) assert.ok(k in SHAPES.bells.first, k);
  const now = decemberNight(REC).view();
  assert.deepEqual(keys(now), keys(v)); assert.deepEqual(keys(now.people[0]), keys(v.people[0])); assert.equal(now.line, 'If nothing changes, the government falls, 136 to 135.');
  assert.doesNotMatch(JSON.stringify(SHAPES), /undefined|NaN|\bpoints toward\b/);
});
