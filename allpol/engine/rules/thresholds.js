// Ranges and thresholds (DESIGN §4.2–§4.5, §6.2, §10A.2). Frozen.
const F = (o) => Object.freeze(o);

// §4.2/§4.4 meter ranges, keyed by the path under player.meters.
export const METER_RANGES = F({
  local: [0, 100], caucus: [0, 100], whip: [-100, 100], 'leader.loyalty': [0, 100], 'leader.competence': [0, 100],
  'leader.liability': [0, 100], press: [0, 100], profile: [0, 100], fav: [-50, 50], partyBase: [0, 100], intl: [0, 100],
  stress: [0, 100], health: [0, 100], family: [0, 100],
});
export const METER_LABELS = F({
  local: 'Local', caucus: 'Caucus', whip: 'Whip', 'leader.loyalty': 'Leader: loyalty', 'leader.competence': 'Leader: competence',
  'leader.liability': 'Leader: liability', press: 'Press', profile: 'Profile', fav: 'Favourability', partyBase: 'Party base',
  intl: 'International', stress: 'Stress', health: 'Health', family: 'Family', rumour: 'Rumour', evidence: 'Evidence', nerve: 'Nerve',
  association: 'Association health',
});
// Meters where lower is better (no stat curve on increases; the curve applies to the "good" direction).
export const LOWER_IS_BETTER = F(['leader.liability', 'stress']);

// §4.5 regard labels (shown instead of numbers). band5 index 0..4.
export const REGARD_LABELS = F([
  { label: 'Enemy', max: -60 },
  { label: 'Cold', max: -20 },
  { label: 'Neutral', max: 19.999 },
  { label: 'Warm', max: 59.999 },
  { label: 'Ally', max: 100 },
]);
export const TRUST_RANGE_BELOW = 40;   // below this trust, the player sees a range, not a label
export const RANGE_HALF_WIDTH = 15;

// §4.5 confidence bars and thresholds (same for every bar).
export const BARS = F({ warn: 30, collapse: 15, recover: 30 });
export const PATRONS = F(['leader', 'whip', 'caucus', 'association', 'constituents', 'donors']);
export const PATRON_LABELS = F({ leader: 'Leader', whip: 'Whip', caucus: 'Caucus', association: 'Riding association', constituents: 'Constituents', donors: 'Donors' });
export const OBJECTIVE_REWARD = F({ min: 8, max: 15, missed: -3 });

// §6.2 hard gates (M1a posts plus tier 1 for the continuation sims).
export const GATES = F({
  tier05: { weeks: 8, accomplishments: 0, whip: 0, orObjectiveSet: true },
  prized_committee: { weeks: 8, accomplishments: 0, whip: 10 },
  regional_chair: { weeks: 26, accomplishments: 1 },
  tier1: { weeks: 26, accomplishments: 1, leaderCompetence: 40, whip: 20, noMajorScandalWeeks: 26, rumourBelow: 5 },
});
export const POSTS = F({
  caucus_committee_secretary: { tier: 0.5, label: 'Caucus committee secretary' },
  special_committee_seat: { tier: 0.5, label: 'Special committee seat' },
  deputy_regional_chair: { tier: 0.5, label: 'Deputy regional caucus chair' },
  bill_lead: { tier: 0.5, label: 'Government lead on a bill in committee' },
  prized_committee: { tier: 1, label: 'Seat on a prized committee' },
  regional_chair: { tier: 1, label: 'Regional caucus chair' },
  parl_secretary: { tier: 1, label: 'Parliamentary secretary' },
  critic: { tier: 1, label: 'Critic (minor file)' },
  committee_member: { tier: 0, label: 'Committee member' },
  // the ministry (careers batch 6): a minister of state first, then a portfolio of one's own
  minister_of_state: { tier: 2, label: 'Minister of State' },
  minister: { tier: 3, label: 'Minister with a portfolio' },
});
// §6.2 the cabinet gates: a tier-1 post held, the leader's regard, merit; a portfolio after time as minister of state
export const CABINET = F({ stateMerit: 38, portfolioMerit: 44, leaderScore: 45, tier1Weeks: 13, stateWeeks: 20, dropLeaderScore: 22, shuffleWeeks: 26 });

// §10A.2 the one threshold table.
export const RUMOUR = F({ questions: 3, suspected: 5, pressure: 7, outOfCaucus: 8, unelectable: 10, decayCleanWeeks: 8 });
export const EVIDENCE = F({ investigation: 5, charges: 8 });
export const RUMOUR_EFFECTS = F({
  3: { donorYield: 0.9, gossipFirst: true },
  5: { share: -2.5, caucusNow: -10, caucusWeekly: -1, donorYield: 0.75, offSlates: true, stigma: 'widely_suspected' },
  7: { stepAside: true, donorsCut: 0.3 },
  8: { outOfCaucus: true, stigma: 'under_a_cloud' },
  10: { unelectable: -5 },
});
