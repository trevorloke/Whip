// The pictures seam (style bible 2, section 6.3): plate(id) is the only way a picture reaches a screen. A slot that
// holds a file gives a <picture>; one that holds none follows its fallback; with nothing in the chain it gives an
// empty string: no mount, no drawing, no empty box. Live art is off. The drawn cuts (art/cuts.js) are no longer shown
// in any slot; their own tests below stay until the module goes (V6).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plate, plateBand, plateInfo, plateShows, plateFile, setPlateManifest, setPlateFiles, setLiveResolver, markPlateFailed, resetPlateFailures, MORE_SLOTS, LIVE_ART, cut, cutTile, CUT_IDS, hasCut, peaceTower } from '../../art/index.js';
import { balance, externalRefs } from './_helpers.js';

const manifest = JSON.parse(readFileSync(new URL('../../assets/plates/manifest.json', import.meta.url), 'utf8'));
const SLOTS = [...MORE_SLOTS, ...manifest];
const pix = (id, more = {}) => ({ files: { 640: `${id}-640.0a1b2c3d.avif`, 1280: `${id}-1280.0a1b2c3d.avif`, 1920: `${id}-1920.0a1b2c3d.avif` }, webp: { 1280: `${id}-1280.0a1b2c3d.webp` }, w: 1920, h: 1080, focal: [0.51, 0.38], avg: '#44586a', ...more });
const hold = (...ids) => setPlateFiles({ v: 1, files: Object.fromEntries(ids.map((x) => (typeof x === 'string' ? [x, pix(x)] : x))) });
const reset = () => { setPlateManifest([]); setPlateFiles(null); resetPlateFailures(); };

test('nothing held: every slot gives an empty string, and so does an id that is no slot', () => {
  reset();
  for (const id of ['title-hill', 'place-commons', 'wire-scrum', 'toon-hill-lawn', 'no-such-id']) assert.equal(plate(id), '', id);
  setPlateManifest(SLOTS);
  for (const e of SLOTS) { assert.equal(plate(e.id), '', e.id); assert.equal(plateShows(e.id), null); assert.equal(plateBand('band', e.id), ''); }
  assert.equal(plateInfo('place-commons').id, 'place-commons');
  // a file for an id the slot list does not name is never shown
  hold('made-up-slot');
  assert.equal(plate('made-up-slot'), '');
  reset();
});

