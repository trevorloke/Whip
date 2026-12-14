// Activities for M1a (DESIGN §5, §2.3; ids from ARCH §4.4). Hours are per use; effects are base values at
// a Success result and are resolved in engine/activities.js. Values marked "design value" are not in DESIGN
// verbatim and live here so the sims can tune them.
const F = (o) => Object.freeze(o);

// §2.3 Fixed blocks and hours.
// Owner rule 30: a member's week is far longer than 60 hours, and the game books none of them. The fixed events
// are invitations the player accepts or declines; unbooked hours are simply the player's own.
export const HOURS = F({
  base: 112, workhorse: 0, homebody: 0,   // owner rule 30: 7 x 16 h
  stress70: 0.9, stress85: 0.8,
  campaign: 112,
  unspentToRest: 0.5,
  unspentStressPerHour: -0.1, unspentStressCap: -4,   // idle hours rest a little, never a free cure (balance review)
  longHours: 80, stressPerHourOver: 0.5,
});
export const FIXED_SITTING = F({
  caucus: { label: 'National caucus (Wednesday)', hours: 3, skip: { caucus: -3, whip: -5 } },
  regional_caucus: { label: 'Regional caucus', hours: 1.5 },
  house_duty: { label: 'House duty (minority)', hours: 12, majority: 6, opposition: 6, socred: 4 },
});
export const FIXED_RECESS = F({
  caucus_phone: { label: 'Caucus by phone (optional)', hours: 1.5 },
});
// Travel band by region (§2.3); Ottawa area 0.
export const TRAVEL_BAND = F({ Ontario: 4, Quebec: 4, Atlantic: 8, Prairies: 10, BC: 12, North: 16 });
export const OTTAWA_AREA = ['Ottawa Centre', 'Ottawa West', 'Ottawa—Carleton', 'Ottawa—Vanier', 'Nepean—Carleton', 'Hull', 'Gatineau', 'Pontiac—Gatineau—Labelle', 'Lanark—Renfrew—Carleton'];

// §5 Diminishing returns on repeats in a rolling 4-week window (casework and House duty exempt).
export const REPEAT = F({ windowWeeks: 4, factors: [1, 0.7, 0.5, 0.35] });

/*
 * Activity table. hours: [min, max]; step 0.5 or 1. writes: the document kind the composer opens.
 * exempt: no repeat dampener (obligations, not levers; DESIGN names casework and House duty, the rest are a design value).
 * when: 'any' | 'sitting' | 'recess'. gov: government MPs only.
 */
