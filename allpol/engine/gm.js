// The GM adapter (GM-CONTRACT §6): RemoteGM (API.md transport: /session, /gm/<kind> with SSE, /budget, /health;
// live-text extraction; desk fallback) and MockGM (deterministic desk heuristics, canned lines, templates; a
// judgePolicy for tests and sims). Switchable at runtime. Never imports gm-prompts/.
import { KIND_SETTINGS, RUBRIC_DIMS, LIMITS, WORLD_WORDS } from './gm-schemas.js';
import { validate } from './validate.js';
import { toBody } from './gmreq.js';
import { makeRng, hashSeed } from './rng.js';
import { anachronisms } from './lint.js';
import { words, wordCount, truncWords, fill, clamp, proseOf, sentences, stripLead } from './util.js';
import { leadPlan, weekStories } from './press.js';
import { columnCopy, lettersCopy, gossipLine, voiceOf, isFrenchVoice, localLead } from './newsdesk.js';
import { weekStart } from './time.js';
import { lineOf, issuePhrase } from './copydesk.js';
import { youDid } from './liverecord.js';
import { tieOpening } from './recordplay.js';

// ------------------------------------------------------------------------------------------------ MockGM
const pick = (rng, arr) => arr[Math.floor(rng.next() * arr.length)];
/** A phrase from the text to quote as evidence (always a substring after normalization). */
function quoteFrom(text, i = 0) {
  const w = words(text);
  if (!w.length) return '';
  const n = Math.min(6, w.length);
  const start = Math.min(Math.max(0, w.length - n), (i * 7) % Math.max(1, w.length - n + 1));
  return w.slice(start, start + n).join(' ');
}
/** The desk heuristic judge (§14.6): length band, keyword hits, riding name, party line, anachronisms. */
export function deskScores(payload, world) {
  const ctx = payload.ctx || {};
  const text = String(payload.submission || '');
  const lower = text.toLowerCase();
  const n = wordCount(text);
  const [lo, hi] = ctx.brief?.wordBand || [50, 400];
  const lenOk = n >= lo && n <= (ctx.brief?.cap || hi * 1.2);
  const sentences = text.split(/[.!?]+/).filter((s) => s.trim()).length || 1;
  const avgLen = n / sentences;
  const issueHits = (ctx.weekIssues || []).filter((i) => lower.includes(String(i).replace(/_/g, ' ').split(' ')[0])).length;
  const riding = ctx.riding && lower.includes(String(ctx.riding).toLowerCase().split(/[—–-]/)[0].trim());
  const lineWords = String(ctx.brief?.partyLine || '').toLowerCase().split(/\W+/).filter((w) => w.length > 5);
  const lineHits = lineWords.filter((w) => lower.includes(w)).length;
  const anach = world ? anachronisms(world, text, payload.meta?.date || '1979-06-04').length : 0;
  const base = lenOk ? 2 : n < lo / 2 ? 0 : 1;
  const s = {
    clarity: clamp(base + (avgLen < 25 ? 1 : 0) - (avgLen > 40 ? 1 : 0), 0, 3),
    message: clamp(base + (lineHits > 1 ? 1 : 0), 0, 3),
    relevance: clamp(base + (issueHits ? 1 : 0) + (riding ? 1 : 0) - 1, 0, 3),
    persuasion: clamp(base, 0, 3),
    audience_fit: clamp(base + (riding ? 1 : 0) - (anach ? 1 : 0), 0, 3),
    authenticity: clamp(base - (anach ? 1 : 0), 0, 3),
  };
  return { scores: s, flags: [...(n < lo / 2 ? ['too_short'] : []), ...(anach ? ['anachronism'] : []), ...(riding ? ['local_hook'] : [])] };
}
// The desk's notes come from the scores it gave: the strongest and weakest dimensions, the flags, the brief.
const DIM_PRAISE = {
  clarity: ['The sentences are short and plain; nobody has to read a line twice.', 'It reads cleanly, one idea to a sentence.'],
  message: ['It carries the party line without sounding like a press office.', 'The message is on the line the whip wanted.'],
  relevance: ['It is about this week, not last month.', 'It hangs on the story everyone is already talking about.'],
  persuasion: ['It makes a case rather than a complaint.', 'There is an argument here a fence-sitter could follow.'],
  audience_fit: ['It is pitched at the people who will actually read it.', 'The tone suits the room.'],
  authenticity: ['It sounds like you and like 1979.', 'Nothing in it rings false for the period.'],
};
const DIM_CRITIQUE = {
  clarity: ['Some sentences run long; break them up.', 'Too many clauses per sentence. Cut.'],
  message: ['The party line is missing. Say what the caucus wants said.', 'It wanders off the message the whip sent round.'],
  relevance: ['Nothing ties it to this week\'s news.', 'It could have been written any week. Name what is in the papers.'],
  persuasion: ['It states a position but never argues for it.', 'Give the reader one reason to agree.'],
  audience_fit: ['It is not clear who this is for.', 'Write for the people who will read it, not for the Gallery.'],
  authenticity: ['A phrase or two does not belong in 1979.', 'It sounds more like a briefing note than a Member.'],
};
const sentencesOf = (text) => sentences(text).map((x) => stripLead(x).trim()).filter((x) => wordCount(x) >= 3);
const NUMBERY = /\d|\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|per cent|percent|half|dozen)\b/i;
const BOILER = /^(for immediate release|my question is for|i rise today|the member will raise|i thank the)|will raise the matter|question is for the/i;
const ASKS = /\b(call(s|ed)? on|urg(e|es|ed)|ask(s|ed|ing)?|demand(s|ed)?|propos(e|es|ed)|move that|should|must|will the (minister|prime minister|government)|when will|commit)\b/i;
// a passage quoted back inside the desk's own quotation marks carries no double quotes of its own
const head = (t, n = 9) => { const w = words(String(t || '').replace(/["“”]/g, '')); return w.slice(0, n).join(' ') + (w.length > n ? '…' : ''); };
// the copy without its furniture (util.js proseOf), and without a dateline left standing in the middle of it
const bareOf = (text) => proseOf(text).replace(/(?<=\w )\b[A-Z]{3,}(?:,\s*[A-Z][a-z.]+)?\s*[—–]\s*/g, '');
/** The sentence of a piece most worth quoting: a whole sentence, never a fragment or a dateline. */
function bestSentence(text, maxWords = 30) {
  const sents = sentencesOf(bareOf(text)).filter((x) => x !== x.toUpperCase() && wordCount(x) >= 6);
  if (!sents.length) return '';
  const score = (x) => (NUMBERY.test(x) ? 3 : 0) + (BOILER.test(x) ? -6 : 0) + (wordCount(x) > maxWords ? -4 : 0) - Math.abs(wordCount(x) - 14) / 6 + (/\?$/.test(x) ? -1 : 0);
  const b = sents.slice().sort((a, c) => score(c) - score(a))[0];
  return b.replace(/^["“]|["”]$/g, '');
}
/** The desk's read, tied to the player's own words (owner feedback 7 Dec: never generic): the passage, the reason, the fix. */
function deskNotes(payload, scores, flags, rng, world = null) {
  const ctx = payload.ctx || {};
  const text = String(payload.submission || '');
  const n = wordCount(text);
  const [lo, hi] = ctx.brief?.wordBand || [50, 400];
  const sents = sentencesOf(bareOf(text));
  const longest = sents.slice().sort((a, b2) => wordCount(b2) - wordCount(a))[0] || '';
  const lineScore = (x) => (NUMBERY.test(x) ? 3 : 0) + (/["“”]/.test(x) ? 2 : 0) + (BOILER.test(x) ? -6 : 0) - Math.abs(wordCount(x) - 14) / 6;
  const ranked0 = sents.slice().sort((a, b2) => lineScore(b2) - lineScore(a));
  const punchy = ranked0[0] || sents[0] || '';
  const town = ctx.riding ? String(ctx.riding).split(/[—–]/)[0].trim() : null;
  const wk0 = (ctx.weekIssues || [])[0] ? String(ctx.weekIssues[0]).replace(/_/g, ' ') : null;
  const lowText = text.toLowerCase();
  const issue = ctx.brief?.issue ? String(ctx.brief.issue).replace(/_/g, ' ') : wk0 && wk0.toLowerCase().split(/[^\p{L}]+/u).some((w) => w.length > 5 && lowText.includes(w)) ? wk0 : null;
  const line = ctx.brief?.partyLine ? String(ctx.brief.partyLine).split(/(?<=[.!?])\s+/)[0] : null;
  const year = String(payload.meta?.date || '1979').slice(0, 4);
  const anach = world ? anachronisms(world, text, payload.meta?.date || '1979-06-04')[0]?.term : null;
  const ranked = RUBRIC_DIMS.map((d) => [d, scores[d] ?? 2]).sort((a, b2) => b2[1] - a[1]);
  const [bestDim, bestScore] = ranked[0];
  const [worstDim, worstScore] = ranked[ranked.length - 1];
  const kind = ctx.docKind || payload.docKind || 'document';
  // a reporter's copy is read as an editor reads it: no party line to carry, no riding to name
  const press = ['news_story', 'column'].includes(kind) || /press gallery|reporter|columnist|broadcaster/i.test(String(ctx.role || ''));
  const FIX = {
    clarity: longest && wordCount(longest) > 28 ? `The sentence beginning "${head(longest)}" runs to ${wordCount(longest)} words. Split it in two and put the point in the first half.` : `Your opening, "${head(sents[0] || text)}", takes too long to arrive. Lead with the news, then explain it.`,
    message: press ? `It is not clear what the story is. Say in one sentence, near the top, what happened and why it matters, before "${head(sents[1] || sents[0] || text, 6)}".` : line ? `The party's line is missing. It is: "${head(line, 22)}" Say it once, in your own words, near the top.` : `It never says where your party stands. One sentence of position, near the top, before "${head(sents[1] || sents[0] || text, 6)}".`,
    relevance: issue ? `Nothing ties it to this week. ${cap(issue)} is in every paper: name it in your first paragraph, then say what you want done.` : `"${head(sents[0] || text)}" could have been written any week. Hang it on something that happened in the last few days.`,
    persuasion: press ? `The reader is told, not shown. After "${head(sents[Math.min(1, sents.length - 1)] || text, 7)}", put a named source and a figure.` : `You state a position but give the reader no reason. After "${head(sents[Math.min(1, sents.length - 1)] || text, 7)}", add one figure or one example from ${town || 'the riding'}.`,
    audience_fit: press ? `Who is "${head(sents[0] || text, 7)}" written for? A reader outside Ottawa needs the stakes in the second paragraph, not the tenth.` : town && !flags.includes('local_hook') ? `It never mentions ${town}. Put a local name, place or number in the first two sentences, or the weekly will not run it.` : `It is not clear who "${head(sents[0] || text, 7)}" is written for. Pick the reader and speak to them.`,
    authenticity: anach ? `"${anach}" does not belong in ${year}. A Gallery reporter will notice; find the period word.` : wordCount(longest) > 30 ? `"${head(longest || text, 8)}" is written, not spoken. Read it aloud and cut where you run out of breath.` : `It is correct and a little bloodless. One sentence in your own voice, about a person you have actually ${press ? 'spoken to' : 'met'}${town && !press ? ` in ${town}` : ''}, would make it yours.`,
  };
  let weakest;
  if (flags.includes('too_short')) weakest = `At ${n} words it is too thin to do the job; the brief wants ${lo} to ${hi}. You have the opening ("${head(sents[0] || text, 7)}"); now add the fact and the ask.`;
  else if (n > (ctx.brief?.cap || hi * 1.2)) weakest = `At ${n} words it runs long; the brief wants ${lo} to ${hi}. Start by cutting the sentence beginning "${head(longest, 7)}".`;
  else if (flags.includes('anachronism')) weakest = FIX.authenticity;
  else if (worstScore >= 3) weakest = `Hard to fault. If anything goes, it is the sentence beginning "${head(longest, 7)}": the piece is stronger without it.`;
  else weakest = FIX[worstDim];
  let strongest;
  if (bestScore <= 1) strongest = n ? `"${head(punchy, 10)}" is the line to build on. Everything else should serve it.` : 'Nothing yet.';
  else {
    const WHY = { clarity: 'it says one thing and says it plainly', message: press ? 'it tells the reader what the story is' : 'it carries the party line without sounding like a press office', relevance: 'it is about this week, not last month', persuasion: 'it gives a reason, not just a position', audience_fit: 'it is pitched at the people who will actually read it', authenticity: `it sounds like you and like ${year}` };
    strongest = `Your best line is "${head(punchy, 24)}": ${!press && flags.includes('local_hook') && town && new RegExp(town, 'i').test(punchy) ? `it names ${town}, and the people at home will notice` : WHY[bestDim]}.`;
  }
  // concrete next steps, most valuable first
  const advice = [];
  const has = (re) => re.test(text);
  if (!NUMBERY.test(text)) advice.push('Add one figure: a dollar amount, a date, a number of jobs or families. There is not a single number in it.');
  else if (!has(/\d/) && !/^qp_/.test(kind)) advice.push('Put your strongest number in figures and move it into the first two sentences; an editor skims for digits.');
  if (/^qp_/.test(kind) && !has(/\?/)) advice.push('End with a direct question the minister must answer: "Will the minister…?" A statement is not a question.');
  if (['press_release', 'statement'].includes(kind) && !has(/["“”]/)) advice.push('Put one sentence in quotation marks under your own name. Papers print quotations; they paraphrase everything else.');
  if (press && !has(/["“”]/)) advice.push('Nobody is quoted. Put one named person in quotation marks, from your notebook, in the first three paragraphs.');
  if (press && kind === 'news_story' && /\b(I think|I believe|in my view|clearly|obviously)\b/i.test(text)) advice.push('Your own opinion is in a news story. Take it out, or give it to someone you can name.');
  if (!press && town && !flags.includes('local_hook') && !/^qp_|cabinet|caucus/.test(kind)) advice.push(`Name ${town} and one person, place or employer in it. A local name is what gets the piece into the weekly.`);
  if (!press && !ASKS.test(text)) advice.push('Say what you want done, by whom and by when. At the moment it describes a problem and stops.');
  if (press && !has(/\b(said|told|according to|asked|replied)\b/i)) advice.push('Attribute it. Who said so, and to whom? A fact without a source is a rumour in print.');
  if (worstScore < 3 && advice.length < 3 && FIX[worstDim] !== weakest) advice.push(FIX[worstDim]);
  if (/^qp_/.test(kind) && advice.length < 3) advice.push(`Have the supplementary ready before you stand. If the minister dodges, repeat ${(text.match(/\$[\d,.]+|\d[\d,.]*\s?(?:per cent|jobs|families)/) || ['your figure'])[0]} and ask for a date.`);
  if (!press && !/^qp_/.test(kind) && advice.length < 2 && issue) advice.push(pick(rng, [
    `Follow it up: one more piece on ${issue} next week, with one fact this one did not have, makes it a campaign instead of a statement.`,
    `Take ${issue} to the people it touches: one meeting, one photograph, and one quotation from somebody who is not you.`,
    `Find the ally on ${issue} you do not have yet: someone on another bench, or outside politics, who will say it with you.`,
    `Give ${issue} a date: say when you will come back to it and what you will want by then, so the papers can hold someone to it.`,
  ]));
  if (press && advice.length < 2) advice.push('Ring the other side before you file. One line from the people the story is about makes it harder to deny.');
  if (advice.length < 2) advice.push(`Read "${head(longest || sents[0] || text, 8)}" aloud. If you run out of breath, so will the reader; cut until you do not.`);
  void rng;
  return { weakest_point: truncWords(weakest, LIMITS.judge.weakestWords), strongest_point: truncWords(strongest, LIMITS.judge.strongestWords), advice: advice.slice(0, LIMITS.judge.advice.count).map((x) => truncWords(x, LIMITS.judge.advice.words)) };
}
const cap = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);
const REACT_ON = {
  high: ['"{q}" I wrote that down. It will be repeated.', 'I showed "{q}" to two colleagues before lunch. Both asked who wrote it.', '"{q}" That is the sentence the other side will have to answer.'],
  mid: ['"{q}" is the part that works. The rest is scaffolding; take some of it down.', 'I see where "{q}" is going. Get there faster next time.', 'There is a good piece hiding behind "{q}". Cut most of what comes before it.'],
  low: ['What did you mean by "{q}"? I have read it three times.', '"{q}" will be quoted back at us, and not kindly.', 'Before the next one goes out, read "{q}" aloud to someone who does not work here.'],
};
function deskReactions(payload, text, tone, rng) {
  const voices = (payload.ctx?.reactionVoices || []).slice(0, 2);
  const sents = sentencesOf(text).map((x) => x.replace(/^(Mr\.|Madam)\s+Speaker\s*[,:.!]?\s*/i, '')).filter((x) => !BOILER.test(x));
  const ranked = sents.slice().sort((a, b2) => (NUMBERY.test(b2) ? 1 : 0) - (NUMBERY.test(a) ? 1 : 0) || Math.abs(wordCount(a) - 13) - Math.abs(wordCount(b2) - 13));
  const pool = REACT_ON[tone] || REACT_ON.mid, off = Math.floor(rng.next() * pool.length);
  return voices.map((v, i) => { const q = ranked[i] || ranked[0]; return { npc_id: v.id, line: truncWords(q ? pool[(off + i) % pool.length].replace('{q}', head(q.replace(/["“”]/g, '').replace(/[.!?]+$/, ''), 12)) : pick(rng, REACT[tone]), LIMITS.judge.reactions.lineWords) }; });
}
const REACT = { high: ['That one will be read in caucus.', 'Good work. Keep it up.', 'You can quote me: well done.'], mid: ['Not bad. It needs another pass.', 'Serviceable. The next one sharper.', 'It will do.'], low: ['We need to talk about this one.', 'Was this written in the car?', 'I have seen better from you.'] };
// The minister answers in the first person, in the House's manner, from the government's line on the question's file.
const QP_OPEN = ['Mr. Speaker,', 'Mr. Speaker, the honourable member', 'Mr. Speaker, I thank the honourable member for the question, but'];
const QP_BODY = {
  even: ['the government has been clear on {file}: we are acting, and the House will have our proposals in due course.', 'I would remind the honourable member that on {file} this government has done more in six months than the last one did in eleven years.'],
  player: ['I will take the question as notice and report back to the House.', 'the matter of {file} is under active review, and I will not anticipate the decision of the Cabinet.'],
  minister: ['the honourable member is mistaken about {file}, and I will be happy to send over the figures.', 'if the honourable member had read the statement I made on {file} last week, the question would not need asking.'],
};
function ministerReply(m, file, edge, rng, question = '', govLine = null) {
  const open = pick(rng, QP_OPEN);
  let body = pick(rng, QP_BODY[edge] || QP_BODY.even).replace('{file}', file);
  if (open.endsWith('member')) body = /^the honourable member /.test(body) ? body.replace(/^the honourable member /, '') : body.replace(/^(I |the |if )/, (x) => ({ 'I ': 'will know that I ', 'the ': 'will know that the ', 'if ': 'should know that if ' })[x]);
  // take up what was actually asked: the question's own words, a figure it cited, then the government's line on the file
  const qs = sentencesOf(question).filter((x) => /\?$/.test(x));
  const asked = (qs[qs.length - 1] || '').replace(/^(Mr\.|Madam)\s+Speaker\s*[,:.!]?\s*/i, '').replace(/\?$/, '');
  const fig = (String(question).match(/\$\d[\d,.]*(?:\s?(?:million|billion))?(?:\s(?:more\s)?a\s(?:month|week|year))?|\b\d[\d,.]*\s(?:million|billion|jobs|families|dollars)\b/) || [])[0];
  const took = asked ? pick(rng, [`The honourable member asks, in the member's own words, "${head(asked, 18)}".`, `The question was "${head(asked, 18)}", and it deserves a plain answer.`, `"${head(asked, 16)}": that is what the honourable member wants to know.`]) : '';
  const figure = fig && fig.trim().length > 1 ? pick(rng, [` The member cites ${fig.trim()}; I would want to see how that was arrived at before I accept it, and I invite the member to table the calculation.`, ` As for ${fig.trim()}, my officials will look at the member's arithmetic, and I will report what they find.`]) : '';
  const lineBit = govLine ? ` ${pick(rng, ['The government\'s position is on the record:', 'Let me repeat what this government has said:', 'The policy has not changed:'])} ${String(govLine).split(/(?<=[.!?])\s+/)[0]}` : '';
  return `${open} ${body}`.replace(/\s+/g, ' ') + (took ? ` ${took}` : '') + figure + lineBit;
}
/** The government's line on what was asked: the brief's issue, else the live issue the question's own words name. */
function govLineFor(world, payload, text, m) {
  if (!world) return null;
  const lower = String(text).toLowerCase();
  const label = payload.ctx?.brief?.issue;
  const byWords = (world.issues || []).map((i) => [i, String(i.title || '').toLowerCase().split(/\W+/).filter((w) => w.length > 4 && lower.includes(w)).length]).sort((a, b2) => b2[1] - a[1])[0];
  const iss = (byWords && byWords[1] > 0 ? byWords[0] : null) || (world.issues || []).find((i) => i.title === label || i.id === label);
  const gov = m?.party || 'PC';
  return iss ? lineOf(world, iss.id, gov) : null;
}
function judgeResult(payload, world, scores, flags, rng, kind) {
  const text = String(payload.submission || '');
  const any4 = Object.values(scores).some((x) => x === 4);
  const avg = Object.values(scores).reduce((a, b) => a + b, 0) / Math.max(1, Object.values(scores).length);
  const notes = deskNotes(payload, scores, flags, rng, world);
  const tone = avg >= 2.5 ? 'high' : avg >= 1.5 ? 'mid' : 'low';
  const out = {
    kind_echo: payload.ctx?.docKind || 'document', lang: 'en',
    scores: Object.fromEntries(RUBRIC_DIMS.map((d, i) => [d, { score: scores[d] ?? 2, evidence: quoteFrom(text, i) }])),
    risk: Math.min(3, Math.floor(rng.next() * 2)), french_quality: payload.lang === 'fr' ? 2 : null, flags,
    factual_errors: [], ...notes,
    standout_reason: any4 ? 'A line the Gallery will quote.' : null, topics: (payload.ctx?.weekIssues || []).slice(0, 2),
    reactions: deskReactions(payload, text, tone, rng),
    quotable: truncWords(bestSentence(text, LIMITS.judge.quotableWords), LIMITS.judge.quotableWords) || null, headline_if_picked_up: null,
  };
  if (kind === 'qp_exchange') {
    const m = payload.ctx?.minister;
    const edge = avg >= 2.6 ? 'player' : avg >= 1.6 ? 'even' : 'minister';
    const file = String(payload.ctx?.file || payload.ctx?.brief?.issue || 'this file').replace(/^the government$/, 'this file');
    return {
      minister_reply: truncWords(ministerReply(m, file, edge, rng, text, govLineFor(world, payload, text, m)), LIMITS.qp_exchange.ministerReplyWords),
      minister_npc_id: m?.id || 'npc_unknown', ...out,
      exchange_edge: edge, speaker_intervention: rng.next() < 0.08 ? 'order' : 'none', clip_worthy: avg >= 2.8 && rng.next() < 0.5,
    };
  }
  return out;
}
const INTENT_BY_MOOD = { friendly: ['warmer', 'no_change', 'wants_something', 'offers_deal'], neutral: ['no_change', 'wants_something', 'offers_deal', 'warmer'], guarded: ['no_change', 'cooler', 'refuses'], hostile: ['cooler', 'refuses', 'ends_meeting'] };
// ------------------------------------------------------------------------------------------------ an interview (desk)
// A politician interviewed by a Gallery reporter answers the question: a position in the first sentence, a reason
// with something of the week in it, and where the answer stops. No bargaining: a reporter is offered no deals.
const IV_PRINCIPLE = {
  PC: ['We said in the campaign that the country had to live within its means, and nothing since has changed my mind', 'This party believes the provinces are partners, not branch offices, and governs or opposes on that footing', 'Canadians were promised a government that listens, and I intend to see that they have one'],
  LIB: ['This party built the instruments that hold the country together, and it will not see them run down', 'A strong national government is not an accident of history; it is why there is a country to argue about', 'We will be judged on whether ordinary families are better off, and that is the right test'],
  NDP: ['Somebody in that House has to speak for people who work for wages, and it falls to us', 'The two old parties trade places and the same people pay; we intend to change who pays', 'We would rather be right early than popular late'],
  SC: ['Our people sent us to Ottawa to speak for the regions, and that is all we have ever done', 'Money should serve families and not the other way round; we have said it for forty years', 'We are few, and we are listened to when the count is close'],
};
const IV_TOPIC = [
  [/budget|estimates|spending|tax/i, (b) => (b.inGov ? [`The budget will ask something of everyone, and I will defend every line of it`, `There is no painless budget with inflation at ${b.facts.pi} per cent, and the government will not pretend there is`] : [`We will read the budget before we judge it, but nothing I have heard suggests we can vote for it`, `A budget is a choice about who pays, and I expect this government to choose the people who always pay`])],
  [/leader|leadership|convention|caucus|revolt|unity in/i, (b) => (b.role === 'pm' || b.role === 'leader' ? [`I lead this party and I intend to go on leading it; the members will have their say when the party's constitution gives it to them`, `Leaders are judged at conventions and at elections, and I am content to face both`] : b.facts.race ? [`The party will choose, and whoever it chooses will have my support the morning after`, `A leadership race is the one time a party tells the truth about itself, and I do not intend to interrupt it`] : [`The leader has my support, and would have it if you asked me with the notebook closed`, `Caucus argues in private and votes together in public; that is not disunity, that is a party`])],
  [/election|campaign|polls?|gallup|by-election/i, (b) => (b.inGov ? [`We were elected to govern, not to campaign, and we will govern for as long as the House allows`, `${b.facts.poll ? `A poll at ${b.facts.poll.gov} per cent is a photograph, and I have been in politics long enough to distrust photographs` : 'I do not govern by polls and I do not lose sleep over them'}`] : [`We are ready whenever the government finds the nerve to ask the country`, `${b.facts.poll && b.facts.poll.lead !== undefined ? `The polls say what the doorsteps say: people have had a look at this government and are not impressed` : 'People have had a look at this government and are not impressed'}`])],
  [/minority|confidence|house|parliament|vote/i, (b) => (b.facts.minority ? (b.inGov ? [`We are ${b.facts.short} votes short of a majority and we govern as though every one of them mattered, because it does`, `A minority concentrates the mind; this government will put its program forward and let the House answer for the result`] : [`The government has ${b.facts.govSeats} seats and behaves as though it had two hundred; that will end the day the opposition counts together`, `We will support what deserves support and defeat what does not, and the government has been told which is which`]) : [`The numbers in the House are what they are; the argument is about what is done with them`, `A majority can pass anything; that is exactly why it has to be watched`])],
];
const IV_REASON = [
  (b) => (/rate|inflation|price|budget|mortgage|deficit|econom|debt|tax/i.test(`${b.say} ${b.topic}`) ? `With inflation at ${b.facts.pi} per cent and the bank rate at ${b.facts.bank}, nobody in my position has the luxury of a vague answer.` : null),
  (b) => (/job|employ|plant|industr|region|recession|auto|fish|work/i.test(`${b.say} ${b.topic}`) ? `Unemployment is ${b.facts.u} per cent this ${b.facts.month}, and every one of those people has a member of Parliament.` : null),
  (b) => (b.riding ? `I hear about ${b.say} in ${b.riding} every weekend, and they do not ask me for the party line.` : null),
  (b) => (b.facts.minority ? `In a House where the government is ${b.facts.short} short, what each of us says on ${b.say} is counted, and I know it.` : null),
  (b) => (b.rivalLine ? `The ${b.rivalAdj}s say, and I am quoting them fairly, that "${String(b.rivalLine).split(/(?<=[.!?])\s+/)[0].replace(/[.!?]$/, '')}". I think the country can tell the difference.` : null),
  (b) => (b.portfolio ? `I answer for it as ${b.portfolio}, and I would rather be held to a plain answer than excused for a clever one.` : null),
  (b) => (b.facts.poll ? `The ${b.facts.poll.name} has the government at ${b.facts.poll.gov}; ${b.inGov ? 'I would rather be right on this than comfortable' : 'people have noticed who is asking the questions'}.` : null),
  (b) => `I have said the same thing in caucus, and I will say it in the House when I am called.`,
  (b) => `It is ${b.facts.month}; ask me again in the spring and you will get the same answer.`,
];
const IV_LIMIT = ['You may print that.', 'That is on the record, with my name on it.', 'I will not put a date on it for you.', 'That is as far as I go today.', 'Beyond that you will have to wait for the House.', 'Quote me exactly or not at all.', 'I would say the same to your editor.', 'If that is not clear enough, the fault is not mine.'];
const IV_BACKGROUND = [
  (b) => `Not for attribution: on ${b.say} the public position and the private one are closer than you would think, and where they differ the private one is more worried.`,
  (b) => `Notebook down? Then here it is: nobody in our caucus wants to be the one who moved first on ${b.say}, and so nobody has.`,
  (b) => `Between us, the numbers are not there yet on ${b.say}. They may be by the time the House rises. You did not hear that from me.`,
  (b) => `On background: there is more unease about ${b.say} on our own benches than you have printed, and less than the other side hopes.`,
  (b) => `Not from me: ${b.inGov ? 'the people around the Prime Minister' : 'the people around the leader'} have been told what the caucus thinks about ${b.say}, twice, and are deciding whether to hear it.`,
];
const IV_HARD = ['My critics are entitled to their view, and I am entitled to the facts.', 'That is a fair question put unfairly, and I will answer the fair part.', 'I have been called worse by better.', 'Ducking is what one does when one has no answer. Here is mine.', 'Write that I did not flinch at the question.'];
const IV_AGAIN = ['What has changed is that I have now said it twice, to the same reporter, in the same week.', 'Nothing has changed, which is rather the point of having a position.', 'You have heard it before because it was true before.', 'I am consistent. In this town that passes for news.'];
const IV_REFUSE = [(b) => `I have nothing to say to ${b.outlet} about ${b.say}, and you may print that I declined.`, (b) => `No comment on ${b.say}. I mean that as a complete sentence.`, (b) => `I do not give interviews on ${b.say} while it is before caucus. Ring me afterwards.`];
function interviewResult(payload, rng) {
  const b = payload.deskInterview, ctx = payload.ctx || {};
  const label = String((ctx.npc?.facts || []).find((f) => String(f).startsWith('Regard:')) || '').toLowerCase();
  const mood = /ally|warm/.test(label) ? 'friendly' : /enemy/.test(label) ? 'hostile' : /cold/.test(label) ? 'guarded' : 'neutral';
  const k = (b.n - 1) + Math.floor(rng.next() * 7);
  const unused = (pool) => { const said = b.said.join(' '); const free = pool.filter((x) => typeof x === 'string' && !said.includes(x.slice(0, 28))); return free.length ? free : pool; };
  if (mood === 'hostile' && rng.next() < 0.6) { const t = pick(rng, IV_REFUSE)(b); return { reply: t, intent: 'refuses', deal: null, asks: null, perception: null, mood }; }
  if (b.background) {
    const first = unused(IV_BACKGROUND.map((f) => f(b)));
    const line = b.lines.length ? `For what it is worth, the line you will be given is "${String(b.lines[k % b.lines.length]).split(/(?<=[.!?])\s+/)[0].replace(/[.!?]$/, '')}", and most of us mean it.` : '';
    return { reply: [pick(rng, first), line].filter(Boolean).join(' '), intent: 'no_change', deal: null, asks: null, perception: null, mood };
  }
  // the position: the party's own line on the file from the side it sits on, or a plain statement on the subject
  let position = null;
  if (b.lines.length) position = unused(b.lines)[k % unused(b.lines).length];
  if (!position) { const T = IV_TOPIC.find(([re]) => re.test(`${b.asked} ${b.topic}`)); if (T) { const opts = unused(T[1](b)); position = `${opts[k % opts.length]}.`; } }
  if (!position) { const P = unused(IV_PRINCIPLE[b.party] || IV_PRINCIPLE.LIB); position = `${P[k % P.length]}; that is where I start on ${b.say}, and it is where I will finish.`; }
  const verdict = b.yesno ? (b.inGov ? pick(rng, ['Yes.', 'Yes, and in this session.', 'Not in those words, but yes.', 'That is the intention.']) : pick(rng, ['No.', 'No, and I will tell you why.', 'Not while this government is drafting it.', 'We have not been given a reason to.'])) : '';
  const reasons = unused(IV_REASON.map((f) => f(b)).filter(Boolean));
  const reason = reasons.length ? reasons[Math.floor(rng.next() * Math.min(reasons.length, 4))] : '';
  const turn = b.hard ? pick(rng, unused(IV_HARD)) : b.again && b.n > 1 ? pick(rng, unused(IV_AGAIN)) : '';
  const limit = rng.next() < 0.55 ? pick(rng, unused(IV_LIMIT)) : '';
  // the verdict belongs to the question; the party's line is given as the reason for it
  const reply = [turn, verdict, position, reason, limit].filter(Boolean).join(' ').replace(/\s+/g, ' ');
  return { reply, intent: mood === 'friendly' && b.n === 1 ? 'warmer' : 'no_change', deal: null, asks: null, perception: null, mood };
}
function npcResult(payload, world, rng) {
  const ctx = payload.ctx || {};
  if (payload.deskInterview) { const r = interviewResult(payload, rng); return { ...r, reply: truncWords(r.reply, LIMITS.npc_turn.replyWords) }; }
  // the card's code-written facts carry the regard label (GM-CONTRACT §4.3): "Regard: Warm"
  const label = String((ctx.npc?.facts || []).find((f) => String(f).startsWith('Regard:')) || '').toLowerCase();
  const mood = /ally|warm/.test(label) ? 'friendly' : /enemy/.test(label) ? 'hostile' : /cold/.test(label) ? 'guarded' : 'neutral';
  const menus = ctx.menus || { intents: ['no_change'], deals: [], asks: [] };
  const [deals, wants] = [menus.deals, menus.asks].map((xs) => (xs || []).filter((x) => !payload.deskNot?.includes(x.id)));
  let intents = INTENT_BY_MOOD[mood].filter((i) => menus.intents.includes(i));
  if (!deals.length) intents = intents.filter((i) => i !== 'offers_deal');
  if (!wants.length) intents = intents.filter((i) => i !== 'wants_something');
  const intent = intents.length ? pick(rng, intents) : menus.intents[0] || 'no_change';
  const deal = intent === 'offers_deal' && deals.length ? { menu_id: pick(rng, deals).id, terms_text: null } : null;
  const asks = intent === 'wants_something' && wants.length ? { menu_id: pick(rng, wants).id } : null;
  // a line in the speaker's own register: a lobbyist's patter never comes out of a backbencher's mouth
  const role = `${ctx.npc?.role || ''}`;
  const arche = /reporter|columnist|correspondent|gallery/i.test(role) ? 'reporter' : /editor/i.test(role) ? 'editor' : /whip/i.test(role) ? 'whip' : /minister/i.test(role) ? 'minister' : /lobby|association|federation|chamber|council|union/i.test(role) ? 'lobbyist' : /aide|staff|assistant|secretary|organi[sz]er/i.test(role) ? 'staff' : 'any';
  const fits = (l) => (l.archetype || 'any') === 'any' || l.archetype === arche;
  const en = (world?.cannedLines || []).filter((l) => (l.lang || 'en') === 'en' && fits(l));
  const scrum = ctx.thread?.channel === 'scrum', topic = String(ctx.thread?.topic || '').trim();
  // a scrum asks about the thread's own subject; only a government member is asked to choose between the PM and home
  const fair = (l) => (payload.deskPlayerGov || !/Prime Minister|government have the votes|cabinet|your minister/i.test(l.text)) && (!scrum || !topic || /\{topic\}/.test(l.text) || !ISSUEISH.test(l.text));
  const lines = en.filter((l) => fair(l) && (l.mood === mood || l.mood === 'any') && l.intent === (deal ? 'offers_deal' : intent) && (l.channel === 'any' || l.channel === ctx.thread?.channel || !l.channel));
  const onTopic = scrum && topic ? lines.filter((l) => /\{topic\}/.test(l.text)) : [];
  const pool = onTopic.length ? onTopic : lines.length ? lines : en.filter((l) => fair(l) && l.intent === intent);
  const tpl = pool.length ? pick(rng, pool).text : 'Leave it with me.';
  const base = fill(tpl, { player: 'friend', topic: ctx.thread?.topic || 'that', riding: ctx.npc?.region || 'the riding' }).replace(/^friend, (\S)/, (m0, c) => c.toUpperCase());
  const note = ctx.thread?.channel === 'note';
  let reply = note ? base : responsive(payload, world, { base, mood, intent, rng });
  // someone from the player's own past opens with it, the first time they speak
  if (!note && ctx.npc?.recordTie && (ctx.exchangeNo || 1) <= 1) { const open = tieOpening(ctx.npc.recordTie, Math.floor(rng.next() * 7)); if (open) reply = `${open} ${reply}`; }
  // nobody names themselves: a sentence with the speaker's own name in it is dropped
  reply = notSelf(reply, ctx.npc?.name);
  return { reply: truncWords(reply, note ? LIMITS.npc_turn.noteReplyWords : LIMITS.npc_turn.replyWords), intent, deal, asks, perception: null, mood };
}
// a message is about the issue whose own distinctive words it uses most, and only if it uses them at least twice
// (a Chrysler speech that says "Canada" is not about Petro-Canada)
const MSG_GENERIC = new Set(['canada', 'canadian', 'canadians', 'federal', 'government', 'credit', 'rates', 'prices', 'pricing', 'policy', 'national', 'issue', 'interest', 'property', 'information', 'industry', 'security', 'alberta', 'quebec', 'atlantic', 'western']);
const MSG_ALIAS = { auto_industry: ['chrysler', 'auto pact', 'assembly line', 'automobile', 'car plant', 'auto worker', 'autoworker'], embassy: ['jerusalem', 'embassy', 'tel aviv'], boat_people: ['refugee', 'boat people', 'vietnam', 'indochin'], petro_can: ['petro-canada', 'petrocan', 'petro canada'], gas_tax: ['excise', 'eighteen cents', '18-cent', 'gallon'], mortgage_deductibility: ['mortgage'], referendum: ['referendum', 'sovereignty'], fisheries: ['fishery', 'fishermen', 'fish plant', 'quota'], crow_rate: ['crow rate', 'crow\'s nest'], acid_rain: ['acid rain'], unemployment: ['unemploy', 'jobless', 'layoff'], farm_debt: ['farm debt', 'farmers'], deficit: ['deficit'] };
function issueOfMessage(issues, lower) {
  let best = null, bestN = 0;
  for (const i of issues) {
    const ws = [...new Set(String(i.title || '').toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length > 4 && !MSG_GENERIC.has(w)))];
    let n = 0;
    for (const a of MSG_ALIAS[i.id] || []) if (lower.includes(a)) n += 2;
    for (const w of ws) if (lower.includes(w)) n += 1;
    if (n > bestN) { best = i; bestN = n; }
  }
  return bestN >= 2 ? best : null;
}
const ISSUEISH = /eighteen cents|gallon|embassy|refugee|petro-?canada|mortgage|referendum|fishery|wheat|crow rate|oil price/i;
function notSelf(text, name) {
  const n = String(name || '').trim();
  if (!n) return text;
  const last = n.split(/\s+/).slice(-1)[0];
  const re = new RegExp(`\\b(${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}|(Mr|Mrs|Ms|Miss|Dr)\\.? ${last.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})\\b`);
  if (!re.test(text)) return text;
  const kept = String(text).split(/(?<=[.!?])\s+/).filter((x) => !re.test(x));
  return kept.length ? kept.join(' ') : 'Leave it with me.';
}
// The desk's NPC answers what the player actually wrote (owner feedback 7 Dec): it takes up the player's own words,
// answers a question when one was asked, gives the speaker's party line when an issue was raised, and ends with
// something that moves the conversation on. Promises still come only through the menus (the canned line carries them).
const ACK = {
  friendly: ['You say "{s}". I think that is right, as far as it goes.', '"{s}" Good. That is plainer than most of what I hear in this place.', 'I take the point about "{s}", and I am glad you came to me with it.'],
  neutral: ['"{s}", you say. Perhaps. I have heard it put more carefully.', 'You put it as "{s}". I would want to see that on paper before I repeat it.', 'Let me be sure I have you right: "{s}". Yes?'],
  guarded: ['"{s}", you say. That depends who is asking, and why now.', 'I heard "{s}". I also heard what you did not say.', 'You tell me "{s}". Others tell me something different.'],
  hostile: ['"{s}"? You will forgive me if I do not take that at face value.', '"{s}". That is not how it looked from where I sit.', 'You come to me with "{s}", after the last few weeks?'],
};
const ANSWER = {
  warmer: ['You asked {q}. The short answer is yes in principle; the longer one is that I need to know who else is on side.', 'To your question ({q}): I am closer to yes than I was when you started talking.'],
  no_change: ['You asked {q}. I will not give you an answer today that I might have to take back on Wednesday.', 'On your question ({q}): not yet, and not because I do not understand it.', 'You asked {q}. It depends on the count, and I have not finished counting.'],
  cooler: ['You asked {q}. I would have answered that more kindly an hour ago.', 'As for {q}: the way you ask it tells me more than the question does.'],
  refuses: ['You asked {q}. The answer is no, and it would be no from anyone who has to face the caucus afterwards.', 'To your question ({q}): no. Ask me something I can say yes to.'],
  wants_something: ['You asked {q}. Before I answer, there is something I need from you.', 'On {q}: possibly. It would help if you helped me first.'],
  offers_deal: ['You asked {q}. I think there is an arrangement to be made here.', 'As to {q}: let me put a proposal to you instead.'],
  ends_meeting: ['You asked {q}. I have said what I can, and I have another meeting.', 'On {q}, we are finished for today.'],
  will_leak: ['You asked {q}. You did not hear this from me.'],
};
const BACK = ['What would you do in my place?', 'Who else have you said this to?', 'What do you want from me, exactly, and by when?', 'And if the leader says no?', 'How does that play in your own riding?', 'Is that your view or the view you were sent with?'];
const PRESS_ANSWER = ['You ask {q}. I will put that to the government and print what you said first.', '{q}? I ask the questions out here; you answer them.', 'I will ask the minister {q}, and I will tell my readers you asked it first.'];
const PRESS_BACK = ['Is that the party\'s position or your own?', 'Can I quote you on that, by name?', 'What is the figure behind it?', 'Have you told your leader, or will the leader read it in my paper?', 'Who disagrees with you in caucus?'];
function responsive(payload, world, { base, mood, intent, rng }) {
  const ctx = payload.ctx || {};
  const msg = String(payload.submission || '').replace(/\s+/g, ' ').trim();
  if (!msg) return base;
  const sents = sentencesOf(msg);
  const q = sents.filter((x) => /\?$/.test(x)).slice(-1)[0] || null;
  const claim = sents.filter((x) => x !== q && wordCount(x) >= 4).sort((a, b2) => Math.abs(wordCount(a) - 12) - Math.abs(wordCount(b2) - 12))[0] || null;
  const lower = msg.toLowerCase();
  const issue = issueOfMessage(world?.issues || [], lower);
  const party = ctx.npc?.party || null;
  const press = /reporter|gallery|columnist|editor|correspondent|anchor/i.test(`${ctx.npc?.role || ''} ${ctx.npc?.kind || ''}`) || ctx.thread?.channel === 'scrum';
  const parts = [];
  if (claim) parts.push(pick(rng, ACK[mood] || ACK.neutral).replace('{s}', head(claim.replace(/[.!]$/, ''), 16)));
  if (q) parts.push(pick(rng, press ? PRESS_ANSWER : ANSWER[intent] || ANSWER.no_change).replace('{q}', `"${head(q.replace(/\?$/, ''), 14)}"`));
  if (issue && world) { const l = party ? lineOf(world, issue.id, party) : null; parts.push(press ? `On ${issuePhrase(world, issue.id)}, my readers have heard every party's line. What they have not heard is what you would actually do.` : l ? `On ${issuePhrase(world, issue.id)}, you know where I stand: ${l.split(/(?<=[.!?])\s+/)[0]}` : `On ${issuePhrase(world, issue.id)}, I have not said anything publicly, and I would rather hear your reasons before I do.`); }
  // what the player has just done in public (a question in the House, a debate, a scrum): people have seen it and say so
  const seen = (payload.deskLive || []).slice(-1)[0];
  if (seen && (ctx.exchangeNo || 1) <= 1) {
    const w = seen.won;
    parts.unshift(press
      ? `Before anything else: you ${youDid(seen)}. ${w === true ? 'It was good copy. Is there more where that came from?' : w === false ? 'It did not go your way. Do you want to say now what you meant to say then?' : 'I have it in my notebook and I am not yet sure what it means.'}`
      : mood === 'friendly' ? `I saw that you ${youDid(seen)}. ${w === true ? 'Well done. People noticed, including the ones who pretend not to.' : w === false ? 'It did not come off, and I am sorry for it. It happens to everyone once.' : 'It was noticed.'}`
        : mood === 'neutral' ? `They tell me you ${youDid(seen)}. ${w === true ? 'That will be remembered for a week or two. Use it.' : w === false ? 'I would let that one lie for a while.' : 'I have not made up my mind what it means.'}`
          : `You ${youDid(seen)}, I hear. ${w === true ? 'Do not expect it to buy you anything here.' : 'I would not mention it, in your place.'}`);
  }
  parts.push(base);
  // a question back that fits the person asked: nobody asks a reporter or a player with no riding about their riding
  const back = (press ? PRESS_BACK : BACK).filter((q) => ctx.riding || !/riding/.test(q));
  if (!['ends_meeting', 'refuses', 'offers_deal', 'wants_something'].includes(intent) && !/\?\s*$/.test(base)) parts.push(pick(rng, back.length ? back : BACK));
  return parts.join(' ');
}
/**
 * The end of a turn as the desk writes it (kind `desk_turn`, DESK_TURN_SCHEMA): the event of the week, every paper's
 * headline, the gossip, the columnists, the wire. It never leaves the game; the game master is asked afterwards, about the
 * finished turn (engine/turnwords.js).
 */
function deskTurn(payload, world) {
  const ctx = payload.ctx || {};
  const T = world?.templates || {};
  const rng = makeRng(hashSeed('world', (ctx.weeks || [0]).join(','), JSON.stringify(ctx.candidates || []).length));
  const events = (ctx.candidates || []).slice(0, Math.min(ctx.maxEvents ?? 1, 1)).map((c) => ({ candidate_id: c.id, params: (c.params || []).map((p) => ({ key: p.key, value: p.allowed?.[0] })).filter((p) => p.value != null), text: c.summary || c.title }));
  const anchors = ctx.anchorsDue || [];
  const leadTitle = anchors.find((a) => a.outcome)?.title;
  const headlines = [];
  // each outlet its own lead and its own words: the code's plan rides along in ctx.outlets (press.js weekPlan);
  // without one (old payloads, tests) the desk works it out the same way
  const week = (ctx.weeks || [1]).slice(-1)[0] || 1; // a bundle of weeks is written from its last week
  const national = (ctx.outlets || []).filter((o) => o.kind !== 'weekly');
  const plan = world && national.some((o) => !o.headline_hint) ? leadPlan(world, { week, outlets: national, stories: weekStories(world, { week, date: weekStart(week), anchors: anchors.filter((a) => !/^(did not happen|preconditions not met|left to the game)/.test(a.outcome || '')).map((a) => ({ ...a, fired: true })) }) }) : {};
  for (const o of national) {
    const fb = (T.frontPageFallbacks || ['Ottawa watches and waits']);
    const pl = plan[o.outlet_id];
    headlines.push({ outlet_id: o.outlet_id, text: truncWords(o.headline_hint || pl?.headline || leadTitle || pick(rng, fb), 12), topic: o.lead_topic || pl?.topic || (anchors[0]?.id ? 'anchor' : 'politics') });
  }
  const weekly = (ctx.outlets || []).find((o) => o.kind === 'weekly');
  if (weekly) headlines.push({ outlet_id: weekly.outlet_id, text: ctx.playerStory?.picked_up ? truncWords(ctx.playerStory.headline_hint, 12) : localLead(week, weekStart(week)).headline, topic: 'riding' });
  if (ctx.playerStory?.picked_up && ctx.playerStory.outlet_id && !headlines.some((h) => h.outlet_id === ctx.playerStory.outlet_id)) headlines.push({ outlet_id: ctx.playerStory.outlet_id, text: truncWords(ctx.playerStory.headline_hint, 12), topic: 'player' });
  const [hlo, hhi] = LIMITS.desk_turn.headlines;
  while (headlines.length < hlo && (ctx.outlets || []).length) headlines.push({ outlet_id: ctx.outlets[headlines.length % ctx.outlets.length].outlet_id, text: pick(rng, T.frontPageFallbacks || ['Ottawa watches']), topic: 'politics' });
  headlines.length = Math.min(headlines.length, hhi);
  const town = String(payload.record?.player?.riding?.name || '').split(/[—–-]/)[0].trim() || (/:/.test(String(ctx.doorstepHint || '')) ? String(ctx.doorstepHint).split(':')[0] : 'the riding');
  const doorProse = doorstepProse(ctx.doorstepHint, week);
  // the week's lead, for the columnists to chew on
  const top = national[0]?.lead_story || leadTitle || null;
  const topics = [...new Set(national.map((o) => o.lead_topic).filter(Boolean))];
  const letterTopics = topics.length ? topics : ['house', 'economy'];
  const letters = lettersCopy({ topics: letterTopics, n: 3, k: week * 3 });
  let li = 0;
  const commentary = (ctx.commentaryVoices || []).map((v, i) => {
    if (v.kind === 'callin') { const coast = ['NL', 'PE', 'NS', 'NB', 'BC'].includes(payload.record?.player?.riding?.province); const cs = (T.callers || ['Caller from {town}: Ottawa should listen.']).filter((t) => coast || !/wharf|harbour|fish|boat\b/i.test(t)); return { voice_id: v.voice_id, kind: v.kind, text: fill(rot(cs, week * 5 + i)[0], { town }) }; }
    if (v.kind === 'cartoon') return ctx.cartoon?.caption ? { voice_id: v.voice_id, kind: v.kind, text: ctx.cartoon.caption } : null;
    if (v.kind === 'letter') { const l = letters[li++ % Math.max(1, letters.length)]; return { voice_id: v.voice_id, kind: v.kind, text: l ? `${l.text} — ${l.from}` : 'Sir: the riding is watching.' }; }
    const o = { slant: world?.outletById?.[v.outlet_id]?.slant, kind: world?.outletById?.[v.outlet_id]?.kind, lang: v.lang || world?.outletById?.[v.outlet_id]?.lang };
    const voice = voiceOf(o);
    const c = columnCopy({ voice, topic: isFrenchVoice(voice) ? 'la question du jour' : (topics[0] ? TOPIC_WORDS[topics[0]] : 'the week'), lead: isFrenchVoice(voice) ? null : top && i % 2 === 0 ? top : null, k: week + i * 3 });
    return { voice_id: v.voice_id, kind: v.kind, text: truncWords(c.body.join('\n'), 60) };
  }).filter(Boolean);
  return {
    events, headlines,
    gossip: (ctx.gossip || []).map((g, i) => ({ gossip_id: g.gossip_id, text: gossipLine(g.angle, week + i) })),
    world_desk: rot((T.worldDesk || ['Elsewhere this week, the world went on.']).filter((t) => !(/OPEC/.test(t) && weekStart(week) < '1979-06-28')), week)[0] || 'Elsewhere this week, the world went on.',
    commentary,
    doorstep: truncWords(doorProse || pick(rng, T.doorstep || ['Quiet week on the doorsteps.']), 25),
    week_summary: truncWords(`${(ctx.weeks || []).length > 1 ? `Weeks ${ctx.weeks[0]}–${ctx.weeks[ctx.weeks.length - 1]}` : `Week ${(ctx.weeks || [])[0] ?? ''}`}: ${leadTitle || ((ctx.weeks || []).length > 2 ? 'working weeks in Ottawa' : 'a working week in Ottawa')}. ${(ctx.liveScenes || []).filter((l) => /^wk /.test(l) && !/private plan/.test(l)).slice(-2).map((l) => l.replace(/^wk \d+, [^:]+: /, '')).join(' ')}`.trim(), 150),
  };
}
const TOPIC_WORDS = { house: 'the minority\'s arithmetic', economy: 'interest rates', energy: 'the price of oil', unity: 'Quebec', world: 'Canada\'s place abroad', social: 'the refugee sponsorships', west: 'the West', atlantic: 'the fishery', local: 'the regions' };
const rot = (arr, k) => (arr.length ? arr.map((_, i) => arr[(((i + k) % arr.length) + arr.length) % arr.length]) : arr);
/** The riding paper's lead in desk mode: CONTENT's weekly leads, in season, rotated by week. */
function ridingLead(T, week) {
  const month = Number(String(weekStart(week)).slice(5, 7)) || 6;
  const leads = (T.riding?.weeklyLeads || []).filter((h) => !h.includes('{') && (!/fall fair/i.test(h) || (month >= 8 && month <= 10)));
  const extra = ['Member back from Ottawa, office swamped', 'Riding office hears from the town', 'MP makes the rounds at home'];
  const all = [...leads, ...extra];
  return all[(week * 5) % all.length];
}
/** The doorstep hint is prose already (riding.js doorstepProse); an old "Town: A (+1.2)" hint is not printed. */
function doorstepProse(hint) {
  const h = String(hint || '').trim();
  if (!h || /\([+−-]?\d/.test(h)) return null;
  return h;
}
function compactResult(payload) {
  const t = payload.ctx?.thread || {};
  return { chronicle: truncWords(`${t.channel || 'Conversation'} with ${(t.participants || []).join(', ')}: ${(t.transcript || []).length} lines, last: ${t.transcript?.slice(-1)[0]?.text || ''}`, 80), npc_impressions: [], dropped_note_ids: [] };
}

/**
 * MockGM. Options: {world, desk = true, judgePolicy(payload) → {dim: score} | number | null}.
 * With desk:true judge results are desk reads (code resolves them at 0.5×, never a Flop).
 */
export function createMockGM({ world = null, desk = true, judgePolicy = null } = {}) {
  return {
    mode: 'mock',
    async call(kind, payload, { onDelta } = {}) {
      const rng = makeRng(hashSeed('mock', kind, payload.meta?.requestId || '', payload.submission || ''));
      let raw;
      let isDesk = false;
      if (kind === 'judge' || kind === 'qp_exchange') {
        let scores, flags = [];
        const pol = judgePolicy ? judgePolicy(payload) : null;
        if (pol != null && !desk) {
          scores = typeof pol === 'number' ? Object.fromEntries(RUBRIC_DIMS.map((d) => [d, pol])) : pol;
        } else { const ds = deskScores(payload, world); scores = ds.scores; flags = ds.flags; isDesk = desk || pol == null; }
        raw = judgeResult(payload, world, scores, flags, rng, kind);
      } else if (kind === 'npc_turn') raw = npcResult(payload, world, rng);
      else if (kind === 'desk_turn') raw = deskTurn(payload, world);
      // asked about a finished turn, the desk has nothing to add to it: every field comes back empty
      else if (kind === 'world_turn') return { ok: true, result: Object.fromEntries(Object.keys(WORLD_WORDS).map((k) => [k, ''])), errors: [], warnings: [], source: 'desk', desk: true, meta: { requestId: payload.meta?.requestId } };
      else if (kind === 'compact') raw = compactResult(payload);
      // Ask the GM at the desk: the rulebook's own answer (engine/askgm.js), which the payload carries
      else if (kind === 'gm_answer') { raw = { answer: (payload.deskAnswer || ['The desk has no answer for that one yet.']).join('\n'), next_steps: [] }; isDesk = true; }
      else return { ok: false, error: `unknown kind ${kind}`, source: 'desk', desk: true };
      const v = validate(kind, raw, payload, { world, date: payload.meta?.date });
      const live = KIND_SETTINGS[kind]?.liveField;
      if (live && onDelta && v.value?.[live]) onDelta(v.value[live]);
      return { ok: v.ok, result: v.value, errors: v.errors, warnings: v.warnings, source: 'desk', desk: isDesk, meta: { requestId: payload.meta?.requestId } };
    },
    async quota() { return null; },
    setMode() {},
    status() { return { mode: 'mock', online: false, ink: null, lastError: null }; },
  };
}

// ------------------------------------------------------------------------------------------------ RemoteGM
/** Incremental extractor for the first string value of `field` in streamed raw JSON. */
export function liveExtractor(field) {
  let buf = '';
  let start = -1;
  return (chunk) => {
    buf += chunk;
    if (start < 0) {
      const m = new RegExp(`"${field}"\\s*:\\s*"`).exec(buf);
      if (!m) return null;
      start = m.index + m[0].length;
    }
    let out = '', esc = false;
    for (let i = start; i < buf.length; i++) {
      const c = buf[i];
      if (esc) { out += c === 'n' ? '\n' : c === 't' ? '\t' : c === 'u' ? '' : c; esc = false; continue; }
      if (c === '\\') { esc = true; continue; }
      if (c === '"') break;
      out += c;
    }
    return out;
  };
}
/** Parse an SSE text stream into events [{event, data}]. */
export function parseSSE(text) {
  const out = [];
  for (const block of String(text).split(/\n\n/)) {
    let ev = 'message', data = '';
    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) ev = line.slice(6).trim();
      else if (line.startsWith('data:')) data += line.slice(5).trim();
    }
    if (data) { let d; try { d = JSON.parse(data); } catch { d = data; } out.push({ event: ev, data: d }); }
  }
  return out;
}
function storage() { try { return globalThis.localStorage || null; } catch { return null; } }

/** Friendly words for why a call went to the desk (shown once as a notice; the week never stops). */
const DESK_WORDS = {
  budget_exhausted: "Today's GM ink is used up. The week goes on at your desk.",
  rate_limited: 'The game master needs a breather. Your aide takes this one at the desk.',
  request_in_flight: 'The game master is still on your last piece. Your aide takes this one at the desk.',
  too_many_sessions: 'The game master is not taking new players from this network today. You are playing at your desk.',
  turnstile_failed: 'The game master could not check this browser. You are playing at your desk.',
  not_configured: 'The game master is not set up on this site yet. You are playing at your desk.',
  origin_not_allowed: 'The game master only answers on the game\'s own site. You are playing at your desk.',
  network: 'The game master could not be reached. The week goes on at your desk.',
  too_slow: 'The game master ran long. The week goes on at your desk.',
  refusal: 'The game master declined this one. Your aide handles it at the desk.',
  invalid: 'The game master\'s answer did not add up. Your aide handles this one at the desk.',
  submission: 'Your aide could not send that to the game master (check its length). Read at the desk instead.',
  default: 'The game master hit a problem. The week goes on at your desk.',
};

// The server runs one game master call at a time for a player, and needs a heartbeat or two to see that a player has
// left. So after a reload or a lost connection in the middle of the end of a turn, the next call is refused as
// `request_in_flight` for about ten seconds, or longer on a slow network. The end of a turn is worth waiting for: it asks
// again, at the pace the server names, for three quarters of a minute at most. Any other call goes to the desk at once.
const IN_FLIGHT_WAIT_S = 45;
const inFlightPause = (s) => Math.min(15, Math.max(1, Number(s) || 5));
// Nobody waits longer than this for the end of a turn, whatever holds it up: the last call, a slow answer, a line that
// went dead without a word. The desk's words are in place by then, and they stand.
const TURN_WAIT_MS = 120000;

/**
 * RemoteGM (API.md): POST /session for an anonymous token (renewed once on 401), POST /gm/<kind> streamed as SSE
 * (meta, heartbeat, progress, fallback, delta, then exactly one of result/refusal/error, then done), GET /budget for
 * the GM ink and GET /health. Every failure answers from `fallback` (the desk) with `desk: true` and a `notice`.
 */
export function createRemoteGM({ fetchImpl = globalThis.fetch, baseUrl = '/allpol/api/v1', world = null, fallback, clock = null, wait = (ms) => new Promise((done) => { setTimeout(done, ms); }), turnWaitMs = TURN_WAIT_MS } = {}) {
  // Wall-clock time (ms) comes from the caller: the engine never reads the clock itself. Without one, refusals are
  // not remembered between calls (each call simply asks the server again).
  const now = typeof clock === 'function' ? () => Number(clock()) || 0 : null;
  const until = (ms) => (now ? now() + ms : 0);
  const isBlocked = () => !!now && now() < st.blockedUntil;
  const st = { online: null, ink: null, inkAt: 0, lastError: null, failures: {}, blockedUntil: 0, blockedWhy: null, servedBy: null };
  let token = null;
  try { token = storage()?.getItem('allpol.token') || null; } catch { token = null; }
  const fetchJ = (url, init = {}) => fetchImpl(url, { credentials: 'same-origin', ...init });
  class ApiError extends Error { constructor(code, status, body) { super(code); this.code = code; this.status = status; this.body = body || {}; } }
  async function readErr(r) { let j = {}; try { j = await r.json(); } catch { /* not JSON */ } return new ApiError(j.error || `http_${r.status}`, r.status, j); }
  async function session(renew = false, signal = undefined) {
    const r = await fetchJ(`${baseUrl}/session`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(renew && token ? { Authorization: `Bearer ${token}` } : {}) }, body: '{}', signal });
    if (!r.ok) {
      const e = await readErr(r);
      if (renew && (r.status === 401 || r.status === 400)) { token = null; return session(false, signal); }
      throw e;
    }
    const j = await r.json();
    token = j.token;
    try { storage()?.setItem('allpol.token', token); } catch { /* private mode */ }
    return j;
  }
  async function post(kind, body, signal, renewed = false) {
    if (!token) await session(false, signal);
    const r = await fetchJ(`${baseUrl}/${KIND_SETTINGS[kind].path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', Authorization: `Bearer ${token}` }, body: JSON.stringify(body), signal });
    if (r.status === 401 && !renewed) { await session(true, signal); return post(kind, body, signal, true); }
    return r;
  }
  async function readStream(r, kind, onDelta, onProgress) {
    const ex = KIND_SETTINGS[kind].liveField ? liveExtractor(KIND_SETTINGS[kind].liveField) : null;
    const events = [];
    const handle = (evs) => {
      for (const e of evs) {
        events.push(e);
        if (e.event === 'delta' && ex && onDelta) { const t = ex(e.data?.text || ''); if (t != null) onDelta(t); }
        if (e.event === 'progress' && onProgress) onProgress(e.data);
        if (e.event === 'fallback' && onProgress) onProgress({ phase: 'fallback', ...e.data });
        // heartbeats only keep the connection open
      }
    };
    if (r.body?.getReader) {
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let pending = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        pending += dec.decode(value, { stream: true }).replace(/\r\n/g, '\n');
        const cut = pending.lastIndexOf('\n\n');
        if (cut >= 0) { handle(parseSSE(pending.slice(0, cut))); pending = pending.slice(cut + 2); }
      }
      pending += dec.decode();
      if (pending.trim()) handle(parseSSE(pending));
    } else handle(parseSSE((await r.text()).replace(/\r\n/g, '\n')));
    return events;
  }
  const inkFromBudget = (j) => {
    const caps = j?.caps || {};
    const daily = caps.player_daily || caps.new_player_daily || null;
    return { centsLeft: j?.remaining_cents ?? Math.round((j?.remaining_usd || 0) * 100), cap: daily ? Math.round(daily.limit_usd * 100) : null, resetsAt: daily?.resets_at || null, tier: j?.tier || null, globalAvailable: j?.global_available !== false };
  };
  const api = {
    mode: 'remote',
    async call(kind, payload, { onDelta, onProgress, signal } = {}) {
      const desk = async (code, extra = {}) => {
        const notice = extra.message || DESK_WORDS[code] || DESK_WORDS.default;
        st.lastError = code;
        const f = await fallback.call(kind, payload, { onDelta });
        return { ...f, source: 'desk', desk: true, why: code, notice, ...extra.keep };
      };
      if (isBlocked()) return desk(st.blockedWhy || 'budget_exhausted');
      const limit = kind === 'world_turn' && !signal && typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(turnWaitMs) : undefined;
      let waited = 0; // seconds spent waiting for the player's last call to end
      for (let attempt = 0; attempt < 2; attempt++) {
        let r;
        try {
          r = await post(kind, toBody(payload), signal || limit);
        } catch (e) {
          if (e instanceof ApiError) {
            if (e.status === 429) { st.blockedUntil = until(10 * 60 * 1000); st.blockedWhy = e.code; }
            return desk(e.code, { message: DESK_WORDS[e.code] ? undefined : e.body?.message });
          }
          if (limit?.aborted) return desk('too_slow');
          if (e?.name === 'AbortError') return desk('network');
          st.online = false;
          return desk('network');
        }
        if (!r.ok) {
          const e = await readErr(r);
          if (e.code === 'request_in_flight' && kind === 'world_turn' && waited < IN_FLIGHT_WAIT_S) {
            const pause = inFlightPause(e.body.retry_after_s);
            waited += pause;
            await wait(pause * 1000);
            attempt--; // nothing was asked of the game master: this does not use up a try
            continue;
          }
          if (e.code === 'budget_exhausted') {
            const reset = e.body.resets_at ? Date.parse(e.body.resets_at) : NaN;
            st.blockedUntil = now ? (Number.isFinite(reset) ? reset : until(3600 * 1000)) : 0; st.blockedWhy = e.code;
            st.ink = { ...(st.ink || {}), centsLeft: 0, resetsAt: e.body.resets_at || null };
            return desk('budget_exhausted', { message: e.body.message, keep: { holdForGm: !!e.body.hold_for_gm } });
          }
          if (e.code === 'rate_limited') { st.blockedUntil = until(Math.min(600, Number(e.body.retry_after_s) || 120) * 1000); st.blockedWhy = e.code; }
          if (r.status === 422) return desk('submission');
          if (r.status === 503) st.online = false;
          return desk(e.code);
        }
        let events;
        try { events = await readStream(r, kind, onDelta, onProgress); } catch { if (limit?.aborted) return desk('too_slow'); st.online = false; return desk('network'); }
        const end = events.find((e) => ['result', 'refusal', 'error'].includes(e.event));
        const done = events.find((e) => e.event === 'done');
        if (done?.data?.remaining_usd != null) st.ink = { ...(st.ink || {}), centsLeft: Math.round(done.data.remaining_usd * 100) };
        if (!end) return desk('network');
        if (end.event === 'refusal') return desk('refusal', { message: end.data?.message, keep: { refusal: end.data, holdForGm: !!end.data?.hold_for_gm } });
        if (end.event === 'error') return desk(end.data?.error || 'default', { message: end.data?.message, keep: { refundHours: !!end.data?.refund_hours } });
        if (end.data?.valid === false) return desk('invalid');
        const v = validate(kind, end.data.output, payload, { world, date: payload.meta?.date });
        if (!v.ok) {
          // the end of a turn is asked once: the player has waited for it, and the desk's words are already in place
          if (kind === 'world_turn') return desk('invalid');
          const key = payload.meta?.requestId || kind;
          st.failures[key] = (st.failures[key] || 0) + 1;
          if (st.failures[key] >= 2 || attempt === 1) return desk('invalid');
          continue; // one more try: the contract allows a second answer before the desk takes over
        }
        st.online = true;
        st.servedBy = end.data.served_by || null;
        return { ok: true, result: v.value, warnings: v.warnings, source: 'remote', desk: false, meta: { requestId: end.data.request_id, usage: end.data.usage, servedBy: end.data.served_by, fallbackUsed: !!end.data.fallback_used, partial: !!end.data.partial, costUsd: done?.data?.cost_usd ?? null, judgement: end.data.judgement || null } };
      }
      return desk('invalid');
    },
    async quota() {
      try {
        if (!token) await session();
        let r = await fetchJ(`${baseUrl}/budget`, { headers: { Authorization: `Bearer ${token}` } });
        if (r.status === 401) { await session(true); r = await fetchJ(`${baseUrl}/budget`, { headers: { Authorization: `Bearer ${token}` } }); }
        if (!r.ok) return null;
        const j = await r.json();
        st.ink = inkFromBudget(j); st.inkAt = now ? now() : 0;
        if (j.desk_mode || j.remaining_cents === 0) { st.blockedUntil = now ? (Date.parse(st.ink.resetsAt || '') || until(3600e3)) : 0; st.blockedWhy = 'budget_exhausted'; }
        else if (st.blockedWhy === 'budget_exhausted') { st.blockedUntil = 0; st.blockedWhy = null; }
        return j;
      } catch { return null; }
    },
    /** GET /health: {ok, ...} or null. A 503 (not configured) answers {ok:false}. */
    async health() {
      try {
        const ctl = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined;
        const r = await fetchJ(`${baseUrl}/health`, { signal: ctl });
        let j = null;
        try { j = await r.json(); } catch { j = null; }
        st.online = !!(r.ok && j?.ok);
        if (!st.online) st.lastError = r.status === 503 ? 'not_configured' : r.status === 404 ? 'not_found' : 'network';
        return j ? { ...j, ok: st.online } : { ok: false, status: r.status };
      } catch { st.online = false; st.lastError = 'network'; return null; }
    },
    /** Make sure there is a session (POST /session); false if the server will not issue one. */
    async ensureSession() { try { if (!token) await session(); return true; } catch (e) { st.lastError = e?.code || 'network'; if (e?.status === 429) { st.blockedUntil = until(3600e3); st.blockedWhy = e.code; } return false; } },
    setMode() {},
    /** The session token already held (never fetches one): for the same-origin live art route. */
    sessionToken() { return token; },
    status() { return { mode: 'remote', online: st.online, ink: st.ink, lastError: st.lastError, blocked: isBlocked() ? st.blockedWhy : (st.blockedWhy === 'budget_exhausted' && !now ? st.blockedWhy : null), servedBy: st.servedBy }; },
  };
  return api;
}

const RECHECK_MS = 5 * 60 * 1000;
/**
 * createGM({mode: 'auto'|'remote'|'desk'|'mock', fetchImpl, baseUrl, mockOptions, world, onNotice}) → the adapter.
 * 'auto' (the default) = the AI game master when GET /health says ok and a session can be had, else the desk,
 * re-checked every 5 minutes. 'desk' = MockGM desk reads, never a fetch; 'mock' = MockGM with mockOptions.
 * onNotice(text, info) is called (at most once a minute for the same text) when a call falls back to the desk.
 */
export function createGM({ mode = 'auto', fetchImpl = globalThis.fetch, baseUrl = '/allpol/api/v1', mockOptions = {}, world = null, onNotice = null, clock = null } = {}) {
  const now = typeof clock === 'function' ? () => Number(clock()) || 0 : () => 0;
  const deskGM = createMockGM({ world, desk: true });
  const mockGM = createMockGM({ world, ...mockOptions });
  const remote = fetchImpl ? createRemoteGM({ fetchImpl, baseUrl, world, fallback: deskGM, clock }) : null;
  let cur = mode;
  let auto = { decided: null, at: 0, why: null }; // 'remote' | 'desk'
  const held = [];
  let lastNotice = { text: null, at: 0 };
  let noticeFn = onNotice;
  const notify = (text, info) => {
    if (!text || !noticeFn) return;
    if (lastNotice.text === text && (!clock || now() - lastNotice.at < 60000)) return;
    lastNotice = { text, at: now() };
    try { noticeFn(text, info); } catch { /* UI only */ }
  };
  async function decide(force = false) {
    if (!remote) { auto = { decided: 'desk', at: now(), why: 'offline' }; return auto; }
    if (!force && auto.decided && (auto.decided === 'remote' || !clock || now() - auto.at < RECHECK_MS)) return auto;
    const h = await remote.health();
    const ok = !!h?.ok && (await remote.ensureSession());
    auto = { decided: ok ? 'remote' : 'desk', at: now(), why: ok ? null : remote.status().lastError || 'network' };
    return auto;
  }
  const pickImpl = async () => {
    if (cur === 'mock') return mockGM;
    if (cur === 'desk' || !remote) return deskGM;
    if (cur === 'remote') return remote;
    const a = await decide();
    return a.decided === 'remote' ? remote : deskGM;
  };
  return {
    get mode() { return cur === 'auto' ? (auto.decided === 'desk' ? 'desk' : 'remote') : cur; },
    async call(kind, payload, opts = {}) {
      const impl = await pickImpl();
      const res = await impl.call(kind, payload, opts);
      if (impl === remote && res?.desk && res.notice) notify(res.notice, { why: res.why, kind });
      return res;
    },
    async quota() { return remote && cur !== 'desk' && cur !== 'mock' ? remote.quota() : null; },
    /** Check the server now (on load and when the player switches the AI on). Returns status(). */
    async probe() { if (cur === 'auto' || cur === 'remote') { await decide(true); if (auto.decided === 'remote') await remote.quota(); } return this.status(); },
    setMode(m) { cur = m; auto = { decided: null, at: 0, why: null }; },
    onNotice(fn) { noticeFn = fn; },
    status() {
      if (cur === 'mock') return { ...mockGM.status(), want: 'mock' };
      if (cur === 'desk' || !remote) return { mode: 'desk', want: 'desk', online: false, ink: null, lastError: null };
      const r = remote.status();
      if (cur === 'auto' && auto.decided === 'desk') return { ...r, mode: 'desk', want: 'auto', online: false, lastError: auto.why || r.lastError };
      return { ...r, mode: 'remote', want: cur, checked: !!auto.decided || cur === 'remote' };
    },
    /** The remote session token, only while the AI game master is in use (never in desk or mock mode), else null. */
    sessionToken() { return remote && (cur === 'remote' || (cur === 'auto' && auto.decided === 'remote')) ? remote.sessionToken() : null; },
    hold(item) { held.push(item); return held.length; },
    async flushHeld(handler) { const out = []; while (held.length) { const it = held.shift(); out.push(await handler(it)); } return out; },
  };
}
