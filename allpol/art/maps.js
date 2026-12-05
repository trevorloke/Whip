// The 1979 province map and the seat-count hemicycle (ARCH §9.5).
import { esc, n, PARTY, mix } from './util.js';
import { PROVINCE_SHAPES, MAP_W, MAP_H } from './canada-1979.js';

export const PROVINCE_CODES = ['NL', 'PE', 'NS', 'NB', 'QC', 'ON', 'MB', 'SK', 'AB', 'BC', 'YT', 'NT'];
const PAPER = '#efe7d4';
const ORDER = ['PC', 'LIB', 'NDP', 'SC', 'OTH'];
// small provinces get an offshore callout
const CALLOUT = { PE: [930, 690], NS: [960, 770], NB: [860, 800] };

function totals(seats) {
  const s = seats || {};
  return ORDER.reduce((a, k) => a + (Number(s[k]) || 0), 0);
}
function leaderOf(seats) {
  let best = null, bv = -1;
  for (const k of ORDER) { const v = Number((seats || {})[k]) || 0; if (v > bv) { bv = v; best = k; } }
  return bv > 0 ? best : null;
}

/**
 * provinceMap(mapView, { highlight?: code, interactive?: bool, labels?: bool, title? }) -> svg
 * Fill = the party leading the province's seats, intensity by its share. Labels show the seat counts.
 * data-prov hooks on every province; the NWT is one shape (1979).
 */
export function provinceMap(mapView, opts = {}) {
  const provs = (mapView && mapView.provinces) || {};
  const labels = opts.labels !== false;
  const parts = [];
  const lab = [];
  for (const code of PROVINCE_CODES) {
    const shape = PROVINCE_SHAPES[code];
    if (!shape) continue;
    const pv = provs[code] || {};
    const lead = pv.leader || leaderOf(pv.seats);
    const tot = totals(pv.seats);
    const share = lead && tot ? (Number(pv.seats[lead]) || 0) / tot : 0;
    const fill = lead ? mix(PAPER, PARTY[lead].color, 0.35 + 0.6 * share) : '#cfc8b6';
    const hl = opts.highlight === code;
    const title = `${shape.name}: ${tot ? ORDER.filter((k) => pv.seats && pv.seats[k]).map((k) => `${PARTY[k].short} ${pv.seats[k]}`).join(', ') : 'no seats data'}${pv.playerHere ? ' (your riding)' : ''}`;
    parts.push(`<path d="${shape.d}" data-prov="${code}" class="ap-prov${hl ? ' is-hl' : ''}${pv.playerHere ? ' is-home' : ''}" fill="${fill}" stroke="#3b3326" stroke-width="${hl ? 5 : 2.6}" stroke-linejoin="round" paint-order="stroke"${opts.interactive ? ' tabindex="0" role="button"' : ''}><title>${esc(title)}</title></path>`);
    if (labels) {
      let [x, y] = shape.label;
      const small = CALLOUT[code];
      const txt = pv.label || (tot ? String(tot) : '');
      if (small) {
        lab.push(`<path d="M${n(x)} ${n(y)} L${small[0]} ${small[1]}" stroke="#3b3326" stroke-width="1.4" stroke-dasharray="3 3"/>`);
        [x, y] = small;
      }
      lab.push(`<g class="ap-prov-label" transform="translate(${n(x)} ${n(y)})"><text text-anchor="middle" y="-4" font-size="${small ? 20 : 24}" font-weight="700" font-family="Oswald, sans-serif" fill="#1c1a17" stroke="${PAPER}" stroke-width="4" paint-order="stroke">${esc(code)}</text>${txt ? `<text text-anchor="middle" y="20" font-size="${small ? 18 : 21}" font-family="Inter, sans-serif" fill="#1c1a17" stroke="${PAPER}" stroke-width="4" paint-order="stroke">${esc(txt)}</text>` : ''}${pv.playerHere ? '<circle cx="0" cy="30" r="6" fill="#e3b54a" stroke="#1c1a17" stroke-width="2"/>' : ''}</g>`);
    }
  }
  const legend = ORDER.filter((k) => k !== 'OTH').map((k, i) => `<g transform="translate(${30 + i * 150} ${MAP_H - 26})"><rect width="22" height="16" rx="3" fill="${PARTY[k].color}"/><text x="30" y="13" font-size="18" font-family="Inter, sans-serif" fill="#1c1a17">${esc(PARTY[k].short)}</text></g>`).join('');
  const t = opts.title || 'Canada, 1979: seats by province';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MAP_W} ${MAP_H}" class="ap-map" role="img" aria-label="${esc(t)}"><title>${esc(t)}</title><desc>${esc(provinceSummary(mapView))}</desc>`
    + `<rect width="${MAP_W}" height="${MAP_H}" fill="#cfdde6"/>`
    + `<g>${parts.join('')}</g><g>${lab.join('')}</g>${labels ? legend : ''}</svg>`;
}

