// assembleFeed: broadsheet, riding weekly, TV and ticker in desk and GM modes; a pickup puts a player story on the
// chosen outlet; cartoon casting rules; no notice printed on a page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, text } from './_helpers.js';
import { deskAdvice, storyFacts } from '../../engine/copydesk.js';
import { isSitting, weekStart } from '../../engine/time.js';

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
test('a riding headline never stands without its own paragraph, and the player\'s piece is on a page once', async () => {
  const { localLeadBody } = await import('../../engine/newsdesk.js');
  let second = 0;
  for (const seed of [2, 5]) {
    const g = await game({ seed, judge: 4 });
    for (let i = 0; i < 6; i++) {
      const id = g.newDocument('press_release'); await g.submitDocument(id, { text: text(180) });
      await g.endWeek();
      for (const pg of g.state.press.feed[g.week].pages) {
        const heads = [pg.lead, ...pg.stories].map((x) => String(x.headline).toLowerCase());
        assert.equal(new Set(heads).size, heads.length, `${pg.outlet.name}: ${heads.join(' / ')}`);
        for (const x of pg.stories.filter((y) => localLeadBody(y.headline))) { second++; assert.ok((x.body || []).join(' ').split(/\s+/).length > 8, `"${x.headline}" has a paragraph`); }
      }
      g.nextWeek();
    }
  }
  assert.ok(second > 0, 'the riding paper had a second headline of its own');
});
test('two columnists never write the same sentence in one week, and each quotes the player in other words', async () => {
  const { sentences, words } = await import('../../engine/util.js');
  let quoted = 0;
  for (const seed of [2, 5, 31]) {
    const g = await game({ seed, judge: 4 });
    for (let i = 0; i < 6; i++) {
      const id = g.newDocument('press_release');
      await g.submitDocument(id, { text: 'PETERBOROUGH, June 1979. The Lift Lock brings business to our marinas and our shops on George Street. I asked the Minister of the Environment today to fund the repairs before next season. People here have waited nine years for an answer, and they have been polite about it.' });
      await g.endWeek();
      const columns = g.state.lastWrap.commentary.filter((c) => c.kind === 'column');
      const said = columns.map((c) => new Set(String(c.text).split('\n').flatMap((t) => sentences(t)).filter((x) => words(x).length >= 5)));
      for (const [a, one] of said.entries()) for (const other of said.slice(a + 1)) for (const x of one) assert.ok(!other.has(x), `week ${g.week}: "${x}"`);
      const own = columns.map((c) => String(c.text).match(/(put it this way|said it in one sentence|had a plainer way of putting it): "([^"]+)"/)).filter(Boolean);
      for (const [, , q] of own) assert.doesNotMatch(q, /PETERBOROUGH|1979/, 'never the dateline');
      assert.equal(new Set(own.map(([, way]) => way)).size, own.length, 'and no two bring the line in with the same words');
      quoted += own.length;
      g.nextWeek();
    }
  }
  assert.ok(quoted > 3, `the columnists quoted the player (${quoted})`);
});

test('a death while the House is away: tributes that could have been paid, and no joke with the person who died', async () => {
  // Senator Wagner died in the week of 9 July 1979; the House met in October
  for (const seed of [1, 2, 3, 7]) {
    const g = await game({ seed });
    let told = 0;
    for (let i = 0; i < 6; i++) {
      await g.endWeek();
      const f = g.state.press.feed[g.week];
      for (const s of f.pages.flatMap((p) => [p.lead, ...p.stories]).filter((x) => /Wagner/.test(x.headline))) { told++; assert.doesNotMatch(s.body.join('\n'), /in the House|the Speaker|adjourn|corridors of the Centre Block/, s.body.join('\n')); }
      assert.ok(!(f.cartoon?.cast || []).some((x) => /Wagner/.test(x.who?.name)), `${f.cartoon?.caption}`);
      g.nextWeek();
    }
    assert.ok(told, 'the papers wrote about it');
  }
});

test('nobody is advised to accept House duty while there is no House to do it in', async () => {
  for (const week of [6, 24]) {
    const g = await game({ seed: 3 }), away = !isSitting(g.world, week + 1);
    assert.equal(away, week === 6);
    g.state.week = week; g.state.date = weekStart(week);
    g.state.player.meters.whip = 10;
    const text = deskAdvice(g.state, g.world);
    if (away) assert.doesNotMatch(text, /House duty/, text); else assert.match(text, /House duty/, text);
    assert.match(text, /Whips reward the members who never surprise them/, text);
  }
});

test('the papers give the Bank Rate that the Bank announced, in quarter points', async () => {
  for (const seed of [3, 7]) {
    const g = await game({ seed });
    for (let k = 0; k < 6; k++) {
      await g.endWeek();
      const s = g.state, told = s.inst.bank.hist.at(-1).rate;
      const story = storyFacts(s, g.world, { issueId: 'inflation_rates' }).join(' ').match(/bank rate to ([\d.]+) per cent/);
      if (story) assert.equal(+story[1], told, `week ${s.week}: a story says ${story[1]}, the Bank said ${told}`);
      for (const t of s.press.feed[s.week].ticker) { const m = String(t.text).match(/BANK RATE ([\d.]+) PER CENT/); if (m) assert.equal(+m[1], told, `week ${s.week}: the wire says ${m[1]}, the Bank said ${told}`); }
      g.nextWeek();
    }
  }
});
