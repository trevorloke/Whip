// The new week stands on seven bars of the old engine, and on the strain (GAME-DIRECTION.md B9, D). In a game with the new
// rules nothing may move one of them unseen: every change is a line of the ledger, every line names its rule, every rule
// is on one list (engine/rules/claims.js RULES), and none of the retired ones is ever run. So the old points and the new
// can never both run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { game, asPosition, getWorld } from './_helpers.js';
import { newGame } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { blankLife } from '../../engine/life.js';
import { ACTIVITIES } from '../../engine/rules/activities.js';
import { CLAIM_BARS, RULES, RETIRED, BAR, CLAIMS, WORK_CLAIMS, ruleOf, retired } from '../../engine/rules/claims.js';
import { SPENT_ON } from '../../engine/claimsmodel.js';

const world = await getWorld();
const BARS = new Set(CLAIM_BARS);
const value = (s, bar) => { const p = s.player; return Number((bar === 'association' ? p.association?.health : bar === 'leader.competence' ? p.meters.leader?.competence : p.meters[bar]) ?? 0); };

/** Every line about a claim's bar that has been written since `from` was filled: [{week, path, label, amount, rule}]. */
function lines(s, from) {
  const out = [];
  for (const [week, L] of Object.entries(s.ledger)) for (const e of L) if (BARS.has(e.path)) {
    const k = `${week}|${e.path}`, n = from.get(k) || 0;
    for (const r of e.reasons.slice(n)) out.push({ week: +week, path: e.path, ...r });
    from.set(k, e.reasons.length);
  }
  return out;
}
/** Hold every bar to its lines: what it moved by is what they say, and each names a rule that may run. */
function watch(g) {
  const from = new Map(), seen = {};
  lines(g.state, from);
  let was = Object.fromEntries(CLAIM_BARS.map((b) => [b, value(g.state, b)]));
  return {
    seen,
    check(where) {
      const now = Object.fromEntries(CLAIM_BARS.map((b) => [b, value(g.state, b)])), said = lines(g.state, from);
      for (const x of said) {
        assert.ok(Object.hasOwn(RULES, x.rule || ''), `${where}: "${x.label}" moved ${x.path} in week ${x.week} by ${x.amount}, and its rule is ${x.rule ? `"${x.rule}", which is not on the list` : 'not named'}`);
        seen[x.rule] = (seen[x.rule] || 0) + 1;
      }
      for (const b of CLAIM_BARS) {
        const own = said.filter((x) => x.path === b), told = own.reduce((t, x) => t + x.amount, 0), moved = now[b] - was[b];
        assert.ok(Math.abs(moved - told) <= 0.006 * own.length + 0.001, `${where}: ${b} moved by ${moved.toFixed(2)} and the ledger tells of ${told.toFixed(2)} (${own.map((x) => `${x.label} ${x.amount}`).join('; ') || 'nothing'})`);
      }
      was = now;
    },
  };
}
/** A lively player: votes, cards, letters, a statement, a word with somebody, and the staff's week or a preset. */
async function lively(g, i) {
  const s = g.state;
  if (i % 5 === 4) g.applyPreset(i % 2 ? 'riding' : 'ottawa'); else g.useSuggestion();
  for (const v of s.house.pendingVotes) g.setVote(v.id, i % 7 === 6 ? 'abstain' : 'yea');
  const c = s.hand?.[0] && world.cardById[s.hand[0].cardId];
  if (c && i % 2 === 0) { try { g.playCard(c.id, c.choices?.[0]?.id); } catch { /* a card that cannot be played today */ } }
  const l = s.inbox.letters.find((x) => !x.answered);
  if (l && i % 3 === 1) g.answerLetter(l.id, 'warm');
  if (i % 4 === 2 && s.house.sitting && s.player.position === 'mp') { try { const d = g.newDocument('statement', { issue: 'energy' }); await g.submitDocument(d, { text: 'Families in Peterborough deserve a fair deal on prices and jobs, and this House should give it to them now.' }); } catch { /* the House is not up for it */ } }
}

test('one list: each claim has a bar, no rule is on it twice, and none that is retired is on it', () => {
  assert.deepEqual(Object.keys(BAR).sort(), [...CLAIMS].sort());
  assert.deepEqual(Object.keys(RULES).filter((k) => Object.hasOwn(RETIRED, k)), []);
  for (const line of [...Object.values(RULES), ...Object.values(RETIRED)]) assert.ok(line.length > 6);
});

test('a line that does not name its rule is known by what it says', () => {
  assert.equal(ruleOf({ path: 'local', reason: 'Memories fade', kind: 'system' }), 'fades');
  assert.equal(ruleOf({ path: 'local', reason: 'Casework', kind: 'hours', source: 'hours' }), 'hours');
  assert.equal(ruleOf({ path: 'local', reason: 'Something new', kind: 'system' }), null, 'and one that nobody has named is found out');
  assert.equal(ruleOf({ path: 'local', reason: 'Memories fade', rule: 'claims' }), 'claims', 'a rule that names itself is believed');
  assert.equal(retired({ path: 'local', reason: 'Away in Ottawa' }), true);
  assert.equal(retired({ path: 'profile', reason: 'Casework', source: 'hours', kind: 'hours' }), false, 'what is not a claim\'s bar goes on as it did');
});

