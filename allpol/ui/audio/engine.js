// The audio engine (style bible 2, section 11). It makes no context: ui/kit/stage.js makes one inside the player's
// first tap or key and hands it to attach(). It listens to the stage seam and to nothing else of the game:
//   allpol:scene  → the scene's wish for music (chosen and streamed by music.js) and its room beds
//   allpol:moment → an effect, a wish or a rule; the music dips under a foreground effect and comes back
//   allpol:audio-pref → the stored preference (ui/kit/soundpref.js): volume, the Music switch, the Sound switch
// Buses: music (dipped), sting, effect, room → the two switches → master → a safety limiter → out.
// Rules it keeps: with both switches off it holds no context; a hidden tab is suspended; a context the browser
// leaves suspended is asked for again on every later gesture (stage.rearm) until it runs; music is streamed, one
// piece fetched when it is chosen; effects and beds are decoded, at most CAP bytes of them, and the beds of the scene
// left are let go; and every failure (blocked audio, a missing file, a bad file) ends in silence, never in an error.
import { readSoundPref, writeSoundPref } from '../kit/soundpref.js';
import { createCues } from './cues.js';
import { createConductor, createPlayer, readHeard, writeHeard } from './music.js';

/** The most decoded audio held, in bytes (four per sample per channel). */
export const CAP = 60e6;
const BASE = new URL('../../assets/audio/', import.meta.url).href;
const db = (d) => 10 ** (d / 20);
// the limiter (threshold -3 dB, 20 to 1) adds make-up gain of its own, by the Web Audio rule; TRIM takes it off again
const TRIM = db(-0.6 * (3 - 3 / 20));

