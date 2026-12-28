// The one picture slot (style bible 2, section 6.3): plate(id) is the only way a picture reaches a screen. The slot
// list (assets/plates/manifest.json, and MORE_SLOTS below) says what each slot is; the file index
// (assets/gen/index.json, written by the art chain's generator) says which slots hold a photograph. A slot with a
// file is a <picture>: AVIF by width, one WebP fallback, width and height set, the slot's tint behind it while it
// loads. A slot without one follows its fallback (the same place, or the place the player is truly in) and then that
// slot's own fallback. With nothing in the chain the answer is the empty string: there is no mount, no drawing and
// no empty box, and the caller sets its layout without a picture. No text is ever set over a picture.
// Pure string functions; the client loads both lists once at boot (ui/kit/plate.js).
import { esc } from './util.js';

/** Live art is off in this direction (style bible 2, section 6.2): no picture is made or asked for during play. */
export const LIVE_ART = false;
/** Kept for callers of the old seam: the resolver is ignored while LIVE_ART is false. */
export function setLiveResolver() { /* live art is off */ }

let SLOTS = new Map();
let FILES = new Map();
let BASE = 'assets/';
const RATIOS = { '16:9': '16 / 9', '4:3': '4 / 3', '3:2': '3 / 2', '11:5': '11 / 5', '1:1': '1 / 1', '2:1': '2 / 1', '3:1': '3 / 1', '4:1': '4 / 1', '5:1': '5 / 1', '6:1': '6 / 1', '3:4': '3 / 4', '4:5': '4 / 5' };
const FAMILIES = new Set(['plate', 'wire', 'ink']);
const TINTS = { plate: '#2B2A26', wire: '#8E897C', ink: '#E9E2CF' };
const HEX = /^#[0-9a-fA-F]{6}$/;
// a file name as the importer writes it: <id>-<width>.<hash8>.avif, never a path or an address
const NAME = /^[a-z0-9][a-z0-9.-]*\.(avif|webp|png|jpe?g)$/i;

const S = (o) => ({ family: 'plate', camera: 'location', optional: false, fallback: null, tint: TINTS.plate, season: null, hour: null, ...o });
/**
 * Slots the realism plan added after the first list (design/realism/assets.json). They stand here, not in
 * assets/plates/manifest.json, only because the art chain's tests/art/prompts.test.js still holds that file to the
 * ids of its prompt list; ui/kit/plate.js lays them under the manifest at boot, and an id in both takes the
 * manifest's entry. The two pools of the plan (wire-pool, tube-stills) stand at the end of it.
 */
