// Builds data/npcs-core.json: the verified real 1979 core cast (ARCH §4.2, DESIGN §11.3).
// Facts come from data/people-1979.json (SOURCE) and tools/cache/wiki-facts.json; characterization from
// tools/content/core-cast.mjs. Run after build-mps.mjs (ids and ridings must agree with npcs-mps.json).
import { data, writeData, confOf, yearOf } from './lib.mjs';
import { P79, WIKI, idOf, displayNameOf, wikiTitleOf, genderOf, bornOf, diedOf, birthplaceOf, realId, stripDisambig } from './people.mjs';
import { CORE } from './content/core-cast.mjs';

const GUARDRAILS = 'Play as the 1979 public figure; never invent private misconduct, health or family events.';
const FORBIDDEN_REAL_TRAITS = ['Drinker', 'Leaker', 'Gossip', 'Vain', 'Plotter'];
const mps = data('npcs-mps.json');
const mpBySource = new Map(mps.map((m) => [m.sourceId, m]));
const ministerBySource = new Map(P79.cabinet.ministers.map((m) => [m.personId, m]));
const provByPremier = new Map(P79.provinces.map((p) => [p.premier.personId, p]));
const LEADER_OF = { PC: 'npc_joe_clark', LIB: 'npc_pierre_trudeau', NDP: 'npc_ed_broadbent', SC: 'npc_fabien_roy' };
const PROV_NAME_TO_CODE = { Newfoundland: 'NL', 'Prince Edward Island': 'PE', 'Nova Scotia': 'NS', 'New Brunswick': 'NB', Quebec: 'QC', Ontario: 'ON', Manitoba: 'MB', Saskatchewan: 'SK', Alberta: 'AB', 'British Columbia': 'BC', Yukon: 'YT', 'Northwest Territories': 'NT' };

const MONTHS = { January: '01', February: '02', March: '03', April: '04', May: '05', June: '06', July: '07', August: '08', September: '09', October: '10', November: '11', December: '12' };
function isoFromText(t) {
  const m = String(t).match(/(\d{1,2}) (\w+) (\d{4})/);
  return m && MONTHS[m[2]] ? `${m[3]}-${MONTHS[m[2]]}-${m[1].padStart(2, '0')}` : null;
}

/** "Minister of Transport (4 June 1979 – 3 March 1980)" → {office, file, since, until, conf} */
function roleFromString(s, conf) {
  const dates = s.match(/\(([^()]*\d{4}[^()]*)\)\s*$/);
  const since = dates ? isoFromText(dates[1].split('–')[0]) : null;
  const until = dates && dates[1].includes('–') ? isoFromText(dates[1].split('–')[1]) : null;
  const title = s.replace(/\s*\([^()]*\d{4}[^()]*\)\s*$/, '').trim();
  let office = 'other', file = title;
  if (/^Prime Minister/.test(title)) { office = 'prime_minister'; file = null; }
  else if (/^Parliamentary Secretary/.test(title)) { office = 'parl_secretary'; file = null; return { office, file, since: '1979', conf: 'fairly_sure', note: 'department not given in the source' }; }
  else if (/^Minister of State/.test(title)) office = 'minister_of_state';
  else if (/^(Minister|Secretary of State|President of|Postmaster|Solicitor General|Leader of the Government)/.test(title)) office = 'minister';
  else if (/^Speaker/.test(title)) { office = 'speaker'; file = null; }
  else if (/^Leader of the Official Opposition/.test(title)) office = 'leader_of_the_opposition';
  else if (/^Leader,/.test(title)) { office = 'party_leader'; file = title.replace(/^Leader,\s*/, ''); }
  return { office, file, since: since || '1979', until, conf };
}

