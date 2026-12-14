// The player's free forum posts count (owner feedback 7 Dec: "clear influence of posting"). Each turn the engine
// reads the player's unjudged posts from the save's forum records (state.ui.posts), keeps a digest of them (board,
// title, the first forty words, who was addressed), and:
//  - hands them to the forum talk as topics, so members answer them, by name, quoting them (copydesk forumSlots);
//  - tells the live GM about them (world_turn ctx playerPosts);
//  - moves a few small, capped things: the caucus for a caucus post, the party base for a party-forum post, the
//    party's standing on a live issue the post names, and the regard of those who answered.
// Every effect is in the turn's ledger with the post's title as its reason.
import { applyDelta } from './effects.js';
import { queueRegard, card } from './npc.js';
import { issueOfText, moveIssue } from './applause.js';
import { truncWords, words, round, quotableSentences } from './util.js';

export const POSTFX = Object.freeze({ room: 0.3, roomCap: 0.6, issue: 0.1, issueCap: 0.3, regardColleague: 0.4, regardOther: 0.2, regardPerTurn: 4, maxPosts: 4, talkDecay: 0.8 });
const CAUCUS = new Set(['caucus', 'regional_caucus', 'caucus_committees', 'whip']);
const PARTY = new Set(['party_forum', 'hq', 'convention']);
const SKIP = new Set(['gm_ask', 'suggestions']);
// generated thread ids start with their board's prefix (ui/forum/boards.js THREAD_PREFIX); the common ones
const PREFIX = { cau: 'caucus', reg: 'regional_caucus', ccm: 'caucus_committees', whip: 'whip', pf: 'party_forum', hq: 'hq', floor: 'commons', venue: 'commons', scrum: 'scrums', lob: 'lobbies', gm: 'gm_ask', rid: 'riding', qp: 'qp' };
const book = (state) => (state.playerPosts ||= { seen: [], weeks: {}, answered: {}, applause: {}, talk: {} });

function boardOf(state, threadId, post) {
  if (post.board) return post.board;
  const t = state.ui?.threads?.[threadId];
  if (t?.board) return t.board;
  const head = String(threadId).split('-');
  return head[0] === 'pt' ? head[1] : PREFIX[head[0]] || null;
}

/** The player's free posts since the last turn: [{id, threadId, board, title, text, addressed, issueId}]. */
export function digestPlayerPosts(state, world) {
  const p = state.player, B = book(state), seen = new Set(B.seen);
  const out = [];
  for (const [threadId, list] of Object.entries(state.ui?.posts || {})) {
    (list || []).forEach((x, i) => {
      if (!x || x.author !== p.id || x.docId || seen.has(x.id) || (x.kind && x.kind !== 'post') || (x.week ?? state.week) > state.week) return;
      const board = boardOf(state, threadId, x);
      if (!board || SKIP.has(board)) return;
      const text = (Array.isArray(x.body) ? x.body.join(' ') : String(x.body || '')).replace(/\s+/g, ' ').trim();
      if (words(text).length < 4) return;
      const title = x.threadTitle || state.ui?.threads?.[threadId]?.title || x.title || truncWords(text, 8);
      // who was addressed: the people the post names, then the member whose post it answered
      const named = Object.values(world.npcs || {}).filter((n) => n.name && n.id !== p.id && text.includes(n.name.split(' ').slice(-1)[0]) && text.includes(n.name.split(' ')[0])).map((n) => n.id);
      const before = (list.slice(0, i).reverse().find((y) => y.author && typeof y.author === 'string' && y.author !== p.id && world.npcs?.[y.author]) || {}).author;
      const addressed = [...new Set([...(x.addressed || []), ...named, ...(before ? [before] : [])])].filter((id) => world.npcs?.[id]).slice(0, 3);
      const issue = issueOfText(state, world, `${title} ${text}`);
      out.push({ id: x.id, threadId, board, title: String(title).slice(0, 90), text: truncWords(text, 40), full: text, addressed, issueId: issue?.id || null, issueTitle: issue?.title || null, week: x.week ?? state.week });
    });
  }
  return out.slice(-POSTFX.maxPosts);
}

