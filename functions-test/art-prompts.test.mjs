// Live art prompts (plain node, no server): every combination of every kind is prefix + table text + suffix, names
// nobody real, carries nothing that identifies the project, and anything outside the enums is refused.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validate, composePrompt, cacheKey, isCacheKey } from "../functions/allpol/api/_lib/art/prompts.js";
import { KINDS, combinations } from "../functions/allpol/api/_lib/art/vocab.js";
import { FAMILY_BLOCKS, STYLE_VERSION } from "../functions/allpol/api/_lib/art/style.js";
import { realHit } from "../allpol/tools/real-names.mjs";

const ROOT = new URL("..", import.meta.url);
// Real people of the period, from the game's own source data: every leader, minister and member by surname.
const people = JSON.parse(readFileSync(new URL("allpol/data/people-1979.json", ROOT), "utf8"));
const realPeople = new Set();
const collect = (v) => {
  if (Array.isArray(v)) return v.forEach(collect);
  if (!v || typeof v !== "object") return;
  for (const [k, x] of Object.entries(v)) {
    if (k === "name" && typeof x === "string" && /\s/.test(x.trim())) realPeople.add(x.trim());
    else collect(x);
  }
};
collect([people.mps, people.cabinet, people.partyLeaders, people.governorGeneral, people.houseOfficers, people.oppositionCritics, people.partyPresidents, people.people]);
// Project, site and service strings that must never leave the machine in a prompt.
const BANNED = [/\bwhip\b/i, /allpol/i, /pages\.dev/i, /claude/i, /anthropic/i, /localhost/i, /127\.0\.0\.1/, /https?:/i, /@/];

test("the real-people list was read", () => {
  assert.ok(realPeople.size > 200, `only ${realPeople.size} names`);
});

test("every combination of every kind is prefix + table text + suffix, and names nobody", () => {
  let n = 0;
  for (const kind of Object.keys(KINDS)) {
    const { prefix, suffix } = FAMILY_BLOCKS[KINDS[kind].family];
    for (const slots of combinations(kind)) {
      const p = composePrompt(kind, slots);
      assert.ok(p.startsWith(prefix), `${kind} ${JSON.stringify(slots)}: prefix`);
      assert.ok(p.endsWith(suffix), `${kind} ${JSON.stringify(slots)}: suffix`);
      const middle = p.slice(prefix.length, p.length - suffix.length);
      assert.ok(middle.length > 40 && !/undefined|null|\[object/.test(middle), `${kind}: ${middle}`);
      assert.equal(realHit(middle), null, `${kind}: real outlet name in ${middle}`);
      for (const re of BANNED) assert.ok(!re.test(middle), `${kind}: ${re} in ${middle}`);
      n++;
    }
  }
  assert.ok(n > 1000 && n < 1700, `${n} combinations`);
});

test("no real person's name appears in any table sentence", () => {
  const all = [];
  for (const kind of Object.keys(KINDS)) for (const slots of combinations(kind)) all.push(KINDS[kind].sentence(slots));
  const text = [...new Set(all)].join("\n").toLowerCase();
  for (const name of realPeople) {
    assert.ok(!text.includes(name.toLowerCase()), `real person in a prompt: ${name}`);
  }
});

test("the sentences keep people and lettering out of live pictures", () => {
  for (const kind of Object.keys(KINDS)) {
    for (const slots of combinations(kind)) {
      const s = KINDS[kind].sentence(slots);
      assert.ok(!/\b(face|faces|portrait|crowd|politician|candidate|leader|minister|prime minister|premier|mayor|slogan|headline|logo|placard|poster|billboard|signboard|newspaper)\b/i.test(s), `${kind}: ${s}`);
    }
  }
});

test("validate normalises and refuses anything outside the enums", () => {
  assert.deepEqual(validate("riding_plate", { season: "winter", variant: 2, region: "north", setting: "northern" }), { region: "north", setting: "northern", season: "winter", variant: "2" });
  const good = { region: "quebec", setting: "farm", season: "autumn", variant: "1" };
  const refuse = (kind, slots) => assert.throws(() => validate(kind, slots), (e) => e.status === 400 && e.code === "bad_request");
  refuse("portrait", good);
  refuse("__proto__", good);
  refuse("constructor", good);
  refuse(["riding_plate"], good);
  refuse("riding_plate", null);
  refuse("riding_plate", []);
  refuse("riding_plate", "region=quebec");
  refuse("riding_plate", { ...good, extra: "x" });
  refuse("riding_plate", { ...good, name: "Joe" });
  refuse("riding_plate", { region: "quebec", setting: "farm", season: "autumn" });
  refuse("riding_plate", { ...good, region: "Quebec" });
  refuse("riding_plate", { ...good, region: "quebec ".repeat(800) });
  refuse("riding_plate", { ...good, region: "x".repeat(5000) });
  refuse("riding_plate", { ...good, region: { toString: () => "quebec" } });
  refuse("riding_plate", { ...good, region: ["quebec"] });
  refuse("riding_plate", { ...good, variant: 3 });
  refuse("riding_plate", { ...good, variant: 1.5 });
  refuse("riding_plate", { ...good, setting: "toString" });
  refuse("trip_postcard", { destination: "washington, and a portrait of the prime minister", season: "summer" });
  refuse("wire_scene", { scene: "hill_lawn", season: "summer", decade: 1980 });
  refuse("x".repeat(5000), good);
});

test("cache keys: 32 hex, stable over key order, distinct per picture and per style version", async () => {
  const a = await cacheKey("riding_plate", { region: "bc", setting: "port", season: "summer", variant: "1" });
  const b = await cacheKey("riding_plate", { variant: 1, season: "summer", setting: "port", region: "bc" });
  const c = await cacheKey("riding_plate", { region: "bc", setting: "port", season: "summer", variant: "2" });
  assert.ok(isCacheKey(a));
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.ok(!isCacheKey(a + "0") && !isCacheKey("../" + a.slice(3)) && !isCacheKey(a.toUpperCase()));
  assert.equal(typeof STYLE_VERSION, "number");
  const keys = new Set();
  for (const kind of Object.keys(KINDS)) for (const s of combinations(kind)) keys.add(await cacheKey(kind, s));
  assert.ok(keys.size > 1000);
});
