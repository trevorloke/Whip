// AllPol riding map: renders the 1976 Representation Order (282 ridings) as inline SVG in the layout of the
// Atlas of Canada sheet MCR 4020 (national map plus 20 urban insets). Dependency-free ES module; runs in the
// browser (rendering, export) and in Node (decode, colours, views, seat counts) for tests.
//
// Colour always comes from data: the caller passes views whose data(id) returns {party, marginPct, ...}; a new
// election, a by-election or a claim repaints the map with refresh(), and nobody edits geometry.
//
//   import { loadRidingMap, createRidingMap, standardViews, DEFAULT_PARTIES } from './map.js';
//   const geo = await loadRidingMap('./ridings-1976ro.topo.json');
//   const map = createRidingMap(el, { geo, ridings: meta, parties, views: standardViews(...), view: 'current',
//                                     onSelect: (id) => ..., title: 'Standings in the House of Commons' });
//   map.setView('flips'); map.setFrame('toronto'); await map.exportPNG();

export const SHEET_VIEWBOX = [2390, 180, 4445, 4990]; // the map area of MCR 4020, in sheet pixels

export const DEFAULT_PARTIES = {
  PC: { name: 'Progressive Conservative', short: 'PC', colour: '#2a5caa' },
  LIB: { name: 'Liberal', short: 'Lib', colour: '#c8323c' },
  NDP: { name: 'New Democratic Party', short: 'NDP', colour: '#e8832a' },
  SC: { name: 'Social Credit', short: 'SC', colour: '#3f9a55' },
  OTH: { name: 'Other', short: 'Oth', colour: '#8a8f6a' },
  IND: { name: 'Independent', short: 'Ind', colour: '#7d7d86' },
};

const PAPER = '#f3ecd9';
const WATER = '#dde6e4';
const FOREIGN = '#d8d2bd';
const NEUTRAL = '#cfc9b8';
const INK = '#1d1a14';
const GOLD = '#e3b54a';
const SVGNS = 'http://www.w3.org/2000/svg';

// ---------------------------------------------------------------- geometry

