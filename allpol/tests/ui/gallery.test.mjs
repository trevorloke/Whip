// The art gallery in a real browser (ARCH §13.3): art/gallery.html at 390 and 1280 px, no console errors,
// no requests beyond Google Fonts, no horizontal scroll; screenshots into tests/ui/shots/gallery/ (gitignored).
// Part of npm run test:ui. Run alone: node --test tests/ui/gallery.test.mjs   (needs Playwright; set PLAYWRIGHT_PATH if it is not resolvable)
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(ROOT, 'tests/ui/shots/gallery');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.md': 'text/plain' };

async function loadPlaywright() {
  const tries = [process.env.PLAYWRIGHT_PATH, 'playwright', '/opt/node-tools/node_modules/playwright'].filter(Boolean);
  for (const t of tries) {
    try { return createRequire(import.meta.url)(t); } catch { /* next */ }
  }
  return null;
}

function serve() {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/allpol\//, '/');
    const file = path.join(ROOT, path.normalize(url));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server)));
}

const pw = await loadPlaywright();

test('the gallery renders cleanly at 390 and 1280 px', { skip: !pw && 'Playwright not available', timeout: 180000 }, async () => {
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}/allpol/art/gallery.html`;
  const browser = await pw.chromium.launch();
  fs.mkdirSync(SHOTS, { recursive: true });
  try {
    for (const [w, h] of [[390, 844], [1280, 900]]) {
      for (const q of ['', '?day=1&divide=done']) {
        const page = await browser.newPage({ viewport: { width: w, height: h } });
        const errors = [];
        const external = [];
        page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
        page.on('pageerror', (e) => errors.push(String(e)));
        page.on('request', (r) => {
          const u = new URL(r.url());
          if (u.hostname !== '127.0.0.1' && !/^(fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(u.hostname) && u.protocol !== 'data:') external.push(r.url());
        });
        // Google Fonts are allowed but not needed for the test; don't wait on the network for them
        await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.fulfill({ status: 200, body: '' }));
        await page.goto(base + q, { waitUntil: 'load' });
        await page.waitForSelector('#emblems');
        await page.waitForTimeout(600);
        const m = await page.evaluate(() => ({
          sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
          sections: document.querySelectorAll('section[id]').length,
          seats: document.querySelectorAll('.ap-chamber .ap-seat').length,
          provs: new Set([...document.querySelectorAll('.ap-map [data-prov]')].map((e) => e.getAttribute('data-prov'))).size,
          dupIds: (() => { const seen = new Set(), dup = new Set(); document.querySelectorAll('svg defs [id], svg filter[id], svg pattern[id], svg linearGradient[id], svg radialGradient[id]').forEach((e) => { if (seen.has(e.id)) dup.add(e.id); seen.add(e.id); }); return [...dup].slice(0, 5); })(),
          broken: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.getAttribute('src')),
        }));
        const tag = `${w}${q ? '-day' : ''}`;
        await page.screenshot({ path: path.join(SHOTS, `gallery-${tag}.png`), fullPage: true });
        await page.close();
        assert.deepEqual(errors, [], `console errors at ${tag}`);
        assert.deepEqual(external, [], `external requests at ${tag}`);
        assert.ok(m.sw <= m.cw, `horizontal scroll at ${tag}: ${m.sw} > ${m.cw}`);
        assert.ok(m.sections >= 12, `sections ${m.sections}`);
        assert.ok(m.seats >= 282, `chamber seats ${m.seats}`);
        assert.equal(m.provs, 12);
        assert.deepEqual(m.broken, [], `broken images at ${tag}`);
        assert.deepEqual(m.dupIds, [], `duplicate SVG paint-server ids at ${tag} (a hidden copy would blank the visible one)`);
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
});
