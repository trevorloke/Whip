// The build-time generator and importer (style bible 10), with mocks only: a local HTTP server stands in for the
// three image providers. Nothing leaves the machine and no real key is used. The request each provider gets holds
// the prompt and the size only, with the generic User-Agent; the key never reaches stdout. The importer (style bible
// 2, section 6) crops and sizes a fixture made with sharp, names each file by the hash of its bytes, writes the record
// and the index, and its check passes on the committed library and catches the faults it is for.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, existsSync, mkdirSync, cpSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildRequest, sniff, sizeFor, USER_AGENT } from '../../tools/art/providers.mjs';
import { cropBox, cutBox, planFor, hash8, check, idsInCode, readManifest } from '../../tools/art/import.mjs';

const require = createRequire(new URL('../../../package.json', import.meta.url));
const sharp = require('sharp');
const ALLPOL = fileURLToPath(new URL('../../', import.meta.url));
const GEN = path.join(ALLPOL, 'tools/art/generate.mjs');
const IMP = path.join(ALLPOL, 'tools/art/import.mjs');
const prompts = JSON.parse(readFileSync(path.join(ALLPOL, 'tools/art/prompts.json'), 'utf8'));
const KEYS = { GEMINI_API_KEY: 'test-gemini-0000-not-a-key', OPENAI_API_KEY: 'test-openai-1111-not-a-key', XAI_API_KEY: 'test-xai-2222-not-a-key' };

async function mockProviders(png) {
  const seen = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      seen.push({ method: req.method, url: req.url, headers: req.headers, body: JSON.parse(body || 'null') });
      const b64 = png.toString('base64');
      res.writeHead(200, { 'content-type': 'application/json' });
      if (req.url.includes(':generateContent')) res.end(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: b64 } }] } }] }));
      else res.end(JSON.stringify({ data: [{ b64_json: b64 }] }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { seen, url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) };
}
/** Run a node script without blocking the event loop (the mock server answers while it runs). ART_EFFORT: the encoder's quickest setting. */
function run(file, args, env) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [file, ...args], { env: { PATH: process.env.PATH, ART_EFFORT: '0', ...env }, cwd: ALLPOL });
    let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
    p.on('close', (code) => resolve({ code, out, err }));
  });
}

test('each provider gets the prompt and the size only, with the generic User-Agent and no key in stdout', async () => {
  const png = await sharp({ create: { width: 64, height: 32, channels: 3, background: '#9DB7DE' } }).png().toBuffer();
  const mock = await mockProviders(png);
  try {
    for (const [provider, keyVar] of [['gemini', 'GEMINI_API_KEY'], ['openai', 'OPENAI_API_KEY'], ['xai', 'XAI_API_KEY']]) {
      const out = mkdtempSync(path.join(tmpdir(), 'artgen-'));
      const base = { GEMINI_BASE_URL: mock.url, OPENAI_BASE_URL: mock.url, XAI_BASE_URL: mock.url };
      const n0 = mock.seen.length;
      const r = await run(GEN, ['--ids', 'room-council-chamber,wire-scrum', '--provider', provider, '--out', out], { ...base, [keyVar]: KEYS[keyVar] });
      assert.equal(r.code, 0, r.err);
      for (const k of Object.values(KEYS)) { assert.ok(!r.out.includes(k) && !r.err.includes(k), `${provider}: no key in the output`); }
      const reqs = mock.seen.slice(n0);
      assert.equal(reqs.length, 2, `${provider}: two requests`);
      for (const q of reqs) {
        assert.equal(q.method, 'POST');
        assert.equal(q.headers['user-agent'], USER_AGENT);
        for (const h of ['origin', 'referer', 'cookie']) assert.equal(q.headers[h], undefined, `${provider}: no ${h}`);
        const sent = JSON.stringify(q.body);
        assert.doesNotMatch(sent + JSON.stringify(q.headers) + q.url, /allpol|whip|github|claude/i, `${provider}: nothing names the project`);
        const job = prompts.find((p) => sent.includes(JSON.stringify(p.prompt).slice(1, -1)));
        assert.ok(job, `${provider}: the body carries a prompt from prompts.json verbatim`);
        const expect = buildRequest(provider, job, { key: KEYS[keyVar], base: mock.url });
        assert.deepEqual(q.body, expect.body, `${provider}: the body is the prompt and the size only`);
        assert.equal(q.url, new URL(expect.url).pathname);
        if (provider === 'gemini') assert.equal(q.headers['x-goog-api-key'], KEYS[keyVar]);
        else assert.equal(q.headers.authorization, `Bearer ${KEYS[keyVar]}`);
      }
      const files = readdirSync(out).sort();
      assert.deepEqual(files, ['generated.json', 'room-council-chamber.png', 'wire-scrum.png'], `${provider}: saved by sniffed type`);
      const meta = JSON.parse(readFileSync(path.join(out, 'generated.json'), 'utf8'));
      assert.ok(!JSON.stringify(meta).includes(KEYS[keyVar]));
    }
    // the body keys per provider, exactly
    const job = prompts[0];
    assert.deepEqual(Object.keys(buildRequest('openai', job, { key: 'k' }).body).sort(), ['model', 'n', 'output_format', 'prompt', 'size']);
    assert.deepEqual(Object.keys(buildRequest('xai', job, { key: 'k' }).body).sort(), ['aspect_ratio', 'model', 'n', 'prompt', 'response_format']);
    assert.deepEqual(Object.keys(buildRequest('gemini', job, { key: 'k' }).body).sort(), ['contents', 'generationConfig']);
  } finally { await mock.close(); }
});

