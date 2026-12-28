// Node unit tests for the client's poster kit and the fixes that rode with it (no browser): the Wire de-duplicates
// headlines, My Office never prints NaN, the House legend carries every count, the newsstand does not repeat a lead
// face, every board has an illustrated tile, posts carry career signatures, and a new week opens with an empty plan
// (owner rule 30: the game books no hours; the engine's plan is kept only as the aide's suggestion).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wireItems, wireHtml, calm } from '../../ui/kit/wire.js';
import * as K from '../../ui/kit/forum.js';
import { bigMoment, commission } from '../../ui/kit/delight.js';
import * as ART from '../../art/index.js';
import { partText, rangeText } from '../../ui/screens/office.js';
import { firstSentence } from '../../ui/forum/chatter.js';
import { issuesFor } from '../../ui/news/issues.js';
import { rackPages, tvShow, render as renderNews } from '../../ui/screens/news.js';
import { repliesFor } from '../../ui/forum/chatter.js';
import { gmAnswer } from '../../ui/forum/actions.js';
import { S } from '../../ui/core.js';
import { openWeek, hoursLeft, planState, takeSuggestion, confirmPlan, suggestionHours } from '../../ui/forum/plan.js';
import { signature, dress } from '../../ui/forum/people.js';
import { BOARDS, threadsOf } from '../../ui/forum/boards.js';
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
  assert.equal(count(html, /class="ui-wire-item"/g), 2, 'each headline is in the strip once');
  assert.equal(count(html, / data-now/g), 1, 'one of them is on the line');
  assert.doesNotMatch(html, /ui-wire-track|aria-hidden="true"><(a|span) class="ui-wire-item"/, 'no doubled marquee run');
  assert.match(html, /data-wire-next aria-label="Next headline, 1 of 2"/);
  assert.doesNotMatch(wireHtml(items.slice(0, 1)), /data-wire-next/, 'one headline needs no Next key');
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

