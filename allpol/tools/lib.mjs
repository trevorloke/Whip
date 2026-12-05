// Shared helpers for CONTENT's dev-time build scripts (Node 22, no dependencies).
// Paths are resolved from this file, so the scripts run from any working directory.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TOOLS = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(TOOLS, '..');            // allpol/
export const DATA = join(ROOT, 'data');

export const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
export const data = (name) => readJson(join(DATA, name));

/** Write data/<name> with a stable layout: 1-space indent, trailing newline. */
export function writeData(name, value, { compactRows = false } = {}) {
  const p = join(DATA, name);
  mkdirSync(dirname(p), { recursive: true });
  let text;
  if (compactRows && Array.isArray(value)) {
    text = '[\n' + value.map((r) => ' ' + JSON.stringify(r)).join(',\n') + '\n]\n';
  } else {
    text = JSON.stringify(value, null, 1) + '\n';
  }
  writeFileSync(p, text);
  return p;
}

// ---------------------------------------------------------------- calendar
// Week n starts on Monday 1979-06-04 + 7(n-1) (ARCH §3 time.js, D24).
const W1 = Date.UTC(1979, 5, 4);
export function weekOf(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.floor((Date.UTC(y, m - 1, d || 1) - W1) / 86400000 / 7) + 1;
}
export function weekStart(n) {
  return new Date(W1 + (n - 1) * 7 * 86400000).toISOString().slice(0, 10);
}

/** Map people-1979 confidence words to the data's conf scale (firm | fairly_sure | ? | est). */
export function confOf(c) {
  if (!c) return '?';
  if (c === 'verified') return 'firm';
  if (c.startsWith('single-source (conflict)')) return '?';
  if (c.startsWith('single-source')) return 'fairly_sure';
  return '?';
}

export const yearOf = (iso) => (iso ? Number(String(iso).slice(0, 4)) : null);
