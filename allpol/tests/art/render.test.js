// Every exported render function returns well-formed markup for its fixture, with no external references
// (ARCH §13.3), and escapes text it is given.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../../art/index.js';
import * as F from '../../art/fixtures.js';
import { balance, externalRefs, EVIL, escaped } from './_helpers.js';
import { readFileSync } from 'node:fs';

const C = F.CAST;
const mode = 'caricature';
const ms = F.MILESTONES[0];

// [name, () => markup, svg?]
const CASES = [
  ['renderCaricature', () => A.renderCaricature(F.PLAYER_LOOK, { size: 128 }), true],
  ['renderCaricature ink', () => A.renderCaricature(F.PLAYER_LOOK, { mode: 'ink', expression: 'shout', background: 'paper' }), true],
  ['caricature', () => A.caricature(C.clark, { size: 72 }), true],
  ['face', () => A.face(C.player, { size: 'md', mode, caption: true })],
  ['face legacy photo mode (drawn)', () => A.face(C.clark, { size: 'lg', mode: 'photo', credit: true })],
  ['chamber portrait, in committee', () => A.chamber(F.chamberFixture(), { orientation: 'portrait', committee: true }), true],
  ['real nameplate', () => A.masthead({ id: 'O-globe', name: 'The Globe and Mail', mastheadStyle: 'broadsheet_classic' }, { date: '1979-12-12' })],
  ['tv title card', () => A.tvCard({ show: 'The National', network: 'CBC', lead: { headline: 'Budget night' } })],
  ['faceStack', () => A.faceStack([C.clark, C.trudeau, C.broadbent], { size: 'sm' })],
  ['monogram', () => A.monogram('Alex Morrow', 'PC')],
  ['posterPreview', () => A.posterPreview(F.PLAYER_LOOK, { name: 'Alex Morrow', riding: 'Peterborough', party: 'PC' })],
  ['avatarBuilderHtml', () => A.avatarBuilderHtml(F.PLAYER_LOOK, { gender: 'm', name: 'Alex Morrow', party: 'PC' })],
  ...['PC', 'LIB', 'NDP', 'SC', 'OTH'].flatMap((p) => ['badge', 'rosette', 'flat', 'mono'].map((v) => [`emblem ${p} ${v}`, () => A.emblem(p, { variant: v }), !(p === 'OTH' && v === 'badge')])),
  ['partyChip', () => A.partyChip('NDP')],
  ['partyTag', () => A.partyTag('SC')],
  ['provinceMap', () => A.provinceMap(F.MAPVIEW, { interactive: true, highlight: 'ON' }), true],
  ['provinceTable', () => A.provinceTable(F.MAPVIEW)],
  ['provinceSummary', () => A.provinceSummary(F.MAPVIEW)],
  ['hemicycle', () => A.hemicycle(F.MAPVIEW.hemicycle, { size: 'lg' })],
  ['chamber', () => A.chamber(F.chamberFixture(), { showStanding: true }), true],
  ['masthead', () => A.masthead(F.FRONT.outlet || F.OUTLETS[Object.keys(F.OUTLETS)[0]])],
  ['frontPage full', () => A.frontPage(F.FRONT, { size: 'full', mode, actions: true })],
  ['frontPage card', () => A.frontPage(F.FRONT_FR, { size: 'card', mode })],
  ['frontPage thumb', () => A.frontPage(F.FRONT_TABLOID, { size: 'thumb', mode })],
  ['frontPage weekly', () => A.frontPage(F.FRONT_WEEKLY, { size: 'full', mode })],
  ['articlePage', () => A.articlePage(F.ARTICLE, { mode })],
  ['newspaperIssue', () => A.newspaperIssue(F.ISSUE, { mode })],
  ['newsstand', () => A.newsstand(F.FEED.pages, { mode })],
  ['tvCard', () => A.tvCard(F.FEED.tv, { mode })],
  ['radioCard', () => A.radioCard(F.FEED.radio, { mode })],
  ['newscast', () => A.newscast(F.NEWSCAST, { graphics: F.NEWSCAST_GRAPHICS })],
  ...['open', 'report', 'graphic', 'interview', 'panel', 'close'].map((k, i) => [`tvSlide ${k}`, () => A.tvSlide(F.NEWSCAST.segments[i], { anchor: C.rennick, graphics: F.NEWSCAST_GRAPHICS, index: i, total: 6 })]),
  ['studioGraphic', () => A.studioGraphic(F.NEWSCAST_GRAPHICS[0])],
  ['ticker', () => A.ticker(F.FEED.ticker)],
  ['wireStrip', () => A.wireStrip(F.FEED.wire)],
  ['gossipColumn', () => A.gossipColumn(F.FEED.gossip, { mode })],
  ['hansard', () => A.hansard(F.FEED.hansard, { title: 'Oral Questions' })],
  ['pollChart', () => A.pollChart(F.POLL, { width: 420 }), true],
  ['pollChart narrow', () => A.pollChart(F.POLL, { width: 300 }), true],
  ['pollList', () => A.pollList(F.POLL)],
  ['pollBox', () => A.pollBox(F.POLL)],
  ['face: the tab', () => A.face(C.clark, { size: 'sm' })],
  ['face: the name object', () => A.face(C.clark, { size: 'lg' })],
  ['face: the print', () => held(() => A.face(AIDE, { size: 'xl', print: true, credit: true }))],
  ...A.SCENES.map((s, i) => [`cartoon ${s.id}`, () => inked(s.id, () => A.cartoon({ sceneId: s.id, cast: [C.clark, C.trudeau, C.broadbent].slice(0, s.castSlots).map((who) => ({ who, label: 'LABEL' })), caption: 'A caption', outletName: 'The Courier' }))]),
  ['badge', () => A.badge(ms, { size: 72 })],
  ['badge unearned', () => A.badge(ms, { earned: false })],
  ['badgeShelf', () => A.badgeShelf(F.MILESTONES)],
  ['milestoneToast', () => A.milestoneToast(ms)],
  ...Object.keys(A.STAMP_WORDS).map((w) => [`stamp ${w}`, () => A.stamp(w, { size: 120 })]),
  ['stamp seal', () => A.stamp('RECEIVED', { kind: 'seal', sub: 'PMO' })],
  ['stamp embossed', () => A.stamp('SECRET', { kind: 'embossed' })],
  ...['regard5', 'bar', 'thermo', 'dial', 'ribbon'].map((k) => [`meter ${k}`, () => A.meter(0.6, { kind: k, label: 'Meter', band: 3, range: k === 'regard5' ? [1, 3] : undefined })]),
  ['heckleMeter', () => A.heckleMeter(70)],
  ['diary', () => A.diary(F.DIARY, { today: '1979-12-12', weekLabel: 'Week of 10 December 1979', hoursLeft: 23 })],
  ...['phone', 'note', 'letter', 'telex', 'dinner', 'lunch', 'drinks', 'scrum'].map((c) => [`channelChrome ${c}`, () => A.channelChrome(c, { who: C.clark, title: 'Title', venue: 'Venue', mode })]),
  ...['slip', 'invitation', 'whip', 'memo', 'letter'].map((k) => [`envelope ${k}`, () => A.envelope({ kind: k, from: 'From', to: 'To', time: '10:40', text: 'Text', urgent: true })]),
  ['resultBox', () => A.resultBox({ band: 'B+', preview: [{ meter: 'Profile', delta: 2 }], stamp: 'FILED' })],
  ...Object.keys(A.BROADCAST_ICONS).map((id) => [`glyph ${id}`, () => A.glyph(id)]),
  ...A.SEAL_IDS.map((id) => [`letterhead ${id}`, () => A.letterhead(id)]),
  ['forumHeader', () => A.forumHeader(F.FORUM_HEADER, { mode })],
  ['breadcrumbs', () => A.breadcrumbs([{ label: 'Index', href: '#' }, { label: 'House' }])],
  ['pager', () => A.pager(2, 7)],
  ['boardIndex', () => A.boardIndex(F.CATEGORIES, { mode })],
  ['forumLegend', () => A.forumLegend()],
  ['threadList', () => A.threadList(F.THREADS, { mode })],
  ['thread', () => A.thread(F.THREAD, { mode })],
  ['composer', () => A.composer(F.COMPOSER)],
  ['authorCard', () => A.authorCard(C.broadbent, { mode })],
  ['whoAround', () => A.whoAround([C.clark, C.trudeau], { mode })],
  ['onlineList', () => A.onlineList([C.clark, C.trudeau])],
  ['activityFeed', () => A.activityFeed(F.ACTIVITY, { mode })],
  ['notifications', () => A.notifications(F.NOTES, { mode })],
  ['hoursPanel', () => A.hoursPanel(23, 60, { week: 'Week of 10 December' })],
  ['pmList', () => A.pmList(F.PMS, { mode })],
  ['conversation', () => A.conversation(F.CONVO, { mode })],
  ['personCard', () => A.personCard(C.broadbent, { mode, stats: [{ label: 'Clout', value01: 0.8 }] })],
  ['nameTag', () => A.nameTag(C.clark)],
];

