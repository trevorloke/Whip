// The Wire: the teletype line under the header. The engine's ticker can carry the same headline once per paper
// (four papers leading with one story read as one line said four times), so the client folds repeats into a single
// item and names the papers that ran it. wireItems, calm and wireHtml are pure; mountWire steps the line in the page.
import { esc } from '../../art/index.js';

const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9à-ÿ]+/g, ' ').trim();
/** wireItems(ticker, outletName) → [{text, sources: [name], bulletin}], each distinct headline once, in first-seen order. */
export function wireItems(items, outletName = () => null, hrefOf = () => null) {
  const out = [];
  const seen = new Map();
  // the wire service's own items at the head of the ticker, before any paper's lead, are bulletins: something happened
  let head = true;
  for (const it of items || []) {
    const text = String((typeof it === 'string' ? it : it?.text) || '').trim();
    if (!text) continue;
    if (!(typeof it === 'object' && it.outletId === 'O-cp' && it.plain)) head = false;
    const k = norm(text);
    const src = typeof it === 'object' && it ? outletName(it.outletId) || it.source || null : null;
    if (seen.has(k)) { const o = seen.get(k); if (src && !o.sources.includes(src)) o.sources.push(src); continue; }
    const plain = typeof it === 'object' && it && it.plain && String(it.plain) !== String(it.plain).toUpperCase() ? String(it.plain).trim() : null;
    const o = { text, plain, sources: src ? [src] : [], bulletin: head, href: (typeof it === 'object' && it && hrefOf(it)) || null };
    seen.set(k, o);
    out.push(o);
  }
  return out;
}
/** Sentence case for the wire's all-caps headlines ("THE CLARK MINISTRY IS SWORN IN" → "The Clark ministry is sworn in"). */
// proper nouns and acronyms the wire's capitals hide (player review: "bay street", "canada" in lower case)
const PROPER = ['bay street', 'wall street', 'parliament hill', 'prince albert', 'prince edward island', 'british columbia', 'nova scotia', 'new brunswick', 'west block', 'east block', 'centre block', 'united states', 'soviet union', 'throne speech', 'question period',
  'clark', 'trudeau', 'broadbent', 'crosbie', 'diefenbaker', 'dief', 'wagner', 'lougheed', 'davis', 'lévesque', 'levesque', 'rae', 'stanfield', 'macdonald', 'mackay', 'flora', 'joe', 'pierre', 'carter', 'khomeini', 'jerome', 'fabien', 'roy',
  'ottawa', 'canada', 'canadian', 'canadians', 'quebec', 'québec', 'ontario', 'alberta', 'manitoba', 'saskatchewan', 'newfoundland', 'labrador', 'yukon', 'toronto', 'montreal', 'montréal', 'winnipeg', 'vancouver', 'edmonton', 'calgary', 'halifax', 'regina', 'hamilton', 'mississauga', 'moncton', 'saint', 'washington', 'tehran', 'iran', 'afghanistan', 'jerusalem', 'israel', 'geneva', 'caracas', 'american', 'americans', 'british', 'french', 'english', 'arab',
  'petro-canada', 'petro-can', 'socred', 'socreds', 'créditiste', 'créditistes', 'liberal', 'liberals', 'tory', 'tories', 'grit', 'grits', 'conservative', 'conservatives', 'commons', 'senate', 'gallup', 'christmas',
  'january', 'february', 'march', 'april', 'june', 'july', 'august', 'september', 'october', 'november', 'december', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const ACRONYM = new Set(['ndp', 'pc', 'cbc', 'ctv', 'opec', 'tse', 'gnp', 'cp', 'mp', 'mps', 'pmo', 'u.s.', 'u.k.', 'uic', 'cmhc', 'rcmp', 'un', 'nato', 'cn', 'cp']);
const PROPER_RE = new RegExp(`(^|[^a-zà-ÿ])(${PROPER.sort((x, y) => y.length - x.length).map((w) => w.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')).join('|')})(?![a-zà-ÿ])`, 'g');
const cap = (w) => w.split(/([ -])/).map((x) => (x.length > 1 ? x.charAt(0).toUpperCase() + x.slice(1) : x)).join('');
/** Sentence case for the wire's all-caps headlines ("THE CLARK MINISTRY IS SWORN IN" → "The Clark ministry is sworn in"). */
export function calm(t) {
  const s = String(t || '');
  if (s !== s.toUpperCase() || !/[A-Z]/.test(s)) return s;
  let low = s.toLowerCase().replace(PROPER_RE, (m, pre, w) => pre + cap(w));
  low = low.replace(/(^|[^a-zà-ÿ.])([a-z]{2,4}|u\.s\.|u\.k\.)(?![a-zà-ÿ])/g, (m, pre, w) => (ACRONYM.has(w) ? pre + w.toUpperCase() : m));
  return low.charAt(0).toUpperCase() + low.slice(1);
}
/**
 * wireHtml(items) → the Wire: one teletype line. Every headline is in the strip once (each a link to its story);
 * the one marked data-now is on the paper and the rest wait off it, still reachable by keyboard. mountWire() steps
 * through them; nothing scrolls.
 */
export function wireHtml(items, o = {}) {
  const list = items.length ? items : [{ text: o.fallback || 'Ottawa', sources: [] }];
  const one = list.map((x, i) => `${x.href ? `<a class="ui-wire-item" href="${esc(x.href)}"` : '<span class="ui-wire-item"'}${i === 0 ? ' data-now' : ''}${x.bulletin ? ' data-bulletin' : ''}>${x.bulletin ? '<b>Bulletin:</b> ' : ''}${esc(x.plain || calm(x.text))}${x.sources.length ? ` <i>${esc(x.sources.length > 2 ? `${x.sources.length} papers` : x.sources.join(', '))}</i>` : ''}${x.href ? '</a>' : '</span>'}`).join('');
  const many = list.length > 1;
  return `<div class="ui-wire${many ? '' : ' is-static'}${items.length ? '' : ' is-quiet'}" role="region" aria-label="The Wire: this turn's headlines"><a class="ui-wire-label" href="#news/wire" title="The Wire: every bulletin this turn">The Wire</a><div class="ui-wire-window"><div class="ui-wire-run">${one}</div></div>${many ? `<button type="button" class="ui-wire-next" data-wire-next aria-label="Next headline, 1 of ${list.length}"><span aria-hidden="true">1/${list.length}</span></button>` : ''}</div>`;
}
/** How long a headline stays on the line, and how fast one is typed (ms a character, capped). */
export const WIRE = { hold: 6000, perChar: 14, maxType: 900 };
const rung = new Set();
/** The bulletins that have come in since the player last saw the Wire: each is returned once, and then never again. */
export function freshBulletins(items, week) {
  const out = (items || []).filter((x) => x.bulletin && !rung.has(`${week}|${norm(x.text)}`));
  for (const x of out) rung.add(`${week}|${norm(x.text)}`);
  return out;
}
let wireTimer = null;
/**
 * mountWire(root, {reduced}) → starts the stepping line under a freshly drawn shell: a headline types on, holds six
 * seconds and gives way to the next, once through the list and no more. It waits while the pointer or the keyboard is on the strip, the Next key steps
 * by hand, and under reduced motion nothing types and nothing moves until that key is pressed.
 */
export function mountWire(root, o = {}) {
  clearInterval(wireTimer); wireTimer = null;
  const el = root?.querySelector?.('.ui-wire');
  if (!el) return;
  const items = [...el.querySelectorAll('.ui-wire-item')];
  const next = el.querySelector('[data-wire-next]');
  if (items.length < 2) return;
  let at = Math.max(0, items.findIndex((x) => x.hasAttribute('data-now')));
  let held = false;
  const show = (i, type) => {
    at = (i + items.length) % items.length;
    for (const [k, x] of items.entries()) { x.toggleAttribute('data-now', k === at); x.removeAttribute('data-typing'); }
    const cur = items[at];
    if (type && !o.reduced) {
      const n = Math.max(1, cur.textContent.length);
      cur.style.setProperty('--n', n);
      cur.style.setProperty('--type', `${Math.min(WIRE.maxType, n * WIRE.perChar)}ms`);
      cur.setAttribute('data-typing', '');
    }
    if (next) { next.setAttribute('aria-label', `Next headline, ${at + 1} of ${items.length}`); next.firstElementChild.textContent = `${at + 1}/${items.length}`; }
  };
  el.addEventListener('pointerenter', () => { held = true; });
  el.addEventListener('pointerleave', () => { held = el.contains(document.activeElement); });
  el.addEventListener('focusin', (e) => { held = true; const k = items.indexOf(e.target.closest?.('.ui-wire-item')); if (k >= 0 && k !== at) show(k, false); });
  el.addEventListener('focusout', () => { setTimeout(() => { held = el.contains(document.activeElement) || el.matches(':hover'); }, 0); });
  next?.addEventListener('click', () => show(at + 1, true));
  if (o.reduced) return;
  // one pass through the headlines and the line stays put (WCAG 2.2.2): the Next key steps on by hand after that
  let stepped = 0;
  wireTimer = setInterval(() => {
    if (!el.isConnected) { clearInterval(wireTimer); wireTimer = null; return; }
    if (!held && !document.hidden) { show(at + 1, true); if (++stepped >= items.length - 1) { clearInterval(wireTimer); wireTimer = null; } }
  }, WIRE.hold);
}
