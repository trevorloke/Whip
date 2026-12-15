// Poll charts: a polling average with a trend line and an uncertainty band, plus the latest individual polls,
// each pollster with its own mark (FORUM-UX §7). Code computes every number; this only draws them.
import { esc, n, PARTY } from '../util.js';
import { shortDate } from './masthead.js';
import { PARTY_TOKENS } from '../tokens.js';
// a party's name as text takes the ground's text value for that party (never the fill: orange on paper is 2.5:1)
const txt = (k) => `fill="${(PARTY_TOKENS[k] || PARTY_TOKENS.OTH).textDay}" style="fill:var(--party-${k}-text, ${(PARTY_TOKENS[k] || PARTY_TOKENS.OTH).textDay})"`;

const PARTIES = ['PC', 'LIB', 'NDP', 'SC', 'OTH'];
const MARKS = ['circle', 'square', 'diamond', 'triangle', 'cross', 'ring', 'bar', 'star'];

/** Normalise any of the accepted shapes to {series:[{x,label,vals,band}], polls:[...], pollster, footnote}. */
export function normalizePoll(poll) {
  if (!poll) return { series: [], polls: [], footnote: [] };
  const val = (o, k) => (o && o[k] !== undefined && o[k] !== null ? Number(o[k]) : (o && o.values && o.values[k] !== undefined ? Number(o.values[k]) : null));
  const series = (poll.series || []).map((s, i) => ({ x: i, label: s.date ? shortDate(s.date).replace(/,? \d{4}$/, '') : (s.week ? `Wk ${s.week}` : ''), date: s.date, week: s.week, vals: Object.fromEntries(PARTIES.map((k) => [k, val(s, k)])), band: s.band || null }));
  if (!series.length && (poll.national || poll.avg)) {
    const src = poll.avg || poll.national;
    series.push({ x: 0, label: poll.published ? shortDate(poll.published) : (poll.week ? `Wk ${poll.week}` : ''), vals: Object.fromEntries(PARTIES.map((k) => [k, val(src, k)])), band: poll.band || null });
  }
  const polls = (poll.polls || []).map((p) => ({ pollster: p.pollster || p.name || p.id, date: p.date || p.published || (p.week ? `Wk ${p.week}` : ''), week: p.week, n: p.n, client: p.client, method: p.method, internal: !!p.internal, vals: Object.fromEntries(PARTIES.map((k) => [k, val(p, k)])) }));
  return { series, polls, pollster: poll.pollster || null, published: poll.published, footnote: [].concat(poll.footnote || []).filter((x) => !/^Simulated polls?\b/i.test(String(x))), kind: poll.kind || (poll.polls ? 'aggregate' : 'single') };
}

/**
 * pollChart(poll, { width, height, parties?, title? }) -> svg
 * Accepts the ARCH §8.2 Poll, an aggregate {kind:'aggregate', series:[{date, PC.., band:{PC:[lo,hi]}}], polls:[...]},
 * or the engine's aggregate {avg, band, polls}.
 */
