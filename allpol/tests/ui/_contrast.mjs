// A reusable contrast and overflow walker for Playwright pages (no dependencies).
//
// audit(page) looks at every visible text node on the page as it is drawn right now and returns
//   { overflow: {scrollWidth, innerWidth} | null, failures: [{ path, text, fg, bg, ratio, need, size, how }], checked }
//
// How a text node is judged (WCAG 2.x contrast, AA): its computed colour (through every ancestor's opacity) against
// the nearest ancestor with an opaque background-color, with translucent backgrounds composited on the way. Where an
// ancestor paints a background-image, or the glyph box overlaps an <img>, <svg>, <canvas> or <video>, or the text is
// SVG text, the walker cannot know the ground from the styles, so it samples the pixels of a screenshot taken with
// all text made transparent and judges the colour against what is really painted under the glyph box (the result is
// the ratio that 85 per cent of the sampled pixels reach). Running text (BODY_TEXT: the paragraphs a player sits and
// reads) needs 7:1 at any size; other text needs 4.5:1; other text of 24px and up, or 18.66px and up in bold, needs 3:1.
// Disabled controls are exempt, as in WCAG. (The second ink reaches 7:1 on a bond sheet and not on pink or manila, so
// the same floor keeps it out of running text on those two stocks.)
// Before it measures, audit() calls window.__allpolFreeze() (ui/kit/stage.js) so that nothing on the stage moves and
// the shot keeps its height while the window is resized; it lets the stage go again when it is done.
import { inflateSync } from 'node:zlib';

// ------------------------------------------------------------------------------------------------ colour maths
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export const luminance = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export function ratio(a, b) { const la = luminance(a), lb = luminance(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); }
export const over = (top, alpha, under) => top.map((c, i) => c * alpha + under[i] * (1 - alpha));
export function hex(str) { const h = String(str).replace('#', ''); const f = h.length === 3 ? [...h].map((c) => c + c).join('') : h; return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)); }
export const toHex = (rgb) => '#' + rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');

// ------------------------------------------------------------------------------------------------ a small PNG reader
/** decodePng(buffer) → { width, height, channels, data } for the 8-bit, non-interlaced PNGs a browser screenshot gives. */
export function decodePng(buf) {
  let p = 8, width = 0, height = 0, type = 0, depth = 0;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), name = buf.toString('latin1', p + 4, p + 8), body = buf.subarray(p + 8, p + 8 + len);
    if (name === 'IHDR') { width = body.readUInt32BE(0); height = body.readUInt32BE(4); depth = body[8]; type = body[9]; if (body[12]) throw new Error('interlaced PNG'); }
    else if (name === 'IDAT') idat.push(body);
    else if (name === 'IEND') break;
    p += 12 + len;
  }
  if (depth !== 8 || (type !== 2 && type !== 6)) throw new Error(`PNG type ${type}/${depth} not supported`);
  const ch = type === 6 ? 4 : 3, stride = width * ch;
  const raw = inflateSync(Buffer.concat(idat));
  const data = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? data[dst + x - ch] : 0, b = y ? data[dst + x - stride] : 0, c = x >= ch && y ? data[dst + x - stride - ch] : 0;
      let v = raw[src + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      data[dst + x] = v & 255;
    }
  }
  return { width, height, channels: ch, data };
}

