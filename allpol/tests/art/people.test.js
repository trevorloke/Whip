// People on a screen (style bible 2, section 7): a typed card tab under 96 px, a name object at 96 px and over, and
// a print only where a file truly holds one. Who holds a print is decided by role, never by being real or invented;
// an `npc_` id never gets a library portrait; gender "?" and an empty cell give none; the assignment is stored once
// in the save (state.prints) and is stable.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as A from '../../art/index.js';
import { whoOf } from '../../engine/who.js';
import { card } from '../../engine/npc.js';
import { loadGame } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { game, getWorld } from '../engine/_helpers.js';
import { balance, externalRefs } from './_helpers.js';

const BANDS = A.AGE_BANDS;
const entry = (id, set, presents, band) => ({ set, presents, age_band: band, hair: 'brown', glasses: false, facial_hair: 'none', complexion: 'medium', files: { 256: `${id}-256.0a1b2c3d.avif`, 512: `${id}-512.0a1b2c3d.avif` }, w: 512, h: 640, avg: '#5a5148', credit: { author: 'The game', source: 'Made for the game', licence: 'CC0' } });
/** A library fixture: two pool portraits in every cell, plus what `more` adds. */
function library(more = {}, enabled = true) {
  const portraits = {};
  for (const p of ['man', 'woman']) for (const [i, b] of BANDS.entries()) for (const k of [1, 2]) portraits[`pool_${p}_${i}_${k}`] = entry(`pool_${p}_${i}_${k}`, 'pool', p, b);
  return { v: 1, enabled, portraits: { ...portraits, ...more } };
}
const off = () => { A.setPortraitLibrary(null); A.setPeoplePrints(null); A.bindPeople(null); A.resetPrintFailures(); };
const aide = { id: 'gen_0042', name: 'Nora Whitcombe', kind: 'generated', gender: 'f', born: 1941, role: 'Legislative assistant', job: { kind: 'staff', role: 'legislative_assistant' } };
const clark = { id: 'npc_joe_clark', name: 'Joe Clark', kind: 'real', real: true, party: 'PC', gender: 'm', born: 1939, role: 'Prime Minister' };

