// AllPol GM prompts, server side (GM-CONTRACT §2). Nothing here is served to players: Cloudflare compiles
// functions/ into the API and never serves it as files.
//
// BIBLE_TEXT is the L0 system prompt (_lib/bible.js, bible@0.3): byte-stable, identical for every player and
// request kind but `world_turn`, which has a short one of its own (_lib/turnbook.js). KIND_INSTRUCTIONS[kind](d) is the per-turn system message; it may interpolate only closed-list
// values and integers from d (the request body's `data`). The judge's instruction is the server's own
// (_lib/judge.js, the calibrated smoke-slice judge); the others are written here.
export { BIBLE_VERSION, BIBLE_TEXT } from '../bible.js';
export { BIBLE_VERSION as GAME_BIBLE_VERSION, BIBLE_TEXT as GAME_BIBLE_TEXT } from './bible.generated.js';
import { judgeInstructions } from '../judge.js';
import { qp_exchange } from './kinds/qp_exchange.js';
import { npc_turn } from './kinds/npc_turn.js';
import { world_turn } from './kinds/world_turn.js';
import { compact } from './kinds/compact.js';
import { gm_answer } from './kinds/gm_answer.js';

export const KIND_INSTRUCTIONS = Object.freeze({ judge: judgeInstructions, qp_exchange, npc_turn, world_turn, compact, gm_answer });

export { OUTPUT_SCHEMAS, KIND_SETTINGS, SCHEMA_VERSION } from '../../../../../allpol/engine/gm-schemas.js';
