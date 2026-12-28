// THE NUMBERS. Everything a designer may tune is in this one file. See SPEC.md for the words.
export const CLAIMS = ['riding', 'assoc', 'house', 'file', 'caucus', 'press'];      // six claims on the working hours
export const ALL = [...CLAIMS, 'home'];                                             // the seventh is home: what is left
export const LABEL = { riding: 'The riding', assoc: 'The association', house: 'The House', file: 'The committee and the file', caucus: 'The caucus room', press: 'The Gallery', home: 'Home' };
// where each claim's standing lives in the engine (whip is -100..100, read as 0..100)
export const METER = { riding: 'local', assoc: 'association', house: 'whip', file: 'leader.competence', caucus: 'caucus', press: 'press', home: 'family' };
export const ATTR = { riding: 'retail', assoc: 'organization', house: 'oratory', file: 'policy', caucus: 'backroom', press: 'media' };
export const SIDE = { riding: 'home', assoc: 'home', house: 'hill', file: 'hill', caucus: 'hill', press: 'hill' };

export const RULES = {
  hours: 112,
  // hours each claim asks for in a week when it stands at 50 out of 100
  base: {
    mp: {
      sitting: { riding: 28, assoc: 11, house: 22, file: 18, caucus: 11, press: 8, home: 32 },
      recess: { riding: 38, assoc: 13, house: 0, file: 13, caucus: 8, press: 8, home: 32 },
      campaign: { riding: 62, assoc: 8, house: 0, file: 0, caucus: 4, press: 10, home: 30 },
    },
    candidate: {
      sitting: { riding: 38, assoc: 16, house: 0, file: 0, caucus: 11, press: 10, home: 32 },
      recess: { riding: 38, assoc: 16, house: 0, file: 0, caucus: 11, press: 10, home: 32 },
      campaign: { riding: 64, assoc: 10, house: 0, file: 0, caucus: 4, press: 10, home: 30 },
    },
  },
  living: 14,                 // out of the House you must earn a living: hours a week
  askAtZero: 0.10,            // a claim at 0 still asks for a tenth; at 50 the base; at 100 it asks 1.9 times the base
  gain: { riding: 0.20, assoc: 0.30, house: 0.20, file: 0.22, caucus: 0.30, press: 0.30, home: 0.20 }, // points per hour over or under the ask
  capWeek: 6,                 // most a claim can move in a week from hours
  skill: (a) => 0.85 + 0.03 * a,
  staffHours: (skill) => 6 + skill,       // each of the two staffers covers this much, on the riding and on the file
  // repeating: hours above the base count for less each week you push the same claim again (shown on the claim)
  worn: { pushAt: 1.25, perWeek: 0.08, floor: 0.4, max: 8 },
  // the two staff weeks: each staffer gives their own claims the ask and this much of the base on top, weakest claim first; the rest get an even share of what is left
  proposal: { rest: 27, restAt: 50, restMore: 38, holdAt: 75, ease: -0.6, home: { riding: 0.28, assoc: 0.4 }, homeCampaign: { riding: 0.3 }, hill: { house: 0.12, file: 0.28, caucus: 0.2 }, party: { press: 0.4, caucus: 0.4 }, campaign: { press: 0.2, caucus: 0.2 }, other: { press: 0.9 }, meetingPush: 0.3 },
  // tiredness: a slow stock, 0..100
  strain: { rest: 32, perHour: 0.45, drift: -1, up: 9, down: -10, start: 12, coldHome: 30, coldRest: 0.75, breakAt: 60, breakTo: 30, breakWeeks: 2, breakHours: 56, breakHealth: 12 },
  tired: [ // two states, no meter: from, hours lost a week, work counts for, odds
    { from: 0, word: 'Rested', lost: 0, work: 1, odds: 0 },
    { from: 35, word: 'Tired', lost: 10, work: 0.92, odds: -0.1 },
  ],
  fixture: { hours: [8, 12], swing: [6, 9], odds: 0.62, perAttr: 0.04, perLevel: 1 / 400, consolation: 0.25, miss: 0.7, needs: 0.9, pressAt0: 0.7, pressPer: 0.0075, recessHill: 0.5, recessHome: 0.8, lo: 0.15, hi: 0.92, missRival: 4 },
  // the challenger for the nomination: strong where you are weak
  challenger: { a: 0.65, r: 0.45, top: 92, rate: 0.10, start: 30, fileAt: 58, writAt: 48, meeting: 8, writMeeting: 2, quietAfterWin: 52, quietStart: 14, resetWin: 18, afterDefeat: 10 },
  vote: { a: 0.5, aAt: 42, r: 0.2, rAt: 45, s: 0.4, sAt: 50, pushPerHour: 0.06, pushCap: 8, friend: 2, sd: 5 },
  reopen: { after: 16, assoc: 42, meeting: 8 },
  keepNomination: { assoc: 40, s: 60 },
  // the rival on the Hill: a real colleague who stands for the same posts, lawfully
  hillRival: { file: 0.35, caucus: 0.3, house: 0.3, top: 95, rate: 0.10, start: 45 },
  contest: { post: 0.35, caucus: 0.2, house: 0.25, press: 0.1, file: 0.1, tier: { 0.5: 46, 1: 64, 2: 71, 3: 77 }, s: 0.25, sdMine: 4, sdTheirs: 5, friend: 3, form: 7, minHouse: 35, first: 12, every: 13 },
  // what you hold: a line and a clock
  keep: { line: { 0: 25, 0.5: 32, 1: 40, 2: 46, 3: 52 }, house: 20, clock: 6, grace: 13, duty: { 0: 2, 0.5: 3, 1: 6, 2: 12, 3: 18 }, help: { 0: 0, 0.5: 0, 1: 0, 2: 2, 3: 4 } },
  // the leader's shuffle: what you hold is weighed against the rival again, on a date you can read
  review: { every: 26, edge: 0, from: 1 },
  committeeAgain: { file: 35, house: 35, every: 13 },
  friend: { start: 55, rate: 0.06, rateUp: 0.12, above: 20, favourEvery: 8, favourHours: 8, done: 10, missed: -9, line: 25, back: 40, needs: 0.9 },
  // what the riding remembers: a slow average of its standing; on the night 3 parts in 10 are now and 7 are remembered
  memory: { rate: 0.03, share: 0.3, at: 54, div: 2.6, cap: 10 },   // the tested paper had 59; 54 with the changed rules of B4
  election: { groundAt: 64, groundPer: 4, groundCap: 3, pressAt: 30, pressPer: 20, pressCap: 1 },
  seatOffer: { after: 26, caucus: 38, chance: 0.35, every: 13 },
};
export const POST_CLAIM = { committee_member: 'file', caucus_committee_secretary: 'caucus', special_committee_seat: 'file', deputy_regional_chair: 'caucus', bill_lead: 'file', prized_committee: 'file', regional_chair: 'caucus', parl_secretary: 'file', critic: 'file', front_critic: 'press', minister_of_state: 'file', minister: 'file' };
