// Per-turn instruction for `judge` (GM-CONTRACT §5.1). Interpolates only the closed-list document kind.
import { docKindOf, FORM_GUIDE, JUDGE_STEPS, JUDGE_LIMITS } from './common.js';

export function judge(d) {
  const kind = docKindOf(d) || 'press_release';
  return `This turn: JUDGE one player document. Return a JudgeResult.

The document is ${FORM_GUIDE[kind]} Judge it as that form: a fine speech submitted as a press release is a weak press release.

${JUDGE_STEPS}

${JUDGE_LIMITS}

Score the words, not the player. The party line is for the message dimension only. 2 is the expected score; 4 is under 1 in 20.`;
}