// ------------------------------------------------------------------------------------------------ the in-page walk
/** Running text, held to 7:1 (design/STYLE-2.md, section 2): prose, a newspaper's body, Hansard's body, a letter. */
export const BODY_TEXT = '.ui-prose p, .np-body p, .hs-body p, .ui-letter p';
/* istanbul ignore next: runs in the browser */
function walk(bodyText) {
  const parse = (str) => {
    const m = String(str || '').match(/rgba?\(([^)]+)\)/);
    if (!m) { const c = String(str || '').match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/); return c ? [c[1] * 255, c[2] * 255, c[3] * 255, c[4] == null ? 1 : +c[4]] : null; }
    const p = m[1].split(/[,/\s]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p[3] == null ? 1 : p[3]];
  };
  const mix = (top, a, under) => [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a));
  const sx = scrollX, sy = scrollY, vw = document.documentElement.clientWidth;
  const media = [...document.querySelectorAll('img, svg, canvas, video')].filter((el) => !el.closest('svg svg') && el.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) !== false)
    .map((el) => ({ el, r: el.getBoundingClientRect() })).filter((m) => m.r.width > 1 && m.r.height > 1);
  const hits = (r, m) => r.left < m.r.right - 0.5 && r.right > m.r.left + 0.5 && r.top < m.r.bottom - 0.5 && r.bottom > m.r.top + 0.5;
  const pathOf = (el) => {
    const parts = [];
    for (let e = el; e && e.nodeType === 1 && parts.length < 4 && e !== document.body; e = e.parentElement) {
      const cls = (e.getAttribute('class') || '').trim().split(/\s+/).filter((c) => c && !/^is-|^ui-enter$/.test(c)).slice(0, 2);
      const states = (e.getAttribute('class') || '').trim().split(/\s+/).filter((c) => /^is-/.test(c)).slice(0, 2);
      parts.unshift(e.tagName.toLowerCase() + (e.id && !/\d{3}/.test(e.id) ? `#${e.id}` : '') + [...cls, ...states].map((c) => `.${c}`).join(''));
    }
    return parts.join(' > ');
  };
  /** The ground under an element from the styles: colour, or null with a reason when only pixels can tell. */
  const groundOf = (el) => {
    const layers = [];
    let image = false;
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') { image = true; break; }
      const bg = parse(cs.backgroundColor);
      if (bg && bg[3] > 0) { layers.push(bg); if (bg[3] >= 0.999) break; }
      if (e === document.documentElement) break;
    }
    if (image) return null;
    let base = [255, 255, 255];
    const last = layers[layers.length - 1];
    if (last && last[3] >= 0.999) { base = last.slice(0, 3); layers.pop(); }
    for (let i = layers.length - 1; i >= 0; i--) base = mix(layers[i], layers[i][3], base);
    return base;
  };
  const opacityOf = (el) => { let o = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o; };
  /** The part of a rect that is not clipped away by an ancestor's overflow. */
  const clipped = (r, el) => {
    let { left, top, right, bottom } = r;
    for (let e = el; e && e.nodeType === 1 && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.position === 'fixed') break;
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible' || cs.clip !== 'auto' || (cs.clipPath && cs.clipPath !== 'none')) {
        const b = e.getBoundingClientRect();
        if (cs.overflowX !== 'visible' || cs.clip !== 'auto') { left = Math.max(left, b.left); right = Math.min(right, b.right); }
        if (cs.overflowY !== 'visible' || cs.clip !== 'auto') { top = Math.max(top, b.top); bottom = Math.min(bottom, b.bottom); }
      }
    }
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  };
  const out = [];
  const add = (el, text, rects, o = {}) => {
    if (!rects.length) return;
    if (el.closest('[disabled], [aria-disabled="true"], [inert], [data-contrast-skip]')) return;
    if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, contentVisibilityAuto: true })) return;
    const boxes = rects.map((r) => clipped(r, el)).filter((r) => r.width >= 2 && r.height >= 2 && r.right > 0 && r.left < vw && r.bottom + sy > 0);
    if (!boxes.length) return;
    const cs = getComputedStyle(el);
    const svgText = !!el.closest('svg');
    let fg = o.fg ? parse(o.fg) : parse(svgText ? cs.fill : (cs.webkitTextFillColor && cs.webkitTextFillColor !== cs.color ? cs.webkitTextFillColor : cs.color));
    if (!fg) return;
    const alpha = fg[3] * opacityOf(el) * (svgText ? +cs.fillOpacity || 1 : 1);
    if (alpha < 0.02) return;
    const size = svgText ? (rects[0].height || parseFloat(cs.fontSize)) / 1.15 : parseFloat(cs.fontSize);
    const bold = (+cs.fontWeight || 400) >= 700;
    const running = !!bodyText && !svgText && !!el.closest(bodyText);
    const need = running ? 7 : size >= 24 || (size >= 18.66 && bold) ? 3 : 4.5;
    let ground = svgText ? null : groundOf(el);
    let how = 'style';
    // a picture shares the glyph box: only pixels can tell which one is on top
    if (ground && media.some((m) => !m.el.contains(el) && boxes.some((b) => hits(b, m)))) ground = null;
    if (!ground) how = 'pixels';
    out.push({ path: pathOf(el), text: text.trim().replace(/\s+/g, ' ').slice(0, 60), fg: fg.slice(0, 3), alpha, ground, how, need, size: Math.round(size * 10) / 10, bold, family: cs.fontFamily.split(',')[0].trim().replace(/["']/g, ''),
      boxes: boxes.slice(0, 6).map((b) => ({ x: b.left + sx, y: b.top + sy, w: b.width, h: b.height })) });
  };
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (!/\S/.test(n.nodeValue)) continue;
    const el = n.parentElement;
    if (!el || el.closest('script, style, noscript, template, title, desc, option, defs, [hidden]')) continue;
    range.selectNodeContents(n);
    add(el, n.nodeValue, [...range.getClientRects()]);
  }
  for (const el of document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=color]), textarea, select')) {
    const v = el.tagName === 'SELECT' ? el.selectedOptions[0]?.textContent || '' : el.value || '';
    if (/\S/.test(v)) add(el, v, [el.getBoundingClientRect()]);
    else if (el.tagName !== 'SELECT') {
      // an empty field is judged as if typed in (its own colour), and its placeholder in the placeholder's colour
      add(el, 'typed text', [el.getBoundingClientRect()]);
      if (el.placeholder) { const pc = getComputedStyle(el, '::placeholder').color; if (pc && pc !== getComputedStyle(el).color) add(el, el.placeholder, [el.getBoundingClientRect()], { fg: pc }); }
    }
  }
  return { nodes: out, overflow: document.documentElement.scrollWidth > innerWidth ? { scrollWidth: document.documentElement.scrollWidth, innerWidth } : null, height: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight) };
}

