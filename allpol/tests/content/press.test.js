// CONTENT press checks (owner rule 27: real newspapers and media; their words invented). node --test tests/content/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WORLD_SECTIONS } from '../../../functions/allpol/api/_lib/prompts/world-sections.generated.js';
import * as P from '../../../functions/allpol/api/_lib/prompts/index.js';
import { TURN_BOOK } from '../../../functions/allpol/api/_lib/turnbook.js';
import { loadWorld, newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = join(ROOT, 'data');
const J = (name) => JSON.parse(readFileSync(join(DATA, name), 'utf8'));
const O = J('outlets.json');
const REAL = O.outlets.filter((o) => o.slot !== 'riding');
const byId = Object.fromEntries(O.outlets.map((o) => [o.id, o]));
const MEDIA = JSON.parse(readFileSync(join(ROOT, 'tools', 'content', 'media-1979.json'), 'utf8'));
const SRC = Object.fromEntries([...MEDIA.newspapers, ...MEDIA.magazines, ...MEDIA.broadcast, ...MEDIA.wire].map((x) => [x.id, x]));
const STYLES = new Set('broadsheet_classic broadsheet_modern tabloid french_daily weekly_local hebdo_local wire_telex monthly_magazine union_weekly tv_bulletin radio_open_line'.split(' '));
const ISO = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();

// The fictional outlets this rule replaced; none may survive in the shipped data or the GM's prompts.
const OLD = ['National Ledger', 'La Boussole', 'The Courier', 'Lantern', 'The Nightly', 'Open Line', 'Sparks Street', 'Capital Journal', 'Chinook Dispatch',
  'Harbour Beacon', 'Le Tapageur', 'Northam', 'Canadian Wire Service', 'Atlantic Wire', 'Shop Floor', 'Labour Voice', 'Dominion Monthly', 'DBC', 'TCTV',
  'TransCanada Television', 'Trans-Continental', 'Le Fanal', 'Pruett at Ten', 'Sunday Panorama', 'O-ledger', 'O-courier', 'O-reveil', 'O-nightly', 'O-capjournal', 'O-cws', 'O-tapageur'];

test('outlets: every outlet is a real, sourced outlet with dates and design values', () => {
  assert.ok(REAL.length >= 50, `${REAL.length} real outlets`);
  for (const o of REAL) {
    assert.equal(o.real, true, o.id);
    assert.ok(STYLES.has(o.mastheadStyle), `${o.id} style`);
    assert.ok(o.motto && o.motto.split(/\s+/).length <= 8, `${o.id} motto`);
    assert.ok(['verified', 'single-source', '?'].includes(o.conf), `${o.id} conf ${o.conf}`);
    if (o.sourceId) {
      const s = SRC[o.sourceId];
      assert.ok(s, `${o.id}: research id ${o.sourceId}`);
      const sName = norm(s.name).split(' / ')[0];
      assert.ok(norm(o.name).includes(norm(sName.split(' ').slice(0, 2).join(' '))) || norm(s.name).includes(norm(o.name)) || o.show,
        `${o.id}: "${o.name}" is not the research's "${s.name}"`);
      if (s.language) assert.equal(o.lang, s.language, `${o.id} language`);
    } else assert.ok((o.sourceTags || []).length, `${o.id} source`);
    assert.ok(o.lean && [null, 'PC', 'LIB', 'NDP'].includes(o.lean.party) && o.lean.strength >= 0 && o.lean.strength <= 1 && o.lean.conf === 'design', `${o.id} lean`);
    assert.ok(o.reach && Object.keys(o.reach).length && Object.values(o.reach).every((v) => v >= 0 && v <= 1), `${o.id} reach`);
    assert.ok(o.start === null || ISO.test(o.start) || /^\d{4}s$/.test(o.start), `${o.id} start ${o.start}`);
    assert.ok(o.end === null || ISO.test(o.end), `${o.id} end ${o.end}`);
    if (o.successor) assert.ok(byId[o.successor], `${o.id} successor`);
    for (const k of ['lean', 'reach', 'slant', 'beat']) assert.ok(o.designValues.includes(k), `${o.id} designValues ${k}`);
    assert.match(o.mastheadNote, /original/, `${o.id}: mastheads are original drawings`);
    assert.ok(O.leadAngles[o.slant], `${o.id} slant ${o.slant}`);
  }
});

test('outlets: the period press the owner asked for is there, and the engine\'s first-of-kind picks are the national ones', () => {
  const names = REAL.map((o) => o.name);
  for (const n of ['The Globe and Mail', 'The Toronto Star', 'Toronto Sun', 'Le Devoir', 'La Presse', 'The Ottawa Citizen', 'The Gazette', 'Maclean\'s', 'The Canadian Press',
    'The Peterborough Examiner', 'Calgary Herald', 'The Bridgewater Bulletin', 'The Chronicle-Herald']) assert.ok(names.includes(n), n);
  const shows = REAL.map((o) => o.show).filter(Boolean);
  for (const s of ['The National', 'Le Téléjournal', 'CTV National News', 'As It Happens', 'Morningside']) assert.ok(shows.includes(s), s);
  const first = (k) => REAL.find((o) => o.kind === k)?.id;
  assert.deepEqual([first('broadsheet'), first('french_daily'), first('tabloid'), first('tv'), first('wire')], ['O-globe', 'O-ledevoir', 'O-tsun', 'O-national', 'O-cp']);
  assert.equal(O.tv.outletId, 'O-national');
  assert.equal(byId[O.tv.outletId].show, 'The National');
});

test('outlets: the 1979–84 closures are dated, with calendar events', () => {
  assert.equal(byId['O-ojournal'].end, '1980-08-27');
  assert.equal(byId['O-wtrib'].end, '1980-08-27');
  assert.equal(byId['O-mtlstar'].end, '1979-09-25');
  assert.equal(byId['O-evangeline'].end, '1982-09-27');
  const ids = new Set();
  for (const e of O.mediaCalendar) {
    for (const k of ['date', 'type', 'scope', 'topic', 'title', 'confidence', 'sources', 'id']) assert.ok(e[k] != null, `${e.id} ${k}`);
    assert.equal(e.type, 'mediaEvent');
    assert.ok(['verified', 'single-source'].includes(e.confidence), e.id);
    assert.ok(ISO.test(e.date), e.id);
    for (const id of e.outletIds) assert.ok(byId[id], `${e.id} ${id}`);
    assert.ok(!ids.has(e.id)); ids.add(e.id);
  }
  // every closure inside the window has its calendar event on the same date
  for (const o of REAL.filter((x) => x.end && x.end < '1985')) assert.ok(O.mediaCalendar.some((e) => e.date === o.end && e.outletIds.includes(o.id)), `${o.id} closure event`);
  const aug = O.mediaCalendar.find((e) => e.date === '1980-08-27');
  assert.deepEqual(aug.outletIds.sort(), ['O-ojournal', 'O-wtrib']);
  assert.equal(aug.confidence, 'verified');
});

test('riding papers: every riding reads a real paper, and the quick starts read theirs', () => {
  const ridings = J('ridings.json');
  for (const r of ridings) {
    if (['YT', 'NT'].includes(r.prov)) continue;
    const id = O.ridingPapers[r.id];
    assert.ok(byId[id] && byId[id].real, `${r.id} ${r.name}`);
    const alias = byId[`O-local-${r.id}`];
    assert.ok(alias, `${r.id} alias`);
    assert.equal(alias.aliasOf, id);
    assert.equal(alias.name, byId[id].name);
    assert.equal(alias.kind, 'weekly', 'the engine\'s riding-page slot');
    assert.equal(alias.lang, byId[id].lang);
  }
  const paperOf = (name) => byId[O.ridingPapers[ridings.find((r) => r.name === name).id]].name;
  assert.equal(paperOf('Peterborough'), 'The Peterborough Examiner');
  assert.equal(paperOf('Calgary South'), 'Calgary Herald');
  assert.equal(paperOf('South Shore'), 'The Bridgewater Bulletin');
  // francophone ridings read a French paper; anglophone Montreal reads The Gazette
  for (const r of ridings.filter((x) => x.prov === 'QC')) assert.equal(byId[O.ridingPapers[r.id]].lang, r.language === 'anglophone' ? 'en' : 'fr', r.name);
});

test('no fictional outlet survives in the data or the GM prompts', () => {
  const texts = readdirSync(DATA).filter((f) => f.endsWith('.json')).map((f) => [f, readFileSync(join(DATA, f), 'utf8')]);
  texts.push(['bible', P.GAME_BIBLE_TEXT], ['server bible', P.BIBLE_TEXT], ['world_turn', P.KIND_INSTRUCTIONS.world_turn({})]);
  for (const [f, t] of texts) for (const n of OLD) assert.ok(!new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')}\\b`).test(t), `${f} still names "${n}"`);
});

test('bylines: invented people at real outlets; no real journalist is voiced', () => {
  const fic = J('npcs-fictional.json').people;
  const ficIds = new Set(fic.map((p) => p.id));
  const realJournalists = new Set(MEDIA.journalists.map((j) => norm(j.name)));
  for (const p of fic) {
    assert.ok(!realJournalists.has(norm(p.name)), `${p.id} shares a real journalist's name`);
    if (p.outlet && p.outlet !== 'O-fairweather') assert.ok(byId[p.outlet]?.real, `${p.id}: outlet ${p.outlet}`);
  }
  for (const o of REAL) for (const k of ['reporterId', 'anchorNpcId', 'columnistId', 'hostNpcId']) if (o[k]) assert.ok(ficIds.has(o[k]) && o[k].startsWith('fic_'), `${o.id} ${k}`);
  for (const v of O.voices) {
    if (v.outlet.startsWith('O-')) assert.ok(byId[v.outlet]?.real, v.voice_id);
    if (v.bylineNpcId) assert.ok(ficIds.has(v.bylineNpcId), v.voice_id);
  }
  // the TV face is CBC's Hill correspondent, not the real anchor of The National
  const rennick = fic.find((p) => p.id === 'fic_gordon_rennick');
  assert.equal(rennick.role, 'anchor');
  assert.match(rennick.roleLabel, /correspondent/);
  assert.match(rennick.beat, /never the anchor/);
});

// The reference lead picker (spec for engine/gm.js worldResult and engine/press.js assembleFeed): each outlet takes
// the first untaken story on its beat; if its beat is exhausted, the first untaken story; if every story is taken, its
// own angle on its top beat story. Headlines come from its slant's bank, never one another outlet already printed.
function assignLeads(outlets, stories) {
  const taken = new Set(); const printed = new Set(); const out = [];
  for (const o of outlets) {
    const beat = [...o.beat, ...Object.keys(O.leadAngles[o.slant] || {})];
    const story = beat.map((t) => stories.find((s) => s.topic === t && !taken.has(s.id))).find(Boolean) || stories.find((s) => !taken.has(s.id))
      || beat.map((t) => stories.find((s) => s.topic === t)).find(Boolean) || stories[0];
    const first = !taken.has(story.id);
    taken.add(story.id);
    const bank = [...(O.leadAngles[o.slant]?.[story.topic] || []), ...(O.leadAngles[o.slant]?.generic || [])].map((h) => h.replace('{title}', story.title));
    const headline = (first && story.anchor && !printed.has(story.title) ? story.title : null) || bank.find((h) => !printed.has(h)) || `${story.title} (${o.name})`;
    printed.add(headline);
    out.push({ outlet: o.id, story: story.id, headline });
  }
  return out;
}

test('lead angles: the week\'s papers lead with different stories and never print the same headline', () => {
  for (const [slant, bank] of Object.entries(O.leadAngles)) {
    assert.ok(Object.keys(bank).length >= 2, slant);
    for (const [topic, hs] of Object.entries(bank)) for (const h of hs) assert.ok(h.split(/\s+/).length <= 12, `${slant}.${topic}: ${h}`);
  }
  // the same topic never carries word-for-word the same headline in two slants (no two papers print the same line)
  const seen = new Map();
  for (const [slant, bank] of Object.entries(O.leadAngles)) for (const [topic, hs] of Object.entries(bank)) for (const h of hs) {
    if (h.includes('{title}')) continue;
    const k = `${topic}|${h.toLowerCase()}`;
    assert.ok(!seen.has(k), `"${h}" in ${slant} and ${seen.get(k)}`); seen.set(k, slant);
  }
  for (const t of Object.values(O.leadTopics.byAnchorDomain).concat(Object.values(O.leadTopics.byIssue))) assert.ok(Object.values(O.leadAngles).some((b) => b[t]), `topic ${t} has headlines`);
  // the usual lineup (the engine's first of each kind + the riding paper) on a one-story week and a busy week
  const lineup = ['O-globe', 'O-ledevoir', 'O-tsun', 'O-national', 'O-local-ON-061'].map((id) => byId[id]);
  for (const r of lineup) assert.ok(r, 'lineup outlet');
  lineup[4] = { ...lineup[4], beat: ['local', 'player', 'economy', 'social', 'house'] };
  const weeks = [
    [{ id: 'a1', topic: 'house', title: 'The Speech from the Throne', anchor: true }],
    [{ id: 'a1', topic: 'economy', title: 'The Crosbie budget', anchor: true }, { id: 'i1', topic: 'energy', title: 'Gas tax' }, { id: 'i2', topic: 'unity', title: 'The referendum question' },
      { id: 'p1', topic: 'player', title: 'Peterborough MP rallies churches' }, { id: 'e1', topic: 'local', title: 'Plant layoffs' }],
  ];
  for (const stories of weeks) {
    const leads = assignLeads(lineup, stories);
    assert.equal(new Set(leads.map((l) => l.headline)).size, leads.length, JSON.stringify(leads));
    if (stories.length >= lineup.length) assert.equal(new Set(leads.map((l) => l.story)).size, leads.length, JSON.stringify(leads));
  }
});

test('the GM is told: real outlets and invented words, in the long rule book and in the short one of the turn\'s end', () => {
  const press = WORLD_SECTIONS.press;
  assert.match(press, /Real news organisations/);
  for (const n of ['The Globe and Mail', 'Le Devoir', 'Toronto Sun', 'CBC Television (The National)', 'The Canadian Press', 'O-local-']) assert.ok(press.includes(n), n);
  assert.match(press, /closes 1980-08-27/);
  assert.match(press, /Never write a line, question, column or opinion for a real journalist/);
  assert.match(WORLD_SECTIONS.newsFeed, /DIFFERENT story/);
  for (const re of [/Real news organisations/, /Never write a line, question, column or opinion for a real journalist/]) assert.match(TURN_BOOK, re);
  assert.match(TURN_BOOK, /Two stories in one turn never share an angle/);
  assert.match(P.BIBLE_TEXT, /## 12\. The press \(real 1979 outlets; every story invented\)/);
});

test('the notices say the outlets are real and their stories invented', () => {
  const t = J('templates-text.json');
  assert.match(t.disclaimer, /real outlets of the period/);
  assert.match(t.disclaimer, /invented/);
  assert.doesNotMatch(t.disclaimer, /broadcasters and pollsters on screen are fictional/);
  assert.match(O.realNote, /original drawings/);
  const app = readFileSync(join(ROOT, 'ui', 'app.js'), 'utf8');
  assert.doesNotMatch(app, /Newspapers, networks, stations and pollster figures are fictional/, 'the footer still calls the papers fictional');
});

// Through the engine: the quick starts' feeds carry their real riding papers and only real outlets.
for (const [arch, paper] of [['pc_peterborough_teacher', 'The Peterborough Examiner'], ['pc_calgary_lawyer', 'Calgary Herald'], ['pc_south_shore_fisheries', 'The Bridgewater Bulletin']]) {
  test(`a ${arch} week ends with ${paper} as the riding page and only real outlets`, async () => {
    const world = await loadWorld();
    const g = await newGame(world, applyArchetype(world, arch), { seed: 5, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1 }, mockOptions: { desk: true } });
    g.noAutosave = true;
    await g.endWeek();
    const f = g.state.press.feed[g.week];
    const riding = f.pages.find((p) => p.outlet.kind === 'weekly');
    assert.equal(riding.outlet.name, paper);
    const realNames = new Set(REAL.map((o) => o.name));
    for (const p of f.pages) assert.ok(realNames.has(p.outlet.name), p.outlet.name);
    assert.ok(['CBC Television'].includes(f.tv.network), f.tv.network);
  });
}
