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
export function markRead(threadId, count) { const u = ui(); if ((u.read[threadId] || 0) < count) { u.read[threadId] = count; } }
export function markUnread(threadId) { const u = ui(); u.read[threadId] = 0; }
export const readCount = (threadId) => ui().read[threadId] || 0;
export function saveDraft(key, value) { const u = ui(); if (value && String(value.text || '').trim()) u.drafts[key] = value; else delete u.drafts[key]; }
export const draft = (key) => ui().drafts[key] || null;
