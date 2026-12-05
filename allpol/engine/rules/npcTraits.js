// NPC traits, ideology priors and the action menu (DESIGN §11.3, §11.5; design-npcs-narrative.md §2.2–§3.2).
const F = (o) => Object.freeze(o);

// Keys are lower-case ids; data may use display names ("Grudge-holder"), normalized by npc.js traitKey().
export const NPC_TRAITS = F({
  ambitious: { drive: 20, plot: 1.2 },
  loyalist: { leaderLoyalty: 30, noRingleader: true, leakPenalty: -15 },
  maverick: { dissent: 3, media: 10 },
  clubbable: { socialRegard: 1.5, caucusInfluence: 10 },
  grudge_holder: { negHalfLife: 104 },
  forgiving: { negHalfLife: 13 },
  cautious: { caution: 1.5, neverDefect: true },
  gambler: { caution: 0.5 },
  showboat: { stealsCredit: 0.25 },
  policy_wonk: { substance: 1.5 },
  fixer: { broker: true },
  gossip: { leak: 0.4, leakWeeks: [1, 3] },
  leaker: { leak: 0.3, leakWeeks: [1, 2] },
  bilingual_champion: { frenchRegard: 1.25 },
  western_alienated: { westRegard: 1.5 },
  old_tory: { oldParty: true }, old_grit: { oldParty: true },
  drinker: { socialRegard: 1.2 },
  vain: { flattery: 5 },
  honest_broker: { reliability: 0.95 },
  plotter: { plotThreshold: 35 },
  machine_pol: { organization: 15 },
  tired: { drive: -30, retire: 2 },
  proud: {},
});
// Real people never leak confidences (§12.4 rule 6): leak traits are ignored for real:true.
export const LEAK_TRAITS = F(['gossip', 'leaker']);

// §2.3 party ideology means and regional offsets (econ, fed, quebec, energy, social, continental).
export const AXES = F(['econ', 'fed', 'quebec', 'energy', 'social', 'continental']);
export const PARTY_IDEOLOGY = F({
  PC: { econ: 30, fed: 35, quebec: -5, energy: 40, social: 20, continental: 25 },
  LIB: { econ: -5, fed: -40, quebec: -50, energy: -35, social: -10, continental: -20 },
  NDP: { econ: -65, fed: -10, quebec: -15, energy: -60, social: -40, continental: -60 },
  SC: { econ: 10, fed: 55, quebec: 25, energy: 0, social: 55, continental: 0 },
  OTH: { econ: 0, fed: 0, quebec: 0, energy: 0, social: 0, continental: 0 },
});
export const REGION_OFFSETS = F({
  Prairies: { energy: 30, fed: 15 }, BC: { energy: 30, fed: 15 }, North: { energy: 10 },
  Quebec: { quebec: 20, fed: 15 }, Atlantic: { econ: -10, fed: -10 }, Ontario: {},
});
export const AXIS_WEIGHTS = F({ econ: 1.0, fed: 0.8, quebec: 1.0, energy: 0.8, social: 0.6, continental: 0.5 });

// §4.5 regard model.
export const REGARD = F({ sameParty: 40, distance: -50, halfLife: 26, weeklyCapAi: 6, lossCapPerPiece: -12 });
export const TRUST = F({ start: 40, sameParty: 5, keptMin: 3, keptMax: 8, brokenMin: 20, brokenMax: 40 });
export const MEMORY_SLOTS = F({ S: 12, A: 6, B: 3, C: 1 });

// §11.5 action menu; base fit by ambition target, risk and whether it targets the player. design values.
export const NPC_ACTIONS = F({
  lobby_post: { label: 'lobbies for a post', risk: 0.1, fit: { cabinet: 0.7, critic: 0.6, chair: 0.6, any: 0.4 }, public: false },
  work_riding: { label: 'works the riding', risk: 0.0, fit: { any: 0.42 }, public: false },
  build_network: { label: 'builds a network', risk: 0.05, fit: { leader: 0.7, any: 0.35 }, public: false },
  court_player: { label: 'courts you', risk: 0.05, fit: { any: 0.38 }, targetsPlayer: true, opener: true },
  undermine_rival: { label: 'undermines a rival', risk: 0.35, fit: { cabinet: 0.55, any: 0.3 }, targetsPlayer: 'maybe', gossip: true },
  policy_crusade: { label: 'launches a policy crusade', risk: 0.15, fit: { any: 0.4 }, public: true, gossip: true },
  go_to_media: { label: 'goes to the media', risk: 0.2, fit: { any: 0.3 }, public: true },
  seek_patronage: { label: 'seeks patronage', risk: 0.1, fit: { senate: 0.7, any: 0.2 } },
  keep_head_down: { label: 'keeps head down', risk: 0, fit: { any: 0.35 } },
});
export const ACT_THRESHOLD = 0.35;
export const PACING = F({ plotStepsPerParty: 1, targetPlayer: 2, gossip: 6, openersMin: 1, openersMax: 3 });
