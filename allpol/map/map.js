// AllPol riding map: renders the 1976 Representation Order (282 ridings) as inline SVG in the layout of the
// Atlas of Canada sheet MCR 4020 (national map plus 20 urban insets). Dependency-free ES module; runs in the
// browser (rendering, export) and in Node (decode, colours, views, seat counts) for tests.
//
// Colour always comes from data: the caller passes views whose data(id) returns {party, marginPct, ...}; a new
// election, a by-election or a claim repaints the map with refresh(), and nobody edits geometry.
//
//   import { loadRidingMap, createRidingMap, standardViews, DEFAULT_PARTIES } from './map.js';
//   const geo = await loadRidingMap('./ridings-1976ro.topo.json');
//   const map = createRidingMap(el, { geo, ridings: crosswalkRows, parties, views: standardViews(...), view: 'current',
//                                     onSelect: (id) => ..., asOf: '3 December 1979' });
//   map.setView('byelections'); map.setFrame('toronto'); map.focusRiding('ON-064'); await map.exportPNG();
//
// History rule (MAP-DESIGN §8): the game diverges after 22 May 1979. standardViews() offers the real 18 February
// 1980 result only when state.showRealHistory is set, labelled "Historical result (real world)"; a flips view
// compares two election records the game holds (state.flips = {from, to}).

export const SHEET_VIEWBOX = [2390, 180, 4445, 4990]; // the map area of MCR 4020, in sheet pixels

export const DEFAULT_PARTIES = {
  PC: { name: 'Progressive Conservative', short: 'PC', colour: '#2a5caa' },
  LIB: { name: 'Liberal', short: 'Lib', colour: '#c8323c' },
  NDP: { name: 'New Democratic Party', short: 'NDP', colour: '#e8832a' },
  SC: { name: 'Social Credit', short: 'SC', colour: '#3f9a55' },
  OTH: { name: 'Other', short: 'Oth', colour: '#8a8f6a' },
  IND: { name: 'Independent', short: 'Ind', colour: '#9a9a86' },
};

export const PAPER = '#e9e4d8'; // tints mix toward this (MAP-DESIGN §7.1)
const WATER = '#dde6e4';
const FOREIGN = '#d8d2bd';
const NEUTRAL = '#cfc9b8';
const INK = '#1d1a14';
const GOLD = '#e3b54a';
/**
 * Grounds the map can sit on (style bible 2): 'atlas' (the map's own paper, the default), 'chrome' (the game's day
 * sheet) and 'studio' (the dark broadcast ground). Tints of marginal and unchanged seats mix toward the ground's paper.
 */
export const THEMES = {
  atlas: { paper: PAPER, water: WATER, foreign: FOREIGN, edge: '#b9b29a' },
  chrome: { paper: '#EEE7D6', water: '#D6E0E2', foreign: '#E3DAC4', edge: '#857C68' },
  studio: { paper: '#22315F', water: '#0F1830', foreign: '#18244A', edge: '#5A6AA8' },
};
export const themeOf = (t) => (t && typeof t === 'object' ? { ...THEMES.atlas, ...t } : THEMES[t] || THEMES.atlas);
export const VACANT = { bg: '#8f949b', line: '#f4f4f2' };
export const LOCKED = { bg: '#d9d4c4', line: '#6d6a60' };
const SVGNS = 'http://www.w3.org/2000/svg';
const PROV_NAMES = {
  NL: 'Newfoundland', PE: 'Prince Edward Island', NS: 'Nova Scotia', NB: 'New Brunswick', QC: 'Quebec', ON: 'Ontario',
  MB: 'Manitoba', SK: 'Saskatchewan', AB: 'Alberta', BC: 'British Columbia', YT: 'Yukon', NT: 'Northwest Territories',
};
const PROV_ORDER = Object.keys(PROV_NAMES);
// fixed party textures for the Patterns setting (MAP-DESIGN §12): PC solid, Liberal diagonal, NDP dots, SoCred cross
const TEXTURE = { LIB: 'diag', NDP: 'dots', SC: 'cross', OTH: 'horiz', IND: 'vert' };

// ---------------------------------------------------------------- geometry

/**
 * Decode the TopoJSON written by tools/map/build-map.mjs into SVG path data per frame.
 * Returns { frames, features: {frame: [{id, d, lx, ly, bbox, area}]}, foreign: {frame: d}, prov: {frame: d},
 *           neighbours: {frame: Map(id -> Set(id))}, meta }.
 */
export function decodeTopology(topo) {
  const { scale, translate } = topo.transform || { scale: [1, 1], translate: [0, 0] };
  const arcs = topo.arcs.map((arc) => {
    let x = 0, y = 0;
    return arc.map(([dx, dy]) => [((x += dx) * scale[0] + translate[0]), ((y += dy) * scale[1] + translate[1])]);
  });
  const fmt = (v) => (Math.round(v * 2) / 2).toString();
  const line = (ids) => {
    const pts = [];
    ids.forEach((i, k) => {
      const a = i >= 0 ? arcs[i] : arcs[~i].slice().reverse();
      for (let j = k === 0 ? 0 : 1; j < a.length; j++) pts.push(a[j]);
    });
    return pts;
  };
  const ringD = (pts) => (pts.length < 3 ? '' : 'M' + pts.map((p) => fmt(p[0]) + ' ' + fmt(p[1])).join('L') + 'Z');
  const polysOf = (g) => (g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : []);
  const frames = topo.meta?.frames || {};
  const features = {}, foreign = {}, prov = {}, neighbours = {};
  for (const [name, obj] of Object.entries(topo.objects)) {
    if (name.endsWith('_foreign')) {
      foreign[name.slice(0, -8)] = obj.geometries.map((g) => polysOf(g).map((p) => p.map((r) => ringD(line(r))).join('')).join('')).join('');
      continue;
    }
    if (name.endsWith('_prov')) {
      prov[name.slice(0, -5)] = obj.geometries.map((g) => {
        const ls = g.type === 'LineString' ? [g.arcs] : g.type === 'MultiLineString' ? g.arcs : [];
        return ls.map((l) => { const p = line(l); return p.length > 1 ? 'M' + p.map((q) => fmt(q[0]) + ' ' + fmt(q[1])).join('L') : ''; }).join('');
      }).join('');
      continue;
    }
    const arcOwners = new Map();
    features[name] = obj.geometries.map((g) => {
      let d = '', area = 0;
      const bbox = [Infinity, Infinity, -Infinity, -Infinity];
      for (const poly of polysOf(g)) {
        poly.forEach((r, ri) => {
          const pts = line(r);
          d += ringD(pts);
          let a = 0;
          for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]);
          area += (ri === 0 ? 1 : -1) * Math.abs(a / 2);
          if (ri === 0) for (const [x, y] of pts) { bbox[0] = Math.min(bbox[0], x); bbox[1] = Math.min(bbox[1], y); bbox[2] = Math.max(bbox[2], x); bbox[3] = Math.max(bbox[3], y); }
          for (const i of r) { const k = i < 0 ? ~i : i; (arcOwners.get(k) || arcOwners.set(k, []).get(k)).push(g.id); }
        });
      }
      return { id: g.id, d, lx: g.properties?.lx, ly: g.properties?.ly, bbox, area };
    });
    const nb = new Map(features[name].map((f) => [f.id, new Set()]));
    for (const owners of arcOwners.values()) {
      for (const a of owners) for (const b of owners) if (a !== b) nb.get(a).add(b);
    }
    neighbours[name] = nb;
  }
  return { frames, features, foreign, prov, neighbours, meta: topo.meta || {} };
}

export async function loadRidingMap(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`riding map: ${res.status} ${url}`);
  return decodeTopology(await res.json());
}

// ---------------------------------------------------------------- colour