/** Decode the TopoJSON written by tools/map/build-map.mjs into SVG path data per frame. */
export function decodeTopology(topo) {
  const { scale, translate } = topo.transform || { scale: [1, 1], translate: [0, 0] };
  const arcs = topo.arcs.map((arc) => {
    let x = 0, y = 0;
    return arc.map(([dx, dy]) => [((x += dx) * scale[0] + translate[0]), ((y += dy) * scale[1] + translate[1])]);
  });
  const fmt = (v) => (Math.round(v * 2) / 2).toString();
  const ring = (ids) => {
    const pts = [];
    ids.forEach((i, k) => {
      const a = i >= 0 ? arcs[i] : arcs[~i].slice().reverse();
      for (let j = k === 0 ? 0 : 1; j < a.length; j++) pts.push(a[j]);
    });
    if (pts.length < 3) return '';
    return 'M' + pts.map((p) => fmt(p[0]) + ' ' + fmt(p[1])).join('L') + 'Z';
  };
  const pathOf = (g) => {
    if (g.type === 'Polygon') return g.arcs.map(ring).join('');
    if (g.type === 'MultiPolygon') return g.arcs.map((p) => p.map(ring).join('')).join('');
    return '';
  };
  const frames = topo.meta?.frames || {};
  const features = {};
  const foreign = {};
  for (const [name, obj] of Object.entries(topo.objects)) {
    if (name.endsWith('_foreign')) {
      foreign[name.slice(0, -8)] = obj.geometries.map(pathOf).join('');
      continue;
    }
    features[name] = obj.geometries.map((g) => ({ id: g.id, d: pathOf(g), lx: g.properties?.lx, ly: g.properties?.ly }));
  }
  return { frames, features, foreign, meta: topo.meta || {} };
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
/** Mix colour a toward b by t (0 = a, 1 = b). */
export function mix(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  return rgbHex(A.map((v, i) => v + (B[i] - v) * t));
}

/** Margin bands used everywhere in AllPol (data/ridings-1979.json uses the same cut-offs). */
export function marginBand(marginPct) {
  if (marginPct == null || Number.isNaN(marginPct)) return null;
  if (marginPct >= 20) return 'safe';
  if (marginPct >= 10) return 'likely';
  if (marginPct >= 5) return 'lean';
  return 'tossup';
}
export const BANDS = [
  ['safe', 'Safe', '20+', 0],
  ['likely', 'Likely', '10–20', 0.22],
  ['lean', 'Lean', '5–10', 0.42],
  ['tossup', 'Toss-up', 'under 5', 0.6],
];
const BAND_TINT = Object.fromEntries(BANDS.map((b) => [b[0], b[3]]));
/** A party colour lightened for a marginal seat: safe seats are full strength. */
export function tintFor(colour, band) {
  return mix(colour, '#ffffff', BAND_TINT[band] ?? 0);
}

// ---------------------------------------------------------------- views and counts

/**
 * The standard views, built from data/ridings-1979.json records and the game state.
 *   ridings: the ridings-1979 records; ids: Map(name -> id) or crosswalk rows
 *   state: { seats: {id: {party, mp, marginPct, vacant}}, byElections: [{id, date, winner, winnerName, prevParty}],
 *            claims: {id: 'player'|name}, unavailable: [id], date }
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
    return r && { party: r.winner1979, mp: r.winner1979Name, marginPct: r.margin1979Pct, second: r.secondPlace1979 };
  };
  const r80 = (id) => {
    const r = rec[id]?.result1980;
    return r && { party: r.winner, mp: r.winnerName, marginPct: r.marginPct, second: r.secondPlace };
  };
  const current = (id) => {
    const s = state.seats?.[id];
    const last = (be[id] || []).slice(-1)[0];
    const base = r79(id);
    if (s) return { ...base, ...s };
    if (last) return { ...base, party: last.winner, mp: last.winnerName, marginPct: last.marginPct ?? null };
    return base;
  };
  return {
    current: {
      title: 'Standings in the House of Commons',
      subtitle: state.date ? `As of ${state.date}` : 'As of the general election, 22 May 1979',
      data: (id) => ({ ...current(id), byElection: (be[id] || []).slice(-1)[0] || null }),
      overlay: 'byelections',
    },
    result1979: { title: 'Results of the 31st federal election', subtitle: '22 May 1979', data: r79 },
    result1980: {
      title: 'Results of the 32nd federal election',
      subtitle: state.real1980 === false ? '18 February 1980' : '18 February 1980 (real history)',
      data: r80,
    },
    flips: {
      title: 'Seats that changed hands',
      subtitle: '22 May 1979 → 18 February 1980',
      kind: 'flips',
      data: (id) => {
        const a = r79(id), b = r80(id);
        return b && { ...b, prevParty: a?.party, changed: !!a && a.party !== b.party };
      },
    },
    byelections: {
      title: 'By-elections',
      subtitle: state.date ? `31st Parliament, to ${state.date}` : '31st Parliament',
      kind: 'byelections',
      data: (id) => ({ ...current(id), byElection: (be[id] || []).slice(-1)[0] || null }),
    },
    claim: {
      title: 'Claim a riding',
      subtitle: 'Step 2 of joining: pick the seat your character holds or will contest',
      kind: 'claim',
      data: (id) => ({
        ...current(id),
        claimedBy: state.claims?.[id] || null,
        unavailable: (state.unavailable || []).includes(id),
      }),
    },
  };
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
export function fillFor(d, view, parties) {
  if (!d) return NEUTRAL;
  const kind = view.kind || 'results';
  if (kind === 'claim') {
    if (d.unavailable) return 'url(#rm-locked)';
    if (d.claimedBy === 'player') return GOLD;
    if (d.claimedBy) return mix(parties[d.party]?.colour || NEUTRAL, PAPER, 0.35);
    return mix(parties[d.party]?.colour || NEUTRAL, PAPER, 0.72);
  }
  if (d.vacant) return 'url(#rm-vacant)';
  const c = parties[d.party]?.colour;
  if (!c) return NEUTRAL;
  if (kind === 'flips') return d.changed ? c : mix(c, PAPER, 0.75);
  if (kind === 'byelections') return d.byElection ? c : mix(c, PAPER, 0.75);
  if (view.tint === false) return c;
  return tintFor(c, marginBand(d.marginPct) || 'safe');
}

// ---------------------------------------------------------------- the widget

const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
};
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const CSS = `
.rm{position:relative;font-family:Inter,system-ui,sans-serif;color:#ece6d8;--rm-gold:${GOLD}}
.rm svg{display:block;width:100%;height:auto;background:${WATER};border-radius:6px;touch-action:manipulation}
.rm .rm-r{cursor:pointer;outline:none}
.rm.rm-claim .rm-r[data-locked]{cursor:not-allowed}
.rm .rm-tip{position:absolute;pointer-events:none;z-index:5;min-width:180px;max-width:260px;background:#1b2029f2;border:1px solid #2c3443;
 border-radius:8px;padding:8px 10px;font-size:12.5px;line-height:1.4;box-shadow:0 6px 18px #0008;opacity:0;transition:opacity .12s}
.rm .rm-tip.on{opacity:1}
.rm .rm-tip b{font-size:13.5px;display:block}
.rm .rm-tip .rm-dim{color:#9aa3b2;font-size:11.5px}
.rm .rm-chip{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:5px;vertical-align:0}
.rm .rm-legend{background:#1b2029;border:1px solid #2c3443;border-radius:8px;padding:10px 12px;font-size:12.5px;margin-top:10px}
.rm.rm-wide .rm-legend{position:absolute;left:1.4%;top:2.2%;width:min(250px,25%);margin:0;background:#1b2029ee}
.rm .rm-legend h4{margin:0;font-family:'Playfair Display',Georgia,serif;font-size:15px;line-height:1.2}
.rm .rm-legend .rm-sub{color:#9aa3b2;font-size:11.5px;margin:2px 0 8px}
.rm .rm-legend table{border-collapse:collapse;width:100%}
.rm .rm-legend td{padding:2px 0}
.rm .rm-legend td.n{text-align:right;font-weight:700;font-variant-numeric:tabular-nums}
.rm .rm-legend .rm-total td{border-top:1px solid #2c3443;padding-top:4px;color:#9aa3b2}
.rm .rm-bands{display:flex;gap:3px;margin-top:8px;font-size:10.5px;color:#9aa3b2}
.rm .rm-bands span{flex:1;text-align:center}
.rm .rm-bands i{display:block;height:8px;border-radius:2px;margin-bottom:2px}
.rm .rm-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
@media (prefers-reduced-motion:reduce){.rm .rm-tip{transition:none}}
`;

/**
 * Create the map in `container`.
 * opts: geo (decodeTopology result), ridings (crosswalk rows: id, name, province, atlasCode, inset),
 *       parties (registry, default DEFAULT_PARTIES), views (e.g. standardViews(...)), view (key),
 *       frame ('sheet' | 'national' | inset name), onSelect(id, d), onHover(id|null, d),
 *       tooltip(id, d, meta) -> html, title/date/attribution for exports.
 */
export function createRidingMap(container, opts) {
  const geo = opts.geo;
  const parties = { ...DEFAULT_PARTIES, ...(opts.parties || {}) };
  const views = opts.views;
  const meta = new Map((opts.ridings || []).map((r) => [r.id, r]));
  const allIds = opts.ridings ? opts.ridings.map((r) => r.id) : [...new Set(Object.values(geo.features).flat().map((f) => f.id))];
  let viewKey = opts.view || Object.keys(views)[0];
  let frame = opts.frame || 'sheet';
  const attribution = opts.attribution ||
    'Boundaries traced from Atlas of Canada MCR 4020 (1980), Natural Resources Canada. Contains information licensed under the Open Government Licence – Canada.';

  if (!document.getElementById('rm-css')) {
    const st = document.createElement('style');
    st.id = 'rm-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const root = document.createElement('div');
  root.className = 'rm';
  container.appendChild(root);

  const svg = el('svg', { viewBox: SHEET_VIEWBOX.join(' '), role: 'group', 'aria-label': 'Map of federal ridings' }, root);
  const defs = el('defs', {}, svg);
  const hatch = (id, bg, line) => {
    const p = el('pattern', { id, width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    el('rect', { width: 8, height: 8, fill: bg }, p);
    el('line', { x1: 0, y1: 0, x2: 0, y2: 8, stroke: line, 'stroke-width': 3 }, p);
  };
  hatch('rm-vacant', '#e4dfd0', '#9a9486');
  hatch('rm-locked', '#bdb7a6', '#8c8676');
  const clip = el('clipPath', { id: 'rm-clip-national' }, defs);
  el('rect', { x: SHEET_VIEWBOX[0], y: SHEET_VIEWBOX[1], width: SHEET_VIEWBOX[2], height: SHEET_VIEWBOX[3] }, clip);

  const bg = el('rect', { x: SHEET_VIEWBOX[0] - 400, y: SHEET_VIEWBOX[1] - 400, width: SHEET_VIEWBOX[2] + 800, height: SHEET_VIEWBOX[3] + 800, fill: WATER }, svg);
  bg.dataset.bg = '1';
  const paths = new Map(); // id -> [path elements]
  const frameGroups = {};
  const labelLayer = {};
  const order = ['national', ...Object.keys(geo.features).filter((f) => f !== 'national')];
  for (const name of order) {
    const f = geo.frames[name] || {};
    const g = el('g', { 'data-frame': name }, svg);
    frameGroups[name] = g;
    if (name !== 'national' && f.rect) {
      const [x0, y0, x1, y1] = f.rect;
      el('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, fill: WATER }, g);
    }
    if (geo.foreign[name]) el('path', { d: geo.foreign[name], fill: FOREIGN, stroke: '#b9b29a', 'stroke-width': 0.6, 'vector-effect': 'non-scaling-stroke' }, g);
    const rg = el('g', { 'stroke-linejoin': 'round' }, g);
    for (const ft of geo.features[name] || []) {
      const m = meta.get(ft.id) || {};
      const p = el('path', {
        d: ft.d, class: 'rm-r', 'data-id': ft.id, 'data-frame': name, stroke: INK, 'stroke-width': 0.7,
        'vector-effect': 'non-scaling-stroke', role: 'button', 'aria-label': m.name || ft.id, tabindex: -1,
      }, rg);
      p._ft = ft;
      (paths.get(ft.id) || paths.set(ft.id, []).get(ft.id)).push(p);
    }
    labelLayer[name] = el('g', { 'pointer-events': 'none', 'font-family': 'Inter,Helvetica,Arial,sans-serif', 'font-weight': 800, 'text-anchor': 'middle', fill: INK }, g);
    if (name !== 'national' && f.rect) {
      const [x0, y0, x1, y1] = f.rect;
      el('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, fill: 'none', stroke: INK, 'stroke-width': 1.4, 'vector-effect': 'non-scaling-stroke' }, g);
      const fs = Math.max(22, Math.min(34, (x1 - x0) / 14));
      const t = el('text', { x: x0 + 8, y: y0 + fs + 4, 'font-family': 'Inter,Helvetica,Arial,sans-serif', 'font-weight': 800, 'font-size': fs, fill: INK, 'paint-order': 'stroke', stroke: '#ffffffcc', 'stroke-width': fs / 5, 'pointer-events': 'none' }, g);
      t.textContent = (f.title || name).toUpperCase();
      const s = el('text', { x: x0 + 8, y: y0 + fs * 1.75 + 4, 'font-family': 'Inter,Helvetica,Arial,sans-serif', 'font-size': fs * 0.55, fill: INK, 'paint-order': 'stroke', stroke: '#ffffffcc', 'stroke-width': fs / 8, 'pointer-events': 'none' }, g);
      s.textContent = 'Scale ' + (f.scale || '');
    }
  }
  const overlay = el('g', { 'pointer-events': 'none' }, svg);
  const hi = el('path', { fill: 'none', stroke: GOLD, 'stroke-width': 3, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none', 'stroke-linejoin': 'round' }, svg);

  const tip = document.createElement('div');
  tip.className = 'rm-tip';
  root.appendChild(tip);
  const live = document.createElement('div');
  live.className = 'rm-sr';
  live.setAttribute('aria-live', 'polite');
  root.appendChild(live);
  const legend = document.createElement('div');
  legend.className = 'rm-legend';
  root.appendChild(legend);

  const view = () => views[viewKey];
  const dataOf = (id) => view().data(id) || {};

  function tooltipHtml(id) {
    const d = dataOf(id);
    if (opts.tooltip) return opts.tooltip(id, d, meta.get(id));
    const m = meta.get(id) || {};
    const p = parties[d.party];
    const lines = [`<b>${esc(m.name || id)}</b><span class="rm-dim">${esc(m.province || '')}${m.atlasCode ? ' · map code ' + m.atlasCode : ''}</span>`];
    if (d.vacant) lines.push('<div>Vacant seat</div>');
    else if (p) lines.push(`<div><span class="rm-chip" style="background:${p.colour}"></span>${esc(d.mp || '')} <span class="rm-dim">(${esc(p.short)})</span></div>`);
    if (d.marginPct != null && !d.vacant) lines.push(`<div class="rm-dim">Margin ${Number(d.marginPct).toFixed(1)} pts · ${(BANDS.find((b) => b[0] === marginBand(d.marginPct)) || [])[1] || ''}</div>`);
    if (d.changed && parties[d.prevParty]) lines.push(`<div>Gain from ${esc(parties[d.prevParty].short)}</div>`);
    if (d.byElection) lines.push(`<div style="color:${GOLD}">By-election ${esc(d.byElection.date || '')}${d.byElection.prevParty && d.byElection.prevParty !== d.byElection.winner ? ': gain from ' + esc(parties[d.byElection.prevParty]?.short || d.byElection.prevParty) : ': hold'}</div>`);
    if (view().kind === 'claim') {
      lines.push(d.unavailable ? '<div class="rm-dim">Not available to claim</div>'
        : d.claimedBy === 'player' ? `<div style="color:${GOLD}">Your riding</div>`
        : d.claimedBy ? `<div class="rm-dim">Claimed by ${esc(d.claimedBy)}</div>` : `<div style="color:${GOLD}">Unclaimed: click to claim</div>`);
    }
    return lines.join('');
  }

  function showTip(id, clientX, clientY) {
    tip.innerHTML = tooltipHtml(id);
    tip.classList.add('on');
    const r = root.getBoundingClientRect();
    let x = clientX - r.left + 14, y = clientY - r.top + 14;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    if (x + w > r.width) x = Math.max(4, clientX - r.left - w - 14);
    if (y + h > svg.getBoundingClientRect().height) y = Math.max(4, clientY - r.top - h - 14);
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
  }
  function hover(p, ev) {
    const id = p?.dataset.id;
    if (!id) { tip.classList.remove('on'); hi.setAttribute('d', ''); opts.onHover?.(null); return; }
    hi.setAttribute('d', p.getAttribute('d'));
    if (ev) showTip(id, ev.clientX, ev.clientY);
    else {
      const b = p.getBoundingClientRect();
      showTip(id, b.left + b.width / 2, b.top + b.height / 2);
    }
    opts.onHover?.(id, dataOf(id));
  }
  const target = (ev) => ev.target.closest?.('.rm-r');
  svg.addEventListener('pointermove', (ev) => { const p = target(ev); if (p) hover(p, ev); else hover(null); });
  svg.addEventListener('pointerleave', () => hover(null));
  svg.addEventListener('click', (ev) => {
    const p = target(ev);
    if (!p) return;
    if (frame === 'sheet' && p.dataset.frame !== 'national' && opts.zoomOnInsetClick) { setFrame(p.dataset.frame); return; }
    select(p.dataset.id);
  });
  svg.addEventListener('dblclick', (ev) => {
    const p = target(ev);
    if (p && frame === 'sheet' && p.dataset.frame !== 'national') setFrame(p.dataset.frame);
  });
  svg.addEventListener('focusin', (ev) => {
    const p = target(ev);
    if (!p) return;
    hover(p);
    const m = meta.get(p.dataset.id) || {};
    const d = dataOf(p.dataset.id);
    live.textContent = `${m.name || p.dataset.id}${parties[d.party] ? ', ' + parties[d.party].name : ''}${d.mp ? ', ' + d.mp : ''}`;
  });
  svg.addEventListener('focusout', () => hover(null));
  svg.addEventListener('keydown', (ev) => {
    const p = target(ev);
    if (p && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); select(p.dataset.id); }
    if (ev.key === 'Escape' && frame !== 'sheet') setFrame('sheet');
  });
  function select(id) {
    const d = dataOf(id);
    if (view().kind === 'claim' && d.unavailable) return;
    opts.onSelect?.(id, d);
  }

  function paint() {
    const v = view();
    root.classList.toggle('rm-claim', v.kind === 'claim');
    for (const [id, ps] of paths) {
      const d = dataOf(id);
      const fill = fillFor(d, v, parties);
      for (const p of ps) {
        p.setAttribute('fill', fill);
        if (d.unavailable && v.kind === 'claim') p.setAttribute('data-locked', '1'); else p.removeAttribute('data-locked');
      }
    }
    // overlays: by-election rings, flipped seats outlined, the player's claim
    overlay.replaceChildren();
    const showBe = v.overlay === 'byelections' || v.kind === 'byelections';
    for (const [id, ps] of paths) {
      const d = dataOf(id);
      const ring = (showBe && d.byElection) || (v.kind === 'claim' && d.claimedBy === 'player');
      const flip = v.kind === 'flips' && d.changed;
      if (!ring && !flip) continue;
      for (const p of ps) {
        el('path', { d: p.getAttribute('d'), fill: 'none', stroke: ring ? GOLD : INK, 'stroke-width': ring ? 3 : 1.6, 'stroke-dasharray': ring && v.kind !== 'claim' ? '6 3' : null, 'vector-effect': 'non-scaling-stroke' }, overlay);
        if (ring && p._ft.lx != null) {
          const r = p.dataset.frame === 'national' ? 14 : 8;
          el('circle', { cx: p._ft.lx, cy: p._ft.ly, r, fill: GOLD, stroke: INK, 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }, overlay);
        }
      }
    }
    labels();
    renderLegend();
    svg.setAttribute('aria-label', `${v.title}${v.subtitle ? ', ' + v.subtitle : ''}`);
  }

  // map codes in the insets, as on the Atlas sheet; only drawn when zoomed into an inset or when asked
  function labels() {
    for (const [name, g] of Object.entries(labelLayer)) {
      g.replaceChildren();
      const show = opts.labels === 'codes' || (frame === name && name !== 'national');
      if (!show) continue;
      const f = geo.frames[name];
      const fs = f?.rect ? Math.max(9, (f.rect[2] - f.rect[0]) / 40) : 14;
      for (const ft of geo.features[name] || []) {
        if (ft.lx == null) continue;
        const m = meta.get(ft.id);
        const t = el('text', { x: ft.lx, y: ft.ly + fs * 0.35, 'font-size': fs, 'paint-order': 'stroke', stroke: '#ffffffb0', 'stroke-width': fs / 4 }, g);
        t.textContent = m?.atlasCode ?? '';
      }
    }
  }

  function seatCounts() {
    return countSeats(allIds, (id) => dataOf(id));
  }

  function legendModel() {
    const v = view();
    const counts = seatCounts();
    const rows = Object.entries(counts)
      .filter(([k]) => k !== 'VACANT')
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => ({ key: k, label: parties[k]?.name || k, colour: parties[k]?.colour || NEUTRAL, n }));
    if (counts.VACANT) rows.push({ key: 'VACANT', label: 'Vacant', colour: '#c9c4b5', n: counts.VACANT, pattern: true });
    let extra = null;
    if (v.kind === 'flips') {
      const gains = {};
      for (const id of allIds) { const d = dataOf(id); if (d.changed) gains[d.party] = (gains[d.party] || 0) + 1; }
      extra = Object.entries(gains).map(([k, n]) => `${parties[k]?.short || k} gained ${n}`).join(' · ') || 'No seat changed hands';
    }
    if (v.kind === 'claim') {
      const mine = allIds.find((id) => dataOf(id).claimedBy === 'player');
      extra = mine ? `Your riding: ${meta.get(mine)?.name || mine}` : 'No riding claimed yet';
    }
    if (v.kind === 'byelections' || v.overlay === 'byelections') {
      const bes = allIds.filter((id) => dataOf(id).byElection);
      if (bes.length) extra = `${bes.length} by-election${bes.length > 1 ? 's' : ''}: ${bes.map((id) => meta.get(id)?.name || id).join(', ')}`;
    }
    return { title: v.title, subtitle: v.subtitle, rows, total: allIds.length, majority: Math.floor(allIds.length / 2) + 1, extra, bands: !v.kind || v.kind === 'results' };
  }

  function renderLegend() {
    const L = legendModel();
    legend.innerHTML =
      `<h4>${esc(L.title)}</h4><div class="rm-sub">${esc(L.subtitle || '')}</div><table>` +
      L.rows.map((r) => `<tr><td><span class="rm-chip" style="background:${r.colour}"></span>${esc(r.label)}</td><td class="n">${r.n}</td></tr>`).join('') +
      `<tr class="rm-total"><td>${L.total} seats · ${L.majority} for a majority</td><td></td></tr></table>` +
      (L.extra ? `<div class="rm-sub" style="margin-top:6px">${esc(L.extra)}</div>` : '') +
      (L.bands ? `<div class="rm-bands">${BANDS.map((b) => `<span><i style="background:${tintFor('#6b6b6b', b[0])}"></i>${b[1]}</span>`).join('')}</div>` : '');
  }

  function frameBox(name) {
    if (name === 'sheet') return SHEET_VIEWBOX.slice();
    const r = geo.frames[name]?.rect;
    if (!r) return SHEET_VIEWBOX.slice();
    if (name === 'national') return SHEET_VIEWBOX.slice();
    const pad = 6;
    return [r[0] - pad, r[1] - pad, r[2] - r[0] + 2 * pad, r[3] - r[1] + 2 * pad];
  }
  let anim = 0;
  function setFrame(name, { animate = true } = {}) {
    frame = name;
    const to = frameBox(name);
    const from = svg.getAttribute('viewBox').split(/\s+/).map(Number);
    cancelAnimationFrame(anim);
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animate || reduce) svg.setAttribute('viewBox', to.join(' '));
    else {
      const t0 = performance.now();
      const step = (t) => {
        const k = Math.min(1, (t - t0) / 350), e = 1 - Math.pow(1 - k, 3);
        svg.setAttribute('viewBox', from.map((v, i) => v + (to[i] - v) * e).join(' '));
        if (k < 1) anim = requestAnimationFrame(step);
      };
      anim = requestAnimationFrame(step);
    }
    // keyboard: one tab stop per riding, in the frames on screen (an inset copy wins over the national one)
    for (const [id, ps] of paths) {
      const visible = ps.filter((p) => name === 'sheet' || name === 'national' ? true : p.dataset.frame === name);
      const primary = visible.find((p) => p.dataset.frame !== 'national') || visible[0];
      for (const p of ps) p.setAttribute('tabindex', p === primary ? 0 : -1);
    }
    labels();
    opts.onFrame?.(name);
  }

  function layout() {
    root.classList.toggle('rm-wide', root.clientWidth >= 720 && frame === 'sheet');
  }
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(layout) : null;
  ro?.observe(root);

  // ---------------------------------------------------------------- PNG export
  async function toPNGBlob({ width = 2000, frame: fr = frame, title, date } = {}) {
    const v = view();
    const box = frameBox(fr);
    const clone = svg.cloneNode(true);
    clone.setAttribute('xmlns', SVGNS);
    clone.setAttribute('viewBox', box.join(' '));
    const mapW = width - 48;
    const mapH = Math.round(mapW * box[3] / box[2]);
    clone.setAttribute('width', mapW);
    clone.setAttribute('height', mapH);
    clone.querySelectorAll('[tabindex]').forEach((n) => n.removeAttribute('tabindex'));
    clone.lastChild.setAttribute('d', ''); // hover highlight
    if (fr !== 'sheet' && fr !== 'national') {
      // insets only: hide other frames for a clean crop
      clone.querySelectorAll('g[data-frame]').forEach((g) => { if (g.dataset.frame !== fr) g.setAttribute('display', 'none'); });
    }
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
    const img = new Image();
    await new Promise((ok, bad) => { img.onload = ok; img.onerror = bad; img.src = url; });
    URL.revokeObjectURL(url);
    if (document.fonts?.ready) await document.fonts.ready;

    const L = legendModel();
    const headH = 104, rowH = 30;
    const legendRows = Math.ceil((L.rows.length + 1) / 3);
    const footH = 24 + legendRows * rowH + (L.extra ? 26 : 0) + 56;
    const c = document.createElement('canvas');
    c.width = width;
    c.height = headH + mapH + footH;
    const g = c.getContext('2d');
    g.fillStyle = '#12151c';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#ece6d8';
    g.font = `900 40px 'Playfair Display', Georgia, serif`;
    const frameTitle = fr !== 'sheet' && fr !== 'national' ? ` — ${geo.frames[fr]?.title || fr}` : '';
    g.fillText((title || L.title) + frameTitle, 24, 54);
    g.fillStyle = '#9aa3b2';
    g.font = `400 21px Inter, system-ui, sans-serif`;
    g.fillText([L.subtitle, date || opts.date].filter(Boolean).join(' · '), 24, 86);
    g.fillStyle = GOLD;
    g.font = `800 20px Inter, system-ui, sans-serif`;
    g.textAlign = 'right';
    g.fillText('ALLPOL', width - 24, 54);
    g.textAlign = 'left';
    g.drawImage(img, 24, headH, mapW, mapH);
    let y = headH + mapH + 34;
    const colW = (width - 48) / 3;
    const items = [...L.rows.map((r) => [r.colour, r.label, r.n]), ['', `${L.total} seats · ${L.majority} for a majority`, '']];
    items.forEach((it, i) => {
      const x = 24 + (i % 3) * colW, yy = y + Math.floor(i / 3) * rowH;
      if (it[0]) { g.fillStyle = it[0]; g.fillRect(x, yy - 16, 18, 18); }
      g.fillStyle = it[0] ? '#ece6d8' : '#9aa3b2';
      g.font = `600 20px Inter, system-ui, sans-serif`;
      g.fillText(`${it[1]}${it[2] !== '' ? '  ' + it[2] : ''}`, x + (it[0] ? 28 : 0), yy);
    });
    y += legendRows * rowH;
    if (L.extra) { g.fillStyle = GOLD; g.font = `400 18px Inter, system-ui, sans-serif`; g.fillText(L.extra, 24, y); y += 26; }
    g.fillStyle = '#9aa3b2';
    g.font = `400 15px Inter, system-ui, sans-serif`;
    const note = v.footer || (viewKey === 'current' || v.kind === 'claim' ? 'AllPol game record.' : '');
    g.fillText(`${note ? note + ' ' : ''}${attribution}`, 24, c.height - 22, width - 48);
    return new Promise((ok) => c.toBlob(ok, 'image/png'));
  }

  async function exportPNG(o = {}) {
    const blob = await toPNGBlob(o);
    const a = document.createElement('a');
    const fr = o.frame || frame;
    a.download = o.filename || `allpol-${viewKey}${fr !== 'sheet' ? '-' + fr : ''}.png`;
    a.href = URL.createObjectURL(blob);
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return blob;
  }

  setFrame(frame, { animate: false });
  paint();
  layout();

  return {
    el: root,
    svg,
    get view() { return viewKey; },
    get frame() { return frame; },
    setView(key) { if (!views[key]) throw new Error('unknown view ' + key); viewKey = key; paint(); },
    setFrame(name, o) { setFrame(name, o); layout(); },
    refresh: paint,
    seatCounts,
    legendModel,
    toPNGBlob,
    exportPNG,
    destroy() { ro?.disconnect(); root.remove(); },
  };
}
