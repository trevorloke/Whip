// Browser test of the unlinked smoke page (allpol/smoke/) against `wrangler pages dev`
// and the local Anthropic mock: session, GM ink, one judged release, desk mode on a
// refusal, an invalid answer and an exhausted budget, a 390px-wide layout and no
// console errors. Run from the repo root: `npm run test:page`.
// Needs Playwright and a Chromium or Chrome. It uses the `playwright` package if it
// can be imported, else a global install (`npm root -g`); the browser is Playwright's
// own Chromium if installed, else Chrome (PLAYWRIGHT_CHROME or /usr/bin/google-chrome).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, execSync } from "node:child_process";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { startMockAnthropic } from "./mock-anthropic.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 8794;
const BASE = `http://127.0.0.1:${PORT}`;
const SHOTS = process.env.SMOKE_SHOTS || ""; // a directory for screenshots, if wanted

let mock, server, browser, persist, chromium;

async function loadPlaywright() {
  try {
    return (await import("playwright")).chromium;
  } catch {
    const root = execSync("npm root -g", { encoding: "utf8" }).trim();
    const entry = path.join(root, "playwright", "index.mjs");
    if (!existsSync(entry)) return null;
    return (await import(pathToFileURL(entry).href)).chromium;
  }
}

async function launch() {
  const args = ["--no-proxy-server"];
  try {
    return await chromium.launch({ args });
  } catch {
    const exe = process.env.PLAYWRIGHT_CHROME || "/usr/bin/google-chrome";
    return chromium.launch({ executablePath: exe, args });
  }
}

before(async () => {
  chromium = await loadPlaywright();
  if (!chromium) return;
  mock = await startMockAnthropic();
  persist = mkdtempSync(path.join(tmpdir(), "allpol-page-"));
  const bindings = {
    ANTHROPIC_API_KEY: "fake-anthropic-key-for-page-tests",
    TOKEN_SECRET: "page-test-token-secret-0123456789abcdef0123",
    ANTHROPIC_BASE_URL: mock.url,
    ALLOW_LOCALHOST: "true", // the page is served from http://127.0.0.1 here
    NEW_PLAYER_DAILY_USD: "10.00", // production values (wrangler.toml)
    NEW_PLAYER_DAYS: "3",
    GLOBAL_NEW_DAILY_USD: "100.00",
    GLOBAL_DAILY_USD: "100.00",
    SESSIONS_PER_IP_DAILY: "1000",
    HEARTBEAT_SECONDS: "1",
    LOCK_VERIFY_MS: "30",
  };
  const args = ["wrangler", "pages", "dev", ".", "--port", String(PORT), "--inspector-port", String(PORT + 1000), "--ip", "127.0.0.1", "--persist-to", persist];
  for (const [k, v] of Object.entries(bindings)) args.push("--binding", `${k}=${v}`);
  const env = { ...process.env, NO_PROXY: "127.0.0.1,localhost", no_proxy: "127.0.0.1,localhost", WRANGLER_SEND_METRICS: "false" };
  let log = "";
  server = spawn("npx", args, { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"], detached: true });
  server.stdout.on("data", (d) => (log += d));
  server.stderr.on("data", (d) => (log += d));
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(`${BASE}/allpol/api/v1/health`)).status === 200) break;
    } catch { /* not up yet */ }
    if (i > 120) throw new Error("wrangler did not start:\n" + log);
    await new Promise((r) => setTimeout(r, 500));
  }
  browser = await launch();
});

after(async () => {
  try { await browser?.close(); } catch { /* ignore */ }
  if (server) { try { process.kill(-server.pid, "SIGTERM"); } catch { server.kill("SIGTERM"); } }
  if (persist) rmSync(persist, { recursive: true, force: true });
  await mock?.close();
});

const RELEASE = `FOR IMMEDIATE RELEASE

PETERBOROUGH MP PRESSES OTTAWA ON LIFT LOCK REPAIRS

Ottawa, October 16, 1979. Peterborough deserves a lift lock that works. Today I am asking the Minister of Transport to fund the repairs before the next season, said the Member of Parliament for Peterborough.

The Lift Lock has carried boats on the Trent canal since 1904. Every summer it brings visitors who fill the motels, marinas and restaurants of the riding. Last month a gate failure closed it for nine days, and the marina operators on the Otonabee lost a week of trade they will not get back.

"This is not a frill," the Member said. "It is the busiest lock on the Trent, and the people who depend on it have waited long enough."

The Member will meet the operators at the Peterborough Yacht Club on Saturday morning and will put their case to the Minister in person when the House sits next week.

- 30 -`;

async function newPage(t) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  // No network in tests: Google Fonts get an empty answer (the page falls back to Georgia/system fonts).
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.fulfill({ status: 200, contentType: "text/css", body: "" }));
  const problems = [];
  page.on("pageerror", (e) => problems.push("pageerror: " + e.message));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    // The browser itself logs every non-2xx fetch; the expected 429 is not a page error.
    if (/Failed to load resource: the server responded with a status of 429/.test(m.text())) return;
    problems.push("console: " + m.text());
  });
  t.after(() => context.close());
  return { page, problems };
}

