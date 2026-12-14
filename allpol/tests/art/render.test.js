// Every exported render function returns well-formed markup for its fixture, with no external references
// (ARCH §13.3), and escapes text it is given.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../../art/index.js';
import * as F from '../../art/fixtures.js';
import { balance, externalRefs, EVIL, escaped } from './_helpers.js';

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
  ...['PC', 'LIB', 'NDP', 'SC', 'OTH'].flatMap((p) => ['badge', 'rosette', 'flat', 'mono'].map((v) => [`emblem ${p} ${v}`, () => A.emblem(p, { variant: v }), true])),
  ['partyChip', () => A.partyChip('NDP')],
  ['partyTag', () => A.partyTag('SC')],
  ['provinceMap', () => A.provinceMap(F.MAPVIEW, { interactive: true, highlight: 'ON' }), true],
  ['provinceTable', () => A.provinceTable(F.MAPVIEW)],
  ['provinceSummary', () => A.provinceSummary(F.MAPVIEW)],
  ['hemicycle', () => A.hemicycle(F.MAPVIEW.hemicycle, { size: 'lg' }), true],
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
  ['ticker', () => A.ticker(F.FEED.ticker)],
  ['wireStrip', () => A.wireStrip(F.FEED.wire)],
  ['gossipColumn', () => A.gossipColumn(F.FEED.gossip, { mode })],
  ['hansard', () => A.hansard(F.FEED.hansard, { title: 'Oral Questions' })],
  ['pollChart', () => A.pollChart(F.POLL, { width: 420 }), true],
  ['pollChart narrow', () => A.pollChart(F.POLL, { width: 300 }), true],
  ['pollList', () => A.pollList(F.POLL)],
  ['pollBox', () => A.pollBox(F.POLL)],
  ...A.SCENES.map((s, i) => [`cartoon ${s.id}`, () => A.cartoon({ sceneId: s.id, cast: [C.clark, C.trudeau, C.broadbent].slice(0, s.castSlots).map((who) => ({ who, label: 'LABEL' })), caption: 'A caption', outlet: 'The Courier' }), true]),
  ['badge', () => A.badge(ms, { size: 72 }), true],
  ['badge unearned', () => A.badge(ms, { earned: false }), true],
  ['badgeShelf', () => A.badgeShelf(F.MILESTONES)],
  ['milestoneToast', () => A.milestoneToast(ms)],
  ...Object.keys(A.STAMP_WORDS).map((w) => [`stamp ${w}`, () => A.stamp(w, { size: 120 }), true]),
  ['stamp seal', () => A.stamp('RECEIVED', { kind: 'seal', sub: 'PMO' }), true],
  ['stamp embossed', () => A.stamp('SECRET', { kind: 'embossed' }), true],
  ...['regard5', 'bar', 'thermo', 'dial', 'ribbon'].map((k) => [`meter ${k}`, () => A.meter(0.6, { kind: k, label: 'Meter', band: 3, range: k === 'regard5' ? [1, 3] : undefined })]),
  ['heckleMeter', () => A.heckleMeter(70)],
  ['diary', () => A.diary(F.DIARY, { today: '1979-12-12', weekLabel: 'Week of 10 December 1979', hoursLeft: 23 })],
  ...['phone', 'note', 'letter', 'telex', 'dinner', 'lunch', 'drinks', 'scrum'].map((c) => [`channelChrome ${c}`, () => A.channelChrome(c, { who: C.clark, title: 'Title', venue: 'Venue', mode })]),
  ...['slip', 'invitation', 'whip', 'memo', 'letter'].map((k) => [`envelope ${k}`, () => A.envelope({ kind: k, from: 'From', to: 'To', time: '10:40', text: 'Text', urgent: true })]),
  ['resultBox', () => A.resultBox({ band: 'B+', preview: [{ meter: 'Profile', delta: 2 }], stamp: 'FILED' })],
  ['icon', () => A.icon(A.ICON_IDS[0], { size: 24, title: 'Icon' }), true],
  ...A.ICON_IDS.map((id) => [`icon ${id}`, () => A.icon(id), true]),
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
    cartoon: A.cartoon({ sceneId: 'tightrope', cast: [{ who: evil, label: EVIL }], caption: EVIL }),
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

