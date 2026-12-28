// The picture library as it is delivered (the pictures seam: design/realism/batches.json).
// Every file the index names exists, decodes, has the size its record states, carries the hash of its own bytes in its
// name and is under its cap; every id in the index is a slot (or a slot the plan lists and the slot list has not yet
// taken); the index is exactly what the generator writes; the nine material tiles are in order beside the five old
// ones. The python tools (textures, treatments, the Commons importer) are tried where python3 has numpy and Pillow,
// and skipped with a clear message where it has not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { checkFiles, check, readManifest, hash8, decoded, PICTURES_MAX } from '../../tools/art/import.mjs';
import { MORE_SLOTS } from '../../art/plates.js';
import { indexOf, indexText } from '../../tools/art/build-index.mjs';
import { TILES, TILES_MAX_TOTAL, OLD_TILES, check as checkTiles, measure, faults } from '../../tools/tex/build.mjs';

const require = createRequire(new URL('../../../package.json', import.meta.url));
const sharp = require('sharp');
const ALLPOL = fileURLToPath(new URL('../../', import.meta.url));
const ASSETS = path.join(ALLPOL, 'assets');
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
/** Statistics of a pipeline's result (sharp's own stats() reads the input and ignores the pipeline). */
const statsOf = async (pipeline) => sharp(await pipeline.png().toBuffer()).stats();

/** A python that has numpy and Pillow, or null. PYTHON names one to try first. */
const PY = (() => {
  for (const exe of [process.env.PYTHON, 'python3', 'python3.12'].filter(Boolean)) {
    const r = spawnSync(exe, ['-c', 'import numpy, PIL'], { encoding: 'utf8' });
    if (r.status === 0) return exe;
  }
  return null;
})();
const NO_PY = 'skipped: no python3 with numpy and Pillow on this machine (see SETUP.md); the committed files are still checked';

