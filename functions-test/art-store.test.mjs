// Unit tests for the live art store and its spend counters, with an in-memory KV (like ledger.test.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { getMarker, putImage, getImage, isDenied, dropImage, hasNegative, putNegative, lock, unlock, lockHeld, artSpent, playerImagesToday, reserveArt, settleArt, artRoom } from "../functions/allpol/api/_lib/art/store.js";
import { readConfig, artStatus, configStatus } from "../functions/allpol/api/_lib/config.js";

class MemoryKV {
  constructor() { this.m = new Map(); this.opts = new Map(); }
  async get(k) { return this.m.has(k) ? this.m.get(k).value : null; }
  async getWithMetadata(k) { return this.m.has(k) ? { value: this.m.get(k).value, metadata: this.m.get(k).metadata } : { value: null, metadata: null }; }
  async put(k, value, opts = {}) { this.m.set(k, { value, metadata: opts.metadata ?? null }); this.opts.set(k, opts); }
  async delete(k) { this.m.delete(k); }
  async list({ prefix = "", cursor } = {}) {
    const all = [...this.m.keys()].filter((k) => k.startsWith(prefix)).sort();
    const start = cursor ? Number(cursor) : 0;
    const page = all.slice(start, start + 2);
    const done = start + 2 >= all.length;
    return { keys: page.map((name) => ({ name, metadata: this.m.get(name).metadata })), list_complete: done, cursor: done ? undefined : String(start + 2) };
  }
}
const T = (iso) => Date.parse(iso);
const KEY = "0123456789abcdef0123456789abcdef";

test("a picture is stored with its metadata before its marker, and read back", async () => {
  const kv = new MemoryKV();
  assert.equal(await getMarker(kv, KEY), null);
  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]).buffer;
  await putImage(kv, KEY, bytes, { ct: "image/jpeg", p: "gemini", t: 5 });
  assert.deepEqual(await getMarker(kv, KEY), { ct: "image/jpeg", t: 5, b: 6 });
  assert.deepEqual(kv.m.get(`art:i:${KEY}`).metadata, { ct: "image/jpeg", p: "gemini", t: 5, b: 6 });
  const got = await getImage(kv, KEY);
  assert.equal(got.ct, "image/jpeg");
  assert.equal(got.bytes.byteLength, 6);
  assert.equal(await isDenied(kv, KEY), false);
  await kv.put(`art:d:${KEY}`, "retired");
  assert.equal(await isDenied(kv, KEY), true);
  await dropImage(kv, KEY);
  assert.equal(await getMarker(kv, KEY), null);
  assert.equal(await getImage(kv, KEY), null);
});

test("negative markers expire after six hours; the lock after two minutes", async () => {
  const kv = new MemoryKV();
  assert.equal(await hasNegative(kv, KEY), false);
  await putNegative(kv, KEY);
  assert.equal(await hasNegative(kv, KEY), true);
  assert.equal(kv.opts.get(`art:n:${KEY}`).expirationTtl, 6 * 3600);
  assert.equal(await lock(kv, KEY, "r1", 0), true);
  assert.equal(kv.opts.get(`art:x:${KEY}`).expirationTtl, 120);
  assert.equal(await lockHeld(kv, KEY), true);
  assert.equal(await lock(kv, KEY, "r2", 0), false, "a second request is refused");
  await unlock(kv, KEY, "r2");
  assert.equal(await lockHeld(kv, KEY), true, "only the holder unlocks");
  await unlock(kv, KEY, "r1");
  assert.equal(await lock(kv, KEY, "r2", 0), true);
});

test("art spend: reservations count, settlements replace them, refusals cost nothing", async () => {
  const kv = new MemoryKV();
  const now = T("2026-12-14T12:00:00Z");
  const a = await reserveArt(kv, { pid: "p_a", rid: "r1", now, micros: 60000 });
  assert.deepEqual(await artSpent(kv, now), { dayMicros: 60000, monthMicros: 60000, dayImages: 1 });
  assert.equal(await playerImagesToday(kv, "p_a", now), 1);
  await settleArt(kv, a, 0, now);
  assert.deepEqual(await artSpent(kv, now), { dayMicros: 0, monthMicros: 0, dayImages: 0 });
  assert.equal(await playerImagesToday(kv, "p_a", now), 0);
  const b = await reserveArt(kv, { pid: "p_a", rid: "r2", now: now + 1, micros: 50000 });
  await settleArt(kv, b, 61000, now + 1);
  const c = await reserveArt(kv, { pid: "p_b", rid: "r3", now: now + 2, micros: 60000 });
  await settleArt(kv, c, 60000, now + 2);
  // yesterday (same month) and last month
  const y = await reserveArt(kv, { pid: "p_a", rid: "r4", now: T("2026-12-13T10:00:00Z"), micros: 60000 });
  await settleArt(kv, y, 60000);
  const l = await reserveArt(kv, { pid: "p_a", rid: "r5", now: T("2026-11-30T10:00:00Z"), micros: 60000 });
  await settleArt(kv, l, 60000);
  assert.deepEqual(await artSpent(kv, now + 3), { dayMicros: 121000, monthMicros: 181000, dayImages: 2 });
  assert.equal(await playerImagesToday(kv, "p_a", now + 3), 1);
  assert.equal(await playerImagesToday(kv, "p_b", now + 3), 1);
  assert.equal(kv.opts.get(a.siteKey).expirationTtl, 40 * 24 * 3600);
  assert.equal(kv.opts.get(a.playerKey).expirationTtl, 2 * 24 * 3600);
  assert.ok(a.siteKey.startsWith("as:2026-12-14:") && a.playerKey.startsWith("ap:p_a:2026-12-14:"));
});

test("the caps: dollars a day and a month, pictures a day, pictures per player", () => {
  const art = readConfig({}).art;
  assert.deepEqual(art, { live: true, dailyMicros: 2_000_000, monthlyMicros: 20_000_000, dailyImages: 60, playerDailyImages: 6, baseUrls: { gemini: undefined, openai: undefined, xai: undefined } });
  const s = { dayMicros: 0, monthMicros: 0, dayImages: 0 };
  assert.equal(artRoom(art, s, 0, 60000), true);
  assert.equal(artRoom(art, { ...s, dayMicros: 1_950_000 }, 0, 60000), false);
  assert.equal(artRoom(art, { ...s, monthMicros: 19_950_000 }, 0, 60000), false);
  assert.equal(artRoom(art, { ...s, dayImages: 60 }, 0, 60000), false);
  assert.equal(artRoom(art, s, 6, 60000), false);
  assert.equal(readConfig({ ART_LIVE: "off" }).art.live, false);
  assert.equal(readConfig({ ART_LIVE: "yes" }).art.live, false, "only 'on' switches it on");
  assert.equal(readConfig({ ART_DAILY_IMAGES: "3", OPENAI_BASE_URL: "http://127.0.0.1:9/" }).art.dailyImages, 3);
});

test("health booleans: never a value", () => {
  const env = { GEMINI_API_KEY: "secret-gemini", OPENAI_API_KEY: "", XAI_API_KEY: "secret-xai", ART_LIVE: "on" };
  assert.deepEqual(artStatus(env), { live: true, gemini: true, openai: false, xai: true });
  assert.ok(!JSON.stringify(artStatus(env)).includes("secret"));
  assert.deepEqual(Object.keys(configStatus({})), ["anthropic_key", "token_secret", "kv", "turnstile"], "the GM's status is unchanged");
});
