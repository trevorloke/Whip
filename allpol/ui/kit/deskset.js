// The player's desk from straight above (batch A23): the surface in four lights, the loose things that lie on it, and
// the light that falls on paper there. Pure string functions with no state, safe in Node; everything drawn is
// aria-hidden and takes no pointer. One unit of the stage is one pixel of a stage 1280 wide and 800 high.
//
// The pictures come out of the picture library by id (art/plates.js): desk-above and desk-paper hold the morning and
// have the frames afternoon, dusk and night; desk-<thing> holds the day and has the frame lamp. A picture that is not
// there leaves something whole behind: the leather tile, no thing at all, a plain warm paper.
import { plateFile, esc } from '../../art/index.js';

export const DESK_LIGHTS = ['morning', 'afternoon', 'dusk', 'night'];
const lightOf = (l) => (DESK_LIGHTS.includes(l) ? l : 'morning');
const byLamp = (l) => l === 'dusk' || l === 'night';

/** name → { w, h } in stage units: the thing itself, without the shadow it throws past that box. */
export const THINGS = Object.freeze(Object.fromEntries(Object.entries({
  telephone: [308, 300], keys: [176, 132], cup: [204, 204], folder: [398, 324], diary: [404, 272],
  plate: [200, 60], 'plate-cracked': [200, 60], 'plate-gone': [200, 60], 'print-back': [128, 160], drawer: [440, 96],
}).map(([k, [w, h]]) => [k, Object.freeze({ w, h })])));
/** How far each picture runs past the thing, for its shadow, in stage units: left, top, right, below. */
export const SPILL = Object.freeze({
  telephone: [24, 24, 132, 100], keys: [12, 12, 28, 24], cup: [16, 16, 84, 68], folder: [12, 12, 28, 24], diary: [12, 12, 28, 24],
  plate: [8, 8, 16, 16], 'plate-cracked': [8, 8, 16, 16], 'plate-gone': [8, 8, 16, 16], 'print-back': [8, 8, 20, 20], drawer: [0, 8, 0, 40],
});

// what stands under the picture while it loads, or for good where there is none: the leather tile in that light
const TILE = 'var(--m-leather, none) 0 0 / 340px 340px';
const SHADE = {
  morning: ['rgba(24,24,19,.18)', 'rgba(20,20,16,.42)', '#1E3A2B'], afternoon: ['rgba(40,28,10,.18)', 'rgba(24,18,8,.42)', '#1E3A2B'],
  dusk: ['rgba(14,16,22,.5)', 'rgba(8,10,16,.76)', '#14201B'], night: ['rgba(20,14,8,.6)', 'rgba(8,6,4,.92)', '#12100C'],
};
// the light on paper where there is no picture of it, its ink, and the shadow a sheet throws (down and to the right)
const PAPER = {
  morning: ['#F1EADA', '#443D33', '1px 1px 1px rgba(0,0,0,.34),4px 5px 9px rgba(0,0,0,.34)'],
  afternoon: ['#F2E8D2', '#443C30', '1px 1px 1px rgba(0,0,0,.36),3px 5px 8px rgba(0,0,0,.36)'],
  dusk: ['#E4D8BE', '#3A342B', '1px 1px 2px rgba(0,0,0,.42),5px 7px 14px rgba(0,0,0,.44)'],
  night: ['#E0CDA2', '#362F25', '1px 2px 2px rgba(0,0,0,.5),7px 9px 16px rgba(0,0,0,.52)'],
};

const IDS = (id, light, own) => (light === own ? id : `${id}.${light}`);
const entry = (id) => { const f = plateFile(id); return f && f.files ? f : null; };
const list = (files) => Object.entries(files || {}).map(([w, n]) => [Number(w), n]).filter(([w]) => w > 0).sort((a, b) => a[0] - b[0]);
const src = (n) => `assets/gen/${n}`;
const srcset = (files) => list(files).map(([w, n]) => `${esc(src(n))} ${w}w`).join(', ');
/** A url() that means the same in a style sheet as in the page: a relative one in a custom property is read against the sheet. */
const cssUrl = (n) => { let u = src(n); try { if (globalThis.document?.baseURI) u = new URL(u, document.baseURI).href; } catch { /* the relative one stands */ } return `url("${u.replace(/["\\\n]/g, encodeURIComponent)}")`; };

// The rules travel with the surface, so no style sheet has to be linked for it. On a phone the picture stands at the
// head of the page at its own height and the leather goes on below it.
const RULES = '<style>.dk-top,.dk-top i,.dk-top img{position:absolute;inset:0;pointer-events:none}.dk-top{overflow:hidden;z-index:0}'
  + '.dk-top img{width:100%;height:100%;object-fit:cover;object-position:0 0;display:block;transition:opacity 1.1s ease}'
  + '.dk-top img.is-wait{opacity:0;animation:dk-in 0s 4s forwards}@keyframes dk-in{to{opacity:1}}'
  + '.dk-thing{position:relative;display:block;pointer-events:none}.dk-thing img{position:absolute;display:block;max-width:none}'
  + '@media (max-width:599px){:root{--dk-tall: ;}.dk-top img{bottom:auto;height:auto}}'
  + '@media (prefers-reduced-motion:reduce){.dk-top img{transition:none}}html.is-reduced .dk-top img{transition:none}</style>';

