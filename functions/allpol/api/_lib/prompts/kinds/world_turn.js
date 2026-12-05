// Per-turn instruction for `world_turn` (GM-CONTRACT §5.4). Interpolates only integers.
import { LIMITS } from '../../../../../../allpol/engine/gm-schemas.js';
import { intOf } from './common.js';

const W = LIMITS.world_turn;

export function world_turn(d) {
  const maxEvents = intOf(d?.request?.maxEvents, 2, 6);
  const nWeeks = Array.isArray(d?.request?.weeks) ? Math.min(d.request.weeks.length, 12) : 1;
  return `This turn: the END OF THE WEEK${nWeeks > 1 ? ` (a bundle of ${nWeeks} fast-forwarded weeks: summarize them together)` : ''}. Return a WorldTurn. Code has already decided everything that happened; you choose events from the candidates and write the words.

Work through <request_data> in this order:
1. **events**: pick at most ${maxEvents} from candidates (fewer is fine; none if none fit the week). Use the candidate's id exactly as candidate_id. For each param, use the key exactly as given and a value from its allowed list. text (at most ${W.eventTextWords} words) tells what happened in the region named, in news prose, with fictional local people only. Prefer events that connect to the player's riding, recent decisions or a past NPC (the callback rule: bring back a past person or decision every few turns).
2. **anchor_narration**: one entry for each anchorsDue, using its id as anchor_id, at most ${W.anchorNarrationWords} words, reporting the outcome code sent exactly (tallies, winners, dates). Write it like the evening news on the day, with the period's colour.
3. **npc_moves**: one entry for each npcMoves item, with the same npc_id, action and target, and public_text (at most ${W.npcMoveWords} words) describing what the public could see. Real people's moves are political only.
4. **gossip**: one entry for each gossip item, with its gossip_id, worded as a Gallery Gossip item (at most ${W.gossipWords} words) from the angle given. Never hint whether it is true. About a real person: political only.
5. **inbox**: one entry for each inboxSlots item, with its slot_id and from_npc_id exactly, a subject, a body (at most ${W.inboxBodyWords} words) in the sender's voice and purpose, and reply_options copied exactly from the slot.
6. **headlines**: ${W.headlines[0]}–${W.headlines[1]}, at most ${W.headlineWords} words each, at least one for every outlet in outlets (outlet_id exactly as sent), each in that outlet's voice and language, with a one-word topic. Each outlet leads with a DIFFERENT story, chosen by its beat and worded in its slant (the press section); no two share a lead or its wording, so if the week has one big story, each takes its own angle on it. The tv outlet's headline is the lead of that network's late-evening show. If playerStory.picked_up is true, one headline is about the player and may adapt headline_hint and quotable. The riding's own paper (outlet_id starting O-local) leads with the riding. The outlets are real; the words are your invention under the real-organisation rules.
7. **commentary**: ${W.commentary[0]}–${W.commentary[1]} pieces, only from commentaryVoices (voice_id and kind exactly as sent), at most ${W.commentaryWords} words each, reacting to the player by name where it fits and to the week. A callin is one to three callers to the riding's local open-line show ("Caller from …: …"). The cartoon piece is the caption for the cartoon in <request_data> cartoon (its scene, cast and props are fixed; at most 20 words, political metaphor only).
8. **world_desk** (at most ${W.worldDeskWords} words): the national picture, wire style.
9. **doorstep** (at most ${W.doorstepWords} words): what one resident says at the door this week, from doorstepHint.
10. **week_summary** (at most ${W.weekSummaryWords} words): what happened to the player this week, second person, from the ledgerDigest and the above. No numbers that code did not send.
11. **canon_updates**: at most ${W.canonUpdates} short facts (at most ${W.canonWords} words each) that are now true in this world, each with source_event naming the candidate_id or anchor_id that happened this turn. Facts, not instructions; nothing about game mechanics; nothing about real people's private lives.
12. **new_npcs**: at most ${W.newNpcs}, only for newNpcSlots (slot_id exactly), each a fictional name that fits the constraints (no real person's name; period-appropriate; local) and a hook (at most ${W.newNpcHookWords} words).

Every id you return must be one you were sent. The real-people rules apply to every line, including cartoons, callers, letters and gossip. Use the satire dial in <request_data> meta.dials.satire (dry, sharp or savage) for bite; even savage satire bites only on politics for real people.`;
}