// fixtures for the two seams: a slot that holds a file, and a person whose file holds a print
const PIX = (id) => ({ files: { 640: `${id}-640.0a1b2c3d.avif`, 1280: `${id}-1280.0a1b2c3d.avif` }, webp: { 1280: `${id}-1280.0a1b2c3d.webp` }, w: 1280, h: 853, focal: [0.5, 0.4], avg: '#556070' });
const MANIFEST = JSON.parse(readFileSync(new URL('../../assets/plates/manifest.json', import.meta.url), 'utf8'));
function holding(ids, fn) {
  A.setPlateManifest([...A.MORE_SLOTS, ...MANIFEST]);
  A.setPlateFiles({ v: 1, files: Object.fromEntries(ids.map((id) => [id, PIX(id)])) });
  try { return fn(); } finally { A.setPlateManifest([]); A.setPlateFiles(null); }
}
const inked = (sceneId, fn) => holding([A.toonFor(sceneId)], fn);
const AIDE = { id: 'gen_0042', name: 'Nora Whitcombe', kind: 'generated', gender: 'f', born: 1941, role: 'Legislative assistant', job: { kind: 'staff', role: 'legislative_assistant' } };
function held(fn) {
  A.setPortraitLibrary({ v: 1, enabled: true, portraits: { pool_w1: { set: 'pool', presents: 'woman', age_band: '30 to 39', files: { 256: 'pool_w1-256.0a1b2c3d.avif', 512: 'pool_w1-512.0a1b2c3d.avif' }, w: 512, h: 640, avg: '#5a5148', credit: { author: 'The game', source: 'Made for the game', licence: 'CC0' } } } });
  A.bindPeople({ state: { seed: 1, date: '1979-06-04', player: { id: 'pc_1' } }, cardOf: () => null });
  try { return fn(); } finally { A.setPortraitLibrary(null); A.bindPeople(null); }
}

