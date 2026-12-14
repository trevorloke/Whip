// Batch 8: a position's own work, told. The topic is phrased by the kind of work (a ribbon is cut on a building and
// the issue of the day is what the crowd talked about), no doubled article before 'the town', no reeve beside a
// mayor, the minister is the one whose portfolio holds the topic's file, and the thin pools are wide enough that
// twenty-two uses of the same work open at least ten different ways.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld, ARCH } from '../engine/_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { workNarration } from '../../engine/worktold.js';
import { ministersNow } from '../../engine/ministry.js';
import { rngFrom } from '../../engine/rng.js';
import { lowerKeep } from '../../engine/util.js';

const ISSUES = (await import('../../data/issues-1979.json', { with: { type: 'json' } })).default;
const LABELS = (Array.isArray(ISSUES) ? ISSUES : ISSUES.issues || Object.values(ISSUES)).map((x) => x.label || x.name || x.title).filter(Boolean);
const USES = 22;

async function as(position) {
  const world = await getWorld();
  const g = await newGame(world, { ...applyArchetype(world, ARCH), position, ridingId: null, ridingDeferred: true }, { seed: 11, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1 } });
  g.noAutosave = true;
  return g;
}
// the opening of an account: up to its first clause break, figures and names of numbers folded together
const opener = (t) => String(t).split(/[;:.](\s|$)/)[0].replace(/\d[\d,.]*/g, '#').split(/\s+/).slice(0, 7).join(' ');
function tell(g, id, i, topic) {
  const W = g.office().work.find((w) => w.id === id);
  assert.ok(W, `${g.state.player.position} has ${id}`);
  const option = W.options?.length ? W.options[i % W.options.length].id : null;
  return workNarration(g.state, g.world, W, ['strong', 'fine', 'rough'][i % 3], rngFrom(11, id, i), { topic, option });
}

test('twenty-two uses of the thin pools: ten openers each, no doubled article, no issue as a ribbon, no reeve beside a mayor', async () => {
  const want = { mayor: ['mayor_ribbon', 'mayor_council', 'mayor_ottawa'], union: ['union_rally', 'union_endorse', 'union_bargain'], business: ['biz_chamber', 'biz_dinner'], mla: ['mla_question'] };
  const thin = new Set(['union_rally', 'union_endorse', 'biz_chamber', 'mla_question', 'mayor_ribbon']);
  for (const [position, ids] of Object.entries(want)) {
    const g = await as(position);
    // a town with no name of its own: every 'the town' must read cleanly
    if (position === 'mayor') delete g.state.player.present.place;
    for (const id of ids) {
      const open = new Set();
      for (let i = 0; i < USES; i++) {
        const topic = i % 3 === 2 ? '' : LABELS[i % LABELS.length];
        const { text } = tell(g, id, i, topic);
        assert.doesNotMatch(text, /\bthe the\b/i, `${id}: ${text}`);
        assert.doesNotMatch(text, /\$\{|undefined|NaN|\bnull\b/, `${id}: ${text}`);
        if (position === 'mayor') assert.doesNotMatch(text, /reeve/i, `${id}: ${text}`);
        if (id === 'mayor_ribbon' && topic) {
          const first = String(text).split(/[;.]\s/)[0].toLowerCase();
          assert.ok(!first.includes(lowerKeep(topic).toLowerCase()), `the ribbon is cut on a building, not on "${topic}": ${first}`);
          assert.ok(String(text).toLowerCase().includes(lowerKeep(topic).toLowerCase()), `the issue of the day is still talked about: ${text}`);
        }
        if (/^(union_bargain)$/.test(id)) assert.doesNotMatch(text, /\b\d{4,}\b/, `numbers are written with commas: ${text}`);
        open.add(opener(text));
      }
      if (process.env.WT_DEBUG) console.log(id, open.size);
      if (thin.has(id)) assert.ok(open.size >= 10, `${id}: only ${open.size} openers in ${USES} uses: ${[...open].join(' | ')}`);
    }
  }
});

test('the minister is the one whose portfolio holds the topic\'s file', async () => {
  const cases = [['Oil pricing with Alberta', /Energy/], ['The Atlantic fishery', /Fisheries/], ['Inflation and interest rates', /Finance/], ['Acid rain', /Environment/], ['Extra billing and medicare', /Health/], ['The auto industry and imports', /Industry|Trade/]];
  for (const [position, id] of [['mla', 'mla_file'], ['lobbyist', 'lob_brief']]) {
    const g = await as(position);
    const mins = ministersNow(g.state, g.world);
    for (const [k, [topic, re]] of cases.entries()) {
      const r = tell(g, id, k, topic);
      const m = mins.find((x) => x.name === r.facts.minister);
      assert.ok(m, `${id} on ${topic}: a minister is named (${r.facts.minister})`);
      assert.ok((m.portfolios || [m.title]).some((x) => re.test(x)), `${id} on ${topic}: ${m.name} holds ${(m.portfolios || []).join('; ')}`);
      assert.match(r.facts.ministerTitle, re, `${id}: the title named is the file's (${r.facts.ministerTitle})`);
      if (r.text.includes(m.name)) assert.match(r.text, new RegExp(`${m.name}, the ${r.facts.ministerTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), r.text);
    }
  }
  // a union's rally names the Minister of Labour when the topic is the union's own
  const u = await as('union');
  const r = tell(u, 'union_rally', 0, 'Wage and price restraint');
  assert.match(r.facts.ministerTitle, /Finance/);
  const r2 = tell(u, 'union_rally', 1, 'back-to-work legislation');
  assert.match(r2.facts.ministerTitle, /Labour/);
});
