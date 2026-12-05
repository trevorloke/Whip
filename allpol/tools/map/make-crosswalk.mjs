// Writes allpol/data/riding-ids-1976ro.json: the frozen riding id <-> exact ridings-1979.json name crosswalk for the
// 1976 Representation Order, plus the MCR 4020 map code of each riding and the map frames it is drawn in.
//
//   node allpol/tools/map/make-crosswalk.mjs            (writes the file)
//   node allpol/tools/map/make-crosswalk.mjs --check    (fails if the file is stale or an id would change)
//
// Ids follow ARCH §4.3 / engine/ids.js ridingIds(): province code + "-" + 3-digit index in slug order of the name
// within the province. They are computed once and then FROZEN in the crosswalk: a later name correction in
// ridings-1979.json must not renumber a province (it would break saves), so --check refuses any id change and the
// fix is to add an alias here instead. ridings-1979.json is read, never written.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ALLPOL = path.resolve(HERE, '../..');
const OUT = path.join(ALLPOL, 'data/riding-ids-1976ro.json');
const ridings = JSON.parse(fs.readFileSync(path.join(ALLPOL, 'data/ridings-1979.json'), 'utf8'));
const seeds = JSON.parse(fs.readFileSync(path.join(HERE, 'seeds-1976ro.json'), 'utf8')).seeds;

