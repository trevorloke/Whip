// The economy as four stat tiles with sparklines (Big Board item 7): the Bank Rate as a staircase, prices,
// unemployment and the dollar. The history is the Bank of Canada's Thursday figures (state.inst.bank.hist); with
// none yet, the tiles show the figure alone. Used on the Pulse and on the Bank of Canada board.
import { st, art, esc } from '../core.js';

const KEYS = [
  { k: 'rate', label: 'Bank Rate', unit: '%', step: true, places: 2, note: 'set on Thursdays', now: (e) => e.bankRate ?? e.rate },
  { k: 'cpi', label: 'Prices', unit: '%', places: 1, note: 'rise over a year', now: (e) => e.cpi },
  { k: 'u', label: 'Unemployment', unit: '%', places: 1, note: 'of the labour force', now: (e) => e.unemployment ?? e.u },
  { k: 'cad', label: 'The dollar', unit: '¢ U.S.', places: 1, note: 'what one dollar buys', now: (e) => e.cad },
];
/** econStrip(now, hist) → four tiles. now: indicators (cpi, unemployment, bankRate, cad); hist: [{rate, cpi, u, cad}]. */
export function econStrip(now = {}, hist = null) {
  const H = (hist || st().inst?.bank?.hist || []).slice(-26);
  const tiles = KEYS.map((x) => {
    const v = x.now(now || {});
    if (v == null || !Number.isFinite(+v)) return '';
    const series = H.map((h) => +h[x.k]).filter(Number.isFinite);
    const prev = series.length > 1 ? series[series.length - 2] : null;
    const d = prev != null ? Math.round((+v - prev) * 100) / 100 : null;
    return art.statTile({ label: x.label, value: +v, unit: x.unit, delta: d, spark: series.length > 1 ? series : null, step: !!x.step, places: x.places, note: x.note });
  }).join('');
  return tiles ? `<div class="sb-econ" role="group" aria-label="${esc('The economy')}">${tiles}</div>` : '';
}