async function noOverflow(page) {
  return page.evaluate(() => ({ doc: document.documentElement.scrollWidth, body: document.body.scrollWidth, vw: window.innerWidth }));
}

async function judgeWith(page, text) {
  await page.fill("#release", text);
  await page.click("#judge");
  await page.waitForFunction(() => !document.getElementById("judge").disabled && /Done|Not sent|^$/.test(document.getElementById("status").textContent), null, { timeout: 30000 });
}

test("smoke page: session, GM ink, a judged release, the bill; 390px wide; no console errors", async (t) => {
  if (!chromium) return t.skip("Playwright is not installed");
  const { page, problems } = await newPage(t);
  await page.goto(`${BASE}/allpol/smoke/`);
  await page.waitForFunction(() => /^\$/.test(document.getElementById("ink-day").textContent));
  assert.equal(await page.textContent("#ink-day"), "$10.00");
  assert.match(await page.textContent("#ink-day-n"), /about 142 releases' worth/);
  assert.match(await page.textContent("#ink-foot"), /New session · new player/);
  const token = await page.evaluate(() => localStorage.getItem("allpol.smoke.token"));
  assert.match(token, /^v1\./, "the token is kept in localStorage");
  assert.equal(await page.getAttribute('meta[name="robots"]', "content"), "noindex, nofollow");
  assert.equal(await page.inputValue("#riding"), "Peterborough");
  assert.equal(await page.locator('#riding option[value="Yellowhead"]').count(), 0, "a minister's riding is not offered");

  const upstreamBefore = mock.requests.length;
  await judgeWith(page, RELEASE);
  assert.ok(await page.isVisible("#result"), "the result is shown");
  assert.ok(!(await page.isVisible("#desk")), "no desk mode");
  assert.equal(await page.locator("#dims .dim").count(), 6);
  assert.equal(await page.textContent("#band"), "Muddle");
  assert.match(await page.textContent("#feedback"), /Weakest point: No concrete ask of the minister/);
  assert.match(await page.textContent("#rw-now"), /Peterborough needs it working/);
  assert.match(await page.textContent("#bill-rows"), /Cost of this call \(cost_usd\)\$0\.02812/);
  assert.match(await page.textContent("#bill-rows"), /\$10\.00 → \$9\.97/, "the ink goes down");
  assert.match(await page.textContent("#status"), /this call cost \$0\.02812/);

  assert.equal(mock.requests.length, upstreamBefore + 1);
  const sent = mock.requests.at(-1).params;
  const userText = sent.messages.at(-2).content[0].text;
  assert.match(userText, /"party":"PC"/);
  assert.match(userText, /"riding":"Peterborough"/);
  assert.match(userText, /"date":"1979-10-16"/);
  assert.match(userText, /<player_document source="player">/);
  assert.match(sent.messages.at(-1).content, /Judge the player_document as a press release/);

  const o = await noOverflow(page);
  assert.ok(o.doc <= o.vw && o.body <= o.vw, `no horizontal scroll at 390px: ${JSON.stringify(o)}`);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "smoke-result-390.png"), fullPage: true });
  assert.deepEqual(problems, []);
});

test("smoke page: refusal, invalid output and an exhausted budget show the desk-mode message", async (t) => {
  if (!chromium) return t.skip("Playwright is not installed");
  const { page, problems } = await newPage(t);
  await page.goto(`${BASE}/allpol/smoke/`);
  await page.waitForFunction(() => /^\$/.test(document.getElementById("ink-day").textContent));

  await judgeWith(page, RELEASE + "\nMOCK_REFUSE");
  assert.ok(await page.isVisible("#desk"));
  assert.ok(!(await page.isVisible("#result")));
  assert.match(await page.textContent("#desk"), /declined this one/);
  assert.match(await page.textContent("#desk"), /the week goes on at your desk/);

  await judgeWith(page, RELEASE + "\nMOCK_INVALID");
  assert.ok(await page.isVisible("#desk"));
  assert.match(await page.textContent("#desk-msg"), /did not pass the server's checks/);

  // Spend the whole day's ink in one call, then try again.
  await judgeWith(page, RELEASE + "\nMOCK_COST_500000");
  assert.ok(await page.isVisible("#result"));
  assert.match(await page.textContent("#ink-line"), /ink well is dry/);
  await judgeWith(page, RELEASE);
  assert.ok(await page.isVisible("#desk"));
  assert.match(await page.textContent("#desk-msg"), /GM ink for new players is used up/);
  assert.match(await page.textContent("#desk-detail"), /429 budget_exhausted \(new_player_daily\)/);
  assert.equal(await page.textContent("#ink-day"), "$0.0000");

  const o = await noOverflow(page);
  assert.ok(o.doc <= o.vw && o.body <= o.vw, `no horizontal scroll at 390px: ${JSON.stringify(o)}`);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "smoke-desk-390.png"), fullPage: true });
  assert.deepEqual(problems, []);
});

test("smoke page: no request broke a documented rule of the service", (t) => {
  if (!chromium) return t.skip("Playwright is not installed");
  assert.deepEqual(mock.violations, []);
});
