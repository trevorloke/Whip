// AllPol GM prompts (GM-CONTRACT §2). TEMPORARY HOME: these belong on the server and move there at merge
// (see README.md). engine/, ui/ and art/ must never import this folder.
//
// BIBLE_TEXT is the L0 system prompt: byte-stable, identical for every player and request (one cache entry for the
// site), built by tools/build-bible.mjs. KIND_INSTRUCTIONS[kind](d) is the mid-conversation per-turn system
// message; it may interpolate only closed-list values and integers from d (the request body's `data`).
export { BIBLE_VERSION, BIBLE_TEXT } from './bible.generated.js';
import { judge } from './kinds/judge.js';
import { qp_exchange } from './kinds/qp_exchange.js';
import { npc_turn } from './kinds/npc_turn.js';
import { world_turn } from './kinds/world_turn.js';
import { compact } from './kinds/compact.js';

export const KIND_INSTRUCTIONS = Object.freeze({ judge, qp_exchange, npc_turn, world_turn, compact });

export { OUTPUT_SCHEMAS, KIND_SETTINGS, SCHEMA_VERSION } from '../engine/gm-schemas.js';
