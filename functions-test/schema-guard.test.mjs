// The guard on the size of every reply schema, and on how long a reply may take. It would have caught the old end-of-turn
// request before any player met it: that schema was refused by the live service six times out of six.
// Run with: node --test functions-test/schema-guard.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { KINDS } from "../functions/allpol/api/_lib/kinds.js";
import { buildRequest } from "../functions/allpol/api/_lib/request.js";
import * as game from "../allpol/engine/gm-schemas.js";
import { startMockAnthropic } from "./mock-anthropic.mjs";
import { ACCEPTED, REAL_REFUSAL, counts, outside, tooLong } from "./schema-guard.mjs";

const OLD = JSON.parse(readFileSync(new URL("./fixtures/old-world-schema.json", import.meta.url), "utf8"));
// the data that changes a kind's schema: a meeting with several people, and lists of ids for the enums
const VARIANTS = [{}, { group: true }];

test("every reply schema is inside what the live service has accepted", () => {
  for (const [kind, k] of Object.entries(KINDS)) {
    for (const data of VARIANTS) {
      const schema = k.schema(data);
      if (schema) assert.deepEqual(outside(schema), [], kind);
    }
  }
});

test("the world turn's schema is well inside: below the largest accepted one on every count", () => {
  const c = counts(KINDS.world_turn.schema({}));
  for (const k of Object.keys(ACCEPTED)) assert.ok(c[k] < ACCEPTED[k], `${k}: ${c[k]} against ${ACCEPTED[k]}`);
  assert.ok(c.properties <= ACCEPTED.properties / 2, `${c.properties} properties`);
  assert.equal(c.arrays, 0, "no lists");
  assert.equal(c.arraysInArrays, 0);
  assert.equal(c.optional, 0, "every field is asked for");
});

test("the guard would have caught the old world turn", () => {
  const why = outside(OLD);
  assert.ok(why.length >= 5, why.join(" | "));
  assert.ok(why.some((x) => /^arrays 15/.test(x)) && why.some((x) => /lists inside lists/.test(x)));
});

test("a schema that grows past what was accepted is caught", () => {
  const grown = structuredClone(KINDS.world_turn.schema({}));
  for (let i = 0; i < 6; i++) { grown.properties[`extra_${i}`] = { type: "string" }; grown.required.push(`extra_${i}`); }
  assert.ok(outside(grown).some((x) => /freeStrings/.test(x)), "too many text fields");
  const nested = structuredClone(KINDS.world_turn.schema({}));
  nested.properties.stories = { type: "array", items: { type: "object", additionalProperties: false, required: ["quotes"], properties: { quotes: { type: "array", items: { type: "string" } } } } };
  assert.ok(outside(nested).some((x) => /lists inside lists/.test(x)));
});

test("the whole world turn, at every word limit, fits its ceiling, and its ceiling fits two minutes", () => {
  const words = Object.values(game.WORLD_WORDS).reduce((a, b) => a + b, 0);
  assert.ok(words <= 2200, `${words} words`);
  const { effort, maxTokens } = KINDS.world_turn;
  assert.deepEqual(tooLong({ words, effort, maxTokens }), []);
  // and the numbers of the old one do not
  assert.equal(tooLong({ words: 26918, effort: "medium", maxTokens: 32000 }).length, 2);
});

test("every field of the world turn has a word limit, in the order of the schema", () => {
  assert.deepEqual(Object.keys(game.WORLD_WORDS), Object.keys(KINDS.world_turn.schema({}).properties));
  assert.deepEqual(KINDS.world_turn.schema({}).required, Object.keys(game.WORLD_WORDS));
});

test("the server and the game agree on the settings of the world turn", () => {
  const s = game.KIND_SETTINGS.world_turn;
  assert.equal(s.effort, KINDS.world_turn.effort);
  assert.equal(s.maxTokens, KINDS.world_turn.maxTokens);
  assert.equal(!!s.fallback, !!KINDS.world_turn.fallbacks);
});

test("the stand-in refuses the old schema with the live service's own words, and takes every schema of today", async () => {
  const mock = await startMockAnthropic();
  const send = async (schema) => {
    const { betas, ...params } = buildRequest("world_turn", { request: {}, campaign_record: {}, recent: {} }, { model: "claude-opus-5-5", tier: "established" }).params;
    const r = await fetch(`${mock.url}/v1/messages?beta=true`, {
      method: "POST",
      headers: { "content-type": "application/json", "anthropic-version": "2026-10-21", "x-api-key": "fake", "anthropic-beta": betas.join(",") },
      body: JSON.stringify({ ...params, stream: true, output_config: { ...params.output_config, format: { type: "json_schema", schema } } }),
    });
    return { status: r.status, text: await r.text() };
  };
  try {
    const old = await send(OLD);
    assert.equal(old.status, 400);
    assert.deepEqual(JSON.parse(old.text).error, { type: "invalid_request_error", message: REAL_REFUSAL });
    assert.match(REAL_REFUSAL, /^The compiled grammar is too large, which would cause performance issues\./);
    assert.equal(mock.violations.length, 1, "and it is kept, so that a test file that ends with a look at it fails");
    assert.match(mock.violations[0], /larger than the live service has ever accepted: properties 59/);
    for (const [kind, k] of Object.entries(KINDS)) for (const data of VARIANTS) {
      const schema = k.schema(data);
      if (schema) assert.equal((await send(schema)).status, 200, kind);
    }
    assert.equal(mock.violations.length, 1);
  } finally {
    await mock.close();
  }
});
