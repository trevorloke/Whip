// The Wire: the headline ticker under the header. The engine's ticker can carry the same headline once per paper
// (four papers leading with one story read as one line said four times), so the client folds repeats into a single
// item and names the papers that ran it. Pure; the scroll is CSS (static under reduced motion).
import { esc } from '../../art/index.js';

const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9à-ÿ]+/g, ' ').trim();
/** wireItems(ticker, outletName) → [{text, sources: [name]}], each distinct headline once, in first-seen order. */
export function wireItems(items, outletName = () => null) {
  const out = [];
  const seen = new Map();
  for (const it of items || []) {
    const text = String((typeof it === 'string' ? it : it?.text) || '').trim();
    if (!text) continue;
    const k = norm(text);
    const src = typeof it === 'object' && it ? outletName(it.outletId) || it.source || null : null;
    if (seen.has(k)) { const o = seen.get(k); if (src && !o.sources.includes(src)) o.sources.push(src); continue; }
    const o = { text, sources: src ? [src] : [] };
    seen.set(k, o);
    out.push(o);
  }
  return out;
}
/** Sentence case for the wire's all-caps headlines ("THE CLARK MINISTRY IS SWORN IN" → "The Clark ministry is sworn in"). */
export function calm(t) {
  const s = String(t || '');
  if (s !== s.toUpperCase() || !/[A-Z]/.test(s)) return s;
  const low = s.toLowerCase();
  return low.charAt(0).toUpperCase() + low.slice(1).replace(/\b(clark|trudeau|broadbent|ottawa|canada|quebec|québec|ontario|alberta|u\.s\.|crosbie|petro-canada|socreds?|liberals?|tor(y|ies)|ndp|pc|gallup|cbc|ctv)\b/g, (w) => (w.length <= 3 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)));
}
/** wireHtml(items) → the ticker strip; the track is doubled so the CSS loop is seamless. */
export function wireHtml(items, o = {}) {
  const list = items.length ? items : [{ text: o.fallback || 'Ottawa', sources: [] }];
  const one = list.map((x) => `<span class="ui-wire-item">${esc(calm(x.text))}${x.sources.length ? ` <i>${esc(x.sources.length > 2 ? `${x.sources.length} papers` : x.sources.join(', '))}</i>` : ''}</span><span class="ui-wire-sep" aria-hidden="true">◆</span>`).join('');
  const dur = Math.max(18, list.reduce((n, x) => n + x.text.length, 0) * 0.32);
  return `<div class="ui-wire${list.length < 2 ? ' is-static' : ''}" role="region" aria-label="The Wire: this week's headlines"><b class="ui-wire-label">The Wire</b><div class="ui-wire-window"><div class="ui-wire-track" style="--dur:${dur.toFixed(0)}s"><div class="ui-wire-run">${one}</div><div class="ui-wire-run" aria-hidden="true">${one}</div></div></div></div>`;
}