export const MORE_SLOTS = [
  S({ id: 'title-hill', aspect: '16:9', alt: 'The Centre Block and the Peace Tower from the front lawn on a summer day', use: 'Title screen; the default picture of the game', season: 'summer', hour: 'day' }),
  S({ id: 'title-hill-tall', aspect: '4:5', alt: 'The Centre Block and the Peace Tower from the front lawn on a summer day', use: 'Title screen on phones, asked by id', fallback: 'title-hill', season: 'summer', hour: 'day' }),
  S({ id: 'title-hill-night', aspect: '16:9', alt: 'Parliament Hill at night', use: 'The title, when the most recent save is at night', fallback: 'title-hill', hour: 'night' }),
  S({ id: 'title-hill-autumn', aspect: '16:9', alt: 'Parliament Hill in autumn', use: 'The title, when the most recent save is in autumn', fallback: 'title-hill', season: 'autumn', hour: 'day' }),
  S({ id: 'title-hill-winter', aspect: '16:9', alt: 'Parliament Hill in snow', use: 'The title, when the most recent save is in winter', fallback: 'title-hill', season: 'winter', hour: 'day' }),
  S({ id: 'title-hill-spring', aspect: '16:9', alt: 'Parliament Hill in early spring, the lawn green and the trees still bare', use: 'The title, when the most recent save is in spring', fallback: 'title-hill', season: 'spring', hour: 'day' }),
  S({ id: 'hill-spring', aspect: '16:9', alt: 'Parliament Hill in early spring, the lawn green and the trees still bare', use: 'The Hill by day in spring', fallback: 'place-centre-block', season: 'spring', hour: 'day' }),
  S({ id: 'hill-winter-day', aspect: '16:9', alt: 'The Centre Block under broken cloud, snow on the lawns', use: 'The Hill by day in winter', fallback: 'place-centre-block', season: 'winter', hour: 'day' }),
  S({ id: 'place-peace-tower', aspect: '16:9', alt: 'The Peace Tower against the sky', use: 'The day fallback of every Hill slot; the obituary page', hour: 'day' }),
  S({ id: 'place-foyer', aspect: '16:9', alt: 'The vaulted stone ceiling of Confederation Hall in the Centre Block', use: 'The House when no chamber photograph is held; the lobby and the caucus door', fallback: 'place-centre-block' }),
  S({ id: 'place-commons-gov', aspect: '16:9', alt: 'The House of Commons chamber: the government benches', use: 'Question Period, as speakers change', fallback: 'place-commons' }),
  S({ id: 'place-commons-opp', aspect: '16:9', alt: 'The House of Commons chamber: the opposition benches', use: 'Question Period, as speakers change', fallback: 'place-commons' }),
  S({ id: 'place-commons-chair', aspect: '16:9', alt: "The House of Commons chamber: the Speaker's chair", use: 'Question Period, as speakers change', fallback: 'place-commons' }),
  // a dusk or night slot never falls back to a daylight picture (section 6.4: from dusk, hill-dusk or hill-night, else the window)
  S({ id: 'hill-dusk', aspect: '16:9', alt: 'Parliament Hill at dusk', use: 'The Hill from dusk, outdoors', hour: 'dusk' }),
  S({ id: 'win-dusk', aspect: '16:9', camera: 'desk', alt: 'The Centre Block at dusk through an office window, a desk lamp in the foreground', use: 'Office, in-tray, messages and the Hill index from dusk', fallback: 'hill-dusk', hour: 'dusk' }),
  S({ id: 'win-night', aspect: '16:9', camera: 'desk', alt: 'The Centre Block at night through an office window, the desk lamp lit', use: 'The same screens at night, and the wait between turns', fallback: 'win-dusk', hour: 'night' }),
  S({ id: 'win-morning', aspect: '16:9', camera: 'desk', alt: 'Early light through an office window on a desk with a folded newspaper', use: 'The morning report and the newspaper landing', fallback: 'room-mp-office', hour: 'morning' }),
  S({ id: 'desk-intray', aspect: '16:9', camera: 'desk', alt: 'A wooden in-tray stacked with files on a desk', use: 'In-tray', fallback: 'room-mp-office' }),
  S({ id: 'desk-rolodex', aspect: '16:9', camera: 'desk', alt: 'A rotary card file and a manila dossier on a desk', use: "Rolodex and a person's file", fallback: 'room-mp-office' }),
  S({ id: 'newsstand-kiosk', aspect: '16:9', alt: 'Folded newspapers and string-tied bundles stacked beside a street kiosk', use: 'Newsstand' }),
  S({ id: 'oath-rideau-hall', aspect: '16:9', alt: 'The front of Rideau Hall, seen from the drive', use: 'The swearing-in: the first frame', fallback: 'inst-rideau-hall' }),
  S({ id: 'oath-register', aspect: '16:9', camera: 'desk', alt: 'An open register and a fountain pen on a table beside a closed book', use: 'The swearing-in', fallback: 'oath-rideau-hall' }),
  // the newspaper's pool: cuts for subjects without a named picture (each record in assets/gen/items lists its subjects)
  ...[
    ['wire-canal-ships', 'Two cargo ships passing under a long steel bridge'],
    ['wire-imported-cars', 'Rows of new imported cars on a dock beside a freighter and its cranes'],
    ['wire-nuclear-site', 'Two men in hard hats with a plan above the round foundation of a reactor'],
    ['wire-coal-pile', 'A hill of coal beside the tanks and stacks of a power station'],
    ['wire-furnace', 'Three steelworkers in outline before a pouring furnace'],
    ['wire-shut-plant', 'An idle brick factory with broken windows and two tall stacks'],
    ['wire-tractor', 'A farmer on his tractor looks back over the planter and a bare field'],
    ['wire-railway', 'Two trains side by side under the wires at a station'],
    ['wire-parcels', 'Parcels piled on both sides of a long sorting belt'],
    ['wire-classroom', 'Students seen from behind at a laboratory bench, a teacher at the blackboard'],
    ['wire-inquiry-room', 'An empty hearing room with microphones on a curved bench'],
    ['wire-cell-door', 'A guard seen from behind at the door of a prison corridor'],
  ].map(([id, alt]) => S({ id, family: 'wire', aspect: '3:2', alt, use: 'A newspaper cut for its subjects', optional: true, tint: TINTS.wire })),
  // the television's pool: stills for the newscast and the debate, under the tube and its captions
  ...[
    ['tube-gallery', 'Three people seen from behind in a television control room, a wall of screens before them'],
    ['tube-studio', 'Film cameras on tripods and a boom in the corner of a studio, a large globe behind'],
    ['tube-city-night', 'Office towers at night with lit windows'],
    ['tube-street-night', 'A city street at night under a steel railway, headlights and shop lights beyond'],
    ['tube-committee-room', 'An empty committee room with microphones on the bench and sunlight on the wall'],
    ['tube-computers', 'Two people at work in a computer room of the 1970s'],
    ['tube-steel', 'A steelworker in outline against the smoke of a furnace'],
    ['tube-control-panel', 'A man in a hard hat at the panel of a control room'],
    ['tube-cattle', 'Cattle at a feeding trough in winter'],
    ['tube-ship-canal', 'A lake freighter coming up a canal toward a lift bridge'],
    ['tube-airfield', 'Small aeroplanes on a runway beyond a turning propeller'],
    ['tube-suburb', 'Cars on a curving street of new houses'],
  ].map(([id, alt]) => S({ id, aspect: '4:3', alt, use: 'A still behind the newscast', optional: true })),
  // the player's desk from straight above, asked for by ui/kit/deskset.js alone and never by plate(): the surface and the
  // light on paper hold the morning (frames: afternoon, dusk, night), the loose things the day (frame: lamp)
  ...[['above', "The player's desk from straight above: a green leather pad on walnut, a lamp, a pen and spectacles"], ['paper', 'The light that falls on paper on that desk'],
    ['telephone', 'A black dial telephone'], ['keys', 'A ring of keys with a leather tab'], ['cup', 'A cup of black coffee on its saucer'], ['folder', 'A closed manila folder'],
    ['diary', 'A desk diary lying open, nothing written in it'], ['plate', 'A small blank brass plate on two screws'], ['plate-cracked', 'The same brass plate, cracked across'],
    ['plate-gone', 'Two screw holes and a paler patch where a plate was'], ['print-back', 'A photograph lying on its face'], ['drawer', 'The front of a desk drawer with its brass pull'],
    ['newspaper', 'A folded newspaper with no words on it'], ['tag', 'A small blank manila tag on a string'],
  ].map(([k, alt]) => S({ id: `desk-${k}`, aspect: k === 'above' || k === 'paper' ? '11:5' : '1:1', camera: 'desk', optional: true, alt, use: "The player's desk (ui/kit/deskset.js)", hour: k === 'above' || k === 'paper' ? 'morning' : 'day' })),
  S({ id: 'favicon-32', aspect: '1:1', camera: null, optional: true, alt: '', use: 'The browser tab' }),
];

