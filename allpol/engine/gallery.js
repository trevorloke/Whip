// The Press Gallery desk of a media player (owner feedback 7 Dec):
//  - the editor's desk: a story or a column gets the bureau chief's notes and the copy desk's before it runs, as a
//    member's writing gets the staff's (editorReview);
//  - the notebook: what people say in an interview is saved, quote by quote, on the record or on background, and
//    offered in the story composer (noteQuote, notebookFor);
//  - quotes in the story: the piece is read against the notebook when it is filed (quoteUse): a faithful quote is
//    sourcing and lifts the judgement, an invented one or a burned source costs; and when the paper is out the people
//    quoted react to how they were quoted (applyQuoted);
//  - coverage: an event covered from the Gallery is told as what happened there (coverNarration), from the state of
//    the game: who was on their feet, what was said, what the reporter came away with and why.
import { weekColour } from './worktold.js';
import { linesFor, lineOf as lineIn } from './issuemeta.js';
import { issueOfText } from './applause.js';
import { applyDelta } from './effects.js';
import { rngFrom } from './rng.js';
import { card, relOf, queueRegard, addMemory, isActive } from './npc.js';
import { partyOf, partyIds } from './parties.js';
import { DOC_KINDS } from './rules/writing.js';
import { anachronisms, realPersonHits } from './lint.js';
import { fresh, sceneFacts } from './lines.js';
import { ministersNow, leaderNow, pmNow, govParty } from './ministry.js';
import { clamp, truncWords, lowerKeep, seatsWord } from './util.js';

const posOf = (state) => state.player.position || 'mp';
export const isPress = (state) => posOf(state) === 'media';
export const PRESS_KINDS = ['news_story', 'column', 'op_ed'];
const desk = (state) => { const p = state.player; p.office ||= {}; return (p.office.press ||= { notebook: [], editor: null, sourced: [] }); };
const nameOf = (state, world, id) => (id === state.player.id ? state.player.name : card(state, world, id)?.name || null);
const surname = (n) => String(n || '').trim().split(/\s+/).slice(-1)[0] || '';
const norm = (t) => String(t || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
const wordsOf = (t) => norm(t).split(' ').filter(Boolean);
const PN = { PC: 'Conservative', LIB: 'Liberal', NDP: 'New Democrat', SC: 'Créditiste' };
const outletOf = (state, world) => world.outletById?.[state.player.outlet] || null;
const outletName = (state, world) => outletOf(state, world)?.name || 'the paper';

// ------------------------------------------------------------------------------------------------ the editor
const ED_FIRST = ['Margaret', 'Walter', 'Doris', 'Stan', 'Eleanor', 'Bert', 'Marjorie', 'Clifford', 'Thérèse', 'Arnold'];
const ED_LAST = ['Halloran', 'Prentice', 'Dunmore', 'Castonguay', 'Leeming', 'Wardlaw', 'Skene', 'Boudreau', 'Entwistle', 'Rasmussen'];
/** The player's editor: one person for the whole game (the bureau chief for a paper, the producer on air). */
export function editorOf(state, world) {
  const d = desk(state);
  if (d.editor) return d.editor;
  const r = rngFrom(state.seed, 'editor', state.player.outlet || 'x');
  const kind = outletOf(state, world)?.kind;
  const title = kind === 'tv' ? 'the executive producer' : kind === 'radio' ? 'the producer' : kind === 'wire' ? 'the Ottawa bureau chief' : kind === 'magazine' || kind === 'monthly' ? 'the managing editor' : 'the Ottawa bureau chief';
  d.editor = { name: `${r.pick(ED_FIRST)} ${r.pick(ED_LAST)}`, title, desk: kind === 'tv' || kind === 'radio' ? 'the line-up editor' : 'the copy desk' };
  return d.editor;
}

// a figure is a number written either way, a date or a day: "two per cent", "Monday", "October" all count
const FIGURE = { test: (t) => /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|half|dozen|per cent|percent)\b/i.test(t) || /\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|June|July|August|September|October|November|December)\b/.test(t) };
const OPINION = /\b(I think|I believe|in my view|in my opinion|it is obvious|clearly|disgraceful|shameful|outrageous|pathetic|must resign|ought to be ashamed)\b/i;
const ARGUES = /\b(should|must|ought|wrong|right|mistake|folly|deserves?|cannot|will not do|has to)\b/i;
const HEDGE = /\b(sources say|it is said|observers believe|some say|insiders say|it is understood)\b/i;
const PARTY_WORDS = { PC: /\b(Conservatives?|Tory|Tories|Clark|government)\b/i, LIB: /\b(Liberals?|Grits?|Trudeau)\b/i, NDP: /\b(New Democrats?|NDP|Broadbent)\b/i, SC: /\b(Créditistes?|Social Credit|Socreds?)\b/i };

/**
 * The editor's notes on a story or a column before it runs: two readers, the bureau chief (is it a story, is it
 * sourced, is it fair) and the copy desk (does it read). The verdict is advice: the reporter may still file it as
 * it stands. Kept on the document as doc.staffReview so the composer treats it like the staff's notes.
 */
