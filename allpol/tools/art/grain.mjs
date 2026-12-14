// Paper grain tiles (style bible 7): one 256px seamless, lossless WebP per paper stock, made from Gaussian noise
// with sharp (from the repository root's node_modules). Each tile is near-white grey, multiplied over its stock in
// ui/styles/plates.css, and never darkens a pixel by more than 3 per cent (the contrast walk samples rendered
// pixels). A 128px block is mirrored both ways so the tile repeats without a seam. Deterministic (seeded).
// Run from allpol/:  node tools/art/grain.mjs
import { createRequire } from 'node:module';
import { mkdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(new URL('../../../package.json', import.meta.url));
const sharp = require('sharp');
const OUT = fileURLToPath(new URL('../../assets/tex/', import.meta.url));
// stock → [seed, mean darkening in grey levels, spread]: newsprint is the roughest, bond the finest
export const STOCKS = { newsprint: [11, 3.2, 2.4], bond: [23, 1.4, 1.2], pink: [37, 2.2, 1.8], manila: [41, 2.8, 2.2], canary: [53, 2.4, 2] };
export const MAX_SHIFT = 0.03;   // at most 3 per cent of luminance
const HALF = 128, SIZE = 256;

/** A small seeded PRNG (mulberry32) and a Box-Muller normal. */
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function normal(r) { const u = Math.max(r(), 1e-9), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

/** The grey bytes of one seamless tile (SIZE × SIZE, one channel). */
export function grainPixels(seed, mean, spread) {
  const r = rng(seed);
  const floor = Math.ceil(255 * (1 - MAX_SHIFT));   // 248: never darker than this
  const half = new Uint8Array(HALF * HALF);
  for (let i = 0; i < half.length; i++) {
    // quantised to whole steps of 3 grey levels so the lossless coder keeps the tile under 8 KB
    const d = Math.max(0, mean + spread * normal(r));
    half[i] = Math.max(floor, 255 - Math.round(d / 3) * 3);
  }
  const px = new Uint8Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const hx = x < HALF ? x : SIZE - 1 - x, hy = y < HALF ? y : SIZE - 1 - y;
    px[y * SIZE + x] = half[hy * HALF + hx];
  }
  return px;
}

export async function writeTiles(out = OUT) {
  mkdirSync(out, { recursive: true });
  const made = {};
  for (const [name, [seed, mean, spread]] of Object.entries(STOCKS)) {
    const file = `${out}${name}.webp`;
    await sharp(Buffer.from(grainPixels(seed, mean, spread)), { raw: { width: SIZE, height: SIZE, channels: 1 } })
      .webp({ lossless: true, effort: 6 }).toFile(file);
    made[name] = statSync(file).size;
  }
  return made;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const made = await writeTiles();
  for (const [k, v] of Object.entries(made)) console.log(`assets/tex/${k}.webp  ${v} bytes`);
}
