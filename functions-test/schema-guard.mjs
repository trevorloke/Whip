// The size of a reply schema, and what the live service has taken so far. For tests, and for the stand-in service.
//
// The service turns a reply schema into a grammar and refuses one whose grammar is too large. It publishes no size and
// does not say which part broke it. So a schema passes here only when it is inside what the live service has accepted,
// on every count. Passing is good evidence, not proof: only a real call shows that a schema is accepted.
//
// ACCEPTED, as the server really sent them on 28 December 2026 (KINDS[kind].schema(data)): qp_exchange twice, judge
// three times, npc_turn thirteen times, gm_answer twice. qp_exchange is the largest of them on every count.
// Refused the same day, six times out of six: the old world_turn (fixtures/old-world-schema.json).

export const ACCEPTED = { properties: 45, arrays: 5, objects: 11, nullable: 4, enumValues: 123, depth: 3, freeStrings: 21, listStrings: 5, bytes: 3711 };

/** What the live service answered to the old world_turn (status 400, type invalid_request_error). */
export const REAL_REFUSAL = "The compiled grammar is too large, which would cause performance issues. Simplify your tool schemas or reduce the number of strict tools.";

/**
 * Simple counts of a reply schema. `freeStrings` are text fields without a list of allowed values; `listStrings` are
 * those of them that stand inside a list. A list is a level of its own in `depth`.
 */
export function counts(schema) {
  const c = { properties: 0, arrays: 0, objects: 0, nullable: 0, enumValues: 0, depth: 0, freeStrings: 0, listStrings: 0, arraysInArrays: 0, optional: 0, unions: 0, bytes: JSON.stringify(schema).length };
  const walk = (node, depth, inList) => {
    if (node.anyOf) {
      c.unions++;
      if (node.anyOf.some((x) => x.type === "null")) c.nullable++;
      for (const x of node.anyOf) if (x.type !== "null") walk(x, depth, inList);
      return;
    }
    if (node.enum) c.enumValues += node.enum.length;
    else if (node.type === "string") { c.freeStrings++; if (inList) c.listStrings++; }
    if (node.type === "object") {
      c.objects++;
      c.depth = Math.max(c.depth, depth + 1);
      const required = new Set(node.required || []);
      for (const [key, value] of Object.entries(node.properties || {})) {
        c.properties++;
        if (!required.has(key)) c.optional++;
        walk(value, depth + 1, inList);
      }
    } else if (node.type === "array") {
      c.arrays++;
      if (inList) c.arraysInArrays++;
      c.depth = Math.max(c.depth, depth + 1);
      walk(node.items, depth + 1, true);
    }
  };
  walk(schema, 0, false);
  return c;
}

/** Why a schema is outside what the service has accepted; an empty list when it is inside. */
export function outside(schema) {
  const c = counts(schema);
  const out = Object.keys(ACCEPTED).filter((k) => c[k] > ACCEPTED[k]).map((k) => `${k} ${c[k]}, accepted so far at most ${ACCEPTED[k]}`);
  // a text field inside a list weighs twice: the grammar must allow it any number of times
  const weight = c.freeStrings + c.listStrings;
  const most = ACCEPTED.freeStrings + ACCEPTED.listStrings;
  if (weight > most) out.push(`text fields ${weight} with those in lists counted twice, accepted so far at most ${most}`);
  if (c.arraysInArrays) out.push(`${c.arraysInArrays} lists inside lists`);
  // the published limits (structured outputs, "Schema complexity limits")
  if (c.optional > 24) out.push(`${c.optional} optional fields, the published limit is 24`);
  if (c.unions > 16) out.push(`${c.unions} unions, the published limit is 16`);
  return out;
}

// The word limits of a kind against its token ceiling and the player's wait. Measured on the live calls of 28 December
// 2026: 1.98 tokens for each word of a reply (the JSON marks included), 95 tokens a second, about 3.3 seconds to the
// first token and up to 4 for a refused first try. Thinking at low effort: 317 tokens at most over 13 calls.
export const TOKENS_PER_WORD = 2;
export const TOKENS_PER_SECOND = 95;
export const START_SECONDS = 8;
export const THINKING = { low: 2000, medium: 2500 };

/** Why a kind can run into its ceiling or keep a player waiting; an empty list when it cannot. */
export function tooLong({ words, effort, maxTokens, waitLimit = 120 }) {
  const need = Math.ceil(words * TOKENS_PER_WORD) + THINKING[effort];
  const wait = maxTokens / TOKENS_PER_SECOND + START_SECONDS;
  const out = [];
  if (need > maxTokens) out.push(`${words} words need about ${need} tokens with thinking; max_tokens is ${maxTokens}`);
  if (wait > waitLimit) out.push(`max_tokens ${maxTokens} lets a player wait ${Math.round(wait)} seconds; the limit is ${waitLimit}`);
  return out;
}