/** Hand the slot list to the slot function (an array of {id, family, aspect, alt, fallback, tint, optional, ...}). */
export function setPlateManifest(list, opts = {}) {
  SLOTS = new Map((Array.isArray(list) ? list : []).filter((e) => e && typeof e.id === 'string').map((e) => [e.id, e]));
  if (opts.base != null) BASE = String(opts.base);
}
/** Hand over the file index ({v: 1, files: {<slot id>: {files, webp, w, h, focal, avg, tall, ...}}}); anything else empties it. */
export function setPlateFiles(index, opts = {}) {
  const files = index && typeof index === 'object' && index.v === 1 && index.files && typeof index.files === 'object' ? index.files : {};
  FILES = new Map(Object.entries(files).filter(([, f]) => f && typeof f === 'object'));
  // another frame of the same room (by lamp, or from a second place) answers to 'slot.frame'
  for (const [id, f] of [...FILES]) for (const [k, x] of Object.entries(f.frames || {})) if (x && typeof x === 'object') FILES.set(`${id}.${k}`, x);
  if (opts.base != null) BASE = String(opts.base);
}
// slots whose picture failed to load this session (a 404, a broken file): never asked again
const FAILED = new Set();
/** Record a slot id whose picture failed, so the next render follows its fallback and asks for nothing twice. */
export function markPlateFailed(id) { if (id) FAILED.add(String(id)); }
/** Forget the failures (tests only). */
export function resetPlateFailures() { FAILED.clear(); }
/** The slot list's entry for an id, or null. */
export const plateInfo = (id) => SLOTS.get(id) || frameInfo(id);
/** A frame's entry is its slot's, with the slot itself to fall back on. */
function frameInfo(id) {
  const base = typeof id === 'string' && id.includes('.') && FILES.has(id) ? SLOTS.get(id.slice(0, id.indexOf('.'))) : null;
  return base ? { ...base, id, fallback: base.id } : null;
}

