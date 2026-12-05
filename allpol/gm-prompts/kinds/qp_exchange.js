// Per-turn instruction for `qp_exchange` (GM-CONTRACT §5.2). Interpolates only the closed-list stage.
import { LIMITS } from '../../engine/gm-schemas.js';
import { FORM_GUIDE, JUDGE_STEPS, JUDGE_LIMITS } from './common.js';

export function qp_exchange(d) {
  const supp = d?.request?.stage === 'supplementary';
  const form = supp ? FORM_GUIDE.qp_supplementary : FORM_GUIDE.qp_question;
  return `This turn: a QUESTION PERIOD exchange, ${supp ? 'call 2 of 2: the SUPPLEMENTARY' : 'call 1 of 2: the QUESTION'}. Return a QPResult.

The player's document is ${form}${supp ? ' <request_data> previous holds the first question and the minister\'s reply; judge whether the supplementary follows from them.' : ''}

First write minister_reply (at most ${LIMITS.qp_exchange.ministerReplyWords} words): the answer of the minister on the card in <request_data> minister, in that minister's documented public register (real-people rules apply), as a 1979 minister would answer in the House: through Mr. Speaker, partisan where useful, deflecting where wise, never revealing Cabinet confidences, never conceding more than the facts force. A government minister answering a friendly question from the government side may welcome it; answering an opposition attack, defends. If it is the member's first question (maidenQuestion), the minister may begin with a courteous word of welcome. The heckleMood (quiet, lively, rowdy) colours the reply but changes no number. Set minister_npc_id to exactly the id on that card.

Then judge the player's ${supp ? 'supplementary' : 'question'} as a JudgeResult (the rubric column is QP: relevance weighs most).

${JUDGE_STEPS}

${JUDGE_LIMITS}

Finally:
- exchange_edge: who won the exchange in the eyes of the Gallery: "player", "even" or "minister". A sharp, answerable question met with a dodge is the player's; a vague question met with a crisp answer is the minister's.
- speaker_intervention: "none"; "order" if the question was out of order or the House erupted; "withdraw" if the member used unparliamentary language (then also set the unparliamentary flag).
- clip_worthy: true only if the exchange would lead the evening news; most are not.`;
}