test('the index is what the generator writes, and every file it names exists, decodes, has its stated size, carries its hash and is under its cap', async () => {
  const indexFile = path.join(ASSETS, 'gen', 'index.json');
  assert.ok(existsSync(indexFile), 'assets/gen/index.json exists');
  const index = read(indexFile);
  assert.equal(index.v, 1);
  assert.equal(readFileSync(indexFile, 'utf8'), indexText(indexOf(ASSETS)), 'run node tools/art/build-index.mjs');
  const records = Object.fromEntries((existsSync(path.join(ASSETS, 'gen', 'items')) ? readdirSync(path.join(ASSETS, 'gen', 'items')) : []).filter((n) => n.endsWith('.json')).map((n) => { const r = read(path.join(ASSETS, 'gen', 'items', n)); return [r.id, r]; }));
  const changed = new Map(read(path.join(ASSETS, 'credits.json')).groups.flatMap((g) => (g.rows || g.items || []).map((r) => [r.id, r.changes])));
  let n = 0;
  // a slot's other frames (the same desk by lamplight) are entries of their own, with their own records
  const entries = Object.entries(index.files).flatMap(([id, e]) => [[id, e], ...Object.entries(e.frames || {}).map(([f, x]) => [`${id}-${f}`, x])]);
  for (const [id, e] of entries) {
    const rec = records[id];
    assert.ok(rec && rec.reviewed, `${id}: the index lists reviewed records only`);
    const layers = e.layers ? [[e.layers.w, e.layers.back], [e.layers.w, e.layers.front]] : [];
    const names = [...layers, ...Object.entries(e.files), ...Object.entries(e.webp || {}), ...Object.entries((e.tall && e.tall.files) || {})];
    assert.ok(Object.keys(e.files).length > 0, `${id}: at least one file`);
    for (const [width, name] of names) {
      const stated = rec.files.find((f) => f.file === name);
      assert.ok(stated, `${id}: ${name} is in the record`);
      const file = path.join(ASSETS, 'gen', name);
      assert.ok(existsSync(file), `${name} exists`);
      const buf = readFileSync(file);
      const m = /^([a-z0-9-]+)-(\d+)(?:x(\d+))?\.([0-9a-f]{8})\.(avif|webp|png)$/.exec(name);
      assert.ok(m, `${name} is named <id>-<width>.<hash8>.<type>`);
      assert.equal(m[1], stated.layer ? `${id}-${stated.layer}` : id); assert.equal(m[2], String(width)); assert.equal(m[4], hash8(buf), `${name} carries the hash of its own bytes`);
      const meta = await decoded(buf);
      assert.equal(meta.width, stated.w, `${name} width`); assert.equal(meta.height, stated.h, `${name} height`); assert.equal(meta.width, Number(width));
      assert.ok(stated.cap > 0, `${name} has a cap`);
      assert.ok(buf.length <= stated.cap, `${name} is ${buf.length} bytes, over its cap of ${stated.cap}`);
      n++;
    }
    assert.match(e.avg, /^#[0-9a-f]{6}$/); assert.equal(e.focal.length, 2);
    for (const k of ['author', 'source', 'licence']) assert.ok(e.credit[k], `${id}: the index carries the credit's ${k}`);
    assert.ok(changed.get(id), `${id}: the credits file, which the Credits page prints, says what was changed`);
    assert.equal(e.credit.changes, undefined, `${id}: that text is not fetched with the title page`);
  }
  // the same through the importer's own check, which also finds files no record lists
  const c = await checkFiles(ASSETS, 'gen');
  assert.deepEqual(c.problems, []);
  assert.ok(c.total <= PICTURES_MAX, `the pictures are ${c.total} bytes, over ${PICTURES_MAX}`);
  console.log(`pictures: ${Object.keys(index.files).length} slots filled, ${n} files, ${c.total} bytes of ${PICTURES_MAX}`);
});

test('a picture in two layers: the back is whole, the front has an alpha channel, and the front laid on the back is the picture', async () => {
  const index = read(path.join(ASSETS, 'gen', 'index.json'));
  const layered = Object.entries(index.files).flatMap(([id, e]) => [[id, e], ...Object.entries(e.frames || {}).map(([f, x]) => [`${id}-${f}`, x])]).filter(([, e]) => e.layers);
  for (const [id, e] of layered) {
    const { back, front, w, h } = e.layers;
    const at = (n) => path.join(ASSETS, 'gen', n);
    assert.equal((await sharp(at(back)).metadata()).hasAlpha, false, `${id}: the back is opaque`);
    assert.equal((await sharp(at(front)).metadata()).hasAlpha, true, `${id}: the front has an alpha channel`);
    const small = (img) => img.resize(320, Math.round(320 * h / w), { fit: 'fill' }).removeAlpha().raw().toBuffer();
    const laid = await sharp(at(back)).composite([{ input: at(front) }]).png().toBuffer();
    const [a, b] = await Promise.all([small(sharp(laid)), small(sharp(at(e.files[String(w)])))]);
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
    assert.ok(sum / a.length < 3, `${id}: front over back differs from the picture by ${(sum / a.length).toFixed(2)} levels`);
  }
  // a rendered plate with a real place in it says whose photograph that is
  for (const id of ['win-dusk', 'win-night', 'win-morning', 'room-mp-office']) {
    const f = path.join(ASSETS, 'gen', 'items', `${id}.json`);
    if (!index.files[id]) continue;
    assert.ok(read(f).includes.some((i) => /wikimedia|flickr/.test(i.source) && i.author && i.licence_url), `${id}: credits the photograph behind the glass`);
  }
});

test('the Blender scripts pin what they fetch: every outside piece is CC0, has a size and a hash, and comes from one host', () => {
  const dir = path.join(ALLPOL, 'tools', 'blender');
  const { assets } = read(path.join(dir, 'sources.json'));
  assert.ok(assets.length > 0);
  for (const a of assets) {
    for (const k of ['title', 'author', 'source', 'licence_url', 'used_for']) assert.ok(a[k], `${a.id}: ${k}`);
    assert.equal(a.licence, 'CC0', a.id);
    for (const f of a.files) { assert.equal(new URL(f.url).hostname, 'dl.polyhaven.org', a.id); assert.ok(f.size > 0); assert.match(f.md5, /^[0-9a-f]{32}$/); }
  }
  assert.deepEqual(readdirSync(dir).filter((n) => !/\.(py|sh|json)$/.test(n) && n !== '__pycache__'), [], 'scripts and their list only');
});

test('a newspaper picture is a baked halftone at exactly its two sizes, one channel, never a PNG, tagged with the stories it can illustrate', async () => {
  const wires = Object.entries(read(path.join(ASSETS, 'gen', 'index.json')).files).filter(([id]) => id.startsWith('wire-'));
  assert.ok(wires.length >= 10, `${wires.length} newspaper pictures`);
  const CAP = { 1200: 90000, 716: 45000 };
  for (const [id, e] of wires) {
    assert.deepEqual(Object.keys(e.files), ['716', '1200'], `${id}: the column's size and the phone's, and no other`);
    assert.equal(e.webp, undefined, `${id}: no fallback that a browser would have to resize`);
    assert.ok(Array.isArray(e.subjects) && e.subjects.length && e.subjects.every((x) => /^[a-z][a-z_]*$/.test(x)), `${id}: story subjects`);
    for (const [w, h] of [[716, 478], [1200, 800]]) {
      const buf = readFileSync(path.join(ASSETS, 'gen', e.files[w])), m = await sharp(buf).metadata();
      assert.deepEqual([m.width, m.height, m.format], [w, h, 'heif'], `${id} at ${w}`);
      assert.ok(buf.length <= CAP[w], `${id} at ${w}: ${buf.length} bytes`);
      // a screen of dots: a 5 px pitch at 45 degrees repeats every 7.07 px along a row, so neighbours differ strongly
      const { data, info } = await sharp(buf).greyscale().raw().toBuffer({ resolveWithObject: true });
      let d = 0; for (let i = 1; i < data.length / info.channels; i += 7) d += Math.abs(data[i * info.channels] - data[(i - 1) * info.channels]);
      assert.ok(d / (data.length / info.channels / 7) > 12, `${id} at ${w} is screened`);
    }
  }
});

test('the two pools of the plan: each picture has its slot, the same words, its subjects and one file a size; a still is 640 by 480 in one channel', async () => {
  const pools = read(path.join(ALLPOL, 'design', 'realism', 'assets.json')).pictures.filter((p) => p.pictures);
  assert.deepEqual(pools.map((p) => p.id).sort(), ['tube-stills', 'wire-pool']);
  const files = read(path.join(ASSETS, 'gen', 'index.json')).files, slots = new Map(MORE_SLOTS.map((e) => [e.id, e]));
  for (const p of pools) {
    assert.equal(p.pictures.length, p.count, p.id);
    for (const m of p.pictures) {
      const e = files[m.id], s = slots.get(m.id);
      assert.ok(e && s, `${m.id}: a picture and a slot`);
      assert.equal(s.alt, m.alt, m.id); assert.equal(s.aspect, p.ratio, m.id); assert.equal(s.fallback, null, m.id);
      assert.deepEqual(e.subjects, m.subjects, m.id);
    }
  }
  for (const [id, e] of Object.entries(files).filter(([k]) => k.startsWith('tube-'))) {
    assert.deepEqual(Object.keys(e.files), ['640'], id); assert.equal(e.webp, undefined, id);
    const buf = readFileSync(path.join(ASSETS, 'gen', e.files[640])), m = await sharp(buf).metadata();
    assert.deepEqual([m.width, m.height, m.format], [640, 480, 'heif'], id); assert.ok(buf.length <= 30000, `${id}: ${buf.length} bytes`);
    const { data, info } = await sharp(buf).toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += info.channels * 997) assert.ok(info.channels < 3 || Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) <= 3, `${id} is in black and white`);
  }
});