export function provinceSummary(mapView) {
  const provs = (mapView && mapView.provinces) || {};
  return PROVINCE_CODES.map((c) => {
    const pv = provs[c];
    if (!pv || !pv.seats) return `${c}: n/a`;
    return `${c}: ` + ORDER.filter((k) => pv.seats[k]).map((k) => `${PARTY[k].tag} ${pv.seats[k]}`).join(', ');
  }).join('; ');
}

/** The text-table equivalent of the map (accessibility rule 8). */
export function provinceTable(mapView) {
  const provs = (mapView && mapView.provinces) || {};
  const rows = PROVINCE_CODES.map((c) => {
    const pv = provs[c] || { seats: {} };
    return `<tr data-prov="${c}"${pv.playerHere ? ' class="is-home"' : ''}><th scope="row">${esc(PROVINCE_SHAPES[c] ? PROVINCE_SHAPES[c].name : c)}</th>${ORDER.map((k) => `<td>${esc((pv.seats || {})[k] || 0)}</td>`).join('')}<td>${esc(totals(pv.seats))}</td></tr>`;
  }).join('');
  return `<table class="ap-table ap-map-table"><caption>Seats by province</caption><thead><tr><th scope="col">Province</th>${ORDER.map((k) => `<th scope="col">${esc(PARTY[k].tag)}</th>`).join('')}<th scope="col">Total</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th scope="row">Canada</th>${ORDER.map((k) => `<td>${esc(PROVINCE_CODES.reduce((a, c) => a + (((provs[c] || {}).seats || {})[k] || 0), 0))}</td>`).join('')}<td>${esc(PROVINCE_CODES.reduce((a, c) => a + totals((provs[c] || {}).seats), 0))}</td></tr></tfoot></table>`;
}

/**
 * hemicycle(seats {PC, LIB, NDP, SC, OTH, vacant}, { highlightParty?, size?, order?, majority? }) -> svg
 * A seat-count chart (it is a chart, not the chamber: see chamber()).
 */
export function hemicycle(seats, opts = {}) {
  const s = seats || {};
  const order = opts.order || ['NDP', 'LIB', 'OTH', 'SC', 'PC', 'vacant'];
  const total = order.reduce((a, k) => a + (Number(s[k]) || 0), 0) || 1;
  const rows = Math.max(4, Math.round(Math.sqrt(total / 4.2)));
  const R0 = 40, R1 = 96;
  // seats per row proportional to radius
  const radii = Array.from({ length: rows }, (_, i) => R0 + ((R1 - R0) * i) / (rows - 1));
  const sumR = radii.reduce((a, b) => a + b, 0);
  let counts = radii.map((r) => Math.floor((total * r) / sumR));
  let diff = total - counts.reduce((a, b) => a + b, 0);
  for (let i = rows - 1; diff > 0; i = (i - 1 + rows) % rows) { counts[i]++; diff--; }
  const pts = [];
  radii.forEach((r, i) => {
    const k = counts[i];
    for (let j = 0; j < k; j++) {
      const a = Math.PI * (1 - (k === 1 ? 0.5 : j / (k - 1)));
      pts.push({ a, x: 100 + Math.cos(a) * r, y: 104 - Math.sin(a) * r, r });
    }
  });
  pts.sort((p, q) => q.a - p.a || p.r - q.r);
  const dotR = Math.min(4.2, Math.max(1.6, 300 / total + 1.3));
  let idx = 0;
  const dots = [];
  for (const k of order) {
    const c = Number(s[k]) || 0;
    const col = k === 'vacant' ? '#c9c3b4' : PARTY[k].color;
    const hl = opts.highlightParty && opts.highlightParty !== k;
    for (let j = 0; j < c && idx < pts.length; j++, idx++) {
      const p = pts[idx];
      dots.push(`<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${n(dotR)}" fill="${col}"${hl ? ' opacity="0.35"' : ''}/>`);
    }
  }
  const maj = opts.majority || Math.floor(total / 2) + 1;
  const legend = order.filter((k) => s[k]).map((k) => `${k === 'vacant' ? 'Vacant' : PARTY[k].tag} ${s[k]}`).join(' · ');
  const label = `Seats in the House of Commons: ${legend}. Majority ${maj}.`;
  const px = opts.size ? (typeof opts.size === 'number' ? opts.size : { sm: 160, md: 260, lg: 380 }[opts.size] || 260) : null;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 128" class="ap-hemi"${px ? ` width="${px}" height="${Math.round(px * 0.64)}"` : ''} role="img" aria-label="${esc(label)}"><title>${esc(label)}</title>`
    + dots.join('')
    + `<path d="M100 104 L100 ${n(104 - R1 - 6)}" stroke="currentColor" stroke-width="0.8" stroke-dasharray="2 2" opacity="0.6"/>`
    + `<text x="100" y="98" text-anchor="middle" font-size="15" font-weight="700" font-family="Oswald, sans-serif" fill="currentColor">${esc(total)}</text>`
    + `<text x="100" y="112" text-anchor="middle" font-size="7" font-family="Inter, sans-serif" fill="currentColor" opacity="0.8">seats · ${esc(maj)} for a majority</text>`
    + `<text x="100" y="125" text-anchor="middle" font-size="7" font-family="Inter, sans-serif" fill="currentColor">${esc(legend)}</text></svg>`;
}
