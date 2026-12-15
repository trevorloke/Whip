// The riding map in the game (Big Board item 4). map/map.js and its 1976 topology are loaded only when a screen
// shows a map (lazy import, one fetch each per session); everywhere else the 282 squares of art.seatGrid stand in.
// A slot is a placeholder: ridingMapSlot() writes it, mountRidingMaps(root) fills every visible one after render.
// Views used: 'current' (who holds each seat) and 'flips' (seats that changed hands, the rest faded); the map's
// real-history comparison is never turned on. Tapping or clicking a riding calls the slot's onPick(id).
// mapTabs() puts the squares and the map side by side as a two-key segmented control: squares first on phones,
// the map first on wide screens.
import { PARTY, esc } from '../core.js';

const slots = new Map(); // id -> {data, theme, view, onPick, mine, title}
let loading = null; // Promise<{M, geo, ridings}>
const live = new Map(); // id -> {map, el}

/** Load map.js, the topology and the crosswalk, once. */
export function loadMapKit() {
  if (!loading) {
    loading = (async () => {
      const M = await import('../../map/map.js');
      const [geo, cw] = await Promise.all([
        M.loadRidingMap(new URL('../../map/ridings-1976ro.topo.json', import.meta.url).href),
        fetch(new URL('../../data/riding-ids-1976ro.json', import.meta.url)).then((r) => r.json()),
      ]);
      return { M, geo, ridings: cw.ridings };
    })();
    loading.catch(() => { loading = null; });
  }
  return loading;
}

/** Parties for the map from the game's registry (the four of 1979 and any founded in play), in their fill colours. */
function mapParties() {
  const out = {};
  for (const [k, p] of Object.entries(PARTY)) out[k] = { name: p.name, short: p.name, colour: p.tokens?.fill || p.color };
  return out;
}

/**
 * A map placeholder. data(id) → {party, prevParty, marginPct, mp} for each riding; view 'current' | 'flips';
 * theme 'chrome' | 'studio'; onPick(id) when a riding is chosen; mine = the player's riding (ringed by focus).
 */
export function ridingMapSlot(id, { data, view = 'current', theme = 'chrome', onPick = null, mine = null, title = 'Map of the ridings', lazy = false } = {}) {
  slots.set(id, { data, view, theme, onPick, mine, title });
  return `<div class="sb-rmap sb-rmap--${esc(theme)}" data-rmap="${esc(id)}"${lazy ? ' data-rmap-lazy' : ''} aria-label="${esc(title)}" role="group"><p class="sb-rmap-wait">The map is being drawn.</p></div>`;
}

/** Fill every map slot in root that is not hidden (a hidden one is filled when its tab is opened). */
export function mountRidingMaps(root) {
  for (const [id, m] of live) if (!document.body.contains(m.el)) { m.map.destroy(); live.delete(id); }
  const els = [...root.querySelectorAll('[data-rmap]')].filter((el) => !el.closest('[hidden]') && !el.dataset.rmapDone);
  if (!els.length) return Promise.resolve();
  return loadMapKit().then(({ M, geo, ridings }) => {
    for (const el of els) {
      if (!document.body.contains(el) || el.dataset.rmapDone) continue;
      const cfg = slots.get(el.dataset.rmap);
      if (!cfg) continue;
      el.dataset.rmapDone = '1';
      el.innerHTML = '';
      const data = (rid) => cfg.data?.(rid) || null;
      const views = {
        current: { title: cfg.title, data, game: true },
        flips: { title: 'Seats that changed hands', kind: 'flips', data: (rid) => { const d = data(rid); return d && { ...d, changed: !!d.prevParty && d.prevParty !== d.party }; }, game: true },
      };
      const map = M.createRidingMap(el, {
        geo, ridings, views, view: views[cfg.view] ? cfg.view : 'current', parties: mapParties(), theme: cfg.theme, tools: false, tapSelects: true, frame: 'sheet',
        onSelect: (rid) => cfg.onPick?.(rid),
      });
      live.set(el.dataset.rmap, { map, el });
    }
  }).catch(() => {
    for (const el of els) if (!el.dataset.rmapDone) el.innerHTML = '<p class="sb-rmap-wait">The map could not be drawn. The squares above show every riding.</p>';
  });
}

/**
 * The squares and the map as two tabs (a segmented control). Squares first under 720px, the map first above.
 * gridHtml: art.seatGrid(...); mapHtml: ridingMapSlot(...).
 */
export function mapTabs(id, { gridHtml, mapHtml, wide = typeof matchMedia === 'function' && matchMedia('(min-width: 721px)').matches } = {}) {
  const first = wide ? 'map' : 'grid';
  const key = (k, label) => `<button type="button" class="sb-tab" role="tab" aria-selected="${k === first}" aria-controls="${esc(id)}-${k}" data-rmap-tab data-tab="${k}" data-for="${esc(id)}">${label}</button>`;
  return `<div class="sb-tabs" data-tabs="${esc(id)}"><div class="sb-tabkeys" role="tablist" aria-label="Squares or map">${key('grid', 'Squares')}${key('map', 'Map')}</div>`
    + `<div class="sb-tabpane" role="tabpanel" id="${esc(id)}-grid"${first === 'grid' ? '' : ' hidden'}>${gridHtml}</div>`
    + `<div class="sb-tabpane" role="tabpanel" id="${esc(id)}-map"${first === 'map' ? '' : ' hidden'}>${mapHtml}</div></div>`;
}

/** The tab keys (wired by the app's action handler or by mountMapTabs). */
export function switchTab(btn) {
  const box = btn.closest('[data-tabs]');
  if (!box) return;
  for (const b of box.querySelectorAll('.sb-tab')) b.setAttribute('aria-selected', String(b === btn));
  for (const p of box.querySelectorAll('.sb-tabpane')) p.hidden = !p.id.endsWith(`-${btn.dataset.tab}`);
  mountRidingMaps(box);
}
export function mountMapTabs(root) {
  for (const b of root.querySelectorAll("[data-rmap-tab]")) if (!b.dataset.wired) { b.dataset.wired = '1'; b.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); switchTab(b); }); }
  return mountRidingMaps(root);
}
