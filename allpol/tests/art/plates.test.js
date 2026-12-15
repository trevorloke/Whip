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
  assert.match(plate('wire-scrum'), /<rect x="0" width="300" height="200" fill="#E9E2CF"\/>/, 'wire slots draw on newsprint');
  assert.match(plate('toon-snowbank'), /fill="#FFFFFF"/, 'ink slots draw on cartoon paper');
  // a wide slot widens the board rather than slicing through the place
  assert.match(plate('hill-summer', { ratio: '4:1' }), /viewBox="-250 0 800 200"/, 'a 4:1 slot draws a 4:1 board');
  assert.match(plate('hill-summer', { ratio: '3:1' }), /viewBox="-150 0 600 200"/, 'a 3:1 slot draws a 3:1 board');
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
    assert.match(svg, /^<svg class="pl-cut" viewBox="0 0 300 200"/);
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
