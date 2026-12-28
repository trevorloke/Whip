// Rain and snow on the stage's canvas (style bible 2, section 10). The director says what falls and when it rests;
// this file is fetched the first time anything falls. The same file is the worker that draws it: a browser that can
// hand a canvas to a worker does, and falling snow then costs the page nothing. Where it cannot, the page draws.
/** At most this many flakes or drops at once. */
export const MOST = 120;
const EVERY = 33; // ms between two pictures: thirty a second are enough

/** The flakes or drops of a sky w by h: { x, y, z, p }, z the nearness (0.35 to 1), p where it is in its sway. */
export function field(kind, w, h, rnd = Math.random) {
  const n = Math.min(MOST, Math.round((w * h) / (kind === 'snow' ? 3400 : 3000)));
  return Array.from({ length: n }, () => ({ x: rnd() * w, y: rnd() * h, z: 0.35 + rnd() * 0.65, p: rnd() * 6.28 }));
}
/** Move everything by dt seconds; what leaves at the bottom comes in at the top. */
export function step({ kind, w, h, bits }, dt, rnd = Math.random) {
  for (const b of bits) {
    if (kind === 'snow') {
      b.y += (26 + 46 * b.z) * dt; b.p += dt; b.x += (Math.sin(b.p) * 9 - 10 * b.z) * dt;
      if (b.y > h + 4) { b.y = -4; b.x = rnd() * w; }
      if (b.x < -4) b.x = w + 4;
    } else {
      b.y += (420 + 380 * b.z) * dt; b.x -= 70 * b.z * dt;
      if (b.y > h + 20) { b.y = -20 - rnd() * 40; b.x = rnd() * (w + 60); }
    }
  }
}
function draw(ctx, { kind, w, h, bits }) {
  ctx.clearRect(0, 0, w, h);
  if (kind === 'snow') ctx.fillStyle = '#F4F1F4'; else { ctx.strokeStyle = '#E4EAEC'; ctx.lineCap = 'round'; }
  for (const b of bits) {
    ctx.beginPath();
    if (kind === 'snow') { ctx.globalAlpha = 0.28 + 0.5 * b.z; ctx.arc(b.x, b.y, 0.7 + 1.7 * b.z * b.z, 0, 6.284); ctx.fill(); }
    else { ctx.globalAlpha = 0.08 + 0.2 * b.z; ctx.lineWidth = 0.6 + 0.7 * b.z; ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - 1.6 * b.z, b.y + 9 + 13 * b.z); ctx.stroke(); }
  }
}
/** The one who draws, on the page or in the worker. say({ kind, w, h, rest }): kind null stops it and clears. */
function painter(canvas) {
  const ctx = canvas.getContext('2d');
  let sky = null, timer = 0, at = 0;
  const tick = () => { const now = performance.now(); step(sky, Math.min(0.05, (now - at) / 1000)); at = now; draw(ctx, sky); timer = setTimeout(tick, EVERY); };
  return ({ kind, w, h, rest }) => {
    clearTimeout(timer); timer = 0;
    if (!kind) { sky = null; ctx.clearRect(0, 0, canvas.width, canvas.height); return; }
    if (!sky || sky.kind !== kind || sky.w !== w || sky.h !== h) { canvas.width = w; canvas.height = h; sky = { kind, w, h, bits: field(kind, w, h) }; draw(ctx, sky); }
    if (!rest) { at = performance.now(); timer = setTimeout(tick, EVERY); }
  };
}

/**
 * createWeather(canvas) → say({ kind, w, h, rest }). The canvas goes to the worker once the worker has answered; until
 * then the wish is kept, and if it never comes up (an old browser) the page draws.
 */
export function createWeather(canvas) {
  let wish = null, to = null;
  const say = (x) => { wish = x; to?.(x); };
  const here = () => { if (!to) { to = painter(canvas); if (wish) to(wish); } };
  if (typeof Worker === 'undefined' || !canvas.transferControlToOffscreen) { here(); return say; }
  try {
    const worker = new Worker(import.meta.url, { type: 'module' });
    worker.onerror = (e) => { e.preventDefault?.(); here(); };
    worker.onmessage = () => {
      if (to) return;
      const off = canvas.transferControlToOffscreen();
      worker.postMessage({ canvas: off }, [off]);
      to = (x) => worker.postMessage(x);
      if (wish) to(wish);
    };
  } catch { here(); }
  return say;
}

// ------------------------------------------------------------------------------------------------ in the worker
if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope) {
  let say = null;
  globalThis.onmessage = ({ data }) => { if (data.canvas) say = painter(data.canvas); else say?.(data); };
  globalThis.postMessage('ready');
}