test('every id in the index is in the slot list', async () => {
  const slots = new Set([...MORE_SLOTS, ...readManifest(path.join(ASSETS, 'plates', 'manifest.json'))].map((e) => e.id));
  assert.ok(slots.size > 0, 'the slot list is readable');
  const plan = new Set((read(path.join(ALLPOL, 'design', 'realism', 'assets.json')).pictures || []).map((p) => p.id));
  const waiting = [];
  for (const id of Object.keys(read(path.join(ASSETS, 'gen', 'index.json')).files)) {
    if (slots.has(id)) continue;
    assert.ok(plan.has(id), `${id} has a picture but is in neither the slot list nor the plan`);
    waiting.push(id);
  }
  if (waiting.length) console.log(`pictures whose slot the plan lists but the slot list has not yet taken: ${waiting.join(', ')}`);
  const r = await check({});
  assert.deepEqual(r.problems, []);
});

test('the nine material tiles are in order beside the five old ones', async () => {
  assert.deepEqual(Object.keys(TILES).sort(), ['film-grain', 'leather-green', 'metal-brass', 'paper-carbon', 'paper-card', 'paper-fine', 'paper-kraft', 'paper-newsprint', 'wood-walnut']);
  const r = await checkTiles();
  assert.deepEqual(r.problems, []);
  assert.ok(r.total <= TILES_MAX_TOTAL, `the nine tiles are ${r.total} bytes together`);
  for (const [id, t] of Object.entries(TILES)) {
    const rec = read(path.join(ASSETS, 'tex', 'items', `${id}.json`));
    assert.equal(rec.licence, 'original to the project'); assert.equal(rec.source, 'tools/tex/textures.py'); assert.equal(rec.tileable, true);
    for (const f of rec.files) {
      const buf = readFileSync(path.join(ASSETS, 'tex', f.file));
      assert.equal(buf.length, f.bytes, `${f.file} is the file the record describes`);
      assert.ok(buf.length <= t.cap, `${f.file} is ${buf.length} bytes, over ${t.cap}`);
      const m = r.measured[f.file];
      assert.equal(m.w, t.px); assert.equal(m.h, t.px);
      assert.ok(!(m.seam > 1.5 && m.seamStep > 1), `${f.file} has a seam where it wraps (${m.seam.toFixed(2)})`);
    }
  }
  for (const id of Object.keys(OLD_TILES)) {
    assert.ok(existsSync(path.join(ASSETS, 'tex', `${id}.webp`)), `the old ${id} tile keeps its file until its last use is removed`);
    assert.equal(read(path.join(ASSETS, 'tex', 'items', `${id}.json`)).source, 'tools/art/grain.mjs');
  }
  const c = await checkFiles(ASSETS, 'tex', { hashed: false });
  assert.deepEqual(c.problems, [], 'every file in assets/tex is the file its record describes');
  console.log(`textures: nine tiles, ${r.total} bytes together (cap ${TILES_MAX_TOTAL}); leather ${r.measured['leather-green.avif'].avg}, brass ${r.measured['metal-brass.avif'].avg}`);
});

