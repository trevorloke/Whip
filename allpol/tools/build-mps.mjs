// Builds data/npcs-mps.json: one minimal record per MP elected on 22 May 1979 (282).
// Sources: data/people-1979.json (SOURCE; Wikipedia-verified member list, births) and
// tools/cache/wiki-facts.json (article titles, pronouns, birthplaces; extracted once from the research cache).
// Ids: engine/ids.js realId(display name). Collisions would get "_<prov>"; none exist on the current data.
import { ridingIds } from '../engine/ids.js';
import { data, writeData, confOf } from './lib.mjs';
import { P79, idOf, displayNameOf, wikiTitleOf, genderOf, bornOf, diedOf, WOMEN_1979 } from './people.mjs';

const ridings = data('ridings-1979.json');
const rid = ridingIds(ridings);
const ridingKey = (name, prov) => prov + '|' + name;
const ridingIdByKey = new Map(ridings.map((r) => [ridingKey(r.name, r.provinceCode), rid.get(r)]));

const out = [];
const seen = new Map();
for (const m of P79.mps) {
  const ridingId = ridingIdByKey.get(ridingKey(m.riding, m.provinceCode));
  if (!ridingId) throw new Error('No riding for ' + m.name + ' / ' + m.riding);
  const title = wikiTitleOf(m.personId, m.name);
  let id = idOf(m.personId, m.name);
  if (seen.has(id)) id = idOf(m.personId, m.name, m.provinceCode); // collision rule (ids.js)
  seen.set(id, m.personId);
  const b = bornOf(m.personId);
  const first = String(m.firstElected || '').match(/\d{4}/g) || [];
  out.push({
    id,
    name: displayNameOf(m.personId, m.name),
    real: true,
    verified: 'wikipedia',
    wiki: title,
    sourceId: m.personId,
    party: m.party,
    ridingId,
    riding: m.riding,
    prov: m.provinceCode,
    firstElected: first.length ? Number(first[0]) : null,
    firstElectedAll: first.map(Number),
    born: b.born,
    bornDate: b.bornDate,
    died: diedOf(m.personId),
    gender: genderOf(m.personId, title),
    tier: 'B',
    roles1979: m.roles1979,
    conf: { seat: confOf(m.confidence), born: b.bornConf, gender: WOMEN_1979.includes(m.personId) ? 'firm' : 'fairly_sure' },
  });
}
out.sort((a, b) => (a.ridingId < b.ridingId ? -1 : 1));
if (out.length !== 282) throw new Error('expected 282 MPs, got ' + out.length);
const women = out.filter((m) => m.gender === 'f').map((m) => m.name);
if (women.length !== 10) throw new Error('expected 10 women, got ' + women.length + ': ' + women.join(', '));
writeData('npcs-mps.json', out, { compactRows: true });
console.log('npcs-mps.json', out.length, 'MPs;', 'women:', women.join(', '), '; unknown gender:', out.filter((m) => m.gender === '?').map((m) => m.name));
