// The game's music (design/realism/MUSIC-DIRECTION.md): the thirteen pieces the owner chose, picked by the game to
// fit the scene. Two halves:
//   createConductor()  the chooser. Pure: it holds no sound, no page and no clock (every call is told the time), so a
//                      test in Node can walk it, and the same walk always gives the same picks.
//   createPlayer()     two <audio> elements streamed into the music bus, one playing and one fading. A two-minute
//                      piece decoded would take over 40 MB, so nothing here is decoded.
// The rules: a piece that fits the new scene carries on; a scene must last four seconds before it changes the music;
// a piece plays through once, then the room is alone for 100 to 200 seconds; the next piece is the one of the pool
// heard longest ago; nothing repeats within ten minutes unless its pool holds nothing else.

/** Times in milliseconds, except the two halves of a change (seconds): the fade, then the room alone. */
export const RULES = Object.freeze({ settle: 4000, fade: 2.5, room: 1.5, rest: [100e3, 200e3], again: 10 * 60e3, arrive: 25e3 });
export const HEARD_KEY = 'allpol.audio.heard.v1';

/** The history: piece id → when it was last heard (ms). Kept between visits, so a reload does not start the same piece again. */
export function readHeard(store = globalThis.localStorage) {
  const out = {};
  try { for (const [id, t] of Object.entries(JSON.parse(store.getItem(HEARD_KEY)) || {})) if (Number.isFinite(t)) out[id] = t; } catch { /* none, or refused: nothing has been heard */ }
  return out;
}
export function writeHeard(heard, store = globalThis.localStorage) { try { store.setItem(HEARD_KEY, JSON.stringify(heard)); } catch { /* private mode: kept for this visit */ } }

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/**
 * createConductor({ heard, have, ask, act, save }).
 *   have(id): is there a file for it now?   ask(): the scene's wish as it stands (a province may have been chosen since)
 *   act: { play(id, db, secs), stop(secs), level(db, secs) }   save(heard)
 * A wish (from cues.js): { key, pool, spare, keep, db, now, cut, room, hold, once, arrive, story }
 *   pool: in order of fit. spare: only when no file of the pool can be had. keep: may carry on, is never picked.
 *   now: acts at once. cut: starts from silence even if the piece already fits. room: seconds of nothing before it.
 *   hold: plays to its end while ordinary scenes pass. once: never returns. arrive: in front at first, then under.
 */
export function createConductor({ heard = {}, have = () => true, ask = null, act = {}, save = null } = {}) {
  let on = null, plan = null, after = null, pending = null, quiet = 0, count = 0, done = null, fresh = false, force = false;
  const choices = (p) => { const c = p.pool.filter(have); return c.length ? c : (p.spare || []).filter(have); };
  const fits = (id, p) => choices(p).includes(id) || !!p.keep?.includes(id);
  const mark = (id, t) => { heard[id] = t; save?.(heard); };
  const seen = (id, t) => Math.min(heard[id] || 0, t); // a clock set back leaves no piece "heard" in the future

  function pick(p, t) {
    const c = choices(p);
    if (!c.length) return null;
    const id = c.reduce((a, b) => (seen(b, t) < seen(a, t) ? b : a)); // never heard: the order of fit decides
    const ago = t - seen(id, t);
    if (!seen(id, t) || ago >= RULES.again || force) return id;
    return c.length === 1 && (p.now || ago >= RULES.rest[0]) ? id : null; // its pool holds nothing else
  }
  function settle(t) {
    const p = pending.p, same = plan?.key === p.key;
    pending = null; plan = p;
    if (same) { if (on && !on.front) act.level?.(p.db, 2); return; }
    done = null; fresh = !!p.arrive;
    if (on && !p.cut && fits(on.id, p)) { on.front = 0; act.level?.(p.db, 2); return; } // it fits: it carries on
    const fade = p.fade ?? RULES.fade;
    if (on) { mark(on.id, t); on = null; act.stop?.(fade); quiet = t + (fade + (p.room ?? RULES.room)) * 1000; }
    else if (p.cut) quiet = t + p.room * 1000;
    else if (p.now || p.arrive) quiet = Math.min(t, quiet); // a new stop on the road does not wait out the last one's rest
  }
  function rest(t) {
    const [a, b] = RULES.rest;
    quiet = t + a + hash(`${on.id}|${count}|${plan?.story || ''}`) % (b - a + 1);
    on = null;
  }
  const release = () => { plan = after || { key: 'none', pool: [], db: 0 }; after = null; }; // the held moment is over: the scene again

  const self = {
    /** The scene (or a moment) wishes this music. null: whatever is playing goes on (the wait, Settings). */
    wish(p, t) {
      if (!p) return;
      if (p.hold) { if (!plan?.hold) after = pending?.p || plan; pending = { p, at: t }; }
      else if (plan?.hold && !p.now && (p.pool.length || p.key === after?.key)) { after = p; pending = null; return; }
      else { if (plan?.hold && !p.now) after = p; pending = { p, at: p.now ? t : t + RULES.settle }; if (plan?.key === p.key) pending.at = t; }
      self.tick(t);
    },
    tick(t) {
      if (pending && t >= pending.at) settle(t);
      if (on) { if (on.front && t >= on.front) { on.front = 0; act.level?.(plan.db, 4); } return; }
      if (!plan || t < quiet || (plan.once && done === plan.key)) return;
      let p = plan;
      if (!p.hold) { const q = ask?.(); if (q && q.key === p.key) p = plan = q; }
      const id = pick(p, t);
      if (!id) { if (p.hold && !choices(p).length) release(); return; }
      const front = p.arrive && fresh;
      on = { id, front: front ? t + RULES.arrive : 0, was: heard[id] };
      fresh = force = false; count++;
      mark(id, t);
      act.play?.(id, front ? 0 : p.db);
    },
    /** The piece has played through. */
    ended(t) {
      if (!on) return;
      mark(on.id, t); rest(t);
      if (plan?.once) done = plan.key;
      if (plan?.hold) release();
    },
    /** It could not be had: it was not heard, and another is tried soon. */
    failed(t) { if (!on) return; if (on.was) heard[on.id] = on.was; else delete heard[on.id]; save?.(heard); on = null; quiet = t + 2000; },
    /** Music switched off, or the context gone. */
    halt(t) { if (on) { mark(on.id, t); on = null; act.stop?.(0.25); } },
    /** Music switched on: something plays now, even if every piece of the pool was heard a short while ago. */
    wake(t) { quiet = t; force = true; done = null; },
    state: () => ({ on: on?.id || null, front: !!on?.front, plan, pending: pending?.p.key || null, quiet, count }),
  };
  return self;
}