const byWidth = (o) => Object.entries(o && typeof o === 'object' ? o : {}).map(([w, n]) => [Number(w), String(n)]).filter(([w, n]) => w > 0 && NAME.test(n)).sort((a, b) => a[0] - b[0]);
const held = (id) => { const f = FILES.get(id); return f && !FAILED.has(id) && byWidth(f.files).length ? f : null; };
/**
 * Which slot's photograph an id shows: its own, else the first in its fallback chain that holds one, else null.
 * A slot that is not in the slot list shows nothing, whatever the index says.
 */
export function plateShows(id) {
  const seen = new Set();
  for (let cur = id; typeof cur === 'string' && plateInfo(cur) && !seen.has(cur); cur = plateInfo(cur).fallback) {
    seen.add(cur);
    if (held(cur)) return cur;
  }
  return null;
}
/** The index entry behind plateShows(id) (w, h, focal, avg, season, hour, credit), or null. */
export const plateFile = (id) => { const s = plateShows(id); return s ? FILES.get(s) : null; };

const url = (n) => esc(`${BASE}gen/${n}`);
const f01 = (v) => (v !== null && Number.isFinite(Number(v)) ? Math.min(1, Math.max(0, Number(v))) : 0.5);
const posOf = (focal) => { const f = Array.isArray(focal) ? focal : [0.5, 0.5]; return `${Math.round(f01(f[0]) * 100)}% ${Math.round(f01(f[1]) * 100)}%`; };
const srcset = (list) => list.map(([w, n]) => `${url(n)} ${w}w`).join(', ');

/**
 * plate(id, { ratio, alt, treatment, sizes, className, eager, tall }) → html, or '' when the slot and its fallbacks
 * hold no photograph. eager: the first picture of a screen loads at once with high priority; every other is lazy.
 * ratio: '16:9' | '2:1' | '3:2' | '4:5' | '3:1' …, default the slot's aspect (else 3:2). treatment: 'plate' | 'wire'
 * | 'ink', default the slot's family ('duotone' is no longer a treatment and shows the colour slide).
 * tall: under 600 px the phone crop is asked for instead, where the file has one (the figure carries data-tall and
 * the caller's style sheet sets the phone ratio). The figure names the slot asked for (data-plate) and the slot
 * whose photograph it shows (data-shows).
 */
