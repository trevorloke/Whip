// Seeded, order-independent randomness (ARCH §3). Every roll derives its own stream from
// (seed, week, ...keys), so modules can be reordered without changing each other's results.
// mulberry32 over an FNV-1a hash. Never use Math.random in engine/ (a test greps for it).

/** FNV-1a 32-bit over the parts joined with '|'. */
export function hashSeed(...parts) {
  const s = parts.map((p) => (p === undefined || p === null ? '' : String(p))).join('|');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A small seeded generator with the helpers the engine uses. */
export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const r = {
    next,
    /** uniform float in [a, b) */
    range: (lo, hi) => lo + (hi - lo) * next(),
    /** integer in [lo, hi] inclusive */
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: (arr) => (arr && arr.length ? arr[Math.floor(next() * arr.length)] : undefined),
    chance: (p) => next() < p,
    normal: (mu = 0, sd = 1) => {
      const u = Math.max(next(), 1e-12), v = next();
      return mu + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
    shuffle: (arr) => {
      const out = arr.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
    /** weighted pick: items [{w, ...}] or (items, weightFn) */
    weighted: (items, wf = (x) => x.w ?? x.weight ?? 1) => {
      const ws = items.map((x) => Math.max(0, wf(x)));
      const tot = ws.reduce((s, w) => s + w, 0);
      if (tot <= 0) return undefined;
      let x = next() * tot;
      for (let i = 0; i < items.length; i++) { x -= ws[i]; if (x < 0) return items[i]; }
      return items[items.length - 1];
    },
  };
  return r;
}

/** The stream for one decision: (state.seed, state.week, ...keys). */
export function rngFor(state, ...keys) {
  return makeRng(hashSeed(state.seed, state.week, ...keys));
}

/** A stream from an explicit seed and keys (world builders, ids, tests). */
export function rngFrom(seed, ...keys) {
  return makeRng(hashSeed(seed, ...keys));
}
