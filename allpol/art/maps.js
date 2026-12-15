// The 1979 province map and the seat-count hemicycle (ARCH §9.5).
import { esc, n, PARTY, mix } from './util.js';
import { PROVINCE_SHAPES, MAP_W, MAP_H } from './canada-1979.js';
import { seatArc } from './board.js';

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
    + `<g>${parts.join('')}</g><g>${lab.join('')}</g>${pinsOf(opts.pins)}${labels ? legend : ''}</svg>`;
}

/**
 * Pins on the province map: [{prov, color, label}] each a filled disc with an ink keyline, set around the province's
 * label point (several in one province fan out so none covers another). No text: the page lists the pins beside it.
 */
function pinsOf(pins) {
  if (!pins || !pins.length) return '';
  const by = {};
  return `<g class="ap-pins">${pins.map((x) => {
    const shape = PROVINCE_SHAPES[x.prov];
    if (!shape) return '';
    const i = (by[x.prov] = (by[x.prov] ?? -1) + 1);
    const [x0, y0] = CALLOUT[x.prov] || shape.label;
    const a = (i * 2.4) % (Math.PI * 2), r = i ? 30 + 8 * Math.floor(i / 6) : 0;
    const cx = x0 + Math.cos(a) * r, cy = y0 + Math.sin(a) * r;
    return `<g transform="translate(${n(cx)} ${n(cy)})"><title>${esc(x.label || '')}</title><path d="M0 0 C-12 -14 -14 -20 -14 -26 A14 14 0 1 1 14 -26 C14 -20 12 -14 0 0 Z" fill="${esc(x.color || '#5d6675')}" stroke="#1b1a17" stroke-width="3"/><circle cy="-26" r="5" fill="#fbf8ef"/></g>`;
  }).join('')}</g>`;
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
  return `<div class="ap-map-tablewrap" role="region" aria-label="Seats by province" tabindex="0"><table class="ap-table ap-map-table"><caption>Seats by province</caption><thead><tr><th scope="col">Province</th>${ORDER.map((k) => `<th scope="col">${esc(PARTY[k].tag)}</th>`).join('')}<th scope="col">Total</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th scope="row">Canada</th>${ORDER.map((k) => `<td>${esc(PROVINCE_CODES.reduce((a, c) => a + (((provs[c] || {}).seats || {})[k] || 0), 0))}</td>`).join('')}<td>${esc(PROVINCE_CODES.reduce((a, c) => a + totals((provs[c] || {}).seats), 0))}</td></tr></tfoot></table></div>`;
}

/**
 * hemicycle(seats {PC, LIB, NDP, SC, OTH, vacant}, { highlightParty, majority, size, order }) -> html.
 * A true hemicycle of dots (art/board.js seatArc): the parties filled from the left, the majority marked, the full
 * names and counts beneath, and a visually hidden table. The export keeps its name for its callers.
 */
export function hemicycle(seats, opts = {}) { return seatArc(seats, opts); }
