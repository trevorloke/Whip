// Character creation tables, transcribed from DESIGN §3 (revision 4). Frozen; keyed by stable ids.
const F = (o) => Object.freeze(o);

// §3.1 Start modes. Only backbench is enabled in M1a (the others are real options shown disabled).
export const START_MODES = F({
  backbench: { label: 'Backbench MP', bp: 50, enabled: true, arrives: null },
  activist: { label: 'Outsider: party activist', bp: 46, enabled: false, arrives: 'M2' },
  provincial: { label: 'Outsider: provincial member', bp: 44, enabled: false, arrives: 'M3' },
  councillor: { label: 'Outsider: city councillor', bp: 46, enabled: false, arrives: 'M6' },
  journalist: { label: 'Journalist', bp: 44, enabled: false, arrives: 'M4' },
});

// §3.2 Parties. PC enabled in M1a; the others arrive in M1b.
export const PARTY_INFO = F({
  PC: { label: 'Progressive Conservative', short: 'PC', seats: 136, difficulty: 'Normal', enabled: true, govt: true },
  LIB: { label: 'Liberal', short: 'Liberal', seats: 114, difficulty: 'Normal', enabled: true },
  NDP: { label: 'New Democratic', short: 'NDP', seats: 26, difficulty: 'Hard', enabled: true },
  SC: { label: 'Social Credit', short: 'Social Credit', seats: 6, difficulty: 'Very hard', enabled: true },
});

/** Parties whose rules let a member contest a sitting member's nomination (1979 practice: open conventions). */
export const NOMINATION_OPEN = F({ PC: true, LIB: true, NDP: true, SC: false });

// §3.3 Riding price by margin for your party.
export const RIDING_PRICE = F({ safe: 8, likely: 5, lean: 2, tossup: 0 });
export const RARE_VOICE = F({ maxSeatsInProvince: 3, refund: 3, regionNeed: 10, baseAtElection: -3 });

// §3.4 Age bands and prior service.
export const AGE = F({ min: 25, max: 68, bands: [
  { from: 25, to: 34, staminaCap: 10, profile: -5, note: 'Too young: −5 cabinet merit until 32' },
  { from: 35, to: 54, staminaCap: 9, profile: 0 },
  { from: 55, to: 68, staminaCap: 7, profile: 0, caucus: 5 },
] });
export const PRIOR_SERVICE = F({
  first: { label: 'First term, elected 1979', bp: 0, caucus: 0, seniorityYears: 0, accomplishment: false },
  second: { label: 'Second term, elected 1974', bp: 4, caucus: 10, seniorityYears: 2, accomplishment: true },
  veteran: { label: 'Veteran, 3+ terms', bp: 8, caucus: 20, seniorityYears: 6, accomplishment: true, tag: 'passed_over', leaderLoyalty: -10 },
});
export const FAMILY = F({ single: { family: null }, married: { family: 60 }, married_children: { family: 60 } });

// §3.5 Attributes: 1–10, start 3. Cumulative cost from 3; lowering refunds (max two lowered).
export const ATTRS = ['oratory', 'media', 'retail', 'organization', 'policy', 'backroom', 'stamina'];
export const ATTR_COST = F({ 1: -2, 2: -1, 3: 0, 4: 1, 5: 2, 6: 4, 7: 6, 8: 9, 9: 13, 10: 18 });
export const ATTR_MAX_LOWERED = 2;
// Languages 0–3; native free at 3; second language 1/3/6 BP for levels 1/2/3.
export const LANG_COST = F({ 0: 0, 1: 1, 2: 3, 3: 6 });