export function pollChart(poll, opts = {}) {
  const P = normalizePoll(poll);
  const W = opts.width || 360, H = opts.height || Math.round(W * 0.58);
  const pad = { l: 30, r: 104, t: 14, b: 30 };
  const parties = (opts.parties || PARTIES).filter((k) => P.series.some((s) => s.vals[k] !== null && !Number.isNaN(s.vals[k])) || P.polls.some((p) => p.vals[k] !== null));
  const maxV = Math.max(50, ...P.series.flatMap((s) => parties.map((k) => (s.band && s.band[k] ? s.band[k][1] : s.vals[k]) || 0)), ...P.polls.flatMap((p) => parties.map((k) => p.vals[k] || 0)));
  const yMax = Math.ceil(maxV / 10) * 10;
  if (P.series.length < 3 && !opts.line) return pollBars(P, parties, W, opts);
  const nX = Math.max(2, P.series.length);
  const X = (i) => pad.l + ((W - pad.l - pad.r) * i) / (nX - 1);
  const Y = (v) => pad.t + (H - pad.t - pad.b) * (1 - v / yMax);
  const g = [];
  for (let v = 0; v <= yMax; v += 10) g.push(`<path d="M${pad.l} ${n(Y(v))} H${W - pad.r}" stroke="currentColor" stroke-width="0.5" opacity="${v ? 0.18 : 0.5}"/><text x="${pad.l - 5}" y="${n(Y(v) + 3)}" text-anchor="end" font-size="9" fill="currentColor" opacity="0.7">${v}</text>`);
  const step = Math.max(1, Math.ceil(P.series.length / Math.max(2, Math.floor((W - pad.l - pad.r) / 64))));
  P.series.forEach((s, i) => { if ((P.series.length - 1 - i) % step === 0) g.push(`<text x="${n(X(i))}" y="${H - 10}" text-anchor="middle" font-size="9" fill="currentColor" opacity="0.7">${esc(s.label)}</text>`); });
  const lines = [];
  const ends = [];
  for (const k of parties) {
    const col = PARTY[k].color;
    const pts = P.series.map((s, i) => [X(i), s.vals[k]]).filter(([, v]) => v !== null && !Number.isNaN(v));
    const band = P.series.map((s, i) => (s.band && s.band[k] ? [X(i), s.band[k][0], s.band[k][1]] : null)).filter(Boolean);
    if (band.length > 1) lines.push(`<path d="M${band.map(([x, lo]) => `${n(x)} ${n(Y(lo))}`).join(' L')} L${band.slice().reverse().map(([x, , hi]) => `${n(x)} ${n(Y(hi))}`).join(' L')} Z" fill="${col}" opacity="0.16"/>`);
    if (pts.length > 1) lines.push(`<path class="ap-poll-line" d="M${pts.map(([x, v]) => `${n(x)} ${n(Y(v))}`).join(' L')}" fill="none" stroke="${col}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`);
    if (pts.length) {
      const [x, v] = pts[pts.length - 1];
      lines.push(`<circle cx="${n(x)}" cy="${n(Y(v))}" r="3.2" fill="${col}"/>`);
      ends.push({ k, y: Y(v), v });
    }
  }
  // individual polls as small marks near the end of the series, one mark shape per pollster
  const marksBy = {};
  P.polls.forEach((p) => { if (!(p.pollster in marksBy)) marksBy[p.pollster] = MARKS[Object.keys(marksBy).length % MARKS.length]; });
  P.polls.forEach((p, j) => {
    const x = X(P.series.length - 1) - 6 - (j % 4) * 5;
    for (const k of parties) if (p.vals[k] !== null && !Number.isNaN(p.vals[k])) lines.push(mark(marksBy[p.pollster], x, Y(p.vals[k]), PARTY[k].color, `${p.pollster}: ${PARTY[k].tag} ${p.vals[k]}%`));
  });
  // end labels, nudged apart
  ends.sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 11) ends[i].y = ends[i - 1].y + 11;
  const lab = ends.map((e) => `<text x="${W - pad.r + 6}" y="${n(e.y + 3)}" font-size="10" font-weight="700" ${txt(e.k)}>${esc(PARTY[e.k].tag)} ${esc(Math.round(e.v))}</text>`).join('');
  const last = P.series[P.series.length - 1];
  const summary = last ? parties.map((k) => `${PARTY[k].tag} ${last.vals[k]}`).join(', ') : 'no data';
  const title = opts.title || `${P.kind === 'aggregate' ? 'Polling average' : (P.pollster || 'Poll')}: ${summary}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="ap-pollchart" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title>${g.join('')}${lines.join('')}${lab}</svg>`;
}

// Under three readings: the latest as bars, with the change since the one before.
function pollBars(P, ks, W, o) {
  const L = P.series[P.series.length - 1] || { vals: {} }, R = P.series[P.series.length - 2], v = (k) => L.vals[k];
  const rows = ks.filter((k) => v(k) != null && !Number.isNaN(v(k))).sort((a, b) => v(b) - v(a));
  const H = rows.length * 26 + 30, mx = Math.max(50, ...rows.map(v)), sc = (W - 170) / mx;
  const body = rows.map((k, i) => {
    const y = 8 + i * 26, w = Math.max(2, v(k) * sc), d = R && R.vals[k] != null ? Math.round(v(k) - R.vals[k]) : 0, c = PARTY[k].color;
    return `<text x="94" y="${y + 15}" text-anchor="end" font-size="11" font-weight="700" ${txt(k)}>${esc(PARTY[k].tag)}</text><rect x="100" y="${y + 3}" width="${n(w)}" height="16" fill="${c}"/><text x="${n(106 + w)}" y="${y + 15}" font-size="11" font-weight="700" fill="currentColor">${Math.round(v(k))}${d ? ` (${d > 0 ? '+' : '−'}${Math.abs(d)})` : ''}</text>`;
  }).join('');
  const t = o.title || `${P.kind === 'aggregate' ? 'Polling average' : (P.pollster || 'Poll')}: ${rows.map((k) => `${PARTY[k].tag} ${v(k)}`).join(', ') || 'no data'}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="ap-pollchart" role="img" aria-label="${esc(t)}"><title>${esc(t)}</title>${body}<text x="100" y="${H - 6}" font-size="9" fill="currentColor" opacity="0.7">${esc(L.label || '')}${R ? ` · change since ${esc(R.label || 'the last poll')}` : ' · a trend line after three readings'}</text></svg>`;
}

