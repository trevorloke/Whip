// The realism ratchet (style bible 2, section 15, question 1; realism plan, section 12). Everything the player sees
// is a photograph, a sheet of live type or a television picture; nothing is drawn unless the drawing is itself a
// real printed artefact. Until the build is finished some drawn things are still on screen. They are listed here,
// each with the batch that removes it. The list may only shrink, and is empty when the build is done.
//
// survey(page) looks at the screen that is up and says what drawn art is on it. It runs inside the readable-text
// walk (tests/ui/contrast.test.mjs), one visit a screen, so it costs no second walk. A drawing that is on neither
// list fails that walk. tests/ui/realism.test.mjs holds the ratchet itself.

/**
 * Drawings that are real printed artefacts and stay: a party's logo, a printed map, the printed seating plan of the
 * House, a chart printed on paper. [selector, what it is]. A drawing matches when it, or an ancestor, matches.
 */
export const PRINTED = [
  ['svg.ap-emblem--logo', "a party's real logo on its white square"],
  ['svg.ap-map', 'a printed map'],
  ['svg.ap-chamber', 'the printed seating plan of the House'],
  ['svg.ap-hemi', 'the seat count printed as a hemicycle'],
  ['figure.ch svg, svg.ch-svg, svg.sb-swing-svg, svg.sb-spark, svg.ui-spark', 'a printed chart and its key'],
  ['.ap-mh svg, .ap-np svg', "a newspaper's own nameplate"],
];

/**
 * Drawn things still allowed, each with the batch that removes it: { sel, what, until }. Only ever shortened.
 * kind 'svg' (the default) is an inline drawing; kind 'part' is a drawn figure inside a printed artefact; kind
 * 'native' is a form control that still looks like the browser's own (it keeps its element and loses that look in
 * the batch named).
 */
export const DRAWN = [
  { sel: 'svg.pl-cut', what: 'a drawn cut in a picture slot', until: 'V1b' },
  { sel: 'svg.ap-cari', what: 'a drawn face', until: 'V1b' },
  { sel: 'svg.ap-cartoon, svg.ap-cartoon-head', what: 'the code-drawn editorial cartoon', until: 'V1b' },
  { sel: 'svg.ap-icon', what: 'a sticker icon', until: 'V3' },
  { sel: 'svg.ap-seal', what: 'a drawn seal', until: 'V3' },
  { sel: 'svg.ap-emblem:not(.ap-emblem--logo), svg.ap-badge', what: 'a drawn badge, rosette or emblem', until: 'V3' },
  { sel: 'svg.ap-stamp', what: 'a drawn rubber stamp', until: 'V3' },
  { sel: 'select', kind: 'native', what: "a select that looks like the browser's own", until: 'V3' },
  { sel: 'input[type="radio"]', kind: 'native', what: "a radio button that looks like the browser's own", until: 'V3' },
  { sel: 'input[type="checkbox"]', kind: 'native', what: "a check box that looks like the browser's own", until: 'V3' },
  { sel: 'input[type="range"]', kind: 'native', what: "a range control that looks like the browser's own", until: 'V3' },
  { sel: '.ap-fh-brand svg', what: 'the drawn mark of the forum header', until: 'V4' },
  { sel: '.ui-dice svg', what: 'the dice on the builder', until: 'V5' },
  { sel: 'svg.ui-hero-art, svg.ui-title-art', what: 'the drawn hero and the drawn title poster', until: 'V6' },
  { sel: '.ui-burst svg', what: 'the sunburst', until: 'V6' },
  { sel: '.ap-speaker', kind: 'part', what: 'the Speaker figure drawn into the seating plan', until: 'V6' },
  { sel: '.ap-meter svg', what: 'a drawn dial or thermometer', until: 'V7' },
  { sel: 'svg.ap-rotary', what: 'the drawn telephone', until: 'V7' },
  { sel: '.ap-letterhead svg', what: 'the drawn crest of a letterhead', until: 'V7' },
  { sel: 'svg.ap-gossip-orn', what: 'the ornament of the gossip column', until: 'V9' },
  { sel: 'svg.pr-tower', what: 'the drawn tower clock of the wait', until: 'V12' },
  { sel: 'svg.pr-bench', what: 'the drawn bench of the Supreme Court', until: 'V14b' },
];

