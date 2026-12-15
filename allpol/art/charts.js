// Charts for the Big Board (style bible 3, 4, 7). Pure string functions. Each chart is drawn at the pixel width it
// will be shown at (ui/kit/charts.js measures the slot and redraws), so every label in an SVG is set in real pixels
// and nothing renders under 12px. Parties are told apart by colour AND by a dash pattern and an end marker; text
// wears the ground's text colour (currentColor, --p-ink2), never a party colour. Every chart carries an aria-label
// and a visually hidden table. No dual axes; one scale per chart, labelled.
import { esc, n } from './util.js';
import { markOf, partyFull, partyOrder, sparkPath } from './board.js';

export { sparkPath as spark };
/** Short names for end labels (never letter codes). */
const SHORT = { PC: 'Conservative', LIB: 'Liberal', NDP: 'New Democrat', SC: 'Social Credit', OTH: 'Other', IND: 'Independent' };
export const shortName = (p, names = {}) => names[p] || SHORT[p] || partyFull(p);
/** Dash patterns and end markers, in party order: the second encoding beside colour. */
const DASH = ['', '10 5', '3 4', '14 4 3 4', '1 5', '6 3'];
const MARK = ['circle', 'square', 'diamond', 'triangle', 'ring', 'bar'];
const styleOf = (p, i) => ({ dash: DASH[i % DASH.length], mark: MARK[i % MARK.length] });
const sr = (caption, head, rows) => `<div class="sb-sr"><table><caption>${esc(caption)}</caption><thead><tr>${head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
const f1 = (v) => (Math.round(+v * 10) / 10).toFixed(1);
let SEQ = 0;
const FONT = "font-family=\"Archivo, Arial, sans-serif\"";

/** A marker shape at (x, y) in a colour (stroke for the hollow ones). */
export function marker(kind, x, y, col, r = 5) {
  switch (kind) {
    case 'square': return `<rect x="${n(x - r)}" y="${n(y - r)}" width="${n(2 * r)}" height="${n(2 * r)}" style="fill:${col}"/>`;
    case 'diamond': return `<path d="M${n(x)} ${n(y - r - 1)}L${n(x + r + 1)} ${n(y)}L${n(x)} ${n(y + r + 1)}L${n(x - r - 1)} ${n(y)}Z" style="fill:${col}"/>`;
    case 'triangle': return `<path d="M${n(x)} ${n(y - r - 1)}L${n(x + r + 1)} ${n(y + r)}L${n(x - r - 1)} ${n(y + r)}Z" style="fill:${col}"/>`;
    case 'ring': return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r - 1)}" style="fill:none;stroke:${col}" stroke-width="3"/>`;
    case 'bar': return `<rect x="${n(x - r)}" y="${n(y - 2)}" width="${n(2 * r)}" height="4" style="fill:${col}"/>`;
    default: return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" style="fill:${col}"/>`;
  }
}
/** Spread labels at ys apart by at least `gap`, inside [lo, hi], keeping their order. */
export function spread(ys, gap, lo, hi) {
  const idx = ys.map((y, i) => [y, i]).sort((a, b) => a[0] - b[0]);
  const out = idx.map(([y]) => y);
  for (let i = 1; i < out.length; i++) if (out[i] - out[i - 1] < gap) out[i] = out[i - 1] + gap;
  if (out.length && out[out.length - 1] > hi) { out[out.length - 1] = hi; for (let i = out.length - 2; i >= 0; i--) if (out[i + 1] - out[i] < gap) out[i] = out[i + 1] - gap; }
  if (out.length && out[0] < lo) { out[0] = lo; for (let i = 1; i < out.length; i++) if (out[i] - out[i - 1] < gap) out[i] = out[i - 1] + gap; }
  const res = []; idx.forEach(([, i], k) => { res[i] = out[k]; }); return res;
}

// ------------------------------------------------------------------------------------------------ trend
/**
 * trend({series:[{label, vals:{PC..}}], parties, width, height, baseline:{vals, label}, events:[{at, text}],
 * campaigns:[[from, to]], band:{party:[lo, hi]}, names, title, unit}) → html: lines of 3px told apart by colour,
 * dash and end marker; end labels spread so they never collide; the last election as a dotted baseline per party;
 * numbered event markers with the list beneath; shaded campaign periods; a dot-tint band at the end for the margin
 * of error. `at` is a series index.
 */
