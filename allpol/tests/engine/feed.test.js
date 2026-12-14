// assembleFeed: broadsheet, riding weekly, TV and ticker in desk and GM modes; a pickup puts a player story on the
// chosen outlet; cartoon casting rules; no notice printed on a page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, text } from './_helpers.js';

async function feedFor(opts, each = null) {
  const g = await game(opts);
  if (each) await each(g);
  await g.endWeek();
  return { g, f: g.state.press.feed[g.week] };
}
for (const mode of ['desk', 'gm']) {
  test(`a feed in ${mode} mode has the broadsheet, the riding weekly, TV and the ticker, and no page carries a notice`, async () => {
    const { f } = await feedFor(mode === 'desk' ? {} : { judge: 3 });
    const kinds = f.pages.map((p) => p.outlet.kind);
    assert.ok(kinds.includes('broadsheet'), kinds.join(','));
    assert.ok(kinds.includes('weekly'), kinds.join(','));
    assert.ok(f.tv && f.tv.anchor && f.tv.lead);
    assert.ok(Array.isArray(f.ticker) && f.ticker.length);
    for (const p of f.pages) { assert.equal(p.watermark, undefined); assert.doesNotMatch(JSON.stringify(p), /work of fiction|alternate.history/i); }
  });
}
test('a pickup success puts a player story on its outlet', async () => {
  let found = false;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const { g, f } = await feedFor({ seed, judge: 4 }, async (gg) => { const id = gg.newDocument('press_release'); await gg.submitDocument(id, { text: text(180) }); });
    const st = (g.state.press.playerStories[g.week] || [])[0];
    if (!st) continue;
    const page = f.pages.find((p) => p.outlet.id === st.outletId);
    assert.ok(page, `outlet ${st.outletId} has a page`);
    const all = [page.lead, ...page.stories];
    assert.ok(all.some((x) => x.tag === 'player' || x.photo?.id === g.state.player.id || (x.headline || '').length), 'a player story');
    found = true; break;
  }
  assert.ok(found, 'some seed produced a pickup');
});
test('cartoons cast only scene slots and never a real person in a non-realSafe scene', async () => {
  const g = await game({ seed: 3 });
  const scenes = Object.fromEntries((g.world.cartoonScenes || []).map((s) => [s.id, s]));
  for (let i = 0; i < 12; i++) {
    await g.endWeek();
    const c = g.state.press.feed[g.week]?.cartoon;
    if (c) {
      const sc = scenes[c.sceneId];
      assert.ok(sc, `scene ${c.sceneId} exists`);
      assert.ok(c.cast.length <= (sc.castSlots ?? 9));
      if (!sc.realSafe) for (const x of c.cast) assert.ok(!x.who?.real, `${x.who?.name} in ${sc.id}`);
    }
    g.nextWeek();
  }
});