export function createEngine(stage, { doc = globalThis.document, win = globalThis, base = BASE, home } = {}) {
  const cues = createCues(home);
  const st = { errors: 0, bytes: 0, peak: 0, cues: 0, shots: 0, fetched: 0 }; // counted for the tests
  const held = new Map(); // file → { file, buf, bytes, use, at, loose }: decoded audio, counted
  const loading = new Map(); // file → the promise of its record
  const rooms = new Map(); // bed id → { t: its loop once it has loaded }
  const last = {}; // effect id → when it last played
  const turn = {}; // effect id → how often it has played: its takes go round, so that the same click is not heard twice running
  let pref = readSoundPref();
  let ctx = null, g = null, index = null, lib = null, plan = null, player = null, lead = null;
  let reserved = 0, timer = 0, told = false, muted = 0;
  const now = () => win.performance.now();
  const clock = () => win.Date.now(); // the history of what was heard is kept between visits, so the music goes by the date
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
    .then((j) => (lib = j || ((index = null), { music: {}, sfx: {} }))));
  const cost = (e) => Math.ceil((e.seconds || 1) * (e.rate || ctx.sampleRate) * (e.ch || 2) * 4);
  function drop(h) { if (held.get(h.file) === h) { held.delete(h.file); st.bytes -= h.bytes; } }
  function free(h) { if (--h.use <= 0 && h.loose) drop(h); }
  /** Let idle buffers go, oldest first, until `need` more bytes fit under the cap. False when they cannot. */
  function fit(need) {
    for (const h of [...held.values()].sort((a, b) => a.at - b.at)) { if (st.bytes + reserved + need <= CAP) break; if (h.use <= 0) drop(h); }
    return st.bytes + reserved + need <= CAP;
  }
  function decode(ab, e) {
    let c = ctx;
    // a bed with a rate in the index (mono at 32 kHz) is held at that rate, not at the context's: it takes a third of the room
    try { if (e.rate && win.OfflineAudioContext) c = new win.OfflineAudioContext(e.ch || 1, 1, e.rate); } catch { c = ctx; }
    return new Promise((ok, no) => { const p = c.decodeAudioData(ab, ok, no); p?.then?.(ok, no); }); // the callback form: an old Safari has no promise
  }
  /** load(file, entry, loose) → the held record with one use taken, or null. Never throws. */
  function load(file, e, loose) {
    const h = held.get(file);
    if (h) { h.at = now(); h.use++; return Promise.resolve(h); }
    if (!loading.has(file)) {
      const c0 = ctx, need = cost(e);
      if (!fit(need)) return Promise.resolve(null);
      reserved += need;
      const p = win.fetch(base + file + (e.v ? `?v=${e.v}` : ''))
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status)))).then((ab) => { st.fetched++; return decode(ab, e); })
        .then((buf) => {
          if (ctx !== c0) return null;
          reserved -= need;
          const bytes = buf.length * buf.numberOfChannels * 4;
          if (!fit(bytes)) return null;
          const rec = { file, buf, bytes, use: 0, at: now(), loose };
          held.set(file, rec); st.bytes += bytes; st.peak = Math.max(st.peak, st.bytes);
          return rec;
        }, () => { if (ctx === c0) reserved -= need; st.errors++; return null; })
        .finally(() => loading.delete(file));
      loading.set(file, p);
    }
    return loading.get(file).then((rec) => { if (rec && held.get(file) === rec) { rec.use++; return rec; } return null; });
  }

  // ---------------------------------------------------------------------------------------------- loops (the room beds)
  // A loop is not the browser's loop flag: the file is the bed and its dying tail, and the next pass starts exactly
  // one period after the last while that tail rings on under it.
  function book(t) {
    while (!t.dead && t.next < ctx.currentTime + 1.5) {
      const at = Math.max(t.next, ctx.currentTime + 0.02), n = ctx.createBufferSource();
      n.buffer = t.h.buf; n.connect(t.out); n.start(at); t.srcs.add(n); n.onended = () => t.srcs.delete(n);
      t.next = at + t.period;
    }
  }
  function begin(bus, h, period, secs, level) {
    const out = ctx.createGain(); out.gain.value = 0; out.connect(bus);
    const t = { out, h, srcs: new Set(), period, next: ctx.currentTime + 0.06, dead: false };
    fade(out.gain, 0, level, secs, t.next); book(t);
    return t;
  }
  function end(t, secs) {
    if (!t || t.dead) return;
    t.dead = true;
    const c0 = ctx;
    fade(t.out.gain, t.out.gain.value, 0, secs);
    later(secs * 1000 + 80, () => { if (ctx !== c0) return; for (const n of t.srcs) { try { n.stop(); } catch { /* it has ended */ } } t.out.disconnect(); free(t.h); });
  }

  async function bed(id, r) {
    const e = (await library()).sfx?.[id];
    if (!e || !live()) return; // not recorded: that layer of the room is absent
    const h = await load(e.file, e, true);
    if (!h) return;
    if (rooms.get(id) !== r || !live()) { free(h); return; }
    r.t = begin(g.room, h, e.loop_s || h.buf.duration, 0.8, db(e.gain_db || 0));
  }
  function setRooms(ids, dead) { // dead: a bed that stops at once, as a bell does; the others fade
    for (const [id, r] of rooms) if (!ids.includes(id)) { rooms.delete(id); end(r.t, id === dead ? 0.03 : 0.8); }
    for (const id of ids) if (!rooms.has(id)) { const r = { t: null }; rooms.set(id, r); safe(bed)(id, r); }
  }

  // ---------------------------------------------------------------------------------------------- the music
  const broken = new Map(); // piece → when a file that could not be had may be asked for again
  const music = createConductor({
    heard: readHeard(), save: writeHeard, ask: cues.wish,
    have: (id) => !!lib?.music?.[id] && !(broken.get(id) > clock()),
    act: {
      play: (id, db) => { const e = lib.music[id]; st.cues++; st.fetched++; player.play(id, `${base}${e.file}${e.v ? `?v=${e.v}` : ''}`, e.gain_db || 0, db); },
      stop: (secs) => player?.stop(secs), level: (db, secs) => player?.level(db, secs),
    },
  });
  const playing = () => live() && pref.music && !!lib && !!player;
  function lost() { const t = clock(), id = music.state().on; if (id) broken.set(id, t + 600e3); music.failed(t); }
  let off = false; // music was switched off: when it comes back it does not wait out a rest

  /** apply(plan): make the scene's rooms and music so. */
  function apply(p) {
    if (p) plan = p;
    if (!live() || !plan) return;
    if (!lib) { library().then(safe(() => apply())); return; }
    if (index === null) library(); // it could not be read: every scene asks again
    setRooms(pref.sound ? plan.room : [], plan.dead);
    if (plan.step) { if (pref.sound) safe(shot)(g.sfx, plan.step, { late: 4000, gap: 180 }); plan.step = null; } // the way in, once on arrival
    if (!playing()) return;
    if (plan.lead && plan.lead !== lead) safe(shot)(g.sting, plan.lead, { late: 0, gap: 60 }); // the ident states itself on arrival
    lead = plan.lead;
    const w = plan.music; plan.music = null; // a wish is made once
    music.wish(w, clock());
    if (off) { off = false; music.wake(clock()); music.tick(clock()); }
  }
  function tick() {
    if (!live()) return;
    if (playing()) music.tick(clock());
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
    const all = [e, ...(e.takes || [])], one = all[(turn[id] = (turn[id] ?? -1) + 1) % all.length];
    const h = await load(one.file, { ...e, ...one }, !lib.sfx?.[id]);
    if (!h) return 0;
    if (!live() || (late && now() - t0 > late)) { free(h); return 0; } // a sound that comes late is worse than none
    const n = ctx.createBufferSource(), out = ctx.createGain(); n.buffer = h.buf; n.connect(out); out.gain.value = db(e.gain_db || 0); out.connect(bus); n.onended = () => { out.disconnect(); free(h); }; n.start(); st.shots++;
    if (duck && now() > muted) swell(g.music.gain, db(-duck), 0.06, Math.max(0.1, h.buf.duration - 0.2), 0.7);
    return h.buf.duration;
  }

  // ---------------------------------------------------------------------------------------------- the seam
  const onScene = safe((e) => apply(cues.scene(e.detail)));
  const onMoment = safe((e) => {
    const a = cues.moment(e.detail);
    if (a.plan) apply(a.plan);
    if (a.music && plan && pref.music && (!live() || !lib)) plan.music = a.music; // the engine is still waking: the wish waits with the scene
    if (!live()) return;
    if (a.rule === 'hush') swell(g.room.gain, db(-12), 0.2, 0, 3);
    if (a.rule === 'fall') swell(g.master.gain, 0, 0.05, 2, 0.3, pref.volume);
    if (pref.sound) for (const id of [].concat(a.sfx || [])) safe(shot)(g.sfx, id, a);
    if (a.mute) { muted = now() + a.mute * 1000; swell(g.music.gain, 0, 0.3, a.mute, 1.5); } // under words the music is not there
    if (a.music && playing()) music.wish(a.music, clock());
  });
  const onPref = safe(() => {
    pref = readSoundPref();
    if (!pref.music && !pref.sound) detach(); // both off: nothing is held, not even the context
    if (!ctx) { stage.rearm?.(); return; } // the next gesture makes a context and the engine is started again
    ramp(g.master.gain, pref.volume, 0.05); ramp(g.musicSw.gain, +pref.music, 0.25); ramp(g.soundSw.gain, +pref.sound, 0.1);
    if (!pref.music) { off = true; music.halt(clock()); }
    apply();
  });
  const onVisible = safe(() => {
    if (!ctx) return;
    if (doc.visibilityState === 'hidden') { player?.hide(); ctx.suspend?.(); }
    else { ctx.resume?.()?.catch?.(() => { /* refused: the next gesture asks again */ }); onState(); }
  });
  const onState = safe(() => {
    if (!ctx || ctx.state === 'closed') return;
    if (!live()) { player?.hide(); stage.rearm?.(); return; } // suspended or interrupted: ask on every gesture until it runs
    if (!told) { told = true; stage.registerAudio?.(api); }
    if (doc.visibilityState !== 'hidden') player?.show();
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
        music: music.state(), player: player?.probe() || null, held: [...held.keys()],
        rooms: [...rooms.keys()], roomsOn: [...rooms].filter(([, r]) => r.t).map(([id]) => id),
        musicBus: g?.music.gain.value ?? null, roomBus: g?.room.gain.value ?? null, master: g?.master.gain.value ?? null,
        musicSwitch: g?.musicSw.gain.value ?? null, soundSwitch: g?.soundSw.gain.value ?? null,
      };
    },
  };

  function detach() {
    if (!ctx) return;
    const c = ctx;
    off ||= !pref.music; music.halt(clock()); player?.destroy();
    ctx = null; g = null; player = null; lead = null; told = false; reserved = 0; st.bytes = 0;
    win.clearInterval(timer); held.clear(); rooms.clear();
    try { c.removeEventListener?.('statechange', onState); c.close?.()?.catch?.(() => {}); } catch { /* already closed */ }
  }
  /** attach(context, media): take the context (and, when it has them, the two <audio> elements) stage.js made and started in the
   * gesture, and sound the scene already on screen. */
  const attach = safe((c, media) => {
    if (!c || c === ctx) return;
    detach();
    pref = readSoundPref();
    if (!pref.music && !pref.sound) { c.close?.()?.catch?.(() => {}); stage.rearm?.(); return; }
    ctx = c; build();
    try { player = createPlayer({ ctx, out: g.music, doc, media, onEnd: () => music.ended(clock()), onFail: safe(lost), onError: () => { st.errors++; } }); } catch { player = null; } // no media elements: the rooms and effects still sound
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