function surface(light, cls = '') {
  const f = entry(IDS('desk-above', light, 'morning'));
  if (!f) return '';
  const wide = list(f.files), tall = f.tall?.files ? f.tall : null, webp = list(f.webp).pop();
  return `<picture>${tall ? `<source media="(max-width: 599px)" type="image/avif" srcset="${srcset(tall.files)}" sizes="100vw" width="${Number(tall.w)}" height="${Number(tall.h)}">` : ''}`
    + `<source type="image/avif" srcset="${srcset(f.files)}" sizes="100vw">`
    + `<img${cls ? ` class="${cls}"` : ''} src="${esc(src((webp || wide[wide.length - 1])[1]))}" width="${Number(f.w)}" height="${Number(f.h)}" alt="" decoding="async" loading="eager"${cls ? '' : ' fetchpriority="high"'}></picture>`;
}

/**
 * deskTop(light, { previous }) → html: the surface, filling its parent (which is positioned), wide and tall pictures
 * both. previous: the light it was. That picture is on screen already; the new one fades in over it when it has
 * arrived (ui/kit/plate.js takes is-wait off a picture that has loaded; four seconds later it shows in any case).
 * Under reduced motion it is a cut. Only the pictures of the light that is on are asked for: see deskWarm().
 */
export function deskTop(light, { previous } = {}) {
  const l = lightOf(light), was = DESK_LIGHTS.includes(previous) && previous !== l ? previous : '';
  const [a, b, c] = SHADE[l];
  const old = was ? surface(was) : '';
  return `<div class="dk-top" data-light="${l}"${was ? ` data-was="${was}"` : ''} aria-hidden="true">${RULES}`
    + `<i style="background:linear-gradient(118deg,${a},${b}),${TILE},${c}"></i>${old}${surface(l, old ? 'is-wait' : '')}</div>`;
}

/** deskThing(name, light, { className }) → html: one object with its own shadow, or '' when there is no file. */
export function deskThing(name, light, { className } = {}) {
  const t = Object.hasOwn(THINGS, name) ? THINGS[name] : null;
  const f = t && (entry(IDS(`desk-${name}`, byLamp(lightOf(light)) ? 'lamp' : 'day', 'day')) || entry(`desk-${name}`));
  if (!f) return '';
  const [l, tp, r, b] = SPILL[name], pc = (v, of) => `${Math.round((v / of) * 1e4) / 100}%`;
  const avif = list(f.files).pop(), webp = list(f.webp).pop();
  return `<span class="dk-thing${className ? ` ${esc(className)}` : ''}" data-thing="${name}" aria-hidden="true" style="width:${t.w}px;height:${t.h}px"><picture>`
    + `<source type="image/avif" srcset="${esc(src(avif[1]))}"><img src="${esc(src((webp || avif)[1]))}" width="${Number(f.w)}" height="${Number(f.h)}" alt="" decoding="async" `
    + `style="left:${pc(-l, t.w)};top:${pc(-tp, t.h)};width:${pc(t.w + l + r, t.w)};height:${pc(t.h + tp + b, t.h)}"></picture></span>`;
}

/**
 * deskVars(light) → style text for the element that holds the desk:
 *   --dk-paper        an image: what this light does to a sheet of white paper that covers the whole desk
 *   --dk-w, --dk-h    its size on the stage (on a phone the window's width, and as high as the tall picture)
 *   --dk-paper-c      the colour under it, for a sheet that lies below the end of the picture on a long phone page
 *   --dk-ink, --dk-ink2   ink on it, and the second ink, both dark enough in its darkest place
 *   --dk-sh           the shadow a flat sheet throws in this light
 */
export function deskVars(light) {
  const l = lightOf(light), [flat, ink2, sh] = PAPER[l];
  const f = entry(IDS('desk-paper', l, 'morning'));
  const wide = f ? cssUrl(list(f.files).pop()[1]) : `linear-gradient(${flat},${flat})`;
  // a phone's page is another shape: --dk-tall is set (to nothing) by the media rule above, and picks the second value
  const tall = f?.tall?.files ? cssUrl(list(f.tall.files).pop()[1]) : `linear-gradient(${flat},${flat})`;
  const th = f?.tall?.files ? Number(f.tall.h) / Number(f.tall.w) : 3.85;
  const pick = (name, phone, desk) => `--dk-t-${name}:var(--dk-tall) ${phone};--dk-${name}:var(--dk-t-${name}, ${desk})`;
  return [pick('paper', tall, wide), pick('w', '100vw', '1280px'), pick('h', `calc(100vw * ${th.toFixed(4)})`, '800px'),
    `--dk-paper-c:${flat}`, '--dk-ink:#1D1A16', `--dk-ink2:${ink2}`, `--dk-sh:${sh}`].join(';');
}

/**
 * deskWarm(light) → fetch the pictures of the lights that are not on, one after another, while the browser has
 * nothing to do. Call it once after the desk has been drawn; it does nothing in Node, on a connection that saves
 * data, or a second time. A light that turns before its picture is here fades in when it arrives.
 */
let warmed = false;
export function deskWarm(light, win = globalThis) {
  if (warmed || !win.document?.createElement || win.navigator?.connection?.saveData) return;
  warmed = true;
  const l = lightOf(light), i = DESK_LIGHTS.indexOf(l);
  const queue = [1, 2, 3].map((n) => surface(DESK_LIGHTS[(i + n) % 4])).filter(Boolean);
  const idle = win.requestIdleCallback ? (f) => win.requestIdleCallback(f, { timeout: 20000 }) : (f) => win.setTimeout(f, 3000);
  const next = () => {
    const html = queue.shift();
    if (!html) return;
    const box = win.document.createElement('div');                      // never put on the page: only its picture is fetched
    box.innerHTML = html.replace(' fetchpriority="high"', ' fetchpriority="low"');
    const img = box.querySelector('img');
    img.onload = img.onerror = () => idle(next);
  };
  idle(next);
}
