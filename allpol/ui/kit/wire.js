// The Wire: the headline ticker under the header. The engine's ticker can carry the same headline once per paper
// (four papers leading with one story read as one line said four times), so the client folds repeats into a single
// item and names the papers that ran it. Pure; the scroll is CSS (static under reduced motion).
import { esc } from '../../art/index.js';

const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9à-ÿ]+/g, ' ').trim();
/** wireItems(ticker, outletName) → [{text, sources: [name]}], each distinct headline once, in first-seen order. */
export function wireItems(items, outletName = () => null, hrefOf = () => null) {
  const out = [];
  const seen = new Map();
  for (const it of items || []) {
    const text = String((typeof it === 'string' ? it : it?.text) || '').trim();
    if (!text) continue;
    const k = norm(text);
    const src = typeof it === 'object' && it ? outletName(it.outletId) || it.source || null : null;
    if (seen.has(k)) { const o = seen.get(k); if (src && !o.sources.includes(src)) o.sources.push(src); continue; }
    const plain = typeof it === 'object' && it && it.plain && String(it.plain) !== String(it.plain).toUpperCase() ? String(it.plain).trim() : null;
    const o = { text, plain, sources: src ? [src] : [], href: (typeof it === 'object' && it && hrefOf(it)) || null };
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
/** wireHtml(items) → the ticker strip; the track is doubled so the CSS loop is seamless. */
export function wireHtml(items, o = {}) {
  const list = items.length ? items : [{ text: o.fallback || 'Ottawa', sources: [] }];
  const one = list.map((x) => `${x.href ? `<a class="ui-wire-item" href="${esc(x.href)}">` : '<span class="ui-wire-item">'}${esc(x.plain || calm(x.text))}${x.sources.length ? ` <i>${esc(x.sources.length > 2 ? `${x.sources.length} papers` : x.sources.join(', '))}</i>` : ''}${x.href ? '</a>' : '</span>'}<span class="ui-wire-sep" aria-hidden="true">◆</span>`).join('');
  const dur = Math.max(18, list.reduce((n, x) => n + x.text.length, 0) * 0.32);
  return `<div class="ui-wire${list.length < 2 ? ' is-static' : ''}" role="region" aria-label="The Wire: this week's headlines"><b class="ui-wire-label">The Wire</b><div class="ui-wire-window"><div class="ui-wire-track" style="--dur:${dur.toFixed(0)}s"><div class="ui-wire-run">${one}</div><div class="ui-wire-run" aria-hidden="true">${one.replace(/<a /g, '<a tabindex="-1" ')}</div></div></div></div>`;
}
