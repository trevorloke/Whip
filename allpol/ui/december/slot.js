// Where the two December fortnights are kept (batch S4): two keys of their own in this browser, and nothing else. They
// are in no list of saved games, and the player's saves are never read or written from here.
//   allpol.december          the slot: what was answered, and nothing that can be worked out from it
//   allpol.december.record   the record of play: what was pressed, when, and any error. It never leaves this browser.
// A browser that keeps nothing (a private window) plays on from memory.
export const SLOT_KEY = 'allpol.december', RECORD_KEY = 'allpol.december.record';
/** The record holds the last so many lines; the oldest go first. */
export const RECORD_MAX = 1500;

const memory = new Map();
function read(key) { try { const t = globalThis.localStorage.getItem(key); return t == null ? memory.get(key) ?? null : JSON.parse(t); } catch { return memory.get(key) ?? null; } }
function write(key, value) { memory.set(key, value); try { globalThis.localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } }

export const readSlot = () => read(SLOT_KEY);
export const writeSlot = (slot) => write(SLOT_KEY, slot);

/** The record of play. now() → the time in ms; a test hands in its own. */
export function openRecord({ now = () => Date.now() } = {}) {
  const was = read(RECORD_KEY), rec = was?.v === 1 && Array.isArray(was.lines) ? was : { v: 1, lines: [] };
  /** One line: when, what, and about what. */
  const add = (what, about = null) => {
    rec.lines.push([new Date(now()).toISOString(), what, ...(about == null || about === '' ? [] : [about])]);
    if (rec.lines.length > RECORD_MAX) rec.lines.splice(0, rec.lines.length - RECORD_MAX);
    write(RECORD_KEY, rec);
  };
  return { add, lines: rec.lines, text: () => `${JSON.stringify({ v: 1, lines: rec.lines }, null, 1)}\n` };
}