export function plate(id, opts = {}) {
  const e = plateInfo(id);
  const shows = plateShows(id);
  if (!e || !shows) return '';
  const f = FILES.get(shows), se = plateInfo(shows) || e;
  const fam = FAMILIES.has(e.family) ? e.family : 'plate';
  const treat = ['plate', 'wire', 'ink'].includes(opts.treatment) ? opts.treatment : fam;
  const ratio = RATIOS[opts.ratio || e.aspect] || '3 / 2';
  const alt = opts.alt ?? (shows === id ? e.alt : se.alt) ?? '';
  const { html, tall } = picture(f, { sizes: opts.sizes, tall: opts.tall, eager: opts.eager, alt, ratio: ratioNum(ratio) });
  const tint = HEX.test(e.tint || '') ? e.tint : TINTS[fam];
  const style = `aspect-ratio:${ratio};background-color:${tint};--pl-pos:${posOf(f.focal)}${tall ? `;--pl-pos-tall:${posOf(f.tall.focal)}` : ''}`;
  const cls = `pl pl--${treat}${opts.className ? ` ${esc(opts.className)}` : ''}`;
  return `<figure class="${cls}" style="${style}" data-plate="${esc(id)}" data-shows="${esc(shows)}"${e.optional ? ' data-optional' : ''}${tall ? ' data-tall' : ''}>${html}</figure>`;
}
/**
 * The <picture> of an index entry: { html, tall } (tall: the phone crop is among its sources). max caps the widths
 * offered (the title asks for 1280 first and for 1920 once the page is up); cls is the img's class.
 */
function picture(f, { sizes: asked, tall: wantTall, eager, alt = '', ratio = 0, max = 0, cls = 'pl-img' } = {}) {
  const cap = (list) => { const l = max ? list.filter(([w]) => w <= max) : list; return l.length ? l : list.slice(0, 1); };
  const all = cap(byWidth(f.files));
  const avif = all.filter(([, n]) => /\.avif$/i.test(n)), other = all.filter(([, n]) => !/\.avif$/i.test(n)), webp = byWidth(f.webp);
  // the one fallback file: the WebP, else a file that is not AVIF, else the AVIF nearest 1280
  const pick = (list) => (list.filter(([w]) => w <= 1280).pop() || list[0]);
  const fb = webp.length ? pick(webp) : other.length ? pick(other) : pick(avif);
  const sizes = esc(asked || '(max-width: 640px) 100vw, 800px');
  const w = Number(f.w) || all[all.length - 1][0], h = Number(f.h) || Math.round(w / (ratio || 1.5));
  const tallFiles = wantTall ? byWidth(f.tall?.files) : [];
  const tall = tallFiles.length ? `<source media="(max-width: 599px)" srcset="${srcset(tallFiles)}" sizes="100vw"${Number(f.tall.w) && Number(f.tall.h) ? ` width="${Number(f.tall.w)}" height="${Number(f.tall.h)}"` : ''}>` : '';
  const wide = avif.length ? `<source type="image/avif" srcset="${srcset(avif)}" sizes="${sizes}">` : '';
  const img = `<img class="${cls}" src="${url(fb[1])}" width="${w}" height="${h}" ${eager ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"'} decoding="async" alt="${esc(alt)}">`;
  return { html: `<picture>${tall}${wide}${img}</picture>`, tall: !!tall };
}
/**
 * How high a picture is held where a wide window shows only a strip of it: [the first arrival's strip, the half of it a
 * place seen before keeps], each the y of its object-position. Chosen by eye at 1280 x 800 and 1920 x 1080, so that the
 * strip still says what the picture is of: the clock and the spire of the Tower, the clock on the desk, the lit lamp,
 * the handles of the caucus door. A picture not named here is held on its own focal point.
 */