export const ACTIVITIES = F({
  // Riding (§5.1)
  casework: { label: 'Casework', group: 'riding', hours: [2, 10], step: 1, exempt: true, when: 'any', attr: 'retail' },
  clinic: { label: 'Constituency clinic', group: 'riding', hours: [4, 4], step: 4, when: 'any', attr: 'retail', effects: { local: 2, group: 1 } },
  events_circuit: { label: 'Local events circuit', group: 'riding', hours: [3, 8], step: 1, money: [50, 200], when: 'any', attr: 'retail', effects: { localPer3h: 1, group: 1 }, fallFair: 1.3 },
  town_hall: { label: 'Town hall', group: 'riding', hours: [6, 6], step: 6, money: [300, 300], writes: 'town_hall', when: 'any', attr: 'retail', effects: { local: 4, group: 2 } },
  riding_exec: { label: 'Riding association executive', group: 'riding', hours: [2, 2], step: 2, when: 'any', attr: 'organization', effects: { association: 5 } },
  membership_drive: { label: 'Membership drive', group: 'riding', hours: [6, 6], step: 6, money: [500, 500], when: 'any', attr: 'organization', effects: { membersMin: 40, membersMax: 120 } },
  fundraising_calls: { label: 'Fundraising calls', group: 'riding', hours: [2, 6], step: 1, when: 'any', attr: 'organization', effects: { dollarsPerHour: 300, perOrg: 40, donorsPerHour: 1 } },
  door_knock: { label: 'Door-knocking', group: 'riding', hours: [4, 8], step: 2, when: 'any', attr: 'retail', effects: { localPer4h: 2 } },
  take_credit: { label: 'Take credit for an announcement', group: 'riding', hours: [3, 3], step: 3, gov: true, needsProject: true, when: 'any', attr: 'retail', effects: { local: 3, ministerRegard: 2 } },
  // Ottawa and the House (§5.2)
  house_duty_extra: { label: 'Extra House duty', group: 'ottawa', hours: [1, 8], step: 1, exempt: true, when: 'sitting', effects: { whipPer2h: 1 } },
  whip_duty: { label: "Whip's office duty (track absentees)", group: 'ottawa', hours: [1, 6], step: 1, exempt: true, when: 'sitting', effects: { whipPer2h: 1 } },
  so43: { label: 'S.O. 43 statement', group: 'ottawa', hours: [1, 1], step: 1, writes: 'so43', when: 'sitting', attr: 'oratory' },
  qp: { label: 'Question Period (question + supplementary)', group: 'ottawa', hours: [3, 3], step: 3, writes: 'qp_question', when: 'sitting', needsSlot: true, attr: 'oratory' },
  petition: { label: 'Petition', group: 'ottawa', hours: [1, 1], step: 1, when: 'sitting', effects: { local: 1, group: 1 } },
  written_question: { label: 'Written question on the Order Paper', group: 'ottawa', hours: [1, 1], step: 1, when: 'sitting', effects: { buriedFact: 0.1 } },
  committee_work: { label: 'Committee work', group: 'ottawa', hours: [3, 10], step: 1, exempt: true, when: 'sitting', needsCommittee: true, attr: 'policy', effects: { filePer3h: 3, caucusPer6h: 0.5 } },
  caucus_speech: { label: 'Caucus speech', group: 'ottawa', hours: [1, 1], step: 1, writes: 'caucus_speech', when: 'any', attr: 'oratory' },
  caucus_committee: { label: 'Caucus committee submission', group: 'ottawa', hours: [2, 4], step: 1, writes: 'caucus_submission', gov: true, gate: { whip: 0 }, when: 'any', attr: 'policy', effects: { file: 2 } },
  lobby_minister: { label: 'Lobby a minister', group: 'ottawa', hours: [3, 3], step: 3, writes: 'pitch_letter', when: 'any', attr: 'backroom', effects: { arcHours: 3, ministerRegard: 2, debt: 1 } },
  social_circuit: { label: 'Social circuit', group: 'ottawa', hours: [2, 6], step: 1, money: [100, 100], when: 'any', attr: 'backroom', effects: { regard: 3, npcs: 3, gossip: 1 } },
  // Press (§5.3)
  press_release: { label: 'Press release', group: 'press', hours: [2, 2], step: 2, writes: 'press_release', when: 'any', attr: 'media' },
  scrum: { label: 'Scrum', group: 'press', hours: [1, 1], step: 1, when: 'sitting', attr: 'media', effects: { pressSpread: 6, profile: 2 } },
  cultivate_journalist: { label: 'Cultivate a journalist', group: 'press', hours: [2, 2], step: 2, when: 'any', attr: 'media', effects: { regard: 5, press: 1 } },
  // Party and self (§5.4)
  file_study: { label: 'File study', group: 'self', hours: [2, 8], step: 1, exempt: true, when: 'any', attr: 'policy', effects: { filePer2h: 2 } },
  language_lessons: { label: 'Language lessons', group: 'self', hours: [2, 6], step: 1, exempt: true, when: 'any', effects: { xpPerHour: 1 } },
  arc_work: { label: 'Work an arc milestone', group: 'self', hours: [2, 12], step: 1, exempt: true, when: 'any', needsArc: true },
  byelection_help: { label: 'By-election help', group: 'self', hours: [2, 12], step: 1, exempt: true, when: 'any', needsByelection: true, attr: 'retail', effects: { partyBasePer4h: 1, sharePer4h: 0.25, shareCap: 3 } },
  // the campaign (owner feedback 7 Dec): many ways to move a general or by-election, open only while one is on
  leader_tour_stop: { label: "Host the leader's tour stop", group: 'campaign', hours: [6, 6], step: 6, money: [400, 400], when: 'campaign', attr: 'organization', effects: { local: 3, profile: 2, national: 0.12 } },
  local_ads: { label: 'Buy local ads (radio, lawn signs, the weekly)', group: 'campaign', hours: [2, 2], step: 2, money: [1500, 1500], when: 'campaign', attr: 'media', effects: { local: 3 } },
  all_candidates_debate: { label: 'All-candidates debate', group: 'campaign', hours: [4, 4], step: 4, when: 'campaign', attr: 'oratory', effects: { local: 3, swing: 2 } },
  platform_plank: { label: 'Pitch a platform plank to HQ', group: 'campaign', hours: [3, 3], step: 3, when: 'campaign', attr: 'policy', effects: { national: 0.08, caucus: 1 } },
  debate_prep: { label: "Help prep the leader for the TV debate", group: 'campaign', hours: [4, 4], step: 4, when: 'campaign', general: true, attr: 'oratory', effects: { national: 0.15, caucus: 1 } },
  canvass: { label: 'Canvass with volunteers (identify the vote)', group: 'campaign', hours: [4, 12], step: 2, when: 'campaign', attr: 'retail', effects: { localPer4h: 2.5 } },
  endorsements: { label: 'Chase local endorsements (mayor, union, chamber)', group: 'campaign', hours: [3, 3], step: 3, when: 'campaign', attr: 'backroom', effects: { local: 2, group: 1 } },
  gotv: { label: 'Get out the vote (phones, drivers, scrutineers)', group: 'campaign', hours: [4, 10], step: 2, when: 'campaign', attr: 'organization', effects: { localPer4h: 2, lastWeeks: 2 } },
  campaign_media: { label: 'Campaign interviews and open-line radio', group: 'campaign', hours: [2, 4], step: 1, when: 'campaign', attr: 'media', effects: { local: 1, profile: 1, national: 0.04 } },
  // more ways to spend a week (owner feedback 7 Dec)
  school_visit: { label: 'Visit a school or a seniors\' home', group: 'riding', hours: [2, 4], step: 1, when: 'any', attr: 'retail', effects: { local: 1.5 } },
  coffee_row: { label: 'Coffee row and main street', group: 'riding', hours: [1, 4], step: 1, when: 'any', attr: 'retail', effects: { localPer2h: 0.8, stressPerHour: -0.5 } },
  phone_bank: { label: 'Call through the membership list', group: 'riding', hours: [2, 6], step: 1, when: 'any', attr: 'organization', effects: { associationPer2h: 1, donorsPer2h: 2 } },
  regional_tour: { label: 'Tour the neighbouring ridings for the party', group: 'self', hours: [4, 10], step: 2, when: 'any', attr: 'oratory', effects: { partyBasePer4h: 1.5, profile: 0.5 } },
  briefing_books: { label: 'Read the briefing books', group: 'self', hours: [2, 8], step: 1, when: 'any', attr: 'policy', effects: { filePer2h: 1, caucus: 0.3 } },
  mentor_lunch: { label: 'Lunch with an old hand', group: 'ottawa', hours: [2, 2], step: 2, when: 'any', attr: 'backroom', effects: { caucus: 1, whip: 0.5 } },
  exercise: { label: 'A walk, a skate or a swim', group: 'self', hours: [0, 6], step: 0.5, exempt: true, when: 'any', effects: { stressPerHour: -3, healthPerHour: 0.5 } },
  rest: { label: 'Rest', group: 'self', hours: [0, 30], step: 0.5, exempt: true, when: 'any', effects: { stressPerHour: -2 } },
  family_time: { label: 'Family time', group: 'self', hours: [0, 20], step: 0.5, exempt: true, when: 'any', effects: { familyPerHour: 2, stressPerHour: -1.5 } },
  // Hidden: opened by House business, not by the planner (ARCH §6.1 step 6).
  // position activities (owner rules 35-36)
  write_story: { label: 'Write a story or column', group: 'press', hours: [2, 8], step: 1, when: 'any', attr: 'media', positions: ['media'], effects: { profile: 1, press: 1 } },
  work_sources: { label: 'Work your sources', group: 'press', hours: [2, 6], step: 1, when: 'any', attr: 'backroom', positions: ['media'], effects: { caucus: 0.2 } },
  senate_sitting: { label: 'Senate sitting', group: 'ottawa', hours: [3, 9], step: 1, when: 'sitting', attr: 'policy', positions: ['senator'], effects: { filePer3h: 2 } },
  brief_principal: { label: 'Brief your principal', group: 'ottawa', hours: [2, 6], step: 1, when: 'any', attr: 'policy', positions: ['staffer'], effects: { filePer3h: 2, caucus: 0.5 } },
  speechwrite: { label: 'Write a speech for your principal', group: 'ottawa', hours: [2, 6], step: 1, when: 'any', attr: 'oratory', positions: ['staffer'], effects: { caucus: 1 } },
  nomination_work: { label: 'Work toward a nomination', group: 'riding', hours: [2, 8], step: 1, when: 'any', attr: 'organization', positions: ['candidate', 'organiser'], effects: { association: 2, local: 1 } },
  // each position's own week (batch 7): the day job the staff build a schedule around. perHour: meter -> per hour
  // ('prov.@' is the home province; 'patron.X' a position patron). Exempt: the job is the job, not a lever.
  senate_committee: { label: 'Senate committee study', group: 'job', hours: [2, 8], step: 1, exempt: true, when: 'any', attr: 'policy', positions: ['senator'], perHour: { file: 0.5, caucus: 0.06 } },
  senate_region: { label: 'Speak for your region (calls, letters, a visit home)', group: 'job', hours: [2, 8], step: 1, exempt: true, when: 'any', attr: 'retail', positions: ['senator'], perHour: { 'prov.@': 0.25, profile: 0.05 } },
  war_room: { label: 'Run the issues desk (the morning line, the rebuttal)', group: 'job', hours: [3, 12], step: 1, exempt: true, when: 'any', attr: 'media', positions: ['staffer'], perHour: { 'patron.principal': 0.15, caucus: 0.06 } },
  travel_principal: { label: 'Travel with your principal', group: 'job', hours: [4, 12], step: 2, exempt: true, when: 'any', attr: 'backroom', positions: ['staffer'], perHour: { 'patron.principal': 0.18, profile: 0.03 } },
  organiser_calls: { label: 'Call round the riding presidents', group: 'job', hours: [2, 8], step: 1, exempt: true, when: 'any', attr: 'organization', positions: ['organiser'], perHour: { partyBase: 0.2, 'patron.director': 0.12 } },
  organiser_road: { label: 'Work a region for the party (a weekend on the road)', group: 'job', hours: [4, 12], step: 2, exempt: true, when: 'any', attr: 'organization', positions: ['organiser'], perHour: { partyBase: 0.22, 'patron.director': 0.1 } },
  gallery_watch: { label: 'Watch the House from the Press Gallery', group: 'job', hours: [2, 8], step: 1, exempt: true, when: 'sitting', attr: 'media', positions: ['media'], perHour: { press: 0.15, 'patron.editor': 0.05 } },
  read_papers: { label: 'Read the papers, the wires and the Order Paper', group: 'job', hours: [1, 6], step: 1, exempt: true, when: 'any', attr: 'policy', positions: ['media'], perHour: { press: 0.08, 'patron.readers': 0.04 } },
  mla_house: { label: 'Sit in the legislature', group: 'job', hours: [3, 12], step: 1, exempt: true, when: 'any', attr: 'oratory', positions: ['mla'], perHour: { 'prov.@': 0.22, 'patron.legislature': 0.12 } },
  mla_office: { label: 'Your provincial constituency office', group: 'job', hours: [2, 8], step: 1, exempt: true, when: 'any', attr: 'retail', positions: ['mla'], perHour: { 'prov.@': 0.12, 'patron.legislature': 0.04 } },
  city_hall: { label: 'Run City Hall (the mayor\'s day job)', group: 'job', hours: [4, 16], step: 2, exempt: true, when: 'any', attr: 'backroom', positions: ['mayor'], perHour: { 'patron.council': 0.15, 'prov.@': 0.04 } },
  town_rounds: { label: 'Main street, the coffee shops and the rink', group: 'job', hours: [2, 8], step: 1, exempt: true, when: 'any', attr: 'retail', positions: ['mayor'], perHour: { 'patron.council': 0.08, profile: 0.04 } },
  client_files: { label: 'Work the client files', group: 'job', hours: [3, 12], step: 1, exempt: true, when: 'any', attr: 'policy', positions: ['lobbyist'], perHour: { 'patron.clients': 0.15 } },
  hill_rounds: { label: 'Walk the Hill: offices, corridors, the Parliamentary Restaurant', group: 'job', hours: [2, 8], step: 1, exempt: true, when: 'any', attr: 'backroom', positions: ['lobbyist'], perHour: { caucus: 0.12, press: 0.04 } },
  union_office: { label: 'Run the union office: grievances and the executive', group: 'job', hours: [4, 14], step: 2, exempt: true, when: 'any', attr: 'organization', positions: ['union'], perHour: { 'patron.members': 0.12, 'groups.labour': 0.03 } },
  shop_floor: { label: 'Walk the shop floor and the picket lines', group: 'job', hours: [2, 8], step: 1, exempt: true, when: 'any', attr: 'retail', positions: ['union'], perHour: { 'patron.members': 0.15, 'groups.labour': 0.03 } },
  run_firm: { label: 'Run the company', group: 'job', hours: [4, 16], step: 2, exempt: true, when: 'any', attr: 'organization', positions: ['business'], perHour: { 'patron.board': 0.12 } },
  business_lunch: { label: 'Lunch at the Rideau Club and the Chamber', group: 'job', hours: [2, 6], step: 1, exempt: true, when: 'any', attr: 'backroom', positions: ['business'], perHour: { 'groups.business': 0.06, caucus: 0.1 } },
  maiden_speech: { label: 'Maiden speech', group: 'ottawa', hours: [3, 3], step: 3, writes: 'maiden_speech', when: 'sitting', hidden: true, attr: 'oratory' },
});

// Presets (§2.2 Standing Plan presets). Hours are scaled to fit the free budget by activities.applyPreset.
export const PRESETS = F({
  ottawa: [['casework', 6], ['house_duty_extra', 3], ['committee_work', 5], ['caucus_speech', 1], ['so43', 1], ['press_release', 2], ['social_circuit', 2], ['file_study', 2], ['events_circuit', 4], ['rest', 3]],
  riding: [['casework', 8], ['clinic', 4], ['events_circuit', 6], ['door_knock', 4], ['riding_exec', 2], ['fundraising_calls', 4], ['press_release', 2], ['file_study', 2], ['rest', 4], ['family_time', 3]],
  campaign: [['canvass', 8], ['door_knock', 8], ['events_circuit', 6], ['all_candidates_debate', 4], ['fundraising_calls', 6], ['casework', 2], ['press_release', 2], ['rest', 4]],
});

export const CASES = F({ growMin: 4, growMax: 8, urbanExtra: 1, staffClear: 6, perHour: 1, ageWeeks: 4, agedLocal: -0.5, agedCap: -3 });
export const LANGUAGE_XP_PER_LEVEL = 100;