export function trend(o = {}) {
  const S = o.series || [];
  const names = o.names || {};
  // one reading is not a trend: the figures, and a line that says the chart starts with the next reading
  if (S.length < 2) {
    const one = S[0] || { vals: {} };
    const ps1 = (o.parties || partyOrder(one.vals || {})).filter((p) => one.vals?.[p] != null && one.vals[p] > 0.4);
    return `<figure class="ch ch-trend ch-first" aria-label="${esc(o.caption || 'The polls')}"><ul class="ch-first-figs">${ps1.map((p) => `<li><i class="ch-first-mark" style="--m:${markOf(p)}"></i><span>${esc(shortName(p, names))}</span><b>${esc(f1(one.vals[p]))}${o.unit === 'seats' ? '' : '%'}</b></li>`).join('')}</ul><figcaption class="ch-cap">${esc(one.label ? `${one.label}: the first reading. ` : 'The first reading. ')}The line starts with the next one.</figcaption></figure>`;
  }
  const W = Math.max(280, Math.round(o.width || 640));
  const narrow = W < 480;
  const H = Math.round(o.height || Math.max(220, Math.min(360, W * 0.5)));
  const ps = (o.parties || partyOrder(Object.assign({}, ...S.map((s) => s.vals || {})))).filter((p) => S.some((s) => s.vals?.[p] != null && s.vals[p] > 0.4));
  const labW = Math.min(170, Math.max(140, W * 0.26));
  const pad = { l: 34, r: labW, t: 22, b: 30 };
  const maxV = Math.max(10, ...S.flatMap((s) => ps.map((p) => +s.vals?.[p] || 0)), ...ps.map((p) => o.band?.[p]?.[1] || 0), ...ps.map((p) => +o.baseline?.vals?.[p] || 0));
  const yMax = Math.ceil(maxV / 10) * 10;
  const nX = Math.max(2, S.length);
  const X = (i) => pad.l + ((W - pad.l - pad.r) * i) / (nX - 1);
  const Y = (v) => pad.t + (H - pad.t - pad.b) * (1 - v / yMax);
  const out = [];
  const uid = o.id ? `tr-${String(o.id).replace(/[^A-Za-z0-9_-]/g, "")}` : `tr${++SEQ}`;
  out.push(`<defs>${ps.map((p, i) => `<pattern id="${uid}-${i}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="3" cy="3" r="1.4" style="fill:${markOf(p)}"/></pattern>`).join('')}</defs>`);
  // campaign periods
  for (const [a, b] of o.campaigns || []) out.push(`<rect x="${n(X(a))}" y="${pad.t}" width="${n(Math.max(2, X(b) - X(a)))}" height="${H - pad.t - pad.b}" class="ch-campaign" fill="currentColor" opacity="0.08"/>`);
  // grid and the y scale
  const yStep = yMax > 60 ? 20 : 10;
  for (let v = 0; v <= yMax; v += yStep) out.push(`<path d="M${pad.l} ${n(Y(v))}H${W - pad.r}" stroke="currentColor" stroke-width="1" opacity="${v ? 0.16 : 0.5}"/><text x="${pad.l - 6}" y="${n(Y(v) + 4)}" text-anchor="end" font-size="12" ${FONT} class="ch-dim">${v}</text>`);
  // x labels: as many as fit at 64px apiece, always the last
  const fit = Math.max(2, Math.floor((W - pad.l - pad.r) / (narrow ? 72 : 64)));
  const step = Math.max(1, Math.ceil(S.length / fit));
  S.forEach((s, i) => { if ((S.length - 1 - i) % step === 0 && s.label) out.push(`<text x="${n(X(i))}" y="${H - 8}" text-anchor="${i === S.length - 1 ? 'end' : 'middle'}" font-size="12" ${FONT} class="ch-dim">${esc(s.label)}</text>`); });
  // the last election, dotted, per party
  let baseDrawn = false, bandDrawn = false;
  if (o.baseline?.vals) for (const p of ps) { const v = +o.baseline.vals[p]; if (v > 0) baseDrawn = true; if (v > 0) out.push(`<path d="M${pad.l} ${n(Y(v))}H${W - pad.r}" style="stroke:${markOf(p)}" stroke-width="1.5" stroke-dasharray="1 4" stroke-linecap="round" opacity="0.9"/>`); }
  // the band of error at the end
  for (const [i, p] of ps.entries()) { const b = o.band?.[p]; if (b && S.length > 2) { bandDrawn = true; const x0 = X(Math.max(0, S.length - 1 - Math.max(1, Math.round(S.length * 0.15)))); out.push(`<rect x="${n(x0)}" y="${n(Y(b[1]))}" width="${n(X(S.length - 1) - x0)}" height="${n(Math.max(1, Y(b[0]) - Y(b[1])))}" fill="url(#${uid}-${i})" opacity="0.8"/>`); } }
  // lines
  const ends = [];
  ps.forEach((p, i) => {
    const st = styleOf(p, i);
    const pts = S.map((s, j) => [X(j), s.vals?.[p]]).filter(([, v]) => v != null && !Number.isNaN(+v));
    if (pts.length > 1) out.push(`<path d="M${pts.map(([x, v]) => `${n(x)} ${n(Y(+v))}`).join('L')}" fill="none" style="stroke:${markOf(p)}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"${st.dash ? ` stroke-dasharray="${st.dash}"` : ''} data-party="${esc(p)}"/>`);
    if (pts.length) { const [x, v] = pts[pts.length - 1]; out.push(marker(st.mark, x, Y(+v), markOf(p))); ends.push({ p, i, y: Y(+v), v: +v, st }); }
  });
  // end labels: spread apart by a line, inside the plot height
  const ys = spread(ends.map((e) => e.y), 17, pad.t + 4, H - pad.b);
  ends.forEach((e, k) => {
    const x = W - pad.r + 10;
    out.push(`${marker(e.st.mark, x + 5, ys[k] - 4, markOf(e.p), 4)}<text x="${x + 14}" y="${n(ys[k])}" font-size="12" font-weight="700" ${FONT} fill="currentColor" class="ch-end">${esc(shortName(e.p, names))} ${esc(f1(e.v))}</text>`);
  });
  // numbered events
  const ev = (o.events || []).slice(0, 9);
  ev.forEach((e, k) => { const at = Math.max(0, Math.min(S.length - 1, e.at ?? S.length - 1)); const x = X(at) - (ev.filter((z, j) => j > k && (z.at ?? S.length - 1) === (e.at ?? S.length - 1)).length * 18); out.push(`<g class="ch-ev"><path d="M${n(x)} ${pad.t}V${H - pad.b}" stroke="currentColor" stroke-width="1" stroke-dasharray="2 3" opacity="0.45"/><circle cx="${n(x)}" cy="${pad.t - 10}" r="9" class="ch-ink"/><text x="${n(x)}" y="${pad.t - 6}" text-anchor="middle" font-size="12" font-weight="800" ${FONT} class="ch-on-ink">${k + 1}</text></g>`); });
  const last = S[S.length - 1];
  const title = o.title || `Polling ${o.unit === 'seats' ? 'seats' : 'average'}${last?.label ? `, ${last.label}` : ''}: ${ps.map((p) => `${shortName(p, names)} ${f1(last?.vals?.[p] ?? 0)}`).join(', ')}`;
  const key = `<ul class="ch-key">${ps.map((p, i) => `<li><svg width="34" height="12" aria-hidden="true"><path d="M2 6H32" style="stroke:${markOf(p)}" stroke-width="3"${styleOf(p, i).dash ? ` stroke-dasharray="${styleOf(p, i).dash}"` : ''}/></svg>${esc(partyFull(p, names))}</li>`).join('')}${baseDrawn ? `<li><svg width="34" height="12" aria-hidden="true"><path d="M2 6H32" stroke="currentColor" stroke-width="1.5" stroke-dasharray="1 4" stroke-linecap="round"/></svg>${esc(o.baseline.label || 'The last election')}</li>` : ''}${(o.campaigns || []).length ? '<li><i class="ch-key-camp"></i>Campaign</li>' : ''}${bandDrawn ? '<li><i class="ch-key-band"></i>Margin of error</li>' : ''}</ul>`;
  return `<figure class="ch ch-trend" aria-label="${esc(title)}"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="ch-svg" role="img" aria-label="${esc(title)}">${out.join('')}</svg>${key}`
    + `${ev.length ? `<ol class="ch-events">${ev.map((e) => `<li>${esc(e.text)}</li>`).join('')}</ol>` : ''}`
    + sr(o.caption || 'The polls, week by week', ['When', ...ps.map((p) => partyFull(p, names))], S.map((s) => [s.label || '', ...ps.map((p) => (s.vals?.[p] == null ? '' : `${f1(s.vals[p])}%`))])) + '</figure>';
}

// ------------------------------------------------------------------------------------------------ small multiples
/**
 * smallMultiples({panels:[{title, rows:[{party, pct}], lead}], max, names, unit}) → one small panel per region, each
 * a set of bars on ONE shared scale (labelled), the value beside each bar. HTML bars: their labels are real text.
 */
export function smallMultiples({ panels = [], max = null, names = {}, unit = '%', caption = 'By region' } = {}) {
  const M = max || Math.ceil(Math.max(10, ...panels.flatMap((g) => g.rows.map((r) => +r.pct || 0))) / 10) * 10;
  const body = panels.map((g) => `<div class="ch-sm"><h4 class="ch-sm-h">${esc(g.title)}</h4><ul class="ch-bars">${g.rows.filter((r) => (+r.pct || 0) > 0.4).sort((a, b) => b.pct - a.pct).map((r) => `<li class="${r.party === g.lead ? 'is-lead' : ''}"><span class="ch-bar-l">${esc(shortName(r.party, names))}</span><span class="ch-bar-t"><i style="width:${n(Math.min(100, (100 * (+r.pct || 0)) / M))}%;--m:${markOf(r.party)}"></i></span><b>${esc(f1(r.pct))}</b></li>`).join('')}</ul></div>`).join('');
  return `<figure class="ch ch-smalls" aria-label="${esc(caption)}"><div class="ch-sm-grid">${body}</div><figcaption class="ch-cap">${esc(caption)}. Every panel on one scale, 0 to ${M}${esc(unit)}.</figcaption>`
    + sr(caption, ['Region', ...partyOrder(Object.assign({}, ...panels.flatMap((g) => g.rows.map((r) => ({ [r.party]: 1 }))))).filter((p) => panels.some((g) => g.rows.some((r) => r.party === p))).map((p) => partyFull(p, names))], panels.map((g) => [g.title, ...partyOrder(Object.assign({}, ...panels.flatMap((x) => x.rows.map((r) => ({ [r.party]: 1 }))))).filter((p) => panels.some((x) => x.rows.some((r) => r.party === p))).map((p) => { const r = g.rows.find((z) => z.party === p); return r ? `${f1(r.pct)}${unit}` : ''; })])) + '</figure>';
}

// ------------------------------------------------------------------------------------------------ diverging
/**
 * diverging({rows:[{label, left, right, note}], leftLabel, rightLabel, max}) → bars either side of a zero line:
 * disapprove to the left, approve to the right, the net figure large at the end of each row.
 */
export function diverging({ rows = [], leftLabel = 'Disapprove', rightLabel = 'Approve', max = null, caption = '' } = {}) {
  const M = max || Math.max(50, ...rows.flatMap((r) => [+r.left || 0, +r.right || 0]));
  const body = rows.map((r) => { const net = Math.round((+r.right || 0) - (+r.left || 0)); return `<li class="ch-div-row"><span class="ch-div-l">${esc(r.label)}${r.note ? `<small>${esc(r.note)}</small>` : ''}</span><span class="ch-div-t"><span class="ch-div-neg"><i style="width:${n((100 * (+r.left || 0)) / M)}%"></i><em>${esc(Math.round(r.left))}</em></span><span class="ch-div-pos"><i style="width:${n((100 * (+r.right || 0)) / M)}%"></i><em>${esc(Math.round(r.right))}</em></span></span><b class="ch-div-net ${net > 0 ? 'is-up' : net < 0 ? 'is-down' : ''}">${net > 0 ? '+' : net < 0 ? '−' : ''}${Math.abs(net)}<small>net</small></b></li>`; }).join('');
  return `<figure class="ch ch-div" aria-label="${esc(caption || `${rightLabel} and ${leftLabel}`)}"><p class="ch-div-key"><span class="ch-div-key-neg">${esc(leftLabel)}</span><span class="ch-div-key-pos">${esc(rightLabel)}</span></p><ol class="ch-div-rows">${body}</ol>`
    + sr(caption || `${rightLabel} and ${leftLabel}`, ['Name', rightLabel, leftLabel, 'Net'], rows.map((r) => [r.label, `${Math.round(r.right)}%`, `${Math.round(r.left)}%`, String(Math.round(r.right - r.left))])) + '</figure>';
}

// ------------------------------------------------------------------------------------------------ stepLine
/** stepLine({points:[{label, v}], width, height, unit, title}) → a staircase (a rate that moves in steps). */
export function stepLine({ points = [], width = 320, height = 140, unit = '%', title = 'Steps', places = 2 } = {}) {
  const W = Math.max(200, Math.round(width)), H = Math.round(height);
  const v = points.map((p) => +p.v);
  if (v.length < 2) return '';
  const lo = Math.floor(Math.min(...v)), hi = Math.ceil(Math.max(...v)) || 1;
  const pad = { l: 34, r: 12, t: 12, b: 26 };
  const X = (i) => pad.l + ((W - pad.l - pad.r) * i) / (v.length - 1), Y = (x) => pad.t + (H - pad.t - pad.b) * (1 - (x - lo) / Math.max(0.5, hi - lo));
  let d = `M${n(X(0))} ${n(Y(v[0]))}`;
  for (let i = 1; i < v.length; i++) d += `H${n(X(i))}V${n(Y(v[i]))}`;
  const lab = `<text x="${pad.l - 6}" y="${n(Y(hi) + 4)}" text-anchor="end" font-size="12" ${FONT} class="ch-dim">${hi}</text><text x="${pad.l - 6}" y="${n(Y(lo) + 4)}" text-anchor="end" font-size="12" ${FONT} class="ch-dim">${lo}</text>`
    + `<text x="${pad.l}" y="${H - 6}" font-size="12" ${FONT} class="ch-dim">${esc(points[0].label || '')}</text><text x="${W - pad.r}" y="${H - 6}" text-anchor="end" font-size="12" ${FONT} class="ch-dim">${esc(points[points.length - 1].label || '')}</text>`;
  const t = `${title}: ${(+v[v.length - 1]).toFixed(places)}${unit}`;
  return `<figure class="ch ch-step" aria-label="${esc(t)}"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="ch-svg" role="img" aria-label="${esc(t)}"><path d="M${pad.l} ${n(Y(lo))}H${W - pad.r}" stroke="currentColor" opacity=".4"/>${lab}<path d="${d}" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>${marker('circle', X(v.length - 1), Y(v[v.length - 1]), 'currentColor', 4)}</svg>`
    + sr(title, ['When', 'Value'], points.map((p) => [p.label || '', `${(+p.v).toFixed(places)}${unit}`])) + '</figure>';
}

// ------------------------------------------------------------------------------------------------ ranked
/**
 * ranked({rows:[{label, value, party, note}], unit, max, caption}) → bars sorted largest first, each in the colour
 * of its party (the most trusted, for an issue) as a mark, the value beside the bar, the scale labelled.
 */
export function ranked({ rows = [], unit = '%', max = null, caption = '', names = {} } = {}) {
  const M = max || Math.ceil(Math.max(10, ...rows.map((r) => +r.value || 0)) / 10) * 10;
  const rs = rows.slice().sort((a, b) => b.value - a.value);
  return `<figure class="ch ch-ranked" aria-label="${esc(caption || 'Ranked')}"><ol class="ch-rank">${rs.map((r) => `<li><span class="ch-rank-l">${esc(r.label)}${r.note ? `<small>${esc(r.note)}</small>` : r.party ? `<small>Most trusted: ${esc(partyFull(r.party, names))}</small>` : ''}</span><span class="ch-bar-t"><i style="width:${n(Math.min(100, (100 * (+r.value || 0)) / M))}%;--m:${r.party ? markOf(r.party) : 'var(--p-ink)'}"></i></span><b>${esc(Math.round(r.value))}${esc(unit)}</b></li>`).join('')}</ol><figcaption class="ch-cap">${esc(caption)}${caption ? '. ' : ''}Scale 0 to ${M}${esc(unit)}.</figcaption>`
    + sr(caption || 'Ranked', ['Item', 'Value', 'Party'], rs.map((r) => [r.label, `${Math.round(r.value)}${unit}`, r.party ? partyFull(r.party, names) : ''])) + '</figure>';
}