/** Settle the turn's free posts: keep the digest, and apply the small, capped effects (the ledger names each). */
export function settlePlayerPosts(state, world, digest = digestPlayerPosts(state, world)) {
  const p = state.player, B = book(state), wk = state.week;
  const report = [];
  let room = 0, iss = 0;
  for (const d of digest) {
    const why = `Your post: "${truncWords(d.title, 8)}"`;
    const fx = [];
    if (CAUCUS.has(d.board) && ['mp', 'senator'].includes(p.position || 'mp') && room < POSTFX.roomCap) { const a = Math.min(POSTFX.room, POSTFX.roomCap - room); room += a; const got = applyDelta(state, { path: 'caucus', amount: a, reason: why, kind: 'event' }); if (got) fx.push({ label: 'Caucus', amount: round(got, 2) }); }
    else if (PARTY.has(d.board) && (p.position || 'mp') !== 'media' && room < POSTFX.roomCap) { const a = Math.min(POSTFX.room, POSTFX.roomCap - room); room += a; const got = applyDelta(state, { path: 'partyBase', amount: a, reason: why, kind: 'event' }); if (got) fx.push({ label: 'Party base', amount: round(got, 2) }); }
    if (d.issueId && (p.position || 'mp') !== 'media' && p.party && iss < POSTFX.issueCap) {
      const a = Math.min(POSTFX.issue, POSTFX.issueCap - iss); iss += a;
      const got = moveIssue(state, d.issueId, p.party, a);
      if (got) fx.push({ label: `Standing on ${d.issueTitle || d.issueId}`, amount: round(got, 2) });
      B.talk[d.issueId] = round((B.talk[d.issueId] || 0) + 1, 2);   // what people are talking about: the forum talk reads it
    }
    report.push({ id: d.id, board: d.board, title: d.title, fx });
  }
  for (const k of Object.keys(B.talk)) { B.talk[k] = round(B.talk[k] * POSTFX.talkDecay, 2); if (B.talk[k] < 0.1) delete B.talk[k]; }
  B.weeks[wk] = digest.map((d) => ({ id: d.id, threadId: d.threadId, board: d.board, title: d.title, text: d.text, addressed: d.addressed, issueId: d.issueId, fx: report.find((r) => r.id === d.id)?.fx || [] }));
  B.seen.push(...digest.map((d) => d.id));
  if (B.seen.length > 400) B.seen = B.seen.slice(-400);
  for (const k of Object.keys(B.weeks)) if (+k < wk - 12) delete B.weeks[k];
  return report;
}

/**
 * After the forum talk is written: the members who answered a free post answer it in its own thread too, think a
 * little better of the author for the exchange, and the colleagues among them are the post's applause.
 */
export function answerPlayerPosts(state, world, digest, forumWeek = []) {
  const p = state.player, B = book(state);
  let n = 0;
  for (const d of digest) {
    const quoted = quotableSentences(d.full || d.text, 4).map((x) => x.slice(0, 40));
    // a party's own rooms are in camera: only the party's own members answer there
    const inCamera = CAUCUS.has(d.board) || PARTY.has(d.board) || /^(cau|reg|pmo|cab|whip|hq)[-_]/.test(String(d.threadId || ''));
    const sameSide = (id) => (state.npcs?.[id]?.party || world.npcs?.[id]?.party || null) === p.party && !['dead', 'retired', 'defeated', 'absent_from_world'].includes(state.npcs?.[id]?.status);
    const replies = forumWeek.filter((x) => x.playerPost && x.postId === d.id && (!inCamera || sameSide(x.npcId)));
    if (!replies.length) continue;
    const list = ((state.ui ||= {}).posts ||= {})[d.threadId] ||= [];
    const by = [];
    for (const [i, x] of replies.slice(0, 3).entries()) {
      if (!list.some((y) => y.forumSlot === x.slotId)) list.push({ id: `ans_${x.slotId}`, author: x.npcId, week: state.week, day: 3 + Math.min(2, i), time: `${10 + i * 2}:${String(15 + i * 11).padStart(2, '0')}`, kind: 'post', body: [x.text], forumSlot: x.slotId, quote: quoted.length ? { npcId: null, player: true, text: d.text } : null });
      const mate = (world.npcs[x.npcId]?.party || null) === p.party;
      if (n < POSTFX.regardPerTurn) { n++; queueRegard(state, x.npcId, mate ? POSTFX.regardColleague : POSTFX.regardOther, `Answered your post, "${truncWords(d.title, 8)}"`, { source: 'ai', salience: 1, tags: ['forum'], isPublic: true }); }
      if (mate) by.push(x.npcId);
    }
    B.answered[d.id] = replies.map((x) => x.npcId);
    B.applause[d.id] = { count: by.length + Math.min(6, Math.round(by.length * 1.5)), by: by.slice(0, 3), week: state.week, names: by.slice(0, 3).map((id) => card(state, world, id)?.name).filter(Boolean) };
  }
  for (const k of Object.keys(B.applause)) if ((B.applause[k].week || 0) < state.week - 26) { delete B.applause[k]; delete B.answered[k]; }
}