for (const [name, fn, svg] of CASES) {
  test(`renders: ${name}`, () => {
    const out = fn();
    assert.equal(typeof out, 'string', 'returns a string');
    assert.ok(out.length > 10, 'non-empty');
    if (svg) assert.match(out.trimStart(), /^<svg[\s>]/, 'is an <svg>');
    const err = balance(out, { svg: !!svg });
    assert.equal(err, null, err || '');
    assert.deepEqual(externalRefs(out), [], 'no external URL');
    assert.ok(!/\b(?:undefined|NaN)\b/.test(out.replace(/<[^>]*>/g, ' ')), 'no undefined/NaN in visible text');
    assert.ok(!/="(?:undefined|NaN)"/.test(out), 'no undefined/NaN attribute');
  });
}

test('every text field is escaped (a <script> name renders as text)', () => {
  const evil = { id: 'gen_0001', name: EVIL, party: 'PC', riding: EVIL, role: EVIL };
  const outs = {
    face: A.face(evil, { caption: true }),
    nameTag: A.nameTag(evil),
    authorCard: A.authorCard(evil),
    personCard: A.personCard(evil),
    post: A.post({ id: 'p', kind: 'post', author: evil, title: EVIL, body: EVIL, at: EVIL }),
    frontPage: A.frontPage({ ...F.FRONT, lead: { ...F.FRONT.lead, headline: EVIL } }, { size: 'full' }),
    stamp: A.stamp(EVIL),
    meter: A.meter(0.5, { kind: 'bar', label: EVIL }),
    envelope: A.envelope({ kind: 'slip', from: EVIL, text: EVIL }),
    ticker: A.ticker([EVIL]),
    hansard: A.hansard([{ speaker: EVIL, text: EVIL }]),
    faceLarge: A.face(evil, { size: 'lg' }),
    facePrint: held(() => A.face({ ...evil, gender: 'f', born: 1941, job: { kind: 'staff', role: 'secretary' } }, { size: 'xl', print: true, credit: true })),
    cartoon: inked('tightrope', () => A.cartoon({ sceneId: 'tightrope', cast: [{ who: evil, label: EVIL }], caption: EVIL, outletName: EVIL, signature: EVIL })),
    masthead: A.masthead({ name: EVIL, style: 'broadsheet' }),
    breadcrumbs: A.breadcrumbs([{ label: EVIL }]),
    composer: A.composer({ ...F.COMPOSER, newThread: true, title: EVIL, text: EVIL }),
  };
  for (const [k, out] of Object.entries(outs)) assert.ok(escaped(out), `${k} escapes its text`);
});

test('the scene catalogue in assets matches SCENES', async () => {
  const { readFileSync } = await import('node:fs');
  const json = JSON.parse(readFileSync(new URL('../../assets/cartoon-scenes.json', import.meta.url), 'utf8'));
  assert.deepEqual(json.map((s) => s.id), A.SCENE_IDS, 'run node art/build/build-scenes.mjs');
  for (const s of json) {
    assert.equal(s.realSafe, true);
    assert.ok(s.castSlots >= 1 && s.castSlots <= 3);
    assert.ok(s.topics.length && s.satire.every((d) => ['dry', 'sharp', 'savage'].includes(d)));
  }
});

test('a name tag carries no party code: a stripe and the logo, the full name in the title and aria-label', () => {
  for (const w of [C.clark, { id: 'x1', name: 'Pat Doe', party: 'LIB' }, { id: 'x2', name: 'Sam Roe', party: 'NDP' }]) {
    const out = A.nameTag(w);
    const textNodes = out.replace(/<title>[^<]*<\/title>/g, '').replace(/<[^>]*>/g, '\u0000').split('\u0000').map((x) => x.trim()).filter(Boolean);
    assert.ok(textNodes.every((t) => !/^(PC|Lib\.?|NDP|SC)$|\((PC|Lib\.?|NDP)\)/.test(t)), `no code: ${textNodes.join(' | ')}`);
    assert.match(out, /aria-label="(Progressive Conservative|Liberal|New Democratic)"/);
  }
});


