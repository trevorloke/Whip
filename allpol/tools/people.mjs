// Real-people helpers shared by build-mps.mjs and build-core.mjs, so every real id in the data
// comes from one rule: engine/ids.js realId(displayName), where displayName is the person's
// Wikipedia article title without its disambiguator (the name the person was known by), falling
// back to the people-1979.json name. Example: people-1979 "Joseph Lambert" has the article
// "Adrien Lambert", the name he sat under, so his id is npc_adrien_lambert.
import { join } from 'node:path';
import { realId, slug } from '../engine/ids.js';
import { data, readJson, TOOLS, yearOf } from './lib.mjs';

export const P79 = data('people-1979.json');
export const WIKI = readJson(join(TOOLS, 'cache', 'wiki-facts.json'));

/** The ten women elected on 22 May 1979 (DESIGN §12.1: ten of 282). Cross-checked against the
 *  pronouns in each article's lead (tools/cache/wiki-facts.json) by tests/content. */
export const WOMEN_1979 = [
  'flora-macdonald', 'diane-stratas', 'jeanne-sauve', 'monique-begin', 'aideen-nicholson',
  'ursula-appolloni', 'celine-hervieux-payette', 'marie-therese-killens', 'margaret-mitchell', 'pauline-jewett',
];
const OTHER_WOMEN = ['marion-dewar', 'dorothy-wyatt', 'jane-bigelow'];
// Articles not in the research cache; men by their article titles and the 31st Parliament list (fairly_sure).
const MEN_NO_ARTICLE = ['Art Phillips', 'Geoffrey Scott (politician)', 'John Leslie Evans', 'Ian Watson (politician)'];

export function stripDisambig(title) {
  return String(title).replace(/\s*\([^)]*\)\s*$/, '').trim();
}

/** people-1979 "people" index entry for a personId, or null. */
export const personRec = (pid) => (pid && P79.people[pid]) || null;

export function wikiTitleOf(pid, fallbackName) {
  const r = personRec(pid);
  return (r && r.wikiTitle) || fallbackName;
}

export function displayNameOf(pid, fallbackName) {
  return stripDisambig(wikiTitleOf(pid, fallbackName));
}

export function idOf(pid, fallbackName, prov = null) {
  return realId(displayNameOf(pid, fallbackName), prov);
}

/** Gender: 'f' for the listed women, else 'm' when the article lead uses he/his, else '?'. */
export function genderOf(pid, title) {
  if (WOMEN_1979.includes(pid) || OTHER_WOMEN.includes(pid)) return 'f';
  if (MEN_NO_ARTICLE.includes(title)) return 'm';
  const w = WIKI[title];
  if (w && w.found) {
    if (w.pronouns.she > w.pronouns.he) return 'f';
    if (w.pronouns.he > 0) return 'm';
  }
  return '?';
}

export function bornOf(pid) {
  const r = personRec(pid);
  if (!r || !r.born) return { born: null, bornDate: null, bornConf: '?' };
  const full = /^\d{4}-\d{2}-\d{2}$/.test(r.born);
  return {
    born: yearOf(r.born),
    bornDate: full ? r.born : null,
    bornConf: r.bornConfidence === 'verified' ? 'firm' : r.bornConfidence === 'unverified' ? '?' : 'fairly_sure',
  };
}

export function diedOf(pid) {
  const r = personRec(pid);
  if (!r || !r.died) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(r.died) ? r.died : null;
}

export function birthplaceOf(title) {
  const w = WIKI[title];
  return (w && w.found && w.birth_place) || null;
}

export { slug, realId };