test('the generator refuses to write into the repository, needs a key, and a dry run sends nothing', async () => {
  const r1 = await run(GEN, ['--ids', 'room-council-chamber', '--out', path.join(ALLPOL, 'assets/gen')], { OPENAI_API_KEY: KEYS.OPENAI_API_KEY, OPENAI_BASE_URL: 'http://127.0.0.1:9' });
  assert.notEqual(r1.code, 0); assert.match(r1.err, /outside the repository/);
  const r2 = await run(GEN, ['--ids', 'room-council-chamber', '--out', mkdtempSync(path.join(tmpdir(), 'artgen-'))], {});
  assert.notEqual(r2.code, 0); assert.match(r2.err, /no key/);
  const r3 = await run(GEN, ['--family', 'ink', '--dry-run'], { XAI_API_KEY: KEYS.XAI_API_KEY, XAI_BASE_URL: 'http://127.0.0.1:9' });
  assert.equal(r3.code, 0, r3.err);
  assert.match(r3.out, /7 pictures, provider xai \(dry run\)/);
  assert.ok(!r3.out.includes(KEYS.XAI_API_KEY));
  assert.equal(sniff(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13, 0])).ext, 'png');
  assert.equal(sniff(new TextEncoder().encode('<html>not an image</html>')), null);
  assert.equal(sizeFor('openai', '4:5'), '1024x1536');
  assert.equal(sizeFor('gemini', '2:1'), '16:9');
});

const noise = async (w, h) => sharp(await sharp({ create: { width: Math.ceil(w / 40), height: Math.ceil(h / 40), channels: 3, noise: { type: 'gaussian', mean: 128, sigma: 40 } } }).png().toBuffer()).resize(w, h);
const OURS = ['--licence', 'original to the project', '--source', 'tests/art/artgen.test.mjs', '--changes', 'A test fixture.'];
function scratch() {
  const dir = mkdtempSync(path.join(tmpdir(), 'artimp-'));
  const assets = path.join(dir, 'assets'); mkdirSync(path.join(assets, 'plates'), { recursive: true });
  cpSync(path.join(ALLPOL, 'assets/plates/manifest.json'), path.join(assets, 'plates/manifest.json'));
  return { dir, assets };
}