// a hundredth of a second of silence: what an element is started on inside a gesture, so that Safari lets it play later
const SILENCE = `data:audio/wav;base64,${'UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YVAA'}${'A'.repeat(110)}==`;
const GESTURES = ['pointerup', 'click', 'touchend', 'keydown'];

/**
 * createPlayer({ ctx, out, doc, media, onEnd, onFail, onError }). media: two <audio> elements already started inside the
 * gesture (stage.js may hand them over); without them two are made here and started at once, while the browser still counts
 * the gesture; one that is refused is asked again on every later gesture until it runs. Nothing is ever shown to the player.
 */
export function createPlayer({ ctx, out, doc, media = null, onEnd, onFail, onError }) {
  const slots = [0, 1].map((i) => {
    const el = media?.[i] || doc.createElement('audio');
    el.preload = 'none'; el.loop = false;
    const gain = ctx.createGain(); gain.gain.value = 0;
    ctx.createMediaElementSource(el).connect(gain); gain.connect(out);
    const s = { el, gain, id: null, base: 0, open: !!media?.[i], wait: false, off: 0, run: 0 };
    el.addEventListener('ended', () => { if (s.id && s === cur) { clear(s); cur = null; onEnd(); } });
    el.addEventListener('error', () => { if (s.id) fail(s); });
    return s;
  });
  let cur = null, hidden = false, dead = false, armed = false;
  const db = (d) => 10 ** (d / 20);

  function clear(s) { // let the file go: a half-loaded one stops loading
    clearTimeout(s.off); s.id = null; s.wait = false; s.run++;
    s.el.pause(); s.el.removeAttribute('src'); s.el.load();
  }
  function fail(s) { onError(); const was = s === cur; clear(s); if (was) { cur = null; onFail(); } }
  function start(s) { // play what the slot holds: a piece, or the silence that opens it
    const run = s.run;
    let p; try { p = s.el.play(); } catch (e) { p = Promise.reject(e); }
    s.wait = false;
    p?.then?.(() => {
      if (run !== s.run || dead) return;
      s.open = true;
      if (!s.id || hidden) s.el.pause();
    }, (e) => {
      if (run !== s.run || dead) return;
      if (e?.name === 'NotAllowedError') { s.wait = true; arm(); } // not in a gesture: the next one asks again
      else if (s.id && e?.name !== 'AbortError') fail(s);
    });
  }
  const open = (s) => { if (s.open || s.id) return; if (!s.el.getAttribute('src')) s.el.src = SILENCE; start(s); };
  function gesture() { if (!armed) return; disarm(); for (const s of slots) if (s.wait && s.id) start(s); else open(s); }
  function arm() { if (armed || dead) return; armed = true; for (const g of GESTURES) doc.addEventListener(g, gesture, true); }
  function disarm() { armed = false; for (const g of GESTURES) doc.removeEventListener(g, gesture, true); }
  function ramp(s, v, secs) { const p = s.gain.gain, t = ctx.currentTime, v0 = p.value; p.cancelScheduledValues(t); p.setValueAtTime(v0, t); p.linearRampToValueAtTime(v, t + Math.max(0.02, secs)); }

  slots.forEach(open);
  return {
    /** play(id, url, gain of the file in dB, level in dB): from its beginning, on the element that is not fading. */
    play(id, url, base, level) {
      const s = slots.find((x) => !x.id) || slots.find((x) => x !== cur) || slots[0];
      if (s.id) clear(s);
      s.run++; s.id = id; s.base = base; cur = s;
      s.gain.gain.cancelScheduledValues(ctx.currentTime); s.gain.gain.value = db(base + level);
      s.el.src = url; s.el.preload = 'auto';
      if (!hidden) start(s);
    },
    level(v, secs) { if (cur) ramp(cur, db(cur.base + v), secs); },
    stop(secs) {
      const s = cur; cur = null;
      if (!s) return;
      ramp(s, 0, secs); s.off = setTimeout(() => { if (!dead) clear(s); }, secs * 1000 + 60);
    },
    hide() { hidden = true; for (const s of slots) if (s.id) s.el.pause(); },
    /** Shown again, or the context runs again: go on from the same place. */
    show() { hidden = false; for (const s of slots) if (s.id && s.el.paused && !s.el.ended) start(s); },
    destroy() { dead = true; disarm(); for (const s of slots) { try { clear(s); } catch { /* it is gone */ } } cur = null; },
    probe: () => ({ id: cur?.id || null, at: cur?.el.currentTime ?? null, paused: cur?.el.paused ?? null, gain: cur?.gain.gain.value ?? null, fading: slots.filter((s) => s.id && s !== cur).map((s) => s.id), open: slots.map((s) => s.open), waiting: slots.some((s) => s.wait) }),
  };
}
