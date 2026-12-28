// The engine seams the client needs beyond engine/api.js. ARCH §2 says CLIENT imports api.js and art/index.js
// only; the Game facade does not yet expose the activity table, the doc-kind table, the channel table or a
// Who builder for arbitrary ids, so they are re-exported here (read-only, one file) until api.js grows them.
// Nothing here mutates state.
export { ACTIVITIES, PRESETS } from '../engine/rules/activities.js';
export { availableActivities } from '../engine/activities.js';
export { DOC_KINDS } from '../engine/rules/writing.js';
export { CHANNELS, freeHours, reachChance, inRolodex } from '../engine/conversations.js';
export { whoOf } from '../engine/who.js';
export { weekStart, weekLabel, longDate as isoLongDate, isSitting, sitsIn, diary as diaryFor, dayLabel } from '../engine/time.js';
export { POSTS, METER_LABELS } from '../engine/rules/thresholds.js';
export { memoryStore } from '../engine/save.js';
export { issueLabel, lowerLead } from '../engine/newsdesk.js';
export { firstSentenceOf, skipAddress } from '../engine/press.js';
export { quotesOf } from '../engine/copydesk.js';
export { lettersCopy } from '../engine/newsdesk.js';
export { lowerKeep, properPlace, partyTag, partyLong, poss, seatsWord, ordinalNum, sentences, stopped, aOrAn } from '../engine/util.js';
export { ministersNow, officersNow, leadersNow, pmNow, govParty } from '../engine/ministry.js';
export { staleNames, currentNames } from '../engine/history.js';
export { sceneFacts } from '../engine/lines.js';
export { issueLive } from '../engine/issues.js';
export { INSTITUTIONS, INST_BY_ID, instShown } from '../engine/institutions.js';
export { hasRiding, homeBase } from '../engine/home.js';
export { clerkFile, arrivalSnap } from '../engine/arrival.js';
export { issueOfText, issueTrust } from '../engine/applause.js';
export { regard as regardOf } from '../engine/npc.js';
export { partyLine, govLineOf, lineWords } from '../engine/house.js';
export { partyName, partyIds } from '../engine/parties.js';
export { boardAccess } from '../engine/cabinet.js';
export { hasColumn } from '../engine/ladders.js';
export { mainPortfolio, clipRole } from '../engine/util.js';
export { ministerOnFile } from '../engine/copydesk.js';