test('a board row is type alone and a person in a row is the name object\'s tab; the drawn scenes still draw', () => {
  // no board carries a drawn tile any more: its row is the name, the counts and the latest post, in type
  for (const id of Object.keys(BOARDS)) {
    const row = K.boardRow({ id, name: BOARDS[id].name || id, threads: 3, posts: 9, latest: { title: 'A thread', who: { id: 'npc_x', name: 'Flora MacDonald', party: 'PC' }, at: 'Mon 4 June' } });
    assert.doesNotMatch(row, /ui-tile|pl-cut|<svg class="pl-/, id);
    assert.doesNotMatch(row, /undefined|NaN/, id);
  }
  // the people in a row: the typed card tab under 96 px, the typed seat card at 96 px and over, nobody drawn
  const flora = { id: 'npc_x', name: 'Flora MacDonald', party: 'PC', role: 'Secretary of State for External Affairs' };
  const tab = ART.face(flora, { size: 40 });
  assert.match(tab, /^<figure class="ap-face ap-tab [^"]*"[^>]*role="img" aria-label="Flora MacDonald \(Progressive Conservative\), Secretary of State for External Affairs"><span class="ap-tab-in" aria-hidden="true">FM<\/span><\/figure>$/);
  const card = ART.face(flora, { size: 128 });
  assert.match(card, /<span class="ap-seat"><span class="ap-seat-name">Flora MacDonald<\/span><span class="ap-seat-line">Secretary of State for External Affairs<\/span><\/span>/);
  for (const html of [tab, card, K.author ? K.author(flora) : '']) assert.doesNotMatch(html, /<svg class="ap-cari|ap-face-img/);
  // the paper a new member is handed: the Clerk's certificate, the member's particulars escaped, a stamp and no drawing
  const paper = commission({ name: 'Ann <b>Example</b>', riding: 'Peterborough', prov: 'Ontario', date: '4 June 1979' });
  for (const w of ['House of Commons', 'Office of the Clerk', 'Peterborough', 'Ontario', '4 June 1979', 'Ann &lt;b&gt;Example']) assert.ok(paper.includes(w), w);
  assert.doesNotMatch(paper, /<svg|undefined|NaN/);
  assert.equal(bigMoment('Sworn in', { moment: 'sworn' }), false, 'with no page there is nothing to stage');
});

test('posts carry the author strip, the calling-card signature and a Hear, hear count', () => {
  const author = { id: 'npc_x', name: 'Flora MacDonald', party: 'PC', role: 'Secretary of State for External Affairs, PC', sig: ['Secretary of State for External Affairs (1979–present)', 'Member of Parliament for Kingston and the Islands, Ont. (1972–present)'], posts: 812, stars: 4 };
  const html = K.post({ id: 'p1', kind: 'post', author, at: 'Mon 4 June, 09:00', body: 'Colleagues.\n\nA word.', reactions: { hear: 4 } }, { n: 1, heard: true });
  assert.match(html, /class="ui-post pr-post ui-post--post"/);
  assert.match(html, /class="ui-author pr-author" data-party="PC"/);
  assert.match(html, /<footer class="ui-sig pr-callcard"><span>Secretary of State for External Affairs \(1979–present\)<\/span>/);
  assert.match(html, /<span class="ui-author-role">Secretary of State for External Affairs<\/span>/, 'no party code in the role');
  assert.match(html, /Progressive Conservative/);
  assert.match(html, /aria-pressed="true"[^>]*>Hear, hear <b data-out="n">5<\/b>/);
  assert.equal(count(html, /class="ui-btn/g), 1, 'Hear, hear is the only filled key');
  assert.match(html, /<details class="pr-more"><summary>More<\/summary>/);
  // a whip notice prints its line in HTML text on the pink slip; a release ends with the mark
  assert.match(K.post({ id: 'w', kind: 'whip', whipLines: 3, author, body: 'Be in the House.' }), /stock--pink[\s\S]*pr-whip-line">Three-line whip</);
  assert.match(K.post({ id: 'r', kind: 'release', author, body: 'News.' }), /stock--bond[\s\S]*-30-/);
  assert.equal(count(html, /<p>/g), 2);
  const gm = K.post({ id: 'g1', kind: 'gm', body: 'The Gallery noticed.', result: { band: 'hit', preview: [{ meter: 'Caucus', delta: 3 }, { meter: 'Whip', delta: -2 }] } });
  assert.match(gm, /stock--newsprint/);
  assert.match(gm, /The verdict: <b>a hit<\/b>/, 'the grade is said in text');
  assert.equal(count(gm, /<li class="is-/g), 2, 'a small meter per effect');
  assert.match(gm, /ui-post--gm/);
  assert.match(gm, /ui-post-kind--gm/);
  const div = K.post({ id: 'd1', kind: 'division', division: { number: 3, motion: 'Address in Reply', yeas: 140, nays: 130 } });
  assert.match(div, /CARRIED|Carried/i);
  const esc = K.post({ id: 'e', author: { id: 'n', name: '<b>x</b>' }, body: '<script>' });
  assert.doesNotMatch(esc, /<script>|<b>x<\/b>/);
});

test('the board index is strips on an ink rule, and thread lists render', () => {
  const idx = K.boardIndex([{ id: 'hill', title: 'Arriving on the Hill', boards: [{ id: 'clerk', name: "The Clerk's Office", desc: 'Swearing-in.', threads: 3, posts: 6, unread: true }, { id: 'pmo', name: "The Prime Minister's Office", locked: { reason: 'PMO staff only.' }, private: true }] }]);
  assert.match(idx, /class="ui-boards pr-index"/);
  assert.match(idx, /class="ui-cat pr-cat"/);
  assert.doesNotMatch(idx, /ui-cat--\d/, 'no rotating colour bars');
  assert.match(idx, /1 new/, 'the unread count on the strip');
  assert.equal(count(idx, /<li class="ui-board/g), 2);
  assert.match(idx, /PMO staff only\./);
  // a board with threads never says 'No posts yet', even when no latest post is known
  assert.doesNotMatch(K.boardRow({ id: 'x', name: 'X', threads: 2, posts: 0 }), /No posts yet/);
  assert.match(K.boardRow({ id: 'x', name: 'X', threads: 0, posts: 0 }), /No posts yet/);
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

test('newscasts have a rundown with graphics; the boards carry the week\'s talk; replies and the GM answer what was written', async () => {
  const world = await getWorld();
  const g = await game({ seed: 11 });
  S.world = world; S.game = g;
  try {
    for (let i = 0; i < 2; i++) { if (i) g.nextWeek(); g.useSuggestion(); await g.endWeek(); }
    const feed = g.state.press.feed[g.week];
    assert.ok(feed.broadcasts.length >= 2, 'two networks on the air');
    for (const b of feed.broadcasts) {
      const html = renderNews({ args: ['tv', String(g.week), b.outletId] });
      assert.match(html, /class="ui-cast[ "]/); assert.match(html, /data-action="tv-play" aria-pressed="false"/, "paused: no autoplay"); assert.match(html, /ui-gfx-bar/, `${b.show} shows a graphic`); assert.match(html, /The panel/);
      assert.doesNotMatch(html, /undefined|NaN|\[object/);
    }
    // the week's talk is on the boards, several posts a thread, nobody speaking French
    const talk = [...threadsOf('caucus'), ...threadsOf('scrums'), ...threadsOf('venues')].filter((t) => /-talk\d+-/.test(t.id));
    assert.ok(talk.length >= 4, `talk threads: ${talk.length}`);
    assert.ok(talk.reduce((n, t) => n + t.posts.length, 0) >= 10);
    for (const t of talk) for (const p of t.posts) { assert.ok(p.author?.name, t.id); assert.ok(p.body.join(' ').split(' ').length >= 25, p.body.join(' ')); assert.doesNotMatch(p.body.join(' '), /\b(le gouvernement|nous|député)\b/); }
    // replies quote the player's own sentence
    const mine = 'The cannery in Lakefield has laid off forty people since March. I am asking the minister to meet the union before the House rises. Nobody in this town believes a study will reopen the line.';
    for (const board of ['caucus', 'releases', 'party_forum', 'lobbies']) {
      const rs = repliesFor(board, mine, { week: g.week, seed: 'x' });
      assert.ok(rs.length >= 2, `${board}: ${rs.length} replies`);
      assert.ok(rs.every((r) => /cannery in Lakefield|asking the minister|Nobody in this town/.test(r.text)), rs.map((r) => r.text).join(' | '));
    }
    // the GM answers the question that was asked, from this game
    const a = gmAnswer('How many seats does the government need to survive a confidence vote?');
    assert.match(a[0], /You asked: "How many seats/);
    assert.match(a.join(' '), /A majority is 142 of 282/);
    assert.match(gmAnswer('What should I do next turn?').join(' '), /For next turn/);
    assert.doesNotMatch(gmAnswer('Tell me about real history').join(' '), /alternate|History runs/);
  } finally { S.game = null; }
});