test('under 96 px a person is the typed card tab alone; {name: true} adds the name', () => {
  off();
  for (const size of ['xs', 'sm', 28, 40, 56, 95]) {
    const html = A.face(clark, { size });
    assert.equal(balance(html), null);
    assert.match(html, /^<figure class="ap-face ap-tab [^"]*ap-party--PC" data-person="npc_joe_clark" style="--ap-face:\d+px;--ap-edge:#1f4aa0" role="img" aria-label="Joe Clark \(Progressive Conservative\), Prime Minister"><span class="ap-tab-in" aria-hidden="true">JC<\/span><\/figure>$/);
    assert.ok(!/<svg|<img/.test(html), 'nobody is drawn and no list shows a print');
    assert.deepEqual(externalRefs(html), []);
  }
  const named = A.face(clark, { size: 'sm', name: true });
  assert.match(named, /<span class="ap-tab-in" aria-hidden="true">JC<\/span><figcaption class="ap-tab-name">Joe Clark<\/figcaption>/);
  assert.doesNotMatch(named, /role="img"/);
  // a journalist carries no party's colour on the edge
  assert.match(A.face({ id: 'fic_x', name: 'Pat Doyle', party: 'LIB', press: 'The Courier' }, { size: 'sm' }), /--ap-edge:#6B665C/);
  // a row of tabs, with the names once
  const stack = A.faceStack([clark, aide, clark], { max: 2 });
  assert.equal((stack.match(/class="ap-face ap-tab /g) || []).length, 2);
  assert.match(stack, /<span class="ap-stack-more">\+1<\/span><span class="ap-stack-names">Joe Clark, Nora Whitcombe<\/span>/);
  assert.doesNotMatch(A.faceStack([clark, aide], { names: false }), /ap-stack-names|Joe Clark</);
});

test('at 96 px and over a person is the name object, a typed seat card; a caller that sets the name gets the tab', () => {
  off();
  for (const size of ['md', 'lg', 'xl', 96, 200]) {
    const html = A.face(clark, { size });
    assert.equal(balance(html), null);
    assert.match(html, /^<figure class="ap-face ap-named [^"]*"[^>]*><span class="ap-seat"><span class="ap-seat-name">Joe Clark<\/span><span class="ap-seat-line">Prime Minister<\/span><\/span><\/figure>$/);
    assert.ok(!/<svg|<img/.test(html));
    assert.equal((html.match(/Joe Clark/g) || []).length, 1, 'the name is set once');
  }
  assert.match(A.face(clark, { size: 'lg', name: false }), /class="ap-face ap-tab /);
  // every older frame and mode still answers, and none of them draws
  for (const frame of ['round', 'card', 'tv', 'polaroid', 'none', 'poster', 'cut', 'sig']) for (const size of ['xs', 'lg']) assert.ok(!/<svg|<img/.test(A.face(clark, { size, frame, mode: 'ink', expression: 'shout' })), frame);
  // in a newspaper a person without a print gets no head shot at all
  for (const size of ['xs', 'sm', 'md', 'lg']) assert.equal(A.face(clark, { size, frame: 'news' }), '');
  assert.equal(A.printOf(clark), '');
  assert.equal(A.printOf(aide), '', 'the library is off: nobody holds a print');
  assert.match(A.face(null, { size: 'sm' }), /aria-label="The notice board"/);
});

test('the role rule: staff, press, lobbyists and local notables hold a print; holders of and candidates for office do not', () => {
  off();
  const R = (id, kind, role, more = {}) => A.printRole({ id, name: 'X', job: { kind, role }, ...more });
  assert.equal(A.printRole({ id: 'pc_1', kind: 'player', name: 'Peg Hollis' }), 'player');
  for (const [kind, role] of [['staff', 'executive_assistant'], ['staff', 'pmo_confidant'], ['organiser', 'party_organiser'], [null, 'association_president'], [null, 'treasurer_agent'], [null, 'legislative_assistant'], [null, 'secretary'], [null, 'constituency_staff'], [null, 'campaign_chair']]) assert.equal(R('gen_1', kind, role), 'staff', `${kind}/${role}`);
  for (const [kind, role] of [['reporter', 'gallery_reporter'], ['media', 'anchor'], ['media', 'columnist'], [null, 'local_editor'], [null, 'phone_in_host']]) assert.equal(R('fic_1', kind, role), 'press', `${kind}/${role}`);
  assert.equal(R('fic_2', 'lobbyist', 'lobbyist'), 'lobbyist');
  for (const role of ['notable_employer', 'notable_union', 'notable_clergy', 'notable_farm_or_fish', 'notable_community']) assert.equal(R('gen_2', null, role), 'notable', role);
  // office, real or invented: none
  for (const [kind, role] of [['mp', 'mp'], ['minister', null], ['leader', null], ['senator', 'senator'], ['premier', null], ['mayor', 'mayor'], ['mla', 'provincial_member'], ['candidate', 'candidate'], ['mp', 'leadership_candidate'], ['deputy_whip', 'regional_deputy_whip'], [null, 'notable_reeve_or_mayor'], [null, 'local_rival'], ['official', null]]) {
    assert.equal(R('gen_3', kind, role), null, `invented ${kind}/${role}`);
    assert.equal(R('npc_someone', kind, role), null, `real ${kind}/${role}`);
  }
  assert.equal(A.printRole(clark), null, 'a real person with no record of another role is an office-holder');
  assert.equal(R('gen_4', null, null), null, 'an unknown role holds none: when in doubt, no print');
  assert.equal(A.printRole(null), null);
  // the owner's switch turns office-holders into members with a file print; it changes nobody else
  A.setPeoplePrints({ v: 1, enabled: true, people: {} });
  assert.equal(A.printRole(clark), 'member');
  assert.equal(R('gen_3', 'mp', 'mp'), 'member');
  assert.equal(R('gen_1', 'staff', 'secretary'), 'staff');
  off();
});

test('an npc_ id never gets a library portrait, with every flag on; with the library off nobody holds a print', async () => {
  const world = await getWorld();
  const g = await game({ seed: 11 });
  const st = g.state;
  const ids = [...new Set([...Object.keys(world.npcs || {}), ...Object.keys(st.generated || {}), st.player.id])];
  const real = ids.filter((id) => id.startsWith('npc_'));
  assert.ok(real.length >= 300, `${real.length} real people`);
  const who = (id) => whoOf(st, world, id);
  // every flag on: the library enabled with a portrait filed under every id (a hostile index), the members' switch on
  // with an empty people layer, the game bound
  const hostile = Object.fromEntries(ids.map((id) => [id, entry(id, id.startsWith('fic_') ? 'fictional' : 'pool', 'man', BANDS[1])]));
  A.setPortraitLibrary(library(hostile));
  A.setPeoplePrints({ v: 1, enabled: true, people: {} });
  A.bindPeople({ state: st, cardOf: (id) => card(st, world, id) });
  try {
    for (const id of real) {
      assert.equal(A.portraitFor(who(id)), null, id);
      assert.ok(!A.face(who(id), { size: 'xl', print: true }).includes('<img'), id);
      assert.equal(A.printOf(who(id)), '', id);
    }
    // a genuine archive print, held in the people layer, is the only picture a real person can show
    A.setPeoplePrints({ v: 1, enabled: true, people: { npc_joe_clark: { files: { 256: 'npc_joe_clark-256.0a1b2c3d.avif' }, w: 256, h: 320, credit: { author: 'A photographer', source: 'An archive', licence: 'Public domain' } } } });
    const p = A.portraitFor(who('npc_joe_clark'));
    assert.equal(p.src, 'assets/people/npc_joe_clark-256.0a1b2c3d.avif');
    assert.equal(p.real, true);
    assert.equal(A.printCredit(p), 'A photographer, An archive, Public domain');
    // the switch off again: nobody real holds a print, whatever the layer holds
    A.setPeoplePrints({ v: 1, enabled: false, people: { npc_joe_clark: { files: { 256: 'npc_joe_clark-256.0a1b2c3d.avif' } } } });
    assert.equal(A.portraitFor(who('npc_joe_clark')), null);
    // the library off: null for everyone, the player and the staff included
    A.setPortraitLibrary(library(hostile, false));
    A.setPeoplePrints({ v: 1, enabled: true, people: {} });
    for (const id of ids) assert.equal(A.portraitFor(who(id)), null, id);
    assert.equal(st.prints, undefined, 'nothing was stored while nobody held a print');
  } finally { off(); }
  // the shipped indexes are both off
  for (const [f, key] of [['portraits', 'portraits'], ['people', 'people']]) {
    const j = JSON.parse(readFileSync(new URL(`../../assets/${f}/index.json`, import.meta.url), 'utf8'));
    assert.equal(j.v, 1); assert.equal(typeof j[key], 'object');
    if (f === 'people') assert.deepEqual(j, { v: 1, enabled: false, people: {} });
  }
});

test('matching: by sex and age band, unique in a game; "?" and an empty cell give none; a bespoke portrait for an authored person', () => {
  const state = { seed: 77, date: '1979-06-04', player: { id: 'pc_1', look: { v: 2, portrait: 'player_07' } } };
  A.setPortraitLibrary(library({ player_07: entry('player_07', 'player', 'woman', BANDS[0]), fic_nora_whitcombe: entry('fic_nora_whitcombe', 'fictional', 'woman', BANDS[1]) }));
  A.bindPeople({ state, cardOf: () => null });
  try {
    const p = A.portraitFor(aide);                       // born 1941: 38 in 1979
    assert.match(p.id, /^pool_woman_0_[12]$/);
    assert.equal(p.src, `assets/portraits/${p.id}-256.0a1b2c3d.avif`);
    assert.match(p.srcset, /-256\.0a1b2c3d\.avif 256w, .*-512\.0a1b2c3d\.avif 512w$/);
    assert.deepEqual(state.prints, { v: 1, by: { gen_0042: p.id } });
    // a second person of the same cell gets the other print; a third gets none rather than a repeat
    const b = A.portraitFor({ ...aide, id: 'gen_0043', name: 'B' });
    assert.ok(b && b.id !== p.id);
    assert.equal(A.portraitFor({ ...aide, id: 'gen_0044', name: 'C' }), null, 'an empty cell gives no print');
    assert.equal(Object.keys(state.prints.by).length, 2);
    // gender "?" gives none; a man of sixty-five is matched in his own cell
    assert.equal(A.portraitFor({ ...aide, id: 'gen_0045', gender: '?' }), null);
    assert.match(A.portraitFor({ ...aide, id: 'gen_0046', gender: 'm', born: 1914 }).id, /^pool_man_3_/);
    // the player holds the print they chose; an authored person holds the one made for them, or none
    assert.equal(A.portraitFor({ id: 'pc_1', kind: 'player', name: 'Peg Hollis', look: { v: 2, portrait: 'player_07' } }).id, 'player_07');
    assert.equal(A.portraitFor({ id: 'pc_1', kind: 'player', name: 'Peg Hollis', look: { v: 1, skin: 2 } }), null, 'an old drawn look is no photograph');
    assert.equal(A.portraitFor({ id: 'fic_nora_whitcombe', name: 'Nora Whitcombe', gender: 'f', job: { kind: 'staff', role: 'pmo_confidant' } }).id, 'fic_nora_whitcombe');
    assert.equal(A.portraitFor({ id: 'fic_gordon_rennick', name: 'Gordon Rennick', gender: 'm', job: { kind: 'media', role: 'anchor' } }), null, 'no bespoke portrait: none, never one from the pool');
    assert.equal(A.portraitFor({ id: 'gen_0050', name: 'A member', gender: 'm', born: 1930, job: { kind: 'mp', role: 'mp' } }), null, 'an invented member holds none');
    // the print in the page: at 96 px and over, where the caller asks for it, with the name card behind it
    const html = A.face(aide, { size: 'xl', print: true, credit: true });
    assert.equal(balance(html), null);
    assert.match(html, /^<figure class="ap-face ap-printed [^"]*" data-person="gen_0042" style="[^"]*" data-print="pool_woman_0_[12]"><img class="ap-print" src="assets\/portraits\/[^"]+" srcset="[^"]+" sizes="200px" width="512" height="640" alt="Photograph of Nora Whitcombe" loading="lazy" decoding="async" style="background-color:#5a5148"><span class="ap-seat" hidden>/);
    // a library print names its author alone: nothing on a screen says how a person's picture was made
    assert.match(html, /<figcaption class="ap-print-credit">Photograph: The game<\/figcaption>/);
    assert.match(A.face(aide, { size: 'sm', print: true }), /ap-tab/, 'under 96 px a list shows the tab, print or no print');
    assert.match(A.face(aide, { size: 'lg', frame: 'news' }), /class="ap-print"/, 'a newspaper cut');
    // a print that failed to load reads as none from then on; the assignment is kept, not handed to another
    A.markPrintFailed(p.id);
    assert.equal(A.portraitFor(aide), null);
    assert.equal(state.prints.by.gen_0042, p.id);
    assert.match(A.face(aide, { size: 'xl', print: true }), /ap-named/);
  } finally { off(); }
});

test('the stored assignment is stable: the same print after a redraw, a later year, a bigger library, and a save and load', async () => {
  const world = await getWorld();
  const g = await game({ seed: 23 });
  const st = g.state;
  const mk = (i, gender, born) => ({ id: `gen_9${i}`, name: `Person ${i}`, kind: 'generated', gender, born, job: { kind: 'staff', role: 'secretary' } });
  const people = [mk(1, 'f', 1945), mk(2, 'm', 1930), mk(3, 'f', 1922), mk(4, 'm', 1948)];
  A.setPortraitLibrary(library());
  A.bindPeople({ state: st, cardOf: (id) => card(st, world, id) });
  try {
    const first = people.map((p) => A.portraitFor(p).id);
    assert.equal(new Set(first).size, 4, 'unique within a game');
    assert.deepEqual(people.map((p) => A.portraitFor(p).id), first, 'the same on a redraw');
    assert.deepEqual(st.prints, { v: 1, by: Object.fromEntries(people.map((p, i) => [p.id, first[i]])) });
    // the save format carries the key the engine does not know: save, load, and the assignment is there
    const store = memoryStore(); g.store = store; await g.save('prints');
    const g2 = await loadGame(world, 'prints', { store, gmMode: 'mock' });
    assert.deepEqual(g2.state.prints, st.prints, 'state.prints survives the save and the load');
    // a print never ages and never moves: ten years on, with a bigger library, in the loaded game
    g2.state.date = '1989-06-05';
    const more = Object.fromEntries(['man', 'woman'].flatMap((p) => BANDS.map((b, i) => [`pool_${p}_${i}_0`, entry(`pool_${p}_${i}_0`, 'pool', p, b)])));
    A.setPortraitLibrary(library(more));
    A.bindPeople({ state: g2.state, cardOf: (id) => card(g2.state, world, id) });
    assert.deepEqual(people.map((p) => A.portraitFor(p).id), first);
    // another game (another seed) makes its own choice from the same library, stably
    const other = { seed: 24, date: '1979-06-04', player: { id: 'pc_x' } };
    A.bindPeople({ state: other, cardOf: () => null });
    const again = people.map((p) => A.portraitFor(p).id);
    A.bindPeople({ state: { seed: 24, date: '1979-06-04', player: { id: 'pc_x' } }, cardOf: () => null });
    assert.deepEqual(people.map((p) => A.portraitFor(p).id), again, 'a stable hash of seed and id');
  } finally { off(); }
});

test('the shipped library: every print is filed under an invented person\'s own id, its files are on disk, and it reaches that person alone', async () => {
  const world = await getWorld();
  const g = await game({ seed: 5 });
  const st = g.state;
  const index = JSON.parse(readFileSync(new URL('../../assets/portraits/index.json', import.meta.url), 'utf8'));
  const ids = Object.keys(index.portraits);
  for (const id of ids) assert.ok(!id.startsWith('npc_'), `${id}: no real person is in the library`);
  A.setPortraitLibrary(index, { base: 'assets/' });
  A.setPeoplePrints(JSON.parse(readFileSync(new URL('../../assets/people/index.json', import.meta.url), 'utf8')));
  A.bindPeople({ state: st, cardOf: (id) => card(st, world, id) });
  try {
    const seen = new Map();
    for (const id of Object.keys(world.npcs)) {
      const w = whoOf(st, world, id);
      const p = A.portraitFor(w);
      if (id.startsWith('npc_')) { assert.equal(p, null, id); continue; }
      if (!p) continue;
      assert.equal(index.enabled, true, 'a print shows only while the library is on');
      assert.equal(p.id, id, `${id} shows the portrait made for them`);
      assert.ok(A.printRole(w), `${id} holds a print by role`);
      assert.ok(!seen.has(p.src), `${p.src} reaches one person`);
      seen.set(p.src, id);
      for (const part of p.srcset.split(', ')) assert.doesNotThrow(() => readFileSync(new URL(`../../${part.split(' ')[0]}`, import.meta.url)), `${part} is on disk`);
      // the page: the print in the person's file, with one line of credit that does not say how it was made
      const html = A.printOf(w, { size: 'xl', credit: true });
      assert.equal(balance(html), null);
      assert.match(html, /<img class="ap-print" src="assets\/portraits\//);
      assert.doesNotMatch(html, /generat|invented|fiction|machine/i, `${id}: nothing says the person is invented`);
    }
    // an authored office-holder (a deputy whip) holds none, print in the library or not
    for (const id of Object.keys(world.npcs).filter((x) => world.npcs[x].kind === 'deputy_whip')) assert.equal(A.portraitFor(whoOf(st, world, id)), null, id);
    if (index.enabled) assert.ok(seen.size >= 1 && seen.size <= ids.length, `${seen.size} of ${ids.length} library prints are held by somebody in the game`);
    else assert.equal(seen.size, 0);
  } finally { off(); }
});

test('a tab never reads as a party\'s letter code', async () => {
  const F = await import('../../art/faces.js');
  assert.equal(F.tabInitials('Joe Clark'), 'JC');
  assert.equal(F.tabInitials('PC Canada Fund'), 'PF', 'an organisation takes its first and last words');
  assert.equal(F.tabInitials('Pat Carney'), 'PCa', 'a person takes the surname\'s second letter');
  assert.equal(F.tabInitials('Sinclair Cameron'), 'SCa');
  for (const name of ['PC Canada Fund', 'Pat Carney', 'Sinclair Cameron', 'Réal Caouette', 'Paul Cosgrove']) {
    const html = A.face({ id: 'x', name, party: 'PC' }, { size: 'sm' });
    assert.doesNotMatch(html.replace(/<[^>]+>/g, ' '), /\b(PC|LIB|NDP|SC|RC|BQ)\b/, name);
  }
});