const NO_TEXT = '*, *::before, *::after { transition: none !important; color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; caret-color: transparent !important; } svg text, svg tspan { fill: transparent !important; stroke: transparent !important; } ::placeholder { color: transparent !important; }';

/**
 * audit(page, { maxHeight, families, bodyText }) → { overflow, failures, fonts, checked, sampled }. Leaves the page as it found it.
 * `bodyText` is the selector list of running text held to 7:1 (BODY_TEXT unless given; '' for none).
 * With `families` (a list of font family names), `fonts` lists every piece of text whose first font family is not one of them.
 */
export async function audit(page, { maxHeight = 15000, families = null, bodyText = BODY_TEXT } = {}) {
  const vp = page.viewportSize();
  // the stage is held still and the shot keeps its height while the window is made tall and its pixels are sampled
  // (a page without the hook, like the art gallery, has no stage to hold)
  await page.evaluate(() => { globalThis.__allpolFreeze?.(); });
  const first = await page.evaluate(walk, bodyText);
  const overflow = first.overflow;
  let res = first;
  const needPixels = first.nodes.some((n) => n.how === 'pixels');
  let png = null, off = [0, 0]; // where the window stands on the page when its pixels are taken (a window made as tall as the page stands at its top)
  if (needPixels) {
    // one tall viewport so the boxes measured and the pixels painted are the same layout
    const tall = Math.min(maxHeight, Math.max(vp.height, first.height));
    await page.setViewportSize({ width: vp.width, height: tall });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    res = await page.evaluate(walk, bodyText);
    off = await page.evaluate(() => [scrollX, scrollY]);
    const tag = await page.addStyleTag({ content: NO_TEXT });
    png = decodePng(await page.screenshot({ type: 'png', caret: 'hide' }));
    // the colours come back while transitions are still off: a control with a colour transition would otherwise be
    // left fading in from transparent, and the next reading of the same page would catch it half-way
    await tag.evaluate((el) => { el.textContent = '*, *::before, *::after { transition: none !important; }'; void document.documentElement.offsetHeight; el.remove(); });
    await page.setViewportSize(vp);
  }
  await page.evaluate(() => { globalThis.__allpolFreeze?.(false); });
  const failures = [];
  const fonts = [];
  let sampled = 0;
  const scale = png ? png.width / vp.width : 1;
  for (const n of res.nodes) {
    if (families && !families.includes(n.family)) fonts.push({ path: n.path, text: n.text, family: n.family });
    let r, bg;
    if (n.how === 'style') {
      bg = n.ground;
      r = ratio(over(n.fg, Math.min(1, n.alpha), bg), bg);
    } else {
      if (!png) continue;
      const rs = [];
      let sum = [0, 0, 0], cnt = 0;
      for (const b of n.boxes) {
        const x0 = Math.max(0, Math.floor((b.x - off[0]) * scale)), x1 = Math.min(png.width - 1, Math.ceil((b.x - off[0] + b.w) * scale));
        const y0 = Math.max(0, Math.floor((b.y - off[1]) * scale)), y1 = Math.min(png.height - 1, Math.ceil((b.y - off[1] + b.h) * scale));
        if (y0 >= png.height || x0 >= png.width || x1 < 0 || y1 < 0) continue;
        const stepX = Math.max(1, Math.floor((x1 - x0) / 24)), stepY = Math.max(1, Math.floor((y1 - y0) / 8));
        for (let y = y0; y <= y1; y += stepY) for (let x = x0; x <= x1; x += stepX) {
          const i = (y * png.width + x) * png.channels;
          const px = [png.data[i], png.data[i + 1], png.data[i + 2]];
          rs.push(ratio(over(n.fg, Math.min(1, n.alpha), px), px));
          sum = sum.map((v, k) => v + px[k]); cnt++;
        }
      }
      if (!cnt) continue;
      sampled++;
      rs.sort((a, b) => a - b);
      r = rs[Math.floor(rs.length * 0.15)];
      bg = sum.map((v) => v / cnt);
    }
    if (r + 0.005 < n.need) failures.push({ path: n.path, text: n.text, fg: toHex(over(n.fg, Math.min(1, n.alpha), bg)), bg: toHex(bg), ratio: Math.round(r * 100) / 100, need: n.need, size: n.size, how: n.how });
  }
  return { overflow, failures, fonts, checked: res.nodes.length, sampled };
}
