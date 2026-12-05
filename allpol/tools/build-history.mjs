// Builds the time-and-history data (ARCH §4.2): calendar-1979.json, anchors-1979.json, branch-cards.json,
// issues-1979.json, factpack-1979.json, provinces.json, cities.json.
// Anchor weeks are computed from dates (week 1 = Mon 4 Jun 1979). Run after build-ridings and build-core.
import { data, writeData, weekOf, confOf } from './lib.mjs';
import { P79, idOf } from './people.mjs';
import { CALENDAR, ANCHORS, BRANCH_CARDS, ISSUES, FACTS } from './content/history.mjs';

const ridings = data('ridings.json');
const core = data('npcs-core.json');
const coreIds = new Set(core.map((n) => n.id));
const ridingByName = new Map(ridings.map((r) => [r.name, r]));

// ---- calendar
writeData('calendar-1979.json', {
  ...CALENDAR,
  sittingWeeks: CALENDAR.sittings.map((s) => ({ from: weekOf(s.from), to: weekOf(s.to) })),
  holidays: CALENDAR.holidays.map((h) => ({ ...h, week: weekOf(h.date) })),
  provincialElections: CALENDAR.provincialElections.map((e) => ({ ...e, week: weekOf(e.date) })),
  conf: 'firm for the dates marked firm; see each item',
});

// ---- anchors
const factIds = new Set(FACTS.map((f) => f[0]));
const anchors = ANCHORS.map((a) => {
  const out = { ...a, week: weekOf(a.date) };
  if (a.ridingName) {
    const r = ridingByName.get(a.ridingName);
    if (!r) throw new Error('anchor riding not found: ' + a.ridingName);
    out.ridingId = r.id;
  }
  if (a.regional && a.regional.ridingNames) {
    out.regional = { ...a.regional, ridingIds: a.regional.ridingNames.map((n) => { const r = ridingByName.get(n); if (!r) throw new Error('riding ' + n); return r.id; }) };
  }
  if (a.npcId && !coreIds.has(a.npcId)) throw new Error('anchor npc not in core: ' + a.npcId);
  for (const f of a.factIds) if (!factIds.has(f)) throw new Error('anchor fact missing: ' + f);
  return out;
});
writeData('anchors-1979.json', anchors);

writeData('branch-cards.json', BRANCH_CARDS);
writeData('issues-1979.json', ISSUES.map((i) => ({ ...i, liveWeek: weekOf(i.live), untilWeek: i.until ? weekOf(i.until) : null })));
writeData('factpack-1979.json', FACTS.map(([id, text, conf, src, topics]) => ({ id, text, conf, src, topics })));

// ---- provinces (schema and start state; M3 consumes)
const TEMPERATURE = { NL: 55, PE: 40, NS: 45, NB: 45, QC: 75, ON: 50, MB: 45, SK: 50, AB: 65, BC: 55, YT: 35, NT: 35 };
const PARTY_CODE = { PC: 'PC', LIB: 'LIB', NDP: 'NDP', PQ: 'PQ', 'Social Credit': 'BCSC' };
const provinces = P79.provinces.map((p) => ({
  code: p.code,
  name: p.province,
  seatsLegislature: p.seats,
  standings: p.standings,
  standingsAsOf: p.standingsAsOf,
  premier: { npcId: idOf(p.premier.personId, p.premier.name), name: p.premier.name, party: PARTY_CODE[p.premier.party] || p.premier.party, since: p.premier.since },
  oppositionLeader: p.oppositionLeader ? { name: p.oppositionLeader.name, party: p.oppositionLeader.party, npcId: p.oppositionLeader.personId ? idOf(p.oppositionLeader.personId, p.oppositionLeader.name) : null } : null,
  nextEvent: p.scheduled ? { ...p.scheduled } : null,
  nextElection: (CALENDAR.provincialElections.find((e) => e.prov === p.code && e.kind === 'general' && e.date > '1979-06-04') || {}).date || null,
  federalSeats: ridings.filter((r) => r.prov === p.code).length,
  temperature: TEMPERATURE[p.code],
  temperatureNote: 'federal-provincial temperature 0-100 (higher = more friction) [est]',
  conf: { identity: confOf(p.confidence), nextElection: 'fairly_sure', temperature: 'est' },
}));
for (const t of [{ code: 'YT', name: 'Yukon' }, { code: 'NT', name: 'Northwest Territories' }]) {
  provinces.push({ code: t.code, name: t.name, territory: true, seatsLegislature: null, standings: null, premier: null, oppositionLeader: null, nextEvent: null, nextElection: null, federalSeats: ridings.filter((r) => r.prov === t.code).length, temperature: TEMPERATURE[t.code], conf: { identity: 'firm', temperature: 'est' }, note: '1979 territorial government not modelled in M1a (NWT includes today\'s Nunavut)' });
}
for (const p of provinces) if (p.premier && !coreIds.has(p.premier.npcId)) throw new Error('premier not in core: ' + p.premier.npcId);
writeData('provinces.json', provinces);

// ---- cities
const cities = P79.cities.map((c) => ({
  id: 'CITY-' + c.city.toUpperCase().replace(/[^A-Z]+/g, '_').replace(/^_|_$/g, ''),
  name: c.city,
  prov: c.province,
  mayor: { name: c.mayorName || (c.mayor && c.mayor.name) || null, npcId: c.mayor && c.mayor.personId && coreIds.has(idOf(c.mayor.personId, c.mayor.name)) ? idOf(c.mayor.personId, c.mayor.name) : null },
  inOfficeSince: c.inOfficeSince || null,
  nextElection: c.nextElection || null,
  nextElectionNote: c.nextElectionNote || null,
  temperature: 40,
  conf: { mayor: confOf(c.confidence), temperature: 'est' },
}));
writeData('cities.json', cities);
console.log('calendar, anchors', anchors.length, 'branch cards', BRANCH_CARDS.length, 'issues', ISSUES.length, 'facts', FACTS.length, 'provinces', provinces.length, 'cities', cities.length);
console.log(anchors.map((a) => a.week + ' ' + a.id).join('\n'));