test('a slot that holds a file gives one <picture>: AVIF sources, one WebP fallback, sizes set, the tint behind it', () => {
  setPlateManifest(SLOTS);
  hold('place-peace-tower', ['title-hill', pix('title-hill', { tall: { files: { 780: 'title-hill-tall-780.0a1b2c3d.avif' }, w: 780, h: 975, focal: [0.5, 0.3] } })]);
  try {
    const html = plate('place-peace-tower', { ratio: '4:1', className: 'pr-hero-plate', sizes: '100vw' });
    assert.equal(balance(html), null);
    assert.match(html, /^<figure class="pl pl--plate pr-hero-plate" style="aspect-ratio:4 \/ 1;background-color:#[0-9A-Fa-f]{6};--pl-pos:51% 38%" data-plate="place-peace-tower" data-shows="place-peace-tower"><picture>/);
    assert.match(html, /<source type="image\/avif" srcset="assets\/gen\/place-peace-tower-640\.0a1b2c3d\.avif 640w, assets\/gen\/place-peace-tower-1280\.0a1b2c3d\.avif 1280w, assets\/gen\/place-peace-tower-1920\.0a1b2c3d\.avif 1920w" sizes="100vw">/);
    assert.match(html, /<img class="pl-img" src="assets\/gen\/place-peace-tower-1280\.0a1b2c3d\.webp" width="1920" height="1080" loading="lazy" decoding="async" alt="[^"]+"><\/picture><\/figure>$/);
    assert.equal((html.match(/<img/g) || []).length, 1);
    assert.ok(!html.includes('<svg'), 'no drawing stands under or over the picture');
    assert.deepEqual(externalRefs(html), []);
    // the title's first picture: eager, and on a phone the tall cut of the same frame
    const title = plate('title-hill', { ratio: '16:9', eager: true, tall: true });
    assert.match(title, /data-tall/);
    assert.match(title, /<source media="\(max-width: 599px\)" srcset="assets\/gen\/title-hill-tall-780\.0a1b2c3d\.avif 780w" sizes="100vw" width="780" height="975">/);
    assert.match(title, /loading="eager" fetchpriority="high"/);
    assert.match(title, /--pl-pos-tall:50% 30%/);
    // the treatments: a wire picture and an ink drawing keep their family's class; duotone is gone
    assert.doesNotMatch(plate('title-hill', { treatment: 'duotone', party: 'LIB' }), /duotone|--pl-ink/);
    assert.match(plateBand('sb-plateband', 'title-hill', { ratio: '4:1' }), /^<div class="sb-plateband" data-pl-wrap><figure class="pl /);
    // a file name that is not a plain file name is never written into the page
    hold(['title-hill', pix('title-hill', { files: { 640: '../x.avif', 1280: 'javascript:alert(1)' }, webp: {} })]);
    assert.equal(plate('title-hill'), '');
  } finally { reset(); }
});

test('no file: the fallback chain is followed to the first slot that holds one, and a loop ends', () => {
  setPlateManifest(SLOTS);
  hold('place-peace-tower', 'title-hill');
  try {
    // the Centre Block falls back to the Peace Tower; the phone title falls back to the title
    const cb = plate('place-centre-block', { ratio: '4:1' });
    assert.match(cb, /data-plate="place-centre-block" data-shows="place-peace-tower"/);
    assert.match(cb, /place-peace-tower-1280\.0a1b2c3d\.webp/);
    assert.equal(plateShows('title-hill-night'), 'title-hill');
    assert.equal(plateFile('title-hill-winter').w, 1920);
    // a dusk or night desk never shows a summer afternoon: the chain ends with nothing
    for (const id of ['hill-dusk', 'hill-night', 'win-night', 'win-dusk']) assert.equal(plate(id), '', id);
    // a room that is not on the Hill never shows the Hill
    for (const id of ['room-mp-office', 'place-wellington']) assert.equal(plate(id), '', id);
    // a picture that failed to load reads as not held, so the next slot in the chain is asked
    markPlateFailed('title-hill');
    assert.equal(plate('title-hill'), '');
    resetPlateFailures();
    setPlateManifest([{ id: 'a', family: 'plate', fallback: 'b' }, { id: 'b', family: 'plate', fallback: 'a' }]);
    assert.equal(plate('a'), '');
  } finally { reset(); }
});

test('the slot list: every fallback names a slot, the added slots are the plan\'s, and live art is off', () => {
  const ids = new Set(SLOTS.map((e) => e.id));
  assert.equal(ids.size, SLOTS.length, 'no slot is listed twice');
  for (const e of SLOTS) if (e.fallback) assert.ok(ids.has(e.fallback), `${e.id} falls back to ${e.fallback}`);
  const plan = JSON.parse(readFileSync(new URL('../../design/realism/assets.json', import.meta.url), 'utf8'));
  const planned = new Set(JSON.stringify(plan).match(/"id":\s*"[a-z0-9-]+"/g).map((m) => /"([a-z0-9-]+)"$/.exec(m)[1]));
  for (const e of MORE_SLOTS) assert.ok(planned.has(e.id), `${e.id} is in the plan's asset list`);
  // the shipped index names only slots, and every file it names is on disk
  const index = JSON.parse(readFileSync(new URL('../../assets/gen/index.json', import.meta.url), 'utf8'));
  assert.equal(index.v, 1);
  for (const id of Object.keys(index.files)) assert.ok(ids.has(id), `${id} is a slot`);
  assert.equal(LIVE_ART, false);
  setPlateManifest(SLOTS); hold('title-hill');
  try {
    let asked = 0;
    setLiveResolver(() => { asked++; return { url: 'https://example.invalid/x.png' }; });
    const html = plate('title-hill', { live: { scene: 'x' } });
    assert.equal(asked, 0, 'the live resolver is never asked');
    assert.deepEqual(externalRefs(html), []);
    assert.equal(plate('hill-night', { live: { scene: 'x' } }), '');
  } finally { reset(); }
});

test('every manifest entry resolves to a cut that renders a non-empty SVG', () => {
  for (const e of manifest) {
    assert.ok(hasCut(e.cut), `${e.id}: ${e.cut} is a cut`);
    const svg = cut(e.cut);
    assert.match(svg, /^<svg class="pl-cut" viewBox="0 -?\d+ 300 200"/);
    assert.ok(svg.length > 600, `${e.cut} draws something`);
  }
});

test('cuts: balanced SVG, no text, no outside reference, three grounds, a 28px tile', () => {
  assert.ok(CUT_IDS.length >= 50, `${CUT_IDS.length} cuts`);
  for (const id of CUT_IDS) {
    for (const ground of [undefined, 'newsprint', 'cartoon']) {
      const svg = cut(id, { ground, uid: 't' });
      assert.equal(balance(svg, { svg: true }), null, `${id} ${ground}`);
      assert.deepEqual(externalRefs(svg), [], `${id}: no outside reference`);
      assert.ok(!/<text|<foreignObject|<image/.test(svg), `${id}: no lettering, no raster`);
      assert.doesNotMatch(svg, /undefined|NaN/, id);
      if (ground === 'newsprint') assert.ok(!/#9DB7DE|#E8A59C|#A9C9B0|#E5C777/.test(svg), `${id}: greys only on newsprint`);
    }
    assert.match(cut(id), /role="img" aria-label="[^"]{6,}"/, `${id} has a label`);
  }
  const tile = cutTile('bank');
  assert.match(tile, /^<span class="pl-tile" style="width:28px;height:28px" aria-hidden="true"><svg[^>]*width="28" height="28"/);
  assert.match(cut('bank', { decorative: true }), /aria-hidden="true" focusable="false"/);
  // the tower is one drawing, shared by the cuts, the header, the title poster and the favicon
  const t = peaceTower();
  for (const k of ['body', 'roof', 'light', 'face', 'flag']) assert.ok(t[k].startsWith('M'), k);
  assert.ok(cut('hill-day').includes(t.roof));
});

test('the drawn header and the title poster draw from the same tower (the drawn hero stays until V6); the favicon is cut from the photograph', async () => {
  const { heroScene, titlePoster } = await import('../../ui/kit/scene.js');
  const t = peaceTower();
  for (const svg of [heroScene({ mood: 'day' }), heroScene({ mood: 'night' }), titlePoster()]) assert.ok(svg.includes(t.roof) && svg.includes(t.body));
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const index = JSON.parse(readFileSync(new URL('../../assets/gen/index.json', import.meta.url), 'utf8'));
  const icons = html.match(/<link rel="icon"[^>]*>/g);
  assert.equal(icons.length, 1);
  assert.match(icons[0], new RegExp(`type="image/png" sizes="32x32" href="assets/gen/${index.files['favicon-32'].files['32'].replace(/\./g, '\\.')}"`), 'the icon the file index lists, not a drawing');
  // no board tile is drawn any more: a board row is type alone
  const scene = await import('../../ui/kit/scene.js');
  assert.equal(scene.boardTile, undefined);
  // with the season's picture in hand the header is the photograph; with none it is an empty string (no band)
  setPlateManifest(SLOTS); setPlateFiles({ v: 1, files: { 'hill-summer': pix('hill-summer') } });
  try {
    assert.match(heroScene({ plate: true, mood: 'summer' }), /^<figure class="pl pl--plate pr-hero-plate"/);
    assert.equal(heroScene({ plate: true, mood: 'night' }), '');
  } finally { reset(); }
});

// ------------------------------------------------------------------------------------------------ composition
const vb = (svg) => /viewBox="(-?[\d.]+) (-?[\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg).slice(1).map(Number);

test('wide cuts fill their slot: the place fills the band\'s height and the ground under it is under a tenth', async () => {
  const { frameOf, FRAME } = await import('../../art/cutwide.js');
  // every place has a frame, and every wide drawing is the frame's band with its sides run on
  for (const id of CUT_IDS) {
    const place = id.replace(/^(hill|anchor-desk)-\w+$/, '$1');
    const F = frameOf(place);
    for (const r of [2, 3, 4, 6]) {
      const svg = cut(id, { ratio: r, uid: 'w' });
      const [x, y, w, h] = vb(svg);
      assert.equal(y, F.t, `${id} ${r}:1 starts at the top of its band`);
      assert.equal(y + h, F.b, `${id} ${r}:1 ends at the foot of its band`);
      assert.ok(w / h >= r, `${id} ${r}:1 is drawn at least as wide as its slot`);
      assert.equal(balance(svg, { svg: true }), null, `${id} ${r}:1`);
      assert.doesNotMatch(svg, /undefined|NaN/, `${id} ${r}:1`);
      // the paper ground under a building (water, fields, lawns and the streetcar's paved street are part of the picture; the mill and the village stand on a river bank)
      if (F.g && place !== 'streetcar' && ['city', 'trees', 'airfield', 'mine', 'hill'].includes(F.f)) assert.ok((F.b - F.g) / h < 0.1, `${id}: the ground under it is ${Math.round(((F.b - F.g) / h) * 100)}% of the band`);
      assert.ok(x < -250 && x + w > 550, `${id} ${r}:1 runs on to the sides`);
    }
  }
  // the slots the checker measured: the motif's own drawing spans most of a 2:1 crop of its band
  for (const id of ['bank', 'office-desk', 'chamber', 'printing-press', 'tally-board', 'ballroom']) {
    const F = frameOf(id);
    assert.ok((F.x1 - F.x0) / ((F.b - F.t) * 2) > 0.75, `${id}: the place spans most of a 2:1 view of its band`);
    assert.ok(FRAME[id], `${id} has its own frame`);
  }
});

test('the night hill: a dark building against a lit sky, not ink on ink', () => {
  const svg = cut('hill-night', { ratio: 0.8, uid: 'n' });
  const [, y, w, h] = vb(svg);
  assert.ok(w / h <= 0.81 && y < 0, 'a tall title gets more sky, not a slice of the building');
  assert.match(svg, /<rect x="\d+" y="92" width="\d+" height="68" fill="#9DB7DE"\/>/, 'a solid band of light behind the building');
  assert.match(svg, /preserveAspectRatio="xMidYMax slice"/, 'a tall board keeps its foot when sliced');
});

test('the lawn on the hill is green in summer, a grey screen on newsprint, and white only in snow', () => {
  assert.match(cut('hill-day', { uid: 'l' }), /<rect x="0" y="160" width="300" height="40" fill="#A9C9B0"\/>/);
  assert.match(cut('hill-day', { ground: 'newsprint', uid: 'l' }), /<rect x="0" y="160" width="300" height="40" fill="url\(#ld3\)"\/>/);
  assert.match(cut('hill-winter', { uid: 'l' }), /<rect x="0" y="160" width="300" height="40" fill="#FBF8EF"\/>/);
});

test('ridings draw their own kind of place, the same every time', async () => {
  const { ridingCut } = await import('../../engine/artslots.js');
  const ridings = JSON.parse(readFileSync(new URL('../../data/ridings.json', import.meta.url), 'utf8'));
  const list = Array.isArray(ridings) ? ridings : ridings.ridings || Object.values(ridings);
  const seen = new Map();
  for (const r of list) {
    const c = ridingCut(r);
    assert.ok(hasCut(c), `${r.id}: ${c}`);
    assert.equal(ridingCut({ ...r }), c, 'stable');
    seen.set(c, (seen.get(c) || 0) + 1);
  }
  assert.ok(seen.size >= 12, `ridings draw ${seen.size} kinds of place: ${[...seen.keys()].join(', ')}`);
  assert.ok(Math.max(...seen.values()) / list.length < 0.25, 'no one drawing stands for a quarter of the country');
  const peterborough = list.find((r) => r.name === 'Peterborough');
  assert.notEqual(ridingCut(peterborough), 'town-hall', 'Peterborough is a city main street, not the clock-tower town hall');
  const byProv = (prov, setting) => list.filter((r) => r.prov === prov && r.setting === setting).map(ridingCut);
  assert.ok(byProv('SK', 'rural').every((c) => ['elevator', 'headframe'].includes(c)), 'rural Saskatchewan: elevators (or a mine)');
  assert.ok(byProv('QC', 'rural').includes('spire'), 'rural Quebec: the village church');
});

test('a board names its place for the stage and draws no band of its own, and nothing in the page code draws a cut into a slot', () => {
  const board = readFileSync(new URL('../../ui/forum/boardhead.js', import.meta.url), 'utf8');
  assert.match(board, /art\.shot\(|shot\(pid\)/);
  assert.doesNotMatch(board, /ratio: '4:1'|pr-board-banner/);
  const seam = readFileSync(new URL('../../art/plates.js', import.meta.url), 'utf8');
  assert.doesNotMatch(seam, /from '\.\/cuts\.js'|<svg/, 'the pictures seam draws nothing');
});