// same as engine/ids.js slug()
export function slug(text) {
  return String(text)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .toLowerCase()
    .replace(/['’.]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

// The order of the map codes printed on MCR 4020 (riding numbers 1..n per province, alphabetical as the
// Atlas's table sorted them). It differs from slug order in three ways, each confirmed against the printed sheet:
//  - "St." is filed as "Saint" (Ontario: St. Catharines 65, St. Paul's 66, Sarnia 67, Sault Ste. Marie 68;
//    Manitoba: St. Boniface 7, Selkirk-Interlake 8);
//  - Quebec Saint-/Sainte- names are filed by the word after the saint (Saint-Leonard-Anjou 64, Sainte-Marie 65,
//    Saint-Maurice 66, Saint-Michel 67);
//  - Lachine (29) is filed before Lac-Saint-Jean (30).
const ATLAS_EXCEPTIONS = [
  'ON: St. is filed as Saint (St. Catharines 65, St. Paul\'s 66, then Sarnia 67 ... Spadina 74)',
  'MB: St. Boniface 7 before Selkirk—Interlake 8',
  'QC: Saint-/Sainte- filed by the following word (Sainte-Marie 65 between Saint-Léonard—Anjou 64 and Saint-Maurice 66)',
  'QC: Lachine 29 before Lac-Saint-Jean 30',
];
const atlasKey = (n) =>
  n === 'Lachine'
    ? 'lac0'
    : slug(n.replace(/\bSt\.\s*/g, 'Saint ').replace(/\bSte\.\s*/g, 'Sainte ').replace(/^Sainte?-/, 'Saint ')).replace(/_/g, '');

// Other spellings of a riding's name (the sheet's own, or later official forms). Keyed by the exact data name.
const ALIASES = {
  Lasalle: ['LaSalle'], // MCR 4020 prints LaSalle
};
// A short label for crowded insets: compass words abbreviated in long names (the renderer breaks lines at em dashes).
export function shortName(name) {
  if (name.length <= 16) return name;
  return name
    .replace(/\bNorth\b/g, 'N.').replace(/\bSouth\b/g, 'S.').replace(/\bEast\b/g, 'E.').replace(/\bWest\b/g, 'W.')
    .replace(/\bCentre\b/g, 'Ctr').replace(/^Saint-/, 'St-').replace(/^Sainte-/, 'Ste-').replace(/—Saint-/g, '—St-');
}
// Names in French (for lang="fr" on the page): every Quebec riding but the English-named ones.
const ENGLISH_NAMED_QC = new Set(['Mount Royal']);
const nameLang = (r) => (r.provinceCode === 'QC' && !ENGLISH_NAMED_QC.has(r.name) ? 'fr' : 'en');

const PROV_ORDER = ['NL', 'PE', 'NS', 'NB', 'QC', 'ON', 'MB', 'SK', 'AB', 'BC', 'YT', 'NT'];
const TERRITORY_ATLAS = { 'YT-001': 89, 'NT-001': 99, 'NT-002': 100 }; // codes as printed on the sheet

const byProv = {};
for (const r of ridings) (byProv[r.provinceCode] ||= []).push(r);
const rows = [];
for (const prov of PROV_ORDER) {
  const list = byProv[prov] || [];
  const idOf = new Map();
  list
    .slice()
    .sort((a, b) => (slug(a.name) < slug(b.name) ? -1 : slug(a.name) > slug(b.name) ? 1 : 0))
    .forEach((r, i) => idOf.set(r, `${prov}-${String(i + 1).padStart(3, '0')}`));
  const atlasOf = new Map();
  list
    .slice()
    .sort((a, b) => (atlasKey(a.name) < atlasKey(b.name) ? -1 : 1))
    .forEach((r, i) => atlasOf.set(r, i + 1));
  for (const r of list) {
    const id = idOf.get(r);
    const frames = Object.entries(seeds)
      .filter(([, s]) => s.some((t) => t[2] === id))
      .map(([f]) => f);
    rows.push({
      id,
      name: r.name,
      short: shortName(r.name),
      lang: nameLang(r),
      province: r.provinceCode,
      atlasCode: TERRITORY_ATLAS[id] ?? atlasOf.get(r),
      frames,
      inset: frames.find((f) => f !== 'national') || null,
    });
  }
}
rows.sort((a, b) => (a.id < b.id ? -1 : 1));

const doc = {
  about:
    'Frozen riding ids for the 1976 Representation Order (282 ridings, elections of 1979, 1980 and 1984). ' +
    'id = province code + index in slug order of the name (engine/ids.js ridingIds()); name = the exact name in ' +
    'data/ridings-1979.json; short = a label for crowded maps; lang = the language of the name; atlasCode = the map code printed on Atlas of Canada MCR 4020; frames = where the riding ' +
    'is drawn in map/ridings-1976ro.topo.json ("national" and/or an urban inset); inset = the inset group. ' +
    'Generated by tools/map/make-crosswalk.mjs. Never renumber: add aliases instead.',
  representationOrder: '1976',
  count: rows.length,
  nameMatching: {
    exact: rows.length,
    manual: [],
    note: 'Every riding matched by exact name: ids are derived from ridings-1979.json itself. The only hand work is the Atlas map-code order (atlasOrderExceptions) and the seed points that place each riding on the scan (tools/map/seeds-1976ro.json).',
  },
  atlasOrderExceptions: ATLAS_EXCEPTIONS,
  ridings: rows.map((r) => ({ ...r, aliases: ALIASES[r.name] || [] })),
};

if (process.argv.includes('--check')) {
  const old = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  const oldBy = new Map(old.ridings.map((r) => [r.name, r.id]));
  const changed = rows.filter((r) => oldBy.has(r.name) && oldBy.get(r.name) !== r.id);
  if (changed.length) {
    console.error('ID CHANGE (would break saves): ' + changed.map((r) => `${r.name} ${oldBy.get(r.name)} -> ${r.id}`).join('; '));
    process.exit(1);
  }
  if (JSON.stringify(old) !== JSON.stringify(doc)) {
    console.error('riding-ids-1976ro.json is stale: run make-crosswalk.mjs');
    process.exit(1);
  }
  console.log('crosswalk up to date');
} else {
  const { ridings: list, ...head } = doc;
  const text = JSON.stringify(head, null, 1).replace(/\n}$/, ',\n "ridings": [\n') +
    list.map((r) => '  ' + JSON.stringify(r)).join(',\n') + '\n ]\n}\n';
  JSON.parse(text);
  fs.writeFileSync(OUT, text);
  console.log(`wrote ${OUT}: ${rows.length} ridings`);
}