function mark(kind, x, y, col, t) {
  const tt = `<title>${esc(t)}</title>`;
  switch (kind) {
    case 'square': return `<rect x="${n(x - 2.2)}" y="${n(y - 2.2)}" width="4.4" height="4.4" fill="none" stroke="${col}" stroke-width="1.2">${tt}</rect>`;
    case 'diamond': return `<path d="M${n(x)} ${n(y - 3)} L${n(x + 3)} ${n(y)} L${n(x)} ${n(y + 3)} L${n(x - 3)} ${n(y)} Z" fill="none" stroke="${col}" stroke-width="1.2">${tt}</path>`;
    case 'triangle': return `<path d="M${n(x)} ${n(y - 3)} L${n(x + 3)} ${n(y + 2.4)} L${n(x - 3)} ${n(y + 2.4)} Z" fill="none" stroke="${col}" stroke-width="1.2">${tt}</path>`;
    case 'cross': return `<path d="M${n(x - 2.5)} ${n(y - 2.5)} L${n(x + 2.5)} ${n(y + 2.5)} M${n(x + 2.5)} ${n(y - 2.5)} L${n(x - 2.5)} ${n(y + 2.5)}" stroke="${col}" stroke-width="1.3">${tt}</path>`;
    case 'ring': return `<circle cx="${n(x)}" cy="${n(y)}" r="2.6" fill="none" stroke="${col}" stroke-width="1.2">${tt}</circle>`;
    case 'bar': return `<path d="M${n(x - 3)} ${n(y)} H${n(x + 3)}" stroke="${col}" stroke-width="2">${tt}</path>`;
    case 'star': return `<path d="M${n(x)} ${n(y - 3)} L${n(x + 0.9)} ${n(y - 0.9)} L${n(x + 3)} ${n(y - 0.9)} L${n(x + 1.3)} ${n(y + 0.6)} L${n(x + 2)} ${n(y + 3)} L${n(x)} ${n(y + 1.5)} L${n(x - 2)} ${n(y + 3)} L${n(x - 1.3)} ${n(y + 0.6)} L${n(x - 3)} ${n(y - 0.9)} L${n(x - 0.9)} ${n(y - 0.9)} Z" fill="${col}">${tt}</path>`;
    default: return `<circle cx="${n(x)}" cy="${n(y)}" r="2" fill="${col}" opacity="0.8">${tt}</circle>`;
  }
}

/** The latest individual polls as a table (pollster, date, client, sample, values). */
export function pollList(poll, opts = {}) {
  const P = normalizePoll(poll);
  if (!P.polls.length) return '';
  const parties = PARTIES.filter((k) => P.polls.some((p) => p.vals[k] !== null && !Number.isNaN(p.vals[k])));
  return `<div class="ap-map-tablewrap" role="region" aria-label="Latest polls" tabindex="0"><table class="ap-table ap-poll-list"><caption>${'Latest polls'}</caption><thead><tr><th scope="col">${'Pollster'}</th><th scope="col">${'Fielded'}</th>${parties.map((k) => `<th scope="col" class="ap-ptag--${k}">${esc(PARTY[k].tag)}</th>`).join('')}<th scope="col">n</th></tr></thead><tbody>${P.polls.map((p) => `<tr${p.internal ? ' class="is-internal"' : ''}><th scope="row">${esc(p.pollster)}${p.internal ? ' <i>(internal)</i>' : ''}${p.client ? `<small>${esc(p.client)}</small>` : ''}</th><td>${esc(p.date)}</td>${parties.map((k) => `<td>${p.vals[k] === null || Number.isNaN(p.vals[k]) ? '–' : esc(p.vals[k])}</td>`).join('')}<td>${esc(p.n || '')}</td></tr>`).join('')}</tbody></table></div>`;
}

// French papers print the French party initials and a space before the per cent sign ("35 %")
/** Newspaper poll box: bars for the latest numbers, the pollster's name and the fictional-sim footnote. */
export function pollBox(poll, opts = {}) {
  const P = normalizePoll(poll);
  const last = P.series[P.series.length - 1];
  if (!last) return '';
  const parties = PARTIES.filter((k) => last.vals[k] !== null && !Number.isNaN(last.vals[k]));
  const max = Math.max(...parties.map((k) => last.vals[k]), 1);
  const head = P.kind === 'aggregate' ? 'Poll of polls' : esc(P.pollster || 'Poll');
  return `<aside class="ap-pollbox"><h4>${head}</h4>${P.published ? `<div class="ap-pollbox-date">${esc(shortDate(P.published, opts.lang))}</div>` : ''}<ul>${parties.map((k) => `<li><span class="ap-pollbox-p">${esc(PARTY[k].tag)}</span><span class="ap-pollbox-bar"><i style="width:${n((100 * last.vals[k]) / max)}%;background:${PARTY[k].color}"></i></span><b>${esc(Math.round(last.vals[k]))}%</b></li>`).join('')}</ul>${P.series.length > 1 ? pollChart(poll, { width: 220, height: 110 }) : ''}${P.footnote.length ? `<p class="ap-pollbox-note">${P.footnote.map(esc).join(' ')}</p>` : ''}</aside>`;
}
