// The build-time generator and importer (style bible 10), with mocks only: a local HTTP server stands in for the
// three image providers. Nothing leaves the machine and no real key is used. The request each provider gets holds
// the prompt and the size only, with the generic User-Agent; the key never reaches stdout; import crops and sizes a
// fixture made with sharp; check passes on the committed (empty) manifest and catches the faults it is for.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, existsSync, mkdirSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildRequest, sniff, sizeFor, USER_AGENT } from '../../tools/art/providers.mjs';
import { cropBox, targets, check, idsInCode } from '../../tools/art/import.mjs';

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
/** Run a node script without blocking the event loop (the mock server answers while it runs). */
function run(file, args, env) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [file, ...args], { env: { PATH: process.env.PATH, ...env }, cwd: ALLPOL });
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
      const r = await run(GEN, ['--ids', 'place-commons,wire-scrum', '--provider', provider, '--out', out], { ...base, [keyVar]: KEYS[keyVar] });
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
      assert.deepEqual(files, ['generated.json', 'place-commons.png', 'wire-scrum.png'], `${provider}: saved by sniffed type`);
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
  const r1 = await run(GEN, ['--ids', 'place-commons', '--out', path.join(ALLPOL, 'assets/gen')], { OPENAI_API_KEY: KEYS.OPENAI_API_KEY, OPENAI_BASE_URL: 'http://127.0.0.1:9' });
  assert.notEqual(r1.code, 0); assert.match(r1.err, /outside the repository/);
  const r2 = await run(GEN, ['--ids', 'place-commons', '--out', mkdtempSync(path.join(tmpdir(), 'artgen-'))], {});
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

test('import crops to the slot, writes two WebP widths under budget, never upscales, and leaves the entry unreviewed', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'artimp-'));
  const assets = path.join(dir, 'assets'); mkdirSync(path.join(assets, 'plates'), { recursive: true });
  cpSync(path.join(ALLPOL, 'assets/plates/manifest.json'), path.join(assets, 'plates/manifest.json'));
  const src = path.join(dir, 'in'); mkdirSync(src);
  // a 2400×1600 plate for a 4:1 slot, a 1000×700 wire for a 3:2 slot (smaller than 1200: never upscaled), an ink
  // soft noise (a small noise field blown up), as a painted picture compresses
  const noise = async (w, h) => sharp(await sharp({ create: { width: Math.ceil(w / 40), height: Math.ceil(h / 40), channels: 3, noise: { type: 'gaussian', mean: 128, sigma: 40 } } }).png().toBuffer()).resize(w, h);
  await (await noise(2400, 1600)).png().toFile(path.join(src, 'place-commons.png'));
  await (await noise(1000, 700)).jpeg().toFile(path.join(src, 'wire-scrum.jpg'));
  await sharp({ create: { width: 1800, height: 1200, channels: 3, background: '#FFFFFF' } }).png().toFile(path.join(src, 'toon-snowbank.png'));
  writeFileSync(path.join(src, 'not-a-slot.png'), await (await noise(10, 10)).png().toBuffer());
  const r = await run(IMP, [src, '--assets', assets, '--tool', 'test'], {});
  assert.equal(r.code, 0, r.err);
  const list = JSON.parse(readFileSync(path.join(assets, 'plates/manifest.json'), 'utf8'));
  const e = list.find((x) => x.id === 'place-commons');
  assert.equal(e.file, 'gen/place-commons-1600.webp'); assert.equal(e.file2, 'gen/place-commons-800.webp');
  assert.equal(e.w, 1600); assert.equal(e.h, 400);
  assert.equal(e.reviewed, false); assert.equal(e.tool, 'test');
  assert.match(e.avg, /^#[0-9a-f]{6}$/); assert.match(e.promptHash, /^[0-9a-f]{64}$/); assert.match(e.made, /^\d{4}-\d\d-\d\d$/);
  for (const [f, w, h] of [['place-commons-1600.webp', 1600, 400], ['place-commons-800.webp', 800, 200]]) {
    const m = await sharp(path.join(assets, 'gen', f)).metadata();
    assert.equal(m.format, 'webp'); assert.equal(m.width, w); assert.equal(m.height, h);
  }
  const ws = list.find((x) => x.id === 'wire-scrum');
  assert.equal(ws.w, 1000, 'a smaller source is not upscaled');
  const wm = await sharp(path.join(assets, ws.file)).stats();
  assert.ok(wm.isOpaque);
  assert.ok(readFileSync(path.join(assets, ws.file)).length <= targets('wire', '3:2')[0][1]);
  assert.ok(existsSync(path.join(assets, 'gen/toon-snowbank-1200.webp')));
  assert.ok(!existsSync(path.join(assets, 'gen/not-a-slot-1600.webp')));
  // check: unreviewed files and slots no code shows are caught; flip reviewed and point the code scan at a file that asks for them
  const c1 = check({ assets, manifest: path.join(assets, 'plates/manifest.json'), code: ALLPOL });
  assert.ok(c1.problems.some((p) => /place-commons: has a file but is not reviewed/.test(p)));
  const code = path.join(dir, 'code'); mkdirSync(code);
  writeFileSync(path.join(code, 'x.js'), "plate('place-commons'); const MY_PLATES = ['wire-scrum', 'toon-snowbank']; plate('no-such-slot');");
  for (const x of list) if (x.file) x.reviewed = true;
  writeFileSync(path.join(assets, 'plates/manifest.json'), JSON.stringify(list));
  const c2 = check({ assets, manifest: path.join(assets, 'plates/manifest.json'), code });
  assert.deepEqual(c2.problems, ['code asks for a slot that is not in the manifest: no-such-slot']);
});

test('crop boxes follow the focal point and stay inside the picture', () => {
  assert.deepEqual(cropBox(2000, 1000, 2, [0.5, 0.5]), { left: 0, top: 0, width: 2000, height: 1000 });
  assert.deepEqual(cropBox(1500, 1000, 2, [0.5, 0]), { left: 0, top: 0, width: 1500, height: 750 });
  assert.deepEqual(cropBox(1500, 1000, 2, [0.5, 1]), { left: 0, top: 250, width: 1500, height: 750 });
  assert.deepEqual(cropBox(1500, 1000, 0.8, [0.9, 0.5]), { left: 700, top: 0, width: 800, height: 1000 });
  assert.deepEqual(targets('plate', '4:5'), [[1200, 150 * 1024], [640, 50 * 1024]]);
});

test('check passes on the committed manifest, and every slot id the code asks for is listed', () => {
  const r = spawnSync(process.execPath, [IMP, 'check'], { cwd: ALLPOL, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /the picture library is in order/);
  const ids = new Set(JSON.parse(readFileSync(path.join(ALLPOL, 'assets/plates/manifest.json'), 'utf8')).map((e) => e.id));
  for (const id of idsInCode(ALLPOL)) assert.ok(ids.has(id), id);
});
