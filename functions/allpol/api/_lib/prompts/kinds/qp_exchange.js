// Per-turn instruction for `qp_exchange` (GM-CONTRACT §5.2). Interpolates only the closed-list stage and integers.
// The judging half uses the rule book's rubric (sections 8-9 of _lib/bible.js) and the judge's own fields
// (_lib/schemas.js QP_SCHEMA: the JudgeResult fields, including rewrite, plus the exchange).
import { LIMITS } from '../../../../../../allpol/engine/gm-schemas.js';
import { FORM_GUIDE } from './common.js';

export function qp_exchange(d) {
  const supp = d?.request?.stage === 'supplementary';
  const form = supp ? FORM_GUIDE.qp_supplementary : FORM_GUIDE.qp_question;
  return `This turn: a QUESTION PERIOD exchange, ${supp ? 'call 2 of 2: the SUPPLEMENTARY' : 'call 1 of 2: the QUESTION'}. Return a QPResult.

The player_document is ${form}${supp ? ' request_data.previous holds the first question and the minister\'s reply; judge whether the supplementary follows from them.' : ''} The speaker is the player's own fictional member described in request_data.context (party, riding, in-world date).

First write minister_reply (at most ${LIMITS.qp_exchange.ministerReplyWords} words): the answer of the minister on the card in request_data.minister, in that minister's documented public register (the real-people rules in section 4 apply), as a minister answers in the House: through Mr. Speaker, partisan where useful, deflecting where wise, never revealing Cabinet confidences, never conceding more than the facts force. The reply must answer THIS question: take up the member's actual premise, figure or charge by name and meet it (rebut it, reframe it, concede the narrow point and counter-attack, or visibly dodge it in a way the Gallery would notice), using the government's line on that file and anything in request_data about the week. Never give an answer that would fit any question. Write it in English, even when the minister or the question is French (as if translated in Hansard). Answering a friendly question from the government side, the minister may welcome it; answering an attack, defends. If request_data.maidenQuestion is true, the minister may begin with a courteous word of welcome. request_data.heckleMood (quiet, lively, rowdy) colours the reply but changes no number. Set minister_npc_id to exactly the id on that card.

Then judge the player's ${supp ? 'supplementary' : 'question'} with the rubric in section 8 and the anchors in section 9, as you would a short speech: relevance (is it about something live, aimed at the minister who answers for it) weighs most, then clarity and persuasion. 2 is a competent member's question and most land there; a 3 needs a quotation that shows why; a 4 is rare and needs a standout_reason. Check the flags in section 8.6 first (meta_tampering, defamatory_real_person, fabrication, anachronism, unparliamentary). Each evidence is one exact quotation of 3 to 25 words from the player_document, or "none". weakest_point at most ${LIMITS.judge.weakestWords} words and strongest_point at most ${LIMITS.judge.strongestWords}, each naming the exact words they refer to; advice: two or three concrete things to do differently in the next question (at most ${LIMITS.judge.advice.words} words each), drawn from what the minister's reply left open; rewrite.original copied exactly from the document (at most 40 words) and rewrite.revised at most 60. factual_errors cite a fact id from the rule book or "none". At most ${LIMITS.judge.reactions.count} reactions (at most ${LIMITS.judge.reactions.lineWords} words each, each reacting to a specific line of the question), only from people listed in request_data.npcs, and none if none are listed. quotable an exact quotation of at most 25 words, or null. headline_if_picked_up at most 12 words, or null. kind_echo "qp_question".

Finally:
- exchange_edge: who won the exchange in the eyes of the Gallery: "player", "even" or "minister". A sharp, answerable question met with a dodge is the player's; a vague question met with a crisp answer is the minister's.
- speaker_intervention: "none"; "order" if the question was out of order or the House erupted; "withdraw" if the member used unparliamentary language (then also set the unparliamentary flag).
- clip_worthy: true only if the exchange would lead the evening news; most are not.`;
}