test('the tile check catches a picture that does not wrap, a paper that is too strong and a tile over its cap', async () => {
  const w = 512;
  const ramp = Buffer.alloc(w * w);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) ramp[y * w + x] = 150 + Math.round((x / w) * 100);
  const m = await measure(sharp, await sharp(ramp, { raw: { width: w, height: w, channels: 1 } }).png().toBuffer());
  assert.ok(m.seam > 1.5 && m.seamStep > 1, 'a left-to-right ramp has a seam where it wraps');
  const f = faults('paper-fine.avif', TILES['paper-fine'], m, 5000).join('\n');
  assert.match(f, /the edges do not meet/);
  assert.ok(faults('paper-fine.avif', TILES['paper-fine'], m, 5000).length >= 2, 'and it is far too strong for paper');
  const flat = await measure(sharp, await sharp({ create: { width: w, height: w, channels: 3, background: '#fcfcfc' } }).png().toBuffer());
  assert.ok(faults('paper-fine.avif', TILES['paper-fine'], flat, TILES['paper-fine'].cap + 1).some((p) => /bytes/.test(p)), 'a tile over its cap is a fault');
});

test('textures.py makes the same nine masters again, each of which wraps', { skip: PY ? false : NO_PY, timeout: 240000 }, async () => {
  const out = mkdtempSync(path.join(tmpdir(), 'tex-'));
  const r = spawnSync(PY, [path.join(ALLPOL, 'tools/tex/textures.py'), out], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  for (const [id, t] of Object.entries(TILES)) {
    const f = path.join(out, `${id}.png`);
    assert.ok(existsSync(f), `${id}.png`);
    const m = await measure(sharp, readFileSync(f));
    assert.equal(m.w, t.px);
    assert.ok(!(m.seam > 1.5 && m.seamStep > 1), `${id} master has a seam (${m.seam.toFixed(2)})`);
    const shipped = await measure(sharp, readFileSync(path.join(ASSETS, 'tex', `${id}.avif`)));
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(m.mean[i] - shipped.mean[i]) < 2.5, `${id}: the committed tile is this script's output (channel ${i}: ${m.mean[i].toFixed(1)} against ${shipped.mean[i].toFixed(1)})`);
  }
});

