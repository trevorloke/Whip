// The save in the long run (batch 9): fifty years held through the full week, a successor taking up the story when
// the character's ends, and the save stays under 4 MB of JSON while the time to resolve a held year stays roughly flat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, holdTo } from './_helpers.js';
import { blankLife } from '../../engine/life.js';
import { compactState, netAverage, KEEP } from '../../engine/compact.js';
import { restore } from '../../engine/save.js';

const MB = 1048576;
const NAMES = ['Colette Arsenault', 'Martin Okafor', 'Priya Lalonde', 'Gordon Weiss', 'Hélène Tremblay'];
// Time is what this process spent on the processor, not what the clock on the wall says: on a machine that does ten other
// things a year can take three times as long and be the same work. (Fifty years on 28 December: about 5,000 ms a year in
// the 1980s and 7,600 in the 2020s, while the wall clock said 11 seconds and 36.)
const spent = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };

test('fifty years held: the save stays under 4 MB and a held year takes about as long in the 2020s as in the 1980s', { timeout: 1500000 }, async () => {
  const g = await game({ seed: 3 });
  const per = [], sizes = [];
  let heirs = 0;
  for (let y = 1; y <= 50; y++) {
    const t = spent(), to = 1 + 52 * y;
    while (g.week < to) {
      await holdTo(g, to);
      if (g.state.ending) {
        const year = +g.state.date.slice(0, 4);
        await g.succeed({ name: NAMES[heirs++ % NAMES.length], position: 'organiser', party: 'LIB', ridingDeferred: true, life: { ...blankLife(9), styled: 'mrs', born: year - 40, homeProv: 'NB', hometown: 'Moncton' }, record: [] }, { mode: 'death' });
      }
    }
    per.push(spent() - t);
    if (y % 10 === 0) sizes.push([y, JSON.stringify(g.state).length]);
  }
  const s = g.state;
  assert.ok(+s.date.slice(0, 4) >= 2028, `fifty years on: ${s.date}`);
  for (const [y, n] of sizes) assert.ok(n < 4 * MB, `year ${y}: ${(n / MB).toFixed(2)} MB of JSON`);
  // a held year now and then: the mean of the last ten against the mean of years three to twelve
  const mean = (a) => a.reduce((x, v) => x + v, 0) / a.length;
  const early = mean(per.slice(2, 12)), late = mean(per.slice(40, 50));
  assert.ok(late < early * 2, `a held year: ${Math.round(early)} ms of the processor in the 1980s, ${Math.round(late)} in the 2020s`);
  // the stores that grew without end are bounded
  assert.ok(Object.keys(s.ledger).length <= KEEP.weeks + 14 && Object.keys(s.wraps).length <= KEEP.weeks + 14 + (s.press.scrapbook || []).length);
  for (const k of ['gossip', 'frontPages', 'cartoon']) if (s.press[k]) assert.ok(Object.keys(s.press[k]).length <= KEEP.weeks + 14, `press.${k}`);
  assert.ok(s.house.divisions.length <= 400 && s.stats.weeks.length <= KEEP.statWeeks + 13 && s.stats.folded?.weeks > 2000);
  // the summarized history: people who left public life keep their name, dates and party, and nothing that acts
  const H = s.archive.departed;
  assert.ok(H.count > 100, `${H.count} people folded into the history`);
  const folded = Object.values(s.generated).filter((x) => x.folded);
  assert.ok(folded.length > 100 && H.count >= folded.length && folded.every((x) => x.name && x.born && !x.stats && !x.voice));
  // the archives earlier batches keep: every general election since 1979, and the save still restores and plays
  assert.ok(s.elections.filter((e) => e.kind === 'general').length >= 10, 'the election archive');
  const back = restore(JSON.parse(JSON.stringify(s)));
  assert.equal(back.week, s.week);
  assert.ok(Number.isFinite(netAverage(s.stats)));
  await holdTo(g, s.week + 4);
  assert.ok(!g.state.ending || g.state.ending.mode, 'four more weeks resolve');
});

test('compaction is idempotent and spares what the player pinned', async () => {
  const g = await game({ seed: 5 });
  await holdTo(g, 70);
  const s = g.state;
  s.press.scrapbook.push({ week: 3, outletId: 'x' });
  s.wraps[3] ||= { summary: 'kept' };
  compactState(s, g.world, { force: true });
  const once = JSON.stringify(s);
  compactState(s, g.world, { force: true });
  assert.equal(JSON.stringify(s), once, 'a second pass changes nothing');
  assert.ok(s.wraps[3], 'a pinned week keeps its wrap');
  assert.ok(!s.ledger[2] && s.ledger[s.week - 1], 'old ledgers go, recent ones stay');
});
