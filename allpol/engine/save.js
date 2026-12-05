// Saves (ARCH §12): a snapshot of the state (with its append-only log), version + migrate(), gzip via
// CompressionStream (plain JSON when unavailable), and three storage adapters: memory (tests, sims), IndexedDB
// (the browser: database "allpol", stores "saves" and "meta") and localStorage (settings and the last slot id only;
// every access wrapped). Loading never calls the AI.
import { SAVE_VERSION, migrate } from './state.js';
import { clone } from './util.js';

export const SAVE_FORMAT = 'allpol-save';
export const FILE_EXT = '.allpol';

// ------------------------------------------------------------------------------------------------ pruning
/**
 * Prune at each wrap: aiResults keep effects, hash, model and usage (text only if pinned); the feed keeps the last 8
 * weeks plus pinned pages; older feeds keep the lead headline per outlet.
 */
export function prune(state, { feedWeeks = 8 } = {}) {
  for (const [k, r] of Object.entries(state.aiResults || {})) {
    if (r && !r.pinned && r.text != null && (state.week - (r.week ?? state.week)) > 1) delete r.text;
    void k;
  }
  const pinned = new Set((state.press?.scrapbook || []).map((s) => s.week));
  for (const w of Object.keys(state.press?.feed || {})) {
    if (state.week - +w < feedWeeks || pinned.has(+w)) continue;
    const f = state.press.feed[w];
    if (f && !f.pruned) state.press.feed[w] = { week: +w, pruned: true, pages: (f.pages || []).map((p) => ({ outlet: p.outlet, date: p.date, lead: { headline: p.lead?.headline } })) };
  }
  return state;
}

// ------------------------------------------------------------------------------------------------ encode / decode
/** A save object: {format, version, savedWeek, label, state}. `savedAt` is passed in (the engine reads no clock). */
export function snapshot(state, { label = null, savedAt = null } = {}) {
  return { format: SAVE_FORMAT, version: SAVE_VERSION, savedWeek: state.week, label: label || `Week ${state.week}`, savedAt, player: state.player?.name || null, state: clone(state) };
}
/** Restore a save object (or a bare state) through the migrate chain. */
export function restore(obj) {
  if (!obj || typeof obj !== 'object') throw new Error('not a save');
  const st = obj.format === SAVE_FORMAT ? obj.state : obj;
  return migrate(clone(st));
}
const hasCS = () => typeof globalThis.CompressionStream === 'function' && typeof globalThis.DecompressionStream === 'function';
/** Gzip a JSON value to bytes (Uint8Array). Falls back to UTF-8 JSON bytes. */
export async function encode(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  if (!hasCS()) return bytes;
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
/** Decode bytes from encode() (gzip or plain JSON). */
export async function decode(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (u8[0] === 0x1f && u8[1] === 0x8b) {
    if (!hasCS()) throw new Error('gzip save but no DecompressionStream');
    const stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'));
    return JSON.parse(new TextDecoder().decode(await new Response(stream).arrayBuffer()));
  }
  return JSON.parse(new TextDecoder().decode(u8));
}
/** One `.allpol` export file (gzip JSON) as a Blob. */
export async function exportFile(state, opts = {}) {
  const bytes = await encode(snapshot(state, opts));
  return new Blob([bytes], { type: 'application/gzip' });
}
/** Import a `.allpol` file (Blob, ArrayBuffer or Uint8Array) → a migrated state. */
export async function importFile(fileOrBytes) {
  const buf = fileOrBytes instanceof Blob ? await fileOrBytes.arrayBuffer() : fileOrBytes;
  return restore(await decode(buf));
}

// ------------------------------------------------------------------------------------------------ adapters
/** In-memory store (tests and sims). */
export function memoryStore() {
  const saves = new Map(), meta = new Map();
  return {
    kind: 'memory',
    async put(slot, bytes, info) { saves.set(slot, bytes); meta.set(slot, info); },
    async get(slot) { return saves.get(slot) ?? null; },
    async list() { return [...meta.entries()].map(([slot, info]) => ({ slot, ...info })); },
    async remove(slot) { saves.delete(slot); meta.delete(slot); },
  };
}
/** IndexedDB store (browser). Database "allpol", stores "saves" (slot → bytes) and "meta" (slot → info). */
export function indexedDbStore(idb = globalThis.indexedDB) {
  if (!idb) return null;
  let dbp = null;
  const open = () => (dbp ||= new Promise((res, rej) => {
    const rq = idb.open('allpol', 1);
    rq.onupgradeneeded = () => { const db = rq.result; if (!db.objectStoreNames.contains('saves')) db.createObjectStore('saves'); if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta'); };
    rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
  }));
  const tx = async (stores, mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction(stores, mode); let out; Promise.resolve(fn(t)).then((v) => { out = v; }); t.oncomplete = () => res(out); t.onerror = () => rej(t.error); }); };
  const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  return {
    kind: 'indexeddb',
    put: (slot, bytes, info) => tx(['saves', 'meta'], 'readwrite', (t) => { t.objectStore('saves').put(bytes, slot); t.objectStore('meta').put(info, slot); }),
    get: (slot) => tx(['saves'], 'readonly', (t) => req(t.objectStore('saves').get(slot))),
    list: () => tx(['meta'], 'readonly', async (t) => { const s = t.objectStore('meta'); const [keys, vals] = await Promise.all([req(s.getAllKeys()), req(s.getAll())]); return keys.map((k, i) => ({ slot: k, ...vals[i] })); }),
    remove: (slot) => tx(['saves', 'meta'], 'readwrite', (t) => { t.objectStore('saves').delete(slot); t.objectStore('meta').delete(slot); }),
  };
}
/** localStorage holds only settings and the last slot id (try/catch on every access). */
export const prefs = {
  get(key, dflt = null) { try { const v = globalThis.localStorage?.getItem(`allpol.${key}`); return v == null ? dflt : JSON.parse(v); } catch { return dflt; } },
  set(key, value) { try { globalThis.localStorage?.setItem(`allpol.${key}`, JSON.stringify(value)); return true; } catch { return false; } },
};
/** The default store: IndexedDB in a browser, memory otherwise. */
export function defaultStore() { return indexedDbStore() || memoryStore(); }

// ------------------------------------------------------------------------------------------------ slots
/** Save to a slot (default "auto"); returns the info record. */
export async function saveGame(store, state, { slot = 'auto', label = null, savedAt = null } = {}) {
  prune(state);
  const snap = snapshot(state, { label, savedAt });
  const bytes = await encode(snap);
  const info = { label: snap.label, week: state.week, player: snap.player, version: SAVE_VERSION, savedAt, bytes: bytes.length };
  await store.put(slot, bytes, info);
  prefs.set('lastSlot', slot);
  return { slot, ...info };
}
/** Load a slot → migrated state (or null). */
export async function loadSlot(store, slot) {
  const bytes = await store.get(slot);
  if (!bytes) return null;
  return restore(await decode(bytes));
}
export async function listSaves(store) { return (await store.list()).sort((a, b) => (b.week || 0) - (a.week || 0)); }
