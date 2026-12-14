// Paper grain (style bible 7): one seamless 256px lossless WebP per stock in assets/tex/, each under 8 KB, never more
// than 3 per cent darker than white, and applied to its .stock-- class in plates.css with an inline fallback.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { grainPixels, STOCKS, MAX_SHIFT } from '../../tools/art/grain.mjs';

const require = createRequire(new URL('../../../package.json', import.meta.url));
const sharp = require('sharp');
const tex = (n) => new URL(`../../assets/tex/${n}.webp`, import.meta.url);

test('each stock has a 256×256 lossless grain tile under 8 KB that darkens at most 3 per cent', async () => {
  assert.deepEqual(Object.keys(STOCKS).sort(), ['bond', 'canary', 'manila', 'newsprint', 'pink']);
  for (const name of Object.keys(STOCKS)) {
    assert.ok(existsSync(tex(name)), `${name}.webp exists`);
    assert.ok(statSync(tex(name)).size <= 8 * 1024, `${name}: ${statSync(tex(name)).size} bytes`);
    const img = sharp(readFileSync(tex(name)));
    const m = await img.metadata();
    assert.equal(m.format, 'webp');
    assert.equal(m.width, 256); assert.equal(m.height, 256);
    const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
    let min = 255;
    for (let i = 0; i < data.length; i += info.channels) min = Math.min(min, data[i]);
    assert.ok(min >= Math.ceil(255 * (1 - MAX_SHIFT)), `${name}: darkest ${min}`);
    assert.ok(min < 255, `${name}: there is grain`);
  }
});

test('the tile is seamless (mirrored both ways) and the same every run', () => {
  const [seed, mean, spread] = STOCKS.newsprint;
  const a = grainPixels(seed, mean, spread), b = grainPixels(seed, mean, spread);
  assert.deepEqual(a, b);
  for (let y = 0; y < 256; y += 17) {
    assert.equal(a[y * 256], a[y * 256 + 255], 'left edge meets right edge');
    assert.equal(a[y], a[255 * 256 + y], 'top edge meets bottom edge');
  }
});

test('plates.css lays each tile on its stock, multiplied, with an inline feTurbulence fallback', () => {
  const css = readFileSync(new URL('../../ui/styles/plates.css', import.meta.url), 'utf8');
  for (const name of Object.keys(STOCKS)) assert.match(css, new RegExp(`\\.stock--${name} \\{ background-image: image-set\\(url\\('\\.\\./\\.\\./assets/tex/${name}\\.webp'\\) type\\('image/webp'\\)`));
  assert.match(css, /background-blend-mode: multiply/);
  assert.match(css, /feTurbulence/);
});