// §3.6 Backgrounds (second background at 2 BP gives half its effects).
export const BACKGROUNDS = F({
  lawyer: { label: 'Lawyer', bp: 2, attrs: { policy: 1, backroom: 1 }, donorsPerYear: 4000, ruralLocal: -2 },
  notaire: { label: 'Notaire / caisse populaire manager', bp: 2, attrs: { organization: 1 }, francoLocal: 5 },
  farmer: { label: 'Farmer / rancher', bp: 1, attrs: { retail: 1 }, groups: { farm: 2 }, ruralLocal: 5 },
  teacher: { label: 'Teacher / professor', bp: 1, attrs: { policy: 1 }, groups: { education: 1, labour: 1 }, tags: ['egghead'] },
  union: { label: 'Union organizer', bp: 1, attrs: { organization: 1 }, groups: { labour: 3, business: -2 } },
  small_business: { label: 'Small business owner', bp: 1, attrs: { organization: 1 }, groups: { business: 1 } },
  executive: { label: 'Corporate executive', bp: 3, donorsPerYear: 8000, groups: { business: 3, labour: -2 } },
  journalist: { label: 'Journalist / broadcaster', bp: 2, attrs: { media: 1 }, meters: { press: 10 } },
  municipal: { label: 'Municipal councillor / mayor', bp: 2, attrs: { retail: 1 }, meters: { local: 5 } },
  former_mla: { label: 'Former provincial MLA/MPP/MNA', bp: 3, attrs: { backroom: 1 }, provincialStanding: 15 },
  physician: { label: 'Physician / health professional', bp: 2, meters: { local: 5, profile: 3 } },
  clergy: { label: 'Clergy', bp: 1, attrs: { oratory: 1 }, groups: { churches: 2 } },
  veteran: { label: 'Military veteran', bp: 1, attrs: { stamina: 1 }, groups: { veterans: 3 }, files: { defence: 20 } },
  staffer: { label: 'Party staffer / organizer', bp: 2, attrs: { backroom: 1 }, meters: { caucus: 5, press: -5 }, tags: ['backroom_boy'] },
  fisher: { label: 'Fisher / resource worker', bp: 1, groups: { fisheries: 3 }, coastalLocal: 5 },
  activist: { label: 'Community / social activist', bp: 1, attrs: { retail: 1 }, groups: { community: 3 } },
  indigenous_leader: { label: 'Indigenous community leader', bp: 2, groups: { indigenous: 3 }, files: { indian_affairs: 30 } },
  oilpatch: { label: 'Oilpatch / Alberta business', bp: 2, groups: { energy: 3 }, donorsPerYear: 5000, ontarioLocal: -2 },
});

// §3.7 Traits. Positive cost BP (max 4); negative refund (max 3).
export const TRAITS = F({
  silver_tongue: { label: 'Silver Tongue', bp: 3, kind: '+' },
  telegenic: { label: 'Telegenic', bp: 3, kind: '+' },
  workhorse: { label: 'Workhorse', bp: 4, kind: '+' },
  thick_skin: { label: 'Thick Skin', bp: 3, kind: '+' },
  iron_constitution: { label: 'Iron Constitution', bp: 3, kind: '+' },
  networker: { label: 'Networker (Clubbable)', bp: 3, kind: '+' },
  fundraisers_touch: { label: "Fundraiser's Touch", bp: 3, kind: '+' },
  policy_wonk: { label: 'Policy Wonk', bp: 2, kind: '+' },
  local_legend: { label: 'Local Legend', bp: 3, kind: '+' },
  quick_study: { label: 'Quick Study', bp: 2, kind: '+' },
  party_loyalist: { label: 'Party Loyalist', bp: 2, kind: '+' },
  maverick: { label: 'Maverick', bp: 2, kind: '+' },
  steady_hand: { label: 'Steady Hand', bp: 2, kind: '+' },
  dynasty: { label: 'Family Name / Dynasty', bp: 4, kind: '+' },
  old_money: { label: 'Old Money', bp: 4, kind: '+' },
  humble_origins: { label: 'Humble Origins', bp: 1, kind: '+' },
  unflappable: { label: 'Unflappable', bp: 2, kind: '+' },
  bilingual_champion: { label: 'Bilingual Champion', bp: 2, kind: '+', requires: { en: 2, fr: 2 } },
  short_fuse: { label: 'Short Fuse', bp: -3, kind: '-' },
  gaffe_prone: { label: 'Gaffe-Prone', bp: -3, kind: '-' },
  aloof: { label: 'Aloof', bp: -2, kind: '-' },
  homebody: { label: 'Homebody', bp: -3, kind: '-' },
  poor_health: { label: 'Poor Health', bp: -3, kind: '-' },
  loose_lips: { label: 'Loose Lips', bp: -2, kind: '-' },
  stubborn: { label: 'Stubborn', bp: -2, kind: '-' },
  abrasive: { label: 'Abrasive', bp: -2, kind: '-' },
  indecisive: { label: 'Indecisive', bp: -2, kind: '-' },
  heavy_drinker: { label: 'Heavy Drinker', bp: -3, kind: '-' },
  vain: { label: 'Vain', bp: -1, kind: '-' },
  greedy: { label: 'Greedy', bp: -3, kind: '-' },
});
export const TRAIT_LIMITS = F({ positive: 4, negative: 3 });

