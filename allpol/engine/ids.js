// AllPol stable ids (ARCH.md §4.3). Written in Stage 1 (architect) and binding for every package:
// ENGINE, CONTENT (data builders), ART (portrait index, hand-tuned looks) and CLIENT all derive ids here,
// so they can work in parallel and still agree. Pure, no imports, runs in Node, browser and Worker.
//
// Owner after Stage 1: ENGINE. Changing an existing rule breaks saves and data: add, never rename.

/** Fold accents and punctuation: "Roch La Salle" -> "roch_la_salle", "Lévesque" -> "levesque". */
export function slug(text) {
  return String(text)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')        // strip combining accents
    .replace(/\s*\([^)]*\)\s*/g, ' ')        // drop Wikipedia disambiguators: "Gordon Taylor (politician)"
    .toLowerCase()
    .replace(/['’.]/g, '')                   // O'Neil -> oneil, J.-P. -> jp
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Real people (anyone with real:true): "npc_" + slug(display name).
 * Collisions between two real people with the same display name are resolved by the data builder
 * (CONTENT tools/) appending "_" + lower-case province code, e.g. npc_john_smith_on. The builder
 * records every such case in data/VERIFICATION.md; ART's portrait index uses the final ids from data.
 */
export const realId = (displayName, provCode = null) =>
  'npc_' + slug(displayName) + (provCode ? '_' + String(provCode).toLowerCase() : '');

/** Authored fictional people (reporters, the regional deputy whip, lobbyists): "fic_" + slug(name). */
export const fictionalId = (name) => 'fic_' + slug(name);

/** People generated at run time (riding staff, notables, local rival, by-election candidates). */
export const generatedId = (n) => 'gen_' + String(n).padStart(4, '0');

/** The player character(s): pc_0 first; successors pc_1, pc_2 … (M2+). */
export const playerId = (n = 0) => 'pc_' + n;

export const PROVINCES = ['NL', 'PE', 'NS', 'NB', 'QC', 'ON', 'MB', 'SK', 'AB', 'BC', 'YT', 'NT'];

/**
 * Ridings: province code + "-" + 3-digit index in alphabetical order of the 1976 Representation Order
 * name within the province (sorted with slug() so accents do not reorder), starting at 001.
 * Example: the first Alberta riding alphabetically is AB-001. Never renumbered.
 */
export function ridingIds(ridings) {
  const byProv = {};
  for (const r of ridings) (byProv[r.provinceCode] ||= []).push(r);
  const out = new Map();
  for (const [prov, list] of Object.entries(byProv)) {
    list
      .slice()
      .sort((a, b) => (slug(a.name) < slug(b.name) ? -1 : slug(a.name) > slug(b.name) ? 1 : 0))
      .forEach((r, i) => out.set(r, `${prov}-${String(i + 1).padStart(3, '0')}`));
  }
  return out; // Map(record -> id)
}

/** Kind of person from an id, for the UI and the validators. */
export function personKind(id) {
  if (typeof id !== 'string') return null;
  if (id.startsWith('npc_')) return 'real';
  if (id.startsWith('fic_')) return 'fictional';
  if (id.startsWith('gen_')) return 'generated';
  if (id.startsWith('pc_')) return 'player';
  return null;
}

export const PARTIES = ['PC', 'LIB', 'NDP', 'SC', 'OTH'];