test('import crops to the slot, names each file by the hash of its bytes, keeps every cap, never upscales, and writes the record and the index', async () => {
  const { dir, assets } = scratch();
  const src = path.join(dir, 'plate.png');
  await (await noise(2400, 1600)).png().toFile(src);
  const r = await run(IMP, [src, '--id', 'place-commons', '--assets', assets, '--plan', path.join(dir, 'no-plan.json'), '--aspect', '16:9', '--widths', '1920,1280,640', '--caps', '140000,70000,24000', '--webp', '1280',
    '--focal', '0.5,0.25', '--tall-focal', '0.25,0.5', '--tall-size', '780x975', '--tall-cap', '60000', '--season', 'summer', '--hour', 'day', '--reviewed-by', 'A. Reader', ...OURS], {});
  assert.equal(r.code, 0, r.err + r.out);
  const rec = JSON.parse(readFileSync(path.join(assets, 'gen/items/place-commons.json'), 'utf8'));
  assert.deepEqual(rec.files.map((f) => [f.type, f.w, f.h, f.crop || '']), [['avif', 1920, 1080, ''], ['avif', 1280, 720, ''], ['avif', 640, 360, ''], ['webp', 1280, 720, ''], ['avif', 780, 975, 'tall']]);
  for (const f of rec.files) {
    const buf = readFileSync(path.join(assets, 'gen', f.file));
    assert.match(f.file, /^place-commons-\d+(x\d+)?\.[0-9a-f]{8}\.(avif|webp)$/);
    assert.ok(f.file.includes(`.${hash8(buf)}.`), `${f.file} carries the hash of its bytes`);
    assert.equal(buf.length, f.bytes); assert.ok(buf.length <= f.cap, `${f.file} is under its cap`);
    const m = await sharp(buf).metadata();
    assert.equal(m.width, f.w); assert.equal(m.height, f.h);
  }
  assert.equal(rec.files[3].cap, 112000, 'the WebP fallback may weigh 1.6 times the AVIF at its width');
  assert.equal(rec.w, 1920); assert.equal(rec.h, 1080);
  assert.deepEqual(rec.focal, [0.5, 0.296], 'the focal point is recorded as a place in the finished picture');
  assert.deepEqual(rec.tall.focal, [0.469, 0.5], 'the phone crop is pushed to the edge and the focal point keeps its true place in it');
  assert.match(rec.avg, /^#[0-9a-f]{6}$/); assert.match(rec.made, /^\d{4}-\d\d-\d\d$/);
  assert.equal(rec.licence, 'original to the project'); assert.equal(rec.author, 'AllPol project'); assert.equal(rec.reviewed, true);
  assert.match(rec.changes, /^A test fixture\. Cropped to 16:9 \(2400x1350 at 0,0\); a second 780x975 crop for phones; resized to 1920 and 1280 and 640 px wide and encoded as AVIF and WebP\.$/);
  const index = JSON.parse(readFileSync(path.join(assets, 'gen/index.json'), 'utf8'));
  assert.equal(index.v, 1);
  const e = index.files['place-commons'];
  assert.deepEqual(Object.keys(e.files), ['640', '1280', '1920']);
  assert.equal(e.files['1920'], rec.files[0].file); assert.equal(e.webp['1280'], rec.files[3].file); assert.equal(e.tall.files['780'], rec.files[4].file);
  assert.equal(e.season, 'summer'); assert.equal(e.hour, 'day'); assert.equal(e.credit.licence, 'original to the project');

  // the same picture again changes no name; a different picture replaces every file and leaves no stray one behind
  const before = readdirSync(path.join(assets, 'gen')).sort();
  const again = await run(IMP, [src, '--id', 'place-commons', '--assets', assets, '--plan', path.join(dir, 'no-plan.json'), '--aspect', '16:9', '--widths', '1920,1280,640', '--caps', '140000,70000,24000', '--webp', '1280',
    '--focal', '0.5,0.25', '--tall-focal', '0.25,0.5', '--tall-size', '780x975', '--tall-cap', '60000', '--reviewed-by', 'A. Reader', ...OURS], {});
  assert.equal(again.code, 0, again.err);
  assert.deepEqual(readdirSync(path.join(assets, 'gen')).sort(), before, 'the same bytes get the same names');
  const small = path.join(dir, 'small.jpg');
  await (await noise(1000, 700)).jpeg().toFile(small);
  const r2 = await run(IMP, [small, '--id', 'place-commons', '--assets', assets, '--plan', path.join(dir, 'no-plan.json'), '--aspect', '16:9', '--widths', '1920,1280,640', '--webp', '1280', '--reviewed-by', 'A. Reader', ...OURS], {});
  assert.equal(r2.code, 0, r2.err);
  assert.match(r2.out, /no 1920 px file is made \(nothing is upscaled\)/);
  const rec2 = JSON.parse(readFileSync(path.join(assets, 'gen/items/place-commons.json'), 'utf8'));
  assert.deepEqual(rec2.files.map((f) => [f.type, f.w]), [['avif', 640], ['webp', 640]], 'a 1000 px source fills only the 640 px file');
  assert.deepEqual(readdirSync(path.join(assets, 'gen')).filter((n) => /^place-commons/.test(n)).sort(), rec2.files.map((f) => f.file).sort(), 'the replaced files are gone');

  // check: in order as it stands; then each fault it is for
  const args = { assets, manifest: path.join(assets, 'plates/manifest.json'), code: path.join(dir, 'nocode') };
  mkdirSync(args.code);
  assert.deepEqual((await check(args)).problems, []);
  writeFileSync(path.join(args.code, 'x.js'), "plate('place-commons'); const MY_PLATES = ['wire-scrum', 'toon-snowbank']; plate('no-such-slot');");
  assert.deepEqual((await check(args)).problems, ['code asks for a slot that is not in the manifest: no-such-slot']);
  writeFileSync(path.join(args.code, 'x.js'), '');
  const f0 = path.join(assets, 'gen', rec2.files[0].file);
  appendFileSync(f0, 'x');
  const c3 = (await check(args)).problems.join('\n');
  assert.match(c3, /does not carry the hash of its own bytes/); assert.match(c3, /bytes, the record says/);
  writeFileSync(path.join(assets, 'gen', 'stray-640.00000000.avif'), 'not a picture');
  assert.match((await check(args)).problems.join('\n'), /gen\/stray-640\.00000000\.avif: no record lists this file/);
});

test('import refuses a licence that is not one of the six, an unknown slot shape, and a picture that cannot meet its cap; an unreviewed picture stays out of the index', async () => {
  const { dir, assets } = scratch();
  const src = path.join(dir, 'p.png');
  await (await noise(1400, 900)).png().toFile(src);
  const base = [src, '--assets', assets, '--plan', path.join(dir, 'no-plan.json'), '--aspect', '3:2', '--widths', '1200,600', '--webp', 'none'];
  const bad = await run(IMP, [...base, '--id', 'wire-scrum', '--licence', 'CC BY-NC 2.0', '--author', 'Someone', '--source', 'https://example.org/p', '--changes', 'None'], {});
  assert.notEqual(bad.code, 0); assert.match(bad.err, /is not one of the six values/);
  const noOurs = await run(IMP, [...base, '--id', 'wire-scrum', '--licence', 'CC BY-SA 3.0', '--source', 'https://example.org/p', '--changes', 'None'], {});
  assert.notEqual(noOurs.code, 0); assert.match(noOurs.err, /no author/); assert.match(noOurs.err, /no licence_url/);
  const shape = await run(IMP, [src, '--assets', assets, '--id', 'not-a-slot', '--plan', path.join(dir, 'no-plan.json'), ...OURS], {});
  assert.notEqual(shape.code, 0); assert.match(shape.err, /no shape known for this slot/);
  const sharpNoise = path.join(dir, 'n.png');
  await sharp({ create: { width: 1400, height: 900, channels: 3, noise: { type: 'gaussian', mean: 128, sigma: 60 } } }).png().toFile(sharpNoise);
  const cap = await run(IMP, [sharpNoise, '--assets', assets, '--plan', path.join(dir, 'no-plan.json'), '--id', 'wire-scrum', '--aspect', '3:2', '--widths', '1200', '--caps', '3000', '--webp', 'none', ...OURS], {});
  assert.notEqual(cap.code, 0); assert.match(cap.err, /cannot be brought under 3000 bytes/);
  assert.ok(!existsSync(path.join(assets, 'gen', 'items', 'wire-scrum.json')), 'a refused picture writes nothing');

  // share-alike: our file is offered under the same licence, whatever was asked; with nobody named it is not reviewed
  const sa = await run(IMP, [...base, '--id', 'wire-scrum', '--licence', 'CC BY-SA 3.0', '--licence-url', 'https://creativecommons.org/licenses/by-sa/3.0', '--licence-of-our-file', 'CC BY 4.0',
    '--author', 'A. Photographer', '--source', 'https://example.org/p', '--changes', 'Graded.'], {});
  assert.equal(sa.code, 0, sa.err);
  const rec = JSON.parse(readFileSync(path.join(assets, 'gen/items/wire-scrum.json'), 'utf8'));
  assert.equal(rec.licence, 'CC BY-SA'); assert.equal(rec.licence_name, 'CC BY-SA 3.0'); assert.equal(rec.licence_of_our_file, 'CC BY-SA 3.0'); assert.equal(rec.how, 'archival');
  assert.equal(rec.reviewed, false);
  assert.deepEqual(JSON.parse(readFileSync(path.join(assets, 'gen/index.json'), 'utf8')).files, {}, 'an unreviewed picture is not in the index');
  const code = path.join(dir, 'code'); mkdirSync(code);
  const c = await check({ assets, manifest: path.join(assets, 'plates/manifest.json'), code });
  assert.ok(c.problems.some((p) => /wire-scrum: has files but is not reviewed/.test(p)), c.problems.join('\n'));

  // a baked picture is never resized: --exact takes it at its own size, one channel, and refuses a width the slot does not list
  const baked = path.join(dir, 'cut-1200.png');
  await (await noise(1200, 800)).greyscale().png().toFile(baked);
  const ex = await run(IMP, [baked, '--assets', assets, '--plan', path.join(dir, 'no-plan.json'), '--id', 'wire-budget', '--aspect', '3:2', '--widths', '1200,716', '--exact', '--grey', '--webp', 'none', '--reviewed-by', 'A. Reader', ...OURS], {});
  assert.equal(ex.code, 0, ex.err);
  const cut = JSON.parse(readFileSync(path.join(assets, 'gen/items/wire-budget.json'), 'utf8'));
  assert.deepEqual(cut.files.map((f) => [f.w, f.h]), [[1200, 800]]);
  assert.equal((await sharp(path.join(assets, 'gen', cut.files[0].file)).metadata()).width, 1200);
  assert.match(cut.changes, /encoded as AVIF at its baked size/);
  const wrong = path.join(dir, 'cut-900.png');
  await (await noise(900, 600)).png().toFile(wrong);
  const ex2 = await run(IMP, [wrong, '--assets', assets, '--plan', path.join(dir, 'no-plan.json'), '--id', 'wire-budget', '--aspect', '3:2', '--widths', '1200,716', '--exact', '--webp', 'none', ...OURS], {});
  assert.notEqual(ex2.code, 0); assert.match(ex2.err, /a baked picture is never resized/);
});

test('crop boxes follow the focal point and stay inside the picture', () => {
  assert.deepEqual(cropBox(2000, 1000, 2, [0.5, 0.5]), { left: 0, top: 0, width: 2000, height: 1000 });
  assert.deepEqual(cropBox(1500, 1000, 2, [0.5, 0]), { left: 0, top: 0, width: 1500, height: 750 });
  assert.deepEqual(cropBox(1500, 1000, 2, [0.5, 1]), { left: 0, top: 250, width: 1500, height: 750 });
  assert.deepEqual(cropBox(1500, 1000, 0.8, [0.9, 0.5]), { left: 700, top: 0, width: 800, height: 1000 });
  // a crop given in pixels or in fractions, trimmed to the shape round the focal point; the focal point's place inside it
  assert.deepEqual(cutBox(2000, 1000, 1, [0, 0, 1000, 1000], null), { box: { left: 0, top: 0, width: 1000, height: 1000 }, focal: [0.5, 0.5] });
  assert.deepEqual(cutBox(2000, 1000, 1, [0.5, 0, 0.5, 1], null).box, { left: 1000, top: 0, width: 1000, height: 1000 });
  assert.deepEqual(cutBox(2000, 1000, 1, null, [0.9, 0.5]), { box: { left: 1000, top: 0, width: 1000, height: 1000 }, focal: [0.8, 0.5] });
  assert.throws(() => cutBox(100, 100, 1, [200, 0, 50, 50], null), /outside the picture/);
});

test('the importer reads each slot\'s sizes and caps from the plan', () => {
  const stage = planFor('hill-summer');
  assert.ok(stage, 'the plan lists hill-summer');
  assert.equal(stage.aspect, '16:9'); assert.deepEqual(stage.widths, [1920, 1280, 640]);
  assert.deepEqual([stage.caps[1920], stage.caps[1280], stage.caps[640]], [140000, 70000, 24000]);
  assert.deepEqual([stage.tall.w, stage.tall.h, stage.tall.cap], [780, 975, 60000]);
  assert.equal(stage.webp, 1280);
  assert.equal(planFor('no-such-picture'), null);
});

test('check passes on the committed library, and every slot id the code asks for is listed', () => {
  const r = spawnSync(process.execPath, [IMP, 'check'], { cwd: ALLPOL, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /the picture library is in order/);
  const ids = new Set(readManifest(path.join(ALLPOL, 'assets/plates/manifest.json')).map((e) => e.id));
  assert.ok(ids.size > 0);
  for (const id of idsInCode(ALLPOL)) assert.ok(ids.has(id), id);
});
