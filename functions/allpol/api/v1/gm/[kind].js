// POST /allpol/api/v1/gm/:kind — one game-master request, streamed as SSE.
// Kinds (DESIGN §13.2): judge, qp_exchange, npc_turn, world_turn, narrate, compact, bio_check, gm_answer.
// Other methods fall through to the catch-all 404.
import { handleGm } from "../../_lib/gm.js";

export const onRequestPost = handleGm;