// §3.8 Baggage: the 8 M1a items (ARCH §15 D9). refund in BP; exposure 0–100; hit before the response.
export const BAGGAGE = F({
  impaired_driving: { label: 'Old impaired-driving conviction', refund: 2, severity: 'minor', exposure: 20, hit: { press: -8, local: -5 } },
  bankruptcy: { label: 'Personal bankruptcy', refund: 2, severity: 'minor', exposure: 10, hit: { groups: { business: -2 } }, bars: { finance: 26 } },
  padded_cv: { label: 'Plagiarized thesis or padded CV', refund: 2, severity: 'minor', exposure: 15, hit: { press: -10 }, tag: 'credibility' },
  radical_record: { label: 'Youthful radical record', refund: 2, severity: 'minor', exposure: 25, hit: { press: -6 }, tag: 'rivals_lever' },
  nepotism: { label: 'Nepotism (a relative on staff)', refund: 2, severity: 'minor', exposure: 30, hit: { press: -8, whip: -5 } },
  failed_business: { label: 'Failed business, unpaid creditors', refund: 3, severity: 'major', exposure: 15, hit: { local: -10 } },
  expense_padding: { label: 'Expense padding at a former job', refund: 3, severity: 'major', exposure: 15, hit: { press: -12 }, policeChance: 0.2 },
  lightweight: { label: '"Lightweight"', refund: 2, severity: 'reputation', exposure: null, start: { press: -15 }, redemption: { press: 10 } },
});
export const BAGGAGE_LIMITS = F({ maxRefund: 15, maxGrave: 1, stackExposure: 5, patternExposure: 15 });

// §3.9 Skills.
export const SKILLS = F({
  procedure: { label: 'Parliamentary procedure', bp: 2 },
  file: { label: 'File mastery (one file at 40)', bp: 1, max: 3 },
  tv_training: { label: 'Television training', bp: 2 },
  campaign_mgmt: { label: 'Campaign management', bp: 2 },
  direct_mail: { label: 'Direct mail', bp: 2 },
  polling: { label: 'Polling literacy', bp: 1 },
  debating: { label: 'Debating', bp: 2 },
  negotiation: { label: 'Negotiation', bp: 2 },
});
export const FILES = ['energy', 'finance', 'agriculture', 'fisheries', 'health', 'defence', 'constitution', 'labour', 'transport',
  'regional_development', 'justice', 'external', 'indian_affairs', 'communications', 'environment', 'urban_affairs'];

// §3.10 Ambitions (pick 1–3, free).
export const AMBITIONS = F({
  pm: 'Prime Minister', leader: 'Leader of my party', finance_external: 'Finance or External Affairs', speaker: 'Speaker',
  premier: 'Premier of my province', mayor: 'Mayor of my city', build_party: 'Build the party in my province',
  socred_national: 'Make SoCred a national force', bring_home: 'Bring the Games / an agency / a base home',
  pass_bill: 'Pass my bill', constitution: 'Change the Constitution', serve_25: 'Serve 25 years',
  run_paper: 'Run the paper everyone reads', kingmaker: 'Kingmaker',
  win_seat: 'Win a seat in the House', scoop: 'Break the story everyone remembers', first_call: 'Be the first call they make', better_deal: 'A better deal for my people',
});

// §3.11 biography cap: composite +15, single outcome ±15%.
export const BIO_CAP = F({ composite: 15, outcomePct: 0.15 });
