// Writing kinds, rubric weights and result bands (DESIGN §5, §13.3, §13.4). Frozen.
const F = (o) => Object.freeze(o);

// §13.3 rubric weights by column (clarity, message, relevance, persuasion, audience_fit, authenticity).
export const RUBRIC = F({
  press: { clarity: 0.20, message: 0.20, relevance: 0.20, persuasion: 0.20, audience_fit: 0.15, authenticity: 0.05 },
  speech: { clarity: 0.15, message: 0.15, relevance: 0.20, persuasion: 0.30, audience_fit: 0.15, authenticity: 0.05 },
  qp: { clarity: 0.20, message: 0.15, relevance: 0.30, persuasion: 0.20, audience_fit: 0.10, authenticity: 0.05 },
  convention: { clarity: 0.15, message: 0.20, relevance: 0.15, persuasion: 0.35, audience_fit: 0.15, authenticity: 0 },
  news: { clarity: 0.20, message: 0.10, relevance: 0.30, persuasion: 0.15, audience_fit: 0.15, authenticity: 0.10 },
  memo: { clarity: 0.20, message: 0.15, relevance: 0.25, persuasion: 0.25, audience_fit: 0.15, authenticity: 0 },
});

/*
 * Document kinds (GAME_DOC_KINDS). base: effects at a Success (1×). wordBand: the brief; cap: the judged length.
 * pickup: whether the reach/pickup roll applies (§13.4). minBand: maiden speech never resolves below Muddle (§5.2).
 */
export const DOC_KINDS = F({
  press_release: { label: 'Press release', column: 'press', attr: 'media', wordBand: [150, 400], cap: 450, hours: 2, audience: 'riding weeklies and the wire', base: { local: 2, press: 1 }, pickup: true, channelBase: 'local' },
  caucus_speech: { label: 'Caucus speech', column: 'speech', attr: 'oratory', wordBand: [60, 300], cap: 300, hours: 1, audience: 'the national caucus (in camera)', base: { caucus: 3, 'leader.competence': 1 }, pickup: false, leak: 0.2 },
  caucus_submission: { label: 'Caucus committee submission', column: 'memo', attr: 'policy', wordBand: [200, 600], cap: 700, hours: 3, audience: 'the caucus committee', base: { caucus: 2, 'leader.competence': 2, file: 2 }, pickup: false, leak: 0.2 },
  so43: { label: 'S.O. 43 statement', column: 'speech', attr: 'oratory', wordBand: [40, 150], cap: 150, hours: 1, audience: 'the House and the local TV clip', base: { local: 2 }, pickup: true, channelBase: 'local' },
  maiden_speech: { label: 'Maiden speech', column: 'speech', attr: 'oratory', wordBand: [300, 800], cap: 800, hours: 3, audience: 'the House; the riding weekly prints it', base: { caucus: 3, local: 3 }, pickup: true, channelBase: 'local', minBand: 'muddle' },
  debate_speech: { label: 'Debate speech', column: 'speech', attr: 'oratory', wordBand: [300, 1200], cap: 1200, hours: 5, audience: 'the House', base: { caucus: 2, press: 2, profile: 1 }, pickup: true, channelBase: 'regional' },
  qp_question: { label: 'QP question', column: 'qp', attr: 'oratory', wordBand: [15, 90], cap: 90, hours: 3, audience: 'the House and the Gallery', base: { press: 3, profile: 2 }, pickup: true, channelBase: 'regional' },
  qp_supplementary: { label: 'QP supplementary', column: 'qp', attr: 'oratory', wordBand: [10, 90], cap: 90, hours: 0, audience: 'the House and the Gallery', base: {}, pickup: false },
  pitch_letter: { label: 'Pitch letter', column: 'memo', attr: 'policy', wordBand: [150, 500], cap: 600, hours: 1, audience: "the minister's office", base: { arcQuality: 1 }, pickup: false },
  statement: { label: 'Statement', column: 'press', attr: 'media', wordBand: [80, 300], cap: 350, hours: 1, audience: 'the press', base: { press: 1, local: 1 }, pickup: true, channelBase: 'local' },
  town_hall: { label: 'Town hall remarks', column: 'speech', attr: 'retail', wordBand: [150, 600], cap: 700, hours: 0, audience: 'a riding town hall', base: { local: 4 }, pickup: true, channelBase: 'local' },
  op_ed: { label: 'Op-ed', column: 'press', attr: 'media', wordBand: [600, 900], cap: 950, hours: 4, audience: 'a daily paper', base: { press: 3, profile: 2, file: 2 }, pickup: true, channelBase: 'regional' },
  news_story: { label: 'News story', column: 'news', attr: 'media', wordBand: [250, 800], cap: 900, hours: 3, audience: 'your outlet\'s readers', base: { profile: 2, press: 2 }, pickup: true, channelBase: 'regional' },
  column: { label: 'Column', column: 'news', attr: 'media', wordBand: [500, 900], cap: 1000, hours: 4, audience: 'your outlet\'s readers', base: { profile: 3, press: 1 }, pickup: true, channelBase: 'regional' },
  // policy conventions (owner, 7 Dec): a city's pitch to host, a resolution for the book, a floor speech, the leader's speech
  convention_pitch: { label: 'Convention bid pitch', column: 'memo', attr: 'policy', wordBand: [150, 400], cap: 450, hours: 3, audience: "the party's national executive", base: { partyBase: 1 }, pickup: false },
  convention_resolution: { label: 'Convention resolution', column: 'memo', attr: 'policy', wordBand: [60, 300], cap: 350, hours: 3, audience: 'the resolutions committee and the delegates', base: { partyBase: 1 }, pickup: false },
  convention_floor: { label: 'Convention floor speech', column: 'convention', attr: 'oratory', wordBand: [60, 200], cap: 230, hours: 0, audience: 'the delegates at the microphones of a party convention', base: { partyBase: 1 }, pickup: false },
  leader_speech: { label: "Leader's convention speech", column: 'convention', attr: 'oratory', wordBand: [300, 1300], cap: 1500, hours: 0, audience: 'the convention hall and the country watching', base: { profile: 2, press: 1 }, pickup: true, channelBase: 'national' },
  cabinet_memo: { label: 'Cabinet memo', column: 'memo', attr: 'policy', wordBand: [400, 1500], cap: 1600, hours: 6, audience: 'cabinet', base: { 'leader.competence': 2, caucus: 1, file: 2 }, pickup: false, later: true },
});

