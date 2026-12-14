// Every tunable that DESIGN does not give verbatim (ARCH §7). "design value" = chosen here, tuned by sim/.
// Change these, not the formulas, when balancing.
const F = (o) => Object.freeze(o);

export const START_METERS = F({          // backbench PC at creation, before biography (design value; §2.6 sample)
  local: 50, caucus: 40, whip: 20, leader: { loyalty: 50, competence: 35, liability: 10 },
  press: 30, profile: 6, fav: 0, partyBase: 25, intl: 0, stress: 30, health: 85, family: 60,
});
export const STAT_CURVE_EXP = 0.7;       // §13.4: positive deltas × (1 − stat/100)^0.7

export const RIDING = F({
  associationStart: 55, membersStart: 900, donorsStart: 140, avgGiftStart: 40,
  personalStart: 21400, ridingStart: 8300,
  indemnityWeekly: 577,                  // MP indemnity about $30k a year [?] (§4.1)
  livingWeekly: 450,                     // design value
  officeWeekly: 120,                     // riding office extras, design value
  associationDecay: 0.5,                 // per week without executive work (design value)
  donorChurnYear: 0.10,
  donorBar: { base: 20, perDonor: 0.25, perGiftDollar: 1 },
  caseStart: 9,
  localDriftTo: 50, localDriftRate: 0.01, localExpectFrom: 70, localExpectRate: 0.12, // gentle pull toward 50 per week (design value)
});

export const CAUCUS_SKIP = F({ caucus: -3, whip: -5 });
export const HOUSE = F({
  npcAttendanceBase: 0.94,                // §7.3
  confidenceAttendancePC: 0.98,           // ARCH D17
  confidenceAttendanceOpp: 1.0,
  socredDealBar: 60,                      // ARCH D17
  whipHourAbsenceCut: 0.06,               // each whip_duty/extra-duty hour in weeks 26–28 cuts PC absence odds by 6% (design value)
  whipHourCap: 0.6,
  missChancePerShortHour: 0.06,           // §7.3
  delayMax: 0.25,                         // the PMO's chance to delay the vote, at most (design value)
  qpGovBackbenchEvery: [8, 12],
  qpOppBackbenchEvery: [3, 5],            // an opposition backbencher is on the party's Question Period list every three to five weeks
  maidenQuestionWeeks: [19, 22],
  // the legislative calendar (legislation.js): official party status at twelve seats (since 1963) carries allotted
  // days; the government keeps three to five bills moving; a bill takes one to three sitting weeks to second reading,
  // two to four in committee, two to five in the Senate; a House leader calls a contested bill only with a margin
  recognisedParty: 12,
  billsInPlay: [3, 5],
  billSecondAfter: [1, 3], billCommittee: [2, 4], billSenate: [2, 5],
  callMargin: 2,
  oppositionDayChance: 0.5,
  committeeWeek: 20,
  selectionWeeks: [19, 24],
  rolesPerBackbenchers: 4,                // about 1 tier-0.5 role per 4 backbenchers (§6.1)
  heckle: { base: 20, risk: 12, edgePlayer: 22, edgeMinister: 10, order: 25, withdraw: 40, clip: 15, rowdy: 10 },
});
// The confidence of the House (confidence.js). An opposition party's appetite for an election: its poll standing
// against its last result, the government's slide, its two-month trend, its money, how soon the voters would be asked
// again (strongly against for the first year, neutral at about eighteen months), and its leadership. Above zero it
// votes to bring a minority down; below, it abstains. Tuned so minorities live a median of about eighteen months.
export const CONFIDENCE = F({
  pollGain: 0.1, govSlide: 0.05, trend: 0.06, money: 0.5,
  fatigueFloor: -1.1, fatigueWeeks: 72, fatigueCap: 0.35,
  race: -0.8, newLeader: -0.25, newLeaderWeeks: 16, drift: 0.25,
  chestRaise: 0.55, chestBurn: 6,
  gapAfterSurvive: [8, 16], gapAfterElection: [22, 36],
  motionChance: 0.6, motionScore: 0.4, budgetGap: 30,
  accordWeeks: [52, 78], talkCooldown: 8, talkBase: 0.3, talkAppetite: 0.4, governmentTalkMult: 0.7, whipTrust: 60,
  breakScore: 0.8, breakChance: 0.12,
  inviteWithin: 52, inviteChance: 0.55,
  mandateWeeks: 240,
});
export const SOCRED_DEAL = F({
  terms: {
    'D-party-status': { label: 'Back party status for the Créditistes by a rule change', score: 30, base: 0.45 },
    'D-excise': { label: 'Press cabinet to soften the 18-cent excise for rural Quebec', score: 25, base: 0.35 },
    'D-quebec-projects': { label: 'Champion a federal project in a Créditiste riding', score: 20, base: 0.5 },
  },
});