const hexRgb = (h) => {
  const s = h.replace('#', '');
  const f = s.length === 3 ? s.split('').map((c) => c + c).join('') : s;
  return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16));
};
const rgbHex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
/** Mix colour a toward b by t (0 = a, 1 = b), in sRGB. */
export function mix(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  return rgbHex(A.map((v, i) => v + (B[i] - v) * t));
}
const toLin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const toSrgb = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
export function toOklab(hex) {
  const [r, g, b] = hexRgb(hex).map(toLin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromOklab([L, A, B]) {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return rgbHex([4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(toSrgb));
}
/** Mix in OKLab (perceptually even), a toward b by t. */
export function mixOklab(a, b, t) {
  const A = toOklab(a), B = toOklab(b);
  return fromOklab(A.map((v, i) => v + (B[i] - v) * t));
}
/** Relative luminance (WCAG) of a hex colour. */
export function luminance(hex) {
  const [r, g, b] = hexRgb(hex).map(toLin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Label colour for text drawn on a fill: whichever of INK and white contrasts more. */
export function labelColour(fill) {
  if (!/^#/.test(fill || '')) return INK;
  const L = luminance(fill);
  return (1.05) / (L + 0.05) > (L + 0.05) / (luminance(INK) + 0.05) ? '#ffffff' : INK;
}

/** Margin bands used everywhere in AllPol (data/ridings-1979.json uses the same cut-offs). */
export function marginBand(marginPct) {
  if (marginPct == null || Number.isNaN(marginPct)) return null;
  if (marginPct >= 20) return 'safe';
  if (marginPct >= 10) return 'likely';
  if (marginPct >= 5) return 'lean';
  return 'tossup';
}
// [key, label, range, mix toward paper in OKLab]: strengths 100 / 80 / 60 / 42 % (MAP-DESIGN §7.1)
export const BANDS = [
  ['safe', 'Safe', '20+', 0],
  ['likely', 'Likely', '10–20', 0.2],
  ['lean', 'Lean', '5–10', 0.4],
  ['tossup', 'Toss-up', 'under 5', 0.58],
];
const BAND_TINT = Object.fromEntries(BANDS.map((b) => [b[0], b[3]]));
/** A party colour toned toward paper for a marginal seat: safe seats are full strength; 'unknown' is mid. */
export function tintFor(colour, band, paper = PAPER) {
  const t = band === 'unknown' ? 0.3 : BAND_TINT[band] ?? 0;
  return t ? mixOklab(colour, paper, t) : colour;
}

// ---------------------------------------------------------------- views and counts

/**
 * The standard views, built from data/ridings-1979.json records and the game state.
 *   ridings: the ridings-1979 records; crosswalk: crosswalk doc or rows (id, name)
 *   state: { date, seats: {id: {party, mp, marginPct, vacant, vacantSince}}, byElections: [{id, date, winner,
 *            winnerName, prevParty, marginPct}], claims: {id: 'player'}, unavailable: [id], lockReasons: {id: text},
 *            elections: {key: {title, date, results: {id: {party, mp, marginPct}}}}, flips: {from, to},
 *            showRealHistory }
 * Missing state falls back to the 1979 result (the game starts on 22 May 1979).
 */
export function standardViews(ridings, crosswalk, state = {}) {
  const idOf = new Map((crosswalk.ridings || crosswalk).map((r) => [r.name, r.id]));
  const rec = {};
  for (const r of ridings) rec[idOf.get(r.name)] = r;
  const be = {};
  for (const b of state.byElections || []) (be[b.id] ||= []).push(b);
  const r79 = (id) => {
    const r = rec[id];
    return r && { party: r.winner1979, mp: r.winner1979Name, marginPct: r.margin1979Pct, second: r.secondPlace1979, elected: '22 May 1979' };
  };
  const real80 = (id) => {
    const r = rec[id]?.result1980;
    return r && { party: r.winner, mp: r.winnerName, marginPct: r.marginPct, second: r.secondPlace, elected: '18 Feb 1980 (real world)' };
  };
  const current = (id) => {
    const s = state.seats?.[id];
    const last = (be[id] || []).slice(-1)[0];
    const base = r79(id);
    if (s) return { ...base, ...s };
    if (last) return { ...base, party: last.winner, mp: last.winnerName, marginPct: last.marginPct ?? null, elected: `by-election, ${last.date}` };
    return base;
  };
  // election records: 1979 from world data, others from the game state (and real 1980 only on request)
  const elections = { GE1979: { title: 'General election, 22 May 1979', short: '1979', data: r79 } };
  for (const [k, e] of Object.entries(state.elections || {})) {
    elections[k] = { title: e.title, short: e.short || k, data: (id) => e.results?.[id] || null };
  }
  if (state.showRealHistory) elections.REAL1980 = { title: 'Historical result (real world), 18 February 1980', short: '1980 (real)', data: real80, real: true };

  const views = {
    current: {
      title: 'Standings in the House of Commons',
      subtitle: state.date ? `As of ${state.date}` : 'As of the general election, 22 May 1979',
      data: (id) => ({ ...current(id), byElection: (be[id] || []).slice(-1)[0] || null }),
      overlay: 'byelections',
      game: true,
    },
    result1979: { title: 'Results of the 31st federal election', subtitle: '22 May 1979', data: r79 },
    byelections: {
      title: 'By-elections',
      subtitle: state.date ? `31st Parliament, to ${state.date}` : '31st Parliament',
      kind: 'byelections',
      data: (id) => ({ ...current(id), byElection: (be[id] || []).slice(-1)[0] || null }),
      game: true,
    },
    claim: {
      title: 'Claim a riding',
      subtitle: 'Step 2 of joining: pick the seat your character holds or will contest',
      kind: 'claim',
      data: (id) => ({
        ...current(id),
        claimedBy: state.claims?.[id] === 'player' ? 'player' : null,
        unavailable: (state.unavailable || []).includes(id),
        lockReason: state.lockReasons?.[id] || null,
      }),
      game: true,
    },
  };
  for (const [k, e] of Object.entries(elections)) {
    if (k === 'GE1979') continue;
    views[`result-${k}`] = { title: e.real ? e.title : `Results: ${e.title}`, subtitle: e.real ? 'Real history, for comparison: not an AllPol result' : '', data: e.data, real: !!e.real, game: !e.real };
  }
  const fl = state.flips || (state.showRealHistory ? { from: 'GE1979', to: 'REAL1980' } : null);
  if (fl && elections[fl.from] && elections[fl.to]) {
    const A = elections[fl.from], B = elections[fl.to];
    views.flips = {
      title: B.real ? 'Seats that changed hands (real world)' : 'Seats that changed hands',
      subtitle: `${A.title} → ${B.title}`,
      kind: 'flips',
      from: A, to: B,
      real: !!B.real,
      data: (id) => {
        const a = A.data(id), b = B.data(id);
        return b && { ...b, prevParty: a?.party, changed: !!a && a.party !== b.party };
      },
    };
  }
  return views;
}

/** Seats per party for a view over all ridings (each riding counted once, whatever frames draw it). */
export function countSeats(ids, data) {
  const out = {};
  let vacant = 0;
  for (const id of ids) {
    const d = data(id) || {};
    if (d.vacant || !d.party) { vacant++; continue; }
    out[d.party] = (out[d.party] || 0) + 1;
  }
  if (vacant) out.VACANT = vacant;
  return out;
}

/** Fill colour for one riding under a view; pure so it can be tested and reused by other renderers. */
export function fillFor(d, view, parties, paper = PAPER) {
  if (!d) return NEUTRAL;
  const kind = view.kind || 'results';
  if (kind === 'claim') {
    if (d.unavailable) return 'url(#rm-locked)';
    if (d.claimedBy === 'player') return GOLD;
    return mixOklab(parties[d.party]?.colour || NEUTRAL, paper, 0.45);
  }
  if (d.vacant) return 'url(#rm-vacant)';
  const c = parties[d.party]?.colour;
  if (!c) return NEUTRAL;
  if (kind === 'flips') return d.changed ? c : mixOklab(c, paper, 0.72);
  if (kind === 'byelections') return d.byElection ? c : mixOklab(c, paper, 0.7);
  if (view.tint === false) return c;
  return tintFor(c, marginBand(d.marginPct) || 'unknown', paper);
}

/** A filename for an export: allpol-<view>-<asof>-<inset|canada>.png */
export function exportFilename(viewKey, asOf, frame, frames = {}) {
  const slug = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const where = frame === 'sheet' || frame === 'national' || !frame ? 'canada' : frame.startsWith('prov:') ? frame.slice(5).toLowerCase() : slug(frames[frame]?.title || frame);
  return ['allpol', slug(viewKey), slug(asOf), where].filter(Boolean).join('-') + '.png';
}

// ---------------------------------------------------------------- the widget

const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
};
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const swatchSvg = (fill, pattern) => pattern
  ? `<svg class="rm-sw" viewBox="0 0 12 12" aria-hidden="true"><rect width="12" height="12" fill="${pattern.bg}"/><path d="M-3 3L3 -3M-3 9L9 -3M3 15L15 3M9 15L15 9" stroke="${pattern.line}" stroke-width="2"/></svg>`
  : `<span class="rm-chip" style="background:${fill}"></span>`;

const CSS = `
.rm{position:relative;font-family:Inter,system-ui,sans-serif;color:#ece6d8;--rm-gold:${GOLD}}
.rm svg.rm-map{display:block;width:100%;height:auto;max-height:calc(100vh - 140px);background:var(--rm-water,${WATER});border-radius:6px;touch-action:manipulation}
.rm .rm-r{cursor:pointer;outline:none}
.rm .rm-hit{cursor:pointer;fill:transparent;outline:none}
.rm .rm-loc{cursor:pointer;outline:none}
.rm .rm-loc:focus-visible,.rm .rm-loc:hover{stroke:${GOLD}}
.rm.rm-claim .rm-r[data-locked]{cursor:not-allowed}
.rm .rm-tools{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 8px}
.rm .rm-tools input,.rm .rm-tools select,.rm .rm-tools button{font:inherit;font-size:12.5px;color:#ece6d8;background:#232a35;border:1px solid #2c3443;border-radius:6px;padding:5px 8px}
.rm .rm-tools button{cursor:pointer;min-width:32px}
.rm .rm-tools input:focus-visible,.rm .rm-tools select:focus-visible,.rm .rm-tools button:focus-visible{outline:2px solid #f6d27a;outline-offset:1px}
.rm .rm-find{position:relative;flex:1 1 220px;max-width:320px}
.rm .rm-find input{width:100%}
.rm .rm-find ul{position:absolute;z-index:8;left:0;right:0;top:100%;margin:2px 0 0;padding:4px 0;list-style:none;background:#1b2029;border:1px solid #2c3443;border-radius:6px;box-shadow:0 6px 18px #0008}
.rm .rm-find li{padding:5px 9px;cursor:pointer;font-size:12.5px}
.rm .rm-find li[aria-selected=true],.rm .rm-find li:hover{background:#2c3443}
.rm .rm-find li small{color:#9aa3b2;margin-left:6px}
.rm .rm-hint{color:#9aa3b2;font-size:11px;margin-left:auto}
.rm .rm-tip{position:absolute;pointer-events:none;z-index:5;min-width:180px;max-width:270px;background:#1b2029f2;border:1px solid #2c3443;
 border-radius:8px;padding:8px 10px;font-size:12.5px;line-height:1.4;box-shadow:0 6px 18px #0008;opacity:0;transition:opacity .12s}
.rm .rm-tip.on{opacity:1}
.rm .rm-tip b{font-size:13.5px;display:block}
.rm .rm-dim{color:#9aa3b2;font-size:11.5px}
.rm .rm-chip{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px;vertical-align:-1px}
.rm .rm-sw{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px;vertical-align:-1px}
.rm .rm-under{display:flex;gap:10px;flex-wrap:wrap;margin-top:10px;align-items:flex-start}
.rm .rm-legend{background:#1b2029;border:1px solid #2c3443;border-radius:8px;padding:10px 12px;font-size:12.5px;flex:1 1 280px;max-width:420px}
.rm .rm-stage{position:relative}
.rm .rm-stage .rm-legend{margin-top:10px}
.rm.rm-wide .rm-stage .rm-legend{position:absolute;left:1.2%;top:1.6%;width:min(260px,25%);margin:0;background:#1b2029ee}
.rm .rm-legend h4{margin:0;font-family:'Playfair Display',Georgia,serif;font-size:15px;line-height:1.2}
.rm .rm-legend .rm-sub{color:#9aa3b2;font-size:11.5px;margin:2px 0 8px}
.rm .rm-legend table{border-collapse:collapse;width:100%}
.rm .rm-legend td{padding:2px 0}
.rm .rm-legend td.n{text-align:right;font-weight:700;font-variant-numeric:tabular-nums;padding-left:8px}
.rm .rm-legend td.n2{text-align:right;color:#9aa3b2;font-variant-numeric:tabular-nums;padding-left:8px}
.rm .rm-legend .rm-total td{border-top:1px solid #2c3443;padding-top:4px;color:#9aa3b2}
.rm .rm-legend .rm-area{font-size:11.5px;color:#cfc8b8;margin:0 0 6px}
.rm .rm-seatbar{position:relative;display:flex;height:10px;border-radius:3px;overflow:hidden;margin:8px 0 2px;background:#2c3443}
.rm .rm-seatbar i{display:block;height:100%}
.rm .rm-seatbar b{position:absolute;top:-2px;bottom:-2px;width:2px;background:#ece6d8}
.rm .rm-seatcap{display:flex;justify-content:space-between;color:#9aa3b2;font-size:10.5px}
.rm .rm-bands{display:flex;gap:3px;margin-top:8px;font-size:10.5px;color:#9aa3b2}
.rm .rm-bands span{flex:1;text-align:center}
.rm .rm-bands i{display:block;height:8px;border-radius:2px;margin-bottom:2px}
.rm .rm-key{background:#1b2029;border:1px solid #2c3443;border-radius:8px;padding:10px 12px;font-size:12px;flex:2 1 300px}
.rm .rm-key h5{margin:0 0 6px;font-size:12px;color:#9aa3b2;font-weight:600}
.rm .rm-key ol{margin:0;padding:0;list-style:none;columns:2 180px;column-gap:14px}
.rm .rm-key li{break-inside:avoid;padding:1px 0;cursor:pointer}
.rm .rm-key li b{display:inline-block;min-width:22px;font-variant-numeric:tabular-nums}
.rm .rm-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.rm .rm-sheet{position:fixed;left:0;right:0;bottom:0;z-index:30;background:#1b2029;border-top:1px solid #3a4456;padding:12px 16px 16px;
 box-shadow:0 -8px 24px #000a;font-size:13px;line-height:1.45;transform:translateY(110%);visibility:hidden;transition:transform .18s,visibility 0s .18s}
.rm .rm-sheet.on{transform:none;visibility:visible;transition:transform .18s}
.rm .rm-sheet b{font-size:15px;display:block}
.rm svg.rm-map:focus{outline:none}
@media (pointer:coarse){.rm .rm-hint{display:none}}
.rm .rm-sheet .rm-sheet-row{display:flex;gap:8px;margin-top:10px}
.rm .rm-sheet button{font:inherit;font-weight:700;border-radius:6px;padding:9px 12px;border:1px solid #2c3443;background:#232a35;color:#ece6d8;flex:1}
.rm .rm-sheet button.rm-go{background:${GOLD};border-color:${GOLD};color:#1d1a14}
@media (prefers-reduced-motion:reduce){.rm .rm-tip,.rm .rm-sheet{transition:none}}
`;

/**
 * Create the map in `container`.
 * opts: geo (decodeTopology result), ridings (crosswalk rows: id, name, short, lang, province, atlasCode, inset),
 *       parties (registry, default DEFAULT_PARTIES), views (e.g. standardViews(...)), view (key),
 *       frame ('sheet' | 'national' | 'prov:QC' | inset name), onSelect(id, d) (click, Enter, or the second tap /
 *       "Open" on a phone), onHover(id|null, d), onFrame(frame), onView(key), tooltip(id, d, meta) -> html,
 *       asOf (in-game date, for the export subtitle and file name), attribution, tools (false hides search/zoom),
 *       patterns (true: party textures as well as colours; default follows prefers-contrast: more).
 */
export function createRidingMap(container, opts) {
  const geo = opts.geo;
  const parties = { ...DEFAULT_PARTIES, ...(opts.parties || {}) };
  const views = opts.views;
  const meta = new Map((opts.ridings || []).map((r) => [r.id, r]));
  const allIds = opts.ridings ? opts.ridings.map((r) => r.id) : [...new Set(Object.values(geo.features).flat().map((f) => f.id))];
  const insets = Object.keys(geo.features).filter((f) => f !== 'national');
  let viewKey = opts.view && views[opts.view] ? opts.view : Object.keys(views)[0];
  let frame = opts.frame || 'sheet';
  let vb = SHEET_VIEWBOX.slice();
  let k = 1; // screen px per sheet unit
  let patterns = opts.patterns ?? (typeof matchMedia === 'function' && matchMedia('(prefers-contrast: more)').matches);
  const attribution = opts.attribution ||
    'Boundaries traced from Atlas of Canada MCR 4020 (1980), Natural Resources Canada. Contains information licensed under the Open Government Licence – Canada.';

  if (!document.getElementById('rm-css')) {
    const st = document.createElement('style');
    st.id = 'rm-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const T = themeOf(opts.theme);
  const root = document.createElement('div');
  root.className = `rm rm--${typeof opts.theme === 'string' ? opts.theme : 'atlas'}`;
  root.style.setProperty('--rm-water', T.water);
  container.appendChild(root);

  // ---- toolbar: find a riding, province zoom, zoom buttons
  const tools = document.createElement('div');
  tools.className = 'rm-tools';
  if (opts.tools !== false) root.appendChild(tools);
  const uid = 'rm' + Math.random().toString(36).slice(2, 8);
  tools.innerHTML = `
    <div class="rm-find"><input type="search" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${uid}-list"
      placeholder="Find a riding or MP…" aria-label="Find a riding or MP"><ul id="${uid}-list" role="listbox" hidden></ul></div>
    <select aria-label="Zoom to a province"><option value="">Province…</option>${PROV_ORDER.map((p) => `<option value="${p}">${PROV_NAMES[p]}</option>`).join('')}</select>
    <button type="button" data-z="in" aria-label="Zoom in">+</button><button type="button" data-z="out" aria-label="Zoom out">−</button>
    <button type="button" data-z="reset">Reset</button><span class="rm-hint">Ctrl + scroll to zoom · drag to pan</span>`;

  const stage = document.createElement('div');
  stage.className = 'rm-stage';
  root.appendChild(stage);
  const svg = el('svg', { class: 'rm-map', viewBox: vb.join(' '), role: 'group', 'aria-label': 'Map of federal ridings', focusable: 'false', tabindex: -1 }, stage);
  const defs = el('defs', {}, svg);
  const patternEls = [];
  const hatch = (id, bg, line, dir = 45) => {
    const p = el('pattern', { id, width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: `rotate(${dir})` }, defs);
    if (bg) el('rect', { width: 8, height: 8, fill: bg }, p);
    const l = el('line', { x1: 0, y1: 0, x2: 0, y2: 8, stroke: line, 'stroke-width': 3 }, p);
    patternEls.push({ p, l, kind: 'line' });
  };
  hatch('rm-vacant', VACANT.bg, VACANT.line);
  hatch('rm-locked', LOCKED.bg, LOCKED.line);
  hatch('rm-loc', '#efeadc', '#b9b29a');
  // party textures (Patterns setting): transparent overlays
  hatch('rm-tex-diag', null, '#ffffffb0', 45);
  hatch('rm-tex-horiz', null, '#ffffffb0', 0);
  hatch('rm-tex-vert', null, '#ffffffb0', 90);
  {
    const p = el('pattern', { id: 'rm-tex-cross', width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    const l1 = el('line', { x1: 0, y1: 0, x2: 0, y2: 8, stroke: '#ffffffb0', 'stroke-width': 2 }, p);
    const l2 = el('line', { x1: 0, y1: 0, x2: 8, y2: 0, stroke: '#ffffffb0', 'stroke-width': 2 }, p);
    patternEls.push({ p, l: l1, kind: 'line' }, { p, l: l2, kind: 'hline' });
    const q = el('pattern', { id: 'rm-tex-dots', width: 8, height: 8, patternUnits: 'userSpaceOnUse' }, defs);
    const c = el('circle', { cx: 4, cy: 4, r: 1.6, fill: '#ffffffc0' }, q);
    patternEls.push({ p: q, l: c, kind: 'dot' });
  }

  el('rect', { x: SHEET_VIEWBOX[0] - 4000, y: SHEET_VIEWBOX[1] - 4000, width: SHEET_VIEWBOX[2] + 8000, height: SHEET_VIEWBOX[3] + 8000, fill: T.water, 'data-bg': '1' }, svg);
  const paths = new Map(); // id -> [path elements]
  const byFrame = {}; // frame -> Map(id -> path)
  const frameGroups = {};
  const labelLayer = {};
  const hitLayer = {};
  const texLayer = {};
  const titleEls = [];
  const locEls = [];
  const order = ['national', ...insets];
  for (const name of order) {
    const f = geo.frames[name] || {};
    const g = el('g', { 'data-frame': name }, svg);
    frameGroups[name] = g;
    byFrame[name] = new Map();
    if (name !== 'national' && f.rect) {
      const [x0, y0, x1, y1] = f.rect;
      el('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, fill: T.water }, g);
    }
    if (geo.foreign[name]) el('path', { d: geo.foreign[name], fill: T.foreign, stroke: T.edge, 'stroke-width': 0.6, 'vector-effect': 'non-scaling-stroke' }, g);
    const rg = el('g', { 'stroke-linejoin': 'round' }, g);
    for (const ft of geo.features[name] || []) {
      const m = meta.get(ft.id) || {};
      const p = el('path', {
        d: ft.d, class: 'rm-r', 'data-id': ft.id, 'data-frame': name, stroke: INK, 'stroke-width': 0.6,
        'vector-effect': 'non-scaling-stroke', role: 'button', 'aria-label': m.name || ft.id, tabindex: -1,
        lang: m.lang === 'fr' ? 'fr' : null,
      }, rg);
      p._ft = ft;
      (paths.get(ft.id) || paths.set(ft.id, []).get(ft.id)).push(p);
      byFrame[name].set(ft.id, p);
    }
    texLayer[name] = el('g', { 'pointer-events': 'none' }, g);
    if (geo.prov?.[name]) el('path', { d: geo.prov[name], fill: 'none', stroke: '#000', 'stroke-width': 1.6, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round', 'pointer-events': 'none' }, g);
    hitLayer[name] = el('g', {}, g);
    for (const ft of geo.features[name] || []) {
      if (ft.lx == null) continue;
      const c = el('circle', { class: 'rm-hit', cx: ft.lx, cy: ft.ly, r: 8, 'data-id': ft.id, 'data-frame': name, 'aria-hidden': 'true' }, hitLayer[name]);
      c._ft = ft;
    }
    labelLayer[name] = el('g', { 'pointer-events': 'none', 'font-family': 'Inter,Helvetica,Arial,sans-serif', 'font-weight': 700, 'text-anchor': 'middle' }, g);
    if (name !== 'national' && f.rect) {
      const [x0, y0, x1, y1] = f.rect;
      el('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, fill: 'none', stroke: INK, 'stroke-width': 1.4, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }, g);
      const t = el('text', { 'font-family': 'Inter,Helvetica,Arial,sans-serif', 'font-weight': 800, fill: INK, 'paint-order': 'stroke', stroke: '#ffffffd0', 'pointer-events': 'none' }, g);
      t.textContent = (f.title || name).toUpperCase();
      const s = el('text', { 'font-family': 'Inter,Helvetica,Arial,sans-serif', fill: INK, 'paint-order': 'stroke', stroke: '#ffffffd0', 'pointer-events': 'none' }, g);
      s.textContent = 'Scale ' + (f.scale || '');
      titleEls.push({ t, s, x0, y0, w: x1 - x0 });
    }
  }
  // inset locator boxes on the national map: open the inset
  const locG = el('g', {}, frameGroups.national);
  for (const name of insets) {
    const L = geo.frames[name]?.locator;
    if (!L) continue;
    const n = (geo.features[name] || []).length;
    const poly = el('polygon', {
      points: L.map((p) => p.join(',')).join(' '), class: 'rm-loc', 'data-inset': name, fill: 'url(#rm-loc)', stroke: INK, 'stroke-width': 1.4,
      'vector-effect': 'non-scaling-stroke', role: 'button', tabindex: -1, 'aria-label': `${geo.frames[name].title}, ${n} ridings: open the inset`,
    }, locG);
    const cx = L.reduce((a, p) => a + p[0], 0) / L.length, cy = L.reduce((a, p) => a + p[1], 0) / L.length;
    poly._c = [cx, cy];
    const label = el('text', { 'font-family': 'Inter,Helvetica,Arial,sans-serif', 'font-weight': 700, fill: INK, 'paint-order': 'stroke', stroke: '#ffffffd0', 'pointer-events': 'none', 'text-anchor': 'middle' }, locG);
    label.textContent = geo.frames[name].title;
    locEls.push({ poly, label, name, cx, cy, L });
  }
  const overlay = el('g', { 'pointer-events': 'none' }, svg);
  const hi = el('path', { fill: 'none', stroke: GOLD, 'stroke-width': 3, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none', 'stroke-linejoin': 'round' }, svg);

  const tip = document.createElement('div');
  tip.className = 'rm-tip';
  tip.setAttribute('aria-hidden', 'true');
  root.appendChild(tip);
  const live = document.createElement('div');
  live.className = 'rm-sr';
  live.setAttribute('aria-live', 'polite');
  root.appendChild(live);
  const under = document.createElement('div');
  under.className = 'rm-under';
  root.appendChild(under);
  const legend = document.createElement('div');
  legend.className = 'rm-legend';
  stage.appendChild(legend);
  const keyBox = document.createElement('div');
  keyBox.className = 'rm-key';
  keyBox.hidden = true;
  under.appendChild(keyBox);
  const sheet = document.createElement('div');
  sheet.className = 'rm-sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-label', 'Riding');
  root.appendChild(sheet);

  const view = () => views[viewKey];
  const dataOf = (id) => view().data(id) || {};
  const narrow = () => root.clientWidth > 0 && root.clientWidth < 720;
  const frameTitle = (fr) => (fr.startsWith('prov:') ? PROV_NAMES[fr.slice(5)] : geo.frames[fr]?.title || fr);

  // ---------------------------------------------------------------- tooltip / sheet
  function tooltipHtml(id) {
    const d = dataOf(id);
    if (opts.tooltip) return opts.tooltip(id, d, meta.get(id));
    const m = meta.get(id) || {};
    const p = parties[d.party];
    const v = view();
    const lang = m.lang === 'fr' ? ' lang="fr"' : '';
    const lines = [`<b${lang}>${esc(m.name || id)}</b><span class="rm-dim">${esc(PROV_NAMES[m.province] || m.province || '')} · ${esc(id)}${m.atlasCode ? ' · map code ' + m.atlasCode : ''}</span>`];
    if (d.vacant) lines.push(`<div>Vacant seat${d.vacantSince ? ' since ' + esc(d.vacantSince) : ''}${d.vacancyCause ? ' (' + esc(d.vacancyCause) + ')' : ''}</div>`);
    else if (p) lines.push(`<div><span class="rm-chip" style="background:${p.colour}"></span>${esc(d.mp || '')} <span class="rm-dim">(${esc(p.short)})</span></div>`);
    if (!d.vacant && p) {
      const band = BANDS.find((b) => b[0] === marginBand(d.marginPct));
      lines.push(`<div class="rm-dim">${d.marginPct != null ? `Margin ${Number(d.marginPct).toFixed(1)} pts · ${band ? band[1] : ''}` : 'Margin n/a'}${d.elected ? ' · elected ' + esc(d.elected) : ''}</div>`);
    }
    if (v.kind === 'flips') lines.push(d.changed && parties[d.prevParty] ? `<div>Gain from ${esc(parties[d.prevParty].short)}</div>` : '<div class="rm-dim">Held</div>');
    if (d.byElection) lines.push(`<div style="color:${GOLD}">By-election ${esc(d.byElection.date || '')}${d.byElection.prevParty && d.byElection.prevParty !== d.byElection.winner ? ': gain from ' + esc(parties[d.byElection.prevParty]?.short || d.byElection.prevParty) : ': hold'}</div>`);
    if (v.kind === 'claim') {
      if (d.unavailable) lines.push(`<div class="rm-dim">Locked${d.lockReason ? ': ' + esc(d.lockReason) : ''}</div>`);
      else if (d.claimedBy === 'player') lines.push(`<div style="color:${GOLD}">Your riding</div>`);
      else lines.push(`<div style="color:${GOLD}">Available${d.mp ? ': ' + esc(d.mp) + ' would retire' : ''}</div>`);
    }
    if (v.real) lines.push('<div class="rm-dim">Real history, not an AllPol result</div>');
    return lines.join('');
  }
  function summary(id) {
    const m = meta.get(id) || {};
    const d = dataOf(id);
    const p = parties[d.party];
    const band = BANDS.find((b) => b[0] === marginBand(d.marginPct));
    return [m.name || id, PROV_NAMES[m.province], d.vacant ? 'vacant' : [d.mp, p?.name].filter(Boolean).join(', '),
      d.marginPct != null && !d.vacant ? `margin ${Number(d.marginPct).toFixed(1)} points, ${band ? band[1].toLowerCase() : ''}` : '',
      view().kind === 'claim' ? (d.unavailable ? 'locked' : d.claimedBy === 'player' ? 'your riding' : 'available') : ''].filter(Boolean).join('. ') + '.';
  }
  function showTip(id, clientX, clientY) {
    tip.innerHTML = tooltipHtml(id);
    tip.classList.add('on');
    const r = root.getBoundingClientRect();
    const sr = svg.getBoundingClientRect();
    let x = clientX - r.left + 14, y = clientY - r.top + 14;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    if (x + w > r.width) x = Math.max(4, clientX - r.left - w - 14);
    const bottom = Math.min(sr.bottom, (typeof innerHeight === 'number' ? innerHeight : sr.bottom)) - r.top;
    if (y + h > bottom) y = Math.max(4, clientY - r.top - h - 14);
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
  }
  function hideTip() { tip.classList.remove('on'); }
  let selected = null;
  function showSheet(id) {
    selected = id;
    sheet.innerHTML = `${tooltipHtml(id)}<div class="rm-sheet-row"><button type="button" class="rm-close">Close</button><button type="button" class="rm-go">Open riding page</button></div>`;
    sheet.classList.add('on');
    sheet.querySelector('.rm-go').onclick = () => { closeSheet(); select(id); };
    sheet.querySelector('.rm-close').onclick = closeSheet;
  }
  function closeSheet() { sheet.classList.remove('on'); selected = null; }

  function highlight(p) {
    if (!p) { hi.setAttribute('d', ''); return; }
    if (p.classList.contains('rm-loc')) { hi.setAttribute('d', 'M' + p.getAttribute('points').split(' ').join('L') + 'Z'); return; }
    const path = byFrame[p.dataset.frame]?.get(p.dataset.id) || p;
    hi.setAttribute('d', path.getAttribute('d'));
  }
  function hover(p, ev) {
    const id = p?.dataset.id;
    if (!p || (!id && !p.dataset.inset)) { hideTip(); highlight(null); opts.onHover?.(null); return; }
    highlight(p);
    if (p.dataset.inset) {
      tip.innerHTML = `<b>${esc(geo.frames[p.dataset.inset].title)}</b><span class="rm-dim">${(geo.features[p.dataset.inset] || []).length} ridings · click to open the inset</span>`;
      tip.classList.add('on');
      const b = ev || p.getBoundingClientRect();
      const r = root.getBoundingClientRect();
      tip.style.left = ((ev ? ev.clientX : b.left + b.width / 2) - r.left + 14) + 'px';
      tip.style.top = ((ev ? ev.clientY : b.top + b.height / 2) - r.top + 14) + 'px';
      return;
    }
    if (ev) showTip(id, ev.clientX, ev.clientY);
    else {
      const b = p.getBoundingClientRect();
      showTip(id, b.left + b.width / 2, b.top + b.height / 2);
    }
    opts.onHover?.(id, dataOf(id));
  }

  // ---------------------------------------------------------------- pointer
  const target = (ev) => ev.target.closest?.('.rm-r, .rm-hit, .rm-loc');
  const toUser = (cx, cy) => {
    const m = svg.getScreenCTM();
    if (!m) return null;
    const pt = svg.createSVGPoint();
    pt.x = cx; pt.y = cy;
    return pt.matrixTransform(m.inverse());
  };
  /** Nearest label point (or inset box) to a client position, within 12 CSS px. */
  function nearest(cx, cy) {
    const u = toUser(cx, cy);
    if (!u) return null;
    let best = null, bd = 12 / k;
    for (const name of visibleFrames()) {
      for (const [, p] of byFrame[name]) {
        const f = p._ft;
        if (f.lx == null) continue;
        const dd = Math.hypot(f.lx - u.x, f.ly - u.y);
        if (dd < bd) { bd = dd; best = p; }
      }
    }
    if (frame === 'national' || frame === 'sheet' || frame.startsWith('prov:')) {
      for (const L of locEls) { const dd = Math.hypot(L.cx - u.x, L.cy - u.y); if (dd < bd) { bd = dd; best = L.poly; } }
    }
    return best;
  }
  let lastPointer = 'mouse';
  let drag = null, suppressClick = false;
  svg.addEventListener('pointerdown', (ev) => {
    lastPointer = ev.pointerType || 'mouse';
    if (ev.pointerType === 'mouse' && ev.button === 0) drag = { x: ev.clientX, y: ev.clientY, vb: vb.slice(), moved: false };
  });
  svg.addEventListener('pointermove', (ev) => {
    if (drag && (ev.buttons & 1)) {
      const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 4 && zoomLevel() > 1.01) drag.moved = true;
      if (drag.moved) {
        setViewBox([drag.vb[0] - dx / k, drag.vb[1] - dy / k, drag.vb[2], drag.vb[3]], false);
        hideTip();
        return;
      }
    }
    if (ev.pointerType === 'touch') return;
    const p = target(ev);
    if (p) hover(p, ev); else hover(null);
  });
  svg.addEventListener('pointerup', () => { if (drag?.moved) { suppressClick = true; layout(); } drag = null; });
  svg.addEventListener('pointerleave', () => { if (lastPointer !== 'touch') hover(null); });
  svg.addEventListener('click', (ev) => {
    if (suppressClick) { suppressClick = false; return; }
    let p = target(ev);
    if (!p || (p.classList.contains('rm-r') && smallOnScreen(p))) p = nearest(ev.clientX, ev.clientY) || p;
    if (!p) { if (lastPointer === 'touch') closeSheet(); return; }
    if (p.dataset.inset) { setFrame(p.dataset.inset); return; }
    const id = p.dataset.id;
    if (frame === 'sheet' && p.dataset.frame !== 'national' && opts.zoomOnInsetClick) { setFrame(p.dataset.frame); return; }
    rove(primaryEl(id, p.dataset.frame), false);
    if (lastPointer === 'touch' && !opts.tapSelects) {
      hideTip();
      highlight(p);
      if (selected === id) { closeSheet(); select(id); } else showSheet(id);
      return;
    }
    select(id);
  });
  svg.addEventListener('dblclick', (ev) => {
    const p = target(ev);
    if (p && frame === 'sheet' && p.dataset.frame && p.dataset.frame !== 'national') setFrame(p.dataset.frame);
  });
  svg.addEventListener('wheel', (ev) => {
    if (!(ev.ctrlKey || ev.metaKey)) return;
    ev.preventDefault();
    const u = toUser(ev.clientX, ev.clientY);
    zoomBy(ev.deltaY < 0 ? 1.25 : 0.8, u);
  }, { passive: false });
  const smallOnScreen = (p) => {
    const b = p._ft?.bbox;
    return b && Math.max(b[2] - b[0], b[3] - b[1]) * k < 15;
  };

  // ---------------------------------------------------------------- keyboard: one tab stop, roving focus
  let roving = null;
  function focusables() {
    const out = [];
    for (const name of visibleFrames()) for (const [, p] of byFrame[name]) out.push(p);
    if (frame === 'national' || frame.startsWith('prov:') || (frame === 'sheet' && narrow())) out.push(...locEls.map((L) => L.poly));
    if (frame === 'sheet' && !narrow()) {
      // one stop per riding: the inset copy wins over the national one
      const seen = new Map();
      for (const p of out) {
        if (!p.dataset.id) continue;
        const prev = seen.get(p.dataset.id);
        if (!prev || prev.dataset.frame === 'national') seen.set(p.dataset.id, p);
      }
      return [...seen.values()];
    }
    return out;
  }
  function primaryEl(id, fr) {
    if (fr && byFrame[fr]?.get(id)) return byFrame[fr].get(id);
    const vis = visibleFrames();
    for (const n of vis) if (n !== 'national' && byFrame[n].get(id)) return byFrame[n].get(id);
    return byFrame.national.get(id) || paths.get(id)?.[0];
  }
  function rove(p, focus = true) {
    if (!p) return;
    if (roving && roving !== p) roving.setAttribute('tabindex', -1);
    roving = p;
    p.setAttribute('tabindex', 0);
    if (focus) p.focus({ preventScroll: true });
  }
  function resetRoving() {
    for (const ps of paths.values()) for (const p of ps) p.setAttribute('tabindex', -1);
    for (const L of locEls) L.poly.setAttribute('tabindex', -1);
    const list = focusables();
    const keep = roving && list.includes(roving) ? roving : list.slice().sort((a, b) => ((a._ft?.ly ?? a._c?.[1]) - (b._ft?.ly ?? b._c?.[1])) || ((a._ft?.lx ?? a._c?.[0]) - (b._ft?.lx ?? b._c?.[0])))[0];
    roving = null;
    rove(keep, false);
  }
  const pt = (p) => (p._ft ? [p._ft.lx, p._ft.ly] : p._c);
  function step(p, dir) {
    const [x, y] = pt(p);
    const want = { ArrowRight: 0, ArrowDown: Math.PI / 2, ArrowLeft: Math.PI, ArrowUp: -Math.PI / 2 }[dir];
    const nb = p.dataset.id ? geo.neighbours?.[p.dataset.frame]?.get(p.dataset.id) : null;
    let best = null, bs = Infinity;
    for (const q of focusables()) {
      if (q === p) continue;
      const [qx, qy] = pt(q);
      if (qx == null) continue;
      const dx = qx - x, dy = qy - y;
      const dist = Math.hypot(dx, dy);
      if (!dist) continue;
      let da = Math.abs(Math.atan2(dy, dx) - want);
      if (da > Math.PI) da = 2 * Math.PI - da;
      if (da > 1.3) continue;
      const s = dist * (1 + 2 * (1 - Math.cos(da))) * (nb?.has(q.dataset.id) && q.dataset.frame === p.dataset.frame ? 0.45 : 1);
      if (s < bs) { bs = s; best = q; }
    }
    return best;
  }
  svg.addEventListener('keydown', (ev) => {
    const p = ev.target.closest?.('.rm-r, .rm-loc');
    if (ev.key === 'Escape') {
      hideTip();
      if (frame !== baseFrame()) { ev.preventDefault(); const back = roving?.dataset.id; setFrame(baseFrame()); if (back) focusRiding(back); }
      return;
    }
    if (!p) return;
    if (p.dataset.inset) {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); setFrame(p.dataset.inset); return; }
    } else if (ev.key === 'Enter') { ev.preventDefault(); select(p.dataset.id); return; }
    else if (ev.key === ' ') { ev.preventDefault(); hover(p); live.textContent = summary(p.dataset.id); return; }
    if (ev.key.startsWith('Arrow')) {
      ev.preventDefault();
      const q = step(p, ev.key);
      if (q) rove(q);
      return;
    }
    const list = focusables().filter((q) => q.dataset.id).sort((a, b) => (a.dataset.id < b.dataset.id ? -1 : 1));
    const i = list.indexOf(p);
    if (ev.key === 'PageDown' || ev.key === 'PageUp') { ev.preventDefault(); rove(list[(i + (ev.key === 'PageDown' ? 1 : list.length - 1)) % list.length]); return; }
    if ((ev.key === 'Home' || ev.key === 'End') && p.dataset.id) {
      ev.preventDefault();
      const prov = p.dataset.id.slice(0, 2);
      const same = list.filter((q) => q.dataset.id.startsWith(prov));
      rove(ev.key === 'Home' ? same[0] : same[same.length - 1]);
      return;
    }
    if ((ev.key === 'i' || ev.key === 'I') && p.dataset.id) {
      const ins = meta.get(p.dataset.id)?.inset;
      if (ins && frame !== ins) { ev.preventDefault(); const id = p.dataset.id; setFrame(ins); rove(byFrame[ins].get(id)); }
      return;
    }
    if (ev.key === '/') { ev.preventDefault(); findInput?.focus(); }
  });
  svg.addEventListener('focusin', (ev) => {
    const p = ev.target.closest?.('.rm-r, .rm-loc');
    if (!p) return;
    rove(p, false);
    hover(p);
    live.textContent = p.dataset.inset ? p.getAttribute('aria-label') : summary(p.dataset.id);
  });
  svg.addEventListener('focusout', () => hover(null));
  function select(id) {
    const d = dataOf(id);
    opts.onSelect?.(id, d);
  }

  // ---------------------------------------------------------------- find a riding
  const findInput = tools.querySelector('input');
  const findList = tools.querySelector('ul');
  let matches = [], active = -1;
  const norm = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function search(q) {
    const n = norm(q).trim();
    if (!n) return [];
    const out = [];
    for (const id of allIds) {
      const m = meta.get(id) || {};
      const d = dataOf(id);
      const hay = [m.name, m.short, ...(m.aliases || []), id].map(norm);
      const mp = norm(d.mp);
      const score = hay.some((h) => h.startsWith(n)) ? 0 : hay.some((h) => h.includes(n)) ? 1 : mp.includes(n) ? 2 : -1;
      if (score >= 0) out.push({ id, score, name: m.name || id, mp: d.mp });
    }
    return out.sort((a, b) => a.score - b.score || (a.name < b.name ? -1 : 1)).slice(0, 8);
  }
  function renderMatches() {
    findList.hidden = !matches.length;
    findInput.setAttribute('aria-expanded', String(!!matches.length));
    findList.innerHTML = matches.map((r, i) => `<li role="option" id="${uid}-o${i}" aria-selected="${i === active}" data-id="${r.id}">${esc(r.name)}<small>${esc(r.id)}${r.mp ? ' · ' + esc(r.mp) : ''}</small></li>`).join('');
    if (active >= 0) findInput.setAttribute('aria-activedescendant', `${uid}-o${active}`); else findInput.removeAttribute('aria-activedescendant');
  }
  findInput.addEventListener('input', () => { matches = search(findInput.value); active = matches.length ? 0 : -1; renderMatches(); });
  findInput.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); if (matches.length) { active = (active + (ev.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length; renderMatches(); } }
    else if (ev.key === 'Enter' && matches[active]) { ev.preventDefault(); choose(matches[active].id); }
    else if (ev.key === 'Escape') { matches = []; renderMatches(); }
  });
  findList.addEventListener('mousedown', (ev) => { const li = ev.target.closest('li'); if (li) { ev.preventDefault(); choose(li.dataset.id); } });
  findInput.addEventListener('blur', () => setTimeout(() => { matches = []; renderMatches(); }, 150));
  function choose(id) {
    matches = []; renderMatches();
    findInput.value = meta.get(id)?.name || id;
    focusRiding(id);
  }
  /** Show a riding: open its inset if the current frame does not draw it, then focus and announce it. */
  function focusRiding(id) {
    const vis = visibleFrames();
    if (!vis.some((n) => byFrame[n].get(id))) {
      const m = meta.get(id);
      setFrame(m?.inset && !(paths.get(id) || []).some((p) => p.dataset.frame === 'national') ? m.inset : m?.inset || baseFrame());
    }
    const p = primaryEl(id);
    if (!p) return;
    rove(p);
    live.textContent = summary(id);
  }
  tools.querySelector('select').addEventListener('change', (ev) => { if (ev.target.value) setFrame('prov:' + ev.target.value); ev.target.value = ''; });
  tools.querySelectorAll('button[data-z]').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.z === 'reset') setFrame(frame.startsWith('prov:') ? baseFrame() : frame);
    else zoomBy(b.dataset.z === 'in' ? 1.5 : 1 / 1.5);
  }));

  // ---------------------------------------------------------------- paint
  function paint() {
    const v = view();
    root.classList.toggle('rm-claim', v.kind === 'claim');
    for (const [id, ps] of paths) {
      const d = dataOf(id);
      const fill = fillFor(d, v, parties, T.paper);
      const m = meta.get(id) || {};
      const p0 = parties[d.party];
      const label = [m.name || id, d.vacant ? 'vacant' : p0?.name, d.vacant ? '' : d.mp,
        d.marginPct != null && !d.vacant ? `margin ${Number(d.marginPct).toFixed(1)} points` : '',
        v.kind === 'claim' ? (d.unavailable ? 'locked' : d.claimedBy === 'player' ? 'your riding' : 'available') : ''].filter(Boolean).join(', ');
      for (const p of ps) {
        p.setAttribute('fill', fill);
        p.setAttribute('aria-label', label);
        p._fill = fill;
        if (d.unavailable && v.kind === 'claim') p.setAttribute('data-locked', '1'); else p.removeAttribute('data-locked');
      }
    }
    // party textures
    for (const name of order) {
      texLayer[name].replaceChildren();
      if (!patterns) continue;
      for (const [id, p] of byFrame[name]) {
        const tex = TEXTURE[dataOf(id).party];
        if (tex && !/^url/.test(p._fill)) el('path', { d: p.getAttribute('d'), fill: `url(#rm-tex-${tex})` }, texLayer[name]);
      }
    }
    // locator boxes take the colour of the inset's leading party
    for (const L of locEls) {
      const c = countSeats((geo.features[L.name] || []).map((f) => f.id), dataOf);
      const top = Object.entries(c).filter(([q]) => q !== 'VACANT').sort((a, b) => b[1] - a[1])[0];
      L.poly.setAttribute('fill', top && parties[top[0]] ? mixOklab(parties[top[0]].colour, T.paper, 0.55) : 'url(#rm-loc)');
    }
    // overlays: by-election rings, flipped seats outlined, the player's claim, locks
    overlay.replaceChildren();
    const showBe = v.overlay === 'byelections' || v.kind === 'byelections';
    for (const [id, ps] of paths) {
      const d = dataOf(id);
      const ring = (showBe && d.byElection) || (v.kind === 'claim' && d.claimedBy === 'player');
      const flip = v.kind === 'flips' && d.changed;
      const lock = v.kind === 'claim' && d.unavailable;
      if (!ring && !flip && !lock) continue;
      for (const p of ps) {
        const f = p._ft;
        if (ring || flip) el('path', { d: p.getAttribute('d'), fill: 'none', stroke: ring ? GOLD : (parties[d.prevParty]?.colour || INK), 'stroke-width': ring ? 3 : 2, 'stroke-dasharray': ring && v.kind !== 'claim' ? '6 3' : null, 'vector-effect': 'non-scaling-stroke', 'data-ov': '1' }, overlay);
        if (f.lx == null) continue;
        if (ring) el('circle', { cx: f.lx, cy: f.ly, 'data-r': 6, 'data-span': Math.max(f.bbox[2] - f.bbox[0], f.bbox[3] - f.bbox[1]), fill: GOLD, stroke: INK, 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }, overlay);
        if (lock) {
          const g = el('g', { 'data-lock': '1', 'data-x': f.lx, 'data-y': f.ly }, overlay);
          el('rect', { x: -4, y: -1, width: 8, height: 6.5, rx: 1, fill: LOCKED.line }, g);
          el('path', { d: 'M-2.6 -1V-3a2.6 2.6 0 0 1 5.2 0V-1', fill: 'none', stroke: LOCKED.line, 'stroke-width': 1.5 }, g);
        }
      }
    }
    labels();
    renderLegend();
    const c = seatCounts();
    svg.setAttribute('aria-label', `${v.title}${v.subtitle ? ', ' + v.subtitle : ''}. Map of ${allIds.length} ridings. ` +
      Object.entries(c).filter(([q]) => q !== 'VACANT').sort((a, b) => b[1] - a[1]).map(([q, n]) => `${parties[q]?.name || q} ${n}`).join(', ') + (c.VACANT ? `, vacant ${c.VACANT}` : ''));
    scaleOverlay();
  }

  // ---------------------------------------------------------------- labels (sized for the screen, not the sheet)
  function visibleFrames() {
    if (frame === 'sheet') return narrow() ? ['national'] : order;
    if (frame === 'national' || frame.startsWith('prov:')) return ['national'];
    return [frame];
  }
  function labelText(id) {
    const m = meta.get(id) || {};
    return (m.short || m.name || id).split('—');
  }
  function labels() {
    const fs = 11 / k; // 11 CSS px
    const vis = new Set(visibleFrames());
    // inset locator boxes and their city names first (busiest insets first); other labels keep clear of them
    const locBoxes = [];
    const lf = 10 / k;
    const locShow = frame !== 'sheet' || narrow() || k >= 0.3;
    for (const L of [...locEls].sort((a, b) => (geo.features[b.name] || []).length - (geo.features[a.name] || []).length)) {
      const xs = L.L.map((q) => q[0]), ys = L.L.map((q) => q[1]);
      const y = Math.min(...ys) - 3 / k;
      const w2 = (L.label.textContent.length * lf * 0.62) / 2;
      const B = [L.cx - w2, y - lf, L.cx + w2, y + 1 / k];
      const clash = locBoxes.some((P) => B[0] < P[2] && B[2] > P[0] && B[1] < P[3] && B[3] > P[1]);
      locBoxes.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
      if (!clash) locBoxes.push(B);
      L.label.setAttribute('display', locShow && !clash ? 'inline' : 'none');
      L.label.setAttribute('font-size', lf); L.label.setAttribute('stroke-width', lf / 4);
      L.label.setAttribute('x', L.cx); L.label.setAttribute('y', y);
    }
    for (const [name, g] of Object.entries(labelLayer)) {
      g.replaceChildren();
      if (!vis.has(name) || k < 0.45) continue;
      const rect = geo.frames[name]?.rect;
      const placed = []; // label boxes already drawn, to avoid collisions (larger ridings label first)
      const boxOf = (lines, x, y) => {
        const w2 = (Math.max(...lines.map((q) => q.length)) * fs * 0.62) / 2, h2 = (lines.length * 1.15 * fs) / 2;
        return [x - w2, y - h2, x + w2, y + h2];
      };
      const hits = (B) => placed.some((P) => B[0] < P[2] && B[2] > P[0] && B[1] < P[3] && B[3] > P[1]);
      if (name === 'national') placed.push(...locBoxes);
      for (const [id, p] of [...byFrame[name]].sort((a, b) => b[1]._ft.area - a[1]._ft.area)) {
        const f = p._ft;
        if (f.lx == null) continue;
        const b = f.bbox;
        // clip the box to the frame, and skip slivers cut by the frame edge
        const bx0 = Math.max(b[0], rect?.[0] ?? -Infinity), by0 = Math.max(b[1], rect?.[1] ?? -Infinity);
        const bx1 = Math.min(b[2], rect?.[2] ?? Infinity), by1 = Math.min(b[3], rect?.[3] ?? Infinity);
        const w = (bx1 - bx0) * k, h = (by1 - by0) * k;
        if (w < 16 || h < 12) continue;
        if (name !== 'national' && rect && f.area < 0.015 * (rect[2] - rect[0]) * (rect[3] - rect[1]) && (b[0] < rect[0] || b[1] < rect[1] || b[2] > rect[2] || b[3] > rect[3])) continue;
        let lines = labelText(id);
        const longest = Math.max(...lines.map((s) => s.length));
        const fitsName = longest * 11 * 0.58 < w * 0.92 && lines.length * 13 < h * 0.85;
        const m = meta.get(id) || {};
        let x = f.lx, y = f.ly;
        if (rect) { x = Math.min(Math.max(x, rect[0] + 2 * fs), rect[2] - 2 * fs); y = Math.min(Math.max(y, rect[1] + 2 * fs), rect[3] - 2 * fs); }
        if (!fitsName || hits(boxOf(lines, x, y))) lines = [String(m.atlasCode ?? id)];
        if (hits(boxOf(lines, x, y))) continue; // the key list still names it
        placed.push(boxOf(lines, x, y));
        const col = labelColour(p._fill);
        const t = el('text', { x, y: y - ((lines.length - 1) * 1.15 * fs) / 2 + fs * 0.35, 'font-size': fs, fill: col, 'paint-order': 'stroke', stroke: col === '#ffffff' ? '#00000080' : '#ffffffb0', 'stroke-width': fs / 4, lang: m.lang === 'fr' ? 'fr' : null }, g);
        lines.forEach((s, i) => { const ts = el('tspan', { x, dy: i ? 1.15 * fs : 0 }, t); ts.textContent = s + (i < lines.length - 1 ? '–' : ''); });
      }
    }
    // inset titles and scales at screen size
    for (const T of titleEls) {
      const tf = Math.min(13 / k, T.w / 9), sf = 10 / k;
      T.t.setAttribute('x', T.x0 + 6 / k); T.t.setAttribute('y', T.y0 + 4 / k + tf);
      T.t.setAttribute('font-size', tf); T.t.setAttribute('stroke-width', tf / 5);
      T.s.setAttribute('x', T.x0 + 6 / k); T.s.setAttribute('y', T.y0 + 6 / k + tf + sf);
      T.s.setAttribute('font-size', sf); T.s.setAttribute('stroke-width', sf / 5);
      T.s.setAttribute('display', k < 0.5 ? 'none' : 'inline');
    }
    renderKey();
  }
  function scaleOverlay() {
    // patterns, rings, lock glyphs and hit targets keep a constant on-screen size
    for (const { p, l, kind } of patternEls) {
      const s = 6 / k;
      p.setAttribute('width', s); p.setAttribute('height', s);
      const r = p.querySelector('rect');
      if (r) { r.setAttribute('width', s); r.setAttribute('height', s); }
      if (kind === 'line') { l.setAttribute('y2', s); l.setAttribute('stroke-width', 2 / k); }
      else if (kind === 'hline') { l.setAttribute('x2', s); l.setAttribute('stroke-width', 1.5 / k); }
      else { l.setAttribute('cx', s / 2); l.setAttribute('cy', s / 2); l.setAttribute('r', 1.3 / k); }
    }
    // a dot marks rings on ridings too small to see; on larger ones the outline is enough and the label stays clear
    for (const c of overlay.querySelectorAll('circle[data-r]')) { c.setAttribute('r', +c.dataset.r / k); c.setAttribute('display', +c.dataset.span * k > 40 ? 'none' : 'inline'); }
    for (const g of overlay.querySelectorAll('g[data-lock]')) g.setAttribute('transform', `translate(${g.dataset.x} ${g.dataset.y}) scale(${1.4 / k})`);
    for (const g of Object.values(hitLayer)) {
      for (const c of g.children) {
        const b = c._ft.bbox;
        const small = Math.max(b[2] - b[0], b[3] - b[1]) * k < 15;
        c.setAttribute('r', 8 / k);
        c.setAttribute('display', small ? 'inline' : 'none');
      }
    }
  }

  // ---------------------------------------------------------------- legend
  function seatCounts(ids = allIds) {
    return countSeats(ids, (id) => dataOf(id));
  }
  const rowsOf = (counts) => Object.entries(counts).filter(([q]) => q !== 'VACANT').sort((a, b) => b[1] - a[1])
    .map(([q, n]) => ({ key: q, label: parties[q]?.name || q, short: parties[q]?.short || q, colour: parties[q]?.colour || NEUTRAL, n }));
  function legendModel(fr = frame) {
    const v = view();
    const counts = seatCounts();
    const inFrame = fr !== 'sheet' && fr !== 'national';
    const frameIds = inFrame ? (fr.startsWith('prov:') ? allIds.filter((id) => id.startsWith(fr.slice(5))) : (geo.features[fr] || []).map((f) => f.id)) : null;
    const fc = frameIds ? seatCounts(frameIds) : null;
    const model = {
      title: v.title, subtitle: v.subtitle, kind: v.kind || 'results', real: !!v.real, total: allIds.length,
      majority: Math.floor(allIds.length / 2) + 1, notes: v.notes || [],
      area: fc ? `${frameTitle(fr)}: ${rowsOf(fc).map((r) => `${r.short} ${r.n}`).join(' · ')}${fc.VACANT ? ' · vacant ' + fc.VACANT : ''}` : null,
      rows: rowsOf(counts), bar: [], extra: null, bands: null,
    };
    if (counts.VACANT) model.rows.push({ key: 'VACANT', label: 'Vacant', colour: VACANT.bg, n: counts.VACANT, pattern: VACANT });
    if (model.kind === 'results' || model.kind === 'byelections') model.bar = model.rows.map((r) => ({ colour: r.colour, n: r.n, pattern: r.pattern }));
    if (model.kind === 'results') {
      const lead = model.rows[0]?.colour || '#777777';
      model.bands = BANDS.map((b) => ({ label: b[1], range: b[2], colour: tintFor(lead, b[0]) }));
    }
    if (model.kind === 'flips') {
      const gained = {}, held = {}, before = {};
      for (const id of allIds) {
        const d = dataOf(id);
        if (!d.party) continue;
        if (d.changed) gained[d.party] = (gained[d.party] || 0) + 1; else held[d.party] = (held[d.party] || 0) + 1;
        if (d.prevParty) before[d.prevParty] = (before[d.prevParty] || 0) + 1;
      }
      const keys = [...new Set([...Object.keys(before), ...Object.keys(counts).filter((q) => q !== 'VACANT')])]
        .sort((a, b) => (counts[b] || 0) - (counts[a] || 0));
      model.rows = keys.map((q) => {
        const net = (counts[q] || 0) - (before[q] || 0);
        return { key: q, label: parties[q]?.name || q, short: parties[q]?.short || q, colour: parties[q]?.colour || NEUTRAL, faded: mixOklab(parties[q]?.colour || NEUTRAL, T.paper, 0.72), gained: gained[q] || 0, held: held[q] || 0, n: counts[q] || 0, net };
      });
      const changed = Object.values(gained).reduce((a, b) => a + b, 0);
      model.extra = changed ? `${changed} seats changed hands. Net: ` + model.rows.filter((r) => r.net).sort((a, b) => b.net - a.net).map((r) => `${r.short} ${r.net > 0 ? '+' : '−'}${Math.abs(r.net)}`).join(' · ') : 'No seat changed hands';
    }
    if (model.kind === 'claim') {
      let avail = 0, locked = 0, mine = null;
      for (const id of allIds) { const d = dataOf(id); if (d.unavailable) locked++; else if (d.claimedBy === 'player') mine = id; else avail++; }
      model.rows = [
        { key: 'avail', label: 'Available (sitting MP would retire)', colour: mixOklab(parties.PC.colour, T.paper, 0.45), n: avail },
        { key: 'locked', label: 'Locked (leaders, ministers, Speaker)', colour: LOCKED.bg, pattern: LOCKED, n: locked },
        { key: 'mine', label: 'Your riding', colour: GOLD, n: mine ? 1 : 0 },
      ];
      model.extra = mine ? `Your riding: ${meta.get(mine)?.name || mine}` : 'No riding claimed yet';
      model.claimHint = 'Fill: the 1979 winner\'s colour, faded';
    }
    if (model.kind === 'byelections' || v.overlay === 'byelections') {
      const bes = allIds.filter((id) => dataOf(id).byElection);
      if (bes.length) model.extra = `${bes.length} by-election${bes.length > 1 ? 's' : ''}: ${bes.map((id) => `${meta.get(id)?.name || id} (${dataOf(id).byElection.date})`).join(', ')}`;
    }
    return model;
  }
  function seatBarHtml(L) {
    if (!L.bar.length) return '';
    const tot = L.total;
    return `<div class="rm-seatbar" role="img" aria-label="Seat bar: ${L.majority} of ${tot} for a majority">${L.bar.map((s) => `<i style="width:${(100 * s.n) / tot}%;background:${s.pattern ? s.pattern.bg : s.colour}"></i>`).join('')}<b style="left:${(100 * L.majority) / tot}%"></b></div>` +
      `<div class="rm-seatcap"><span>0</span><span>${L.majority} for a majority</span><span>${tot}</span></div>`;
  }
  function renderLegend() {
    const L = legendModel();
    let body;
    if (L.kind === 'flips') {
      body = `<table><tr class="rm-dim"><td></td><td class="n2">Gained</td><td class="n2">Held</td><td class="n2">Net</td></tr>` +
        L.rows.map((r) => `<tr><td><span class="rm-chip" style="background:${r.colour};box-shadow:0 0 0 1px #000"></span><span class="rm-chip" style="background:${r.faded}"></span>${esc(r.short)}</td><td class="n">${r.gained}</td><td class="n2">${r.held}</td><td class="n2">${r.net > 0 ? '+' : r.net < 0 ? '−' : ''}${Math.abs(r.net)}</td></tr>`).join('') +
        `</table><div class="rm-sub" style="margin-top:6px">Full colour, outlined in the loser's colour: gained. Faded: held.</div>`;
    } else {
      body = `<table>${L.rows.map((r) => `<tr><td>${swatchSvg(r.colour, r.pattern)}${esc(r.label)}</td><td class="n">${r.n}</td></tr>`).join('')}` +
        (L.kind === 'claim' ? '' : `<tr class="rm-total"><td>Total ${L.total} seats</td><td></td></tr>`) + '</table>' + seatBarHtml(L);
    }
    legend.innerHTML = `<h4>${esc(L.title)}</h4><div class="rm-sub">${esc(L.subtitle || '')}</div>` +
      (L.area ? `<div class="rm-area">${esc(L.area)}</div><div class="rm-dim" style="margin-bottom:4px">Canada</div>` : '') + body +
      (L.extra ? `<div class="rm-sub" style="margin-top:6px">${esc(L.extra)}</div>` : '') +
      (L.claimHint ? `<div class="rm-sub">${esc(L.claimHint)}</div>` : '') +
      L.notes.map((n) => `<div class="rm-sub">${esc(n)}</div>`).join('') +
      (L.bands ? `<div class="rm-bands" aria-label="Tint by margin">${L.bands.map((b) => `<span><i style="background:${b.colour}"></i>${b.label}<br>${b.range}</span>`).join('')}</div>` : '') +
      (L.real ? '<div class="rm-sub" style="color:#f6d27a">Real history, not an AllPol result.</div>' : '');
  }
  function keyModel(fr = frame) {
    if (!geo.features[fr] || fr === 'national') return null;
    return geo.features[fr].map((f) => {
      const m = meta.get(f.id) || {};
      return { id: f.id, code: m.atlasCode, prov: m.province, name: m.name || f.id, lang: m.lang, colour: byFrame[fr].get(f.id)?._fill };
    }).sort((a, b) => (a.prov < b.prov ? -1 : a.prov > b.prov ? 1 : a.code - b.code));
  }
  function renderKey() {
    const K = keyModel();
    keyBox.hidden = !K;
    if (!K) return;
    const provs = new Set(K.map((r) => r.prov));
    keyBox.innerHTML = `<h5>${esc(geo.frames[frame].title)}: map codes</h5><ol>${K.map((r) => `<li data-id="${r.id}"><b>${provs.size > 1 ? r.prov + ' ' : ''}${r.code}</b><span class="rm-chip" style="background:${/^#/.test(r.colour) ? r.colour : NEUTRAL}"></span><span${r.lang === 'fr' ? ' lang="fr"' : ''}>${esc(r.name)}</span></li>`).join('')}</ol>`;
  }
  keyBox.addEventListener('click', (ev) => { const li = ev.target.closest('li[data-id]'); if (li) focusRiding(li.dataset.id); });

  // ---------------------------------------------------------------- frames, zoom and layout
  function baseFrame() { return narrow() ? 'national' : 'sheet'; }
  function frameBox(name) {
    if (name === 'sheet') return SHEET_VIEWBOX.slice();
    if (name === 'national' || name.startsWith('prov:')) {
      const prov = name.startsWith('prov:') ? name.slice(5) : null;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const f of geo.features.national || []) {
        if (prov && meta.get(f.id)?.province !== prov) continue;
        x0 = Math.min(x0, f.bbox[0]); y0 = Math.min(y0, f.bbox[1]); x1 = Math.max(x1, f.bbox[2]); y1 = Math.max(y1, f.bbox[3]);
      }
      if (!Number.isFinite(x0)) return SHEET_VIEWBOX.slice();
      const p = Math.max(12, (x1 - x0) * 0.03);
      return [x0 - p, y0 - p, x1 - x0 + 2 * p, y1 - y0 + 2 * p];
    }
    const r = geo.frames[name]?.rect;
    if (!r) return SHEET_VIEWBOX.slice();
    const pad = 6;
    return [r[0] - pad, r[1] - pad, r[2] - r[0] + 2 * pad, r[3] - r[1] + 2 * pad];
  }
  let base = frameBox(frame);
  const zoomLevel = () => base[2] / vb[2];
  function setViewBox(box, relayout = true) {
    vb = box.map((v) => Math.round(v * 100) / 100);
    svg.setAttribute('viewBox', vb.join(' '));
    if (relayout) layout();
  }
  function zoomBy(f, at) {
    const z = Math.min(8, Math.max(1, zoomLevel() * f));
    const w = base[2] / z, h = base[3] / z;
    const cx = at ? at.x : vb[0] + vb[2] / 2, cy = at ? at.y : vb[1] + vb[3] / 2;
    const fx = at ? (cx - vb[0]) / vb[2] : 0.5, fy = at ? (cy - vb[1]) / vb[3] : 0.5;
    let x = cx - w * fx, y = cy - h * fy;
    if (z <= 1.001) { x = base[0]; y = base[1]; }
    setViewBox([x, y, w, h]);
  }
  let anim = 0;
  function setFrame(name, { animate = true } = {}) {
    if (name === 'sheet' && narrow()) name = 'national';
    frame = name;
    const show = visibleFrames();
    for (const [n, g] of Object.entries(frameGroups)) g.setAttribute('display', show.includes(n) || (n !== 'national' && name === n) ? 'inline' : 'none');
    if (name !== 'sheet' && name !== 'national' && !name.startsWith('prov:')) frameGroups.national.setAttribute('display', 'none');
    base = frameBox(name);
    const to = base.slice();
    const from = vb.slice();
    cancelAnimationFrame(anim);
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animate || reduce) setViewBox(to, false);
    else {
      const t0 = performance.now();
      const stepA = (t) => {
        const q = Math.min(1, (t - t0) / 350), e = 1 - Math.pow(1 - q, 3);
        setViewBox(from.map((v, i) => v + (to[i] - v) * e), q === 1);
        if (q < 1) anim = requestAnimationFrame(stepA);
      };
      anim = requestAnimationFrame(stepA);
    }
    hideTip();
    highlight(null);
    resetRoving();
    layout();
    opts.onFrame?.(name);
  }

  let lastW = 0;
  function layout() {
    const w = svg.clientWidth || root.clientWidth;
    const h = svg.clientHeight || w;
    if (w) k = Math.min(w / vb[2], h / vb[3]);
    root.classList.toggle('rm-wide', root.clientWidth >= 720 && frame === 'sheet');
    if (lastW && (lastW < 720) !== (root.clientWidth < 720) && (frame === 'sheet' || frame === 'national')) { lastW = root.clientWidth; setFrame(baseFrame(), { animate: false }); return; }
    lastW = root.clientWidth;
    labels();
    scaleOverlay();
  }
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => layout()) : null;
  ro?.observe(root);

  // ---------------------------------------------------------------- PNG export
  const EXPORT_SIZES = { sheet: [2400, 1600], map: [1600, 1200], inset: [1200, 1200] };
  let fontCss = null;
  async function embeddedFonts() {
    if (fontCss != null) return fontCss;
    fontCss = '';
    try {
      const links = [...document.querySelectorAll('link[rel=stylesheet][href*="fonts.googleapis.com"]')];
      for (const l of links) {
        let css = await (await fetch(l.href)).text();
        // latin subsets only (the map draws Latin text), as data URIs so the serialised SVG is self-contained
        const blocks = css.split('@font-face').filter((b) => /U\+0000-00FF/.test(b));
        for (const b of blocks) {
          const url = b.match(/url\(([^)]+)\)/)?.[1];
          if (!url) continue;
          const buf = await (await fetch(url)).arrayBuffer();
          let bin = '';
          const u8 = new Uint8Array(buf);
          for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
          fontCss += '@font-face' + b.replace(url, `data:font/woff2;base64,${btoa(bin)}`);
        }
      }
    } catch { /* offline: fall back to system fonts */ }
    return fontCss;
  }
  async function toPNGBlob({ size, scale = 1, frame: fr = frame, title, asOf = opts.asOf } = {}) {
    const v = view();
    const box = fr === frame ? vb.slice() : frameBox(fr);
    const kind = size || (fr === 'sheet' ? 'sheet' : fr === 'national' || fr.startsWith('prov:') ? 'map' : 'inset');
    const [W0, H0] = EXPORT_SIZES[kind] || EXPORT_SIZES.map;
    const W = W0 * scale, H = H0 * scale, s = scale;
    const L = legendModel(fr);
    const K = keyModel(fr);
    const pad = 28 * s, headH = 104 * s, footH = 44 * s;
    // legend in a column beside the map, or below it when the map is wide (the larger map wins)
    const colW0 = (K ? 520 : 420) * s, belowH = (K ? 420 : 330) * s;
    const kCol = Math.min((W - colW0 - pad * 3) / box[2], (H - headH - footH) / box[3]);
    const kStack = Math.min((W - pad * 2) / box[2], (H - headH - footH - belowH - pad) / box[3]);
    const stacked = kStack > kCol * 1.15;
    const colW = stacked ? (W - pad * 3) / 2 : colW0;
    const mapW = stacked ? W - pad * 2 : W - colW - pad * 3, mapH = stacked ? H - headH - footH - belowH - pad : H - headH - footH;
    const kx = stacked ? kStack : kCol;
    const dw = box[2] * kx, dh = box[3] * kx;
    // the clone carries screen-sized text and patterns for the export scale
    const kSaved = k;
    k = kx;
    labels(); scaleOverlay();
    const clone = svg.cloneNode(true);
    k = kSaved;
    labels(); scaleOverlay();
    clone.setAttribute('xmlns', SVGNS);
    clone.setAttribute('viewBox', box.join(' '));
    clone.setAttribute('width', dw);
    clone.setAttribute('height', dh);
    clone.removeAttribute('style');
    clone.querySelectorAll('[tabindex]').forEach((n) => n.removeAttribute('tabindex'));
    clone.querySelectorAll('.rm-hit').forEach((n) => n.remove());
    clone.lastChild.setAttribute('d', ''); // hover highlight
    const fc = await embeddedFonts();
    if (fc) { const st = document.createElementNS(SVGNS, 'style'); st.textContent = fc; clone.insertBefore(st, clone.firstChild); }
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
    const img = new Image();
    await new Promise((ok, bad) => { img.onload = ok; img.onerror = bad; img.src = url; });
    URL.revokeObjectURL(url);
    if (document.fonts?.ready) await document.fonts.ready;

    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#12151c';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#ece6d8';
    g.font = `900 ${40 * s}px 'Playfair Display', Georgia, serif`;
    const inset = fr !== 'sheet' && fr !== 'national';
    g.fillText((title || L.title) + (inset ? ` — ${frameTitle(fr)}` : ''), pad, 56 * s, W - 2 * pad - 140 * s);
    g.fillStyle = '#9aa3b2';
    g.font = `400 ${21 * s}px Inter, system-ui, sans-serif`;
    const sub = [L.subtitle, asOf && v.game && !(L.subtitle || '').includes(asOf) ? `As of ${asOf}` : null,
      inset && geo.frames[fr]?.scale ? `Scale ${geo.frames[fr].scale}` : null].filter(Boolean).join(' · ');
    g.fillText(sub, pad, 88 * s, W - 2 * pad);
    g.fillStyle = GOLD;
    g.font = `800 ${20 * s}px Inter, system-ui, sans-serif`;
    g.textAlign = 'right';
    g.fillText('ALLPOL', W - pad, 56 * s);
    g.textAlign = 'left';
    g.fillStyle = WATER;
    g.fillRect(pad, headH, mapW, mapH);
    g.drawImage(img, pad + (mapW - dw) / 2, headH + (mapH - dh) / 2, dw, dh);

    // legend column (beside the map, or below it on the left with the key on the right)
    const lx = stacked ? pad : pad * 2 + mapW;
    let y = stacked ? headH + mapH + pad : headH + 8 * s;
    const y0 = y;
    const text = (t, x, yy, font, colour, max) => { g.font = font; g.fillStyle = colour; g.fillText(t, x, yy, max); };
    const swatch = (x, yy, colour, pattern, outline) => {
      if (pattern) {
        const pc = document.createElement('canvas'); pc.width = pc.height = 8 * s;
        const pg = pc.getContext('2d'); pg.fillStyle = pattern.bg; pg.fillRect(0, 0, 8 * s, 8 * s);
        pg.strokeStyle = pattern.line; pg.lineWidth = 2 * s; pg.beginPath(); pg.moveTo(0, 8 * s); pg.lineTo(8 * s, 0); pg.stroke();
        g.fillStyle = g.createPattern(pc, 'repeat');
      } else g.fillStyle = colour;
      g.fillRect(x, yy - 16 * s, 18 * s, 18 * s);
      if (outline) { g.strokeStyle = '#000'; g.lineWidth = 2 * s; g.strokeRect(x, yy - 16 * s, 18 * s, 18 * s); }
    };
    const f = (w, px) => `${w} ${px * s}px Inter, system-ui, sans-serif`;
    if (L.area) { text(L.area, lx, y + 14 * s, f(700, 18), '#ece6d8', colW); y += 34 * s; text('Canada', lx, y, f(600, 15), '#9aa3b2'); y += 10 * s; }
    y += 18 * s;
    if (L.kind === 'flips') {
      text('Gained', lx + colW - 190 * s, y, f(600, 15), '#9aa3b2'); text('Held', lx + colW - 100 * s, y, f(600, 15), '#9aa3b2'); text('Net', lx + colW - 40 * s, y, f(600, 15), '#9aa3b2');
      y += 28 * s;
      for (const r of L.rows) {
        swatch(lx, y, r.colour, null, true); swatch(lx + 24 * s, y, r.faded);
        text(r.short, lx + 52 * s, y, f(600, 19), '#ece6d8');
        text(String(r.gained), lx + colW - 190 * s, y, f(700, 19), '#ece6d8');
        text(String(r.held), lx + colW - 100 * s, y, f(400, 19), '#9aa3b2');
        text(`${r.net > 0 ? '+' : r.net < 0 ? '−' : ''}${Math.abs(r.net)}`, lx + colW - 40 * s, y, f(400, 19), '#9aa3b2');
        y += 30 * s;
      }
      y += 6 * s;
      for (const ln of wrap(g, 'Full colour, outlined in the loser\'s colour: gained. Faded: held.', colW, f(400, 15))) { text(ln, lx, y, f(400, 15), '#9aa3b2'); y += 20 * s; }
    } else {
      for (const r of L.rows) {
        swatch(lx, y, r.colour, r.pattern);
        text(r.label, lx + 28 * s, y, f(600, 19), '#ece6d8', colW - 90 * s);
        g.textAlign = 'right'; text(String(r.n), lx + colW, y, f(700, 19), '#ece6d8'); g.textAlign = 'left';
        y += 30 * s;
      }
      if (L.kind !== 'claim') { text(`Total ${L.total} seats`, lx, y, f(400, 16), '#9aa3b2'); y += 14 * s; }
      if (L.bar.length) {
        let x = lx;
        for (const b of L.bar) { g.fillStyle = b.pattern ? b.pattern.bg : b.colour; const w = (colW * b.n) / L.total; g.fillRect(x, y, w, 14 * s); x += w; }
        g.fillStyle = '#ece6d8'; g.fillRect(lx + (colW * L.majority) / L.total - s, y - 4 * s, 2 * s, 22 * s);
        y += 36 * s; text(`${L.majority} of ${L.total} for a majority`, lx, y, f(400, 15), '#9aa3b2'); y += 10 * s;
      }
    }
    if (L.bands) {
      y += 26 * s;
      const bw = colW / L.bands.length;
      L.bands.forEach((b, i) => { g.fillStyle = b.colour; g.fillRect(lx + i * bw, y, bw - 4 * s, 12 * s); text(`${b.label} ${b.range}`, lx + i * bw, y + 32 * s, f(400, 13), '#9aa3b2', bw - 4 * s); });
      y += 44 * s;
    }
    if (L.extra) { y += 26 * s; for (const ln of wrap(g, L.extra, colW, f(400, 16))) { text(ln, lx, y, f(400, 16), GOLD); y += 22 * s; } }
    if (L.claimHint) { y += 4 * s; text(L.claimHint, lx, y, f(400, 15), '#9aa3b2', colW); y += 20 * s; }
    if (K) {
      const klx = stacked ? pad * 2 + colW : lx;
      if (stacked) y = y0 - 10 * s; else y += 24 * s;
      text('Map codes', klx, y, f(600, 15), '#9aa3b2');
      y += 8 * s;
      const provs = new Set(K.map((r) => r.prov));
      const cols = 2, cw = colW / cols, rowH = 22 * s;
      const rows = Math.ceil(K.length / cols);
      const fsz = Math.max(11, Math.min(15, Math.floor((H - footH - y - 10 * s) / rows / s) - 6));
      K.forEach((r, i) => {
        const x = klx + Math.floor(i / rows) * cw, yy = y + ((i % rows) + 1) * Math.min(rowH, (fsz + 6) * s);
        g.fillStyle = /^#/.test(r.colour) ? r.colour : NEUTRAL; g.fillRect(x, yy - (fsz - 2) * s, (fsz - 3) * s, (fsz - 3) * s);
        text(`${provs.size > 1 ? r.prov + ' ' : ''}${r.code}  ${r.name}`, x + (fsz + 3) * s, yy, f(500, fsz), '#ece6d8', cw - (fsz + 8) * s);
      });
    }
    g.fillStyle = '#9aa3b2';
    g.font = f(400, 15);
    const note = v.real ? 'Real history, not an AllPol result.' : v.game ? 'AllPol game record, not a real election result.' : '';
    g.fillText(`${note ? note + ' ' : ''}${attribution}`, pad, H - 16 * s, W - 2 * pad);
    return new Promise((ok) => c.toBlob(ok, 'image/png'));
  }
  function wrap(g, t, w, font) {
    g.font = font;
    const out = [];
    let line = '';
    for (const word of t.split(' ')) {
      const tryL = line ? line + ' ' + word : word;
      if (g.measureText(tryL).width > w && line) { out.push(line); line = word; } else line = tryL;
    }
    if (line) out.push(line);
    return out.slice(0, 6);
  }

  async function exportPNG(o = {}) {
    const blob = await toPNGBlob(o);
    const a = document.createElement('a');
    a.download = o.filename || exportFilename(viewKey, o.asOf || opts.asOf, o.frame || frame, geo.frames);
    a.href = URL.createObjectURL(blob);
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return blob;
  }

  lastW = root.clientWidth;
  setFrame(frame, { animate: false });
  paint();
  layout();

  return {
    el: root,
    svg,
    get view() { return viewKey; },
    get frame() { return frame; },
    get views() { return views; },
    setView(key) { if (!views[key]) throw new Error('unknown view ' + key); viewKey = key; paint(); opts.onView?.(key); },
    setViews(v, key) { Object.keys(views).forEach((q) => delete views[q]); Object.assign(views, v); viewKey = views[key] ? key : views[viewKey] ? viewKey : Object.keys(views)[0]; paint(); },
    setFrame(name, o) { setFrame(name, o); },
    setPatterns(on) { patterns = !!on; paint(); },
    focusRiding,
    announce(text) { live.textContent = text; },
    refresh: paint,
    seatCounts,
    legendModel,
    keyModel,
    toPNGBlob,
    exportPNG,
    destroy() { ro?.disconnect(); root.remove(); },
  };
}