const out = [];
const seen = new Set();
for (const [key, c] of Object.entries(CORE)) {
  const isWiki = key.startsWith('wiki:');
  const pid = isWiki ? (c.key && P79.people[c.key] ? c.key : null) : key;
  const title = isWiki ? key.slice(5) : wikiTitleOf(pid, pid);
  if (!isWiki && !P79.people[pid]) throw new Error('core-cast key not in people-1979: ' + key);
  const w = WIKI[title] || WIKI[wikiTitleOf(pid, title)] || {};
  const name = pid ? displayNameOf(pid, title) : stripDisambig(title);
  const id = pid ? idOf(pid, name) : realId(name);
  if (seen.has(id)) throw new Error('duplicate core id ' + id);
  seen.add(id);
  const mp = pid ? mpBySource.get(pid) : null;
  const minister = pid ? ministerBySource.get(pid) : null;
  const premierOf = pid ? provByPremier.get(pid) : null;

  // ---- facts
  let born = null, bornDate = null, bornConf = '?';
  if (pid && P79.people[pid]) ({ born, bornDate, bornConf } = bornOf(pid));
  else if (w.birth_date) { bornDate = w.birth_date; born = yearOf(w.birth_date); bornConf = 'fairly_sure'; }
  const deathDate = (pid && diedOf(pid)) || w.death_date || null;
  let party = c.party !== undefined ? c.party : mp ? mp.party : premierOf ? ({ PC: 'PC', LIB: 'LIB', NDP: 'NDP' }[premierOf.premier.party] || 'OTH') : minister ? 'PC' : null;
  const prov = c.prov || (mp && mp.prov) || (premierOf && premierOf.code) || (minister && PROV_NAME_TO_CODE[minister.province]) || null;

  const roles = [];
  if (mp) roles.push({ office: 'mp', ridingId: mp.ridingId, file: mp.riding, since: '1979-05-22', conf: mp.conf.seat });
  if (mp) for (const r of mp.roles1979) roles.push(roleFromString(r, confOf(P79.mps.find((x) => x.personId === pid).confidence)));
  else if (minister) for (const p of minister.portfolios) roles.push({ office: /^Minister of State/.test(p.portfolio) ? 'minister_of_state' : 'minister', file: p.portfolio, since: isoFromText(p.start), until: isoFromText(p.end), conf: confOf(minister.confidence), house: 'Senate' });
  if (premierOf) roles.push({ office: 'premier', file: premierOf.province, since: String(premierOf.premier.since).slice(0, 10), conf: confOf(premierOf.confidence) });
  if (pid === 'edward-schreyer') roles.push({ office: 'governor_general', since: P79.governorGeneral.since, conf: confOf(P79.governorGeneral.confidence) });
  if (pid === 'bill-kempling') roles.push({ office: 'chief_government_whip', since: '1979', conf: confOf(P79.houseOfficers.chiefGovernmentWhip.confidence) });
  if (pid === 'allan-maceachen') roles.push({ office: 'opposition_house_leader', since: '1979-10-09', conf: 'fairly_sure' });
  if (pid === 'thomas-lefebvre') roles.push({ office: 'chief_opposition_whip', since: '1979-10-09', conf: 'fairly_sure' });
  if (pid === 'stanley-knowles') roles.push({ office: 'ndp_house_leader', since: 'before 1979', conf: 'fairly_sure' });
  if (pid === 'bob-rae') roles.push({ office: 'critic', file: 'Finance', since: '1979', conf: 'fairly_sure' });
  if (pid === 'robert-coates') roles.push({ office: 'party_president', file: 'PC national president', since: '1977', conf: 'fairly_sure' });
  if (pid === 'jean-drapeau') roles.push({ office: 'mayor', file: 'Montreal', since: '1960', conf: 'firm' });
  if (c.roles) roles.push(...c.roles);

  // ---- characterization checks (real-person rules)
  for (const t of c.traits) if (FORBIDDEN_REAL_TRAITS.includes(t)) throw new Error(`${id}: trait ${t} is not allowed for a real person`);
  const age1979 = born ? 1979 - born : null;
  const health = age1979 == null ? 85 : age1979 < 50 ? 88 : age1979 < 65 ? 80 : age1979 < 75 ? 72 : 62;
  const statsFull = { ...c.stats, integrity: Math.max(60, c.stats.integrity), health };

  const loyalties = [];
  const leader = party && LEADER_OF[party];
  if (leader && leader !== id && !premierOf && !['npc_brian_mulroney', 'npc_john_turner'].includes(id)) loyalties.push({ to: leader, kind: 'leader', strength: c.tier === 'S' ? 65 : 55, conf: 'est' });
  if (id === 'npc_brian_mulroney') loyalties.push({ to: 'npc_joe_clark', kind: 'leader', strength: 20, conf: 'est' });
  if (id === 'npc_john_turner') loyalties.push({ to: 'npc_pierre_trudeau', kind: 'leader', strength: 15, conf: 'est' });
  if (id === 'npc_robert_howie') loyalties.push({ to: 'npc_don_mazankowski', kind: 'patron', strength: 60, conf: 'est' });

  out.push({
    id,
    name,
    real: true,
    verified: pid ? 'wikipedia (people-1979.json)' : 'wikipedia (tools/cache/wiki-facts.json)',
    wiki: title,
    sourceId: pid,
    gender: pid ? genderOf(pid, title) : (w.pronouns && w.pronouns.she > w.pronouns.he ? 'f' : 'm'),
    born,
    bornDate,
    deathDate,
    tier: c.tier,
    anchor: c.anchor,
    status: c.status || 'active',
    party,
    partyName: c.partyName || null,
    prov,
    ridingId: mp ? mp.ridingId : null,
    offstage: !!c.offstage,
    roles,
    designRole: c.designRole || {},
    bio: { born, hometown: birthplaceOf(title) || birthplaceOf(wikiTitleOf(pid, title)), hometownNote: 'birthplace from the Wikipedia infobox', career: c.career, languages: c.languages },
    stats: statsFull,
    ideology: c.ideology,
    traits: c.traits,
    traitNote: c.traitNote || null,
    ambition: c.ambition,
    fear: c.fear,
    loyalties,
    factions: c.factions || [],
    voice: { ...c.voice, sampleInvented: true },
    guardrails: GUARDRAILS,
    realQuotes: c.realQuotes || [],
    hiddenRole: null,
    secrets: [],
    notes: c.notes || null,
    conf: {
      identity: pid ? confOf(P79.people[pid].bornConfidence === 'verified' ? 'verified' : 'single-source') : 'fairly_sure',
      born: bornConf,
      roles: 'see each role',
      characterization: 'est',
      ideology: 'est',
      stats: 'est',
      languages: 'est',
      voice: 'est (public register from research notes; sample lines invented)',
    },
  });
}
out.sort((a, b) => ({ S: 0, A: 1, B: 2 }[a.tier] - { S: 0, A: 1, B: 2 }[b.tier]) || (a.id < b.id ? -1 : 1));
writeData('npcs-core.json', out);
const byTier = out.reduce((o, n) => ((o[n.tier] = (o[n.tier] || 0) + 1), o), {});
console.log('npcs-core.json', out.length, 'people', byTier);