/**
 * Drawn things that are not a whole inline drawing (kind 'part' above, or something drawn in CSS) leave the ratchet
 * by moving here: a selector on this list must never be on screen again.
 */
export const GONE = [];

/* istanbul ignore next: runs in the browser */
function look({ printed, drawn, gone }) {
  const shown = (el) => { if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false; const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  const pathOf = (el) => {
    const parts = [];
    for (let e = el; e && e.nodeType === 1 && parts.length < 4 && e !== document.body; e = e.parentElement) {
      const cls = (e.getAttribute('class') || '').trim().split(/\s+/).filter((c) => c && !/^is-|^ui-enter$/.test(c)).slice(0, 3);
      parts.unshift(e.tagName.toLowerCase() + (e.id && !/\d{3}/.test(e.id) ? `#${e.id}` : '') + cls.map((c) => `.${c}`).join(''));
    }
    return parts.join(' > ');
  };
  const hit = (el, list) => list.find((sel) => { try { return el.matches(sel) || !!el.closest(sel); } catch { return false; } }) || null;
  const out = { drawn: {}, printed: {}, unlisted: [], all: {} };
  // inline drawings: every top-level <svg> and every <canvas> that is on screen, outside the stage
  for (const el of document.querySelectorAll('svg, canvas')) {
    if (el.parentElement?.closest('svg') || el.closest('#stage, #curtain, .st-defs') || !shown(el)) continue;
    const p = pathOf(el);
    out.all[p] = (out.all[p] || 0) + 1;
    const d = hit(el, drawn.filter((x) => x.kind === 'svg').map((x) => x.sel));
    if (d) { out.drawn[d] = (out.drawn[d] || 0) + 1; continue; }
    const pr = hit(el, printed);
    if (pr) { out.printed[pr] = (out.printed[pr] || 0) + 1; continue; }
    out.unlisted.push(p);
  }
  // drawn figures inside a printed artefact, counted while they are still allowed
  for (const d of drawn.filter((x) => x.kind === 'part')) { const n = [...document.querySelectorAll(d.sel)].filter(shown).length; if (n) out.drawn[d.sel] = n; }
  // what has left the ratchet must not come back
  out.returned = gone.filter((sel) => [...document.querySelectorAll(sel)].some(shown));
  // form controls that still look like the browser's own (a control hidden behind its own drawn label is not seen)
  const native = [];
  for (const el of document.querySelectorAll('select, input[type="radio"], input[type="checkbox"], input[type="range"]')) {
    if (!shown(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.appearance === 'none' || cs.webkitAppearance === 'none') continue;
    const kind = el.tagName === 'SELECT' ? 'select' : `input[type="${el.type}"]`;
    const d = drawn.find((x) => x.kind === 'native' && x.sel === kind);
    if (d) out.drawn[d.sel] = (out.drawn[d.sel] || 0) + 1; else native.push(pathOf(el));
    out.all[`native ${kind}`] = (out.all[`native ${kind}`] || 0) + 1;
  }
  out.native = native;
  // the stage: the same two nodes for the whole session, before the page, taking no pointer and no focus
  const stage = document.getElementById('stage'), curtain = document.getElementById('curtain');
  const mark = '__allpolSeen';
  const first = !globalThis.__allpolStageMarked;
  const kept = first || (stage?.[mark] === true && curtain?.[mark] === true && stage.isConnected && curtain.isConnected);
  if (stage) stage[mark] = true;
  if (curtain) curtain[mark] = true;
  globalThis.__allpolStageMarked = true;
  const plates = stage ? [...stage.querySelectorAll('.st-plate')] : [];
  const pictures = plates.filter((p) => { const img = p.querySelector('img'); return img && img.complete && img.naturalWidth > 0; }).length;
  const on = !!stage && getComputedStyle(stage).visibility !== 'hidden' && getComputedStyle(stage).display !== 'none';
  out.stage = {
    present: !!stage && !!curtain,
    kept,
    beforePage: !!stage && !!curtain && !!(stage.compareDocumentPosition(document.getElementById('ui-root')) & Node.DOCUMENT_POSITION_FOLLOWING),
    inert: !!stage && !!curtain && [stage, curtain].every((n) => n.getAttribute('aria-hidden') === 'true' && getComputedStyle(n).pointerEvents === 'none' && !n.querySelector('a, button, input, select, textarea, summary, [tabindex], [contenteditable]')),
    // a stage slot shows a picture or is not drawn: shown with no picture loaded is an empty box
    state: !on ? 'none' : pictures ? 'picture' : 'empty',
    fallback: on && stage.dataset.fallback === 'true',
  };
  out.sideways = document.documentElement.scrollWidth > innerWidth;
  return out;
}

/** survey(page) → { drawn, printed, unlisted, returned, native, stage, sideways, all }: what is drawn on the screen that is up. */
export async function survey(page) {
  return page.evaluate(look, { printed: PRINTED.map(([sel]) => sel), drawn: DRAWN.map(({ sel, kind }) => ({ sel, kind: kind || 'svg' })), gone: [...GONE] });
}

/** A tally over a walk: add(route, survey) at every stop, then problems() and line(). */
export function tally() {
  const stops = [];
  const drawn = {};
  const problems = [];
  const all = {};
  let stageKept = true;
  const stageStates = { none: 0, picture: 0, empty: 0 };
  let fallbacks = 0;
  return {
    add(route, s) {
      stops.push(route);
      for (const [k, n] of Object.entries(s.drawn)) drawn[k] = (drawn[k] || 0) + n;
      for (const [k, n] of Object.entries(s.all)) (all[k] ||= {})[route] = n;
      for (const p of s.unlisted) problems.push(`${route}: a drawing that is on neither list: ${p}`);
      for (const sel of s.returned) problems.push(`${route}: ${sel} left the ratchet and is on screen again`);
      for (const p of s.native) problems.push(`${route}: a form control that looks like the browser's own: ${p}`);
      if (!s.stage.present) problems.push(`${route}: #stage or #curtain is missing`);
      else {
        if (!s.stage.kept) { stageKept = false; problems.push(`${route}: #stage or #curtain was replaced by a redraw`); }
        if (!s.stage.beforePage) problems.push(`${route}: the stage does not stand before #ui-root`);
        if (!s.stage.inert) problems.push(`${route}: the stage takes a pointer event or holds something focusable`);
        if (s.stage.state === 'empty') problems.push(`${route}: the stage is shown with no picture (an empty box)`);
      }
      stageStates[s.stage.state] = (stageStates[s.stage.state] || 0) + 1;
      if (s.stage.fallback) fallbacks++;
      if (s.sideways) problems.push(`${route}: the page scrolls sideways`);
    },
    problems: () => [...new Set(problems)],
    drawn: () => ({ ...drawn }),
    all: () => all,
    /** Ratchet entries that no screen of the walk showed (a hint that one can come off the list). */
    unseen: () => DRAWN.map((d) => d.sel).filter((sel) => !drawn[sel]),
    line: () => `realism: ${stops.length} screens; ${Object.keys(drawn).length} of ${DRAWN.length} kinds of drawn art still allowed were seen (${Object.values(drawn).reduce((a, b) => a + b, 0)} pieces); stage nodes ${stageKept ? 'kept' : 'REPLACED'}; shot: ${stageStates.picture} with a picture (${fallbacks} on a fallback), ${stageStates.none} with none`,
  };
}
