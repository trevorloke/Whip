// End-to-end tests for live art (functions/allpol/api/v1/art/[[key]].js) under `wrangler pages dev`, against a
// local mock of the three image providers. No real key is used; nothing leaves this machine.
//   main  - all three keys, the default caps
//   xai   - only the xAI key, and a daily dollar cap of two pictures
//   caps  - all keys, three pictures a day site-wide, two per player
//   off   - all keys, ART_LIVE = "off"
//   nokey - no provider key at all
// Every server but "off" is started with ART_LIVE = "on": wrangler.toml ships the kill switch off, and these tests
// are about what the endpoint does when it is on. The ports (8911 to 8915, inspectors 9911 to 9915) stay clear of
// the ones the game's own test servers use.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startMockArtProviders, JPEG, WEBP } from "./mock-art-providers.mjs";
import { composePrompt, cacheKey } from "../functions/allpol/api/_lib/art/prompts.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://whip-4wt.pages.dev";
const TOKEN_SECRET = "test-token-secret-0123456789abcdef-0123456789";
const KEYS = { GEMINI_API_KEY: "fake-gemini-key-SECRET-a91c", OPENAI_API_KEY: "fake-openai-key-SECRET-b72d", XAI_API_KEY: "fake-xai-key-SECRET-c53e" };
const SECRET_VALUES = [...Object.values(KEYS), TOKEN_SECRET, "fake-anthropic-key-for-art-SECRET"];
const DAY = 24 * 3600 * 1000;

let mock;
const servers = {};
const seen = [];

