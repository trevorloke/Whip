// The client's own forum records, kept inside the save as state.ui (so they travel with exports): the player's
// posts and threads, the NPC replies drawn for them (fixed once drawn), read markers and drafts. The engine reads the
// player's free posts at the end of each turn (engine/playerposts.js): members answer them in the week's talk, and
// they move a few small, capped things that the turn report lists.
import { st, touch } from '../core.js';

export function ui() {
  const s = st();
  if (!s) return { posts: {}, threads: {}, read: {}, drafts: {}, gm: [], seen: {}, groups: {} };
  s.ui ||= {};
  const u = s.ui;
  u.v ||= 1; u.posts ||= {}; u.threads ||= {}; u.read ||= {}; u.drafts ||= {}; u.gm ||= []; u.seen ||= {}; u.groups ||= {};
  return u;
}
let seq = 0;
export function newId(prefix) { const s = st(); return `${prefix}${s?.week ?? 0}_${Date.now().toString(36)}${(seq++).toString(36)}`; }

/** Append posts (already shaped, authors as ids) to a thread. */
export function addPosts(threadId, posts) {
  const u = ui();
  (u.posts[threadId] ||= []).push(...posts);
  touch();
}
export const postsFor = (threadId) => ui().posts[threadId] || [];
export function createThread({ id, board, title, starter, week, tags = [], kind = null, meta = null }) {
  const u = ui();
  u.threads[id] = { id, board, title, starter, week, tags, kind, meta };
  touch();
  return u.threads[id];
}
export const playerThreads = (board) => Object.values(ui().threads).filter((t) => t.board === board);
// Read markers are {count, hash}: the number of posts read and a hash of the words read, so a thread whose words
// change (a rolling room: the venues, the constituency office, the ministries) shows as new even at the same length.
const fnv = (str, h = 2166136261) => { for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
const bodyOf = (p) => (Array.isArray(p?.body) ? p.body.join(' ') : String(p?.body ?? ''));
/** A post's content hash: its author and its words (a hear-hear is keyed by it, not by the post's place). */
export const postHash = (p) => fnv(`${p?.author?.id || p?.author || ''}|${p?.title || ''}|${bodyOf(p)}`).toString(36);
/** A thread's content hash. */
export function threadHash(t) { if (t._hash) return t._hash; let h = 2166136261; for (const p of t.allPosts || t.posts || []) h = fnv(`${p?.author?.id || p?.author || ''}|${bodyOf(p)}\u0001`, h); return (t._hash = h.toString(36)); }
const countOf = (r) => (r && typeof r === 'object' ? r.count || 0 : r || 0);
export function markRead(threadId, count, hash = null) { const u = ui(); const r = u.read[threadId]; u.read[threadId] = { count: Math.max(countOf(r), count), hash: hash || (r && typeof r === 'object' ? r.hash : null) || null }; }
/** Mark a built thread read: its length and its words. */
export function markThreadRead(t) { markRead(t.id, (t.allPosts || t.posts || []).length, threadHash(t)); }
export function markUnread(threadId) { const u = ui(); u.read[threadId] = 0; }
export const readCount = (threadId) => countOf(ui().read[threadId]);
/** Unread: more posts than were read, or (for a marker that kept the words) different words. */
export function isUnread(t) {
  const r = ui().read[t.id], n = (t.allPosts || t.posts || []).length;
  if (r == null) return n > 0;
  if (typeof r !== 'object') return n > r;
  return n > (r.count || 0) || (!!r.hash && r.hash !== threadHash(t));
}
export function saveDraft(key, value) { const u = ui(); if (value && String(value.text || '').trim()) u.drafts[key] = value; else delete u.drafts[key]; }
export const draft = (key) => ui().drafts[key] || null;
