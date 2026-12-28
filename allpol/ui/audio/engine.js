// The audio engine (style bible 2, section 11). It makes no context: ui/kit/stage.js makes one inside the player's
// first tap or key and hands it to attach(). It listens to the stage seam and to nothing else of the game:
//   allpol:scene  → the scene's music (one cue into the next, 1.2 s, equal power) and its room beds
//   allpol:moment → an effect, a sting or a rule; the music dips under a foreground effect and comes back
//   allpol:audio-pref → the stored preference (ui/kit/soundpref.js): volume, the Music switch, the Sound switch
// Buses: music (dipped), sting, effect, room → the two switches → master → a safety limiter → out.
// Rules it keeps: with both switches off it holds no context; a hidden tab is suspended; a context the browser
// leaves suspended is asked for again on every later gesture (stage.rearm) until it runs; one cue is fetched at a
// time, when its scene is entered; at most CAP bytes of decoded audio are held and the buffers of the scene left
// are let go; and every failure (blocked audio, a missing file, a bad file) ends in silence, never in an error.
import { readSoundPref, writeSoundPref } from '../kit/soundpref.js';
import { createCues } from './cues.js';

/** The most decoded audio held, in bytes (four per sample per channel). */
export const CAP = 60e6;
const FADE = 1.2;
const BASE = new URL('../../assets/audio/', import.meta.url).href;
const db = (d) => 10 ** (d / 20);
// the limiter (threshold -3 dB, 20 to 1) adds make-up gain of its own, by the Web Audio rule; TRIM takes it off again
const TRIM = db(-0.6 * (3 - 3 / 20));

