// Measuring the first load (style bible 2, section 13): the title, cold cache, no gesture. Used by
// tests/ui/budget.test.mjs. firstLoad(browser, url) opens the game in a new browser context, waits until the title
// is drawn, the world's data is in and the network is quiet, and returns what was asked of the game's own host.
// Fonts come from Google Fonts and are listed apart: every other byte is served by the game's own host.

/* istanbul ignore next: runs in the browser before any script of the page */
function countAudioContexts() {
  globalThis.__audioContexts = 0;
  for (const k of ['AudioContext', 'webkitAudioContext']) {
    const Real = globalThis[k];
    if (!Real) continue;
    globalThis[k] = class extends Real { constructor(...a) { super(...a); globalThis.__audioContexts++; } };
  }
}

const RASTER = /\.(png|jpe?g|webp|avif|gif)$/i;
const AUDIO = /\.(mp3|m4a|aac|ogg|opus|wav|webm)$/i;

/**
 * firstLoad(browser, url, { viewport, storage }) → { page, context, requests, bytes, raster, rasterFiles, audio,
 * audioFiles, audioCode, failed, errors, foreign, files }. The page is left open for the caller (close the context).
 * requests and bytes count GETs answered by the game's own host; bytes are uncompressed bodies.
 */
export async function firstLoad(browser, url, { viewport = { width: 1280, height: 800 }, storage = null } = {}) {
  const context = await browser.newContext({ viewport });
  await context.addInitScript(countAudioContexts);
  if (storage) await context.addInitScript((kv) => { for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v); }, storage);
  const page = await context.newPage();
  const base = new URL('.', url).href;
  const own = (u) => u.startsWith(base);
  const files = [];
  const failed = [];
  const errors = [];
  const foreign = new Set();
  const pending = [];
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console error: ${m.text()}`); });
  page.on('requestfailed', (r) => { if (own(r.url())) failed.push(`${r.url().slice(base.length)} (${r.failure()?.errorText})`); });
  page.on('response', (r) => {
    const u = r.url();
    if (!own(u)) { if (/^https?:/.test(u)) foreign.add(new URL(u).host); return; }
    if (r.status() >= 400) failed.push(`${u.slice(base.length)} answered ${r.status()}`);
    pending.push(r.body().then((b) => files.push({ path: u.slice(base.length).split('?')[0], bytes: b.length, type: r.headers()['content-type'] || '' }), () => files.push({ path: u.slice(base.length).split('?')[0], bytes: 0, type: '' })));
  });
  await page.goto(url);
  await page.waitForSelector('.ui-title');
  // the world's data loads behind the title: it is part of the first load
  await page.waitForFunction(() => !!globalThis.__ALLPOL__?.world, null, { timeout: 30000 });
  await page.waitForLoadState('networkidle');
  await Promise.all(pending);
  const sum = (list) => list.reduce((a, f) => a + f.bytes, 0);
  const raster = files.filter((f) => RASTER.test(f.path) || /^image\/(png|jpeg|webp|avif|gif)/.test(f.type));
  const audio = files.filter((f) => AUDIO.test(f.path) || /^audio\//.test(f.type) || f.path.startsWith('assets/audio/'));
  const audioCode = files.filter((f) => f.path.startsWith('ui/audio/'));
  return {
    page, context, files,
    requests: files.length, bytes: sum(files),
    raster: sum(raster), rasterFiles: raster.map((f) => f.path),
    audio: sum(audio), audioFiles: audio.map((f) => f.path), audioCode: audioCode.map((f) => f.path),
    failed, errors, foreign: [...foreign].sort(),
    audioContexts: () => page.evaluate(() => globalThis.__audioContexts),
  };
}