/**
 * The accessible table view (MAP-DESIGN §12): the same data as the map, sortable, rows link to riding pages.
 * opts: ridings (crosswalk rows), views, view (key), parties, onSelect(id).
 */
export function createRidingTable(container, opts) {
  const parties = { ...DEFAULT_PARTIES, ...(opts.parties || {}) };
  const wrapEl = document.createElement('div');
  wrapEl.className = 'rm-table';
  container.appendChild(wrapEl);
  let viewKey = opts.view;
  let sortKey = 'id', dir = 1;
  const cols = [['id', 'Riding'], ['province', 'Province'], ['mp', 'MP'], ['party', 'Party'], ['margin', 'Margin'], ['flags', 'Notes']];
  function rows() {
    const v = opts.views[viewKey];
    return opts.ridings.map((m) => {
      const d = v.data(m.id) || {};
      return { id: m.id, name: m.name, lang: m.lang, province: PROV_NAMES[m.province] || m.province, mp: d.vacant ? '' : d.mp || '', party: d.vacant ? 'Vacant' : parties[d.party]?.name || d.party || '',
        margin: d.vacant ? null : d.marginPct ?? null,
        flags: [d.byElection ? `By-election ${d.byElection.date}` : '', d.changed ? `Gain from ${parties[d.prevParty]?.short || d.prevParty}` : '', d.unavailable ? 'Locked' : '', d.claimedBy === 'player' ? 'Your riding' : ''].filter(Boolean).join('; ') };
    });
  }
  function render() {
    const rs = rows().sort((a, b) => {
      const A = sortKey === 'id' ? a.name : a[sortKey], B = sortKey === 'id' ? b.name : b[sortKey];
      if (A == null) return 1; if (B == null) return -1;
      return (A < B ? -1 : A > B ? 1 : 0) * dir;
    });
    wrapEl.innerHTML = `<table><caption>${esc(opts.views[viewKey].title)}${opts.views[viewKey].subtitle ? ' · ' + esc(opts.views[viewKey].subtitle) : ''}</caption><thead><tr>${cols.map(([c, l]) => `<th scope="col" aria-sort="${sortKey === c ? (dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" data-k="${c}">${l}</button></th>`).join('')}</tr></thead><tbody>` +
      rs.map((r) => `<tr><th scope="row"><a href="#/riding/${r.id}" data-id="${r.id}"${r.lang === 'fr' ? ' lang="fr"' : ''}>${esc(r.name)}</a> <small>${r.id}</small></th><td>${esc(r.province)}</td><td>${esc(r.mp)}</td><td>${esc(r.party)}</td><td>${r.margin == null ? '' : r.margin.toFixed(1)}</td><td>${esc(r.flags)}</td></tr>`).join('') + '</tbody></table>';
  }
  wrapEl.addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-k]');
    if (b) { dir = sortKey === b.dataset.k ? -dir : 1; sortKey = b.dataset.k; render(); wrapEl.querySelector(`button[data-k="${sortKey}"]`)?.focus(); return; }
    const a = ev.target.closest('a[data-id]');
    if (a && opts.onSelect) { ev.preventDefault(); opts.onSelect(a.dataset.id); }
  });
  render();
  return { el: wrapEl, setView(k) { viewKey = k; render(); }, refresh: render, destroy() { wrapEl.remove(); } };
}
