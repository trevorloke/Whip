// Mastheads for the eleven period styles (ARCH §4.4, §9.6), plus original period-style nameplates for the real
// 1979 papers the game covers. Every nameplate here is our own drawing in a period manner: no outlet's logo,
// lettering or emblem is copied. The alternate-history watermark goes on every page that carries one.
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


// ---- nameplates for real papers -------------------------------------------------------------------------
// Small ornaments, drawn for AllPol. 40x40 boxes, currentColor unless a colour is part of the idea.
const ORN = {
  globe: '<circle cx="20" cy="20" r="15" fill="none" stroke="currentColor" stroke-width="2.2"/><ellipse cx="20" cy="20" rx="6.5" ry="15" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 20H35M8 12H32M8 28H32" stroke="currentColor" stroke-width="1.4"/>',
  star: '<path d="M20 3 L24.5 15 L37 15.5 L27 23.5 L30.5 36 L20 28.5 L9.5 36 L13 23.5 L3 15.5 L15.5 15 Z" fill="#c8202f" stroke="currentColor" stroke-width="1.2"/>',
  sunburst: '<g stroke="#fff" stroke-width="2.4" stroke-linecap="round"><path d="M20 3V9M20 31V37M3 20H9M31 20H37M8 8L12 12M28 28L32 32M32 8L28 12M8 32L12 28"/></g><circle cx="20" cy="20" r="7.5" fill="#fff"/>',
  tower: '<path d="M16 38V14L20 6L24 14V38Z" fill="currentColor"/><rect x="17.5" y="17" width="5" height="5" fill="#f3ecda"/><path d="M10 38V28H30V38" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 6V1" stroke="currentColor" stroke-width="1.4"/>',
  liftlock: '<path d="M3 34H37M6 34V16H17V34M23 34V10H34V34" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M6 24H17M23 18H34" stroke="currentColor" stroke-width="1.4"/><path d="M4 16L11.5 9L19 16M21 10L28.5 3L36 10" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  derrick: '<path d="M14 38L20 4L26 38M15.5 30H24.5M16.8 22H23.2M18 14H22M15.5 30L23.2 22M16.8 22L22 14" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 38H32" stroke="currentColor" stroke-width="2.4"/>',
  anchor: '<circle cx="20" cy="7" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 10.5V36M12 16H28M7 26Q9 36 20 36Q31 36 33 26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M4 28L7 24L10 28M30 28L33 24L36 28" fill="none" stroke="currentColor" stroke-width="2"/>',
  wheat: '<path d="M20 38V8M20 38L12 14M20 38L28 14" stroke="currentColor" stroke-width="1.6" fill="none"/>' + [8, 13, 18, 23].map((y) => `<ellipse cx="17.5" cy="${y}" rx="2" ry="3.6" transform="rotate(-25 17.5 ${y})" fill="#c9a23a" stroke="currentColor" stroke-width="0.6"/><ellipse cx="22.5" cy="${y}" rx="2" ry="3.6" transform="rotate(25 22.5 ${y})" fill="#c9a23a" stroke="currentColor" stroke-width="0.6"/>`).join(''),
  mountains: '<circle cx="27" cy="16" r="7" fill="#f08a1c"/><path d="M1 36L13 14L20 25L26 18L39 36Z" fill="currentColor"/><path d="M13 14L10 20L13 18L16 20Z" fill="#f3ecda"/>',
  fleuron: '<path d="M20 30C10 30 6 22 10 16C13 12 18 14 18 18C18 21 15 22 14 20M20 30C30 30 34 22 30 16C27 12 22 14 22 18C22 21 25 22 26 20M20 30V36M16 8Q20 2 24 8Q20 13 16 8Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
};
const orn = (k, cls = '') => `<svg class="ap-np-orn${cls ? ' ' + cls : ''}" viewBox="0 0 40 40" aria-hidden="true">${ORN[k]}</svg>`;

/** Real-paper nameplates: key -> { names (lower-case matches), html(name) }. */
const NAMEPLATES = {
  globe: { names: ['the globe and mail', 'globe and mail'], html: () => `<span>The Globe</span>${orn('globe')}<span>and Mail</span>` },
  star: { names: ['the toronto star', 'toronto star'], html: () => `<small>The</small><span>Toronto</span>${orn('star')}<span>Star</span>` },
  tsun: { names: ['toronto sun', 'the toronto sun'], html: () => `<span class="ap-np-box"><small>Toronto</small><b>SUN</b>${orn('sunburst')}</span>` },
  lapresse: { names: ['la presse'], html: () => `<span>La Presse</span>` },
  ledevoir: { names: ['le devoir'], html: () => `<span>Le Devoir</span><span class="ap-np-ribbon">Penser juste, écrire droit</span>` },
  ocitizen: { names: ['the ottawa citizen', 'ottawa citizen'], html: () => `<span>The Ottawa</span>${orn('tower')}<span>Citizen</span>` },
  ptbo: { names: ['the peterborough examiner', 'peterborough examiner'], html: () => `<small>The Peterborough</small>${orn('liftlock')}<span>Examiner</span>` },
  calherald: { names: ['calgary herald', 'the calgary herald'], html: () => `<span>Calgary</span>${orn('derrick')}<span>Herald</span>` },
  chronicle: { names: ['the chronicle-herald', 'chronicle-herald', 'the halifax chronicle-herald', 'halifax chronicle-herald'], html: () => `<small>The</small><span>Chronicle</span>${orn('anchor')}<span>Herald</span>` },
  gazette: { names: ['the gazette', 'the montreal gazette', 'montreal gazette'], html: () => `${orn('fleuron')}<span>The Gazette</span>${orn('fleuron', 'ap-np-flip')}` },
  wfp: { names: ['winnipeg free press', 'the winnipeg free press'], html: () => `<span>Winnipeg</span>${orn('wheat')}<span>Free Press</span>` },
  vsun: { names: ['the vancouver sun', 'vancouver sun'], html: () => `<small>The</small><span>Vancouver</span>${orn('mountains')}<span>Sun</span>` },
  macleans: { names: ["maclean's", 'macleans'], html: () => `<span class="ap-np-box"><b>Maclean’s</b><small>Canada’s newsmagazine</small></span>` },
};
export const NAMEPLATE_KEYS = Object.keys(NAMEPLATES);

/** The nameplate key for an outlet (by id such as 'O-globe' or 'globe', else by name), or null. */
export function nameplateKey(o) {
  if (!o) return null;
  const id = String(o.id || '').replace(/^O-/, '').toLowerCase();
  if (NAMEPLATES[id]) return id;
  const nm = String(o.name || '').trim().toLowerCase().replace(/[’]/g, "'");
  for (const [k, v] of Object.entries(NAMEPLATES)) if (v.names.includes(nm)) return k;
  return null;
}

/** masthead(outletRef, { date, dateLine, edition, price, weather, volume }) -> html */
function baseMasthead(outlet, opts = {}) {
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

export function masthead(outlet, opts = {}) {
  const html = baseMasthead(outlet, opts);
  const key = nameplateKey(outlet);
  if (!key) return html;
  const name = esc((outlet && outlet.name) || '');
  const plate = `<h1 class="ap-mh-name ap-np ap-np--${key}" aria-label="${name}">${NAMEPLATES[key].html(name)}</h1>`;
  return html.replace(/^<header class="([^"]*)"/, `<header class="$1 ap-mh--real" data-nameplate="${key}"`)
    .replace(/<h1 class="ap-mh-name">[\s\S]*?<\/h1>/, plate);
}