export const WRITING = F({
  docsPerWeekJudged: 6,                   // client guard; not a design cap
  leakAgainstLeader: [-20, -5],
  attacksOwnLeader: [-10, -4],
  factErrorCallout: 0.25,
  offLineLeader: -3, offLineWhip: -3,
});

export const GALLUP = F({
  honeymoon: { PC: 1.5, decayPerWeek: 0.15 },        // design value
  economyDrag: 0.2,                                    // govt points (level, 26-week decay) per week per CPI point above 8 (design value; tuned by sim/run.js so Dec 1979 PC sits near 30 and Prince Albert goes NDP)
  noise: 0.35,                                         // weekly N(0, noise) per party (design value)
  meanRevert: 0.02,
  timeForChange: 0.5,                                  // §9.3 per full year in office after the first
  sleazePerPoint: -0.5,
});

export const DECK = F({ draw: 3, hold: 5, expireWeeks: 4, cooldownWeeks: 8 });
export const MENACE = F({
  exposureBase: 1, exposureProfile40: 1, exposureProfile70: 2, digging: 2,
  surfaceRoll: 0.05, storyletAt: [30, 60], storyletWeekly: 0.12,
  rumourOnSurface: 2, rumourDecayClean: 8,
});
export const CONVERSATION = F({
  allowance: 24, campaignAllowance: 30,
  phonePerExchange: 0.25, phoneMin: 0.5, noteHours: 0, meetingHours: 1.5, dinnerHours: 2.5, letterHours: 0.5, scrumHours: 1,
  caps: { phone: 6, note: 2, meeting: 8, dinner: 8, letter: 2, scrum: 3 },
  dinnerCost: 60, meetingCost: 0,
  seenTogether: 0.30, noteNeighbour: 0.05, idleWeeks: 4, lapseWeeks: 2, lapseRegard: -2, gatekeeperLapse: -5,
  // a call that only ever got an aide's holding reply: far better than silence, still not an answer (aides.js)
  heldLapseRegard: -0.5, heldGatekeeperLapse: -1,
  reachBase: 0.35, warmerOncePerThread: true, warmer: 3, cooler: -3, refused: -1,
  dealAcceptBase: 0.35,
});
export const MILESTONE_MAX_PER_WEEK = 4;
export const ARCS = F({ maxOpen: 3, govtBonus: 1.5 });
export const SELECTION = F({ poolNoise: 8, rivalMean: 33, rivalSd: 7, objectiveSetBonus: 6, regionNeedDefault: 40, envyPerPromotion: 5 });
export const OBJECTIVES = F({ perPatron: 3 });
export const NMR = F({ holdMult: 0.5, missedForPenalty: 4, localPenalty: -2 });
export const STRESS = F({ netPositiveRelief: -5 });
export const WEEKLY = F({ caucusWhip: 0.5, dutyWhip: 0.5, caucusCaucus: 0.3 });   // attending national caucus / full House duty (design values)
export const SOCIAL = F({ regardPerHour: 1, people: 3 });                              // social circuit: regard spread over caucus colleagues (design value)