// ---------------------------------------------------------------- the front page (batch 5)
test('a full front page: kicker, headline, italic deck, a wire picture with its caption, the lead to the foot, the poll box and the Inside index in the lead, fold, folio and -30-', () => {
  const h = holding(['wire-gas-queue'], () => A.frontPage(F.FRONT, { size: 'full', actions: true }));
  const lead = h.slice(h.indexOf('<section class="ap-fp-lead'), h.indexOf('<div class="ap-fp-side">'));
  // nothing is laid over the picture, nobody is drawn, and the page holds no drawn cut
  assert.doesNotMatch(h, /np-inset|ap-cari|pl-cut|ap-cartoon/);
  // with no photograph in the slot the same page is type-led: no picture frame, no empty box, no head shot
  const bare = A.frontPage(F.FRONT, { size: 'full', actions: true });
  assert.match(bare, /ap-fp-lead np-typeled/);
  assert.doesNotMatch(bare, /np-pic|<img|ap-news-photo|ap-cari|pl-cut|ap-fp-cartoon/);
  assert.equal(balance(bare), null);
  for (const re of [/class="ap-kicker">THE BUDGET</, /class="ap-hl ap-hl--lead"/, /class="ap-deck"/, /<figure class="np-pic"><div class="pl pl--wire"[^>]*data-plate="wire-gas-queue"/, /<img class="pl-img" src="assets\/gen\/wire-gas-queue-1280\.0a1b2c3d\.webp"/, /<figcaption class="np-cap">John Crosbie in the Commons<\/figcaption>/, /class="np-thirty"[^>]*>-30-</, /class="ap-inside np-move"/, /class="np-move np-poll"/]) assert.match(lead, re);
  assert.match(h, /<div class="np-fold" aria-hidden="true"><\/div>/);
  assert.ok(h.includes(`<footer class="np-folio"><span>A1</span><span>${A.esc(F.FRONT.outlet.name)}</span>`));
  assert.match(h, /data-fp-grid/);
  // the actions are links that go somewhere, never dead buttons
  assert.doesNotMatch(h, /<button/);
  for (const href of ['#compose/columns', '#compose/releases/press_release', '#compose/letters/letter', `#person/${F.FRONT.lead.byline.id}`]) assert.ok(h.includes(`href="${href}"`), href);
  // the player's own story is marked with the drawn pointing hand
  assert.match(h, /class="ap-fp-story is-player[^"]*"[^]*?<svg class="np-hand"/);
});

test('a lead with no picture that fits is type-led; a caption that is too long ends with an ellipsis', () => {
  const h = A.frontPage({ ...F.FRONT, lead: { headline: 'Quiet week', body: ['Nothing to report.'] } }, { size: 'full' });
  assert.match(h, /ap-fp-lead np-typeled/);
  assert.doesNotMatch(h, /np-pic/);
  const cap = A.captionCut('word '.repeat(60), 60);
  assert.ok(cap.endsWith('…') && cap.length <= 60 && !/\s…$/.test(cap));
  assert.equal(A.captionCut('Short caption.', 60), 'Short caption.');
});

test('the caption under the lead picture is its own, or else the headline: never a name run into the story, never the deck once more', () => {
  const cap = (lead) => holding(['wire-gas-queue'], () => A.frontPage({ ...F.FRONT, lead: { ...F.FRONT.lead, picture: 'wire-gas-queue', photoCaption: undefined, ...lead } }, { size: 'full' })).match(/<figcaption class="np-cap">([^<]*)</)[1];
  const story = { headline: 'Claude Wagner, 54, came within a ballot of leading the Tories', deck: 'His death in Montreal takes a Quebec voice from a government that has few' };
  for (const photo of [{ id: 'npc_joe_clark', name: 'Joe Clark', role: 'Prime Minister' }, null]) assert.equal(cap({ ...story, photo }), story.headline);
  assert.equal(cap({ ...story, photoCaption: 'John Crosbie in the Commons' }), 'John Crosbie in the Commons');
});

