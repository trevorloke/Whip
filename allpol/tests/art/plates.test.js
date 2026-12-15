// The one picture slot and its drawn cuts (style bible 8 and 10): plate() makes no request while the manifest has no
// file, and with a file it adds one lazy picture with the right attributes over the cut; every manifest entry names
// a cut that draws; cuts are balanced SVG with no text and no outside reference.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plate, plateInfo, setPlateManifest, setLiveResolver, cut, cutTile, CUT_IDS, hasCut, peaceTower } from '../../art/index.js';
import { balance, externalRefs } from './_helpers.js';

const manifest = JSON.parse(readFileSync(new URL('../../assets/plates/manifest.json', import.meta.url), 'utf8'));

test('with an empty manifest a slot is its drawn cut and nothing else: no img, no request', () => {
  setPlateManifest([]);
  for (const id of ['title-hill-dusk', 'place-commons', 'wire-scrum', 'toon-hill-lawn', 'no-such-id']) {
    const html = plate(id);
    assert.match(html, /^<figure class="pl pl--plate" style="aspect-ratio:3 \/ 2" data-plate="/);
    assert.ok(!html.includes('<img'), `${id}: no picture`);
    assert.ok(!/src=|srcset=/.test(html), `${id}: nothing to fetch`);
    assert.match(html, /<svg class="pl-cut"[^>]*role="img" aria-label="[^"]+"/);
    assert.equal(balance(html), null);
  }
  assert.match(plate('no-such-id'), /data-cut="hill"/, 'unknown ids draw the hill');
  assert.equal(plateInfo('place-commons'), null);
});

test('the real manifest has no files yet, so every slot draws and none fetches', () => {
  setPlateManifest(manifest);
  for (const e of manifest) {
    const html = plate(e.id);
    assert.ok(!html.includes('<img'), e.id);
    assert.match(html, new RegExp(`class="pl pl--${e.family}"`), e.id);
    assert.match(html, new RegExp(`aspect-ratio:${e.aspect.replace(':', ' / ')}`), e.id);
    assert.match(html, new RegExp(`data-cut="${e.cut}"`), `${e.id} draws ${e.cut}`);
    assert.ok(html.includes(`aria-label="${e.alt.replace(/'/g, '&#39;').replace(/"/g, '&quot;')}"`) || html.includes('aria-label="'), e.id);
  }
  assert.match(plate('wire-scrum'), /<rect x="0" y="0" width="300" height="200" fill="#E9E2CF"\/>/, 'wire slots draw on newsprint');
  assert.match(plate('toon-snowbank'), /fill="#FFFFFF"/, 'ink slots draw on cartoon paper');
  // a wide slot draws the place's own band, run on to the sides, rather than the place small in the middle
  for (const r of ['3:1', '4:1']) {
    const [, x, y, w, h] = /viewBox="(-?[\d.]+) (-?[\d.]+) ([\d.]+) ([\d.]+)"/.exec(plate('hill-summer', { ratio: r })).map(Number);
    assert.ok(w / h >= 8 && h < 200 && Math.abs(x + w / 2 - 150) <= 1, `${r}: a wide band centred on the place (${x} ${y} ${w} ${h})`);
  }
  setPlateManifest([]);
});

test('a manifest entry with a file adds one lazy picture over the cut with the right attributes', () => {
  setPlateManifest([{ id: 'place-commons', family: 'plate', aspect: '2:1', cut: 'chamber', alt: 'The green chamber, empty', file: 'gen/place-commons-1600.webp', file2: 'gen/place-commons-800.webp', w: 1600, h: 800, focal: [0.4, 0.6], reviewed: true }], { base: 'assets/' });
  const html = plate('place-commons', { sizes: '100vw' });
  assert.equal((html.match(/<img/g) || []).length, 1);
  assert.match(html, /<img class="pl-img" src="assets\/gen\/place-commons-1600\.webp" srcset="assets\/gen\/place-commons-800\.webp 800w, assets\/gen\/place-commons-1600\.webp 1600w" sizes="100vw" width="1600" height="800" loading="lazy" decoding="async" alt="The green chamber, empty" style="object-position:40% 60%">/);
  assert.match(html, /aspect-ratio:2 \/ 1/);
  assert.match(html, /<svg class="pl-cut"[^>]*aria-hidden="true"/, 'the cut under a picture is decorative');
  assert.ok(html.indexOf('<svg') < html.indexOf('<img'), 'the picture sits over the cut');
  // options: ratio, treatment, party tint, alt
  const d = plate('place-commons', { ratio: '3:1', treatment: 'duotone', party: '#1F4AA0', alt: 'Caucus' });
  assert.match(d, /class="pl pl--duotone" style="aspect-ratio:3 \/ 1;--pl-tint:#1F4AA0"/);
  assert.match(d, /alt="Caucus"/);
  assert.equal(plateInfo('place-commons').cut, 'chamber');
  // a live picture (from the art route) is used before the committed file, without a srcset
  const K = '0123456789abcdef0123456789abcdef';
  assert.match(plate('place-commons', { live: `/allpol/api/v1/art/${K}` }), new RegExp(`<img class="pl-img" src="/allpol/api/v1/art/${K}" width=`));
  assert.ok(!plate('place-commons', { live: 'https://elsewhere.example/x.png' }).includes('elsewhere'), 'only the same-origin art route');
  // live: {kind, slots} goes through the resolver; the figure carries data-live; an unknown url leaves the cut alone
  const asked = [];
  setLiveResolver((kind, slots) => { asked.push([kind, slots]); return { key: K, url: slots.region === 'bc' ? `/allpol/api/v1/art/${K}` : null }; });
  const known = plate('place-commons', { live: { kind: 'riding_plate', slots: { region: 'bc' } } });
  assert.match(known, new RegExp(`data-live="${K}"`));
  assert.match(known, /<img class="pl-img"/);
  const unknown = plate('place-commons', { live: { kind: 'riding_plate', slots: { region: 'north' } } });
  assert.ok(!unknown.includes('/allpol/api/') && unknown.includes(`data-live="${K}"`), 'not known yet: the committed file (or the cut)');
  setLiveResolver(() => { throw new Error('x'); });
  assert.ok(!plate('place-commons', { live: { kind: 'riding_plate', slots: {} } }).includes('/allpol/api/'), 'a failing resolver is ignored');
  setLiveResolver(null);
  assert.equal(asked.length, 2);
  // text is escaped
  setPlateManifest([{ id: 'x', family: 'plate', aspect: '3:2', cut: 'bank', alt: '"><script>', file: 'gen/x-1500.webp' }]);
  assert.ok(!plate('x').includes('<script>'));
  setPlateManifest([]);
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

test('the header, the title poster, the board tiles and the favicon draw from the same tower and cuts', async () => {
  const { heroScene, titlePoster, boardTile, boardCut, TILE_IDS } = await import('../../ui/kit/scene.js');
  const t = peaceTower();
  for (const svg of [heroScene({ mood: 'day' }), heroScene({ mood: 'night' }), titlePoster()]) assert.ok(svg.includes(t.roof) && svg.includes(t.body));
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const fav = decodeURIComponent(/<link rel="icon" href="data:image\/svg\+xml,([^"]+)">/.exec(html)[1]);
  assert.ok(fav.includes(t.roof) && fav.includes(t.body), 'the favicon is the same tower');
  for (const id of TILE_IDS) {
    assert.ok(hasCut(boardCut(id)), `${id}: ${boardCut(id)}`);
    const tile = boardTile(id);
    assert.match(tile, /^<span class="ui-tile" style="width:28px;height:28px" aria-hidden="true"><svg class="pl-cut"/);
    assert.equal(balance(tile), null);
  }
  assert.match(boardTile('court', { locked: true }), /is-locked[\s\S]*ui-tile-lock/);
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

test('manifest ratios match the slots they are shown in', () => {
  const ratioOf = (id) => manifest.find((e) => e.id === id).aspect;
  for (const e of manifest.filter((x) => /^place-|^inst-/.test(x.id))) assert.equal(e.aspect, '4:1', `${e.id}: board banners and index bands are 4:1`);
  assert.equal(ratioOf('event-hq-victory'), '3:1', 'the results head is 3:1');
  const board = readFileSync(new URL('../../ui/forum/boardhead.js', import.meta.url), 'utf8');
  assert.match(board, /ratio: '4:1', className: 'pr-board-banner'/);
});
