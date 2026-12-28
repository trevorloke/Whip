// Integration fixes from the owner's M1a review: each paper leads with its own story, its own headline and its own
// face; TV is CBC's The National; the ticker never repeats a line; French papers print French; the week opens with
// nothing booked (owner rule 30) and the aide's preset waits as a suggestion; fast-forward still plans recess weeks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, getWorld, playTo } from './_helpers.js';
import { leadPlan, weekStories, outletLive, gossipOutletId } from '../../engine/press.js';
import { callElection } from '../../engine/continuity.js';

test('twelve weeks of papers: distinct headlines and distinct faces on every rack, real show names, no repeated ticker line', async () => {
  const g = await game({ seed: 11 });
  const fr = /[éèàçêôœÉÈÀÇ]|\b(le|la|les|des|du|de|et|sa|ses|l')\b/i;
  for (let i = 0; i < 12 && !g.state.ending; i++) {
    if (i) g.nextWeek();
    g.useSuggestion();
    await g.endWeek();
    const f = g.state.press.feed[g.week];
    const heads = f.pages.map((p) => p.lead.headline.toLowerCase());
    assert.equal(new Set(heads).size, heads.length, `week ${g.week}: ${heads.join(' | ')}`);
    const faces = f.pages.map((p) => p.lead.photo?.id).filter(Boolean);
    assert.equal(new Set(faces).size, faces.length, `week ${g.week} faces: ${faces.join(',')}`);
    assert.ok(['The National', 'CTV National News'].includes(f.tv.show), f.tv.show);
    assert.equal(f.tv.network, f.tv.show === 'The National' ? 'CBC Television' : 'CTV');
    assert.ok(!heads.includes(f.tv.lead.headline.toLowerCase()), `TV leads with its own line: ${f.tv.lead.headline}`);
    const tick = f.ticker.map((t) => t.text);
    assert.equal(new Set(tick).size, tick.length, tick.join(' • '));
    for (const t of f.ticker) assert.ok(!/O-cws|O-ledger/.test(t.outletId));
    assert.doesNotMatch(f.radio.show, /Open Line/);
    const devoir = f.pages.find((p) => p.outlet.lang === 'fr' && p.outlet.kind !== 'weekly');
    // English-only game (owner feedback 7 Dec): a French paper keeps its masthead and prints English, at length
    if (devoir) { const all = `${devoir.lead.headline} ${devoir.lead.body.join(' ')}`; assert.doesNotMatch(all, /\b(les|des|une|dans|avec|sont|c'est|n'est)\b/i, all); assert.ok(devoir.lead.body.length >= 3, 'a full story'); }
    void fr;
    const nat = f.pages.filter((p) => p.outlet.kind !== 'weekly');
    assert.ok(nat.length >= 5, `more outlets on the rack: ${nat.length}`);
    for (const pg of nat) assert.ok(pg.lead.body.join(' ').split(/\s+/).length >= (pg.outlet.kind === 'tabloid' ? 90 : 120), `${pg.outlet.name}: a long lead (${pg.lead.body.join(' ').split(/\s+/).length} words)`);
    assert.ok(f.broadcasts.length >= 2 && f.broadcasts.every((b) => b.segments.length >= 6 && b.segments.some((x) => x.kind === 'panel') && b.segments.some((x) => x.graphicId)), 'two full newscasts with graphics and a panel');
    const local = f.pages.find((p) => p.outlet.kind === 'weekly');
    assert.doesNotMatch(local.lead.body[0], /\(\+\d|\(-\d/, 'the riding paper prints prose, not the ledger');
    assert.ok(f.cartoon == null || f.cartoon.outletName === 'The Globe and Mail');
  }
});

test('the lead plan follows the reference: untaken beat story first, own angle when all are taken', async () => {
  const world = await getWorld();
  const outlets = ['O-globe', 'O-ledevoir', 'O-tsun', 'O-national'].map((id) => ({ outlet_id: id }));
  const one = leadPlan(world, { week: 3, outlets, stories: [{ id: 'a1', topic: 'house', title: 'The Speech from the Throne', anchor: true }] });
  assert.equal(one['O-globe'].headline, 'The Speech from the Throne', 'the first paper on an anchor prints its title');
  const hs = Object.values(one).map((x) => x.headline);
  assert.equal(new Set(hs).size, hs.length, hs.join(' | '));
  const many = leadPlan(world, { week: 3, outlets, stories: weekStories(world, { week: 3, date: '1979-06-18', anchors: [] }) });
  assert.equal(new Set(Object.values(many).map((x) => x.storyId)).size, outlets.length, 'a busy week: every outlet its own story');
});

test('a death is pictured with the dead or with nobody; election night with the party leaders, the new Prime Minister first', async () => {
  // Senator Wagner died in the week of 9 July 1979 (week 6), John Diefenbaker in the week of 13 August (week 11)
  const g = await game({ seed: 7 }), seen = new Set();
  await playTo(g, 6);
  for (let i = 0; i < 6 && !g.state.ending; i++) {
    await g.endWeek();
    const f = g.state.press.feed[g.week];
    for (const [who, re] of [['npc_claude_wagner', /Wagner|WAGNER/], ['npc_john_diefenbaker', /Diefenbaker|DIEF|Chief|CHIEF/]]) {
      for (const lead of [...f.pages.map((x) => x.lead), { ...f.tv.lead, photo: f.tv.lead.who }].filter((x) => re.test(x.headline))) {
        assert.ok(!lead.photo || lead.photo.id === who, `${lead.headline}: ${lead.photo?.name}`);
        if (lead.photo) seen.add(who);
      }
    }
    if (i < 5) g.nextWeek();
  }
  assert.deepEqual([...seen], ['npc_claude_wagner', 'npc_john_diefenbaker'], 'and the dead are shown');
  const e = await game({ seed: 8 });
  callElection(e.state, e.world, { weeks: 1 });
  await e.endWeek(); e.nextWeek(); await e.endWeek();
  const s = e.state, night = s.elections.find((x) => x.kind === 'general');
  assert.ok(night, 'the country voted');
  const leaders = [s.government.pm, ...Object.values(s.parties).map((x) => x.leaderId)];
  const pages = s.press.feed[s.week].pages.filter((x) => x.lead.topic === 'election');
  assert.ok(pages.length >= 5, String(pages.length));
  assert.equal(pages[0].lead.photo?.id, s.government.pm);
  for (const x of pages) assert.ok(!x.lead.photo || leaders.includes(x.lead.photo.id), `${x.outlet.name}: ${x.lead.photo?.name}`);
});

test('outlets publish only between their dates; the gossip column moves when the Journal closes', async () => {
  const world = await getWorld();
  const journal = world.outletById['O-ojournal'];
  assert.ok(outletLive(journal, '1979-12-13'));
  assert.ok(!outletLive(journal, '1980-09-01'));
  assert.equal(gossipOutletId(world, '1979-10-01'), 'O-ojournal');
  assert.equal(gossipOutletId(world, '1980-09-01'), 'O-ocitizen');
});

test('a week opens with nothing booked; the aide suggests a preset; a Standing Plan carries over; fast-forward plans recess', async () => {
  const g = await game({ seed: 3 });
  assert.equal(g.state.player.hours.plan.length, 0);
  assert.ok(g.state.player.hours.suggested.length > 0);
  const d = g.view('desk');
  assert.deepEqual(d.hours.plan, []);
  assert.ok(d.hours.suggested.length > 0 && d.hours.suggested[0].label);
  const r = g.useSuggestion();
  assert.notEqual(r.ok, false);
  assert.ok(g.state.player.hours.plan.length > 0);
  g.setStanding(g.state.player.hours.plan);
  await g.endWeek(); g.nextWeek();
  assert.ok(g.state.player.hours.plan.length > 0, 'the player\'s own Standing Plan is theirs and carries over');
  const h = g.state.briefing?.hooks || g.state.briefing || [];
  for (const x of Array.isArray(h) ? h : []) assert.doesNotMatch(String(x.label || ''), /\w-$/);
});

test('fast-forward through recess books nothing without a Standing Plan (owner rule 30)', async () => {
  const g = await game({ seed: 4 });
  await playTo(g, 3);
  await g.endWeek();
  const before = g.state.stats.weeks.length;
  const r = await g.fastForward({ maxWeeks: 2 });
  const ws = g.state.stats.weeks.slice(before);
  assert.equal(ws.length, r.weeks.length);
  for (const w of ws) assert.equal(w.hours, 0, `fast-forwarded week ${w.week} worked ${w.hours} h`);
});
