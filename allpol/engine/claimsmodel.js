// The arithmetic of the week, apart from the game: records in, records out, no person and no page in it (G5 ports the
// tested model here). Until then it knows the record's shape, and which claim an hour of today's activities feeds.
import { WORK_CLAIMS } from './rules/claims.js';

export const VERSION = 1;
const noHours = () => Object.fromEntries(WORK_CLAIMS.map((c) => [c, 0]));
/** A player's record of the claims, before anything has happened. The friend and both rivals are ids of people. */
export const newRecord = () => ({
  v: VERSION, give: noHours(), worn: {}, strain: 12, laidUp: 0,
  fixtures: [], next: [], nextPhase: null, held: [],
  challenger: null, meeting: null, nomination: 'held', lostNomWeek: null, lostSeatWeek: null, lostCommittee: null, lastLost: null,
  hillRival: null, friend: null, remembered: null, nextOpening: null, committeeFrom: null, nextOffer: null, assign: false,
  lastWeek: null, hist: [], story: [], elections: [],
});

/** The activities that each claim's hours are spent on (the tested week, section 6). Home and rest are what is left. */
export const SPENT_ON = Object.freeze({
  riding: ['casework', 'clinic', 'events_circuit', 'door_knock', 'canvass', 'gotv', 'endorsements', 'campaign_media'],
  assoc: ['riding_exec', 'fundraising_calls', 'membership_drive', 'phone_bank', 'nomination_work'],
  house: ['house_duty_extra', 'whip_duty'],
  file: ['committee_work', 'file_study', 'briefing_books'],
  caucus: ['social_circuit', 'mentor_lunch', 'regional_tour'],
  press: ['cultivate_journalist', 'language_lessons'],
});
const FEEDS = Object.fromEntries(Object.entries(SPENT_ON).flatMap(([c, list]) => list.map((id) => [id, c])));
/** Hours pencilled in by hand, as hours given to the six claims. */
export function fromActivities(plan) {
  const give = noHours();
  for (const a of plan || []) if (FEEDS[a.activityId]) give[FEEDS[a.activityId]] += a.hours || 0;
  return give;
}