function startWrangler(name, port, bindings) {
  const persist = mkdtempSync(path.join(tmpdir(), `allpol-art-${name}-`));
  const args = ["wrangler", "pages", "dev", ".", "--port", String(port), "--inspector-port", String(port + 1000), "--ip", "127.0.0.1", "--persist-to", persist];
  for (const [k, v] of Object.entries(bindings)) args.push("--binding", `${k}=${v}`);
  const env = { ...process.env, NO_PROXY: "127.0.0.1,localhost", no_proxy: "127.0.0.1,localhost", WRANGLER_SEND_METRICS: "false" };
  const child = spawn("npx", args, { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"], detached: true });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  return { name, base: `http://127.0.0.1:${port}`, child, persist, log: () => log };
}

async function waitReady(srv) {
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(`${srv.base}/allpol/api/v1/health`);
      if (r.status === 200) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`${srv.name} did not start:\n${srv.log()}`);
}

const b64url = (buf) => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
let pidCounter = 0;
function mintToken() {
  const now = Date.now();
  const p = "p_" + ("a7" + Date.now().toString(16) + (pidCounter++).toString(16)).padStart(32, "0").slice(-32);
  const body = b64url(JSON.stringify({ p, c: now - 10 * DAY, i: now, e: now + 7 * DAY }));
  const sig = b64url(createHmac("sha256", TOKEN_SECRET).update("v1." + body).digest());
  return `v1.${body}.${sig}`;
}

async function call(srv, method, url, { token, origin = SITE, body, rawBody } = {}) {
  const h = {};
  if (origin) h.origin = origin;
  if (token) h.authorization = `Bearer ${token}`;
  let payload;
  if (rawBody !== undefined || body !== undefined) {
    payload = rawBody !== undefined ? rawBody : JSON.stringify(body);
    h["content-type"] = "application/json";
  }
  const res = await fetch(srv.base + url, { method, headers: h, body: payload });
  const buf = Buffer.from(await res.arrayBuffer());
  const text = buf.toString("utf8");
  seen.push(text, JSON.stringify([...res.headers]));
  let json = null;
  try { json = JSON.parse(text); } catch { /* bytes */ }
  return { status: res.status, headers: res.headers, buf, text, json };
}
const art = (srv, kind, slots, opts = {}) => call(srv, "POST", "/allpol/api/v1/art", { body: { kind, slots }, ...opts });
const ups = (from) => mock.requests.slice(from);
const promptOf = (r) => (r.provider === "gemini" ? r.body.contents[0].parts[0].text : r.body.prompt);

// Distinct pictures, so each test starts uncached.
let sceneN = 0;
const SCENES = ["hill_lawn", "commons_empty", "senate_empty", "committee_room", "cabinet_room", "supreme_court", "central_bank", "governor_residence", "press_room", "oil_refinery", "pumpjacks", "oil_rig", "gas_pumps", "car_plant", "steel_mill", "factory_gate", "housing_street", "apartment_towers", "grain_elevators", "grain_ship", "wheat_field", "farm_yard", "fishing_wharf", "pacific_harbour", "pulp_mill", "lake_acid", "hospital", "church_basement", "school_gym", "ballot_boxes"];
const freshWire = () => ({ scene: SCENES[sceneN++ % SCENES.length], season: ["spring", "summer", "autumn", "winter"][Math.floor(sceneN / SCENES.length) % 4], decade: "1980s" });
let rideN = 0;
const REGIONS = ["atlantic", "quebec", "ontario", "toronto", "prairie", "alberta", "bc", "north"];
const SETTINGS = ["port", "farm", "mill_town", "mining_town", "suburb", "downtown", "northern", "resort"];
const freshRiding = () => { const i = rideN++; return { region: REGIONS[i % 8], setting: SETTINGS[Math.floor(i / 8) % 8], season: "summer", variant: "1" }; };

before(async () => {
  mock = await startMockArtProviders();
  const bases = { GEMINI_BASE_URL: `${mock.url}/gemini`, OPENAI_BASE_URL: `${mock.url}/openai`, XAI_BASE_URL: `${mock.url}/xai` };
  const common = { TOKEN_SECRET, ANTHROPIC_API_KEY: "fake-anthropic-key-for-art-SECRET", ALLOW_LOCALHOST: "true", LOCK_VERIFY_MS: "30", ART_LIVE: "on", ...bases };
  servers.main = startWrangler("main", 8911, { ...common, ...KEYS });
  servers.xai = startWrangler("xai", 8912, { ...common, XAI_API_KEY: KEYS.XAI_API_KEY, ART_DAILY_USD: "0.13" });
  servers.caps = startWrangler("caps", 8913, { ...common, ...KEYS, ART_DAILY_IMAGES: "3", ART_PLAYER_DAILY_IMAGES: "2" });
  servers.off = startWrangler("off", 8914, { ...common, ...KEYS, ART_LIVE: "off" });
  servers.nokey = startWrangler("nokey", 8915, { ...common });
  await Promise.all(Object.values(servers).map(waitReady));
});

after(async () => {
  for (const s of Object.values(servers)) {
    try { process.kill(-s.child.pid, "SIGTERM"); } catch { s.child.kill("SIGTERM"); }
    try { rmSync(s.persist, { recursive: true, force: true }); } catch { /* ignore */ }
  }
  await mock?.close();
});

test("health reports live art as booleans", async () => {
  const r = await call(servers.main, "GET", "/allpol/api/v1/health");
  assert.deepEqual(r.json.art, { live: true, gemini: true, openai: true, xai: true });
  assert.deepEqual((await call(servers.xai, "GET", "/allpol/api/v1/health")).json.art, { live: true, gemini: false, openai: false, xai: true });
  assert.deepEqual((await call(servers.off, "GET", "/allpol/api/v1/health")).json.art, { live: false, gemini: true, openai: true, xai: true });
});

test("no token: 401 and no upstream call", async () => {
  const n = mock.requests.length;
  const r = await art(servers.main, "wire_scene", freshWire());
  assert.equal(r.status, 401);
  assert.equal(mock.requests.length, n);
});

test("a request is made of the published words or it is a 400, and nothing goes upstream", async () => {
  const token = mintToken();
  const n = mock.requests.length;
  const good = { region: "quebec", setting: "farm", season: "autumn", variant: "1" };
  const bad = [
    { kind: "portrait", slots: good },
    { kind: "riding_plate", slots: { ...good, name: "A real person" } },
    { kind: "riding_plate", slots: { ...good, region: "x".repeat(1500) } },
    { kind: "riding_plate", slots: { ...good, region: { a: 1 } } },
    { kind: "riding_plate", slots: { region: "quebec" } },
    { kind: "riding_plate", slots: good, prompt: "Draw the prime minister" },
    { kind: "riding_plate", slots: good, style: "photograph" },
    { kind: ["riding_plate"], slots: good },
  ];
  for (const body of bad) {
    const r = await call(servers.main, "POST", "/allpol/api/v1/art", { token, body });
    assert.equal(r.status, 400, JSON.stringify(body).slice(0, 80));
    assert.equal(r.json.error, "bad_request");
  }
  assert.equal((await call(servers.main, "POST", "/allpol/api/v1/art", { token, rawBody: "{not json" })).status, 400);
  assert.equal((await call(servers.main, "POST", "/allpol/api/v1/art", { token, rawBody: JSON.stringify({ kind: "riding_plate", slots: good, pad: "y".repeat(5000) }) })).status, 413);
  assert.equal(mock.requests.length, n, "nothing was sent upstream");
});

test("a picture is made once: the prompt is the composed one, the headers are generic, the second ask is a cache hit", async () => {
  const token = mintToken();
  const slots = freshWire();
  const n = mock.requests.length;
  const r = await art(servers.main, "wire_scene", slots, { token });
  assert.equal(r.status, 200);
  assert.equal(r.json.status, "ready");
  const key = await cacheKey("wire_scene", slots);
  assert.equal(r.json.url, `/allpol/api/v1/art/${key}`);
  assert.deepEqual(Object.keys(r.json).sort(), ["status", "url"]);
  const up = ups(n);
  assert.equal(up.length, 1);
  assert.equal(up[0].provider, "openai", "wire scenes go to OpenAI first");
  assert.equal(promptOf(up[0]), composePrompt("wire_scene", slots));
  const h = up[0].headers;
  assert.equal(h["user-agent"], "image-client/1.0");
  assert.equal(h.authorization, `Bearer ${KEYS.OPENAI_API_KEY}`);
  for (const k of ["origin", "referer", "cookie"]) assert.equal(h[k], undefined, k);
  // Cloudflare itself adds CF-Worker (the zone's name) to every subrequest a Worker makes, and a Worker cannot
  // remove it (API.md, "Live art", privacy). It is the one platform header allowed here; nothing we send names the site.
  const { "cf-worker": _platform, ...ours } = h;
  assert.deepEqual(Object.keys(ours).sort(), ["accept", "authorization", "content-length", "content-type", "host", "user-agent"]);
  const flat = JSON.stringify(ours) + JSON.stringify(up[0].body);
  assert.ok(!/whip|allpol|pages\.dev|p_[0-9a-f]{32}/i.test(flat), "no site, project or player string upstream");
  assert.ok(!flat.includes(TOKEN_SECRET) && !flat.includes(token));

  const again = await art(servers.main, "wire_scene", { decade: "1980s", season: slots.season, scene: slots.scene }, { token: mintToken() });
  assert.deepEqual(again.json, r.json);
  assert.equal(mock.requests.length, n + 1, "a cache hit makes no upstream call");

  const img = await call(servers.main, "GET", r.json.url);
  assert.equal(img.status, 200);
  assert.ok(img.buf.equals(WEBP));
  assert.equal(img.headers.get("content-type"), "image/webp");
  assert.equal(img.headers.get("x-content-type-options"), "nosniff");
  assert.equal(img.headers.get("cache-control"), "public, max-age=31536000, immutable");
});

test("riding plates go to Gemini first with the strictest person controls", async () => {
  const slots = freshRiding();
  const n = mock.requests.length;
  const r = await art(servers.main, "riding_plate", slots, { token: mintToken() });
  assert.equal(r.json.status, "ready");
  const up = ups(n);
  assert.equal(up.length, 1);
  assert.equal(up[0].provider, "gemini");
  assert.equal(up[0].headers["x-goog-api-key"], KEYS.GEMINI_API_KEY);
  assert.equal(up[0].body.generationConfig.imageConfig.personGeneration, "ALLOW_NONE");
  assert.equal(promptOf(up[0]), composePrompt("riding_plate", slots));
  const img = await call(servers.main, "GET", r.json.url);
  assert.equal(img.headers.get("content-type"), "image/jpeg");
  assert.ok(img.buf.equals(JPEG));
});

test("the provider is chosen by which secrets are bound", async () => {
  const n = mock.requests.length;
  const r = await art(servers.xai, "riding_plate", freshRiding(), { token: mintToken() });
  assert.equal(r.json.status, "ready");
  assert.deepEqual(ups(n).map((u) => u.provider), ["xai"]);
  assert.equal(ups(n)[0].headers.authorization, `Bearer ${KEYS.XAI_API_KEY}`);
});

test("fallback order on refusal, error and a bad answer; drawn after the last, and not retried for hours", async () => {
  try {
    mock.set("openai", "refusal");
    mock.set("gemini", "error");
    let n = mock.requests.length;
    const r = await art(servers.main, "wire_scene", freshWire(), { token: mintToken() });
    assert.equal(r.json.status, "ready");
    assert.deepEqual(ups(n).map((u) => u.provider), ["openai", "gemini", "xai"]);

    mock.set("xai", "not-an-image");
    mock.set("gemini", "oversize");
    const slots = freshWire();
    n = mock.requests.length;
    const d = await art(servers.main, "wire_scene", slots, { token: mintToken() });
    assert.deepEqual(d.json, { status: "drawn" }, "the answer never says why");
    assert.deepEqual(ups(n).map((u) => u.provider), ["openai", "gemini", "xai"]);
    mock.reset();
    n = mock.requests.length;
    const d2 = await art(servers.main, "wire_scene", slots, { token: mintToken() });
    assert.deepEqual(d2.json, { status: "drawn" });
    assert.equal(mock.requests.length, n, "the negative marker holds");
    assert.equal((await call(servers.main, "GET", `/allpol/api/v1/art/${await cacheKey("wire_scene", slots)}`)).status, 404);
  } finally {
    mock.reset();
  }
});

test("a picture being made answers pending to a second request, and the first gets it", async () => {
  mock.set("openai", "slow");
  mock.setSlowMs(2500);
  try {
    const slots = freshWire();
    const n = mock.requests.length;
    const first = art(servers.main, "wire_scene", slots, { token: mintToken() });
    await new Promise((r) => setTimeout(r, 900));
    const second = await art(servers.main, "wire_scene", slots, { token: mintToken() });
    assert.deepEqual(second.json, { status: "pending" });
    const one = await first;
    assert.equal(one.json.status, "ready");
    assert.equal(mock.requests.length, n + 1);
    const third = await art(servers.main, "wire_scene", slots, { token: mintToken() });
    assert.equal(third.json.status, "ready");
  } finally {
    mock.reset();
  }
});

test("the daily dollar cap", async () => {
  const n = mock.requests.length;
  const out = [];
  for (let i = 0; i < 3; i++) out.push((await art(servers.xai, "venue_plate", { venue: "arena", city_size: ["town", "city", "metropolis"][i], light: "night", season: "winter" }, { token: mintToken() })).json.status);
  // one picture was made by the provider test above: $0.06 + $0.06 fits under $0.13; a third does not
  assert.deepEqual(out, ["ready", "drawn", "drawn"]);
  assert.equal(mock.requests.length, n + 1);
});

test("the daily picture cap and the per-player cap", async () => {
  const a = mintToken();
  const b = mintToken();
  const st = async (t) => (await art(servers.caps, "wire_scene", freshWire(), { token: t })).json.status;
  assert.equal(await st(a), "ready");
  assert.equal(await st(a), "ready");
  assert.equal(await st(a), "drawn", "two a day for one player");
  assert.equal(await st(b), "ready");
  const n = mock.requests.length;
  assert.equal(await st(mintToken()), "drawn", "three a day for the site");
  assert.equal(mock.requests.length, n);
});

test("ART_LIVE off, and no key, make no upstream call", async () => {
  const n = mock.requests.length;
  assert.deepEqual((await art(servers.off, "wire_scene", freshWire(), { token: mintToken() })).json, { status: "drawn" });
  assert.deepEqual((await art(servers.nokey, "riding_plate", freshRiding(), { token: mintToken() })).json, { status: "drawn" });
  assert.equal(mock.requests.length, n);
});

test("the owner's deny key retires a picture", async () => {
  const slots = freshRiding();
  const r = await art(servers.main, "riding_plate", slots, { token: mintToken() });
  assert.equal(r.json.status, "ready");
  const key = await cacheKey("riding_plate", slots);
  const put = spawnSync("npx", ["wrangler", "kv", "key", "put", "--binding", "ALLPOL_LIMITS", "--local", "--persist-to", servers.main.persist, `art:d:${key}`, "retired"], { cwd: ROOT, env: { ...process.env, WRANGLER_SEND_METRICS: "false" }, encoding: "utf8" });
  assert.equal(put.status, 0, put.stderr);
  const n = mock.requests.length;
  assert.deepEqual((await art(servers.main, "riding_plate", slots, { token: mintToken() })).json, { status: "drawn" });
  assert.equal((await call(servers.main, "GET", r.json.url)).status, 404);
  assert.equal(mock.requests.length, n);
});

test("GET: unknown and malformed keys are 404", async () => {
  for (const u of ["/allpol/api/v1/art/" + "0".repeat(32), "/allpol/api/v1/art/not-a-key", "/allpol/api/v1/art/" + "a".repeat(32) + "/x", "/allpol/api/v1/art"]) {
    const r = await call(servers.main, "GET", u);
    assert.equal(r.status, 404, u);
  }
});

test("no secret value in any response, header or log line", () => {
  assert.ok(seen.length > 40);
  for (const s of seen) for (const v of SECRET_VALUES) assert.ok(!s.includes(v), "a secret leaked into a response");
  for (const srv of Object.values(servers)) {
    const log = srv.log();
    for (const v of SECRET_VALUES) assert.ok(!log.includes(v), `a secret leaked into the ${srv.name} log`);
    assert.ok(!log.includes("Flat gouache") && !log.includes("wire photograph"), "no prompt in the log");
  }
  const lines = servers.main.log().split("\n").filter((l) => l.includes('"evt":"allpol_art"'));
  assert.ok(lines.length >= 3);
});
