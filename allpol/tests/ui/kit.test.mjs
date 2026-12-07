// Node unit tests for the client's poster kit and the fixes that rode with it (no browser): the Wire de-duplicates
// headlines, My Office never prints NaN, the House legend carries every count, the newsstand does not repeat a lead
// face, every board has an illustrated tile, posts carry career signatures, and a new week opens with an empty plan
// (owner rule 30: the game books no hours; the engine's plan is kept only as the aide's suggestion).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wireItems, wireHtml, calm } from '../../ui/kit/wire.js';
import * as K from '../../ui/kit/forum.js';
import { boardTile, TILE_IDS, heroScene, titlePoster, burstSvg, partyField } from '../../ui/kit/scene.js';
import { partText, rangeText } from '../../ui/screens/office.js';
import { firstSentence } from '../../ui/forum/chatter.js';
import { issuesFor } from '../../ui/news/issues.js';
import { rackPages, tvShow } from '../../ui/screens/news.js';
import { S } from '../../ui/core.js';
import { openWeek, hoursLeft, planState, takeSuggestion, confirmPlan, suggestionHours } from '../../ui/forum/plan.js';
import { signature, dress } from '../../ui/forum/people.js';
import { BOARDS } from '../../ui/forum/boards.js';
import { game, getWorld } from '../engine/_helpers.js';

const count = (html, re) => (html.match(re) || []).length;

test('the Wire lists each headline once, with every paper that ran it', () => {
  const names = { a: 'The Globe and Mail', b: 'Le Devoir', c: 'Toronto Sun' };
  const items = wireItems([
    { text: 'THE CLARK MINISTRY IS SWORN IN', outletId: 'a' },
    { text: 'The Clark ministry is sworn in', outletId: 'b' },
    { text: 'The Clark ministry is sworn in.', outletId: 'c' },
    { text: 'Dollar closes at 85.5 U.S. cents', outletId: 'a' },
    { text: '' }, null,
  ], (id) => names[id]);
  assert.equal(items.length, 2);
  assert.deepEqual(items[0].sources, ['The Globe and Mail', 'Le Devoir', 'Toronto Sun']);
  const html = wireHtml(items);
  const [run] = html.split('<div class="ui-wire-run" aria-hidden="true">');
  assert.equal(count(run, /class="ui-wire-item"/g), 2, 'one item per headline in the visible run');
  assert.match(html, /3 papers/);
  assert.equal(calm('THE CLARK MINISTRY IS SWORN IN'), 'The Clark ministry is sworn in');
  assert.equal(calm('Already fine'), 'Already fine');
  assert.match(wireHtml([], { fallback: 'Week of 4 June 1979' }), /Week of 4 June 1979/);
});

test('Where you stand never prints NaN, whatever shape a part has', () => {
  assert.equal(partText({ label: 'Evidence', value: 'cold' }), 'Evidence: cold');
  assert.equal(partText({ label: 'Local', value: 61.4 }), 'Local 61');
  assert.equal(partText({ label: 'Personal $', value: 21400 }), 'Personal $ $21,400');
  assert.equal(partText({ label: 'Stress', value: { band: 'very_high' } }), 'Stress: very high');
  for (const v of [undefined, null, NaN, '', {}]) assert.doesNotMatch(partText({ label: 'X', value: v }), /NaN|undefined|null|object/);
});