export function createEngine(stage, { doc = globalThis.document, win = globalThis, base = BASE } = {}) {
  const cues = createCues();
  const st = { errors: 0, bytes: 0, peak: 0, cues: 0, booked: 0, shots: 0, fetched: 0 }; // counted for the tests
  const held = new Map(); // file → { file, buf, bytes, use, at, loose }: decoded audio, counted
  const loading = new Map(); // file → the promise of its record
  const rooms = new Map(); // bed id → { t: its loop once it has loaded }
  const last = {}; // effect id → when it last played
  let pref = readSoundPref();
  let ctx = null, g = null, index = null, plan = null, track = null, rest = null, asked = null;
  let seq = 0, stop = null, reserved = 0, timer = 0, told = false;
  const now = () => win.performance.now();
  const live = () => !!ctx && ctx.state === 'running';
  const safe = (fn) => (...a) => { try { const r = fn(...a); r?.catch?.(() => { st.errors++; }); return r; } catch { st.errors++; return undefined; } };
  const later = (ms, fn) => win.setTimeout(safe(fn), ms);

  // ---------------------------------------------------------------------------------------------- gains
  function ramp(p, v, secs) { const t = ctx.currentTime, v0 = p.value; p.cancelScheduledValues(t); p.setValueAtTime(v0, t); p.linearRampToValueAtTime(v, t + Math.max(0.01, secs)); }
  function fade(p, from, to, secs, at = ctx.currentTime) { // equal power: the two sides of a cross-fade keep one loudness
    const c = new Float32Array(24);
    for (let i = 0; i < 24; i++) { const x = i / 23; c[i] = from + (to - from) * (to > from ? Math.sin(x * Math.PI / 2) : 1 - Math.cos(x * Math.PI / 2)); }
    p.cancelScheduledValues(at); p.setValueCurveAtTime(c, at, Math.max(0.02, secs));
  }
  function swell(p, low, down, hold, up, back = 1) { // down to low, held, and back
    const t = ctx.currentTime, v0 = p.value;
    p.cancelScheduledValues(t); p.setValueAtTime(v0, t); p.linearRampToValueAtTime(low, t + down);
    p.setValueAtTime(low, t + down + hold); p.linearRampToValueAtTime(back, t + down + hold + up);
  }
  function build() {
    const G = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.003; lim.release.value = 0.25;
    g = { music: G(), sting: G(), sfx: G(), room: G(), musicSw: G(+pref.music), soundSw: G(+pref.sound), master: G(pref.volume), trim: G(TRIM), meter: ctx.createAnalyser() };
    g.music.connect(g.musicSw); g.sting.connect(g.musicSw); g.sfx.connect(g.soundSw); g.room.connect(g.soundSw);
    g.musicSw.connect(g.master); g.soundSw.connect(g.master);
    g.master.connect(lim); lim.connect(g.trim); g.trim.connect(g.meter); g.meter.connect(ctx.destination);
  }

  // ---------------------------------------------------------------------------------------------- files and memory
  const library = () => (index ||= win.fetch(base + 'index.json').then((r) => (r.ok ? r.json() : null)).catch(() => null)
    .then((j) => j || ((index = null), { music: {}, sfx: {} })));
  const cost = (e, n = 1) => Math.ceil((e.seconds || 1) * (e.rate || ctx.sampleRate) * (e.ch || 2) * 4) * n;
  function drop(h) { if (held.get(h.file) === h) { held.delete(h.file); st.bytes -= h.bytes; } }
  function free(h) { if (--h.use <= 0 && h.loose) drop(h); }
  /** Let idle buffers go, oldest first, until `need` more bytes fit under the cap. False when they cannot. */
  function fit(need) {
    for (const h of [...held.values()].sort((a, b) => a.at - b.at)) { if (st.bytes + reserved + need <= CAP) break; if (h.use <= 0) drop(h); }
    return st.bytes + reserved + need <= CAP;
  }
  function decode(ab, e) {
    let c = ctx;
    // an entry with a rate (a stem: mono at 32 kHz) is kept at that rate, not at the context's
    try { if (e.rate && win.OfflineAudioContext) c = new win.OfflineAudioContext(e.ch || 1, 1, e.rate); } catch { c = ctx; }
    return new Promise((ok, no) => { const p = c.decodeAudioData(ab, ok, no); p?.then?.(ok, no); }); // the callback form: an old Safari has no promise
  }
  /** load(file, entry, loose, signal) → the held record with one use taken, or null. Never throws. */
  function load(file, e, loose, signal) {
    const h = held.get(file);
    if (h) { h.at = now(); h.use++; return Promise.resolve(h); }
    if (!loading.has(file)) {
      const c0 = ctx, need = cost(e);
      if (!fit(need)) return Promise.resolve(null);
      reserved += need;
      const p = win.fetch(base + file + (e.v ? `?v=${e.v}` : ''), signal ? { signal } : undefined)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status)))).then((ab) => { st.fetched++; return decode(ab, e); })
        .then((buf) => {
          if (ctx !== c0) return null;
          reserved -= need;
          const bytes = buf.length * buf.numberOfChannels * 4;
          if (!fit(bytes)) return null;
          const rec = { file, buf, bytes, use: 0, at: now(), loose };
          held.set(file, rec); st.bytes += bytes; st.peak = Math.max(st.peak, st.bytes);
          return rec;
        }, (err) => { if (ctx === c0) reserved -= need; if (err?.name !== 'AbortError') st.errors++; return null; }) // a load called off is no failure
        .finally(() => loading.delete(file));
      loading.set(file, p);
    }
    return loading.get(file).then((rec) => { if (rec && held.get(file) === rec) { rec.use++; return rec; } return null; });
  }

  // ---------------------------------------------------------------------------------------------- loops and cues
  // A loop is not the browser's loop flag: the file is the music and its dying tail, and the next pass starts
  // exactly one period after the last while that tail rings on under it. Stems of one cue start on one sample.
  function book(t) {
    while (t.left > 0 && t.next < ctx.currentTime + 1.5) {
      const at = Math.max(t.next, ctx.currentTime + 0.02);
      for (const s of t.stems) { const n = ctx.createBufferSource(); n.buffer = s.h.buf; n.connect(s.gain); n.start(at); t.srcs.add(n); n.onended = () => t.srcs.delete(n); }
      st.booked++; t.left = t.period ? t.left - 1 : 0; t.end = at + t.len; t.next = at + t.period;
    }
  }
  function level(t, v, secs = 2) { // stems join from the lowest up as v goes from 0 to 1; with no v every stem is full
    const n = t.stems.length;
    t.stems.forEach((s, i) => ramp(s.gain.gain, v == null || !i ? 1 : Math.min(1, Math.max(0, v * (n - 1) - (i - 1))), secs));
  }
  function begin(bus, id, hs, period, { passes = 0, delay = 0, secs = FADE, lvl = null } = {}) {
    const out = ctx.createGain(); out.gain.value = 0; out.connect(bus);
    const stems = hs.map((h) => { const gain = ctx.createGain(); gain.connect(out); return { h, gain }; });
    const t = { id, out, stems, srcs: new Set(), period, left: passes || Infinity, next: ctx.currentTime + 0.06 + delay, end: Infinity, len: hs[0].buf.duration, dead: false };
    const first = t.next;
    level(t, lvl, 0); book(t); fade(out.gain, 0, 1, secs, first);
    return t;
  }
  function end(t, secs = FADE) {
    if (!t || t.dead) return;
    t.dead = true; t.left = 0;
    const c0 = ctx, v = t.out.gain.value;
    if (secs > 0.03) fade(t.out.gain, v, 0, secs);
    const off = () => { if (ctx !== c0) return; for (const n of t.srcs) { try { n.stop(); } catch { /* it has ended */ } } t.out.disconnect(); t.stems.forEach((s) => free(s.h)); };
    if (secs > 0.03) later(secs * 1000 + 80, off); else off();
  }
  const quiet = () => { seq++; stop?.abort(); stop = null; asked = null; };

  async function play(p, back) {
    quiet();
    const my = seq, id = p.music;
    const gone = () => { if (my === seq && live()) return false; if (my === seq) asked = null; return true; };
    asked = id;
    const e = (await library()).music?.[id];
    if (gone()) return;
    const files = e ? e.stems || [e.file] : [];
    // two cues are held for the length of a cross-fade; when both do not fit, the old one goes first
    if (e && !fit(cost(e, files.length))) { end(track, 0.3); track = null; await new Promise((r) => { later(400, r); }); if (gone()) return; }
    stop = win.AbortController ? new win.AbortController() : null;
    const hs = [];
    for (const f of files) { // one file at a time
      const h = await load(f, e, true, stop?.signal);
      if (h) hs.push(h);
      if (gone()) { hs.forEach(free); return; }
      if (!h) { hs.forEach(free); hs.length = 0; break; }
    }
    rest = null; end(track); track = null;
    const lead = p.lead && !back ? await shot(g.sting, p.lead, { late: 0 }) : 0; // the sting that states itself first
    if (gone()) { hs.forEach(free); return; }
    asked = null;
    if (!hs.length) return; // no such cue yet, or it could not be had: the room carries the scene
    st.cues++;
    track = begin(g.music, id, hs, e.loop_s || 0, { passes: p.passes, delay: Math.max(0, lead - 1), lvl: plan?.level });
  }

  async function bed(id, r) {
    const e = (await library()).sfx?.[id];
    if (!e || !live()) return; // not recorded: that layer of the room is absent
    const h = await load(e.file, e, true);
    if (!h) return;
    if (rooms.get(id) !== r || !live()) { free(h); return; }
    r.t = begin(g.room, id, [h], e.loop_s || h.buf.duration, { secs: 0.8 });
  }
  function setRooms(ids) {
    for (const [id, r] of rooms) if (!ids.includes(id)) { rooms.delete(id); end(r.t, 0.8); }
    for (const id of ids) if (!rooms.has(id)) { const r = { t: null }; rooms.set(id, r); safe(bed)(id, r); }
  }

  /** apply(plan): make the scene's rooms and music so. An arrival starts the cue; a redraw under the same music does not. */
  function apply(p) {
    if (p) plan = p;
    if (!live() || !plan) return;
    setRooms(pref.sound ? plan.room : []);
    const want = pref.music ? plan.music : null;
    if (!want) { quiet(); end(track); track = null; rest = null; return; }
    if (track?.id === want) { quiet(); level(track, plan.level); return; }
    if (asked === want || (!asked && rest?.id === want)) return; // on its way, or stated and resting: the tick brings it back
    safe(play)(plan);
  }
  function tick() {
    if (!live()) return;
    if (track) {
      book(track);
      if (!track.left && ctx.currentTime > track.end) { rest = { id: track.id, at: now() }; end(track, 0); track = null; } // stated: the room has the scene
    } else if (rest && !asked && plan?.music === rest.id && plan.again && pref.music && now() - rest.at >= plan.again * 1000) safe(play)(plan, true);
    for (const r of rooms.values()) if (r.t) book(r.t);
  }

  // ---------------------------------------------------------------------------------------------- effects and stings
  /** shot(bus, id, { duck, gap, late }) → its length in seconds, or 0 when it was not played. */
  async function shot(bus, id, { duck = 0, gap = 0.03, late = 600 } = {}) {
    const t0 = now();
    if (t0 - (last[id] ?? -1e9) < gap * 1000) return 0;
    last[id] = t0;
    const lib = await library(), e = lib.sfx?.[id] || lib.music?.[id];
    if (!e || !live()) return 0;
    const h = await load(e.file, e, !lib.sfx?.[id]);
    if (!h) return 0;
    if (!live() || (late && now() - t0 > late)) { free(h); return 0; } // a sound that comes late is worse than none
    const n = ctx.createBufferSource(); n.buffer = h.buf; n.connect(bus); n.onended = () => free(h); n.start(); st.shots++;
    if (duck) swell(g.music.gain, db(-duck), 0.06, Math.max(0.1, h.buf.duration - 0.2), 0.7);
    return h.buf.duration;
  }

  // ---------------------------------------------------------------------------------------------- the seam
  const onScene = safe((e) => apply(cues.scene(e.detail)));
  const onMoment = safe((e) => {
    const a = cues.moment(e.detail);
    if (a.plan) apply(a.plan);
    if (!live()) return;
    if (a.rule === 'hush') swell(g.room.gain, db(-12), 0.2, 0, 3);
    if (a.rule === 'fall') swell(g.master.gain, 0, 0.05, 2, 0.3, pref.volume);
    if (pref.sound) for (const id of [].concat(a.sfx || [])) safe(shot)(g.sfx, id, a);
    if (pref.music && a.sting) later((a.after || 0) * 1000, () => shot(g.sting, a.sting, { duck: 9, late: 0 }));
  });
  const onPref = safe(() => {
    pref = readSoundPref();
    if (!pref.music && !pref.sound) detach(); // both off: nothing is held, not even the context
    if (!ctx) { stage.rearm?.(); return; } // the next gesture makes a context and the engine is started again
    ramp(g.master.gain, pref.volume, 0.05); ramp(g.musicSw.gain, +pref.music, 0.25); ramp(g.soundSw.gain, +pref.sound, 0.1);
    apply();
  });
  const onVisible = safe(() => {
    if (!ctx) return;
    if (doc.visibilityState === 'hidden') ctx.suspend?.();
    else { ctx.resume?.()?.catch?.(() => { /* refused: the next gesture asks again */ }); onState(); }
  });
  const onState = safe(() => {
    if (!ctx || ctx.state === 'closed') return;
    if (!live()) { stage.rearm?.(); return; } // suspended or interrupted: ask on every gesture until it runs
    if (!told) { told = true; stage.registerAudio?.(api); }
    apply();
  });

  const api = {
    state: () => ({ ...pref, running: live() }),
    setVolume: safe((v) => { writeSoundPref({ volume: v }); }),
    setMusic: safe((on) => { writeSoundPref({ music: !!on }); }),
    setSound: safe((on) => { writeSoundPref({ sound: !!on }); }),
    /** What a test can measure, since nobody here can hear. */
    probe: () => {
      let rms = 0;
      if (g) { const a = new Float32Array(g.meter.fftSize); g.meter.getFloatTimeDomainData(a); for (const v of a) rms += v * v; rms = Math.sqrt(rms / a.length); }
      return {
        ...st, cap: CAP, context: ctx ? ctx.state : 'none', rate: ctx?.sampleRate || 0, time: ctx?.currentTime || 0, level: rms,
        cue: track?.id || null, asked, resting: rest?.id || null, plan, next: track?.next ?? null, period: track?.period ?? null, left: track?.left ?? null,
        trackGain: track?.out.gain.value ?? null, stems: track ? track.stems.map((s) => s.gain.gain.value) : [], held: [...held.keys()],
        rooms: [...rooms.keys()], roomsOn: [...rooms].filter(([, r]) => r.t).map(([id]) => id),
        musicBus: g?.music.gain.value ?? null, roomBus: g?.room.gain.value ?? null, master: g?.master.gain.value ?? null,
        musicSwitch: g?.musicSw.gain.value ?? null, soundSwitch: g?.soundSw.gain.value ?? null,
      };
    },
  };

  function detach() {
    if (!ctx) return;
    const c = ctx;
    ctx = null; g = null; track = null; rest = null; told = false; reserved = 0; st.bytes = 0;
    quiet(); win.clearInterval(timer); held.clear(); rooms.clear();
    try { c.removeEventListener?.('statechange', onState); c.close?.()?.catch?.(() => {}); } catch { /* already closed */ }
  }
  /** attach(context): take the context stage.js made in the gesture, and sound the scene already on screen. */
  const attach = safe((c) => {
    if (!c || c === ctx) return;
    detach();
    pref = readSoundPref();
    if (!pref.music && !pref.sound) { c.close?.()?.catch?.(() => {}); stage.rearm?.(); return; }
    ctx = c; build();
    c.addEventListener?.('statechange', onState);
    timer = win.setInterval(safe(tick), 300);
    const at = stage.current?.();
    if (at) plan = cues.scene(at);
    told = live(); stage.registerAudio?.(api);
    onState();
  });

  doc.addEventListener('allpol:scene', onScene);
  doc.addEventListener('allpol:moment', onMoment);
  doc.addEventListener('allpol:audio-pref', onPref);
  doc.addEventListener('visibilitychange', onVisible);
  return { attach, api };
}