test('pictureFor: the issue table, then the topic, then the headline; never one id twice in an issue', () => {
  const T = { embassy: 'wire-embassy-gate', boat_people: 'wire-church-basement', petro_can: 'wire-pumpjacks', oil_pricing: 'wire-pumpjacks', mortgage_deductibility: 'wire-housing-street', gas_tax: 'wire-gas-queue', energy_security: 'wire-gas-queue', referendum: 'wire-rally-hall', inflation_rates: 'wire-bank-front', deficit: 'wire-bank-front', unemployment: 'wire-factory-gate', recession: 'wire-factory-gate', fisheries: 'wire-wharf', west_alienation: 'wire-grain-train', crow_rate: 'wire-grain-train', constitution: 'wire-conference-table', auto_industry: 'wire-assembly-line', acid_rain: 'wire-dead-lake', farm_debt: 'wire-farm-auction', wage_restraint: 'wire-picket', pensions: 'wire-pensioners', cruise: 'wire-airfield', medicare: 'wire-hospital', freedom_of_information: 'wire-hill-snow' };
  for (const [issueId, id] of Object.entries(T)) assert.equal(A.pictureFor({ issueId }, new Set()), id, issueId);
  for (const [topic, id] of [['election', 'wire-ballot-count'], ['convention', 'wire-convention-floor'], ['campaign', 'wire-campaign-bus'], ['byelection', 'wire-polling-queue']]) assert.equal(A.pictureFor({ topic }, new Set()), id, topic);
  assert.equal(A.pictureFor({ headline: 'Senator dies at 81' }, new Set()), 'wire-half-mast');
  assert.equal(A.pictureFor({ headline: 'Minister resigns over contracts' }, new Set()), 'wire-podium');
  assert.equal(A.pictureFor({ headline: 'A quiet afternoon' }, new Set()), null);
  const used = new Set();
  const a = A.pictureFor({ issueId: 'petro_can', headline: 'Oil price row' }, used);
  const b = A.pictureFor({ issueId: 'oil_pricing', headline: 'Oil price row' }, used);
  assert.equal(a, 'wire-pumpjacks');
  assert.notEqual(b, a, 'the second oil story gets another picture');
  assert.ok(used.has(a) && used.has(b));
  const manifest = JSON.parse(readFileSync(new URL('../../assets/plates/manifest.json', import.meta.url), 'utf8'));
  for (const id of A.WIRE_IDS) assert.ok(manifest.some((e) => e.id === id && e.family === 'wire'), `${id} is a wire slot in the manifest`);
});

