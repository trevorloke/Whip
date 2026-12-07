// Parties are data (owner answers 17–18, 5 Dec 2026). The engine never hard-codes the four 1979 parties:
// seats, polls, the House, caucus, the press and the GM all iterate over the party registry in the state.
// data/parties.json (CONTENT) overrides these defaults when present. Colours are the period colours ART uses;
// the four 1979 parties' badges are their real period logos (art/emblems.js, assets/logos/).
const F = (o) => Object.freeze(o);

/** Party definitions at 4 June 1979. `real: true` parties use their real names; status per the 1979 House. */
export const DEFAULT_PARTIES = F({
  PC: { id: 'PC', name: 'Progressive Conservative Party of Canada', short: 'PC', nickname: 'Tories', colour: '#1f4e9c', founded: 1942, real: true,
    status: 'active', delegates: 3000, supermajority: 2 / 3, ideology: { econ: 30, fed: 35, quebec: -5, energy: 40, social: 20, continental: 25 }, conf: 'firm' },
  LIB: { id: 'LIB', name: 'Liberal Party of Canada', short: 'Liberal', nickname: 'Grits', colour: '#c8102e', founded: 1867, real: true,
    status: 'active', delegates: 3300, supermajority: 2 / 3, ideology: { econ: -5, fed: -40, quebec: -50, energy: -35, social: -10, continental: -20 }, conf: 'firm' },
  NDP: { id: 'NDP', name: 'New Democratic Party', short: 'NDP', nickname: 'Dippers', colour: '#f37021', founded: 1961, real: true,
    status: 'active', delegates: 1800, supermajority: 2 / 3, ideology: { econ: -65, fed: -10, quebec: -15, energy: -60, social: -40, continental: -60 }, conf: 'firm' },
  SC: { id: 'SC', name: 'Social Credit Party of Canada (Ralliement créditiste)', short: 'Social Credit', nickname: 'Créditistes', colour: '#2e8b3a', founded: 1935, real: true,
    status: 'no_status', delegates: 600, supermajority: 2 / 3, ideology: { econ: 10, fed: 55, quebec: 25, energy: 0, social: 55, continental: 0 }, conf: 'firm' },
  OTH: { id: 'OTH', name: 'Independents and minor parties', short: 'Other', nickname: 'Others', colour: '#777777', founded: null, real: false,
    status: 'bloc', delegates: 0, supermajority: null, ideology: { econ: 0, fed: 0, quebec: 0, energy: 0, social: 0, continental: 0 }, conf: 'design' },
});

/** Official party status in the House: 12 seats [verified: Social Credit Party of Canada]. */
export const PARTY_STATUS_SEATS = 12;

// Emergence pressures (owner answer 17): slow meters per region and cause; most fade without a party forming.
// Values are design values; the sims report how often a party forms (target: about once per decade at most).
export const PRESSURE = F({
  causes: {
    western_alienation: { regions: ['Prairies', 'BC'], label: 'Western alienation', template: 'western_protest' },
    quebec_split: { regions: ['Quebec'], label: 'A Quebec breakaway', template: 'quebec_bloc' },
    single_issue: { regions: ['Ontario', 'BC', 'Atlantic', 'Prairies', 'Quebec'], label: 'A single-issue movement', template: 'green' },
    maritime_rights: { regions: ['Atlantic'], label: 'Maritime rights', template: 'regional_protest' },
    collapse: { regions: ['Ontario', 'Quebec', 'Prairies', 'BC', 'Atlantic'], label: "A big party's collapse", template: 'successor' },
  },
  decayPerMonth: 3,           // points a month with no input
  formAt: 100,                // a party can form only at 100
  formChancePerMonth: 0.15,   // once at 100, the monthly chance it actually forms (charisma, money, a founder)
  minWeeksBetween: 520,       // at most one emergence, merger or death a decade (owner: "once per decade or less")
  defunctAfterWeeks: 104,     // a party with no seats and < 1% for two years folds
  defunctPollBelow: 1,
});

/** Templates for parties that can emerge. Names are generic game names [design], never a real party's. */
export const EMERGENT_TEMPLATES = F({
  western_protest: { short: 'Western Reform', name: 'Western Reform Movement', colour: '#008b8b', regions: ['Prairies', 'BC'],
    ideology: { econ: 55, fed: 70, quebec: -30, energy: 80, social: 50, continental: 40 }, startShare: { Prairies: 0.08, BC: 0.05 }, delegates: 900 },
  quebec_bloc: { short: 'Bloc', name: 'Rassemblement québécois', colour: '#3aa0d8', regions: ['Quebec'],
    ideology: { econ: -20, fed: 70, quebec: 85, energy: 0, social: -10, continental: 0 }, startShare: { Quebec: 0.12 }, delegates: 1200 },
  green: { short: 'Green', name: 'Ecology Party', colour: '#4caf50', regions: ['BC', 'Ontario'],
    ideology: { econ: -30, fed: 0, quebec: 0, energy: -70, social: -30, continental: -30 }, startShare: { BC: 0.02, Ontario: 0.01 }, delegates: 300 },
  regional_protest: { short: 'Maritime Rights', name: 'Maritime Rights Party', colour: '#8b5a2b', regions: ['Atlantic'],
    ideology: { econ: -10, fed: 60, quebec: -20, energy: 0, social: 30, continental: 0 }, startShare: { Atlantic: 0.05 }, delegates: 400 },
  successor: { short: 'Independents', name: 'Independent Movement', colour: '#999999', regions: [],
    ideology: { econ: 0, fed: 0, quebec: 0, energy: 0, social: 0, continental: 0 }, startShare: {}, delegates: 300 },
});

// Mergers (owner answer 18): a negotiated agreement, then a supermajority at BOTH conventions, delegate by delegate.
export const MERGER = F({
  defaultThreshold: 2 / 3,
  terms: {
    name: { label: 'The new name', weight: 1 },
    leader_rules: { label: 'Leader selection rules', weight: 1 },
    constitution: { label: 'Constitution', weight: 0.5 },
    policy: { label: 'Policy declaration', weight: 1.5 },
    assets_debts: { label: 'Assets and debts', weight: 0.5 },
    ridings: { label: 'Riding associations', weight: 1 },
    sitting_mps: { label: 'How sitting MPs are treated', weight: 1 },
  },
  baseSupport: 0.55,          // a delegate's base chance of voting yes before distance, terms and whipping (design value)
  distancePenalty: 1.2,       // × ideological distance between the parties (0–1)
  leaderEndorse: 0.12,        // when the leader endorses
  whipPerUnit: 0.02,          // per unit of player/organizer whipping, capped
  whipCap: 0.12,
  holdoutDistance: 0.35,      // an MP farther than this from the merged party may sit as an independent / rump
  shareRetention: 0.88,       // share of the two parties' combined vote the merged party keeps (design value)
  failFallout: { discontent: 15, splinterPressure: 40 },
});
