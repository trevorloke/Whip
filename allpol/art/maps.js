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
      const txt = (pv.label && pv.label !== code ? pv.label : '') || (tot ? String(tot) : '');
      if (small) {
        lab.push(`<path d="M${n(x)} ${n(y)} L${small[0]} ${small[1]}" stroke="#3b3326" stroke-width="1.4" stroke-dasharray="3 3"/>`);
        [x, y] = small;
      }
      // a label never stands on a party's colour: it has a paper plate of its own, whatever is underneath
      const fs = small ? 20 : 24, fs2 = small ? 18 : 21;
      const pw = Math.max(String(code).length * fs * 0.62, String(txt).length * fs2 * 0.6) + 14, ph = txt ? 52 : 28;
      lab.push(`<g class="ap-prov-label" transform="translate(${n(x)} ${n(y)})"><rect x="${n(-pw / 2)}" y="-26" width="${n(pw)}" height="${ph}" fill="${PAPER}" stroke="#3b3326" stroke-width="1.2"/><text text-anchor="middle" y="-4" font-size="${fs}" font-weight="700" font-family="Archivo, 'Arial Narrow', sans-serif" font-stretch="75%" fill="#1c1a17">${esc(code)}</text>${txt ? `<text text-anchor="middle" y="19" font-size="${fs2}" font-family="Archivo, Arial, sans-serif" fill="#1c1a17">${esc(txt)}</text>` : ''}${pv.playerHere ? `<circle cx="0" cy="${ph - 26 + 9}" r="6" fill="#e3b54a" stroke="#1c1a17" stroke-width="2"/>` : ''}</g>`);
    }
  }
  const legend = ORDER.filter((k) => k !== 'OTH').map((k, i) => `<g transform="translate(${30 + i * 150} ${MAP_H - 26})"><rect width="22" height="16" rx="3" fill="${PARTY[k].color}"/><text x="30" y="13" font-size="18" font-family="Archivo, Arial, sans-serif" fill="#1c1a17">${esc(PARTY[k].short)}</text></g>`).join('');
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
 * hemicycle(seats {PC, LIB, NDP, SC, OTH, vacant}, { highlightParty, majority, size, order }) -> svg.
 * (Name kept for callers.) The House as one stacked bar, the winning line marked "142 to win", and a legend
 * that wraps instead of clipping its counts.
 */
export function hemicycle(seats, opts = {}) {
  const s = seats || {};
  const order = opts.order || ['PC', 'LIB', 'NDP', 'SC', 'OTH', 'vacant'];
  const parts = order.map((k) => [k, Math.max(0, Number(s[k]) || 0)]).filter(([, c]) => c > 0);
  const total = parts.reduce((a, [, c]) => a + c, 0) || 1;
  const maj = opts.majority || Math.floor(total / 2) + 1;
  const W = 320, X0 = 10, BW = 300, Y0 = 30, BH = 26;
  const nameOf = (k) => (k === 'vacant' ? 'Vacant' : PARTY[k] ? PARTY[k].tag : k);
  const colOf = (k) => (k === 'vacant' ? '#c9c3b4' : PARTY[k] ? PARTY[k].color : '#7d8696');
  let x = X0;
  const segs = parts.map(([k, c]) => {
    const w = (BW * c) / total;
    const hl = opts.highlightParty === k;
    const dim = opts.highlightParty && !hl && k !== 'vacant';
    const seg = `<g data-party="${esc(k)}"><rect x="${n(x)}" y="${Y0}" width="${n(Math.max(0.5, w))}" height="${BH}" fill="${colOf(k)}"${dim ? ' opacity="0.72"' : ''}/>`
      + (w >= 24 ? `<text x="${n(x + w / 2)}" y="${Y0 + 18}" text-anchor="middle" font-size="12" font-weight="700" font-family="Archivo, 'Arial Narrow', sans-serif" font-stretch="75%" fill="${k === 'vacant' ? '#141820' : '#fff'}">${esc(c)}</text>` : '')
      + (hl ? `<rect x="${n(x + 1)}" y="${Y0 + 1}" width="${n(Math.max(0.5, w - 2))}" height="${BH - 2}" fill="none" stroke="#f6d27a" stroke-width="2"/>` : '') + '</g>';
    x += w;
    return seg;
  }).join('');
  const mx = X0 + (BW * (maj - 0.5)) / total;
  const marker = `<path d="M${n(mx)} ${Y0 - 6} V${Y0 + BH + 4}" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2"/>`
    + `<text x="${n(Math.min(W - 12, Math.max(12, mx)))}" y="${Y0 - 9}" text-anchor="${mx > W - 60 ? 'end' : mx < 60 ? 'start' : 'middle'}" font-size="9.5" font-weight="700" font-family="Archivo, Arial, sans-serif" fill="currentColor">${esc(maj)} to win</text>`;
  // legend: chips that wrap
  const items = parts.map(([k, c]) => ({ k, label: `${nameOf(k)} ${c}`, w: 20 + 6.4 * `${nameOf(k)} ${c}`.length }));
  let lx = X0, ly = Y0 + BH + 20;
  const leg = items.map((it) => {
    if (lx + it.w > X0 + BW) { lx = X0; ly += 16; }
    const out = `<g transform="translate(${n(lx)} ${ly})"><rect y="-8.5" width="10" height="10" rx="2" fill="${colOf(it.k)}" stroke="currentColor" stroke-width="0.6"/><text x="14" y="0" font-size="10.5" font-family="Archivo, Arial, sans-serif" fill="currentColor"${opts.highlightParty === it.k ? ' font-weight="700"' : ''}>${esc(it.label)}</text></g>`;
    lx += it.w;
    return out;
  }).join('');
  const H = ly + 10;
  const legend = parts.map(([k, c]) => `${nameOf(k)} ${c}`).join(' · ');
  const label = `Seats in the House of Commons: ${legend}. ${maj} to win a majority.`;
  const px = opts.size ? (typeof opts.size === 'number' ? opts.size : { sm: 200, md: 300, lg: 420 }[opts.size] || 300) : null;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="ap-hemi ap-seatbar"${px ? ` width="${px}" height="${Math.round((px * H) / W)}"` : ''} role="img" aria-label="${esc(label)}"><title>${esc(label)}</title>`
    + `<text x="${X0}" y="12" font-size="11" font-weight="700" letter-spacing="1" font-family="Archivo, 'Arial Narrow', sans-serif" font-stretch="75%" fill="currentColor">${esc(total)} SEATS</text>`
    + `<rect x="${X0 - 1}" y="${Y0 - 1}" width="${BW + 2}" height="${BH + 2}" rx="3" fill="none" stroke="currentColor" stroke-width="1" opacity="0.5"/>`
    + segs + marker + leg + '</svg>';
}