test('the House legend carries every party, full name and count; the seat bar marks the majority', () => {
  const seats = { PC: 136, LIB: 114, NDP: 26, SC: 6 };
  const html = K.seatLegend(seats, { mine: 'PC' });
  for (const t of ['Progressive Conservative', '136', 'Liberal', '114', 'New Democratic', '26', 'Social Credit', '6']) assert.ok(html.includes(t), t);
  assert.match(html, /class="is-mine"/);
  const bar = K.seatBar(seats, { total: 282, majority: 142 });
  assert.match(bar, /142 for a majority/);
  assert.match(bar, /left:50\.35%/);
  assert.equal(count(bar, /class="ui-seg /g), 4);
});

test('the newsstand marks a repeated lead and never shows the same face twice', () => {
  const who = { id: 'npc_clark', name: 'Joe Clark' };
  const pages = [
    { outlet: { id: 'a', name: 'The Globe and Mail' }, lead: { headline: 'The Clark ministry is sworn in', photo: who } },
    { outlet: { id: 'b', name: 'Le Devoir' }, lead: { headline: 'The Clark ministry is sworn in', photo: who } },
    { outlet: { id: 'c', name: 'The Peterborough Examiner' }, lead: { headline: 'Member reports to the riding', photo: { id: 'p1' } } },
  ];
  const out = rackPages(pages);
  assert.equal(out[0].dupOf, null);
  assert.equal(out[0].fp.lead.photo.id, 'npc_clark');
  assert.equal(out[1].dupOf, 'The Globe and Mail');
  assert.equal(out[1].fp.lead.photo, null);
  assert.equal(out[2].dupOf, null);
  assert.equal(pages[1].lead.photo.id, 'npc_clark', 'the feed itself is not changed');
  assert.equal(tvShow({ show: 'The National', network: 'CBC Television' }), 'The National');
});

test('every board has an illustrated poster tile, and the scenes draw', () => {
  for (const id of Object.keys(BOARDS)) {
    const t = boardTile(id);
    assert.match(t, /^<span class="ui-tile/, id);
    assert.match(t, /<svg/, id);
    assert.doesNotMatch(t, /undefined|NaN/, id);
  }
  assert.deepEqual(Object.keys(BOARDS).filter((id) => !TILE_IDS.includes(id)), [], 'no board falls back to the plain tile');
  for (const svg of [heroScene({ mood: 'day' }), heroScene({ mood: 'sitting' }), heroScene({ mood: 'night' }), titlePoster(), burstSvg()]) {
    assert.match(svg, /^<svg[\s\S]*<\/svg>$/);
    assert.doesNotMatch(svg, /undefined|NaN/);
  }
  assert.equal(partyField('PC'), partyField('PC'));
  assert.notEqual(partyField('PC'), partyField('LIB'));
});

test('posts carry the author sidebar, the career signature and a Hear, hear! count', () => {
  const author = { id: 'npc_x', name: 'Flora MacDonald', party: 'PC', role: 'Secretary of State for External Affairs', sig: ['Secretary of State for External Affairs (1979–present)', 'Member of Parliament for Kingston and the Islands, Ont. (1972–present)'], posts: 812, stars: 4 };
  const html = K.post({ id: 'p1', kind: 'post', author, at: 'Mon 4 June, 09:00', body: 'Colleagues.\n\nA word.', reactions: { hear: 4 } }, { n: 1, heard: true });
  assert.match(html, /class="ui-post ui-post--post"/);
  assert.match(html, /class="ui-author" style="--field:#/);
  assert.match(html, /<footer class="ui-sig"><span>Secretary of State for External Affairs \(1979–present\)<\/span>/);
  assert.match(html, /Posts 812/);
  assert.match(html, /aria-label="Standing 4 of 5"/);
  assert.match(html, /aria-pressed="true"[^>]*>Hear, hear! <b data-out="n">· 5<\/b>/);
  assert.equal(count(html, /<p>/g), 2);
  const gm = K.post({ id: 'g1', kind: 'gm', body: 'The Gallery noticed.' });
  assert.match(gm, /ui-post--gm/);
  assert.match(gm, /ui-post-kind--gm/);
  const div = K.post({ id: 'd1', kind: 'division', division: { number: 3, motion: 'Address in Reply', yeas: 140, nays: 130 } });
  assert.match(div, /CARRIED|Carried/i);
  const esc = K.post({ id: 'e', author: { id: 'n', name: '<b>x</b>' }, body: '<script>' });
  assert.doesNotMatch(esc, /<script>|<b>x<\/b>/);
});

test('the board index and thread list render as poster panels', () => {
  const idx = K.boardIndex([{ id: 'hill', title: 'Arriving on the Hill', boards: [{ id: 'clerk', name: "The Clerk's Office", desc: 'Swearing-in.', threads: 3, posts: 6, unread: true }, { id: 'pmo', name: "The Prime Minister's Office", locked: { reason: 'PMO staff only.' }, private: true }] }]);
  assert.match(idx, /class="ui-boards"/);
  assert.match(idx, /class="ui-cat ui-cat--0"/);
  assert.equal(count(idx, /<li class="ui-board/g), 2);
  assert.match(idx, /PMO staff only\./);
  const tl = K.threadList({ board: { id: 'clerk', name: "The Clerk's Office" }, threads: [{ id: 't1', title: 'Welcome', sticky: true, starter: { id: 'a', name: 'A' } }, { id: 't2', title: 'Second', starter: { id: 'b', name: 'B' } }], page: 1, pages: 2, base: '#board/clerk/' });
  assert.match(tl, /class="ui-tlist"/);
  assert.match(tl, /ui-trow-sep/);
  assert.match(tl, /href="#board\/clerk\/2"/);
});

test('a new week opens with nothing booked; the aide suggestion is one click away', async () => {
  const world = await getWorld();
  const g = await game({});
  S.world = world; S.game = g;
  try {
    assert.equal(g.state.player.hours.plan.length, 0, 'the engine opens the week empty');
    assert.ok(g.state.player.hours.suggested.length > 0, 'and keeps a preset as the aide\'s suggestion');
    assert.equal(openWeek({ fresh: true }), true);
    assert.equal(g.state.player.hours.plan.length, 0, 'the plan starts empty');
    const p = planState();
    assert.equal(p.week, 1); assert.equal(p.confirmed, false);
    assert.ok(suggestionHours() > 0);
    assert.equal(hoursLeft(), g.view('desk').hours.free, 'every free hour is the player\'s');
    assert.equal(openWeek(), false, 'only once a week');
    const r = takeSuggestion();
    assert.notEqual(r.ok, false);
    assert.equal(planState().confirmed, true);
    assert.ok(hoursLeft() < g.view('desk').hours.free);
    await g.endWeek(); g.nextWeek();
    assert.equal(g.state.week, 2);
    assert.equal(openWeek(), true);
    assert.equal(g.state.player.hours.plan.length, 0, 'the next week opens empty too');
    assert.equal(planState().week, 2);
    confirmPlan();
    assert.equal(planState().confirmed, true);
  } finally { S.game = null; }
});

test('a save from before the rule keeps the plan it had', async () => {
  const world = await getWorld();
  const g = await game({});
  S.world = world; S.game = g;
  try {
    await g.endWeek(); g.nextWeek();
    delete g.state.ui?.plan;
    // a save from before the engine opened weeks empty: the plan was booked and there was no suggestion
    g.setPlan(g.state.player.hours.suggested); delete g.state.player.hours.suggested;
    const n = g.state.player.hours.plan.length;
    assert.ok(n > 0);
    assert.equal(openWeek(), false);
    assert.equal(g.state.player.hours.plan.length, n);
    assert.equal(planState().confirmed, true);
  } finally { S.game = null; }
});

test('career signatures read like the Hill: riding, province, years, offices', async () => {
  const world = await getWorld();
  const g = await game({});
  S.world = world; S.game = g;
  try {
    const me = signature({ id: g.state.player.id, kind: 'player' });
    assert.match(me[0], /^Member of Parliament for Peterborough, Ont\. \(1979–present\)$/);
    assert.match(me[1], /Progressive Conservative caucus/);
    const minister = world.ministry?.[0];
    if (minister) {
      const sig = signature({ id: minister.npcId });
      assert.ok(sig.length >= 1);
      assert.ok(sig.some((l) => /–present\)$/.test(l)));
      assert.doesNotMatch(sig.join(' '), /undefined|NaN/);
    }
    const d = dress({ id: g.state.player.id, kind: 'player', name: 'Me' });
    assert.ok(Array.isArray(d.sig) && d.stars >= 1 && d.posts >= 0);
  } finally { S.game = null; }
});

test('expected ranges keep their signs; party lines are not cut at "Mr."', () => {
  assert.equal(rangeText(2.5, 3.7), '+2.5–3.7');
  assert.equal(rangeText(-25.2, -16.8), '−16.8 to −25.2');
  assert.doesNotMatch(rangeText(-25.2, -16.8), /\+-/);
  assert.equal(firstSentence('The Prime Minister made a commitment and Mr. Stanfield is reviewing it. Canada will not be bullied.'), 'The Prime Minister made a commitment and Mr. Stanfield is reviewing it.');
});

test('each paper\'s articles draw on their own story; a French paper appears in English', async () => {
  const world = await getWorld();
  const g = await game({ seed: 9 });
  S.world = world; S.game = g;
  try {
    for (let i = 0; i < 4; i++) { if (i) g.nextWeek(); g.useSuggestion(); await g.endWeek(); }
    const issues = issuesFor(g.week);
    assert.ok(issues.length >= 3);
    const leads = issues.map((x) => x.front.lead.headline);
    assert.equal(new Set(leads).size, leads.length, leads.join(' | '));
    const devoir = issues.find((x) => x.outlet.lang === 'fr' && x.outlet.kind !== 'weekly');
    assert.ok(devoir, 'a French daily on the rack');
    // English only (owner feedback 7 Dec): the French daily appears in translation, under its own masthead
    const french = /\b(le gouvernement|l'opposition|les libéraux|député|cette semaine|selon|a déclaré)\b/i;
    for (const sec of devoir.sections) { assert.doesNotMatch(sec.title, /Nouvelles|Économie|Communes/); for (const a of sec.articles) for (const b of a.body) assert.doesNotMatch(b, french, `${a.headline}: ${b}`); }
    for (const b of devoir.editorial?.body || []) assert.doesNotMatch(b, french);
    for (const c of devoir.columns || []) for (const b of c.body) assert.doesNotMatch(b, french, b);
    assert.ok(devoir.sections[0].articles[0].body.length >= 3, 'the lead runs to several paragraphs');
    // nothing from the future: a June paper never prints the December budget
    for (const x of issues) for (const sec of x.sections) for (const a of sec.articles) for (const b of a.body) assert.doesNotMatch(b, /(October|November|December) 1979|\b198\d\b/, `${x.outlet.name}: ${b}`);
    for (const x of issues) for (const a of x.sections[0].articles) assert.equal(a.photoCaption, a.tags.includes('player') ? a.photoCaption : null);
    // an English paper's issue lead quotes the lines of the issue it is about, not another one
    for (const x of issues.filter((y) => y.outlet.lang === 'en' && y.front.lead.issueId)) {
      const iss = world.issues.find((i) => i.id === x.front.lead.issueId);
      const body = x.sections[0].articles[0].body.join(' ');
      const other = world.issues.filter((i) => i.id !== iss.id).flatMap((i) => Object.values(i.partyLines || {})).map((l) => firstSentence(l).slice(0, 40));
      for (const o of other) assert.ok(!body.includes(o), `${x.outlet.name} (${iss.id}) quotes another issue: ${o}`);
    }
  } finally { S.game = null; }
});