export function editorReview(state, world, doc, text) {
  const ed = editorOf(state, world);
  const t = String(text || '');
  const kind = doc.kind;
  const band = DOC_KINDS[kind]?.wordBand || [250, 800];
  const n = wordsOf(t).length;
  // a dateline ("OTTAWA." or "OTTAWA, June 4 —") is not the lede
  const first = t.replace(/^\s*[A-Z][A-Z .'’-]{2,30}(?:,[^.—–-]{0,30})?\s*(?:[.—–:-]+)\s*/, '').split(/(?<=[.!?])\s+(?=[A-Z"“])/)[0] || '';
  const uses = quoteUse(state, world, doc, t);
  const book = notebookFor(state, world, { weeks: 3 });
  const chief = [];
  const quoted = /["“][^"”]{12,}["”]/.test(t);
  for (const u of uses.filter((x) => x.how === 'invented')) chief.push(`That quotation is not in your notes from ${u.name}. I will not put words in a mouth the notebook cannot stand up: use what was said, or take the quotation marks off.`);
  for (const u of uses.filter((x) => x.how === 'burned')) chief.push(`${u.name} spoke to you on background and you have put the name on it. That burns a source for all of us. Make it "a senior ${PN[u.party] || 'party'} figure".`);
  for (const u of uses.filter((x) => x.how === 'clipped')) chief.push(`You stopped ${u.name}'s sentence before the qualifier. Run the whole thought or expect a call in the morning.`);
  const hits = realPersonHits(world, t);
  if (hits.length && !uses.some((u) => u.how === 'faithful')) chief.push(`The lawyers will stop this: "${hits[0].term}" beside ${hits[0].name}, and nobody on the record saying it. Who is your source?`);
  if (kind === 'news_story') {
    if (!quoted && !/\b(said|told|according to)\b/i.test(t)) chief.push('Nobody is quoted and nobody is cited. Who says so? Get one name on the record.');
    const idle = book.filter((q) => !q.background && !q.declined && !uses.some((u) => u.quoteId === q.id));
    if (idle.length && !uses.some((u) => u.how === 'faithful')) chief.push(`You had ${idle[0].name} on the record on ${lowerKeep(idle[0].topic)} and left it in the notebook. That is your story: use it.`);
    if (OPINION.test(t)) chief.push(`"${t.match(OPINION)[0]}" is your opinion. In a news story somebody else has to say it; save it for a column.`);
    const sides = Object.entries(PARTY_WORDS).filter(([, re]) => re.test(t)).map(([k]) => k);
    if (sides.length === 1) chief.push(`Only the ${PN[sides[0]]} side is in it. Call the other parties for a line, or say that they would not comment.`);
    if (HEDGE.test(t) && !uses.length) chief.push(`"${t.match(HEDGE)[0]}" will not carry a story on its own. One named voice is worth six unnamed ones.`);
    if (!FIGURE.test(t)) chief.push('There is no figure anywhere: a vote, a dollar amount, a date. Find the number.');
  } else {
    if (!ARGUES.test(t)) chief.push('A column argues. I cannot tell from this what you think should happen, or who ought to be annoyed by it.');
    if (!FIGURE.test(t) && !quoted) chief.push('Give the reader one hard thing to hold on to: a figure, a quotation, a date. Opinion needs a fact under it.');
    const idle = book.filter((q) => !q.background && !q.declined && !uses.some((u) => u.quoteId === q.id));
    if (idle.length) chief.push(`${idle[0].name} told you something on ${lowerKeep(idle[0].topic)} this month. A column that has talked to someone beats one that has only thought about it.`);
  }
  const covered = (state.player.office?.work || []).filter((w) => w.kind === 'cover' && w.week >= state.week - 1);
  if (covered.length && kind === 'news_story' && !covered.some((c) => wordsOf(c.label).some((w) => w.length > 5 && norm(t).includes(w)))) chief.push(`You were at ${lowerKeep(covered[0].label)} this week and nothing here shows it. What did you see?`);
  const copy = [];
  if (n < band[0]) copy.push(`It is ${n} words. The hole is ${band[0]} to ${band[1]}: it needs more reporting, not more adjectives.`);
  if (n > band[1]) copy.push(`It runs to ${n} words and the hole is ${band[1]}. Cut from the bottom: if the last three paragraphs can go, they should.`);
  const fw = wordsOf(first).length;
  if (kind === 'news_story' && fw > 35) copy.push(`The lede runs ${fw} words. Say what happened in twenty-five; the rest is the second paragraph.`);
  if (kind === 'news_story' && fw && fw < 6) copy.push('The lede is a label, not a sentence. Who did what, and when?');
  const an = anachronisms(world, t, state.date);
  if (an.length) copy.push(`"${an[0].term}" is not a word this paper uses in ${state.date.slice(0, 4)}; try ${an[0].suggest}.`);
  const long = t.split(/(?<=[.!?])\s+/).find((s) => wordsOf(s).length > 45);
  if (long) copy.push(`One sentence runs past forty-five words ("${truncWords(long, 8)}"). Break it in two.`);
  if (/\b(very|really|extremely|incredibly)\b/i.test(t)) copy.push('Strike the intensifiers ("very", "really"): the facts are strong enough or they are not.');
  const serious = chief.length;
  const notes = [
    { role: 'editor', title: `${ed.name}, ${ed.title}`, name: ed.name, skill: 4, lines: chief.slice(0, 4), verdict: serious >= 2 ? 'Back to you for a rewrite' : serious === 1 ? 'One thing first' : 'It runs as filed' },
    { role: 'copy', title: `${ed.desk.charAt(0).toUpperCase()}${ed.desk.slice(1)}`, name: ed.desk, skill: 3, lines: copy.slice(0, 3), verdict: copy.length ? 'Marked up' : 'Clean copy' },
  ];
  const review = { week: state.week, notes, missing: [], ok: !serious && !copy.length, editor: true, uses };
  doc.staffReview = review;
  return review;
}

// ------------------------------------------------------------------------------------------------ the notebook
const BACKGROUND = /\b(not for attribution|on background|off the record|deep background|between us|notebook down|not for print|without attribution)\b/i;
// The sentence of an answer worth a line in the notebook: something said, not the question handed back or a courtesy.
const NOT_A_QUOTE = /^(you asked|on your question|you say|you wrote|i saw that you|they tell me you|before anything else|i take the point about|let me think|i'm with you|i am with you|thank you for|good (morning|afternoon|evening)|hello|yes\.?$|no\.?$|that is a fair question|my critics are|i have been called|ducking is|write that i|what has changed is|nothing has changed, which|you have heard it before|i am consistent|you may print|that is on the record|i will not put a date|that is as far as|beyond that you|quote me exactly|i would say the same to|if that is not clear)/i;
function quotable(t, asked = '') {
  const sents = String(t || '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);
  const aw = new Set(wordsOf(asked).filter((w) => w.length > 3));
  // what is said first is the answer: the first sentence that is the speaker's own statement
  const bad = (x) => { const w = wordsOf(x); return w.length < 4 || NOT_A_QUOTE.test(x) || /["“][^"”]{12,}["”]/.test(x) || /\?$/.test(x) || (aw.size >= 4 && w.filter((y) => aw.has(y)).length >= Math.max(4, aw.size * 0.7)); };
  let i = sents.findIndex((x) => !bad(x));
  if (i < 0) i = sents.findIndex((x) => wordsOf(x).length >= 5 && !/\?$/.test(x));
  if (i < 0) i = 0;
  let out = sents[i] || '';
  // a short verdict ("No.") belongs with the sentence it answers for; a short statement takes the next one with it
  if (i > 0 && /^(yes|no|not yet|never|of course)\b[^.]{0,40}[.,!]?$/i.test(sents[i - 1]) && wordsOf(sents[i - 1]).length <= 8) out = `${sents[i - 1]} ${out}`;
  if (wordsOf(out).length < 14 && sents[i + 1] && !bad(sents[i + 1]) && !NOT_A_QUOTE.test(sents[i + 1])) out = `${out} ${sents[i + 1]}`;
  return truncWords(out, 45).replace(/…$/, '').replace(/^["“]|["”]$/g, '');
}


/** Save what the interviewee just said (the last exchange of an interview thread) in the reporter's notebook. */
export function noteQuote(state, world, threadId) {
  const t = state.threads?.[threadId];
  if (!t || !t.interview || !isPress(state)) return null;
  const ex = t.exchanges || [];
  const reply = ex[ex.length - 1], asked = ex[ex.length - 2];
  if (!reply || reply.who === state.player.id || !String(reply.text || '').trim()) return null;
  const d = desk(state);
  const id = `nq_${threadId}_${ex.length}`;
  if (d.notebook.some((q) => q.id === id)) return null;
  const background = BACKGROUND.test(asked?.text || '');
  const declined = reply.intent === 'refuses' || /\bno comment\b/i.test(reply.text);
  const q = { id, npcId: t.npcId, week: state.week, topic: String(t.topic || '').replace(/^Interview, on the record:\s*/i, '') || 'the week in politics', text: quotable(reply.text, asked?.text || ''), full: String(reply.text).replace(/\s+/g, ' ').trim().slice(0, 700), threadId, background, declined, used: [] };
  d.notebook.push(q);
  if (d.notebook.length > 40) d.notebook.splice(0, d.notebook.length - 40);
  return q;
}
/** What a reporter heard at an event, in the notebook with who said it (batch 8: coverEvent). */
export function noteCover(state, world, { id, npcId = null, topic, text, band = 'fine', heard = '' }) {
  if (!isPress(state) || !String(text || '').trim()) return null;
  const d = desk(state);
  if (d.notebook.some((q) => q.id === id)) return null;
  const clean = truncWords(String(text).replace(/\s+/g, ' ').replace(/^["“]|["”]$/g, '').trim(), 45).replace(/…$/, '');
  // the whole of what was said in the room is in the notes, not only the line the notebook shows
  const full = String(heard || '').replace(/\s+/g, ' ').trim();
  const q = { id, npcId, week: state.week, topic: String(topic || 'the week in politics'), text: clean, full: full && full.includes(clean.slice(0, 20)) ? full.slice(0, 1400) : clean, background: band === 'strong' && !npcId, declined: false, cover: true, used: [] };
  d.notebook.push(q);
  if (d.notebook.length > 40) d.notebook.splice(0, d.notebook.length - 40);
  return q;
}
// ------------------------------------------------------------------------------------------------ the interview itself
const YESNO = /^(will|would|does|do|did|is|are|was|were|has|have|had|can|could|should|shall)\b/i;
/**
 * What the desk needs to answer an interview question as that politician would (desk mode; never sent to the server):
 * who is speaking and from which side of the House, the file the question is about, the party's own lines on it for
 * the side it sits on, the other side's line, and the week's figures.
 */
export function interviewBrief(state, world, thread, text) {
  const id = thread.npcId, n = card(state, world, id) || {};
  const party = partyOf(state, world, id) || n.party || null;
  const gov = govParty(state);
  const topic = String(thread.topic || '').replace(/^Interview, on the record:\s*/i, '') || 'the week in politics';
  const qs = String(text || '').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);
  const asked = qs.filter((x) => /\?$/.test(x)).slice(-1)[0] || qs.slice(-1)[0] || '';
  const iss = issueOfText(state, world, `${text} ${text}`) || issueOfText(state, world, topic);
  const min = ministersNow(state, world).find((m) => m.npcId === id) || null;
  const role = pmNow(state) === id ? 'pm' : Object.values(state.parties || {}).some((x) => x.leaderId === id) ? 'leader' : min ? 'minister' : Object.values(state.ridings || {}).some((r) => r.mp === id) ? 'member' : n.kind === 'candidate' || n.candidate ? 'candidate' : 'other';
  const F = sceneFacts(state, world);
  const rival = party === gov ? (partyIds(state, { includeOther: false }).filter((k) => k !== gov).sort((a, b) => (state.parties[b]?.seats || 0) - (state.parties[a]?.seats || 0))[0] || null) : gov;
  const rid = n.ridingId || Object.keys(state.ridings || {}).find((k) => state.ridings[k].mp === id) || n.candidate?.rid || null;
  const said = (thread.exchanges || []).filter((e) => e.who === id).map((e) => String(e.text || ''));
  return {
    name: n.name || 'the member', party, partyAdj: PN[party] || 'party', role, portfolio: min && min.title !== 'Prime Minister' ? min.title : null, inGov: party === gov, govAdj: PN[gov] || 'governing',
    topic, asked, yesno: YESNO.test(asked.replace(/^[^,]{0,40},\s*(on the record:?\s*)?/i, '').replace(/^(and|but|so)\s+/i, '')), hard: /critics|ducking|why should|admit|resign|failed|broken|embarrass|believe/i.test(text), again: /said that before|what has changed|last time|again/i.test(text),
    background: BACKGROUND.test(text), issueId: iss?.id || null, say: iss ? (iss.say || lowerKeep(iss.title)) : lowerKeep(topic),
    lines: iss ? lineIn(state, iss, party, gov) : [], rivalLine: iss && rival ? (linesFor(iss, rival, gov)[0] || null) : null, rivalAdj: PN[rival] || 'other',
    riding: rid ? world.ridingById?.[rid]?.name || null : null, n: said.length + 1, said,
    facts: { pi: F.pi, u: F.u, bank: F.bank, month: F.month, weeksIn: F.weeksIn, minority: F.minority, short: F.short, govSeats: F.govSeats, majority: F.majority, poll: F.poll ? { gov: F.poll.gov, lead: F.poll.lead, leadPct: F.poll.leadPct, gap: F.poll.gap, name: F.poll.pollster } : null, race: !!(state.races || []).some((r) => r.status === 'open' && r.party === party), campaign: !!state.flags?.campaign },
    outlet: outletName(state, world), noDeal: true,
  };
}
/** The notebook as the composer offers it: newest first, with who said it and whether it can carry a name. */
export function notebookFor(state, world, { weeks = 8 } = {}) {
  return desk(state).notebook.filter((q) => q.week >= state.week - weeks).slice().reverse().map((q) => {
    const n = card(state, world, q.npcId) || {};
    const party = partyOf(state, world, q.npcId) || n.party || null;
    return { ...q, name: n.name || 'A source', party, attribution: q.background ? `a senior ${PN[party] || 'party'} figure` : n.name || 'the source', line: q.background ? `"${q.text}" said a senior ${PN[party] || 'party'} figure, who would not be named.` : `"${q.text}" ${n.name || 'the source'} said.` };
  });
}

function longestRun(a, b) {
  // longest common run of consecutive words (a: the quote, b: the story); returns {len, at} with `at` the end index in a
  let best = 0, at = 0;
  const prev = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    let diag = 0;
    for (let j = 1; j <= b.length; j++) {
      const keep = prev[j];
      prev[j] = a[i - 1] === b[j - 1] ? diag + 1 : 0;
      if (prev[j] > best) { best = prev[j]; at = i; }
      diag = keep;
    }
  }
  return { len: best, at };
}
/**
 * How a story uses the notebook: [{quoteId, npcId, name, party, how, words}] where how is
 *   faithful  the person's words, enough of them, with the name (or the right anonymity for a background source);
 *   clipped   a fragment that stops just before the qualifier ("but", "unless", "not");
 *   burned    a background source named beside their words;
 *   invented  a quotation hung on an interviewed person that the notebook does not hold.
 */
export function quoteUse(state, world, doc, text) {
  const t = String(text || '');
  const tw = wordsOf(t), low = norm(t);
  const out = [];
  const book = desk(state).notebook.filter((q) => q.week >= state.week - 12);
  for (const q of book) {
    const n = card(state, world, q.npcId) || {};
    const fw = wordsOf(q.full);
    const { len, at } = longestRun(fw, tw);
    if (len < Math.min(6, wordsOf(q.text).length)) continue;
    const named = !!surname(n.name) && low.includes(norm(surname(n.name)));
    const party = partyOf(state, world, q.npcId) || n.party || null;
    let how = 'faithful';
    if (q.background && named) how = 'burned';
    else if (len < fw.length && len < 12 && /^(but|unless|although|though|however|not|except|if|until|provided)$/.test(fw[at] || '')) how = 'clipped';
    out.push({ quoteId: q.id, npcId: q.npcId, name: n.name || 'a source', party, how, words: len, named, background: !!q.background, text: q.text });
  }
  // a quotation hung on someone you interviewed that is not in your notes
  const people = [...new Set(book.map((q) => q.npcId))];
  const re = /["“]([^"”]{20,400})["”]/g;
  let m;
  while ((m = re.exec(t))) {
    const around = norm(t.slice(Math.max(0, m.index - 90), m.index + m[0].length + 90));
    const qw = wordsOf(m[1]);
    if (qw.length < 5) continue;
    for (const id of people) {
      const n = card(state, world, id) || {};
      const sn = norm(surname(n.name));
      if (!sn || !around.split(' ').includes(sn)) continue;
      const mine = book.filter((q) => q.npcId === id);
      // a fragment of what they said, word for word, is theirs: only words they never spoke are invented
      if (mine.some((q) => { const r = longestRun(wordsOf(`${q.full} ${q.text}`), qw).len; return r >= Math.min(4, qw.length) || r >= qw.length * 0.6; })) continue;
      if (!out.some((u) => u.npcId === id && u.how === 'invented')) out.push({ quoteId: null, npcId: id, name: n.name, party: partyOf(state, world, id) || n.party || null, how: 'invented', words: qw.length, named: true, background: false, text: truncWords(m[1], 30) });
    }
  }
  return out;
}
/** Fix the quote use on the document as it is filed (called before judgement). */
export function markQuotes(state, world, doc) {
  if (!isPress(state) || !PRESS_KINDS.includes(doc.kind)) return [];
  const uses = quoteUse(state, world, doc, doc.text);
  doc.quotes = uses;
  for (const u of uses) { const q = desk(state).notebook.find((x) => x.id === u.quoteId); if (q && !(q.used ||= []).includes(doc.id)) q.used.push(doc.id); }
  return uses;
}
/** Score points for sourcing (writing.scoreJudgement context): faithful quotes lift a story, fabrication sinks it. */
export function sourcingMod(doc) {
  const u = doc.quotes || [];
  if (!u.length) return { pts: 0, line: null, flags: [] };
  const c = (how) => u.filter((x) => x.how === how).length;
  const pts = Math.min(8, 4 * c('faithful')) - 12 * c('invented') - 5 * c('burned') - 2 * c('clipped');
  const bits = [];
  if (c('faithful')) bits.push(`${c('faithful')} quotation${c('faithful') > 1 ? 's' : ''} straight from your notebook (${u.filter((x) => x.how === 'faithful').map((x) => (x.background ? 'a background source' : x.name)).join(', ')})`);
  if (c('clipped')) bits.push(`${u.find((x) => x.how === 'clipped').name} cut off before the qualifier`);
  if (c('burned')) bits.push(`${u.find((x) => x.how === 'burned').name}, a background source, named`);
  if (c('invented')) bits.push(`a quotation from ${u.find((x) => x.how === 'invented').name} that your notes do not hold`);
  return { pts, line: `Sourcing: ${bits.join('; ')}.`, flags: [...(c('invented') ? ['fabrication'] : []), ...(c('burned') ? ['burns_source'] : [])] };
}
/** What the judge is told about the notebook (short strings; the server strips and bounds them again). */
export function quotesForJudge(state, world, doc) {
  if (!isPress(state) || !PRESS_KINDS.includes(doc.kind)) return null;
  const uses = doc.quotes || quoteUse(state, world, doc, doc.text);
  const book = notebookFor(state, world, { weeks: 4 }).slice(0, 6);
  if (!book.length && !uses.length) return null;
  return {
    notebook: book.map((q) => ({ who: q.name, party: q.party, on: truncWords(q.topic, 10), said: truncWords(q.text, 40), terms: q.background ? 'background, not for attribution' : 'on the record' })),
    used: uses.map((u) => ({ who: u.name, how: u.how, words: truncWords(u.text, 30) })),
  };
}

const REACT = {
  faithful: ['You quoted me straight, and in full. That is rarer than it should be. Call again when you need me.', 'I read it twice looking for the trick and there was none. My words, in order. You may have my number.', 'Fair. Not kind, but fair, and I said what you printed. I will take your call next time.'],
  clipped: ['That was half of my sentence. The half you left out was the half that mattered, and you know it.', 'I said that, and then I said "but". Your readers got the first part. My caucus got the telephone calls.'],
  burned: ['We spoke on background. My name is in your paper. I will not make that mistake with you again, and I will tell others why.', 'Not for attribution means not for attribution. You have cost me a week of explaining and yourself a source.'],
  invented: ['I never said that. I have my own notes of our conversation, and so does my office. I expect a correction.', 'Those are not my words. I do not know whose they are. Your editor will be hearing from me.'],
};
/**
 * The paper is out: the people quoted react to how they were quoted. Regard, trust and a note in the in-tray; a
 * burned or misquoted source goes quiet for a while. Returns the entries for the turn report.
 */
export function applyQuoted(state, world, doc) {
  if (!isPress(state) || !(doc.quotes || []).length || doc.quotedApplied) return [];
  doc.quotedApplied = true;
  const out = [];
  const paper = outletName(state, world);
  const landed = ['triumph', 'success'].includes(doc.result?.band);
  const seen = new Set();
  const rng = rngFrom(state.seed, 'quoted', doc.id);
  for (const u of doc.quotes) {
    if (seen.has(`${u.npcId}|${u.how}`) || !isActive(state, world, u.npcId)) continue;
    seen.add(`${u.npcId}|${u.how}`);
    const rel = relOf(state, u.npcId);
    let regard = 0, line = '';
    if (u.how === 'faithful') {
      regard = (u.background ? 1 : 1.5) + (landed ? 0.5 : 0);
      rel.trust = clamp((rel.trust ?? 50) + 2, 0, 100);
      line = u.background ? `${u.name} saw their words in ${paper} without their name on them, as agreed.` : `${u.name} was quoted fairly in ${paper}${landed ? ', in a piece people read' : ''}.`;
    } else if (u.how === 'clipped') {
      regard = -2; rel.trust = clamp((rel.trust ?? 50) - 3, 0, 100);
      line = `${u.name} says ${paper} printed half a sentence.`;
    } else if (u.how === 'burned') {
      regard = -5; rel.trust = clamp((rel.trust ?? 50) - 10, 0, 100); rel.noInterviewUntil = state.week + 6;
      applyDelta(state, { path: 'press', amount: -1, reason: `Named a background source (${u.name})`, kind: 'event' });
      line = `${u.name} spoke on background and found the name in print. Word of that travels on the Hill.`;
    } else {
      regard = -6; rel.trust = clamp((rel.trust ?? 50) - 12, 0, 100); rel.noInterviewUntil = state.week + 8;
      applyDelta(state, { path: 'press', amount: -2, reason: `${u.name} denies the quotation`, kind: 'event' });
      applyDelta(state, { path: 'profile', amount: -0.5, reason: `${paper} runs a correction`, kind: 'event' });
      line = `${u.name} denies saying it, and ${paper} has to run a correction.`;
    }
    queueRegard(state, u.npcId, regard, u.how === 'faithful' ? `quoted fairly in ${paper}` : u.how === 'clipped' ? `quoted out of context in ${paper}` : u.how === 'burned' ? `named in ${paper} after speaking on background` : `misquoted in ${paper}`, { source: 'code', salience: u.how === 'faithful' ? 2 : 4, tags: ['quoted', u.how], isPublic: true });
    try { addMemory(state, world, u.npcId, { what: u.how === 'faithful' ? `was quoted fairly by ${state.player.name} in ${paper}` : `was ${u.how === 'clipped' ? 'quoted out of context' : u.how === 'burned' ? 'named after speaking on background' : 'misquoted'} by ${state.player.name} in ${paper}`, effect: regard, salience: u.how === 'faithful' ? 2 : 4, tags: ['quoted'], public: u.how !== 'faithful' }, { spread: u.how !== 'faithful' }); } catch { /* the regard is queued either way */ }
    const said = fresh(state, rng, `quoted.${u.how}`, REACT[u.how]);
    const sid = `s_quoted_${doc.id}_${u.npcId}_${u.how}`;
    if (!state.inbox.slips.some((s) => s.id === sid)) state.inbox.slips.push({ id: sid, from: u.npcId, week: state.week, subject: u.how === 'faithful' ? `${u.name} read your piece` : `${u.name} has read your piece, and is not pleased`, text: said, options: u.how === 'faithful' ? [] : ['R-call', 'R-ignore'], lapseWeek: state.week + 3, kind: 'quoted', urgent: u.how === 'invented' || u.how === 'burned' });
    out.push({ npcId: u.npcId, name: u.name, how: u.how, regard, line, said });
  }
  desk(state).sourced.push(...out.map((x) => ({ week: state.week, docId: doc.id, npcId: x.npcId, how: x.how })));
  if (desk(state).sourced.length > 60) desk(state).sourced.splice(0, desk(state).sourced.length - 60);
  return out;
}

// ------------------------------------------------------------------------------------------------ coverage, told
const PARTY_ADJ = { PC: 'Conservative', LIB: 'Liberal', NDP: 'New Democrat', SC: 'Créditiste' };
const CITIES = ['Moncton', 'Trois-Rivières', 'Sudbury', 'Brandon', 'Kamloops', 'Sherbrooke', 'Thunder Bay', 'Red Deer', 'Sydney', 'Kitchener', 'Chicoutimi', 'Prince George', 'Saskatoon', 'Windsor'];
const ROOMS = ['Room 112-N of the Centre Block', 'the Railway Committee Room', 'Room 269 of the West Block', 'Room 371 of the West Block'];
export const COMMITTEES = [['Finance, Trade and Economic Affairs', 'Finance'], ['National Resources and Public Works', 'Energy'], ['Agriculture', 'Agriculture'], ['Transport and Communications', 'Transport'], ['Fisheries and Forestry', 'Fisheries'], ['Labour, Manpower and Immigration', 'Employment'], ['Health, Welfare and Social Affairs', 'Health'], ['External Affairs and National Defence', 'External']];
const GOT = {
  strong: ['a line nobody else in the Gallery has', 'the one exchange that will lead the newscasts', 'a document passed along the bench afterwards', 'a name and a figure the others missed', 'a telephone number written on the back of an order paper', 'the paragraph the minister\'s office will wish it could take back', 'an answer to a question the others did not think to ask', 'the story behind the story, on the record'],
  fine: ['clean notes and two usable quotations', 'enough for a solid story inside the paper', 'a workmanlike account and one good line', 'the facts in the right order and one voice to carry them', 'six hundred words nobody will have to correct', 'what the wire has, and a paragraph it does not', 'a fair account and a name to ring tomorrow'],
  rough: ['nothing the wire did not already have', 'a notebook of platitudes', 'the same three sentences everyone else got', 'a handout and a sore neck', 'a quotation you cannot use and a figure you cannot check', 'four pages of notes with no story in them', 'less than you would have had by staying at your desk'],
};
const WHY = {
  strong: ['because you stayed when the others left for the bar', 'because you had read the estimates the night before', 'because you asked the second question nobody else thought of', 'because your seat let you see who passed the note', 'because you waited by the back stairs afterwards', 'because you already knew the file better than the spokesman did', 'because someone remembered you had quoted them fairly'],
  fine: ['because you were there and paid attention', 'because you knew which exchange mattered', 'because you took down the numbers as well as the adjectives', 'because you asked one plain question and wrote down the answer', 'because you checked a name before you left the room'],
  rough: ['because the story was somewhere else that day', 'because you arrived after the one exchange that counted', 'because nobody would step away from the script', 'because the people who knew were not the people who spoke', 'because your one question went to someone who had been told not to answer it', 'because the room was managed and you let it be'],
};
/**
 * What happened at the event the reporter covered: who was there, what was said, what they came away with and why,
 * from the state of the game. `fx` are the effects the engine applied. Never the same account twice running.
 * @returns {{text: string, facts: object}} facts are short labels the game master can rewrite the account from
 */
export function coverNarration(state, world, E, band, rng, { fx = [], plan = null } = {}) {
  const F = sceneFacts(state, world);
  const gov = govParty(state);
  const nm = (id) => nameOf(state, world, id) || 'a member';
  const pm = nm(pmNow(state));
  const opp = partyIds(state, { includeOther: false }).filter((k) => k !== gov && (state.parties[k]?.seats || 0) > 0).sort((a, b) => (state.parties[b].seats || 0) - (state.parties[a].seats || 0));
  const mins = ministersNow(state, world).filter((m) => m.title !== 'Prime Minister');
  const got = fresh(state, rng, `cover.got.${band}`, GOT[band]);
  const why = fresh(state, rng, `cover.why.${band}`, WHY[band]);
  const press = fx.find((e) => e.path === 'press')?.amount || 0, prof = fx.find((e) => e.path === 'profile')?.amount || 0;
  const moved = `${press >= 0 ? 'Your name among sources went up' : 'Your name among sources slipped'} (press ${press >= 0 ? '+' : ''}${press}, profile ${prof >= 0 ? '+' : ''}${prof}) ${why}.`;
  const figure = fresh(state, rng, 'cover.figure', [`inflation at ${F.pi} per cent`, `unemployment at ${F.u} per cent`, `the bank rate at ${F.bank} per cent`, F.poll ? `a ${F.poll.pollster} that puts the government at ${F.poll.gov}` : `a House where the government has ${F.govSeats} of ${seatsWord(F.total)}`, F.minority ? `a government ${F.short} votes short of a majority` : `a majority of ${F.govSeats - F.majority + 1}`]);
  let who = '', said = '', facts = {};
  if (E.id === 'qp' && plan?.ex?.length) {
    // the exchange the menu named (batch 8), else one of the two hottest
    const x = plan.ex.find((y) => y.askerId === E.npcId && y.topic?.title === E.subject) || plan.ex.slice().sort((a, b) => b.heat - a.heat)[rng.int(0, Math.min(1, plan.ex.length - 1))];
    // what was said: the stock exchange on the subject, or each side's own line on the file
    const lq = [].concat(x.topic?.lines?.[x.party] || []), la = [].concat(x.topic?.lines?.[gov] || []);
    const q = x.topic?.q?.[rng.int(0, (x.topic.q?.length || 1) - 1)] || (lq.length ? lq[rng.int(0, lq.length - 1)] : ''), a = x.topic?.a?.[rng.int(0, (x.topic.a?.length || 1) - 1)] || (la.length ? la[rng.int(0, la.length - 1)] : '');
    who = fresh(state, rng, 'cover.qp.who', [
      `From the front row of the Gallery you watched ${nm(x.askerId)}, ${lowerKeep(x.askerTitle).replace(/^member for/, 'the member for').replace(/^leader of/, 'Leader of')}, go after ${nm(x.ministerId)} on ${x.topic.title}.`,
      `The Gallery was full for ${x.topic.title}: ${nm(x.askerId)} had the floor and ${nm(x.ministerId)}, the ${x.ministerTitle}, had to answer.`,
      `${nm(x.askerId)} rose on ${x.topic.title} and did not sit down until the Speaker made it happen; ${nm(x.ministerId)} took it for the government.`,
    ]);
    said = `${q ? `"${truncWords(q, 28)}"` : 'The question was sharp.'} ${a ? `The answer: "${truncWords(a, 24)}"` : ''}`.trim();
    facts = { event: 'Question Period', asker: nm(x.askerId), minister: nm(x.ministerId), topic: x.topic.title, heat: x.heat };
  } else if (E.id === 'committee') {
    const [cname, word] = (E.committee && COMMITTEES.find((c) => c[0] === E.committee)) || fresh(state, rng, 'cover.committee', COMMITTEES);
    const m = mins.find((y) => (y.portfolios || [y.title]).some((p) => p.includes(word))) || mins[rng.int(0, Math.max(0, mins.length - 1))];
    const critic = opp[0] ? nm(Object.values(state.ridings).map((r) => r.mp).filter((id) => id && id !== state.player.id && partyOf(state, world, id) === opp[0] && isActive(state, world, id)).sort()[rng.int(0, 20)] || leaderNow(state, opp[0])) : 'an opposition member';
    who = fresh(state, rng, 'cover.committee.who', [
      `The Standing Committee on ${cname} sat in ${fresh(state, rng, 'cover.room', ROOMS)}; ${m ? `${m.name}, the ${m.title},` : 'the deputy minister'} was the witness and ${critic} did most of the asking.`,
      `Three reporters turned up for the ${cname} committee. ${m ? m.name : 'The deputy minister'} read a statement; then ${critic} took the estimates apart line by line.`,
    ]);
    said = fresh(state, rng, 'cover.committee.said', [`The argument came down to ${figure}, and whether the department's own forecast believes it.`, `Asked three times what the program will cost next year, the witness gave three answers; ${critic} read all three back.`, `The chairman ruled two questions out of order. The third, on ${figure}, got an answer the minister's staff clearly had not cleared.`]);
    facts = { event: `Committee on ${cname}`, witness: m?.name || 'the deputy minister', critic, figure };
  } else if (E.id === 'presser') {
    const m = mins.find((y) => y.npcId === E.npcId) || (mins.length ? fresh(state, rng, 'cover.presser.min', mins) : null);
    who = fresh(state, rng, 'cover.presser.who', [
      `${m ? `${m.name}, the ${m.title},` : 'A minister'} met the press in the National Press Theatre on Wellington Street with two officials and a prepared text.`,
      `${m ? m.name : 'The minister'} came down to the Press Theatre at eleven; the room was ${band === 'rough' ? 'half empty' : 'full'}, and the television lights were on.`,
    ]);
    said = fresh(state, rng, 'cover.presser.said', [`The announcement was thin; the questions were about ${figure}.`, `The text ran four pages. The news was in what ${m ? surname(m.name) : 'the minister'} would not say when asked about ${figure}.`, `Asked whether ${pm} had approved it, ${m ? surname(m.name) : 'the minister'} said the government speaks with one voice, and looked at the officials.`]);
    facts = { event: 'Ministerial press conference', minister: m?.name || null, title: m?.title || null, figure };
  } else if (E.id === 'opposition') {
    const k = E.party && opp.includes(E.party) ? E.party : opp.length ? fresh(state, rng, 'cover.opp.party', opp) : null;
    const l = k ? nm(leaderNow(state, k)) : 'the Opposition';
    who = fresh(state, rng, 'cover.opp.who', [
      `${l} and two ${PARTY_ADJ[k] || 'opposition'} critics took the Press Theatre for forty minutes.`,
      `The ${PARTY_ADJ[k] || 'opposition'} news conference was in the Opposition lobby: ${l} at the microphone, the research office handing out a two-page backgrounder.`,
    ]);
    said = fresh(state, rng, 'cover.opp.said', [`The charge was simple: ${figure}, and a government that will not say what it means to do about it.`, `${l} would not be drawn on whether the party will vote to bring the government down. The backgrounder was all about ${figure}.`, `Pressed on what ${surname(l)}'s own party would do differently, the answer ran long and said little; the line on ${figure} was the one that will be used.`]);
    facts = { event: 'Opposition news conference', leader: l, party: k, figure };
  } else if (E.id === 'road') {
    const ks = partyIds(state, { includeOther: false }).filter((k) => leaderNow(state, k));
    const k = E.party && ks.includes(E.party) ? E.party : ks.length ? fresh(state, rng, 'cover.road.party', ks) : gov;
    const l = nm(leaderNow(state, k));
    const city = fresh(state, rng, 'cover.road.city', CITIES);
    const crowd = (band === 'rough' ? rng.int(4, 12) : rng.int(15, 70)) * 10;
    who = fresh(state, rng, 'cover.road.who', [
      `You rode the press bus with ${l} to ${city}: a plant gate at seven, a service club at noon and ${crowd} people in a hotel ballroom at night.`,
      `A day on the road with ${l}: the charter to ${city}, ${crowd} at the rally, and the leader working the back of the plane on the way home.`,
    ]);
    said = fresh(state, rng, 'cover.road.said', [`The stump speech has a new passage on ${figure}; it got the only applause that was not arranged.`, `On the plane ${surname(l)} talked for twenty minutes, not for attribution, about ${figure} and about who in the caucus is restless.`, `A man at the plant gate asked ${surname(l)} about ${figure} and would not let go of the handshake until he had an answer.`]);
    facts = { event: 'A day on the road', leader: l, party: k, city, crowd };
  } else if (String(E.id).startsWith('set_')) {
    // a set piece seen from the press table (batch 7): the reporter covers what a member would work on
    const lead = opp[0] || gov;
    if (E.setpiece === 'S-december-vote') {
      who = fresh(state, rng, 'cover.set.vote.who', [
        `You spent the evening in the Gallery above a House that counted itself twice before the bells: the whips on the floor, ${PARTY_ADJ[lead] || lead} members drifting in from the lobby, and the Créditistes in a knot at the back.`,
        `You worked the corridor outside the government lobby while the whips counted: who was in town, who was in hospital, who had a plane to catch, and who was not answering the telephone.`,
      ]);
      said = fresh(state, rng, 'cover.set.vote.said', [`A government whip, not for attribution, gave you the count to the vote: it was closer than the Prime Minister's office is saying in public.`, `The Social Credit members would not say how they would vote; one of them said the price had not been met, and then said he had not said it.`, `On ${figure}, the opposition has its argument; on the count, it has the numbers, if everyone turns up.`]);
      facts = { event: 'The confidence vote', pm, lead };
    } else {
      const city = 'Prince Albert';
      who = fresh(state, rng, 'cover.set.pa.who', [
        `You drove into ${city} with the by-election on every lawn: the old Chief's seat, three parties' signs on the same corner and a committee room on Central Avenue that never closed.`,
        `${city} in the snow: the candidates at the curling rink, the legion and the co-op, and a town that has voted for one man since 1953 deciding who comes next.`,
      ]);
      said = fresh(state, rng, 'cover.set.pa.said', [`On the doorsteps they talked about ${figure} and about Diefenbaker, in that order.`, `The government's candidate's people are confident in public. One of them showed you the canvass sheets and stopped being confident.`, `The NDP have more volunteers than the other two together, and they know which doors to knock on twice.`]);
      facts = { event: 'The Prince Albert by-election', city };
    }
  } else if (/^(by|race|arc|inst|lead)_/.test(String(E.id))) {
    // batch 8: the week's own happenings, each with its subject named
    const subj = E.subject || E.label;
    const src = E.npcId ? nm(E.npcId) : null;
    const kind = String(E.id).split('_')[0];
    who = fresh(state, rng, `cover.${kind}.who`, {
      by: [`You drove out to ${E.place || subj} for the by-election: three committee rooms, the signs on every lawn and the candidates at the legion hall.`, `${E.place || subj} has a by-election and you spent the day in it: the plant gate at seven, coffee row at ten, an all-candidates meeting in a school gym at night.`],
      race: [`You worked the ${subj}: two candidates' hospitality suites, a delegate selection meeting in a church basement, and the counts each camp gives in private.`, `The ${subj} came to a hotel ballroom: speeches, buttons, and delegates being counted in the corridor.`],
      arc: [`You spent the day on ${lowerKeep(subj)}: who is pushing it, who is in the way, and what it will cost.`, `The story behind ${lowerKeep(subj)} took you to three offices and a lunch counter on Sparks Street.`],
      inst: [`You covered ${subj}. ${E.fact || ''}`.trim(), `${subj.charAt(0).toUpperCase()}${subj.slice(1)} was the story of the morning, and you were there for it. ${E.fact || ''}`.trim()],
      lead: [`You went back to ${src || 'your source'} on ${lowerKeep(subj)}, in the office this time and with the notebook out.`, `A second conversation with ${src || 'your source'} about ${lowerKeep(subj)}: shorter than the first, and more useful.`],
    }[kind]);
    const line = E.issueId ? (world.issues || []).find((i) => i.id === E.issueId)?.partyLines?.[E.party || gov] : null;
    said = fresh(state, rng, `cover.${kind}.said`, [`On ${figure}, everyone you asked had an answer and no two were the same.`, `${src ? `${src} said` : 'The best line of the day came from the back of the room:'} the question is ${figure}, and nobody in Ottawa wants to say so first.`, `Off the record you heard more than you can print; on the record, ${src || 'one of them'} was careful.`]);
    facts = { event: E.label, subject: subj, source: src, ...(line ? { line } : {}) };
  } else {
    const city = fresh(state, rng, 'cover.trail.city', CITIES);
    const k = opp.length ? fresh(state, rng, 'cover.trail.party', [gov, ...opp]) : gov;
    who = fresh(state, rng, 'cover.trail.who', [`You spent the day on the hustings in ${city}, where the ${PARTY_ADJ[k] || k} candidate was knocking on doors with a dozen volunteers.`, `The campaign came through ${city}: three all-candidates meetings in two days and a ${PARTY_ADJ[k] || k} committee room that never closed.`]);
    said = fresh(state, rng, 'cover.trail.said', [`On the doorsteps nobody mentioned the leaders; they mentioned ${figure}.`, `The candidate's canvass sheets tell a different story from the national polls, and one organizer let you read them.`]);
    facts = { event: 'The campaign trail', city, party: k, figure };
  }
  // a sentence of the week's air and one of the room, so the same kind of event is not the same account
  const col = weekColour(state, rng, F, { place: E.id === 'road' || E.id === 'hustings' ? 'town' : 'gallery', figure, mps: mins.slice(0, 2).map((m) => m.name) });
  const text = `${who} ${col.aside} ${said} ${col.detail} You came away with ${got}. ${moved}`.replace(/\s+/g, ' ').trim();
  // the line for the notebook: a quoted line from what was said, else the speaker's party line on the issue
  const quoted = (String(said).match(/["“]([^"”]{20,})["”]/) || [])[1];
  const iss = E.issueId ? (world.issues || []).find((i) => i.id === E.issueId) : null;
  const speakerParty = E.npcId ? partyOf(state, world, E.npcId) : null;
  const partyLine = iss && speakerParty ? (linesFor(iss, speakerParty, gov)[0] || iss.partyLines?.[speakerParty] || null) : null;
  const qText = band === 'rough' ? null : quoted || partyLine || facts.line || null;
  const qNpc = E.id === 'qp' && facts.asker ? (plan?.ex || []).find((x) => nm(x.askerId) === facts.asker)?.askerId || E.npcId : E.npcId || null;
  return { text, facts: { ...facts, band, got, ...(qText ? { quote: { npcId: qNpc, text: qText } } : {}) } };
}

// ------------------------------------------------------------------------------------------------ the week's press conferences
/**
 * The press conferences other people held in a week (listed on the Scrums board every week, sitting or not): a
 * minister in the National Press Theatre on a live file, and the Official Opposition's answer. Fixed by the week.
 * → [{id, kind: 'presser'|'opposition', npcId, title, issueId, party}]
 */
export function weekPressers(state, world, wk = state.week) {
  const r = rngFrom(state.seed, 'pressers', wk);
  const gov = govParty(state);
  const live = (world.issues || []).filter((i) => (!i.liveWeek || i.liveWeek <= wk) && (!i.untilWeek || i.untilWeek >= wk));
  if (!live.length) return [];
  const out = [];
  const mins = ministersNow(state, world).filter((m) => m.title !== 'Prime Minister' && m.npcId !== state.player.id);
  const iss = live[r.int(0, live.length - 1)];
  const byFile = mins.find((m) => iss.file && (m.portfolios || [m.title]).some((x) => new RegExp(String(iss.file).split(/[ -]/)[0], 'i').test(x))) || mins[r.int(0, Math.max(0, mins.length - 1))];
  if (byFile) out.push({ id: `presser-${wk}-min`, kind: 'presser', npcId: byFile.npcId, title: `${byFile.name}, ${byFile.title}, on ${lowerKeep(iss.title)}`, issueId: iss.id, party: gov });
  const opp = partyIds(state, { includeOther: false }).filter((k) => k !== gov && (state.parties[k]?.seats || 0) > 0).sort((a, b) => (state.parties[b].seats || 0) - (state.parties[a].seats || 0))[0];
  const lead = opp ? leaderNow(state, opp) : null;
  const iss2 = live[(live.indexOf(iss) + 1 + r.int(0, Math.max(0, live.length - 2))) % live.length];
  if (lead && lead !== state.player.id) out.push({ id: `presser-${wk}-opp`, kind: 'opposition', npcId: lead, title: `${nameOf(state, world, lead)} answers the government on ${lowerKeep(iss2.title)}`, issueId: iss2.id, party: opp });
  return out;
}