// §13.4 Score = 55·Q + 2.5·attr + 15 + traitMods + contextMods + rand(−6,+6).
export const SCORE = F({ q: 55, attr: 2.5, baseline: 15, noise: 6, fileBonus: 10, offFile: -10, newsFit: 10, anachronism: -15, factErrorPerQ: 0.15 });
export const BANDS = F([
  { id: 'triumph', min: 85, mult: 2, label: 'Triumph' },
  { id: 'success', min: 65, mult: 1, label: 'Success' },
  { id: 'muddle', min: 45, mult: 0.6, label: 'Muddle' },
  { id: 'flop', min: 25, mult: -0.5, label: 'Flop' },
  { id: 'backfire', min: -1, mult: -0.5, label: 'Backfire', gaffe: { press: [-15, -8] } },
]);
export const DESK_MULT = 0.5;   // desk reads and aide drafts: fixed 0.5×, never Flop or Backfire (§14.6)

// §13.4 reach and pickup.
export const REACH = F({ local: 1.0, regional: 1.6, wire: 2.4, national: 4.0 });
export const PICKUP = F({ base: 0.05, e: 0.30, hook: 0.15, profile: 0.10, cap: 0.55, exponent: 1.6, profileK: 1.5, repeatDecay: 0.6 });
export const WEEKLY_WRITING_CAP = F({ profileNational: 3, localRiding: 6 });
export const QP = F({ clipPickupBase: 0.10, clipPickupClip: 0.35, clipProfile: 3 });
export const TRAIT_MODS = F({ silver_tongue: { spoken: 8 }, telegenic: { tv: 6 }, steady_hand: { crisis: 6 } });
export const SPOKEN = ['caucus_speech', 'so43', 'maiden_speech', 'debate_speech', 'qp_question', 'qp_supplementary', 'town_hall', 'convention_floor', 'leader_speech'];