test('a whole issue never prints one picture twice, and its front page lists the inside pages as links', () => {
  const h = A.newspaperIssue(F.ISSUE);
  const ids = [...h.matchAll(/data-plate="(wire-[a-z-]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, ids.join(', '));
  assert.match(h, /class="ap-inside np-move"[^]*?data-section="/);
});

// ---- batch 5, item 3: inside pages, the Extra, the newsmagazine cover
test('an election-week issue opens on the Extra: banner, seat bar, leaders, the squares of the House', () => {
  const html = A.newspaperIssue({ ...F.ISSUE, extra: F.EXTRA });
  const at = html.indexOf('data-extra');
  assert.ok(at > 0 && at < html.indexOf('data-fp-grid'), 'the Extra comes before the front page');
  const x = A.extraEdition({ outlet: F.ISSUE.outlet, ...F.EXTRA });
  assert.equal(balance(x), null);
  assert.match(x, /class="np-xhl">Liberals win a majority</);
  assert.match(x, /role="img" aria-label="Seats won: Progressive Conservative 103, Liberal 147, New Democratic 32\. 142 for a majority\."/);
  assert.equal((x.match(/class="np-xseg"/g) || []).length, 3, 'no segment for a party with no seats');
  assert.equal((x.match(/class="np-xleader[ "]/g) || []).length, 3);
  assert.equal((x.match(/class="sb-sq/g) || []).length, 11);
  assert.match(x, /<div class="sb-sr"><table>/);
  assert.match(x, /href="#results\/0">Full results, riding by riding/);
  assert.doesNotMatch(x, />(LIB|PC|NDP|SC)</, 'no letter codes');
  assert.doesNotMatch(html.replace(x, ''), /<button/);
  assert.doesNotMatch(A.newspaperIssue(F.ISSUE), /data-extra/, 'no Extra without a result');
  assert.equal(A.extraHeadline({ government: 'PC', majority: false }), 'Tories to form a minority');
});

test('inside pages: one sheet in columns, section furniture, one line of actions per story, the reporter once per run', () => {
  const by = F.ARTICLE.byline;
  const s = { id: 'house', title: 'On the Hill', articles: [{ ...F.ARTICLE, id: 'a1' }, { ...F.ARTICLE, id: 'a2', headline: 'Second story' }, { ...F.ARTICLE, id: 'a3', byline: F.CAST.clark }] };
  const html = A.insideSection(s, 1, F.ISSUE.outlet);
  assert.equal(balance(html), null);
  assert.match(html, /class="np-sec np-sec--green"><span class="np-sec-pg">A2<\/span>/);
  assert.match(html, /<div class="np-sheet">/);
  assert.equal((html.match(/class="np-acts"/g) || []).length, 3, 'one line of actions per story');
  assert.equal((html.match(/np-byline--again/g) || []).length, by ? 1 : 0, 'the second story by the same hand carries the name alone');
  assert.doesNotMatch(html, /<button/);
  const heads = ['news', 'house', 'business', 'opinion'].map((id) => A.sectionHead({ id, title: id }, 0).match(/np-sec--(\w+)/)[1]);
  assert.equal(new Set(heads).size, 4, 'each section has its own furniture');
});

test('the newsmagazine cover: nameplate band, three cover lines, the plate when a file exists, else a typographic field', () => {
  const o = F.OUTLETS.monthly;
  const lead = { headline: 'The price of oil', kicker: 'ENERGY', issueId: 'gas_tax' };
  assert.equal(A.coverFor(lead), 'cover-energy');
  assert.equal(A.coverFor({ headline: 'Quebec votes on its future', issueId: 'referendum' }), 'cover-unity');
  assert.equal(A.coverFor({ headline: 'The ballot', kicker: 'ELECTION' }), 'cover-election');
  assert.equal(A.coverFor({ headline: 'A quiet week' }), null);
  const typed = A.magazineCover({ outlet: o, lead, lines: ['One', 'Two', 'Three', 'Four'] });
  assert.equal(balance(typed), null);
  assert.match(typed, /np-cv-type np-cv-type--ochre/);
  assert.doesNotMatch(typed, /data-plate=/);
  assert.equal((typed.match(/<li>/g) || []).length, 3);
  holding(['cover-energy'], () => {
    const pic = A.magazineCover({ outlet: o, lead, lines: ['One'] });
    assert.match(pic, /data-plate="cover-energy"/);
    assert.match(pic, /aspect-ratio:4 \/ 5/);
    assert.match(pic, /<img class="pl-img"/);
    assert.equal(balance(pic), null);
  });
  const issue = A.newspaperIssue({ ...F.ISSUE, outlet: o, front: { ...F.FRONT, outlet: o } });
  assert.match(issue, /class="ap-paper ap-paper--monthly_magazine ap-paper--full np-cover"/);
  assert.match(A.frontPage({ ...F.FRONT, outlet: o }, { size: 'thumb' }), /np-cover/);
});

// ---- batch 5, item 4: cartoons
test('every scene has its ink slot; a cartoon is the ink drawing the paper holds with its caption in type, or nothing', () => {
  const MAP = { tightrope: 'toon-big-top', seesaw: 'toon-hill-lawn', tug_of_war: 'toon-hill-lawn', snakes_and_ladders: 'toon-hill-lawn', open_door: 'toon-hill-lawn', report_card: 'toon-hill-lawn', budget_axe: 'toon-commons-floor', hot_potato: 'toon-commons-floor', house_of_cards: 'toon-commons-floor', boxing_ring: 'toon-commons-floor', hockey_faceoff: 'toon-commons-floor', calendar_countdown: 'toon-commons-floor', gas_pump: 'toon-gas-station', rowboat: 'toon-open-sea', lifeboat: 'toon-open-sea', ship_of_state: 'toon-open-sea', canoe_one_paddle: 'toon-open-sea', the_long_wait: 'toon-snowbank', snowball: 'toon-snowbank', phone_booth: 'toon-prairie-road', crystal_ball: 'toon-prairie-road' };
  assert.equal(A.SCENES.length, 21);
  const manifest = new Set(MANIFEST.map((e) => e.id));
  const C = F.CAST;
  for (const s of A.SCENES) {
    assert.equal(A.toonFor(s.id), MAP[s.id], s.id);
    assert.ok(manifest.has(MAP[s.id]), `${MAP[s.id]} in the manifest`);
    const view = { sceneId: s.id, cast: [C.clark, C.trudeau, C.broadbent].slice(0, s.castSlots).map((who) => ({ who, label: 'the minority' })), caption: 'A caption long enough to wrap onto a second line of the panel', outletName: 'The Courier' };
    // the code-drawn cartoon is hidden: with no ink drawing in the slot there is nothing at all
    assert.equal(A.cartoon(view), '', `${s.id}: nothing is drawn in code`);
    const html = inked(s.id, () => A.cartoon(view));
    assert.equal(balance(html), null, s.id);
    assert.match(html, new RegExp(`^<figure class="ap-toon" data-scene="${s.id}" data-toon="${MAP[s.id]}"><figure class="pl pl--ink"[^>]*data-plate="${MAP[s.id]}"`));
    assert.match(html, /<figcaption class="ap-toon-cap"><span class="ap-toon-line">A caption long enough to wrap onto a second line of the panel<\/span> <span class="ap-toon-sig">[^<]+<\/span><\/figcaption><\/figure>$/);
    assert.ok(!html.includes('<svg'), `${s.id}: no drawing in code`);
    assert.match(html, /alt="Editorial cartoon from The Courier: [^"]+\."/);
  }
  const spots = new Set(['The Courier', 'The Herald', 'Le Soleil', 'The Ledger', 'The Star', 'The Sun'].map((o) => A.spotFor(o)));
  assert.ok(spots.size >= 2 && [...spots].every((c) => Object.values(A.SPOTS).includes(c)));
});

test('with no cartoon to show, a paper gives its space to the letters column and the Newsstand has no cartoon box', () => {
  const fp = { ...F.FRONT, cartoon: { sceneId: 'tightrope', cast: [{ who: F.CAST.clark, label: 'the minority' }], caption: 'x', outletName: 'The Courier' }, letters: [{ from: 'A reader, Peterborough', text: 'A letter.' }] };
  const bare = A.frontPage(fp, { size: 'full' });
  assert.doesNotMatch(bare, /ap-fp-cartoon|ap-toon|ap-cartoon/);
  assert.match(bare, /class="ap-fp-letters np-move"/);
  const inkedPage = inked('tightrope', () => A.frontPage(fp, { size: 'full' }));
  assert.match(inkedPage, /<div class="ap-fp-cartoon np-move"><figure class="ap-toon"/);
  const issue = A.newspaperIssue({ ...F.ISSUE, cartoon: fp.cartoon });
  assert.doesNotMatch(issue, /ap-fp-cartoon|ap-toon|np-toon-cap/);
  assert.equal(balance(issue), null);
});

test('the newscast: a slide per segment, paused on the first, Previous, Play and Next, a pip per segment, the script on canary', () => {
  const html = A.newscast(F.NEWSCAST, { graphics: F.NEWSCAST_GRAPHICS });
  const slides = html.match(/class="sb-tv-slide /g) || [];
  assert.equal(slides.length, 6);
  assert.equal((html.match(/class="sb-tv-slide [^"]*" data-slide="\d+"[^>]* hidden>/g) || []).length, 5, 'only the first slide shows');
  for (const k of ['open', 'report', 'graphic', 'interview', 'panel', 'close']) assert.match(html, new RegExp(`sb-tv-slide--${k}`));
  assert.match(html, /data-action="tv-play" aria-pressed="false">Play</, 'paused by default: no autoplay');
  assert.match(html, /data-action="tv-prev"/); assert.match(html, /data-action="tv-next"/);
  // a key that has nowhere to go says so
  const key = (h, k) => h.match(new RegExp(`<button[^>]*data-action="tv-${k}"[^>]*>`))[0];
  assert.match(key(html, 'prev'), /aria-disabled="true"/, 'nothing comes before the first segment'); assert.doesNotMatch(key(html, 'next'), /aria-disabled/);
  assert.match(key(A.newscast({ ...F.NEWSCAST, segments: F.NEWSCAST.segments.slice(0, 1) }), 'next'), /aria-disabled="true"/, 'nor after the only one');
  assert.equal((html.match(/class="sb-pip"/g) || []).length, 6);
  assert.match(html, /<ol class="ui-cast sb-script g-stock stock--canary"/);
  assert.equal((html.match(/class="sb-script-go" data-action="tv-go"/g) || []).length, 6, 'each script item jumps to its slide');
  // no film from Calgary and no still of anybody: caption slabs and supers, never a drawn set, anchor or face
  assert.doesNotMatch(html, /data-plate=|<img|ap-cari|sb-tv-anchor|sb-tv-backdrop/);
  assert.match(html, /<div class="sb-tv-slab"><span class="sb-tv-slab-k">Voice of<\/span><span class="sb-tv-slab-t">Elaine Prowse<\/span><span class="sb-tv-slab-n">Calgary<\/span><\/div><div class="sb-tv-strap [^"]*"><span class="sb-tv-k">Report<\/span>/);
  assert.match(html, /class="sb-tv-box sb-tv-box--super"/, 'a speaker without a still is a super: the name and the office');
  const film = holding(['region-alberta'], () => A.newscast(F.NEWSCAST, { graphics: F.NEWSCAST_GRAPHICS }));
  assert.match(film, /<div class="sb-tv-backdrop"><figure class="pl pl--plate"[^>]*data-plate="region-alberta"/, 'a report from Calgary plays over the Alberta picture when one is held');
  assert.match(film, /<span class="sb-tv-k">Calgary · Elaine Prowse<\/span>/, 'the place strap');
  assert.equal(balance(film), null);
  assert.match(html, /class="ui-gfx-bar ui-gfx-bar--LIB"/, 'the graphic is bars in studio type');
  assert.match(html, /sb-tv-boxes--2/, 'the interview is two boxes');
  assert.match(html, /sb-tv-boxes--2[\s\S]*Marg Tolliver/, 'the panel boxes name the panellists');
  assert.match(html, /class="ap-tv-bars"/, 'colour bars on switch-on');
  assert.equal(balance(html), null);
});

test('the three channel dresses differ in strap, desk and backdrop slot, all in English', () => {
  const ds = ['The National', 'CTV National News', 'Le Téléjournal'].map((show) => A.dressOf({ show }));
  assert.equal(new Set(ds.map((d) => d.strap)).size, 3);
  assert.equal(new Set(ds.map((d) => d.desk)).size, 3);
  assert.deepEqual(ds.map((d) => d.set), ['set-national', 'set-private', 'set-telejournal']);
  const tj = holding(['set-telejournal'], () => A.tvCard({ show: 'Le Téléjournal', network: 'Radio-Canada', lead: { headline: 'Budget night' } }));
  assert.match(tj, /data-plate="set-telejournal"/);
  assert.match(tj, /sb-tv-strap--blue/);
  assert.match(tj, /The evening news, coast to coast/);
  assert.match(A.tvCard(F.FEED.tv), /ap-ident/);
});

test('placeOf and placePlate: the strap and the plate behind a filed report', () => {
  assert.deepEqual(A.placeOf('Elaine Prowse, in Calgary'), { name: 'Elaine Prowse', place: 'Calgary' });
  assert.deepEqual(A.placeOf('Peter Vanstone, on Wellington Street'), { name: 'Peter Vanstone', place: 'Wellington Street' });
  assert.deepEqual(A.placeOf('Gordon Rennick'), { name: 'Gordon Rennick', place: '' });
  assert.equal(A.placePlate('Calgary'), 'region-alberta');
  assert.equal(A.placePlate('the convention hall'), 'event-convention-hall');
  assert.equal(A.placePlate('Wellington Street'), 'place-wellington');
  assert.equal(A.placePlate('somewhere'), 'place-centre-block');
  const ids = new Set(JSON.parse(readFileSync(new URL('../../assets/plates/manifest.json', import.meta.url), 'utf8')).map((p) => p.id));
  if (ids.size) for (const p of ['Calgary', 'Halifax', 'Montreal', 'Regina', 'Vancouver', 'Toronto', 'the convention hall', 'the campaign trail', 'the riding', 'the Commons foyer', 'Langevin Block', 'Wellington Street', 'x']) assert.ok(ids.has(A.placePlate(p)), p);
});

test('the radio: a lamp per caller, the first lit on air, the host by the dial only as a print', () => {
  const html = A.radioCard(F.FEED.radio, { mode });
  assert.equal((html.match(/<i class="ap-lamp[^"]*" data-line=/g) || []).length, 3, 'a lamp per caller by the dial');
  assert.equal((html.match(/<li data-line="\d+"/g) || []).length, 3);
  assert.equal((html.match(/ap-lamp is-lit/g) || []).length, 2, 'the first line lit, on the dial and on its row');
  assert.doesNotMatch(html, /class="ap-radio-head"><\/span>/, 'no empty place where no print of the host is held');
  assert.match(html, /class="ap-radio-host"><div><b>[^<]+<\/b>/, 'the host is named');
  assert.match(html, /aria-current="true"|aria-current="step"/);
  assert.match(html, /On air/);
  assert.equal(balance(html), null);
});

test('the Wire roll: every bulletin a link to its story, urgent ones flagged, typed lines marked', () => {
  const html = A.wireStrip([{ text: 'Gas tax up', urgent: true, at: 'Mon 09:00', href: '#news/paper/3/O-x' }, { text: 'Quiet day', href: '#news/3' }], { roll: true, service: 'The Canadian Press' });
  assert.equal((html.match(/<a class="ap-wire-go" href="#news\//g) || []).length, 2);
  assert.match(html, /class="ap-wire ap-wire--roll"/);
  assert.match(html, /<b class="ap-wire-flag">BULLETIN<\/b>/);
  assert.equal((html.match(/data-type/g) || []).length, 2);
  assert.doesNotMatch(A.wireStrip(F.FEED.wire), /data-type|<a /, 'the plain strip is unchanged');
  assert.equal(balance(html), null);
});

test('Hansard as printed: running head, column numbers, small-capital speakers, the player marked with a hand', () => {
  const entries = [{ kind: 'proceeding', text: 'The House met at 2 p.m.' }, { kind: 'heading', text: 'Oral Questions' }, ...F.FEED.hansard, { ...F.FEED.hansard[0], speaker: C.player, mine: true }, { kind: 'division', text: 'Yeas, 139; Nays, 133.', mine: true, vote: 'nay' }, ...F.FEED.hansard];
  const html = A.hansard(entries, { date: '1979-12-12', column: 2201 });
  assert.match(html, /class="ap-hn-run"><span>[^<]+<\/span><span>COMMONS DEBATES<\/span><span>2201<\/span>/);
  assert.match(html, /<span class="ap-hn-col">2201<\/span>/);
  assert.match(html, /<span class="ap-hn-col">2202<\/span>/, 'a column number every few entries');
  assert.match(html, /<h4 class="ap-hn-h">Oral Questions<\/h4>/);
  assert.match(html, /<p class="ap-hn-proc">The House met at 2 p.m.<\/p>/);
  assert.equal((html.match(/class="ap-hn-hand"/g) || []).length, 2, 'the hand on the player\'s words and the player\'s division');
  assert.match(html, /You voted nay\./);
  assert.match(html, /HOUSE OF COMMONS/);
  assert.equal(balance(html), null);
  assert.doesNotMatch(A.hansard(F.FEED.hansard), /ap-hn-run|ap-hn-col/, 'no running head without a column');
});

test('the gossip column: a standing head, a stamp on each item, the paper named, never an empty sentence', () => {
  const html = A.gossipColumn({ ...F.FEED.gossip, items: F.FEED.gossip.items.map((x) => ({ ...x, from: 'The Ottawa Journal' })) }, { mode });
  assert.match(html, /class="ap-gossip-stand"/);
  assert.match(html, /class="ap-gossip-orn"/);
  for (const w of ['RUMOUR', 'CONFIRMED', 'DENIED']) assert.match(html, new RegExp(`>${w}</span>`));
  assert.equal((html.match(/class="ap-gossip-from"/g) || []).length, 3);
  const quiet = A.gossipColumn({ columnist: C.garneau, items: [] });
  assert.match(quiet, /class="ap-gossip-quiet">[^<]{20,}</);
  assert.equal(balance(html), null);
});
