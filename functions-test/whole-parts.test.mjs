// A reply that was cut off, or that goes wrong in the middle, is used as far as it is whole (schemas.js wholeParts and
// readWhole). No server, no network.
import test from "node:test";
import assert from "node:assert/strict";
import { wholeParts, readWhole, validate, WORLD_SCHEMA } from "../functions/allpol/api/_lib/schemas.js";

const keys = Object.keys(WORLD_SCHEMA.properties);
const words = ["The", "member", "for", "Peterborough", 'said "no" twice,', "then", "Mme Côté", "crossed", "the floor;", "the count is 136 to 146.\n\nBy Thursday", "café", "\u201cquite\u201d", "{not json}", "[nor this],", "over \\ done"];
const prose = (n, k) => Array.from({ length: n }, (_, i) => words[(i * 7 + k) % words.length]).join(" ");
const EMPTY = ["person_4", "reply_1"];
const reply = Object.fromEntries(keys.map((k, i) => [k, EMPTY.includes(k) ? "" : prose(12 + i, i)]));
const FORMS = {
  "schema form": JSON.stringify(reply),
  "plain form, indented, in a code fence": "Here is the object {as asked}:\n```json\n" + JSON.stringify(reply, null, 2) + "\n```",
  "plain form, inside one more object": JSON.stringify({ world_turn: reply }),
};
const written = keys.filter((k) => reply[k]);

for (const [name, text] of Object.entries(FORMS)) {
  test(`every cut of the ${name} gives only whole fields, in order`, () => {
    let last = 0;
    for (let n = 0; n <= text.length; n++) {
      const r = readWhole(WORLD_SCHEMA, text.slice(0, n));
      if (!r) { assert.equal(last, 0, "a longer text never gives less"); continue; }
      assert.deepEqual(validate(WORLD_SCHEMA, r.output), [], "always a reply the game can take");
      const got = keys.filter((k) => r.output[k]);
      assert.deepEqual(got, written.slice(0, got.length), "the first fields, and no field after a gap");
      for (const k of got) assert.equal(r.output[k], reply[k], "whole, to the last letter");
      assert.equal(r.used, got.length);
      assert.ok(got.length >= last);
      last = got.length;
    }
    assert.equal(last, written.length, "the full text gives everything");
  });
}

test("a quotation mark that was not escaped costs its own field and what follows, not what came before", () => {
  const text = FORMS["schema form"], at = text.indexOf('"story_2_body"');
  const r = readWhole(WORLD_SCHEMA, text.slice(0, at) + text.slice(at).replace('\\"no\\"', '"no"'));
  assert.deepEqual(keys.filter((k) => r.output[k]), written.slice(0, written.indexOf("story_2_body")));
});

test("a field that is not text costs only itself; an unknown key never reaches the game", () => {
  const r = readWhole(WORLD_SCHEMA, JSON.stringify({ week_summary: ["x"], person_1: { did: "x" }, gm_advice: null, evil: "y", story_1_body: "Told.", __proto__: 1 }));
  assert.deepEqual(Object.entries(r.output).filter(([, v]) => v), [["story_1_body", "Told."]]);
  assert.deepEqual([r.used, Object.keys(r.output)], [1, keys]);
});

test("nothing whole, nothing used", () => {
  for (const text of ["", "I am sorry, I cannot.", "{", '{"week_summary": "You spoke', '{"week_summary": "",', '{"a": 12, "b": "x"}', "{as it were}"]) assert.equal(readWhole(WORLD_SCHEMA, text), null, text);
});

test("wholeParts: lists keep their whole items, and nothing inside an item that was cut", () => {
  assert.equal(wholeParts(""), null);
  assert.deepEqual(wholeParts("{"), { value: {}, cut: true });
  assert.deepEqual(wholeParts('{"a": 12'), { value: {}, cut: true }, "12 may be the start of 1234");
  assert.deepEqual(wholeParts('{"a": 12,'), { value: { a: 12 }, cut: true });
  assert.deepEqual(wholeParts('{"a": "x\\'), { value: {}, cut: true });
  assert.deepEqual(wholeParts('{"a": "x\\u00'), { value: {}, cut: true });
  assert.deepEqual(wholeParts('{"l": [{"b": [1, 2, {"c": "d"}'), { value: { l: [] }, cut: true });
  assert.deepEqual(wholeParts('{"l": [{"b": 1}, {"b": 2}'), { value: { l: [{ b: 1 }] }, cut: true });
  const p = wholeParts('{"__proto__": {"polluted": true}, "a": 1}');
  assert.equal({}.polluted, undefined);
  assert.equal(p.value.a, 1);
});

test("random damage never throws, and never changes a part that was whole before it", () => {
  const text = FORMS["schema form"];
  let x = 12345;
  const rnd = (n) => { x = (x * 1103515245 + 12345) % 2147483648; return x % n; };
  for (let k = 0; k < 3000; k++) {
    const at = rnd(text.length), junk = ['"', "\\", "{", "}", "[", "]", ",", ":", "\n", "x", ""][rnd(11)];
    const before = readWhole(WORLD_SCHEMA, text.slice(0, at));
    const r = readWhole(WORLD_SCHEMA, text.slice(0, at) + junk + text.slice(at + rnd(3)));
    if (before) for (const key of keys) if (before.output[key]) assert.equal(r.output[key], before.output[key]);
  }
});
