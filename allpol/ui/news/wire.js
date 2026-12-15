// The Wire page (batch 5, item 6): the turn's telex roll. Every bulletin the engine put on the wire (Feed.wire) and
// every headline it ran on the ticker, each once, in the order filed, each linked to the story it belongs to: the
// paper that led with it, the article whose headline shares its words, the newscast, or the stand.
import { st } from '../core.js';
import { issuesFor } from './issues.js';
import { calm } from '../kit/wire.js';

const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9à-ÿ]+/g, ' ').trim();
const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'over', 'into', 'says', 'said', 'after', 'will', 'were', 'have', 'their', 'ottawa']);
const words = (t) => new Set(norm(t).split(' ').filter((w) => w.length > 3 && !STOP.has(w)));

/** wireRoll(week) -> [{text, urgent, at, href, source}] */
export function wireRoll(week) {
  const f = st().press.feed?.[week];
  if (!f) return [];
  const issues = (() => { try { return issuesFor(week); } catch { return []; } })();
  const arts = issues.flatMap((iss) => (iss.sections || []).flatMap((sec) => (sec.articles || []).map((a) => ({ a, outletId: iss.outlet?.id }))));
  const hrefFor = (text) => {
    const n = norm(text);
    const pg = (f.pages || []).find((p) => norm(p.lead?.headline) === n);
    if (pg) return `#news/paper/${week}/${pg.outlet.id}`;
    if (f.tv?.lead?.headline && norm(f.tv.lead.headline) === n) return `#news/tv/${week}`;
    const ws = words(text);
    let best = null, score = 1;
    for (const x of arts) {
      const aw = words(`${x.a.headline} ${x.a.kicker || ''}`);
      let k = 0; for (const w of ws) if (aw.has(w)) k++;
      if (k > score) { score = k; best = x; }
    }
    if (best?.a?.id) return `#news/paper/${week}/${best.outletId}/${best.a.id}`;
    const b = (f.broadcasts || []).find((x) => (x.segments || []).some((sg) => { const sw = words(sg.title); let k = 0; for (const w of ws) if (sw.has(w)) k++; return k > 1; }));
    if (b) return `#news/tv/${week}/${b.outletId}`;
    const lead = (f.pages || [])[0];
    return lead ? `#news/paper/${week}/${lead.outlet.id}` : `#news/${week}`;
  };
  const seen = new Set();
  const out = [];
  const add = (text, o = {}) => { const k = norm(text); if (!k || seen.has(k)) return; seen.add(k); out.push({ text: calm(text), urgent: !!o.urgent, at: o.at || '', href: hrefFor(text) }); };
  for (const w of f.wire || []) add(w.text, w);
  for (const t of f.ticker || []) add(typeof t === 'string' ? t : t?.text, typeof t === 'object' ? t : {});
  return out;
}