const HOLD = {
  'hill-summer': [.05, .125], 'hill-spring': [.08, .1], 'hill-autumn': [.27, .49], 'hill-winter': [.13, .3], 'hill-winter-day': [.61, .57], 'hill-night': [.08, .25], 'hill-dusk': [.1, .32],
  'title-hill': [.05, .125], 'title-hill-spring': [.26, .27], 'title-hill-autumn': [.27, .49], 'title-hill-winter': [.13, .3], 'title-hill-night': [.08, .25], 'title-hill-dusk': [.1, .32],
  'place-peace-tower': [.61, .62], 'place-centre-block': [.02, .15], 'room-mp-office': [.58, .47], 'room-mp-office.lamp': [.58, .47],
  'room-mp-office.day-2': [.76, .62], 'room-mp-office.lamp-2': [.76, .62],
  'win-night': [.27, .39], 'win-dusk': [.27, .39], 'win-morning': [.27, .41],
  'place-commons': [.48, .42], 'place-caucus-door': [.68, .65], 'event-division-lobby': [.68, .76], 'place-foyer': [.8, .74],
  'room-council-chamber': [.18, .3], 'room-union-hall': [.05, .15], 'room-boardroom': [.2, .17], 'room-lobby-lunch': [.45, .45], 'room-senate-office': [.06, .08],
  'room-backroom': [.45, .52], 'room-campaign-office': [.22, .2], 'room-constituency-office': [.62, .64], 'place-hot-room': [.08, .12],
  'event-convention-hall': [.28, .22], 'event-election-night': [.65, .55], 'event-hq-concession': [.6, .6], 'event-press-hall': [.4, .4], 'room-organiser': [.5, .5], 'event-debate-studio': [.3, .4], 'inst-press-club': [.08, .12],
};
/**
 * The photograph of a slot for the stage (ui/kit/director.js): { id, html, widths, w, h, focal, tall: { w, h, focal } |
 * null, strip, half, avg, season, hour }, id being the slot whose picture it is, or null when the slot and its fallbacks hold none.
 * The stage is decoration behind the page, so its picture has no alt text: the page's own heading names the place.
 */
export function stagePicture(id, { sizes = '100vw', max = 0, tall = true, eager = true } = {}) {
  const shows = plateShows(id);
  if (!shows) return null;
  const f = FILES.get(shows);
  const { html, tall: hasTall } = picture(f, { sizes, tall, eager, max, cls: 'st-img' });
  const pt = (v) => { const a = Array.isArray(v) ? v : [0.5, 0.5]; return [f01(a[0]), f01(a[1])]; };
  const widths = byWidth(f.files).map(([w]) => w);
  const w = Number(f.w) || widths[widths.length - 1], h = Number(f.h) || Math.round(w / 1.7778);
  return {
    id: shows, html, widths, w, h, focal: pt(f.focal),
    tall: hasTall ? { w: Number(f.tall.w) || 4, h: Number(f.tall.h) || 5, focal: pt(f.tall.focal) } : null,
    // a wide window's strip is five or nine times as wide as it is high: it is held on points of its own (HOLD)
    strip: pt(HOLD[shows] ? [f.focal?.[0], HOLD[shows][0]] : f.focal), half: pt(HOLD[shows] ? [f.focal?.[0], HOLD[shows][1]] : f.focal),
    avg: HEX.test(f.avg || '') ? f.avg : TINTS.plate, season: f.season || null, hour: f.hour || null,
  };
}
/**
 * shot(id) → the note by which a page names its own shot: an empty, hidden mark that asks for nothing. The director
 * reads the first one after each redraw and puts that slot's photograph on the stage in place of the scene's own
 * chain. '' when the slot and its fallbacks hold no photograph (the chain then answers).
 */
export const shot = (id) => (plateShows(id) ? `<i class="st-cue" data-shot="${esc(id)}" hidden></i>` : '');
/** plateBand(className, id, opts) → the picture in a band of its own, or '' when there is none (never an empty band). */
export function plateBand(className, id, opts = {}) {
  const fig = plate(id, opts);
  return fig ? `<div class="${esc(className)}" data-pl-wrap>${fig}</div>` : '';
}
// "16 / 9" → 1.777…
function ratioNum(r) { const [a, b] = String(r).split('/').map(Number); return a > 0 && b > 0 ? a / b : 0; }
