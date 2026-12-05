// Mastheads for the eleven period styles (ARCH §4.4, §9.6). All outlets are fictional.
import { esc } from '../util.js';

export const MASTHEAD_STYLES = ['broadsheet_classic', 'broadsheet_modern', 'tabloid', 'french_daily', 'weekly_local', 'hebdo_local', 'wire_telex', 'monthly_magazine', 'union_weekly', 'tv_bulletin', 'radio_open_line'];
export const WATERMARK = 'AllPol: alternate-history fiction';

const DOW_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW_FR = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MON_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** '1979-10-20' -> 'Saturday, October 20, 1979' (or the French form). Pure: parses the ISO date itself. */
export function longDate(iso, lang = 'en') {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return String(iso || '');
  const y = +m[1], mo = +m[2] - 1, d = +m[3];
  // Zeller-style day of week (Gregorian)
  const t = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
  const yy = mo < 2 ? y - 1 : y;
  const dow = (yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) + t[mo] + d) % 7;
  return lang === 'fr' ? `le ${DOW_FR[dow]} ${d === 1 ? '1er' : d} ${MON_FR[mo]} ${y}` : `${DOW_EN[dow]}, ${MON_EN[mo]} ${d}, ${y}`;
}
export function shortDate(iso, lang = 'en') {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return String(iso || '');
  return lang === 'fr' ? `${+m[3]} ${MON_FR[+m[2] - 1].slice(0, 4)}. ${m[1]}` : `${MON_EN[+m[2] - 1].slice(0, 3)}. ${+m[3]}, ${m[1]}`;
}

/** masthead(outletRef, { date, dateLine, edition, price, weather, volume }) -> html */
export function masthead(outlet, opts = {}) {
  const o = outlet || {};
  const style = MASTHEAD_STYLES.includes(o.mastheadStyle) ? o.mastheadStyle : 'broadsheet_modern';
  const lang = o.lang || 'en';
  const dl = opts.dateLine || longDate(opts.date, lang);
  const ed = opts.edition ? `<span class="ap-mh-ed">${esc(opts.edition)}</span>` : '';
  const price = `<span class="ap-mh-price">${esc(opts.price || (style === 'weekly_local' || style === 'hebdo_local' ? '15¢' : '25¢'))}</span>`;
  const name = esc(o.name || 'The Paper');
  const motto = o.motto ? `<span class="ap-mh-motto">${esc(o.motto)}</span>` : '';
  const city = o.city ? esc(o.city) : '';
  const vol = opts.volume ? `<span>${esc(opts.volume)}</span>` : '';
  switch (style) {
    case 'broadsheet_classic':
      return `<header class="ap-mh ap-mh--${style}"><div class="ap-mh-ears"><span class="ap-mh-ear">${esc(opts.weather || 'Weather: cool, clearing')}</span><span class="ap-mh-ear ap-mh-ear--r">${ed}${price}</span></div><h1 class="ap-mh-name">${name}</h1><div class="ap-mh-rule">${motto}<span>${esc(dl)}</span>${vol}${city ? `<span>${city}</span>` : ''}</div></header>`;
    case 'tabloid':
      return `<header class="ap-mh ap-mh--${style}"><h1 class="ap-mh-name">${name}</h1><div class="ap-mh-strip"><span>${esc(dl)}</span>${ed}${price}</div></header>`;
    case 'french_daily':
      return `<header class="ap-mh ap-mh--${style}"><div class="ap-mh-ears"><span class="ap-mh-ear">${city}</span><span class="ap-mh-ear ap-mh-ear--r">${price}</span></div><h1 class="ap-mh-name">${name}</h1><div class="ap-mh-rule">${motto}<span>${city ? city + ', ' : ''}${esc(dl)}</span>${ed}</div></header>`;
    case 'weekly_local': case 'hebdo_local':
      return `<header class="ap-mh ap-mh--${style}"><div class="ap-mh-name-row"><svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true"><path d="M20 4 L34 16 V36 H6 V16 Z" fill="none" stroke="currentColor" stroke-width="2.4"/><rect x="16" y="24" width="8" height="12" fill="currentColor"/><path d="M20 4 V0" stroke="currentColor" stroke-width="2"/></svg><h1 class="ap-mh-name">${name}</h1></div><div class="ap-mh-rule">${motto}<span>${esc(dl)}</span>${price}</div></header>`;
    case 'wire_telex':
      return `<header class="ap-mh ap-mh--${style}"><span class="ap-mh-name">${name.toUpperCase()}</span><span>${esc(String(opts.date || '').replace(/-/g, ''))} ${city.toUpperCase()}</span></header>`;
    case 'monthly_magazine':
      return `<header class="ap-mh ap-mh--${style}"><h1 class="ap-mh-name">${name}</h1><div class="ap-mh-strip"><span>${esc(dl.replace(/^\w+, /, ''))}</span>${price}</div></header>`;
    case 'union_weekly':
      return `<header class="ap-mh ap-mh--${style}"><svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true"><circle cx="20" cy="20" r="11" fill="none" stroke="currentColor" stroke-width="5" stroke-dasharray="4.3 2.6"/><circle cx="20" cy="20" r="4" fill="currentColor"/></svg><h1 class="ap-mh-name">${name}</h1><div class="ap-mh-strip">${motto}<span>${esc(dl)}</span></div></header>`;
    case 'tv_bulletin': case 'radio_open_line':
      return `<header class="ap-mh ap-mh--${style}"><span class="ap-mh-name">${name}</span>${motto}</header>`;
    default:
      return `<header class="ap-mh ap-mh--broadsheet_modern"><div class="ap-mh-ears"><span class="ap-mh-ear">${esc(opts.weather || '')}</span><span class="ap-mh-ear ap-mh-ear--r">${ed}${price}</span></div><h1 class="ap-mh-name">${name}</h1><div class="ap-mh-rule">${motto}<span>${esc(dl)}</span>${city ? `<span>${city}</span>` : ''}</div></header>`;
  }
}
