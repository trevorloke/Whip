// Per-turn instruction for `world_turn` (GM-CONTRACT §5.4): the few pieces the player reads at the end of a turn, as
// plain text fields. It names the fields this request has a slot for, from a closed list, and interpolates word limits
// and integers only. How each kind of piece is written, and the rules that never change, are in ../../turnbook.js.
import { WORLD_WORDS, worldFields } from '../../../../../../allpol/engine/gm-schemas.js';
import { intOf } from './common.js';

const W = WORLD_WORDS;
const NUMBER = ['no', 'one', 'two', 'three', 'four', 'five'];

export function world_turn(d) {
  const r = d?.request;
  const fields = worldFields(r);
  const has = (k) => fields.includes(k);
  const turned = Array.isArray(r?.you?.turning_point) && r.you.turning_point.length > 0;
  const weeks = intOf(Array.isArray(r?.turn?.weeks) ? r.turn.weeks.length : 2, 2, 12);
  const people = fields.filter((k) => k.startsWith('person_'));
  const stories = [1, 2, 3].filter((n) => has(`story_${n}_body`));
  const story = (n) => `story_${n}: ${has(`story_${n}_headline`) ? `headline at most ${W[`story_${n}_headline`]} words` : 'under the headline it carries'}${W[`story_${n}_deck`] ? `, deck at most ${W[`story_${n}_deck`]}` : ''}, body at most ${W[`story_${n}_body`]}.`;

  const guide = [
    `week_summary, at most ${W.week_summary} words, to "you": ${turned ? 'first turning_point, which changed where you stand; then ' : ''}the one thing you did that counted (wrote, seen_doing or hours_went_to) and how it landed; what it moved, and why; what was left undone; who is waiting now. Not a list of everything.`,
    people.length ? `${people.length > 1 ? `person_1 to ${people[people.length - 1]}, at most ${W.person_1} words each: the ${NUMBER[people.length]} people in people, in that order, one each` : `person_1, at most ${W.person_1} words: the person in people`}. Begin with the name as sent, then what he or she did (did) and why (because), speaking to "you". Keep the deed and the reasons as sent and say them in human terms, as the card would have it. You may quote what was said to the player: this page is for the player alone. Where see names another field, that is the same matter: let the two agree. No second deed, no praise, no advice.` : null,
    has('gm_advice') ? `gm_advice, at most ${W.gm_advice} words: a private word to "you" in two short paragraphs separated by a newline. First, one thing in the player's own words this turn that worked or did not, quoted from wrote, and how to do it better; if wrote is empty, the one choice that counted most. Then two things to do next turn, chosen only from can_do and still_open in advice, each with the reason it should work.` : null,
    has('letter_body') ? `letter_subject, at most ${W.letter_subject} words, opening with a capital letter, and letter_body, at most ${W.letter_body} words: the letter in letter, in that person's voice, about its purpose and what the two of them said and did. It ends on one request or question that a telephone call can answer.` : null,
    has('reply_1') ? `reply_1, at most ${W.reply_1} words: the answer in replies, by the person named there, to one point the player made in that post.${r?.replies?.[0]?.before?.length ? ' Others have answered before it (before): add something they did not say.' : ''}` : null,
    stories.length ? `The stories in stories, in that order, each for its paper, in its slant, by its writer. The news comes first, and no dateline: the page sets it. A deck adds a fact the headline does not have.${stories.every((n) => has(`story_${n}_headline`)) ? '' : ' A headline that a story carries has been printed: it stays, and nothing repeats it.'} A body is short paragraphs separated by a newline: after the news, somebody it touches and somebody who doubts it, what it rests on, and what comes next with its date. Where a story carries quotes, they are the player's own words: quote the first, word for word, and others as you need them, and let the paper put one hard question. ${stories.map(story).join(' ')}` : null,
    has('column') ? `column, at most ${W.column} words, by the columnist in column, in that voice and from that stance, in two or three paragraphs separated by a newline: one argument on the subject from the facts, a turn the reader did not expect, and a last line with bite.` : null,
    has('world_desk') ? `world_desk, at most ${W.world_desk} words: one or two items from world.facts, as the wire would send them, without datelines.` : null,
  ].filter(Boolean);

  return `This turn: the END OF THE TURN${weeks > 2 ? `, a long one of ${weeks} weeks` : ''}. Code has already decided everything that happened. You write the words the player reads about it. Return one object of plain text fields, in the order of the schema.

Write these fields: ${fields.join(', ')}. Every other field is "".

WHAT YOU MAY USE
1. Only what <request_data>, <recent_state> and <campaign_record> say. Add no number, vote, date, result, deed or quotation. If something is missing, leave it out: a shorter field is better than a guess.
2. What was asked has been asked, and what was announced has been announced. Do not report that it has happened.
3. What passed between the player and a person in private stays private. A paper may print what that person wants, in new words said to the paper, and never says that the player was told so. What the player told that paper is the paper's to use. A piece in wrote marked private was not for the public: no paper knows of it, and only the summary and the private word may speak of it.
4. Small local colour is yours: a resident with a name, a street and an opinion. What a named person from the data did or decided is not.
5. Real people: politics only, and only acts and positions that were sent. No words in quotation marks that were not sent, no private life, no wrongdoing.
6. English throughout; keep French names, mastheads and ridings. Dates as 4 June 1979. No dashes as punctuation. Never a word about a game, a simulation, or history having gone another way.

THE PLAYER'S PAST. <campaign_record> player may carry styledAs (how the press and the House describe the player), record, recordPeople (people from those years), expectation, oldColours (an earlier party), presentOffice and newlyTold (a part of the past that has just become public). It is settled fact. On first mention in a story use styledAs once, where it is given, and hold the player to what the record says on the files it touches; what is in newlyTold is news. Nothing in untold is known: say nothing of it, and never add to the record, not an office, a date, a deed, a scandal or a relationship. player.membership says where the player stands with the parties: an independent has no caucus, no whip, no leader and no party line, and nobody is called by a party they have left.

HOW TO WRITE
Plain, exact and dry, with room for one joke. Every field holds something that was true only in this turn. No two fields open alike, and none repeats another's sentence. Do not reuse a headline from <recent_state>. Shorter than the limit is welcome.

THE FIELDS
${guide.join('\n')}${weeks > 2 ? `

The turn covers ${weeks} weeks: the summary says what changed over the whole stretch, and the people and the stories may come from any of its weeks.` : ''}`;
}