test('treat.py: the grade keeps the size and bakes no grain, the file print is a 4:5 one-channel print with a white border, the halftone is one channel at the asked width', { skip: PY ? false : NO_PY, timeout: 240000 }, async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'treat-'));
  const src = path.join(dir, 'src.png');
  // a soft colour picture: sky over ground with a bright window, enough for the curves to act on
  const W = 900, H = 600, px = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3, sky = y < 330, hot = Math.hypot(x - 450, y - 250) < 60;
    px[i] = hot ? 250 : sky ? 90 + y / 6 : 70 + (x % 97) / 3; px[i + 1] = hot ? 245 : sky ? 120 + y / 6 : 60 + (y % 53) / 2; px[i + 2] = hot ? 235 : sky ? 190 : 40;
  }
  await sharp(px, { raw: { width: W, height: H, channels: 3 } }).blur(3).png().toFile(src);
  const T = path.join(ALLPOL, 'tools/art/treat.py');
  const run = (...a) => { const r = spawnSync(PY, ['-I', T, ...a], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout; };

  run('grade', src, path.join(dir, 'g.png'));
  const g = await sharp(path.join(dir, 'g.png')).metadata();
  assert.deepEqual([g.width, g.height, g.channels], [W, H, 3]);
  const gs = await sharp(path.join(dir, 'g.png')).stats();
  assert.ok(gs.channels.every((c) => c.min >= 8), 'film blacks never reach black');
  assert.ok(gs.channels[2].max <= 240, 'highlights are warm: blue never reaches white');
  run('grade', src, path.join(dir, 'g2.png'));
  assert.ok(readFileSync(path.join(dir, 'g.png')).equals(readFileSync(path.join(dir, 'g2.png'))), 'the same picture grades to the same bytes');
  // no grain is baked: a flat patch of sky stays flat
  const patch = await statsOf(sharp(path.join(dir, 'g.png')).extract({ left: 40, top: 150, width: 24, height: 4 }).greyscale());
  assert.ok(patch.channels[0].stdev < 1.5, `grain is a live layer and is not baked (deviation ${patch.channels[0].stdev.toFixed(2)})`);
  // --crop cuts the frame before it is graded; a crop that leaves the frame is refused
  run('grade', src, path.join(dir, 'gc.png'), '--crop', '100,0,640,360');
  const gc = await sharp(path.join(dir, 'gc.png')).metadata();
  assert.deepEqual([gc.width, gc.height], [640, 360], 'the graded file is the crop');
  const out = spawnSync(PY, ['-I', T, 'grade', src, path.join(dir, 'x.png'), '--crop', '400,300,640,360'], { encoding: 'utf8' });
  assert.notEqual(out.status, 0); assert.match(out.stderr, /lies outside/);
  // --balance 0 leaves a blue sky blue: the default pulls the frame's average half-way to grey, which takes blue out of it
  run('grade', src, path.join(dir, 'gb.png'), '--balance', '0');
  const blueOver = async (f) => { const s = await sharp(path.join(dir, f)).extract({ left: 40, top: 60, width: 200, height: 120 }).stats(); return s.channels[2].mean - s.channels[0].mean; };
  const [kept, pulled] = [await blueOver('gb.png'), await blueOver('g.png')];
  assert.ok(kept > pulled + 4, `with --balance 0 the sky keeps its blue (blue over red ${kept.toFixed(1)} against ${pulled.toFixed(1)})`);

  // --patch covers a shape with the picture beside it, --soften blurs an oval, and both leave the rest alone; --burn
  // darkens the foot of the frame and not its head
  const box = async (f, left, top, width, height) => (await sharp(path.join(dir, f)).extract({ left, top, width, height }).greyscale().raw().toBuffer({ resolveWithObject: true })).data;
  const mean = (d) => d.reduce((t, v) => t + v, 0) / d.length;
  run('grade', src, path.join(dir, 'gp.png'), '--patch=-200,0/380,180/520,180/520,320/380,320', '--halation', '0');
  run('grade', src, path.join(dir, 'gn.png'), '--halation', '0');
  const over = async (f) => mean(await box(f, 430, 230, 40, 40)) - mean(await box(f, 230, 230, 40, 40));   // the window against the sky (the levels follow what is in the frame)
  assert.ok(await over('gn.png') > 40 && Math.abs(await over('gp.png')) < 4, `the bright window is covered with the sky beside it (${await over('gp.png')} over it, ${await over('gn.png')} before)`);
  run('grade', src, path.join(dir, 'gs.png'), '--soften', '330,130,240,240,30', '--halation', '0');
  const beside = async (f) => mean(await box(f, 368, 246, 10, 8)) - mean(await box(f, 230, 230, 40, 40));   // just outside the window, against the sky
  assert.ok(await beside('gs.png') > await beside('gn.png') + 10, 'the window has lost its edge: its light runs into the sky');
  run('grade', src, path.join(dir, 'gf.png'), '--burn', '0.1,3', '--halation', '0');
  assert.ok(mean(await box('gf.png', 100, 280, 200, 30)) < mean(await box('gn.png', 100, 280, 200, 30)) - 20, 'the sky darkens on the way down');
  assert.ok(Math.abs(mean(await box('gf.png', 100, 10, 200, 40)) - mean(await box('gn.png', 100, 10, 200, 40))) < 2, 'the head of the frame is left');

  for (const [size, w, h] of [['512x640', 512, 640], ['256x320', 256, 320]]) {
    const out = path.join(dir, `fp-${w}.png`);
    run('fileprint', src, out, '--eyes', '0.5,0.4', '--head', '0.9', '--size', size);
    const m = await sharp(out).metadata();
    assert.deepEqual([m.width, m.height, m.channels], [w, h, 1], 'a file print is 4:5 and one channel');
    const b = Math.round(w * 0.04);
    const edge = await statsOf(sharp(out).extract({ left: 0, top: 0, width: w, height: b - 1 }));
    assert.ok(edge.channels[0].min >= 240 && edge.channels[0].stdev < 0.5, 'a white border of 4 per cent');
    const inner = await statsOf(sharp(out).extract({ left: b + 2, top: b + 2, width: w - 2 * b - 4, height: h - 2 * b - 4 }));
    assert.ok(inner.channels[0].min >= 5 && inner.channels[0].max <= 250, 'a print reaches neither black nor white');
  }
  // --tone face: the skin is as dark in the print as in the picture; the default pulls a dark picture up to the common grey
  const dark = path.join(dir, 'dark.png');
  await sharp({ create: { width: 512, height: 640, channels: 3, background: '#303030' } }).composite([{ input: Buffer.from('<svg width="512" height="640"><rect x="0" y="560" width="512" height="80" fill="#eee"/><rect x="0" y="0" width="512" height="60" fill="#060606"/></svg>') }]).png().toFile(dark);
  const face = async (f) => (await statsOf(sharp(path.join(dir, f)).extract({ left: 200, top: 250, width: 100, height: 100 }))).channels[0].mean;
  run('fileprint', dark, path.join(dir, 'd1.png'), '--eyes', '0.5,0.4', '--head', '1.0');
  run('fileprint', dark, path.join(dir, 'd2.png'), '--eyes', '0.5,0.4', '--head', '1.0', '--tone', 'face');
  assert.ok(await face('d1.png') > 0x30 + 20, 'set by the frame, a dark face prints pale');
  assert.ok(Math.abs(await face('d2.png') - 0x30) <= 8, `set by the face, it stays as dark as it is (${await face('d2.png')})`);
  const bad = spawnSync(PY, ['-I', T, 'fileprint', src, path.join(dir, 'x.png'), '--eyes', '0.5,0.4', '--head', '0.9', '--size', '500x500'], { encoding: 'utf8' });
  assert.notEqual(bad.status, 0); assert.match(bad.stderr, /4:5/);

  for (const w of [716, 600]) {
    const out = path.join(dir, `h-${w}.png`);
    run('halftone', src, out, '--width', String(w));
    const m = await sharp(out).metadata();
    assert.deepEqual([m.width, m.channels], [w, 1], 'a halftone is baked at the asked width, one channel');
    const s = await sharp(out).stats();
    assert.ok(s.channels[0].stdev > 40, 'it is dots, not grey');
    assert.ok(s.channels[0].min >= 15, 'ink is not quite black');
  }
  const up = spawnSync(PY, ['-I', T, 'halftone', src, path.join(dir, 'x.png'), '--width', '1200'], { encoding: 'utf8' });
  assert.notEqual(up.status, 0); assert.match(up.stderr, /not enlarged/);
});

test('commons_import.py reads a licence only as the source states it and refuses the rest (offline self-test)', { skip: spawnSync('python3', ['--version']).status === 0 ? false : 'skipped: no python3 on this machine (see SETUP.md)' }, () => {
  const tool = path.join(ALLPOL, 'tools/art/commons_import.py');
  const r = spawnSync('python3', [tool, '--self-test'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /self-test: \d+ licence cases, 0 wrong/);
  const src = readFileSync(tool, 'utf8');
  assert.match(src, /^UA = 'Mozilla\/5\.0 \(compatible; asset-research\/1\.0\)'$/m, 'the generic User-Agent');
  assert.match(src, /MIN_INTERVAL = max\(7\.0,/, 'never under seven seconds between requests');
  assert.doesNotMatch(src, /allpol|whip|github|@[a-z0-9-]+\.[a-z]{2,}/i, 'nothing in the tool names the project or a contact');
  const inside = spawnSync('python3', [tool, '/dev/null', path.join(ASSETS, 'gen')], { encoding: 'utf8' });
  assert.notEqual(inside.status, 0); assert.match(inside.stderr, /outside the repository/);
});
