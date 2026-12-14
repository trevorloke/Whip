// Starting a game (owner bug, 7 Dec: "Creation errors" on start). The builder's own check (lifeErrors) is the
// engine's: when it finds nothing to fix, the game starts, for every party, position and riding.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld } from './_helpers.js';
import { newGame } from '../../engine/api.js';
import { finalize } from '../../engine/creation.js';
import { memoryStore } from '../../engine/save.js';
import { blankLife, lifeErrors, ridingFit, POSITION_CARDS, SENATE_DIVISIONS } from '../../engine/life.js';
import { PARTY_INFO } from '../../engine/rules/creation.js';
import { makeRng as mkRng } from '../../engine/rng.js';

const tries = (f) => { try { f(); return null; } catch (e) { return e.message; } };

test('lifeErrors finds nothing ⇒ the game starts: every party × position, a sample of every kind of riding', async () => {
  const w = await getWorld();
  const R = mkRng(20261213);
  const kinds = (party) => {
    // for each party: its own open seats, its locked seats, another party's seats, and a few at random
    const own = w.ridings.filter((r) => r.winner1979 === party && !r.locked), locked = w.ridings.filter((r) => r.winner1979 === party && r.locked), other = w.ridings.filter((r) => r.winner1979 && r.winner1979 !== party);
    return [own[0], own[own.length - 1], locked[0], other[0], other[other.length - 1], ...Array.from({ length: 4 }, () => R.pick(w.ridings))].filter(Boolean);
  };
  let started = 0, refused = 0, games = 0;
  for (const party of Object.keys(PARTY_INFO)) {
    for (const position of Object.keys(POSITION_CARDS)) {
      const opts = position === 'senator' ? SENATE_DIVISIONS.slice(0, 4).map((d) => ({ division: d })) : [...kinds(party).map((r) => ({ ridingId: r.id })), { ridingDeferred: true }];
      for (const o of opts) {
        const c = { name: 'Morag Sinclair', position, party: position === 'media' ? null : party, outlet: position === 'media' ? 'O-globe' : null, life: { ...blankLife(5), lean: party }, record: [], ...o };
        const errs = lifeErrors(w, c);
        const thrown = tries(() => finalize(w, c, 3));
        if (!errs.length) {
          assert.equal(thrown, null, `${party} ${position} ${JSON.stringify(o)}: the builder said go, the engine refused`);
          started++;
          // a real start (the whole of week 1) for a sample
          if (started % 9 === 0) { const g = await newGame(w, c, { seed: 3 + started, gmMode: 'mock', store: memoryStore(), mockOptions: { desk: true } }); g.noAutosave = true; assert.equal(g.state.player.position, position); games++; }
        } else {
          refused++;
          assert.ok(errs.every((e) => !/\d+ BP|budget/i.test(e)), 'plain words, never arithmetic');
          if (thrown == null) assert.fail(`${party} ${position} ${JSON.stringify(o)}: the builder refused (${errs[0]}) a start the engine would take`);
        }
      }
    }
  }
  assert.ok(started > 300 && refused > 10 && games > 30, `${started} started, ${refused} refused, ${games} full starts`);
});

test('the seats the builder closes are exactly the ones the engine refuses, with the reason in plain words', async () => {
  const w = await getWorld();
  const sc = w.ridings.find((r) => r.winner1979 === 'SC');
  const c = { name: 'Gilles Roy', position: 'candidate', party: 'SC', ridingId: sc.id, life: blankLife(2), record: [] };
  assert.equal(ridingFit(w, c, sc).closed, true);
  assert.match(lifeErrors(w, c).join(' '), /protects its sitting member's nomination/);
  assert.match(tries(() => finalize(w, c, 1)) || '', /Creation errors/);
  const lib = w.ridings.find((r) => r.winner1979 === 'LIB');
  const mp = { name: 'Gilles Roy', position: 'mp', party: 'PC', ridingId: lib.id, life: blankLife(2), record: [] };
  assert.equal(ridingFit(w, mp, lib).contest, true, 'an MP can contest it, as a candidate, by choice');
  assert.match(lifeErrors(w, mp).join(' '), /not a seat your party holds/);
  assert.match(lifeErrors(w, { ...mp, ridingId: null, ridingDeferred: true }).join(' '), /Choose your riding/, 'an MP cannot put the riding off');
  // the NDP sits no one in the Senate
  assert.match(lifeErrors(w, { name: 'Gilles Roy', position: 'senator', party: 'NDP', division: 'SK', life: blankLife(2), record: [] }).join(' '), /never sat in the Senate/);
  const sen = finalize(w, { name: 'Gilles Roy', position: 'senator', party: 'LIB', division: 'SK', life: blankLife(2), record: [] }, 2).player;
  assert.equal(sen.division, 'SK'); assert.equal(sen.ridingDeferred, true); assert.equal(sen.ridingId, null, 'a senator has no riding'); assert.equal(sen.home.prov, 'SK', 'home is the division');
});