test('the hours that a claim is spent on are activities of the engine', () => {
  assert.deepEqual(Object.keys(SPENT_ON).sort(), [...WORK_CLAIMS].sort());
  for (const [c, list] of Object.entries(SPENT_ON)) for (const id of list) assert.ok(ACTIVITIES[id], `${c}: ${id}`);
});

test('in play, a member: every change to a claim\'s bar is told, by a rule on the list', async () => {
  const seen = {};
  for (const seed of [44, 101]) {
    const g = await game({ seed, rules: 'new', settings: { turnWeeks: 2 } }), w = watch(g);
    for (let i = 0; i < 26 && !g.state.ending; i++) {
      await lively(g, i); w.check(`seed ${seed}, the desk of week ${g.week}`);
      while ((await g.endFortnight()).pause) w.check(`seed ${seed}, the middle of week ${g.week}`);
      w.check(`seed ${seed}, the turn of week ${g.week}`);
      if (g.state.ending) break;
      g.nextWeek(); w.check(`seed ${seed}, the morning of week ${g.week}`);
    }
    for (const [k, n] of Object.entries(w.seen)) seen[k] = (seen[k] || 0) + n;
  }
  assert.ok(Object.keys(seen).length >= 4, `many rules were at work: ${Object.keys(seen).join(', ')}`);
});

test('in play, at the ten other positions too', async () => {
  for (const [i, pos] of ['candidate', 'senator', 'staffer', 'organiser', 'media', 'mla', 'mayor', 'lobbyist', 'union', 'business'].entries()) {
    const g = await asPosition(pos, 30 + i, { rules: 'new', settings: { turnWeeks: 2 } }), w = watch(g);
    for (let k = 0; k < 5 && !g.state.ending; k++) {
      await lively(g, k); w.check(`${pos}, the desk of week ${g.week}`);
      while ((await g.endFortnight()).pause) w.check(`${pos}, the middle of week ${g.week}`);
      w.check(`${pos}, the turn of week ${g.week}`);
      g.nextWeek(); w.check(`${pos}, the morning of week ${g.week}`);
    }
  }
});

test('a chapter of the past that is told in the middle of a game, and a question answered late, are lines like any other', async () => {
  const g = await game({ seed: 6, rules: 'new', settings: { turnWeeks: 2 } }), w = watch(g);
  assert.equal(g.addToRecord({ kind: 'mayor', place: 'Peterborough', prov: 'ON', from: 1968, to: 1974, ended: 'retired', known: ['the hospital grant'] }).ok, true);
  w.check('a chapter told late');
  assert.ok(w.seen.past >= 1, 'it counts, and the ledger says what it was');
  // a quick start that left its questions open: the trade is told later, and the papers think better of a reporter
  const life = { ...blankLife(21), styled: 'mrs', born: 1930, homeProv: 'SK', hometown: 'Moose Jaw' };
  const h = await newGame(world, { name: 'Agnes Kowalchuk', position: 'organiser', party: 'NDP', ridingId: null, ridingDeferred: true, life, record: [] },
    { seed: 4, rules: 'new', gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 2 }, mockOptions: { desk: true } });
  h.noAutosave = true;
  const v = watch(h), press = h.state.player.meters.press;
  assert.equal(h.answerLater({ trade: 'journalist' }).ok, true);
  assert.ok(h.state.player.meters.press > press);
  v.check('a question answered late');
  assert.equal(v.seen.past, 1);
});

test('nothing in the engine writes to one of these bars past the ledger', () => {
  const dir = new URL('../../engine/', import.meta.url);
  const files = readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.js'));
  // the making of a character; a clamp that never moves a bar that is in range; and the one door itself
  // (backstory.js bump: at the start only; what is told later goes through setBar, and the test above holds it to that)
  const MAY = new Set(['creation.js', 'backstory.js', 'effects.js', 'state.js']);
  const NOOP = /p\.association\.health = clamp\(p\.association\.health, 0, 100\);/;
  const write = /\b(?:(?:meters|m)\.(?:local|whip|caucus|press|family|stress)|meters\[[^\]]+\]|leader\.competence|association\.health)\s*(?:[-+*/]?=(?!=)|\+\+|--)/;
  const found = [];
  for (const f of files) if (!MAY.has(f)) readFileSync(new URL(f, dir), 'utf8').split('\n').forEach((t, i) => { if (write.test(t.replace(/^\s*(?:\/\/|\*).*/, '')) && !NOOP.test(t)) found.push(`${f}:${i + 1} ${t.trim().slice(0, 120)}`); });
  assert.deepEqual(found, [], 'use applyDelta, or setBar (effects.js)');
});
