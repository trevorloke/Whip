// The MP's office (owner feedback 7 Dec): the constituency office and its requests, the two staffers the MP hires and
// manages (one in the riding, one on the Hill), their advice on every written piece before it goes public, the staff's
// proposed schedule (a proposal only, never booked), real travel time from Ottawa, lobbyists who come calling with a
// visible ledger of their influence, side quests that turn commitments into work, and the aide's first drafts.
import { homeBase, hasRiding } from './home.js';
import { weekOf, START_ISO, isSitting } from './time.js';
import { fixedBlocks, invitationIds, objCounters, availableActivities } from './activities.js';
import { OBJECTIVES, movePatron } from './careers.js';
import { prepPts } from './seats.js';
import { applyDelta, accruesLocally, setBar } from './effects.js';
import { rngFor } from './rng.js';
import { ACTIVITIES } from './rules/activities.js';
import { DOC_KINDS, SPOKEN } from './rules/writing.js';
import { clamp, lowerKeep, truncWords, partyLong } from './util.js';
import { card } from './npc.js';
import { freeHours, openThread } from './conversations.js';
import { isActive } from './npc.js';
import { partyOf, sitsOutside as sitsOutsideParty } from './parties.js';
import { NOMINATION_OPEN, settleLocalPeople } from './creation.js';
import { logLive } from './liverecord.js';
import { sceneFacts } from './lines.js';
import { isPress, PRESS_KINDS, editorReview, coverNarration, notebookFor, editorOf, weekPressers, noteCover, COMMITTEES as COVER_COMMITTEES } from './gallery.js';
import { institutionTopics } from './institutions.js';
import { qpPlan } from './live.js';
import { preconditionHolds } from './events.js';
import { ministersNow } from './ministry.js';
import { workNarration } from './worktold.js';
import { knownCandidates, candidatesView, meetCandidate, meetByName, candName, entryOf } from './candidates.js';
import { answerApproach, newApproach, tickLobby, lobbyBook, signClient, lobbyApproach as lobbyApproachTo, stepLabel, clientAppearance } from './lobby.js';
import { knownNotables } from './notables.js';
import { recordQuests, presentLean, homecoming } from './recordplay.js';
import { tickSenate } from './senate.js';
import { fileWork, fileAct, tickFiles, filesView, fileQuests, ensureFiles, principalOf, movePrincipal } from './posfiles.js';

const F = (o) => Object.freeze(o);
const pos = (state) => state.player.position || 'mp';
const FILE_POS = new Set(['mayor', 'mla', 'union', 'business', 'staffer', 'organiser']);
export const hasOffice = (state) => pos(state) === 'mp';
const riding = (state, world) => (state.player.ridingDeferred ? null : world.ridingById?.[state.player.ridingId] || null);
const place = (r) => (r ? String(r.name).split('—')[0] : 'the riding');

// ------------------------------------------------------------------------------------------------ travel time
// One-way door-to-door hours from Parliament Hill in 1979: scheduled air where there is one, the car or train where
// there is not, the connecting flight or the float plane in the remote ridings.
const NORTH_ON = /Timmins|Sudbury|Nickel Belt|Kenora|Rainy River|Thunder Bay|Fort William|Port Arthur|Algoma|Cochrane|Nipissing|Sault|Timiskaming|Parry Sound|Superior/i;
const EAST_ON = /Kingston|Stormont|Glengarry|Leeds|Grenville|Renfrew|Frontenac|Prescott|Russell|Lanark|Hastings|Prince Edward|Northumberland/i;
const TORONTO = /Toronto|York|Scarborough|Etobicoke|Don Valley|Broadview|Beaches|Davenport|Eglinton|Parkdale|Rosedale|Spadina|St\. Paul|Trinity|Willowdale|Mississauga|Hamilton|Oshawa|Brampton/i;
const REMOTE_QC = /Abitibi|Manicouagan|Gasp|Îles|Iles|Saguenay|Charlevoix|Chicoutimi|Roberval|Lac-Saint-Jean|Jonqui|Rimouski|Matane|Matap|Kamouraska|Témiscamingue|Temiscamingue|Bonaventure/i;
const QC_CITY = /Québec|Quebec|Lévis|Levis|Louis-Hébert|Portneuf|Montmorency|Charlesbourg|Lotbini|Bellechasse/i;
const PROV_HOURS = F({ ON: 4, QC: 3.5, NB: 4.5, NS: 5, PE: 5.5, NL: 6.5, MB: 5.5, SK: 6.5, AB: 7, BC: 8, NT: 13, YT: 12 });

/** {hours (one way), roundTrip, mode, note} for a riding. Ottawa-area ridings commute. */
export function travelFor(r) {
  if (!r) return { hours: 0, roundTrip: 0, mode: 'none', note: 'No riding yet.' };
  const n = r.name || '', pc = r.prov || r.provinceCode;
  if (r.travelBand === 0) return { hours: 0.5, roundTrip: 0, mode: 'car', note: 'A commute: you sleep at home.' };
  let h = PROV_HOURS[pc] ?? 6, mode = 'air', note = '';
  if (pc === 'ON') {
    if (EAST_ON.test(n)) { h = 2; mode = 'car'; note = 'Down the 416 or the 7 by car.'; }
    else if (NORTH_ON.test(n)) { h = /Kenora|Rainy|Thunder|Fort William|Port Arthur|Superior/.test(n) ? 7 : 5.5; note = 'A connecting flight north, then the car.'; }
    else if (TORONTO.test(n)) { h = 3; note = 'The Air Canada shuttle to Toronto, or the train.'; }
    else if (/Windsor|Essex|Kent|Sarnia|Lambton/.test(n)) { h = 4; mode = 'air'; note = 'A flight to Windsor, or to Toronto and then the 401.'; }
    else if (/Hamilton|Wentworth|Niagara|St\. Catharines|Welland|Lincoln|Brant|Halton/.test(n)) { h = 3.5; mode = 'air'; note = 'A flight to Toronto, then the QEW or the 403.'; }
    else { h = 4; mode = 'air'; note = 'A flight to Toronto or London, then the 401.'; }
  } else if (pc === 'QC') {
    if (REMOTE_QC.test(n)) { h = 7; note = 'Quebecair north or east, then a long drive.'; }
    else if (QC_CITY.test(n)) { h = 3.5; note = 'A flight to Ancienne-Lorette.'; }
    else if (r.setting !== 'rural') { h = 2.5; mode = 'car'; note = 'Two hours down the 417 to Montreal.'; }
    else { h = 4; mode = 'car'; note = 'The car, most of an afternoon.'; }
  } else if (pc === 'NT' || pc === 'YT') note = 'Edmonton or Whitehorse, then a bush plane: weather permitting.';
  else note = r.setting === 'rural' ? 'A flight west or east, then the car to the riding.' : 'A direct flight, most of the day door to door.';
  if (r.setting === 'rural' && pc !== 'ON' && pc !== 'QC' && pc !== 'NT' && pc !== 'YT') h += 1.5;
  if (pc === 'NL' && r.setting === 'rural') h += 1.5;
  h = Math.round(h * 2) / 2;
  return { hours: h, roundTrip: h * 2, mode, note };
}

// ------------------------------------------------------------------------------------------------ staff
const FIRST = ['Margaret', 'Doug', 'Louise', 'Bernard', 'Carol', 'Pierre', 'Janet', 'Gary', 'Monique', 'Ken', 'Shirley', 'Réjean', 'Brenda', 'Ian', 'Diane', 'Marcel', 'Heather', 'Wayne', 'Lise', 'Bob'];
const LAST = ['MacLeod', 'Tremblay', 'Kowalski', 'Ferguson', 'Gagnon', 'Petersen', 'Doucet', 'Hughes', 'Lalonde', 'Sinclair', 'Bouchard', 'Chan', 'Morrison', 'Pelletier', 'Wiebe', 'Murphy', 'Fraser', 'Côté', 'Nakamura', 'Grant'];
export const STAFF_ROLES = F({
  riding: { label: 'Riding staffer', where: 'the constituency office', focuses: { casework: 'casework: a fixer who knows every office in town', organiser: 'organising: knows the association and the volunteers', local_press: 'the local press: on first names with the weekly editor' } },
  hill: { label: 'Hill staffer', where: 'your Parliament Hill office', focuses: { policy: 'policy: reads the estimates for pleasure', media: 'media: writes a clean release and knows the Gallery', backroom: 'the backrooms: knows every staffer in the Langevin Block' } },
});
const SALARY = [0, 9000, 11000, 13500, 16000, 19000];

// Batch 8: every position outside the House has its own staff: one person, and a second where the work needs two.
// The first is the aide who answers the mail (aides.js aideTeam); both read every written piece before it goes out.
const FOC = (o) => F(o);
export const POS_STAFF = F({
  mayor: {
    aide: { label: 'City clerk', where: 'city hall', focuses: FOC({ bylaws: 'by-laws: drafts them so they stand up in court', budget: 'the budget: knows every line of the mill rate', council: 'council: counts the votes before the meeting' }) },
    second: { label: 'Executive assistant', where: 'the mayor\'s office', focuses: FOC({ media: 'media: on first names with the city desk', community: 'the community: every service club and church hall', ottawa: 'Ottawa: knows the program officers by name' }) },
  },
  mla: {
    aide: { label: 'Legislature assistant', where: 'your office at the legislature', focuses: FOC({ question: 'Question Period: writes a question that lands', bills: 'bills: reads the order paper at breakfast', caucus: 'caucus: counts the members on your side' }) },
    second: { label: 'Constituency secretary', where: 'the constituency office', focuses: FOC({ casework: 'casework: a fixer who knows every office in town', local_press: 'the local press: on first names with the weekly editor', organiser: 'organising: knows the association and the volunteers' }) },
  },
  union: {
    aide: { label: 'Secretary-treasurer', where: 'the union\'s head office', focuses: FOC({ strike_fund: 'the strike fund: knows to the dollar what a week out costs', contracts: 'contracts: reads every clause twice', locals: 'the locals: on first names with every president' }) },
    second: { label: 'Staff representative', where: 'the locals', focuses: FOC({ bargaining: 'bargaining: has sat across the table forty times', organising: 'organising: signs up a shop in a weekend', media: 'media: writes the leaflet and the press release' }) },
  },
  business: {
    aide: { label: 'Executive assistant', where: 'the executive office', focuses: FOC({ board: 'the board: keeps the directors informed and calm', ottawa: 'Ottawa: knows the trade officials by name', press: 'the business press: lunches with the Financial Post' }) },
    second: { label: 'Director of public affairs', where: 'head office', focuses: FOC({ media: 'media: writes a clean release', community: 'the community: the plant towns and their mayors', government: 'government: the deputy ministers and their assistants' }) },
  },
  media: { aide: { label: 'News clerk', where: 'the bureau', focuses: FOC({ clips: 'the clippings: finds any story in the morgue in five minutes', phones: 'the phones: has every press secretary\'s number', wire: 'the wire: watches the Canadian Press all day' }) } },
  staffer: { aide: { label: 'Colleague in the office', where: 'the office', focuses: FOC({ calendar: 'the calendar: guards the principal\'s hours', correspondence: 'correspondence: drafts a letter in the principal\'s voice', research: 'research: finds the figure by noon' }) } },
  organiser: {
    aide: { label: 'Party office assistant', where: 'the party office', focuses: FOC({ lists: 'the lists: membership and donor cards in order', phones: 'the phones: rings the riding presidents', events: 'events: books the halls and the buses' }) },
    second: { label: 'Field organiser', where: 'the region', focuses: FOC({ nominations: 'nominations: knows who could run where', training: 'training: turns volunteers into poll captains', money: 'money: the riding treasurers and their books' }) },
  },
  senator: { aide: { label: 'Secretary', where: 'your office in the Senate', focuses: FOC({ committee: 'committee: reads the bills clause by clause', correspondence: 'correspondence: answers the letters from home', press: 'the press: knows the few reporters who cover the Senate' }) } },
  lobbyist: {
    aide: { label: 'Associate', where: 'the firm', focuses: FOC({ research: 'research: a brief in a day', ministers: 'ministers: knows their executive assistants', clients: 'clients: keeps them happy between bills' }) },
    second: { label: 'Research associate', where: 'the firm', focuses: FOC({ statistics: 'statistics: Statistics Canada tables by heart', law: 'law: reads a bill like a contract', committees: 'committees: every hearing and witness list' }) },
  },
  candidate: { aide: { label: 'Campaign manager', where: 'the campaign office', focuses: FOC({ canvass: 'the canvass: the poll-by-poll map', money: 'money: the cheques and the receipts', press: 'the press: the weekly and the radio station' }) } },
});
/** The jobs on the player's staff now: an MP's two (riding, Hill), or the position's own (aide, second). */
export const staffRoles = (state) => (hasOffice(state) ? STAFF_ROLES : POS_STAFF[pos(state)] || null);

function mkStaffer(rng, role, idx, roles = STAFF_ROLES) {
  const focus = rng.pick(Object.keys(roles[role].focuses));
  const skill = clamp(rng.int(1, 5), 1, 5);
  return { id: `stf_${role}_${idx}`, role, name: `${rng.pick(FIRST)} ${rng.pick(LAST)}`, skill, focus, salary: SALARY[skill], morale: 60, hiredWeek: null };
}
function applicants(state, role, n = 3) {
  const rng = rngFor(state, `staff_apply_${pos(state)}_${role}_${state.player.office?.applyRound || 0}`);
  return Array.from({ length: n }, (_, i) => mkStaffer(rng, role, `${state.week}_${state.player.office?.applyRound || 0}_${i}`, staffRoles(state)));
}
/** The staff and the applicants of the player's position: {staff, apps, roles} (null for a position with none). */
export function staffSlots(state) {
  const o = ensureOffice(state);
  if (hasOffice(state)) return { staff: o.staff, apps: o.applicants, roles: STAFF_ROLES };
  const P = pos(state), roles = POS_STAFF[P];
  if (!roles) return null;
  o.crew ||= {}; o.crewApps ||= {}; o.crewStarted ||= {};
  const staff = (o.crew[P] ||= {}), apps = (o.crewApps[P] ||= {}), started = (o.crewStarted[P] ||= {});
  for (const role of Object.keys(roles)) {
    if (staff[role] || started[role]) continue;
    // the first one comes with the job (the aide keeps the name the mail already knows: aides.js aideTeam)
    const rng = rngFor({ seed: state.seed, week: 0 }, 'crew_start', P, role);
    const known = role === 'aide' ? o.aides?.[P] : null;
    staff[role] = { ...mkStaffer(rng, role, 'start', roles), skill: known?.skill ?? 3, salary: SALARY[3], hiredWeek: state.week, ...(known ? { name: known.name, gender: known.gender || null } : {}) };
    started[role] = true;
  }
  return { staff, apps, roles };
}

/** Ensure the office exists (older saves; any MP). */
export function ensureOffice(state) {
  const p = state.player;
  if (!p.office) p.office = { staff: { riding: null, hill: null }, applicants: { riding: [], hill: [] }, applyRound: 0, requests: [], requestLog: [], lobby: { asks: [], ledger: [] }, quests: [], questOffers: [], appearances: [], proposal: null };
  const o = p.office;
  o.lobby ||= { asks: [], ledger: [] }; o.quests ||= []; o.questOffers ||= []; o.appearances ||= []; o.requests ||= []; o.requestLog ||= [];
  if (hasOffice(state)) {
    for (const role of ['riding', 'hill']) {
      if (!o.staff[role] && !o.applicants[role]?.length) {
        // the first staffer comes with the office (the outgoing MP's, or the association's pick); the MP can replace them
        const rng = rngFor(state, `staff_start_${role}`);
        o.staff[role] = { ...mkStaffer(rng, role, 'start'), skill: 3, salary: SALARY[3], hiredWeek: state.week };
      }
    }
  }
  return o;
}

export function openHiring(state, role) {
  const o = ensureOffice(state), S = staffSlots(state);
  if (!S?.roles[role]) return { ok: false, error: 'No such job.' };
  o.applyRound = (o.applyRound || 0) + 1;
  S.apps[role] = applicants(state, role);
  return { ok: true, applicants: S.apps[role] };
}
export function hire(state, role, applicantId) {
  const S = staffSlots(state);
  if (!S?.roles[role]) return { ok: false, error: 'No such job.' };
  const a = (S.apps[role] || []).find((x) => x.id === applicantId);
  if (!a) return { ok: false, error: 'That applicant has moved on.' };
  if (S.staff[role]) fire(state, role, { quiet: true });
  S.staff[role] = { ...a, hiredWeek: state.week, morale: 65 };
  S.apps[role] = [];
  return { ok: true, staffer: S.staff[role], text: `${a.name} starts Monday in ${S.roles[role].where}.` };
}
export function fire(state, role, { quiet = false } = {}) {
  const S = staffSlots(state);
  const s = S?.staff[role];
  if (!s) return { ok: false, error: 'Nobody in that job.' };
  S.staff[role] = null;
  if (!quiet) { applyDelta(state, { path: 'stress', amount: 2, reason: `Let ${s.name} go`, kind: 'office' }); if (role === 'riding') applyDelta(state, { path: 'association', amount: -2, reason: `${s.name} was popular with the volunteers`, kind: 'office' }); }
  return { ok: true, text: `${s.name} clears the desk.` };
}
/** Set what a staffer spends their time on (one of the job's focuses). */
export function setStaffFocus(state, role, focus) {
  const S = staffSlots(state);
  const s = S?.staff[role];
  if (!s) return { ok: false, error: 'Nobody in that job.' };
  if (!S.roles[role].focuses[focus]) return { ok: false, error: 'Not part of that job.' };
  if (s.focus === focus) return { ok: true, text: `${s.name} is on it already.` };
  s.focus = focus; s.morale = clamp(s.morale - 2, 0, 100);
  return { ok: true, text: `${s.name} turns to ${S.roles[role].focuses[focus].split(':')[0]}.` };
}
/** Management: a word of thanks, a raise, or a talk about the work. */
export function manageStaff(state, role, how) {
  const s = staffSlots(state)?.staff[role];
  if (!s) return { ok: false, error: 'Nobody in that job.' };
  if (how === 'praise') { s.morale = clamp(s.morale + 8, 0, 100); return { ok: true, text: `${s.name} looks pleased.` }; }
  if (how === 'raise') { s.salary += 1000; s.morale = clamp(s.morale + 15, 0, 100); applyDelta(state, { path: hasOffice(state) ? 'money.riding' : 'money.personal', amount: -500, reason: `A raise for ${s.name}`, kind: 'office' }); return { ok: true, text: `${s.name} takes the raise; the office budget feels it.` }; }
  if (how === 'push') { s.morale = clamp(s.morale - 10, 0, 100); s.skill = Math.min(5, s.skill + (s.morale > 50 ? 0.5 : 0)); return { ok: true, text: s.morale > 50 ? `${s.name} takes it on board.` : `${s.name} goes quiet. Watch that.` }; }
  return { ok: false, error: 'Not a thing you can do.' };
}
const eff = (s) => (s ? s.skill * (0.6 + s.morale / 250) : 0);

// ------------------------------------------------------------------------------------------------ the constituency office
// Batch 7: requests come from the riding's own facts: its setting, its region's industries, its language, named people
// on named streets. A kind of request does not come back for eight weeks, and never twice in one week.
const INDUSTRY = F({
  Atlantic: { rural: ['the fish plant', 'the pulp mill', 'the coal mine'], urban: ['the shipyard', 'the dockyard', 'the refinery'] },
  Quebec: { rural: ['the asbestos mine', 'the paper mill', 'the dairy co-op'], urban: ['the textile mill', 'the aircraft plant', 'the shoe factory'] },
  Ontario: { rural: ['the cheese factory', 'the nickel mine', 'the tobacco co-op'], urban: ['the auto plant', 'the steel mill', 'the appliance factory'] },
  Prairies: { rural: ['the grain elevator', 'the potash mine', 'the packing plant'], urban: ['the CN shops', 'the refinery', 'the packing plant'] },
  BC: { rural: ['the sawmill', 'the cannery', 'the copper mine'], urban: ['the shipyard', 'the sawmill', 'the docks'] },
  North: { rural: ['the mine', 'the co-op store', 'the airstrip'], urban: ['the mine', 'the hospital', 'the airstrip'] },
});
const STREETS = F({ en: ['Elm Street', 'the Second Concession', 'King Street', 'Victoria Avenue', 'Church Street', 'Mill Road', 'Water Street', 'the Base Line'], fr: ['rue Principale', 'le rang Saint-Joseph', 'rue de l\'Église', 'boulevard Saint-Laurent', 'rue Notre-Dame', 'le chemin du Roy'] });
const VILLAGES = F({ Atlantic: ['Port Hood', 'Cape Sable', 'Grand Bank', 'Petit-de-Grat'], Quebec: ['Saint-Félix', 'Sainte-Anne', 'Lac-aux-Sables', 'Saint-Ours'], Ontario: ['Ballinafad', 'Mount Forest', 'Glen Morris', 'Elmvale'], Prairies: ['Elbow', 'Carievale', 'Wynyard', 'Vulcan'], BC: ['Lumby', 'Port Edward', 'Salmo', 'Hagensborg'], North: ['Fort Providence', 'Carmacks', 'Rae', 'Mayo'] });
const isUrban = (r) => ['urban', 'suburban'].includes(r?.setting);
// {kind, when(r, state), subject(c), body(c), fix, stakes}: c = {who, Who, sur, title, street, town, village, plant, n,
// m, ago(n), prime, vote}. What a letter says about the season, the price of money or the member's vote is read from the
// calendar and the record: the mail never complains of a vote that was not cast, nor of a spring flood at Christmas.
const MONTHS = F(['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']);
/** The last recorded vote the member cast in the four weeks before now, in the words a constituent would use, or null. */
export function lastVoteCast(state) {
  const d = [...(state.house?.divisions || [])].reverse().find((x) => x.week <= state.week && x.week >= state.week - 4 && ['yea', 'nay'].includes(x.playerVote) && x.short);
  return d ? { how: d.playerVote === 'yea' ? 'for' : 'against', on: d.short } : null;
}
const inTerm = (m) => [8, 9, 10, 1].includes(m);
const REQUESTS = F([
  { kind: 'pension', g: 'f', subject: (c) => `${c.Who}'s pension cheque has stopped`, body: (c) => `${c.title} ${c.sur} of ${c.street}, ${c.town}, has had no Old Age Security cheque for two months, since a change of address the department says it never received.`, fix: 'casework', stakes: 2 },
  { kind: 'immigration', subject: (c) => `The ${c.sur} family's sponsorship is stuck`, body: (c) => `The ${c.sur}s run the corner store on ${c.street}. The mother's sponsorship has sat at the visa office in Rome for a year, and the father has stopped sleeping.`, fix: 'call', stakes: 3 },
  { kind: 'ui', g: 'm', subject: (c) => `A UI claim refused: laid off at ${c.plant}`, body: (c) => `${c.Who} was laid off at ${c.plant} and told he quit. His foreman says he did not, in writing.`, fix: 'casework', stakes: 2 },
  { kind: 'passport', subject: (c) => `${c.Who} needs a passport by Friday`, body: (c) => `${c.Who} flies to a funeral overseas on Saturday; the passport office has lost the application and the photographs.`, fix: 'call', stakes: 1 },
  { kind: 'veterans', g: 'm', subject: (c) => `${c.Who}'s disability pension review`, body: (c) => `${c.Who} was at Dieppe. He has waited fourteen months for the review of his disability pension, and his wife writes the letters now.`, fix: 'letter', stakes: 3 },
  { kind: 'farm', when: (r) => !isUrban(r), subject: (c) => `Farm Credit is calling the ${c.sur} loan`, body: (c) => `A young couple on the ${c.sur} place outside ${c.village} face foreclosure, with money at ${c.prime} per cent and the crop ${c.m >= 5 && c.m <= 9 ? 'not yet in' : 'sold for less than it cost'}.`, fix: 'call', stakes: 3 },
  { kind: 'post', when: (r) => !isUrban(r), subject: (c) => `The post office in ${c.village} may close`, body: (c) => `Canada Post is reviewing the post office in ${c.village}. The township council wants you on side, and the postmistress has been there thirty-one years.`, fix: 'visit', stakes: 4 },
  { kind: 'grant', subject: (c) => `A Canada Works grant for the ${c.town} arena`, body: (c) => `The arena board in ${c.town} wants a letter of support for a Canada Works application: a new roof, and eleven jobs for the ${c.m >= 2 && c.m <= 6 ? 'summer' : 'winter'}.`, fix: 'letter', stakes: 2 },
  { kind: 'tax', subject: (c) => `Revenue Canada has reassessed ${c.Who}`, body: (c) => `${c.Who}, a contractor on ${c.street}, has been reassessed for three years and cannot get a call back from the district office.`, fix: 'casework', stakes: 2 },
  { kind: 'complaint', when: (r, s) => !!lastVoteCast(s), subject: (c) => `An angry letter from ${c.Who} about your vote`, body: (c) => `${c.Who}, a party member for thirty years, writes in pen, hard enough to tear the page. You voted ${c.vote.how} ${c.vote.on}. "Whom were you thinking of?"`, fix: 'visit', stakes: 1 },
  { kind: 'layoff', subject: (c) => `Layoff notices at ${c.plant}`, body: (c) => `${c.n} people at ${c.plant} have their notices. The local wants to know whether there is a federal program, and whether their member will come and say so at the gate.`, fix: 'visit', stakes: 4 },
  { kind: 'wharf', when: (r) => !isUrban(r) && ['Atlantic', 'BC'].includes(r?.region), subject: (c) => `The government wharf at ${c.village} is falling in`, body: (c) => `The wharf at ${c.village} lost another section in the last storm. Small Craft Harbours says it is on a list; the fishermen say the list is older than the wharf.`, fix: 'letter', stakes: 3 },
  { kind: 'licence', when: (r) => !isUrban(r) && ['Atlantic', 'BC', 'Quebec'].includes(r?.region), subject: (c) => `${c.Who} has lost a fishing licence`, body: (c) => `${c.Who} missed the renewal while in hospital, and Fisheries has given the licence to the next name on the list.`, fix: 'call', stakes: 3 },
  { kind: 'branchline', when: (r) => !isUrban(r) && r?.region === 'Prairies', subject: (c) => `CN wants to abandon the line to ${c.village}`, body: (c) => `The Canadian Transport Commission hears CN's application to abandon the branch line to ${c.village} next month. Without it, the elevator closes.`, fix: 'visit', stakes: 4 },
  { kind: 'graincars', when: (r) => !isUrban(r) && r?.region === 'Prairies', subject: (c) => `No grain cars for ${c.village}`, body: (c) => `The elevator at ${c.village} has been full since ${c.ago(2)} and the Wheat Board has sent no cars. ${c.Who} has a quota and nowhere to put it.`, fix: 'call', stakes: 2 },
  { kind: 'french', when: (r) => r?.language !== 'anglophone' || r?.region === 'Quebec', subject: (c) => `No service in French at the ${c.town} office`, body: (c) => `${c.Who} was told at the federal office in ${c.town} to come back with someone who speaks English.`, fix: 'letter', stakes: 2 },
  { kind: 'student', subject: (c) => (inTerm(c.m) ? `${c.Who}'s student loan has not come` : `The bank is calling in ${c.Who}'s student loan`), body: (c) => (inTerm(c.m) ? `${c.Who} is in second year and the Canada Student Loan has not come. Tuition was due on the first.` : `${c.Who} finished in the spring and is still looking for work. The bank wants the first payment on the Canada Student Loan now.`), fix: 'casework', stakes: 1 },
  { kind: 'customs', subject: (c) => `Customs held ${c.Who}'s truck`, body: (c) => `${c.Who}'s truck has sat at the border for four days over a form that nobody can find. There is a load of produce in the back.`, fix: 'call', stakes: 2 },
  { kind: 'housing', when: isUrban, subject: (c) => `CMHC turned down the ${c.street} co-op`, body: (c) => `The housing co-op on ${c.street} has its land and its members, and a letter from CMHC saying no without saying why.`, fix: 'letter', stakes: 3 },
  { kind: 'noise', when: isUrban, subject: (c) => `Aircraft noise over ${c.street}`, body: (c) => `A petition with four hundred names from ${c.street} and the streets around it, about the new flight path and the five-forty-five departure.`, fix: 'letter', stakes: 2 },
  { kind: 'citizenship', subject: (c) => `${c.Who}'s citizenship ceremony keeps being put off`, body: (c) => `${c.Who} passed the test in ${c.ago(4)}. The ceremony has been postponed three times, and the job offer depends on it.`, fix: 'call', stakes: 1 },
  { kind: 'smallbiz', subject: (c) => `A small business loan for ${c.sur}'s Hardware`, body: (c) => `${c.sur}'s Hardware on ${c.street} has been turned down by the Federal Business Development Bank. Three jobs, and the only hardware store in ${c.town}.`, fix: 'call', stakes: 2 },
  { kind: 'band', when: (r) => !isUrban(r), subject: () => 'A letter from the band council', body: (c) => `The chief and council near ${c.village} write about a housing allocation from Indian Affairs that was promised in ${c.ago(3)} and has not come.`, fix: 'visit', stakes: 3 },
  { kind: 'flood', when: (r) => !isUrban(r), subject: (c) => `Flood claims in ${c.village}`, body: (c) => `${c.m >= 4 && c.m <= 9 ? `The river came up into the basements of ${c.village} ${c.m <= 6 ? 'this spring' : 'in April'}` : `The ${c.ago(2)} storm put water in the basements of ${c.village}`}. The disaster assistance forms went to Ottawa and did not come back.`, fix: 'casework', stakes: 2 },
]);
export const HANDLE = F({
  staff: { label: 'Give it to the riding staffer', hours: 0, note: 'Free; how well it goes depends on the staffer.' },
  call: { label: 'Call the department yourself', hours: 1, note: 'An MP on the line moves files.' },
  letter: { label: 'Write to the minister', hours: 1, note: 'Slow, but on the record and in the file.' },
  visit: { label: 'Go and see them', hours: 2, note: 'The most personal; only from the riding.' },
  decline: { label: 'Explain you cannot help', hours: 0, note: 'Honest; they will not thank you.' },
});

function constituent(world, r, rng, gender = null) {
  const lang = r?.language === 'francophone' ? 'fr' : 'en', region = r?.region || 'Ontario';
  const g = gender || (rng.chance(0.5) ? 'f' : 'm');
  const firsts = world.names?.first?.[lang]?.[g] || {};
  const pool = Object.values(firsts).flat();
  const lasts = world.names?.last?.[region]?.[lang] || world.names?.last?.[region]?.en || ['Wilson', 'Tremblay', 'Kowalski'];
  const first = pool.length ? rng.pick(pool) : (g === 'f' ? 'Margaret' : 'John');
  const sur = rng.pick(lasts);
  return { who: `${first} ${sur}`, sur, gender: g, title: g === 'f' ? (lang === 'fr' ? 'Madame' : 'Mrs.') : (lang === 'fr' ? 'Monsieur' : 'Mr.') };
}
/** The week's mail from the riding (exported for the tests). */
export function newRequests(state, world, rng) {
  const o = state.player.office;
  const r = riding(state, world);
  const n = rng.int(1, isUrban(r) ? 3 : 2);
  // a kind of request does not come back within eight weeks (open, handled or lapsed), nor twice in a week
  const seen = (o.requestKinds ||= []).filter((x) => x.week > state.week - 8);
  o.requestKinds = seen.slice(-40);
  const recent = new Set([...seen.map((x) => x.kind), ...o.requests.filter((x) => x.status === 'open').map((x) => x.kind)]);
  const lang = r?.language === 'francophone' ? 'fr' : 'en';
  const month = Number(state.date.slice(5, 7));
  for (let i = 0; i < n; i++) {
    const pool = REQUESTS.filter((t) => !recent.has(t.kind) && (!t.when || t.when(r, state)));
    if (!pool.length) break;
    const t = rng.pick(pool);
    const id = `req_${state.week}_${i}`;
    if (o.requests.some((x) => x.id === id)) continue;
    const who = constituent(world, r, rng, t.g || null);
    const c = { ...who, Who: who.who, street: rng.pick(STREETS[lang].filter((x) => !isUrban(r) || !/Concession|Base Line|Mill Road|rang|chemin/.test(x))), town: place(r).trim(), village: rng.pick(VILLAGES[r?.region] || VILLAGES.Ontario), plant: rng.pick((INDUSTRY[r?.region] || INDUSTRY.Ontario)[isUrban(r) ? 'urban' : 'rural']), n: rng.int(4, 40) * 10, m: month, ago: (k) => MONTHS[(month - 1 - k + 12) % 12], prime: Math.round((state.economy?.weekly?.prime ?? 12.5) * 4) / 4, vote: lastVoteCast(state) };
    recent.add(t.kind);
    o.requestKinds.push({ week: state.week, kind: t.kind });
    o.requests.push({ id, kind: t.kind, subject: t.subject(c), text: t.body(c), who: t.kind === 'band' ? null : { name: c.who, role: '', gender: c.gender }, best: t.fix, stakes: t.stakes, week: state.week, due: state.week + 3, status: 'open' });
  }
}

/** The MP decides how a request is handled. Effects land now; the outcome is plain. */
export function handleRequest(state, world, id, how) {
  const o = ensureOffice(state);
  const q = o.requests.find((x) => x.id === id && x.status === 'open');
  if (!q) return { ok: false, error: 'That request is already dealt with.' };
  const H = HANDLE[how];
  if (!H) return { ok: false, error: 'Not a way to handle it.' };
  const rng = rngFor(state, `req_${id}`);
  let good;
  if (how === 'decline') good = false;
  else if (how === 'staff') { const s = o.staff.riding; good = !!s && rng.chance(clamp(0.25 + eff(s) * 0.12 + (s.focus === 'casework' ? 0.15 : 0), 0, 0.9)); }
  else good = rng.chance(how === q.best ? 0.85 : 0.6);
  if (H.hours) state.player.hours.cardHours = (state.player.hours.cardHours || 0) + H.hours;
  q.status = good ? 'solved' : how === 'decline' ? 'declined' : 'failed';
  q.how = how;
  const amt = good ? q.stakes * 0.8 : how === 'decline' ? -0.5 : -0.3;
  applyDelta(state, { path: 'local', amount: amt, reason: `Constituent: ${q.subject}`, kind: 'office' });
  if (good && q.stakes >= 3) applyDelta(state, { path: 'association', amount: 1, reason: 'Word gets round the riding', kind: 'office' });
  o.requestLog.push({ week: state.week, subject: q.subject, how, status: q.status });
  const text = good ? `Sorted. ${q.subject.replace(/^An? /, 'The ')}: they will tell their neighbours.` : how === 'decline' ? 'You explain. They are polite, and they will remember.' : 'It did not move this time. The file stays thick.';
  return { ok: true, status: q.status, text };
}

// ------------------------------------------------------------------------------------------------ staff advice on writing
/** Written pieces (not spoken ones) get both staffers' notes before they go public. Returns null for oral pieces. */
export function needsStaffReview(state, kind) { return (isPress(state) && PRESS_KINDS.includes(kind)) || (!isPress(state) && !!staffRoles(state) && !SPOKEN.includes(kind) && !!DOC_KINDS[kind]); }
export function staffReview(state, world, doc, text) {
  if (!needsStaffReview(state, doc.kind)) return null;
  // a reporter has no staff: the editor and the copy desk read a story or a column before it runs
  if (isPress(state)) { const rv = editorReview(state, world, doc, text); const clerk = staffSlots(state)?.staff.aide; if (rv && clerk) { rv.notes.push(crewNote(state, world, 'aide', clerk, doc, text)); doc.staffReview = rv; } return rv; }
  if (!hasOffice(state)) return crewReview(state, world, doc, text);
  const o = ensureOffice(state);
  const t = String(text || '');
  const lower = t.toLowerCase();
  const words = t.split(/\s+/).filter(Boolean).length;
  const r = riding(state, world);
  const notes = [];
  const hill = o.staff.hill, rid = o.staff.riding;
  const band = DOC_KINDS[doc.kind].wordBand;
  if (hill) {
    const h = [];
    if (words < band[0]) h.push(`Too thin for a ${DOC_KINDS[doc.kind].label.toLowerCase()}: the brief wants ${band[0]}–${band[1]} words.`);
    if (words > band[1]) h.push('It runs long. Cut the second half of every paragraph.');
    if (!/\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|twelve|twenty|thirty|forty|fifty|hundred|thousand|million|billion|half|per cent)\b/i.test(t)) h.push('Put a number in it: a figure makes a reporter believe you.');
    if (/\b(always|never|everyone|nobody)\b/i.test(t)) h.push('An absolute ("always", "never") is a gift to the other side. Soften it.');
    // the line is the leader's to set: a leader, a Prime Minister or a member outside any caucus is not asked to carry it
    const setsLine = state.government?.pm === state.player.id || state.parties?.[state.player.party]?.leaderId === state.player.id || sitsOutsideParty(state);
    const lineWords = String(doc.brief?.partyLine || '').toLowerCase().split(/\W+/).filter((w) => w.length > 4 && !/^(about|which|their|there|these|those|would|should|could|government|canadians?)$/.test(w));
    const issueWords = String(doc.brief?.issue?.title || '').toLowerCase().split(/\W+/).filter((w) => w.length > 4);
    if (!setsLine && lineWords.length && !lineWords.some((w) => lower.includes(w)) && !issueWords.some((w) => lower.includes(w))) h.push(`It does not say the party's line on ${doc.brief?.issue?.title ? lowerKeep(doc.brief.issue.title) : 'the file'}; the whip may ask why.`);
    if (hill.focus === 'media' && !/[.!?]["']?\s*$/.test(t.split('\n')[0] || '')) h.push('Lead with one sentence that would survive as a headline.');
    if (hill.focus === 'policy') h.push('Name the program or the act: it reads as work, not opinion.');
    notes.push({ role: 'hill', name: hill.name, skill: hill.skill, lines: h.slice(0, hill.skill >= 4 ? 4 : 2), verdict: h.length ? 'Fix it first' : 'Good to go' });
  }
  if (rid) {
    const h = [];
    if (r && !lower.includes(place(r).toLowerCase())) h.push(`Nobody in ${place(r)} will see themselves in it. Name a street, a plant, a family.`);
    if (/\b(stakeholders?|leverage|paradigm)\b/i.test(t)) h.push('That is Ottawa talk. The coffee shop will not read past it.');
    if (rid.focus === 'local_press') h.push('The weekly goes to bed Tuesday night: get it there by Monday.');
    if (rid.focus === 'organiser') { const pres = card(state, world, state.player.association?.presidentNpcId || state.player.people?.president); const pn = pres?.gender === 'f' ? 'she reads' : pres?.gender === 'm' ? 'he reads' : 'reading'; h.push(pres?.name ? `${pres.name}, the association president, should hear it from you before ${pn === 'reading' ? 'reading' : pn} it.` : 'The association president should hear it from you before reading it.'); }
    notes.push({ role: 'riding', name: rid.name, skill: rid.skill, lines: h.slice(0, rid.skill >= 4 ? 3 : 2), verdict: h.length > 1 ? 'Fix it first' : 'Good to go' });
  }
  const missing = ['hill', 'riding'].filter((k) => !o.staff[k]);
  const review = { week: state.week, notes, missing, ok: notes.every((n) => n.verdict === 'Good to go') };
  doc.staffReview = review;
  return review;
}

/** What a position's own staff look for in a written piece (batch 8): the job's own facts, then the craft. */
const CREW_LOOKS = F({
  mayor: { aide: (t, x) => [!/by-?law|council|ward/i.test(t) && 'Say what council will actually vote on: name the by-law or the ward.', x.place && !t.toLowerCase().includes(x.place.toLowerCase()) && `Put ${x.place} in the first line.`], second: (t) => [!/\d/.test(t) && 'Put a dollar figure in it: the city desk will ask.'] },
  mla: { aide: (t) => [!/minister|premier|legislature|bill/i.test(t) && 'Name the minister or the bill: the legislature reads for that.'], second: (t, x) => [x.place && !t.toLowerCase().includes(x.place.toLowerCase()) && `Nobody in ${x.place} will see themselves in it.`] },
  union: { aide: (t, x) => [x.employer && !t.includes(x.employer) && `Name ${x.employer}: the members want to see it in print.`, /\bstrike\b/i.test(t) && !/vote|mandate/i.test(t) && 'Do not say strike before the members have voted.'], second: (t) => [!/local|members|brothers|sisters/i.test(t) && 'Talk to the members, not about them.'] },
  business: { aide: (t, x) => [x.company && !t.includes(x.company) && `The board will want ${x.company} named.`, /\blay-?offs?\b/i.test(t) && 'Never the word lay-off in a release: the board will have your hide.'], second: (t) => [!/\d/.test(t) && 'A figure: jobs, payroll, dollars invested.'] },
  media: { aide: (t) => [!/["“]/.test(t) && 'The morgue has nothing on record from them: get a quotation.'] },
  staffer: { aide: (t, x) => [x.principal && !t.includes(x.principal.split(' ').slice(-1)[0]) && `It goes out under ${x.principal}'s name: write it in that voice.`] },
  organiser: { aide: (t) => [!/members|volunteers|riding/i.test(t) && 'The riding presidents read for one thing: what it asks of their volunteers.'], second: (t) => [!/\d/.test(t) && 'Give the field a number: members, captains, dollars.'] },
  senator: { aide: (t) => [!/senate|committee|bill/i.test(t) && 'Say it is from the Senate: the clerk of the committee will want the bill named.'] },
  lobbyist: { aide: (t) => [!/client|industry|jobs/i.test(t) && 'Name who it is for. A brief with no client is an opinion.'], second: (t) => [!/\d/.test(t) && 'Statistics Canada has a table for this: use it.'] },
  candidate: { aide: (t, x) => [x.place && !t.toLowerCase().includes(x.place.toLowerCase()) && `Say ${x.place}: it is the riding you are asking.`] },
});
function crewNote(state, world, role, s, doc, text) {
  const S = staffSlots(state), t = String(text || ''), P = pos(state), p = state.player;
  const words = t.split(/\s+/).filter(Boolean).length;
  const band = DOC_KINDS[doc.kind]?.wordBand || [60, 400];
  const x = { place: p.present?.place || p.home?.town || null, employer: p.work?.employer || null, company: p.work?.company || null, principal: p.work?.principalName || null };
  const h = [];
  if (role === 'aide' && words < band[0]) h.push(`Too thin: it wants ${band[0]}–${band[1]} words.`);
  if (role === 'aide' && words > band[1]) h.push('It runs long. Cut the second half of every paragraph.');
  h.push(...(CREW_LOOKS[P]?.[role]?.(t, x) || []).filter(Boolean));
  if (/\b(always|never|everyone|nobody)\b/i.test(t)) h.push('An absolute ("always", "never") is a gift to the other side. Soften it.');
  const label = S?.roles[role]?.label || 'Staff';
  return { role, label, name: s.name, title: `${s.name}, ${label.toLowerCase()}`, skill: s.skill, lines: h.slice(0, s.skill >= 4 ? 3 : 2), verdict: h.length > (role === 'aide' ? 0 : 1) ? 'Fix it first' : 'Good to go' };
}
/** Every position's staff read a written piece before it goes out (batch 8: needsStaffReview for all). */
function crewReview(state, world, doc, text) {
  const S = staffSlots(state);
  if (!S) return null;
  const notes = Object.entries(S.staff).filter(([, s]) => s).map(([role, s]) => crewNote(state, world, role, s, doc, text));
  const missing = Object.keys(S.roles).filter((k) => !S.staff[k]).map((k) => S.roles[k].label.toLowerCase());
  const review = { week: state.week, notes, missing, ok: notes.every((n) => n.verdict === 'Good to go') };
  doc.staffReview = review;
  return review;
}

// ------------------------------------------------------------------------------------------------ aide first drafts
const DRAFT_OPEN = F({
  press_release: (n, pl, iss, who) => `${n} calls for action on ${iss}\n\n${pl.toUpperCase()} — ${n}, ${who}, said today that people in ${pl} cannot wait any longer on ${iss}.`,
  op_ed: (n, pl, iss) => `In ${pl}, ${iss} is not an abstraction. It is the conversation at every kitchen table I sit at.`,
  statement: (n, pl, iss) => `Statement by ${n} on ${iss}.`,
  pitch_letter: (n, pl, iss) => `Dear Minister,\n\nI write on behalf of my constituents in ${pl} about ${iss}.`,
  caucus_submission: (n, pl, iss) => `To the caucus committee: a note from ${n} (${pl}) on ${iss}.`,
  maiden_speech: (n, pl, iss) => `Mr. Speaker, it is an honour to rise for the first time as the member for ${pl}, and to speak on ${iss}.`,
  debate_speech: (n, pl, iss) => `Mr. Speaker, I rise to speak on ${iss}, and on what it means for the people of ${pl}.`,
  so43: (n, pl, iss) => `Mr. Speaker, the people of ${pl} are asking a plain question about ${iss}.`,
  caucus_speech: (n, pl, iss) => `Colleagues, a word from ${pl} on ${iss}.`,
  qp_question: (n, pl, iss) => `Mr. Speaker, my question is for the government, on ${iss}.`,
});
/** A label for whatever a document is about: an issue object, a target object or a string. */
const aboutOf = (x) => (x == null ? null : typeof x === 'string' ? x : x.title || x.label || x.name || x.say || null);
/** An optional first draft from the Hill staffer: a real first pass, with the one line only the player can write left open. Code-built, no AI. */
export function aideDraft(state, world, doc) {
  const p = state.player, r = riding(state, world);
  const n = p.name || 'the Member', pl = r ? place(r) : 'Ottawa';
  const raw = aboutOf(doc.brief?.issueLabel) || aboutOf(doc.brief?.issue) || (typeof doc.target === 'string' && doc.target !== 'national' ? doc.target : aboutOf(doc.target)) || 'the file before the House';
  const iss = lowerKeep(raw);
  const P = pos(state);
  const who = P === 'mp' ? `Member of Parliament for ${r?.name || pl}` : P === 'candidate' ? `${partyLong(p.party)} candidate${r ? ` in ${r.name}` : ''}` : { senator: 'Senator', staffer: 'party strategist', organiser: 'party organiser', mayor: `mayor of ${pl}`, mla: 'provincial member', lobbyist: 'government-relations consultant', union: 'labour leader', business: 'business leader' }[P] || 'a party figure';
  const open = (DRAFT_OPEN[doc.kind] || ((a, b, c) => `${a} (${b}) on ${c}.`))(n, pl, iss, who);
  const hill = ensureOffice(state).staff.hill;
  const line = doc.brief?.partyLine ? String(doc.brief.partyLine).replace(/\s+/g, ' ').trim() : null;
  const town = r ? place(r) : 'this country';
  const body = [open, ''];
  if (line) body.push(`${line.replace(/[.]?$/, '.')} That is the position, and it is the right one for ${town}.`);
  body.push(`In ${town}, ${iss} is not a headline. It is a family deciding whether to renew a mortgage, a plant counting its orders, a young person looking at the bus schedule out of town.`);
  body.push('[Your own line: what you saw or heard yourself, the one a reporter would quote.]');
  body.push(`The government knows what is needed. ${doc.kind === 'pitch_letter' ? 'I ask you to act before the end of the session, and I would welcome a meeting.' : 'It should act before the end of the session, and say so plainly.'}`);
  if (doc.kind === 'press_release') body.push('', '-30-', `Contact: ${hill?.name || 'the office'}${p.name ? `, office of ${p.name}` : ''}`);
  if (doc.kind === 'pitch_letter') body.push('', 'Yours sincerely,', n);
  return { text: body.join('\n'), by: hill?.name || 'your aide', note: 'A first pass to rewrite in your own words: the bracketed line is yours to write. Judged writing rewards your voice, not the aide\'s.' };
}

// ------------------------------------------------------------------------------------------------ lobbyists
// Lobbyists deal with every position, and a lobbyist player deals with everyone (lobby.js). The office keeps the
// approaches and the influence ledger; a promise made to a lobbyist becomes a side quest.
export { LOBBYISTS } from './lobby.js';
/** Take the meeting and agree, take the meeting and decline, or refuse to see them. Influence is logged, visibly. */
export function answerLobbyist(state, world, id, how) {
  ensureOffice(state);
  return answerApproach(state, world, id, how, { questFrom: (q) => questFrom(state, q) });
}
/** A lobbyist player takes a client's case to someone (lobby.js). */
export function lobbyApproach(state, world, o) { ensureOffice(state); return lobbyApproachTo(state, world, o); }

// ------------------------------------------------------------------------------------------------ side quests and commitments
// Batch 7: every position has its own pool, and the game makes more from what is going on, so the offers never stop.
// A quest is offered only when every step is open to the position; one whose step closes (a change of career, a riding
// given up) lapses without a penalty. Steps are activities, the position's own work, public appearances or writing.
const QUEST_POOL = F([
  { id: 'q_bridge', title: 'Save the {town} bridge', text: 'The provincial engineers condemned the bridge; the federal infrastructure money needs a champion. Lobby the minister twice and hold a town hall.', steps: [{ activity: 'lobby_minister', times: 2 }, { activity: 'town_hall', times: 1 }], weeks: 8, reward: { local: 4, association: 3 }, broken: { local: -2 } },
  { id: 'q_plant', title: 'Keep the plant open', text: 'The biggest employer in {town} may close. Meet the union, the owners and the minister: committee work, a statement in the House and a fundraiser for the strike fund.', steps: [{ activity: 'committee_work', times: 2 }, { activity: 'so43', times: 1, doc: true }, { activity: 'events_circuit', times: 1 }], weeks: 8, reward: { local: 5, 'groups.labour': 2 }, broken: { local: -3 } },
  { id: 'q_members', title: 'Rebuild the association', text: 'The association is down to its last loyalists. Two membership drives and a riding executive meeting.', steps: [{ activity: 'membership_drive', times: 2 }, { activity: 'riding_exec', times: 1 }], weeks: 10, reward: { association: 8, members: 120 } },
  { id: 'q_gallery', title: 'Get noticed in the Gallery', text: 'Nobody in the Press Gallery knows your name. Cultivate two journalists, hold a press conference and publish an op-ed.', steps: [{ activity: 'cultivate_journalist', times: 2 }, { activity: 'press_conference', times: 1 }, { activity: 'op_ed', times: 1, doc: true }], weeks: 10, reward: { press: 4, profile: 3 } },
  { id: 'q_file', title: 'Master a file', text: 'The caucus needs someone who knows the file cold. Ten hours of study and two committee sessions.', steps: [{ activity: 'file_study', times: 3 }, { activity: 'committee_work', times: 2 }], weeks: 8, reward: { caucus: 3, 'leader.competence': 2 } },
  { id: 'q_promise', title: 'Keep the campaign promise', text: 'You promised the seniors\' centre in {town} a new van. Clear the casework, write the minister and announce it.', steps: [{ activity: 'casework', times: 2 }, { activity: 'lobby_minister', times: 1 }, { activity: 'press_release', times: 1, doc: true }], weeks: 8, reward: { local: 4, 'groups.seniors': 2 }, broken: { local: -3, press: -1 }, commitment: true },
  { id: 'q_doors', title: 'Every door on the main street', text: 'The weekly says nobody has seen you on {town}\'s main street since the last campaign. Knock on the doors, sit at the coffee counter, and let them see you.', steps: [{ activity: 'door_knock', times: 2 }, { activity: 'coffee_row', times: 2 }], weeks: 6, reward: { local: 3, association: 1 } },
]);
const POS_QUESTS = F({
  mayor: [
    { id: 'qm_arena', title: 'The arena grant', text: 'The old arena\'s roof failed the inspection, and the minor hockey league has nowhere to play in {town}. Put it through council, take the town\'s case to Ottawa for the federal share, and keep City Hall behind it.', steps: [{ activity: 'mayor_council', times: 1 }, { activity: 'mayor_ottawa', times: 1 }, { activity: 'city_hall', times: 2 }], weeks: 8, reward: { 'patron.council': 6, profile: 2 }, broken: { 'patron.council': -3 }, commitment: true },
    { id: 'qm_sewer', title: 'The sewage plant before the spring thaw', text: 'The province has ordered {town} to fix the sewage plant, and the ratepayers will not pay for all of it. Walk main street, take it to Ottawa and stand up in public for the bill.', steps: [{ activity: 'town_rounds', times: 2 }, { activity: 'mayor_ottawa', times: 1 }, { activity: 'speech', times: 1 }], weeks: 9, reward: { 'patron.council': 5, 'groups.municipal': 1 }, broken: { 'patron.council': -2 } },
  ],
  mla: [
    { id: 'qa_pmb', title: 'A private member\'s bill', text: 'You have a bill in the drawer: a small one, on the thing your constituents raise at every door. Carry the file, ask the minister in the House twice and make the case in the papers.', steps: [{ activity: 'mla_file', times: 1 }, { activity: 'mla_question', times: 2 }, { activity: 'op_ed', times: 1, doc: true }], weeks: 10, reward: { 'patron.legislature': 6, profile: 2 }, broken: { 'patron.legislature': -2 }, commitment: true },
    { id: 'qa_hospital', title: 'Keep the hospital wing open', text: 'The ministry wants to close the wing in {town}. Work the constituency office, sit through the estimates and speak at the rally.', steps: [{ activity: 'mla_office', times: 2 }, { activity: 'mla_house', times: 2 }, { activity: 'speech', times: 1 }], weeks: 8, reward: { 'patron.legislature': 4, 'groups.seniors': 1 }, broken: { 'patron.legislature': -2 } },
  ],
  union: [
    { id: 'qu_contract', title: 'A first contract at the new plant', text: 'The workers at the new plant outside {town} signed cards in the spring; the company has not sat down since. Two rounds at the table, the shop floor every week and a rally if it comes to that.', steps: [{ activity: 'union_bargain', times: 2 }, { activity: 'shop_floor', times: 2 }, { activity: 'union_rally', times: 1 }], weeks: 10, reward: { 'patron.members': 8, 'groups.labour': 1.5 }, broken: { 'patron.members': -4 }, commitment: true },
    { id: 'qu_safety', title: 'An inquiry after the accident', text: 'A man was hurt on the night shift, and the company calls it his own fault. Run the office through it, call the press, and find a reporter who will stay with it.', steps: [{ activity: 'union_office', times: 2 }, { activity: 'press_conference', times: 1 }, { activity: 'cultivate_journalist', times: 1 }], weeks: 8, reward: { 'patron.members': 5, press: 1.5 }, broken: { 'patron.members': -2 } },
  ],
  business: [
    { id: 'qb_dinner', title: 'The leader\'s dinner', text: 'The party wants a thousand people in a hotel ballroom and the leader at the head table, and it has asked you to fill it. Host the dinner, make the calls and work the lunches.', steps: [{ activity: 'biz_dinner', times: 1 }, { activity: 'fundraising_calls', times: 2 }, { activity: 'business_lunch', times: 1 }], weeks: 8, reward: { partyBase: 3, 'patron.board': 3, donors: 15 }, broken: { partyBase: -2 }, commitment: true },
    { id: 'qb_line', title: 'Bring the new line home', text: 'Head office is choosing between {town} and a plant in Ohio for the new line. Run the company through the numbers, see the minister and make the case to the Chamber.', steps: [{ activity: 'run_firm', times: 2 }, { activity: 'biz_minister', times: 1 }, { activity: 'biz_chamber', times: 1 }], weeks: 9, reward: { 'patron.board': 6, 'groups.business': 1 }, broken: { 'patron.board': -3 } },
  ],
  staffer: [
    { id: 'qs_scrum', title: 'Get your principal through a hostile scrum', text: 'The Gallery smells blood after this week\'s story, and your principal walks out of the chamber into the cameras on Thursday. Brief them twice, run the issues desk on it and write the lines.', steps: [{ activity: 'brief_principal', times: 2 }, { activity: 'war_room', times: 2 }, { activity: 'speechwrite', times: 1 }], weeks: 6, reward: { 'patron.principal': 7, caucus: 1 }, broken: { 'patron.principal': -3 }, commitment: true },
    { id: 'qs_tour', title: 'The principal\'s western swing', text: 'Four cities in five days, and the advance work is yours. Travel with your principal, write the speeches and keep a reporter friendly.', steps: [{ activity: 'travel_principal', times: 2 }, { activity: 'speechwrite', times: 1 }, { activity: 'cultivate_journalist', times: 1 }], weeks: 8, reward: { 'patron.principal': 5, profile: 1 } },
  ],
  organiser: [
    { id: 'qo_300', title: 'Three hundred members before the convention', text: 'The national director wants three hundred new members signed before the delegates are chosen. Call the riding presidents, clean the lists and spend two weekends on the road.', steps: [{ activity: 'organiser_calls', times: 2 }, { activity: 'org_list', times: 1 }, { activity: 'organiser_road', times: 2 }], weeks: 10, reward: { 'patron.director': 7, partyBase: 2 }, broken: { 'patron.director': -3 }, commitment: true },
    { id: 'qo_slate', title: 'A candidate in every riding in the region', text: 'Six ridings have no candidate and no one asking. Find two, and spend a weekend making sure the associations are ready for them.', steps: [{ activity: 'org_recruit', times: 2 }, { activity: 'organiser_road', times: 1 }], weeks: 9, reward: { 'patron.director': 5, caucus: 1.5 } },
  ],
  media: [
    { id: 'qr_series', title: 'A three-part series', text: 'The desk has given you three days of the front section if you can fill them. Write three stories that run, and work the sources that make them more than the press releases.', steps: [{ activity: 'write_story', times: 3 }, { activity: 'work_sources', times: 2 }], weeks: 8, reward: { 'patron.editor': 6, press: 2, profile: 1 }, broken: { 'patron.editor': -3 } },
    { id: 'qr_money', title: 'Follow the money in the estimates', text: 'Somewhere in the blue books is a program that spends twice what it says. Read the papers and the Order Paper, then write it.', steps: [{ activity: 'read_papers', times: 2 }, { activity: 'write_story', times: 1 }], weeks: 6, reward: { 'patron.readers': 4, press: 1.5 } },
  ],
  lobbyist: [
    { id: 'ql_coalition', title: 'A coalition of firms', text: 'Four firms with the same problem and four different lawyers. Put them in one room, give them one brief, and walk it round the Hill.', steps: [{ activity: 'client_files', times: 2 }, { activity: 'lob_brief', times: 1 }, { activity: 'lob_reception', times: 1 }, { activity: 'hill_rounds', times: 1 }], weeks: 10, reward: { 'patron.clients': 7, 'groups.business': 1 }, broken: { 'patron.clients': -3 }, commitment: true },
    { id: 'ql_regs', title: 'Stop the regulation before it is gazetted', text: 'A regulation that would cost a client millions goes to the Gazette in six weeks. Walk the Hill twice, brief the minister\'s office and know the file better than the department does.', steps: [{ activity: 'hill_rounds', times: 2 }, { activity: 'lob_brief', times: 1 }, { activity: 'briefing_books', times: 1 }], weeks: 6, reward: { 'patron.clients': 5, caucus: 1 } },
  ],
  senator: [
    { id: 'qn_report', title: 'A Senate report the House must read', text: 'The committee has a reference nobody wanted. Make it the report the government cannot ignore: three sittings of study and a press conference to release it.', steps: [{ activity: 'senate_committee', times: 3 }, { activity: 'press_conference', times: 1 }], weeks: 10, reward: { profile: 3, caucus: 2, 'leader.competence': 1 } },
    { id: 'qn_region', title: 'The region\'s case for the port', text: 'The harbour commission wants its senator to carry the case for the port. Speak for the region, tour it for the party and give the long interview.', steps: [{ activity: 'senate_region', times: 2 }, { activity: 'regional_tour', times: 1 }, { activity: 'interview', times: 1 }], weeks: 8, reward: { profile: 2, partyBase: 2 } },
  ],
  candidate: [
    { id: 'qc_kitchen', title: 'A hundred kitchen tables', text: 'The campaign manager has a list of a hundred homes where the vote is soft. Sign up the members, knock on the doors and be seen at the school.', steps: [{ activity: 'cand_members', times: 1 }, { activity: 'door_knock', times: 2 }, { activity: 'school_visit', times: 1 }], weeks: 8, reward: { local: 3, association: 2 } },
  ],
});
const POOL_BY_ID = Object.fromEntries([...QUEST_POOL, ...Object.values(POS_QUESTS).flat()].map((q) => [q.id, q]));
const townOf = (state, world) => { const r = riding(state, world); return r ? place(r) : homeBase(state, world).town; };
function questFrom(state, t, r = null, world = null) {
  const town = r ? place(r) : world ? homeBase(state, world).town : place(r);
  return { id: t.id, title: t.title.replaceAll('{town}', town), text: t.text.replaceAll('{town}', town), steps: t.steps.map((s) => ({ ...s, done: 0 })), start: state.week, due: state.week + t.weeks, reward: t.reward, broken: t.broken || null, commitment: !!t.commitment, status: 'active' };
}
/** Can the player do this step at all in this position (now, or in a sitting week before it falls due)? */
export function stepOpen(state, world, step, weeks = 8) {
  const id = step.activity;
  if (ACTIVITIES[id]) {
    const a = availableActivities(state, world).find((x) => x.id === id);
    if (!a) return false;
    if (a.available) return true;
    if (a.why === 'the House is not sitting') { for (let w = state.week + 1; w <= state.week + weeks; w++) if (isSitting(world, w)) return true; }
    return false;
  }
  if ((POSITION_WORK[pos(state)] || []).some((w) => w.id === id)) return workList(state, world).some((w) => w.id === id && w.available !== false);
  if (APPEARANCES[id]) return PUBLIC_POS.includes(pos(state)) && (!APPEARANCES[id].writes || !needsWritingSeat(state, id));
  return false;
}
/** A step's name as the player reads it. */
export function stepName(state, id) { return ACTIVITIES[id]?.label || Object.values(POSITION_WORK).flat().find((w) => w.id === id)?.label || APPEARANCES[id]?.label || stepLabel(id) || String(id).replace(/_/g, ' '); }
const needsWritingSeat = (state, kind) => kind === 'op_ed' && pos(state) === 'media';
export function takeQuest(state, world, id) {
  const o = ensureOffice(state);
  const offer = o.questOffers.find((q) => q.id === id);
  const t = POOL_BY_ID[id] || offer;
  if (!t || o.quests.some((q) => q.id === id && q.status === 'active')) return { ok: false, error: 'Not on offer.' };
  if (!(t.steps || []).every((s) => stepOpen(state, world, s, t.weeks || 8))) return { ok: false, error: 'Not something you can do in your position.' };
  const q = questFrom(state, POOL_BY_ID[id] || { weeks: 8, reward: {}, ...t }, riding(state, world), world);
  o.quests.push(q);
  o.questOffers = o.questOffers.filter((x) => x.id !== id);
  return { ok: true, quest: q, text: `Taken on: ${q.title}. Due by week ${q.due}.` };
}
// what a quest the game makes up pays, by position: the position's own patron where it has one
const OWN_PATRON = F({ mayor: 'council', mla: 'legislature', union: 'members', business: 'board', staffer: 'principal', organiser: 'director', media: 'editor', lobbyist: 'clients' });
const GEN_TITLE = F({
  mp: (t, town) => `Carry ${t} for ${town}`, candidate: (t, town) => `Make ${t} the issue in ${town}`, senator: (t) => `A Senate question on ${t}`,
  staffer: (t) => `Get your principal ready on ${t}`, organiser: (t) => `Organise the party's answer on ${t}`, media: (t) => `The story behind ${t}`,
  mla: (t) => `Ottawa and the province on ${t}`, mayor: (t, town) => `What ${t} means for ${town}`, lobbyist: (t) => `A client's case on ${t}`,
  union: (t) => `The members' stake in ${t}`, business: (t) => `The firm's interest in ${t}`,
});
/** A quest made from the state of the game: the week's live issue (or home), two of the position's own activities and a piece of its own work or a public appearance. */
function genQuest(state, world, rng) {
  const P = pos(state), o = state.player.office;
  const town = townOf(state, world);
  const date = state.date || '';
  const live = (world.issues || []).filter((i) => (!i.live || i.live <= date) && (!i.until || i.until >= date));
  const used = new Set((o.quests || []).concat(o.questOffers || []).filter((q) => q.week >= state.week - 20 || q.start >= state.week - 20).map((q) => q.topic));
  const iss = rng.shuffle(live.slice()).find((i) => !used.has(i.id)) || null;
  const topic = iss ? lowerKeep(iss.title) : `${town}'s future`;
  const avail = new Set(availableActivities(state, world).filter((a) => a.available && !a.writes).map((a) => a.id));
  const base = (WEEK_BASE[P] || WEEK_BASE.mp).filter(([id]) => avail.has(id) && !['language_lessons'].includes(id));
  if (base.length < 1) return null;
  const acts = rng.shuffle(base.slice(0, 6)).slice(0, 2).map(([id]) => ({ activity: id, times: 2 }));
  const extra = rng.shuffle([...(workList(state, world).filter((w) => w.available !== false).map((w) => w.id)), ...(PUBLIC_POS.includes(P) ? ['speech', 'interview'] : [])])[0];
  const steps = [...acts, ...(extra ? [{ activity: extra, times: 1 }] : [])].filter((s) => stepOpen(state, world, s, 6));
  if (!steps.length) return null;
  const own = OWN_PATRON[P];
  const reward = own ? { [`patron.${own}`]: 4, profile: 1 } : hasRiding(state) ? { local: 2.5, profile: 1 } : { caucus: 1.5, profile: 1 };
  const label = (s) => ACTIVITIES[s.activity]?.label || (POSITION_WORK[P] || []).find((w) => w.id === s.activity)?.label || APPEARANCES[s.activity]?.label || s.activity;
  return { id: `qg_${state.week}_${P}_${(o.genN = (o.genN || 0) + 1)}`, title: (GEN_TITLE[P] || GEN_TITLE.mp)(topic, town), text: `${iss ? `Everyone is talking about ${topic}, and nobody in your line of work has said anything worth hearing about it.` : `Nobody is talking about ${town}'s future, which is why it needs saying.`} The work: ${steps.map((s) => `${lowerKeep(label(s))}${s.times > 1 ? ` (${s.times} times)` : ''}`).join(', ')}.`, steps, weeks: 6, reward, broken: null, topic: iss?.id || null, week: state.week, generated: true };
}
function offerQuests(state, world, rng) {
  const o = state.player.office;
  // an offer not taken goes stale after four weeks; one whose steps have closed goes at once
  o.questOffers = o.questOffers.filter((q) => (q.week ?? state.week) >= state.week - 4 && (q.steps || []).every((s) => stepOpen(state, world, s, q.weeks || 8)));
  if (o.questOffers.length >= 2) return;
  // errands that grow from the player's own record come first: home's project, the old government's decisions, an invitation back
  const rq = recordQuests(state, world).filter((q) => !o.quests.some((x) => x.id === q.id) && !o.questOffers.some((x) => x.id === q.id) && q.steps.every((s) => stepOpen(state, world, s, q.weeks)));
  if (rq.length && !o.questOffers.some((x) => String(x.id).startsWith('qr_')) && rng.chance(state.week <= 3 ? 0.9 : 0.35)) { o.questOffers.push({ ...rq[rng.int(0, rq.length - 1)], week: state.week }); return; }
  if (!rng.chance(state.week <= 3 ? 0.95 : 0.7)) return;
  // the running files make their own errands: the contract at the plant, the dinner's tables, the by-law, the bill
  if (FILE_POS.has(pos(state)) && rng.chance(0.4)) {
    const done = new Set([...o.quests.map((q) => q.id), ...o.questOffers.map((q) => q.id)]);
    const fq = fileQuests(state, world).filter((q) => !done.has(q.id) && q.steps.every((s) => stepOpen(state, world, s, q.weeks)));
    if (fq.length) { o.questOffers.push({ ...fq[0], week: state.week }); return; }
  }
  // the position's own pool and the general one, then (when those are spent) a quest made from the week
  const recent = new Set([...o.quests.filter((q) => q.status === 'active' || q.start >= state.week - 16).map((q) => q.id), ...o.questOffers.map((q) => q.id)]);
  const pool = [...(POS_QUESTS[pos(state)] || []), ...QUEST_POOL].filter((q) => !recent.has(q.id) && q.steps.every((s) => stepOpen(state, world, s, q.weeks)));
  if (pool.length && rng.chance(0.7)) { const t = rng.pick(pool); const town = townOf(state, world); o.questOffers.push({ id: t.id, title: t.title.replaceAll('{town}', town), text: t.text.replaceAll('{town}', town), weeks: t.weeks, steps: t.steps, reward: t.reward, broken: t.broken || null, commitment: !!t.commitment, week: state.week }); return; }
  const g = genQuest(state, world, rng);
  if (g) o.questOffers.push(g);
}
/** Count progress from what the player actually did (activity hours, documents, appearances, the position's own work). */
function progressQuests(state, world, lastWeek) {
  const p = state.player, o = p.office;
  for (const q of o.quests.filter((x) => x.status === 'active')) {
    for (const s of q.steps) {
      const inQ = (w) => w >= q.start && w <= lastWeek;
      const uses = [...new Set([...(p.actWeeks?.[s.activity] || []), ...(p.repeatWindow[s.activity] || [])])].filter(inQ).length;
      const docs = Object.values(p.docs || {}).filter((d) => inQ(d.week) && (d.kind === s.activity || d.activityId === s.activity) && ['applied', 'judged', 'aide'].includes(d.status)).length;
      const appear = (o.appearances || []).filter((a) => inQ(a.week) && a.kind === s.activity).length;
      // a position's own work (a question in the legislature, a delegation to Ottawa) and a reporter's filing count too
      const own = (o.work || []).filter((w) => inQ(w.week) && w.id === s.activity).length;
      const filed = s.activity === 'write_story' ? Object.values(p.docs || {}).filter((d) => inQ(d.week) && ['news_story', 'column'].includes(d.kind) && ['applied', 'judged'].includes(d.status)).length : s.activity === 'work_sources' ? (o.work || []).filter((w) => inQ(w.week) && w.kind === 'interview' && w.threadId).length : 0;
      s.done = Math.min(s.times, Math.max(s.done || 0, uses + docs + appear + own + filed));
    }
    const gain = (k, v, reason) => (k.startsWith('patron.') ? movePatron(state, k.slice(7), v, reason) : applyDelta(state, { path: k, amount: v, reason, kind: 'quest' }));
    if (q.steps.every((s) => s.done >= s.times)) {
      q.status = 'done';
      for (const [k, v] of Object.entries(q.reward || {})) gain(k, v, `Delivered: ${q.title}`);
      state.log.push({ week: state.week, type: 'quest_done', ref: q.id, text: q.title });
    } else if (state.week > q.due) {
      // a step the position can no longer take (a change of career, a riding given up) is nobody's broken promise
      const closed = q.steps.some((s) => s.done < s.times && !stepOpen(state, world, s, 0));
      q.status = closed ? 'lapsed' : 'failed';
      if (!closed) for (const [k, v] of Object.entries(q.broken || {})) gain(k, v, `${q.commitment ? 'Broken promise' : 'Fell through'}: ${q.title}`);
    }
  }
}

// ------------------------------------------------------------------------------------------------ public appearances
// Channels to be seen besides the press release; candidates may hold them too. Journalists need not come.
export const APPEARANCES = F({
  press_conference: { label: 'Press conference', hours: 3, cost: 150, base: { press: 2, profile: 1.5 }, attend: 0.45, note: 'You book the room; the Gallery decides whether to come.' },
  scrum: { label: 'Scrum in the foyer', hours: 1, cost: 0, base: { press: 1, profile: 1 }, attend: 0.8, note: 'Off the cuff: a gaffe is possible, so is a clip.' },
  interview: { label: 'Interview (radio, TV or a paper)', hours: 2, cost: 0, base: { press: 1.5, profile: 1, local: 0.5 }, attend: 1, note: 'One outlet, at length.' },
  speech: { label: 'Speech to a service club or chamber', hours: 3, cost: 50, base: { local: 1.5, profile: 0.5 }, attend: 0.4, note: 'The room is yours; a reporter may be at the back.' },
  public_event: { label: 'Public event (a ribbon, a rally, a march)', hours: 3, cost: 200, base: { local: 2 }, attend: 0.5, note: 'Pictures for the weekly if the photographer turns up.' },
  op_ed: { label: 'Op-ed (write it in the composer)', hours: 4, cost: 0, base: {}, attend: 1, writes: 'op_ed', note: 'Judged writing: goes past both staffers first.' },
  // batch 8: the appearances of the people who work behind a principal or for a client
  background: { label: 'A background briefing for the Gallery', hours: 2, cost: 0, base: { press: 1.5 }, attend: 0.9, only: ['staffer'], note: 'Not for attribution: "a senior official" says it, and the principal\'s line gets out.' },
  ghost: { label: 'A statement drafted for your principal, under their name', hours: 3, cost: 0, base: { press: 1, profile: 0.5 }, attend: 0.7, only: ['staffer'], ghost: true, note: 'Your words, their name: the credit is shared, and so is the blame.' },
  client_presser: { label: 'A press conference with a client', hours: 3, cost: 300, base: { press: 1.5, profile: 1 }, attend: 0.5, only: ['lobbyist'], client: true, note: 'The client\'s president at the microphone, you beside the easel: the file moves if the Gallery comes.' },
  testimony: { label: 'Testify for a client before a Commons committee', hours: 4, cost: 0, base: { press: 1, profile: 1 }, attend: 0.6, only: ['lobbyist'], client: true, note: 'The brief, the members\' questions and the record: the committee writes its report with your figures in it.' },
});
// which appearances each position holds (the rest hold the general ones), and what they are called there
const POS_APPEARANCES = F({ staffer: ['background', 'ghost', 'interview'], lobbyist: ['client_presser', 'testimony', 'interview', 'speech', 'op_ed'] });
const SCRUM_LABEL = F({ mp: 'Scrum in the foyer of the House', senator: 'Scrum in the Senate foyer', mla: 'Scrum in the legislature foyer', mayor: 'Scrum on the City Hall steps', candidate: 'Scrum on the main street', organiser: 'Scrum outside party headquarters', union: 'Scrum on the union hall steps', business: 'Scrum outside head office' });
const PRESSER_LABEL = F({ mp: 'Press conference in the National Press Theatre', senator: 'Press conference in the Senate press room', mla: 'Press conference in the legislature press gallery', mayor: 'Press conference in the council chamber', candidate: 'Press conference at the campaign office', organiser: 'Press conference at party headquarters', union: 'Press conference at the union hall', business: 'Press conference in the boardroom' });
// every position but the Gallery's own holds them (a reporter goes to press conferences; covering one is in My Office)
const PUBLIC_POS = ['mp', 'candidate', 'senator', 'organiser', 'mla', 'mayor', 'union', 'business', 'staffer', 'lobbyist'];
export function appearancesFor(state) {
  const P = pos(state);
  if (!PUBLIC_POS.includes(P)) return [];
  const ids = POS_APPEARANCES[P] || Object.keys(APPEARANCES).filter((id) => !APPEARANCES[id].only);
  return ids.map((id) => [id, APPEARANCES[id]]).map(([id, a]) => ({ id, ...a, label: id === 'scrum' ? SCRUM_LABEL[P] || a.label : id === 'press_conference' ? PRESSER_LABEL[P] || a.label : a.label, done: (state.player.office?.appearances || []).some((x) => x.week === state.week && x.kind === id) }));
}
/** Hold a public appearance now (hours come off this week, like a conversation). */
export function holdAppearance(state, world, kind, { topic = '', text: said = '' } = {}) {
  const A = APPEARANCES[kind];
  if (!A || A.writes) return { ok: false, error: A?.writes ? 'Write it in the composer.' : 'No such appearance.' };
  if (!PUBLIC_POS.includes(pos(state)) || !appearancesFor(state).some((x) => x.id === kind)) return { ok: false, error: 'Not in your line of work.' };
  const o = ensureOffice(state);
  if (o.appearances.some((x) => x.week === state.week && x.kind === kind)) return { ok: false, error: 'Once a week is plenty.' };
  if (A.hours > freeHours(state) + 1e-9) return { ok: false, error: `Needs ${A.hours} free hours this week.` };
  const rng = rngFor(state, `appear_${kind}_${state.week}`);
  const p = state.player;
  p.hours.cardHours = (p.hours.cardHours || 0) + A.hours;
  // a member's office pays from the riding account; anyone without a riding office pays out of pocket
  if (A.cost) applyDelta(state, { path: hasOffice(state) && !state.player.ridingDeferred ? 'money.riding' : 'money.personal', amount: -A.cost, reason: A.label, kind: 'office' });
  const pressCame = rng.chance(clamp(A.attend + (p.meters.profile - 20) / 200, 0.1, 1));
  const skill = (p.attrs?.media ?? 3) + (kind === 'speech' || kind === 'public_event' ? (p.attrs?.retail ?? 3) - 3 : 0);
  const roll = rng.next() * 6 + skill;
  const band = roll >= 8 ? 'strong' : roll >= 4.5 ? 'fine' : 'rough';
  const mult = band === 'strong' ? 1.5 : band === 'fine' ? 1 : -0.5;
  const fx = [];
  for (const [k, v] of Object.entries(A.base)) {
    if (!accruesLocally(state, k)) continue; // no riding chosen: nothing accrues at home
    const amt = (k === 'local' ? v : pressCame ? v : v * 0.2) * mult;
    applyDelta(state, { path: k, amount: amt, reason: `${A.label}${topic ? `: ${topic}` : ''}`, kind: 'office' });
    fx.push({ path: k, amount: Math.round(amt * 10) / 10 });
  }
  const rec = { week: state.week, kind, topic, pressCame, band };
  // a staffer's piece goes out under the principal's name: the credit and the blame are shared with them
  let shared = null, client = null;
  if (A.ghost) {
    const pr = principalOf(state, world);
    if (pr) { const amt = band === 'strong' ? 2 : band === 'fine' ? 0.8 : -2; movePrincipal(state, world, amt, `${band === 'rough' ? 'a statement that went wrong' : 'a statement that landed'} under ${pr.name}'s name`); fx.push({ path: `regard.${pr.id}`, amount: amt, label: `${pr.name}'s regard` }); shared = { id: pr.id, name: pr.name, amount: amt }; rec.principal = pr.name; }
  }
  if (A.client) { client = clientAppearance(state, world, kind, pressCame ? band : band === 'strong' ? 'fine' : 'rough', { topic }); if (client) { rec.client = client.client; fx.push({ path: 'client', amount: client.gain, label: `${client.client}'s file` }); } }
  // a press conference or a scrum is told as it happened: who came, what they asked, what was said, the next day's paper
  if (kind === 'press_conference' || kind === 'scrum') Object.assign(rec, presserStory(state, world, { kind, topic, text: said, pressCame, band, rng }));
  // batch 7: the outcome is told from the topic, the place, the room, the result, and who came from which paper
  const told = appearanceOutcome(state, world, { kind, A, topic, pressCame, band, rng, came: rec.came || null });
  Object.assign(rec, { place: told.place, attendance: told.attendance, reporter: told.reporter, outlet: told.outlet, told: told.text });
  o.appearances.push(rec);
  logLive(state, { kind: 'press', won: band === 'rough' ? false : band === 'strong' && pressCame ? true : null, topic: topic || null, what: `${{ press_conference: 'held a press conference', scrum: 'held a scrum', background: 'briefed the Gallery on background', ghost: 'drafted a statement for the principal', client_presser: 'held a press conference for a client', testimony: 'testified for a client before a Commons committee', interview: 'gave a long interview', speech: 'spoke to a service club', public_event: 'held a public event at home' }[kind] || `held ${A.label.toLowerCase()}`}${topic ? ` on ${topic}` : ''}`, how: told.text });
  const label = appearancesFor(state).find((x) => x.id === kind)?.label || A.label;
  let text = `${label}${topic ? ` on ${topic}` : ''}: ${told.text}`;
  if (shared) text += ` It went out under ${shared.name}'s name; ${shared.amount >= 0 ? `${shared.name} took the credit and remembered who wrote it` : `${shared.name} took the heat in public, and you took it in private`}.`;
  if (client) text += ` For ${client.client}: the file stands at ${client.progress} of ${client.need}.`;
  return { ok: true, pressCame, band, effects: fx, text, told: told.text, reporter: told.reporter, outlet: told.outlet, threadId: rec.id || null };
}

// Where a position holds its press conference, and where a speech or an event happens (the home town by default).
const PRESSER_ROOM = F({ mp: 'the National Press Theatre', senator: 'the Senate press room', candidate: 'the campaign office', mla: 'the press gallery of the legislature', mayor: 'the council chamber', union: 'the union hall', business: 'the boardroom', lobbyist: 'a rented room at the Château Laurier', staffer: 'the minister\'s boardroom', organiser: 'party headquarters' });
const SPEECH_ROOM = ['the Rotary lunch at {town}\'s Legion hall', 'the Chamber of Commerce breakfast in {town}', 'the Kiwanis dinner at the {town} curling club', 'the Lions Club at the {town} hotel', 'the Canadian Club in {town}', 'the Women\'s Institute in {town}'];
const EVENT_ROOM = ['the arena in {town}', 'the main street of {town}', 'the park beside the {town} cenotaph', 'the parking lot of the {town} plaza', 'the steps of the {town} post office', 'the fairgrounds outside {town}'];
const SCRUM_ROOM = F({ mp: 'the foyer of the House', senator: 'the Senate foyer', mla: 'the legislature foyer', mayor: 'the steps of City Hall', candidate: 'the main street', organiser: 'the sidewalk outside party headquarters', union: 'the steps of the union hall', business: 'the sidewalk outside head office', default: 'the sidewalk outside' });
const BAND_LINE = F({
  strong: ['It went very well: {pronoun} had the room from the first sentence.', 'The line on {topic} was the one everyone quoted afterwards.', 'Even the sceptics at the back were nodding by the end.', 'It was the best {what} of the season, and people said so.'],
  fine: ['It went well enough: no harm done, and the point was made.', 'A workmanlike {what}: the case on {topic} was put, and heard.', 'Nothing went wrong, and one or two things went right.', 'The applause was polite and the questions were fair.'],
  rough: ['It went badly: the one question that mattered went unanswered.', 'The answer on {topic} came out longer than the question, and it showed.', 'Half the room was looking at the clock by the end.', 'A heckler had the best line of the day, and the reporters wrote it down.'],
});
/** The outcome of a public appearance, from what is known about it: topic, place, room, result and who came. */
function appearanceOutcome(state, world, { kind, A, topic, pressCame, band, rng, came }) {
  const p = state.player, P = pos(state);
  const home = homeBase(state, world);
  const r = riding(state, world);
  const town = (r ? place(r) : home.town || 'town').trim();
  const T = lowerKeep(String(topic || '').trim()) || 'the questions of the day';
  const what = { press_conference: 'press conference', scrum: 'scrum', interview: 'interview', speech: 'speech', public_event: 'event', background: 'briefing', ghost: 'statement', client_presser: 'press conference', testimony: 'testimony' }[kind] || 'appearance';
  const placeName = kind === 'press_conference' ? PRESSER_ROOM[P] || PRESSER_ROOM.mp : kind === 'scrum' ? SCRUM_ROOM[P] || SCRUM_ROOM.default : kind === 'speech' ? rng.pick(SPEECH_ROOM).replace('{town}', town) : kind === 'public_event' ? rng.pick(EVENT_ROOM).replace('{town}', town) : kind === 'background' ? rng.pick(['a corner table at the National Press Club', 'the back booth of the Château Laurier bar', 'a sandwich lunch in a Centre Block office with the door shut']) : kind === 'ghost' ? rng.pick(['the wire, under the principal\'s name', 'the Gallery\'s pigeonholes, on the principal\'s letterhead']) : kind === 'client_presser' ? PRESSER_ROOM.lobbyist : kind === 'testimony' ? rng.pick(['committee room 112-N of the Centre Block', 'room 371 of the West Block', 'the Railway Committee Room']) : null;
  // who came: a Gallery reporter for the capital's events, the local paper for the home town's (or the Gallery, for a name)
  const reps = Object.values(world.npcs || {}).filter((n) => n.kind === 'reporter' && isActive(state, world, n.id)).map((n) => n.id).sort();
  // a mayor's council chamber or a provincial member's gallery is covered by the home papers, not the Ottawa Gallery
  const local = kind === 'speech' || kind === 'public_event' || (kind === 'press_conference' && ['mayor', 'mla'].includes(P));
  let reporter = null, outlet = null;
  if (pressCame || kind === 'interview') {
    const ed = p.people?.local_editor ? card(state, world, p.people.local_editor) : null;
    const weekly = r ? world.outletById?.[`O-local-${r.id}`]?.name : null;
    if (local && (ed || weekly) && !(p.meters.profile > 45 && rng.chance(0.4))) { reporter = ed?.name || null; outlet = weekly || `the ${town} paper`; }
    else {
      const id = (came && came[0]) || (reps.length ? reps[rng.int(0, reps.length - 1)] : null);
      const n = id ? world.npcs?.[id] : null;
      reporter = n?.name || null; outlet = world.outletById?.[n?.outletId || n?.outlet]?.name || (kind === 'interview' ? 'CBC Radio' : 'the Canadian Press');
    }
  }
  const attendance = kind === 'speech' ? rng.int(4, 22) * 10 : kind === 'public_event' ? rng.int(5, 60) * 10 : kind === 'press_conference' ? (pressCame ? (came?.length || rng.int(2, 6)) : 0) : null;
  const who = reporter ? `${reporter} of ${outlet}` : outlet;
  const room = kind === 'speech' ? `${attendance} people at ${placeName}` : kind === 'public_event' ? `about ${attendance} people at ${placeName}` : placeName;
  const opener = kind === 'interview'
    ? rng.pick([`${who} gave you forty minutes on ${T}`, `A long sit-down with ${who} on ${T}`, `${who} came with a tape recorder and a list of questions on ${T}`])
    : pressCame
      ? rng.pick([`${room}, and ${who} in the front row`, `${who} was there: ${room}, on ${T}`, `On ${T}, to ${room}; ${who} took notes`, `${cap(room)}. ${who} came, and stayed to the end`])
      : rng.pick([`${cap(room)}, on ${T}, and no reporter came`, `On ${T}, to ${room}. The press table stayed empty`, `${cap(room)}; the only camera was a constituent's Instamatic`]);
  const tail = rng.pick(BAND_LINE[band] || BAND_LINE.fine).replace('{topic}', T).replace('{what}', what).replace('{pronoun}', p.gender === 'f' ? 'she' : p.gender === 'm' ? 'he' : 'you');
  const paper = pressCame && outlet ? (band === 'rough' ? ` ${outlet} ran the awkward moment.` : band === 'strong' ? ` ${outlet} ran it ${local ? 'on the front' : 'with a photograph'}.` : ` ${outlet} gave it a few paragraphs inside.`) : '';
  return { text: `${cap(opener)}. ${tail}${paper.replace(/^ (\w)/, (m, x) => ` ${x.toUpperCase()}`)}`.replace(/\.\./g, '.'), reporter, outlet, place: placeName, attendance };
}
const cap = (x) => String(x).charAt(0).toUpperCase() + String(x).slice(1);

const PRESS_Q = [
  (x) => `On ${x.topic}: what will it cost, and who pays for it?`,
  (x) => `Is that a promise, or a hope?`,
  (x) => `Who in Ottawa agrees with you on ${x.topic}?`,
  (x) => `${x.party ? `Has your leader seen what you are saying today about ${x.topic}?` : `Who are you speaking for today?`}`,
  (x) => `With ${x.figure}, why should anyone listen to you on ${x.topic} now?`,
  (x) => `What would you do about ${x.topic} that is not being done?`,
  (x) => `Can we quote you on that, by name?`,
];
const PRESS_SPIN = { strong: ['takes on', 'presses', 'puts the case on', 'calls for action on'], fine: ['speaks on', 'weighs in on', 'raises'], rough: ['stumbles on', 'struggles over', 'is pressed on'] };
/** What happened at a player's press conference or scrum: who came, their questions, the player's answers, the pickup. */
function presserStory(state, world, { kind, topic, text, pressCame, band, rng }) {
  const p = state.player;
  const subject = String(topic || '').trim() || 'the week in Ottawa';
  const reps = Object.values(world.npcs || {}).filter((n) => n.kind === 'reporter' && isActive(state, world, n.id)).map((n) => n.id).sort();
  const n = pressCame ? clamp(Math.round(2 + (p.meters?.profile || 0) / 25 + (kind === 'scrum' ? 1 : 0)), 2, 6) : 0;
  const came = rng.shuffle(reps).slice(0, n);
  const bank = sceneFacts(state, world).bank;
  const F = { topic: lowerKeep(subject), party: !!p.party && !['media'].includes(pos(state)), figure: bank != null ? `the bank rate at ${bank} per cent` : 'prices where they are' };
  const qs = rng.shuffle(PRESS_Q.slice()).slice(0, Math.min(3, came.length)).map((f, i) => ({ by: came[i], q: f(F) }));
  const said = String(text || '').replace(/\s+/g, ' ').trim();
  const sents = said ? said.split(/(?<=[.!?])\s+(?=[A-Z"'])/).filter((x) => x.length > 2) : [];
  const statement = sents.length ? sents[0] : null;
  const answers = qs.map((q, i) => sents[i + 1] || (i === qs.length - 1 && sents.length ? 'I have said what I came to say.' : band === 'rough' ? 'I will come back to you on that.' : `My position on ${F.topic} has not changed since I walked in.`));
  const outlets = (world.outlets || []).filter((o) => ['broadsheet', 'tabloid', 'wire', 'tv', 'french_daily'].includes(o.kind)).map((o) => o.name).sort();
  const sur = String(p.name || '').split(/\s+/).slice(-1)[0];
  const pickup = pressCame && outlets.length
    ? { outlet: outlets[rng.int(0, outlets.length - 1)], headline: `${sur} ${rng.pick(PRESS_SPIN[band] || PRESS_SPIN.fine)} ${F.topic}`.replace(/^./, (c) => c.toUpperCase()), line: band === 'strong' ? (statement ? `The line that ran: "${truncWords(statement, 22)}"` : 'The clip ran on the evening news.') : band === 'fine' ? 'A few paragraphs on an inside page.' : 'The story was the question that went unanswered.' }
    : { outlet: null, headline: null, line: 'no paper carried it.' };
  return { id: `scrum-mine-${state.week}-${kind === 'scrum' ? 's' : 'pc'}`, came, questions: qs, statement, answers, pickup, text: said.slice(0, 1200) };
}

// ------------------------------------------------------------------------------------------------ the staff's proposed schedule
// Batch 7: the staff (or, for a position without staff, the assistant) build a realistic week from the position's own
// activities, its own work, open promises (quests, lobby promises, client files), open matters (an arc, a by-election)
// and, where there is one, the riding. Weighted by this quarter's objectives, open cases, the campaign, the committee
// seat and stress, with a deliberate rest block. Each block says why, in the position's own terms. Two or three other
// weeks are offered beside it (home-heavy, capital-heavy, campaign). A proposal only: nothing is booked.
const WEEK = F({ reserve: 12, workCap: 74, target: 72 });
// [activity, hours, weight, where]: where is 'home' (the riding or the home town), 'capital' (Ottawa, or the provincial
// capital for a provincial member), 'campaign' or 'any'
const WEEK_BASE = F({
  mp: [['casework', 6, 3, 'home'], ['clinic', 4, 2, 'home'], ['events_circuit', 5, 2, 'home'], ['door_knock', 4, 1, 'home'], ['coffee_row', 2, 1, 'home'], ['school_visit', 2, 0.9, 'home'], ['riding_exec', 2, 1.2, 'home'], ['fundraising_calls', 3, 1.4, 'home'], ['phone_bank', 2, 0.8, 'home'], ['committee_work', 5, 2.4, 'capital'], ['house_duty_extra', 3, 1.5, 'capital'], ['social_circuit', 3, 1.5, 'capital'], ['mentor_lunch', 2, 1, 'capital'], ['cultivate_journalist', 2, 1.4, 'capital'], ['petition', 1, 0.6, 'capital'], ['written_question', 1, 0.6, 'capital'], ['file_study', 4, 1.5, 'any'], ['briefing_books', 3, 1, 'any'], ['regional_tour', 4, 0.8, 'any'], ['language_lessons', 2, 0.5, 'any']],
  candidate: [['door_knock', 6, 3, 'home'], ['events_circuit', 5, 2.5, 'home'], ['nomination_work', 4, 2, 'home'], ['coffee_row', 3, 1.5, 'home'], ['school_visit', 2, 1, 'home'], ['riding_exec', 2, 1.5, 'home'], ['membership_drive', 6, 1.3, 'home'], ['fundraising_calls', 4, 2, 'campaign'], ['phone_bank', 3, 1.5, 'campaign'], ['cultivate_journalist', 2, 1, 'capital'], ['file_study', 3, 1, 'any'], ['briefing_books', 3, 1, 'any'], ['regional_tour', 4, 1, 'capital'], ['language_lessons', 2, 0.5, 'any']],
  senator: [['senate_sitting', 6, 3, 'capital'], ['senate_committee', 6, 2.5, 'capital'], ['senate_region', 5, 2, 'home'], ['file_study', 4, 1.5, 'any'], ['briefing_books', 4, 1.2, 'any'], ['regional_tour', 4, 1.2, 'home'], ['fundraising_calls', 3, 1, 'campaign'], ['cultivate_journalist', 2, 1, 'capital'], ['language_lessons', 2, 0.5, 'any']],
  staffer: [['war_room', 8, 3, 'capital'], ['brief_principal', 5, 3, 'capital'], ['speechwrite', 5, 2.5, 'capital'], ['travel_principal', 6, 1.6, 'home'], ['file_study', 4, 1.5, 'any'], ['briefing_books', 4, 1.3, 'any'], ['cultivate_journalist', 2, 1.4, 'capital'], ['regional_tour', 4, 0.8, 'home'], ['fundraising_calls', 3, 0.8, 'campaign'], ['language_lessons', 2, 0.5, 'any']],
  organiser: [['organiser_calls', 6, 3, 'capital'], ['organiser_road', 8, 2.5, 'home'], ['nomination_work', 4, 2, 'home'], ['membership_drive', 6, 1.5, 'home'], ['fundraising_calls', 4, 2, 'campaign'], ['regional_tour', 6, 1.8, 'campaign'], ['file_study', 3, 1, 'any'], ['briefing_books', 3, 0.8, 'any'], ['cultivate_journalist', 2, 1, 'capital'], ['language_lessons', 2, 0.5, 'any']],
  media: [['write_story', 8, 3, 'capital'], ['work_sources', 5, 2.8, 'capital'], ['gallery_watch', 5, 2.4, 'capital'], ['read_papers', 4, 2, 'any'], ['file_study', 4, 1.4, 'any'], ['briefing_books', 4, 1.2, 'any'], ['language_lessons', 2, 0.6, 'any']],
  mla: [['mla_house', 8, 3, 'capital'], ['mla_office', 5, 2.5, 'home'], ['fundraising_calls', 3, 1.4, 'campaign'], ['regional_tour', 4, 1.2, 'campaign'], ['cultivate_journalist', 2, 1.2, 'capital'], ['file_study', 4, 1.3, 'any'], ['briefing_books', 3, 1, 'any'], ['language_lessons', 2, 0.5, 'any']],
  mayor: [['city_hall', 12, 3, 'home'], ['town_rounds', 5, 2.4, 'home'], ['fundraising_calls', 3, 1.2, 'campaign'], ['regional_tour', 4, 1, 'campaign'], ['cultivate_journalist', 2, 1, 'capital'], ['file_study', 4, 1.2, 'any'], ['briefing_books', 3, 1, 'capital'], ['language_lessons', 2, 0.5, 'any']],
  lobbyist: [['client_files', 8, 3, 'capital'], ['hill_rounds', 5, 2.6, 'capital'], ['file_study', 4, 1.6, 'any'], ['briefing_books', 4, 1.4, 'any'], ['cultivate_journalist', 2, 1.2, 'capital'], ['fundraising_calls', 3, 1, 'campaign'], ['regional_tour', 4, 0.6, 'home'], ['language_lessons', 2, 0.5, 'any']],
  union: [['union_office', 10, 3, 'home'], ['shop_floor', 5, 2.6, 'home'], ['fundraising_calls', 3, 1, 'campaign'], ['regional_tour', 4, 1.2, 'campaign'], ['cultivate_journalist', 2, 1.2, 'capital'], ['file_study', 4, 1.2, 'any'], ['briefing_books', 3, 1, 'capital'], ['language_lessons', 2, 0.5, 'any']],
  business: [['run_firm', 12, 3, 'home'], ['business_lunch', 4, 2.2, 'capital'], ['fundraising_calls', 4, 1.8, 'campaign'], ['cultivate_journalist', 2, 1, 'capital'], ['file_study', 3, 1, 'any'], ['briefing_books', 3, 1, 'capital'], ['regional_tour', 4, 0.8, 'campaign'], ['language_lessons', 2, 0.5, 'any']],
});
// where a position's own work happens (POSITION_WORK ids)
const WORK_WHERE = F({ mayor_council: 'home', mayor_ottawa: 'capital', mayor_ribbon: 'home', mla_question: 'capital', mla_file: 'capital', mla_organise: 'home', lob_client: 'capital', lob_brief: 'capital', lob_reception: 'capital', union_bargain: 'home', union_rally: 'home', union_endorse: 'campaign', biz_dinner: 'campaign', biz_chamber: 'home', biz_minister: 'capital', org_field: 'campaign', org_recruit: 'campaign', org_list: 'capital', cand_team: 'campaign', cand_chest: 'campaign', cand_captains: 'campaign', cand_members: 'home', cand_radio: 'home', cand_casework: 'home', cand_byhelp: 'campaign', mla_bill: 'capital', mayor_budget: 'home', union_clc: 'capital', biz_board: 'home', org_members: 'campaign', org_nomination: 'campaign', org_bymachine: 'campaign', org_delegates: 'campaign', staff_qpbook: 'capital', staff_scrum: 'capital', staff_throne: 'capital', staff_warroom: 'capital', staff_research: 'capital', staff_leak: 'capital' });
const PATRON_WORD = F({ leader: 'the leader', whip: 'the whip', caucus: 'caucus', association: 'the association', constituents: 'constituents', donors: 'the donors', members: 'the members', clients: 'your clients', council: 'council', legislature: 'the legislature', principal: 'your principal', director: 'the national director', board: 'the board', editor: 'your editor', readers: 'readers' });
const FILE_WORD = (f) => String(f || 'transport').replace(/_/g, ' ');
const money = (n) => `$${Math.round(n || 0).toLocaleString('en-CA')}`;

/** The facts a reason is written from. */
function weekCtx(state, world) {
  const p = state.player, m = p.meters, hb = homeBase(state, world), r = riding(state, world);
  const file = p.studyFile || Object.entries(p.fileMastery || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || 'transport';
  const clients = (p.office?.book?.clients || []).filter((c) => c.status === 'active');
  const be = Object.values(state.house?.byElections || {}).find((b) => b.status === 'called');
  const arc = Object.values(state.arcs || {}).find((x) => x.status === 'open');
  return {
    P: pos(state), m, p, r, hasRiding: !!r, place: r ? place(r) : hb.town, town: hb.town, provName: hb.provName || 'the province', legislature: hb.legislature || 'the legislature',
    cases: (p.caseQueue || []).length, file, committee: p.house?.committee || null, sitting: !!isSitting(world, state.week),
    campaign: !!state.flags?.campaign, outlet: world.outletById?.[p.outlet]?.name || 'the paper', clients, be: be ? (world.ridingById[be.ridingId]?.name || 'a riding') : null,
    arc: arc ? (world.arcById?.[arc.id]?.title || arc.title || 'the open matter') : null, assoc: p.association?.health ?? 60, account: p.money?.riding ?? 0,
    fr: p.native === 'fr', family: p.family, partyName: p.party && !['IND', 'OTH'].includes(p.party) && partyLong(p.party) ? `the ${partyLong(p.party)} party` : 'the party',
  };
}
/** Why the staff put a block in the week, in the position's own terms. */
function reasonFor(id, c) {
  const { m, P } = c;
  const R = {
    casework: () => (c.cases ? `${c.cases} file${c.cases === 1 ? '' : 's'} open at the constituency office` : 'Casework: the files that come in on Monday'),
    clinic: () => `A Saturday clinic in ${c.place}: the people who never write`,
    events_circuit: () => (m.local < 45 ? `Be seen in the riding: standing at home is ${Math.round(m.local)}` : `The ${c.place} circuit: suppers, legion halls and the fair`),
    door_knock: () => (P === 'candidate' ? `On the doors in ${c.place}: every name goes on the card file` : `On the doors in ${c.place}, between elections, when it counts most`),
    coffee_row: () => `Coffee row in ${c.place}: hear it before the weekly prints it`,
    school_visit: () => 'A school and a seniors\' home: the photographs the weekly runs',
    riding_exec: () => (c.assoc < 45 ? `The association is at ${Math.round(c.assoc)}: the executive needs to see you` : 'The riding executive meets: keep the president on side'),
    membership_drive: () => (P === 'organiser' ? 'A membership drive: the lists the national director reads' : 'A membership drive: the members who vote at the nomination'),
    fundraising_calls: () => (c.hasRiding ? `The riding account stands at ${money(c.account)}: calls to last year's donors` : ['lobbyist', 'business', 'union'].includes(P) ? `Calls for ${c.partyName}: the finance committee remembers who raises` : `Money for ${c.partyName}: the national office keeps the list`),
    phone_bank: () => 'Call through the membership list: who is still with you',
    committee_work: () => `${c.committee || 'Committee'}: where files are won`,
    house_duty_extra: () => 'Extra House duty: the whip counts who stays for the votes',
    social_circuit: () => (m.caucus < 40 ? 'Caucus colleagues need to know you' : 'The receptions on the Hill: who is talking to whom'),
    mentor_lunch: () => 'Lunch with an old hand who has seen five Parliaments',
    cultivate_journalist: () => (m.press < 30 ? 'The Gallery barely knows your name' : P === 'union' ? 'A labour reporter who will call you first on the next strike' : 'Keep a reporter on side before you need one'),
    petition: () => `A petition from ${c.place}, presented in the House`,
    written_question: () => 'A written question on the Order Paper: the department has to answer',
    file_study: () => (P === 'media' ? 'Your beat: know it better than the people you cover' : `The ${FILE_WORD(c.file)} file: know it cold`),
    briefing_books: () => (P === 'media' ? 'The departmental reports nobody else in the Gallery reads' : P === 'lobbyist' ? 'The estimates and the regulations: where a client\'s case is won' : `The briefing books on ${FILE_WORD(c.file)}`),
    regional_tour: () => (P === 'organiser' ? 'A tour of the ridings that have no candidate yet' : `Speak in the ridings next door for ${c.partyName}`),
    language_lessons: () => (c.fr ? 'English lessons: the Gallery asks its questions in both languages' : 'French lessons: a question answered in both languages travels further'),
    nomination_work: () => (P === 'organiser' ? 'A nomination meeting to organise: the party wants a candidate in place' : `The nomination in ${c.place}: sign up the members who will vote`),
    senate_sitting: () => (c.sitting ? 'The Senate sits: the bills come up from the House' : 'The Senate\'s business: the bills that will come up'),
    senate_committee: () => `A Senate committee study on ${FILE_WORD(c.file)}: the report the House will have to read`,
    senate_region: () => `${c.provName}'s case: the region expects its senator to speak for it`,
    war_room: () => 'The issues desk: your principal needs the line by eight in the morning',
    travel_principal: () => 'On the road with your principal: the speech, the hotel and the scrum after',
    brief_principal: () => 'Brief your principal before the week\'s questions',
    speechwrite: () => 'The speech for Thursday night, and the remarks for Saturday',
    organiser_calls: () => 'Riding presidents who hear from headquarters stay loyal',
    organiser_road: () => 'A weekend on the road: the ridings the party must hold',
    write_story: () => `${c.outlet} wants copy: the desk keeps a hole for you`,
    work_sources: () => 'Your sources: the call before the story is the story',
    gallery_watch: () => 'Question Period from the Gallery: the story is often in the supplementary',
    read_papers: () => 'The papers, the wires and the Order Paper: what everyone else has',
    mla_house: () => `${c.legislature.replace(/^./, (x) => x.toUpperCase())} sits: the government's bills and your questions`,
    mla_office: () => `Your provincial office in ${c.town}: the files Queen's Park, Quebec or Regina sends back`.replace(/Queen's Park, Quebec or Regina/, c.legislature),
    city_hall: () => `Council business at ${c.town} City Hall: budgets, by-laws and the ratepayers`,
    town_rounds: () => `Main street in ${c.town}: the rink, the legion and the coffee shops`,
    client_files: () => (c.clients.length ? `The client files: ${c.clients.slice(0, 3).map((x) => x.name).join(', ')}` : 'The firm\'s files: the next client is in them'),
    hill_rounds: () => 'Walk the Hill: offices, corridors and the Parliamentary Restaurant',
    union_office: () => 'The union office: grievances, the executive and the strike fund',
    shop_floor: () => 'The shop floor: the members want to see the president',
    run_firm: () => 'The company: the board meets, and the bank wants figures',
    business_lunch: () => 'Lunch at the Rideau Club and the Chamber: who is up, who is down',
    arc_work: () => `An open matter: ${c.arc}`,
    byelection_help: () => `The ${c.be} by-election: ${c.partyName} counts who comes`,
    canvass: () => 'Canvass: the campaign is on and every vote is identified on the doors',
    gotv: () => 'Get out the vote: drivers, phones and scrutineers',
    all_candidates_debate: () => 'The all-candidates debate in the church basement',
    endorsements: () => 'Chase the endorsements: the mayor, the union and the chamber',
    local_ads: () => 'Local ads: the weekly, the radio and the lawn signs',
    campaign_media: () => 'Open-line radio and the campaign interviews',
    leader_tour_stop: () => 'The leader\'s tour stops here: a hall to fill',
    platform_plank: () => 'A plank for the platform: headquarters is writing it now',
    debate_prep: () => 'Help prepare the leader for the television debate',
    rest: () => (m.stress > 65 ? `Rest: stress is at ${Math.round(m.stress)}, and it shows` : 'Rest: an evening and a Sunday with the telephone off'),
    family_time: () => (m.family < 45 ? 'Family time: home is fraying' : 'Family time: Sunday dinner and the hockey game'),
    exercise: () => 'A walk, a skate or a swim: the doctor said so',
  };
  return (R[id] || (() => ACTIVITIES[id]?.label || id))();
}

/** What this quarter's objectives, promises and open matters want: {acts: {id: {hours, weight, reason}}, work: {id: reason}}. */
function weekWants(state, world, c, avail) {
  const p = state.player, acts = {}, work = {};
  const want = (id, hours, weight, reason) => { if (!avail.has(id)) return; const w = acts[id]; if (!w || w.weight < weight) acts[id] = { hours: Math.max(hours, w?.hours || 0), weight, reason }; };
  // the quarter's objectives (careers.js): hours on named activities, the position's own work
  const ctr = objCounters(state);
  for (const set of (p.objectives || []).filter((s) => s.quarter === p.objectiveQuarter && s.status === 'open')) {
    for (const it of set.items.filter((x) => !x.done)) {
      const def = (OBJECTIVES[set.patron] || []).find((o) => o.id === it.key) || (it.key === 'tour' ? { test: 'hours', acts: ['regional_tour'], n: 4 } : null);
      if (!def) continue;
      const who = `Objective for ${set.patron === 'caucus' && c.P !== 'mp' && c.P !== 'senator' ? 'the party' : PATRON_WORD[set.patron] || 'your patrons'}`;
      if (def.test === 'hours') {
        const done = def.acts.reduce((n, a) => n + (ctr.hours?.[a] || 0), 0);
        const left = Math.max(0, def.n - done);
        const a = def.acts.find((x) => avail.has(x));
        if (a && left > 0) want(a, Math.min(left, 8), 4, `${who}: ${lowerKeep(it.text)}`);
      } else if (def.test === 'work') for (const id of def.ids) work[id] ||= `${who}: ${lowerKeep(it.text)}`;
      else if (def.test === 'exec') want('riding_exec', 2, 3.5, `${who}: ${lowerKeep(it.text)}`);
      else if (def.test === 'members') want('membership_drive', 6, 3, `${who}: ${lowerKeep(it.text)}`);
      else if (def.test === 'raised') want('fundraising_calls', 5, 3.5, `${who}: ${lowerKeep(it.text)}`);
    }
  }
  // promises: side quests and lobby promises (an activity, or a piece of the position's own work)
  for (const q of (p.office?.quests || []).filter((x) => x.status === 'active')) for (const s of q.steps) {
    if (s.done >= s.times) continue;
    if (ACTIVITIES[s.activity] && !ACTIVITIES[s.activity].writes) want(s.activity, ACTIVITIES[s.activity].hours[0] * Math.max(1, Math.min(2, s.times - s.done)), 5, `For "${q.title}"${q.due ? `, due week ${q.due}` : ''}`);
    else if ((POSITION_WORK[c.P] || []).some((w) => w.id === s.activity)) work[s.activity] = `For "${q.title}"`;
  }
  // open matters: an arc, a by-election, the campaign
  if (c.arc) want('arc_work', 4, 3, null);
  if (c.be) want('byelection_help', 6, c.P === 'organiser' ? 4 : 2, null);
  for (const id of ['canvass', 'gotv', 'all_candidates_debate', 'endorsements', 'campaign_media', 'local_ads', 'leader_tour_stop', 'platform_plank', 'debate_prep']) if (avail.has(id)) want(id, ACTIVITIES[id].hours[0] + (id === 'canvass' ? 4 : 0), id === 'canvass' || id === 'gotv' ? 5 : 3.5, null);
  // open cases, the committee seat, the press and the party room
  if (c.cases > 4) want('casework', Math.min(10, c.cases), 3 + c.cases / 4, null);
  if (c.committee && c.sitting) want('committee_work', 6, 3.5, null);
  if (c.m.local < 45 && c.hasRiding) want('events_circuit', 5, 3.5, null);
  if (c.m.press < 30) want('cultivate_journalist', 2, 2.5, null);
  if (c.clients.length) want('client_files', Math.min(12, 4 + 2 * c.clients.length), 4, null);
  return { acts, work };
}
const EMPH = F({
  staff: { home: 1, capital: 1, campaign: 1, any: 1 },
  home: { home: 2.6, capital: 0.35, campaign: 1.2, any: 0.8 },
  capital: { home: 0.35, capital: 2.6, campaign: 0.8, any: 1 },
  campaign: { home: 1.3, capital: 0.4, campaign: 3.5, any: 0.6 },
});
function altLabel(id, c) {
  if (id === 'home') return c.hasRiding ? 'A riding-heavy week' : c.P === 'mayor' ? `A week at home in ${c.town}` : c.P === 'union' ? 'A week with the members' : c.P === 'business' ? 'A week at the company' : `A week at home in ${c.town}`;
  if (id === 'capital') return c.P === 'mla' ? `A week at ${c.legislature}` : c.P === 'media' ? 'A Gallery-heavy week' : 'An Ottawa-heavy week';
  if (id === 'campaign') return c.campaign || c.be ? 'A campaign week' : c.P === 'organiser' ? 'A week building the machine' : 'A week building for the campaign';
  return 'The staff\'s week';
}
/** The position's own work the week could carry: [{id, label, hours, reason, where, score}] (candidates: least done first). */
function workOptions(state, world, wants) {
  const p = state.player;
  const prep = p.candPrep?.ridingId === p.ridingId ? p.candPrep : {};
  const st = pos(state) === 'candidate' ? candStakes(state, world) : null;
  const done = p.office?.work || [];
  return workFor(state, world).filter((w) => w.available !== false && !w.done && !(w.cost && (p.money?.personal ?? 0) < w.cost)).map((w) => {
    const recent = done.filter((x) => x.id === w.id && x.week >= state.week - 6).length;
    const score = (wants.work[w.id] ? 6 : 2) - recent * 0.8 + (w.needs === 'by' ? 3 : 0) - (prep[w.prep] || 0) * 0.5 + ((w.id.length + state.week) % 3) * 0.1;
    return { id: w.id, label: w.label, hours: w.hours, reason: wants.work[w.id] || (st ? st.word : w.note), where: WORK_WHERE[w.id] || 'any', score };
  });
}
function buildWeek(state, world, c, opts, emph, room, inv, targetCap = WEEK.target) {
  const { cands, workOpts } = opts;
  const E = EMPH[emph];
  const m = c.m;
  // the rest block first: deliberate, bigger when stress is up; family where there is one
  const restBlock = [];
  const restH = (m.stress > 65 ? 14 : m.stress > 45 ? 10 : 8) + (targetCap < WEEK.target ? 4 : 0);
  if (opts.avail.has('rest')) restBlock.push({ activityId: 'rest', hours: restH, reason: reasonFor('rest', c) });
  if (c.family && c.family !== 'single' && opts.avail.has('family_time')) restBlock.push({ activityId: 'family_time', hours: m.family < 45 ? 10 : 6, reason: reasonFor('family_time', c) });
  let restTot = restBlock.reduce((n, a) => n + a.hours, 0);
  const target = Math.min(room, targetCap);
  let workRoom = Math.max(0, Math.min(room - restTot, WEEK.workCap - inv, target - restTot));
  // the position's own work: two or three pieces, the ones objectives and promises want first
  const nWork = emph === 'campaign' || (pos(state) === 'candidate' && candStakes(state, world).near >= 0.7) ? 3 : 2;
  const work = [];
  let wh = 0;
  for (const w of workOpts.slice().sort((a, b) => b.score * E[b.where] - a.score * E[a.where])) {
    if (work.length >= nWork) break;
    if (wh + w.hours > workRoom * 0.45) continue;
    work.push({ id: w.id, label: w.label, hours: w.hours, reason: w.reason });
    wh += w.hours;
  }
  // activities by score, at their proposed hours, within the room left
  const order = cands.map((x) => ({ ...x, s: x.weight * (E[x.where] ?? 1) })).sort((a, b) => b.s - a.s || (a.id < b.id ? -1 : 1));
  const plan = [];
  let used = wh;
  const fit = (id, h) => { const d = ACTIVITIES[id]; h = clamp(h, d.hours[0], d.hours[1]); if (d.step) h = Math.round(h / d.step) * d.step; return h; };
  for (const x of order) {
    if (x.s < 0.5) continue;
    let h = fit(x.id, x.hours * (E[x.where] >= 2 ? 1.5 : 1));
    if (used + h > workRoom) { const d = ACTIVITIES[x.id]; h = d.step ? Math.floor((workRoom - used) / d.step) * d.step : workRoom - used; }
    if (h < ACTIVITIES[x.id].hours[0] || h <= 0) continue;
    plan.push({ activityId: x.id, hours: h, reason: x.reason, s: x.s });
    used += h;
  }
  // top up toward the target: more of what matters most, then a longer rest
  for (let pass = 0; pass < 6 && used < workRoom; pass++) {
    for (const a of plan) {
      const d = ACTIVITIES[a.activityId], st = d.step || 1;
      if (used + st > workRoom || a.hours + st > d.hours[1] || a.hours >= (pass + 2) * Math.max(d.hours[0], 2)) continue;
      a.hours += st; used += st;
    }
  }
  if (opts.avail.has('exercise') && used + restTot + 2 <= target) restBlock.push({ activityId: 'exercise', hours: m.stress > 45 ? 3 : 2, reason: reasonFor('exercise', c) }), restTot += restBlock[restBlock.length - 1].hours;
  for (const a of restBlock) {
    const cap = a.activityId === 'rest' ? 16 : a.activityId === 'family_time' ? 12 : 4;
    while (used + restTot < Math.min(60, room) && a.hours + 1 <= cap) { a.hours += 1; restTot += 1; }
  }
  const out = [...plan.map(({ s, ...a }) => a), ...restBlock];
  const hours = out.reduce((n, a) => n + a.hours, 0) + wh;
  return { plan: out, work, workHours: wh, hours };
}
/**
 * The staff's proposal for the week, and two or three alternatives. free0 is the free hours less a reserve; the
 * invitations the staff would accept (caucus, House duty, the trip home) come out of it too.
 */
export function proposeSchedule(state, world, free0, available) {
  const c = weekCtx(state, world);
  const avail = new Set(available.filter((a) => a.available && !a.writes).map((a) => a.id));
  const acc = new Set(state.player.acceptBlocks || []);
  const blocks = fixedBlocks(state, world);
  const take = new Set(invitationIds(state, world).filter((id) => !(state.player.skipBlocks || []).includes(id) && !acc.has(id)));
  const inv = blocks.filter((b) => !b.accepted && (take.has(b.id) || (b.id === 'travel' && (take.has('house_duty') || acc.has('house_duty'))))).reduce((n, b) => n + (Number(b.hours) || 0), 0);
  const fixedAcc = blocks.filter((b) => b.accepted).reduce((n, b) => n + (Number(b.hours) || 0), 0);
  const room = Math.max(0, free0 - inv);
  const wants = weekWants(state, world, c, avail);
  const cands = [];
  const seen = new Set();
  for (const [id, h, w, where] of WEEK_BASE[c.P] || WEEK_BASE.mp) {
    if (!avail.has(id)) continue;
    const x = wants.acts[id];
    cands.push({ id, hours: Math.max(h, x?.hours || 0), weight: w + (x?.weight || 0), where, reason: x?.reason || reasonFor(id, c) });
    seen.add(id);
  }
  for (const [id, x] of Object.entries(wants.acts)) if (!seen.has(id) && !['rest', 'family_time', 'exercise'].includes(id)) cands.push({ id, hours: x.hours, weight: 1 + x.weight, where: ACTIVITIES[id].group === 'campaign' || id === 'byelection_help' ? 'campaign' : ACTIVITIES[id].group === 'ottawa' ? 'capital' : ACTIVITIES[id].group === 'riding' ? 'home' : 'any', reason: x.reason || reasonFor(id, c) });
  const opts = { cands, workOpts: workOptions(state, world, wants), avail };
  const inv2 = inv + fixedAcc;
  const main = buildWeek(state, world, c, opts, 'staff', room, inv2);
  const why = [...main.work.map((w) => `${w.label} (${w.hours} h): ${w.reason}`), ...main.plan.map((a) => `${ACTIVITIES[a.activityId].label} (${a.hours} h): ${hoursSaid(a.reason, a.hours)}`)];
  if (main.work.length) why.unshift(`${main.work.map((w) => w.label).join('; ')} (${main.workHours} h). ${pos(state) === 'candidate' ? candStakes(state, world).word : 'Your own work first: nobody else in the building can do it.'}`);
  const alts = [];
  const hasCamp = c.campaign || !!c.be || ['candidate', 'organiser'].includes(c.P) || cands.some((x) => x.where === 'campaign' && x.weight >= 3) || opts.workOpts.some((w) => w.where === 'campaign');
  for (const id of ['home', 'capital', ...(hasCamp ? ['campaign'] : [])]) {
    const w = buildWeek(state, world, c, opts, id, room, inv2);
    const sig = (x) => JSON.stringify([x.plan.map((a) => `${a.activityId}${a.hours}`), x.work.map((a) => a.id)]);
    if (sig(w) === sig(main) || alts.some((a) => sig(a) === sig(w))) continue;
    alts.push({ id, label: altLabel(id, c), ...w, why: [...w.work.map((x) => `${x.label} (${x.hours} h): ${x.reason}`), ...w.plan.map((a) => `${ACTIVITIES[a.activityId].label} (${a.hours} h): ${hoursSaid(a.reason, a.hours)}`)] });
  }
  // a position whose week is all in one place gets a lighter week beside it: the same work, more of Sunday
  if (alts.length < 2) {
    const w = buildWeek(state, world, c, opts, 'staff', room, inv2, 62);
    alts.push({ id: 'light', label: 'A lighter week', ...w, why: [...w.work.map((x) => `${x.label} (${x.hours} h): ${x.reason}`), ...w.plan.map((a) => `${ACTIVITIES[a.activityId].label} (${a.hours} h): ${hoursSaid(a.reason, a.hours)}`)] });
  }
  return { plan: main.plan, why, hours: main.hours, work: main.work, workHours: main.workHours, alts: alts.slice(0, 3), label: altLabel('staff', c) };
}
// a reason taken from an objective ("Ten hours of fundraising calls") says the hours the plan actually gives it
const NUMW = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
function hoursSaid(reason, hours) {
  const h = Math.round(+hours || 0);
  return String(reason || '').replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|\d+) hours\b/i, (m, w) => {
    const said = /^\d+$/.test(w) ? +w : NUMW.indexOf(w.toLowerCase());
    if (said === h || !h) return m;
    const word = NUMW[h] || String(h);
    return `${/^[A-Z]/.test(w) ? word.replace(/^./, (c) => c.toUpperCase()) : word} hours`;
  });
}
/**
 * A player who becomes a candidate mid-week (a nomination, a by-election contested) finds the staff's proposal
 * amended at once: the candidate's own work goes into the hours the suggested plan leaves free.
 */
export function amendProposal(state, world) {
  const o = ensureOffice(state);
  const pr = o.proposal, p = state.player;
  if (!pr || pr.week !== state.week || pr.status !== 'proposed') return null;
  // a change of position redraws the whole week (a staffer's issues desk is no candidate's work)
  const sp = proposeSchedule(state, world, Math.max(0, freeHours(state) - WEEK.reserve), availableActivities(state, world));
  Object.assign(pr, { plan: sp.plan, why: sp.why, hours: sp.hours, work: sp.work, workHours: sp.workHours, alts: sp.alts, label: sp.label, chosen: 'staff', options: null });
  if (!(p.hours.standing || []).length) p.hours.suggested = sp.plan.map((a) => ({ ...a }));
  return pr;
}
/** Take one of the staff's other weeks instead (home-heavy, capital-heavy, campaign): it becomes the suggestion. */
export function chooseAlternative(state, world, id) {
  const o = ensureOffice(state);
  const pr = o.proposal;
  if (!pr || pr.week !== state.week) return { ok: false, error: 'No proposal this week.' };
  if (pr.workDone) return { ok: false, error: 'The week is already under way.' };
  pr.options ||= [{ id: 'staff', label: pr.label || 'The staff\'s week', plan: pr.plan, work: pr.work, workHours: pr.workHours, hours: pr.hours, why: pr.why }, ...(pr.alts || [])];
  const alt = pr.options.find((x) => x.id === id);
  if (!alt) return { ok: false, error: 'Not one of the staff\'s weeks.' };
  pr.alts = pr.options.filter((x) => x.id !== id);
  Object.assign(pr, { plan: alt.plan, work: alt.work, workHours: alt.workHours, hours: alt.hours, why: alt.why, label: alt.label, chosen: id, status: 'proposed' });
  state.player.hours.suggested = alt.plan.map((a) => ({ ...a }));
  return { ok: true, proposal: pr };
}
/** Do the proposal's own work (accepting the staff's week): each item once, if the hours are still there. */
export function doProposalWork(state, world) {
  const o = ensureOffice(state);
  const pr = o.proposal;
  if (!pr || pr.week !== state.week || !pr.work?.length || pr.workDone) return [];
  pr.workDone = true;
  return pr.work.map((w) => ({ id: w.id, ...doWork(state, world, w.id) }));
}

// ------------------------------------------------------------------------------------------------ the weekly turn
/** Called when a week opens: settle what lapsed, progress quests, then the new requests, lobbyists and offers. */
export function openOfficeWeek(state, world) {
  const o = ensureOffice(state);
  const rng = rngFor(state, `office_${state.week}`);
  for (const q of o.requests.filter((x) => x.status === 'open' && x.due < state.week)) {
    // the riding staffer picks up what the MP left; a lapsed request costs a little
    const s = o.staff.riding;
    if (s && rng.chance(clamp(0.2 + eff(s) * 0.1, 0, 0.8))) { q.status = 'solved'; q.how = 'staff'; applyDelta(state, { path: 'local', amount: q.stakes * 0.4, reason: `${s.name} sorted it: ${q.subject}`, kind: 'office' }); }
    // a constituent who had a holding letter from the office was not ignored: a fraction of the cost (aides.js)
    else if (q.aide?.held) { q.status = 'lapsed'; applyDelta(state, { path: 'local', amount: -0.15 * q.stakes, reason: `Only a holding letter: ${q.subject}`, kind: 'office' }); }
    else { q.status = 'lapsed'; applyDelta(state, { path: 'local', amount: -0.5 * q.stakes, reason: `Nobody called back: ${q.subject}`, kind: 'office' }); }
  }
  o.requests = o.requests.filter((x) => x.status === 'open' || x.week >= state.week - 4);
  for (const a of o.lobby.asks.filter((x) => x.status === 'open' && x.week < state.week - 1 && !(x.holdUntil >= state.week))) a.status = 'lapsed';
  progressQuests(state, world, state.week - 1);
  for (const s of Object.values(o.staff)) if (s) s.morale = clamp(s.morale + (state.player.meters.stress > 75 ? -3 : 1), 0, 100);
  if (!hasOffice(state)) for (const s of Object.values(staffSlots(state)?.staff || {})) if (s) s.morale = clamp(s.morale + (state.player.meters.stress > 75 ? -3 : 1), 0, 100);
  if (hasOffice(state)) newRequests(state, world, rng);
  // lobbyists come to every position where it makes sense; a lobbyist hears from the people they lobby
  tickLobby(state, world);
  if (FILE_POS.has(pos(state))) o.fileNews = tickFiles(state, world);
  if (pos(state) === 'senator') o.fileNews = tickSenate(state, world);
  newApproach(state, world, rng);
  o.work = (o.work || []).filter((x) => x.week >= state.week - 12);
  offerQuests(state, world, rng);
  o.appearances = o.appearances.filter((a) => a.week >= state.week - 12);
  return o;
}

// ------------------------------------------------------------------------------------------------ spending standing
// Batch 7: a high standing at home is something to spend: on another candidate's nomination, on volunteers for a
// neighbouring riding, or on the leader. Each costs standing and hours, and pays where the party sees it.
export const SPEND_STANDING = F({
  endorse: { label: 'Endorse the party\'s candidate next door', hours: 2, local: -2.5, gives: { partyBase: 1.5, 'leader.loyalty': 1 }, note: 'Your name on their leaflet. The town notices you lending it.' },
  volunteers: { label: 'Send your volunteers to a neighbouring riding', hours: 3, local: -1.5, gives: { association: -3, partyBase: 2.5, caucus: 2 }, note: 'Two carloads every Saturday. Your own executive will grumble.' },
  leader: { label: 'Bring the leader home for a dinner', hours: 4, local: -2, gives: { 'leader.loyalty': 4, profile: 1 }, note: 'A full hall for the leader. Some at home think you are going national.' },
});
const SPEND_MIN = 65, SPEND_EVERY = 6;
export function standingView(state) {
  const p = state.player;
  if (!['mp', 'candidate'].includes(pos(state)) || !hasRiding(p)) return null;
  const L = p.meters.local, done = p.office?.spent || [];
  return { local: Math.round(L * 10) / 10, min: SPEND_MIN, options: Object.entries(SPEND_STANDING).map(([id, x]) => { const last = done.filter((d) => d.id === id).slice(-1)[0]; const wait = last ? last.week + SPEND_EVERY - state.week : 0; return { id, ...x, ready: L >= SPEND_MIN && wait <= 0, why: L < SPEND_MIN ? `Needs local standing of ${SPEND_MIN}` : wait > 0 ? `Again in ${wait} week${wait === 1 ? '' : 's'}` : null }; }), tests: (p.ridingTests || []).slice(-3).reverse() };
}
export function spendStanding(state, world, id) {
  const p = state.player, x = SPEND_STANDING[id];
  const v = standingView(state);
  const opt = v?.options.find((o) => o.id === id);
  if (!x || !opt) return { ok: false, error: 'Not something you can do from here.' };
  if (!opt.ready) return { ok: false, error: opt.why };
  if (x.hours > freeHours(state) + 1e-9) return { ok: false, error: `Needs ${x.hours} free hours this week.` };
  p.hours.cardHours = (p.hours.cardHours || 0) + x.hours;
  applyDelta(state, { path: 'local', amount: x.local, reason: x.label, kind: 'office', noCurve: true });
  for (const [k, a] of Object.entries(x.gives)) applyDelta(state, { path: k, amount: a, reason: x.label, kind: 'office' });
  (ensureOffice(state).spent ||= []).push({ week: state.week, id });
  logLive(state, { kind: 'riding', what: { endorse: 'lent their name to the party\'s candidate in the next riding', volunteers: 'sent their volunteers to work a neighbouring riding', leader: 'brought the leader home for a dinner in the riding' }[id] });
  return { ok: true, text: `${x.label}: done. ${x.note}` };
}

/** The office as the UI sees it. */
export function officeView(state, world) {
  const o = ensureOffice(state);
  const r = riding(state, world);
  return {
    hasOffice: hasOffice(state), travel: travelFor(r), ...(() => { const S = staffSlots(state); return S ? { staff: S.staff, applicants: S.apps, roles: S.roles } : { staff: {}, applicants: {}, roles: {} }; })(),
    requests: o.requests.filter((x) => x.status === 'open'), recent: o.requestLog.slice(-5).reverse(), handle: HANDLE,
    lobby: { open: o.lobby.asks.filter((x) => x.status === 'open'), ledger: o.lobby.ledger.slice(-10).reverse(), book: lobbyBook(state, world) },
    quests: o.quests.filter((q) => q.status === 'active').map((q) => ({ ...q, steps: q.steps.map((x) => ({ ...x, label: x.label || stepName(state, x.activity) })) })), questsDone: o.quests.filter((q) => q.status !== 'active').slice(-5), questOffers: o.questOffers.map((q) => ({ ...q, steps: (q.steps || []).map((x) => ({ ...x, label: x.label || stepName(state, x.activity) })) })),
    appearances: appearancesFor(state), standing: standingView(state), files: filesView(state, world), fileNews: o.fileNews || [], proposal: o.proposal, work: workFor(state, world), prep: pos(state) === 'candidate' && !state.player.ridingDeferred ? { pts: prepPts(state), done: { ...(state.player.candPrep?.ridingId === state.player.ridingId ? state.player.candPrep : {}) }, stakes: candStakes(state, world) } : null, position: pos(state), ridingDeferred: !!state.player.ridingDeferred,
    press: pos(state) === 'media' ? { outlet: world.outletById?.[state.player.outlet]?.name || 'the Gallery', sources: interviewees(state, world), events: eventsToCover(state, world), filed: (o.work || []).filter((x) => x.kind === 'cover' || x.kind === 'interview').slice(-6).reverse(), editor: editorOf(state, world), notebook: notebookFor(state, world, { weeks: 8 }).slice(0, 10) } : null,
  };
}

// ------------------------------------------------------------------------------------------------ conversation options
/** Pre-written replies the player can pick and edit (owner feedback 7 Dec): warm, ask, press, offer. */
export function responseOptions(state, world, threadId) {
  const t = state.threads?.[threadId];
  if (!t) return [];
  const npc = world.npcs?.[t.npcId] || state.npcs?.[t.npcId] || {};
  const first = String(npc.name || '').split(' ')[0] || '';
  // a slip's subject line ("A courtesy call, of a kind…", "News from the riding executive") is not a subject to name
  const rawTopic = String(t.topic || '').trim().replace(/[.…:;!?]+$/, '');
  const topic = !rawTopic || /^(a|an|news|re|call|letter|note|message|reply|phone|returning|courtesy|following up)\b/i.test(rawTopic) || /[,:…]/.test(rawTopic) || rawTopic.split(/\s+/).length > 7 ? 'what you raised' : lowerKeep(rawTopic);
  const r = riding(state, world);
  const same = npc.party && npc.party === state.player.party;
  const n = (t.exchanges || []).length;
  if (pos(state) === 'media') {
    // the subject, never the thread's label ("Interview, on the record: …")
    const sub = lowerKeep(String(topic).replace(/^Interview, on the record:\s*/i, '').replace(/^(a |the )?(request for comment|something for your notebook)$/i, '') || 'the week in politics');
    const title = /^(mr|mrs|ms|dr|senator|minister)\b/i.test(first) ? first : (npc.name ? `${npc.gender === 'f' ? 'Mrs.' : 'Mr.'} ${String(npc.name).split(' ').slice(-1)[0]}` : 'Sir');
    const k = Math.floor(n / 2) % 3;
    return [
      { id: 'record', label: 'On the record', text: [`${title}, on the record: where do you stand on ${sub}, in a sentence I can print?`, `For the record, ${title}: will you support what is proposed on ${sub}, and why?`, `One more for the notebook: what happens next on ${sub}, and when?`][k] },
      { id: 'follow', label: 'Follow up', text: [`You have said that before. What has changed on ${sub} since the last time you were asked?`, `That is the position. What would make you change it?`, `Who in your own party disagrees with you on ${sub}?`][k] },
      { id: 'hard', label: 'The hard one', text: [`Your critics say you are ducking ${sub}. Why should my readers believe otherwise?`, `If you are right about ${sub}, why are the polls not with you?`, `Is this your view, or the view you have been told to hold?`][k] },
      { id: 'background', label: 'On background', text: [`Put the notebook down for a moment. Not for attribution: what is really going on with ${sub}?`, `Not for attribution: how many on your own side think as you do about ${sub}?`, `On background, then: who is really deciding ${sub}?`][k] },
    ];
  }
  const opts = [
    { id: 'warm', label: 'Warm', text: n ? `I appreciate you being straight with me${first ? `, ${first}` : ''}. Let me think about what you have said${topic === 'what you raised' ? '' : ` on ${topic}`}.` : `${first ? `${first}, thanks` : 'Thanks'} for taking the call. I wanted to talk to you about ${topic} before anyone else does.` },
    { id: 'ask', label: 'Ask', text: topic === 'what you raised' ? 'Tell me plainly what you need from me, and who else is in the way.' : `What would it take to move ${topic} forward? Tell me who is in the way and what they need.` },
    { id: 'press', label: 'Press', text: `I have to be blunt: ${place(r)} cannot wait on ${topic}. If nothing moves by the end of the month I will have to say so publicly.` },
    { id: 'offer', label: 'Offer', text: same && ['mp', 'senator'].includes(pos(state)) && npc.kind !== 'npc_local' && /MP|minister|senator|member/i.test(npc.role || '') ? `If you can help me on ${topic}, I will be there when you need a voice in caucus.` : same ? `If you can help me on ${topic}, I will remember it, and so will the people I bring with me.` : `This need not be partisan. If you help on ${topic}, I will say so, on the record, in ${place(r)}.` },
  ];
  return opts;
}

// ------------------------------------------------------------------------------------------------ work of one's own
// The positions outside Parliament (provincial member, mayor, lobbyist, labour leader, business leader) and the
// Press Gallery each have things only they can do. Hours come off the week; each can be done once a week; the roll
// leans on one attribute, and the result is told plainly with the numbers it moved.
const provOf = (state, world) => homeBase(state, world).prov;
export const POSITION_WORK = F({
  mla: [
    { id: 'mla_question', label: 'Question in the legislature', hours: 3, attr: 'oratory', note: 'Put the provincial government on the spot; the capital press may carry it.', base: { prov: 3, profile: 1, press: 1 } },
    { id: 'mla_file', label: 'Carry a federal-provincial file', hours: 4, attr: 'policy', note: 'Work a file Ottawa and the province share; federal caucus notices who knows it.', base: { prov: 2, caucus: 1.5 } },
    { id: 'mla_organise', label: 'Lend your machine to the federal riding', hours: 4, attr: 'organization', note: 'Your poll captains work for the federal association too.', base: { association: 3, local: 1.5, partyBase: 1 } },
    { id: 'mla_bill', label: 'Move your bill', hours: 4, attr: 'policy', note: 'A bill of your own, one stage at a time.', base: { 'patron.legislature': 1.5, prov: 1 } },
  ],
  mayor: [
    { id: 'mayor_council', label: 'Chair council', hours: 4, attr: 'backroom', note: 'Get a contested by-law through; the town watches how you run a room.', base: { local: 3, profile: 0.5 } },
    { id: 'mayor_ottawa', label: 'Take the town\'s case to Ottawa', hours: 6, cost: 300, attr: 'policy', note: 'A delegation to the minister for the arena, the sewer or the airport.', base: { local: 2.5, caucus: 1, profile: 1 } },
    { id: 'mayor_ribbon', label: 'Open something', hours: 2, attr: 'retail', note: 'A ribbon, a pair of scissors and the weekly\'s photographer.', base: { local: 2, 'groups.business': 0.4 } },
    { id: 'mayor_budget', label: 'Bring down the municipal budget', hours: 5, attr: 'policy', note: 'The mill rate, the shortfall and what gets cut.', base: { 'patron.council': 1 } },
  ],
  lobbyist: [
    { id: 'lob_client', label: 'Sign a client', hours: 4, attr: 'backroom', note: 'A retainer, if you land it; the client expects results.', base: { 'money.personal': 4000, 'groups.business': 0.5 } },
    { id: 'lob_brief', label: 'Brief a minister\'s office', hours: 3, attr: 'policy', note: 'Twenty minutes with the executive assistant, a two-page brief left behind.', base: { caucus: 2, profile: 0.5, 'groups.business': 0.4 } },
    { id: 'lob_reception', label: 'Host a reception on the Hill', hours: 4, cost: 1200, attr: 'retail', note: 'Members come for the bar and stay for the handshake.', base: { caucus: 2.5, press: 0.5, partyBase: 1 } },
  ],
  union: [
    { id: 'union_bargain', label: 'Lead a round of bargaining', hours: 6, attr: 'backroom', note: 'A settlement makes your name with the members; a bad one is yours too.', base: { 'groups.labour': 2, profile: 1 } },
    { id: 'union_rally', label: 'Call a rally', hours: 4, cost: 400, attr: 'oratory', note: 'Placards, a flatbed truck and a bullhorn. The cameras like a crowd.', base: { 'groups.labour': 1.5, press: 1.5, profile: 1.5, 'groups.business': -0.5 } },
    { id: 'union_endorse', label: 'Put the local behind a candidate', hours: 3, attr: 'organization', note: 'Volunteers and a cheque for the party of your choice.', base: { partyBase: 3, association: 2 } },
    { id: 'union_clc', label: 'The CLC convention', hours: 8, attr: 'oratory', note: 'The labour movement in one hall: resolutions, the executive and the leader of the NDP at the podium.', base: { 'groups.labour': 1 } },
  ],
  // a nominated candidate waiting for the writ: the work that decides a close seat before the campaign begins.
  // Stakes scale with how near an election looks (candStakes); `prep` is what the work leaves behind on the day.
  candidate: [
    { id: 'cand_team', label: 'Build the campaign team', hours: 4, attr: 'organization', prep: 'team', note: 'A manager, an official agent, a sign chairman and somebody who can run a phone bank.', base: { association: 2.5, local: 0.8 } },
    { id: 'cand_chest', label: 'Raise the war chest', hours: 4, attr: 'backroom', prep: 'chest', note: 'Calls to the people who gave last time, and to a few who gave to the other side.', base: { 'money.riding': 2500, donors: 8 } },
    { id: 'cand_captains', label: 'Recruit poll captains', hours: 3, attr: 'organization', prep: 'captains', note: 'One name for every poll. The map on the office wall fills in, or it does not.', base: { association: 2, local: 0.6 } },
    { id: 'cand_members', label: 'Sign up members', hours: 3, attr: 'retail', prep: 'members', note: 'Kitchen tables and church basements: members vote at the nomination and work on the day.', base: { members: 25, partyBase: 0.8, local: 0.5 } },
    { id: 'cand_radio', label: 'Debate the incumbent on local radio', hours: 2, attr: 'oratory', prep: 'debate', needs: 'rival', note: 'The morning open-line show: twenty minutes, two chairs and the callers.', base: { local: 1.8, press: 1, profile: 0.5 } },
    { id: 'cand_casework', label: 'Shadow the sitting member\'s casework', hours: 3, attr: 'retail', prep: 'casework', needs: 'incumbent', note: 'The pension cheque that never came, the passport, the farm loan: people tell the candidate what the member did not fix.', base: { local: 2 } },
    { id: 'cand_byhelp', label: 'Help in a by-election elsewhere', hours: 6, cost: 150, attr: 'organization', needs: 'by', note: 'A weekend on the doors for the party\'s candidate; the party notices who came.', base: { caucus: 1.5, partyBase: 1.5, profile: 0.5 } },
  ],
  // a party organiser (careers batch 6): the field work the national director reads
  organiser: [
    { id: 'org_members', label: 'Sign up members', hours: 4, attr: 'retail', note: 'The director counts every card.', base: { partyBase: 0.5 } },
    { id: 'org_recruit', label: 'Find a candidate for a vacant nomination', hours: 4, attr: 'backroom', note: 'A riding with no candidate, a name on a list and a long lunch.', base: { caucus: 1.5, partyBase: 1 } },
    { id: 'org_nomination', label: 'Run a nomination meeting', hours: 5, attr: 'organization', note: 'A school gym, a ballot box and the association watching how you run it.', base: { partyBase: 1.5 } },
    { id: 'org_bymachine', label: 'Build a by-election machine', hours: 6, cost: 150, attr: 'organization', note: 'A committee room, phone banks, and a driver for every poll.', base: { caucus: 1, partyBase: 1.5 } },
    { id: 'org_field', label: 'Train poll captains', hours: 4, attr: 'organization', note: 'A church basement, a flip chart and thirty volunteers who will knock on doors in the next campaign.', base: { partyBase: 2, caucus: 0.5 } },
    { id: 'org_delegates', label: 'Deliver convention delegates', hours: 4, attr: 'backroom', note: 'Delegate selection meetings: who goes to the convention, and whose they are.', base: { partyBase: 1, caucus: 0.5 } },
    { id: 'org_list', label: 'Clean the membership lists', hours: 3, attr: 'organization', note: 'Dead members, moved members and members who never knew they had joined.', base: { partyBase: 1.5 } },
  ],
  // a party staffer (batch 8): everything for a named principal, whose regard is the staffer's bar
  staffer: [
    { id: 'staff_qpbook', label: 'Draft the Question Period book', hours: 4, attr: 'policy', note: 'Every likely question, with an answer your principal can say in twenty seconds.', base: { 'leader.competence': 0.4 } },
    { id: 'staff_scrum', label: 'Prepare a scrum', hours: 2, attr: 'media', note: 'The three questions the Gallery will ask, and the one line worth saying.', base: { press: 0.3 } },
    { id: 'staff_throne', label: 'Write the reply to the Speech from the Throne', hours: 6, attr: 'oratory', note: 'Forty minutes of text for the debate on the Address in Reply.', base: { caucus: 0.8 } },
    { id: 'staff_warroom', label: 'Run the war room', hours: 6, attr: 'media', note: 'The morning line, the rebuttals and the clippings by seven.', base: { caucus: 0.5 } },
    { id: 'staff_research', label: 'Brief the research bureau', hours: 3, attr: 'policy', note: 'Tell the researchers what the principal needs by Thursday.', base: { 'leader.competence': 0.3 } },
    { id: 'staff_leak', label: 'Leak a story, or kill one', hours: 2, attr: 'backroom', note: 'A brown envelope, or a call to the desk.', base: {} },
  ],
  business: [
    { id: 'biz_dinner', label: 'Host a fundraising dinner', hours: 5, cost: 800, attr: 'organization', note: 'A hundred dollars a plate; the party remembers who filled the room.', base: { 'money.riding': 5000, donors: 12, partyBase: 2.5 } },
    { id: 'biz_chamber', label: 'Speak to the Chamber of Commerce', hours: 3, attr: 'oratory', note: 'Interest rates, the dollar and what Ottawa should do about both.', base: { 'groups.business': 1.5, profile: 1.5, press: 0.5 } },
    { id: 'biz_minister', label: 'A word with the minister', hours: 3, attr: 'backroom', note: 'Lunch at the Rideau Club. You ask for nothing, this time.', base: { caucus: 2, 'groups.business': 0.5 } },
    { id: 'biz_board', label: 'Meet the board', hours: 3, attr: 'backroom', note: 'The directors, the quarter\'s figures and what the company does next.', base: { 'patron.board': 0.5 } },
  ],
});
/**
 * How near an election looks to a candidate: 1 with the writ out (a general campaign, or a by-election in their own
 * riding), else from the government's age (four years is the norm, five the limit) and a minority's fragility.
 * The stakes multiply what a candidate's work moves; the word tells the player why.
 */
export function candStakes(state, world) {
  const p = state.player;
  const own = Object.values(state.house?.byElections || {}).some((b) => b.status === 'called' && b.ridingId === p.ridingId);
  if (state.flags?.campaign || own) return { near: 1, mult: 1.5, word: 'The writ is out: every hour counts double.' };
  const age = Math.max(0, state.week - weekOf(state.government?.since || START_ISO));
  const near = clamp((age - 104) / 130, 0, 0.85) + (state.government?.minority ? 0.3 : 0);
  const n = clamp(near, 0, 0.95);
  const word = n >= 0.7 ? 'An election looks close: the work now is the work that shows on the day.' : n >= 0.35 ? (state.government?.minority ? 'A minority can fall any week: build as if the writ were coming.' : 'The government is past its midpoint: the machine wants building now.') : 'An election is a long way off: the work keeps, but it moves less.';
  return { near: Math.round(n * 100) / 100, mult: Math.round((0.6 + 0.9 * n) * 100) / 100, word };
}
/** The candidate's rival on the radio and the member whose casework they shadow (null when the seat is open). */
function candRivals(state, world) {
  const p = state.player;
  const mp = state.ridings?.[p.ridingId]?.mp || null;
  const inc = mp && mp !== p.id && isActive(state, world, mp) && partyOf(state, world, mp) !== p.party ? mp : null;
  const row = state.cands?.[p.ridingId] || {};
  const other = Object.entries(row).filter(([k, e]) => k !== p.party && e?.n).map(([k, e]) => ({ party: k, name: e.n }))[0] || null;
  return { incumbent: inc ? { id: inc, name: card(state, world, inc)?.name || 'the member', party: partyOf(state, world, inc) } : null, rival: inc ? { name: card(state, world, inc)?.name || 'the member', party: partyOf(state, world, inc) } : other };
}
const calledElsewhere = (state) => Object.values(state.house?.byElections || {}).filter((b) => b.status === 'called' && b.ridingId !== state.player.ridingId && !b.playerCandidate).sort((a, b) => a.pollingWeek - b.pollingWeek)[0] || null;
/** The position's own work as it stands this week: labels with the names in them, what is not open and why. */
function workList(state, world) {
  const list = POSITION_WORK[pos(state)] || [];
  // the positions with running files (posfiles.js): names, options with previews, and what is open this week
  if (FILE_POS.has(pos(state))) return list.map((w) => fileWork(state, world, w));
  if (pos(state) !== 'candidate') return list.map((w) => ({ ...w }));
  const p = state.player;
  const { incumbent, rival } = candRivals(state, world);
  const be = calledElsewhere(state);
  const stakes = candStakes(state, world);
  return list.map((w) => {
    const x = { ...w, stakes: stakes.mult, stakesWord: stakes.word };
    if (p.ridingDeferred || !p.ridingId) { x.available = false; x.why = 'Choose a riding first.'; return x; }
    if (w.needs === 'incumbent' && !incumbent) { x.available = false; x.why = 'The seat is open: there is no sitting member to shadow.'; }
    if (w.needs === 'incumbent' && incumbent) x.label = `Shadow ${incumbent.name}'s casework`;
    if (w.needs === 'rival') { if (!rival) { x.available = false; x.why = 'Nobody else is nominated yet.'; } else x.label = incumbent ? `Debate ${rival.name}, the member, on local radio` : `Debate ${rival.name} (${rival.party}) on local radio`; }
    if (w.needs === 'by') { if (!be) { x.available = false; x.why = 'No by-election is called just now.'; } else { x.label = `Help in the ${world.ridingById[be.ridingId]?.name || ''} by-election`; x.byRid = be.ridingId; } }
    return x;
  });
}
export function workFor(state, world) {
  const list = workList(state, world);
  const done = state.player.office?.work || [];
  return list.map((w) => { const last = done.filter((x) => x.id === w.id && x.narration).slice(-1)[0]; return { ...w, done: done.some((x) => x.week === state.week && x.id === w.id), told: last && last.week >= state.week - 1 ? last.narration : null }; });
}
function rollWork(state, key, attr) {
  const rng = rngFor(state, `work_${key}_${state.week}`);
  const roll = rng.next() * 6 + (state.player.attrs?.[attr] ?? 3) + presentLean(state, key);   // a council with you, a seat on the right side of the House
  const band = roll >= 7.5 ? 'strong' : roll >= 4.2 ? 'fine' : 'rough';
  return { rng, band, mult: band === 'strong' ? 1.5 : band === 'fine' ? 1 : -0.4 };
}
/** Do one piece of your own position's work now. */
export function doWork(state, world, id, { topic = '', option = null } = {}) {
  const W = workList(state, world).find((w) => w.id === id);
  if (!W) return { ok: false, error: 'Not in your line of work.' };
  if (W.available === false) return { ok: false, error: W.why || 'Not open this week.' };
  const o = ensureOffice(state);
  o.work ||= [];
  if (o.work.some((x) => x.week === state.week && x.id === id)) return { ok: false, error: 'Once a week is plenty.' };
  if (W.hours > freeHours(state) + 1e-9) return { ok: false, error: `Needs ${W.hours} free hours this week.` };
  const p = state.player;
  p.hours.cardHours = (p.hours.cardHours || 0) + W.hours;
  if (W.cost) applyDelta(state, { path: 'money.personal', amount: -W.cost, reason: W.label, kind: 'office' });
  const { band, mult } = rollWork(state, id, W.attr);
  const fx = [];
  for (const [k, v] of Object.entries(W.base)) {
    const path = k === 'prov' ? `prov.${provOf(state, world)}` : k;
    // money and donors come only when it works; a bad day costs standing, not cash
    const amt = (/^money|^donors|^members/.test(k) ? (mult > 0 ? v * mult : 0) : v < 0 ? v : v * mult) * (mult > 0 ? W.stakes || 1 : 1);
    if (!amt || !accruesLocally(state, path)) continue;
    if (path.startsWith('patron.')) { const got = movePatron(state, path.slice(7), amt, W.label); if (got) fx.push({ path, amount: Math.round(got * 10) / 10 }); continue; }
    applyDelta(state, { path, amount: amt, reason: `${W.label}${topic ? `: ${topic}` : ''}`, kind: 'office' });
    fx.push({ path, amount: Math.round(amt * 10) / 10 });
  }
  // told as what happened, from the state of the game (the game master may rewrite it at the turn's end)
  // a lobbyist who lands a client has a new file on the books: the firm that was pitched is the firm that signs
  let signed = null;
  if (id === 'lob_client' && band !== 'rough') signed = signClient(state, world, rngFor(state, `client_${state.week}`));
  // a candidate's work leaves something for the day (prepPts), and a weekend in a by-election goes to that campaign
  let cand = null;
  if (pos(state) === 'candidate') {
    const R = candRivals(state, world);
    if (W.prep) { if (p.candPrep?.ridingId !== p.ridingId) p.candPrep = { ridingId: p.ridingId }; p.candPrep[W.prep] = Math.round(((p.candPrep[W.prep] || 0) + (band === 'strong' ? 1.5 : band === 'fine' ? 1 : 0.3)) * 10) / 10; }
    if (W.byRid && state.house.byElections[W.byRid]) { const be = state.house.byElections[W.byRid]; be.playerHours = (be.playerHours || 0) + W.hours * (band === 'rough' ? 0.5 : 1); (be.log ||= []).push({ week: state.week, text: `${p.name}, the candidate in ${world.ridingById[p.ridingId]?.name || 'another riding'}, comes in to work the doors.` }); }
    cand = { incumbent: R.incumbent?.name || null, rival: R.rival?.name || null, rivalParty: R.rival?.party || null, by: W.byRid ? world.ridingById[W.byRid]?.name : null, stakes: W.stakesWord };
  }
  // the running file moves (posfiles.js): the by-law, the grant, the contract, the tables, the principal's regard
  const FA = FILE_POS.has(pos(state)) ? fileAct(state, world, W, { band, option, rng: rngFor(state, `work_file_${id}_${state.week}`) }) : null;
  if (FA) fx.push(...FA.fx.filter((e) => !fx.some((x) => x.path === e.path)));
  const N = workNarration(state, world, W, band, rngFor(state, `work_told_${id}_${state.week}`), { fx, topic: topic || W.topicAuto || '', client: signed?.name || null, cand, option: FA?.option || null });
  if (FA?.lines?.length) N.text = `${N.text} ${FA.lines.join(' ')}`;
  if (id === 'lob_client') N.text += signed ? ` They signed before the coffee came: they want ${signed.want}, and they will give you twelve weeks.` : band === 'rough' ? [' They said they would think about it, which in this town means no.', ' They thanked you for your time and took the other firm\'s card out of a pocket on the way to the elevator.', ' The president looked at the comptroller, and the comptroller looked at the fee.'][state.week % 3] : [' They liked what they heard, but your book is full: four clients is all one name on a door can carry.', ' You could have signed them on the spot. With four files open you sent them to a friend instead, who will remember it.', ' They are yours when you have room. With four clients on the books, you do not.'][state.week % 3];
  o.work.push({ week: state.week, id, kind: 'work', label: W.label, topic, band, option: FA?.option || null, narration: N.text, facts: N.facts, effects: fx });
  logLive(state, { kind: 'press', private: true, won: band === 'strong' ? true : band === 'rough' ? false : null, topic: topic || null, what: `${lowerKeep(W.label)}${topic ? ` (${topic})` : ''}`, how: truncWords(N.text, 40) });
  return { ok: true, band, effects: fx, narration: N.text, text: N.text, option: FA?.option || null, wire: FA?.wire || null };
}

// ------------------------------------------------------------------------------------------------ the Press Gallery
/**
 * Anyone a reporter might interview: the Prime Minister and the party leaders first, then the ministry, then the best
 * known of every party's benches, then candidates and notables. (Anyone else is one search away: findPeople.)
 */
export function interviewees(state, world, limit = 60) {
  const min = new Set(ministersNow(state, world).map((m) => m.npcId));
  const leaders = Object.values(state.parties || {}).map((x) => x.leaderId).filter(Boolean);
  const pm = state.government?.pm || null;
  const rank = (n) => (n.id === pm ? 0 : leaders.includes(n.id) ? 1 : min.has(n.id) ? 2 : Object.values(world.partyLeaders || {}).includes(n.id) ? 3 : n.tier === 'S' ? 4 : n.tier === 'A' ? 5 : 6);
  const sits = new Set(Object.values(state.ridings || {}).map((r) => r.mp).filter(Boolean));
  const all = Object.values(world.npcs || {}).filter((n) => n.party && n.kind !== 'reporter' && n.id !== state.player.id && isActive(state, world, n.id));
  const sorted = all.sort((a, b) => (rank(a) - rank(b)) || (sits.has(b.id) - sits.has(a.id)) || String(a.name.split(' ').slice(-1)[0]).localeCompare(String(b.name.split(' ').slice(-1)[0])));
  // the front of every party's bench, not one party's alphabet
  const top = sorted.filter((n) => rank(n) <= 5).slice(0, Math.max(20, limit - 12));
  const rest = sorted.filter((n) => rank(n) > 5 && sits.has(n.id));
  const rng = rngFor(state, 'interviewees', state.week);
  const fillN = Math.max(0, limit - top.length);
  const fill = rest.length > fillN ? rng.shuffle([...rest]).slice(0, fillN).sort((a, b) => String(a.party).localeCompare(String(b.party)) || a.name.localeCompare(b.name)) : rest;
  const list = [...top, ...fill].map((n) => ({ id: n.id, name: n.name, party: n.party, minister: min.has(n.id), note: n.id === pm ? 'Prime Minister' : leaders.includes(n.id) ? 'party leader' : null }));
  // candidates are people too: anyone who has stood and been met, and everyone on the ballot where a vote is coming
  const seen = new Set(list.map((x) => x.id));
  const more = [];
  for (const c of knownCandidates(state, world)) if (!seen.has(c.id)) { seen.add(c.id); more.push({ id: c.id, name: c.name, party: c.party, minister: false, note: c.sitting ? `MP, ${c.riding}` : `candidate, ${c.riding}` }); }
  for (const n of knownNotables(state, world)) if (!seen.has(n.id)) { seen.add(n.id); more.push({ id: n.id, name: n.name, party: n.party, minister: false, note: n.role }); }
  for (const c of candidatesView(state, world)) if (!c.player && !(c.id && seen.has(c.id))) { if (c.id) seen.add(c.id); more.push({ id: c.id || `cand:${c.rid}:${c.party}`, name: c.name, party: c.party, minister: false, note: `${c.incumbent ? 'MP' : 'candidate'}, ${c.riding}` }); }
  return [...list, ...more];
}
/**
 * Find anyone by name: the real people of the period, everyone the game has made (new members, candidates who have
 * been met, notables), and every candidate who is standing or has stood, beaten or not. A candidate who is still only
 * a name comes back with an id of the form `cand:<riding>:<party>:<name>`; resolvePerson makes them a person.
 */
export function findPeople(state, world, q, limit = 30) {
  const ql = String(q || '').trim().toLowerCase();
  if (ql.length < 2) return [];
  const out = [], seen = new Set(), names = new Set();
  const hit = (name) => String(name || '').toLowerCase().includes(ql);
  const add = (x) => { if (out.length < limit && !seen.has(x.id) && !names.has(`${x.name}|${x.party}`)) { seen.add(x.id); names.add(`${x.name}|${x.party}`); out.push(x); } };
  for (const n of Object.values(world.npcs || {})) if (hit(n.name) && n.id !== state.player.id && state.npcs?.[n.id]?.status !== 'dead' && n.status !== 'dead') add({ id: n.id, name: n.name, party: partyOf(state, world, n.id) || n.party || null });
  for (const n of Object.values(state.generated || {})) if (hit(n.name) && state.npcs?.[n.id]?.status !== 'dead') add({ id: n.id, name: n.name, party: n.party || null });
  const R = (rid) => world.ridingById[rid]?.name || '';
  for (const [rid, row] of Object.entries(state.cands || {})) for (const [party, e] of Object.entries(row)) if (hit(e.n)) add({ id: e.id || `cand:${rid}:${party}:${e.n}`, name: e.n, party, note: `${e.runs?.length ? 'candidate again' : 'candidate'}, ${R(rid)}` });
  for (const e of state.candsPast || []) if (hit(e.n)) add({ id: e.id || `cand:${e.rid}:${e.party}:${e.n}`, name: e.n, party: e.party, note: `stood in ${R(e.rid)}` });
  const last = (state.elections || []).filter((e) => e.kind === 'general').slice(-1)[0];
  for (const [rid, rows] of Object.entries(last?.ballots || {})) for (const [party, name] of rows) if (hit(name)) add({ id: `cand:${rid}:${party}:${name}`, name, party, note: `stood in ${R(rid)}` });
  return out;
}
/** Turn a finder id into a person's id (making a candidate who was only a name into a person). */
export function resolvePerson(state, world, id) {
  const m = /^cand:([^:]+):([^:]+)(?::(.+))?$/.exec(String(id || ''));
  if (!m) return id || null;
  const [, rid, party, name] = m;
  return (name ? meetByName(state, world, rid, party, name) : null) || (!name || candName(state, world, rid, party) === name ? meetCandidate(state, world, rid, party) : null);
}
/** What there is to cover this week: the House, the parties, whatever the calendar holds. Never the private rooms. */
export function eventsToCover(state, world) {
  const out = [];
  const nm = (id) => (id ? card(state, world, id)?.name || null : null);
  const PN = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit' };
  const rng = rngFor(state, 'cover-menu', state.week);
  // batch 8: every event on the menu is something that is really happening this week, and names its subject
  if (state.house?.sitting) {
    let top = null;
    try { const plan = qpPlan(state, world, state.week); top = (plan?.ex || []).slice().sort((a, b) => b.heat - a.heat)[0] || null; } catch { top = null; }
    out.push({ id: 'qp', label: top ? `Question Period from the Gallery: ${nm(top.askerId) || 'the Opposition'} on ${top.topic.title}` : 'Question Period from the Gallery', subject: top?.topic?.title || 'Question Period', npcId: top?.askerId || null, hours: 2 });
    const [cname] = COVER_COMMITTEES[rng.int(0, COVER_COMMITTEES.length - 1)];
    out.push({ id: 'committee', label: `The Standing Committee on ${cname}`, subject: cname, committee: cname, hours: 3 });
  }
  const pressers = weekPressers(state, world);
  if (!pressers.length) out.push({ id: 'presser', label: 'A minister\'s press conference in the National Press Theatre', subject: 'the ministry', hours: 2 }, { id: 'opposition', label: 'The Official Opposition\'s news conference', subject: 'the Official Opposition', hours: 2 });
  for (const x of pressers) {
    if (x.kind === 'presser') out.push({ id: 'presser', label: `Press conference: ${x.title}`, subject: x.title, npcId: x.npcId, issueId: x.issueId, hours: 2 });
    else out.push({ id: 'opposition', label: `News conference: ${x.title}`, subject: x.title, npcId: x.npcId, issueId: x.issueId, party: x.party, hours: 2 });
  }
  const leaders = Object.entries(state.parties || {}).filter(([k, v]) => v.leaderId && v.leaderId !== state.player.id && (v.seats || 0) > 0 && PN[k]).map(([k, v]) => [k, v.leaderId]);
  if (leaders.length) { const [k, id] = leaders[(state.week + state.seed) % leaders.length]; out.push({ id: 'road', label: `A day on the road with ${nm(id) || 'a leader'}, ${PN[k]} leader`, subject: nm(id), npcId: id, party: k, hours: 8 }); }
  if (state.campaign || state.flags?.campaign) out.push({ id: 'hustings', label: 'The campaign trail', subject: 'the general election', hours: 6 });
  for (const be of Object.values(state.house?.byElections || {}).filter((b) => b.status === 'called')) {
    const R = world.ridingById?.[be.ridingId];
    if (R) out.push({ id: `by_${be.ridingId}`, label: `The by-election in ${R.name}`, subject: R.name, place: R.name, hours: 6 });
  }
  for (const r of (state.races || []).filter((x) => x.status === 'open')) {
    const left = r.conventionWeek - state.week;
    out.push({ id: `race_${r.id}`, label: `The ${PN[r.party] || r.party} leadership race${left <= 0 ? ': convention week' : `, ${left} week${left === 1 ? '' : 's'} to the convention`}`, subject: `the ${PN[r.party] || r.party} leadership`, party: r.party, npcId: (r.candidates || []).find((c) => c.id !== state.player.id)?.id || null, hours: 4 });
  }
  for (const a of Object.values(state.arcs || {}).filter((x) => x.status === 'open' && x.title).slice(0, 2)) out.push({ id: `arc_${a.id}`, label: `The story behind ${lowerKeep(a.title)}`, subject: a.title, hours: 4 });
  try { for (const t of institutionTopics(state, world).slice(0, 2)) out.push({ id: `inst_${t.board}`, label: `${t.topic.charAt(0).toUpperCase()}${t.topic.slice(1)}`, subject: t.topic, fact: t.fact, issueId: t.issueId || null, hours: 3 }); } catch { /* no institution news this week */ }
  // the notebook's leads: a source who said something worth following up
  for (const q of notebookFor(state, world, { weeks: 3 }).filter((x) => !x.cover && !x.declined && x.npcId).slice(0, 2)) out.push({ id: `lead_${q.id}`, label: `Follow up with ${q.name} on ${lowerKeep(q.topic)}`, subject: q.topic, npcId: q.npcId, hours: 2 });
  // the set pieces a member or an organiser would work on, a reporter covers (batch 7): the arc's window, from the Gallery
  for (const t of world.arcTemplates || []) {
    if (t.kind !== 'setpiece' || !t.coverLabel || !t.weeks || state.week < t.weeks[0] || state.week > t.weeks[1]) continue;
    const a = (world.anchors || []).find((x) => x.id === t.eligibility?.anchor);
    if (a && state.anchors?.[a.id]) continue;
    // the budget is coming before it is tabled: the count starts before the vote is on the paper
    if (!a || !(a.preconditions || []).every((n) => n === 'budget_tabled' || preconditionHolds(state, world, n))) continue;
    out.push({ id: `set_${t.id}`, label: t.coverLabel, subject: t.coverLabel, hours: t.coverHours || 4, setpiece: t.id });
  }
  const done = state.player.office?.work || [];
  const seen = new Set();
  return out.filter((e) => (seen.has(e.id) ? false : seen.add(e.id))).map((e) => ({ ...e, done: done.some((x) => x.week === state.week && x.id === `cover_${e.id}`) }));
}
const COVER_GOT = F({
  strong: ['a quote nobody else has', 'a document slid across the table', 'the line that will lead the newscast'],
  fine: ['clean notes and two usable quotes', 'enough for a solid story inside the paper'],
  rough: ['nothing the wire did not already have', 'a notebook of platitudes'],
});
/** Cover an event: notes for a story, a better name among sources, and an edge on the piece you file this week. */
export function coverEvent(state, world, id) {
  if (pos(state) !== 'media') return { ok: false, error: 'Reporters only.' };
  const E = eventsToCover(state, world).find((e) => e.id === id);
  if (!E) return { ok: false, error: 'Nothing of that kind to cover this week.' };
  if (E.done) return { ok: false, error: 'You have covered that this week.' };
  if (E.hours > freeHours(state) + 1e-9) return { ok: false, error: `Needs ${E.hours} free hours this week.` };
  const o = ensureOffice(state);
  o.work ||= [];
  const p = state.player;
  p.hours.cardHours = (p.hours.cardHours || 0) + E.hours;
  const { rng, band, mult } = rollWork(state, `cover_${id}`, 'media');
  const fx = [];
  const d = (path, amount) => { if (!amount) return; applyDelta(state, { path, amount, reason: `Covered: ${E.label}`, kind: 'office' }); fx.push({ path, amount: Math.round(amount * 10) / 10 }); };
  d('press', 1 * mult); d('profile', (E.hours >= 6 ? 1.5 : 0.8) * mult);
  // told as what happened there, from the state of the game (the game master may rewrite it at the turn's end)
  let plan = null;
  if (id === 'qp') { try { plan = qpPlan(state, world, state.week); } catch { plan = null; } }
  const N = coverNarration(state, world, E, band, rng, { fx, plan });
  o.work.push({ week: state.week, id: `cover_${id}`, kind: 'cover', label: E.label, band, got: N.facts.got, narration: N.text, facts: N.facts, effects: fx });
  // what was said there goes in the notebook, with who said it (batch 8): the reporter can quote it in the story
  const nq = N.facts.quote ? noteCover(state, world, { id: `cv_${state.week}_${id}`, npcId: N.facts.quote.npcId || E.npcId || null, topic: E.subject || E.label, text: N.facts.quote.text, heard: N.facts.quote.text, band }) : null;
  logLive(state, { kind: 'press', won: band === 'strong' ? true : band === 'rough' ? false : null, what: `covered ${/^(press|news) conference/i.test(E.label) ? 'a ' : ''}${lowerKeep(E.label)} for ${world.outletById?.[p.outlet]?.name || 'the paper'}`, how: truncWords(N.text, 40) });
  return { ok: true, band, effects: fx, got: N.facts.got, narration: N.text, quote: nq, text: `${N.text} Write it up while it is fresh.` };
}
/** An on-the-record interview with anyone in any party. They may refuse; a refusal is itself a line in a story. */
export function pressInterview(state, world, npcId, topic = '') {
  if (pos(state) !== 'media') return { ok: false, error: 'Reporters only.' };
  // a candidate known only by name on a ballot becomes a person when the reporter calls
  npcId = resolvePerson(state, world, npcId);
  if (!npcId) return { ok: false, error: 'Nobody by that name could be found.' };
  const t = String(topic || '').trim().slice(0, 80) || 'the week in politics';
  const quiet = state.npcs?.[npcId]?.rel?.noInterviewUntil;
  if (quiet && quiet > state.week) { const nm = world.npcs?.[npcId]?.name || state.generated?.[npcId]?.name || 'They'; return { ok: false, error: `${nm} will not take your calls after the way they were quoted. Try again in ${quiet - state.week} week${quiet - state.week === 1 ? '' : 's'}.` }; }
  // politicians want ink: a Gallery card and a known outlet get a reporter put through far more often than a cold call
  const reach = world.outletById?.[state.player.outlet]?.reach?.national ?? 0.3;
  const r = openThread(state, world, { npcId, channel: 'phone', topic: `Interview, on the record: ${t}`, boost: 0.3 + reach * 0.25 });
  const o = ensureOffice(state);
  o.work ||= [];
  const name = world.npcs?.[npcId]?.name || state.generated?.[npcId]?.name || 'They';
  if (r.unsolicited) {
    // not put through: no interview. The refusal is a line for a story ("did not return calls"), and the thread closes.
    const th = state.threads?.[r.threadId];
    if (th) { th.status = 'closed'; th.closedWeek = state.week; th.summary = `${name} did not come to the phone for an interview on ${t}.`; }
    o.work.push({ week: state.week, id: `int_${npcId}`, kind: 'interview', label: `${name} did not return your calls about ${t}`, band: 'rough' });
    return { ok: false, declined: true, error: `${name}'s office says there will be no interview this week. "Did not return calls" is a line you can print.` };
  }
  if (r.refused) { o.work.push({ week: state.week, id: `int_${npcId}`, kind: 'interview', label: `${name} declined an interview`, band: 'rough' }); return { ok: false, error: r.reason || `${name} would not come to the phone.` }; }
  if (state.threads?.[r.threadId]) state.threads[r.threadId].interview = true;
  o.work.push({ week: state.week, id: `int_${npcId}`, kind: 'interview', label: `Interview with ${name}: ${t}`, band: 'fine', threadId: r.threadId });
  return { ok: true, threadId: r.threadId, text: `${name} takes the call.` };
}

// ------------------------------------------------------------------------------------------------ choosing a riding later
/** A player who is not an MP may put off choosing a riding, then settle on one. Candidates then have a contest. */
/**
 * Choosing a riding later (My Office): the ridings as the House stands now, each with who holds it, whether this
 * player may take it (and why not) and a one-line preview of what the choice means.
 * @returns {{[prov]: {id, name, prov, holderParty, holderName, closed: string|null, preview: string}[]}}
 */
export function ridingChoices(state, world) {
  const out = {};
  for (const r of world.ridings || []) (out[r.prov] ||= []).push(ridingChoice(state, world, r));
  for (const k of Object.keys(out)) out[k].sort((a, b) => a.name.localeCompare(b.name));
  return out;
}
export function ridingChoice(state, world, r) {
  const p = state.player, posn = pos(state);
  const holder = state.ridings?.[r.id]?.mp || null;
  const hp = holder ? partyOf(state, world, holder) : null;
  const hn = holder ? card(state, world, holder)?.name || null : null;
  const own = !!hp && hp === p.party;
  const closed = posn === 'candidate' && own && !NOMINATION_OPEN[p.party] ? `${partyLong(p.party)} rules protect a sitting member's nomination${hn ? `: ${hn} holds it` : ''}.` : null;
  const ptxt = partyLong(p.party);
  const preview = posn === 'candidate'
    ? (!holder ? `You will run in ${r.name}, a seat with no member now: win its by-election or the general election.` : own ? `You will contest the ${ptxt} nomination against ${hn || 'the sitting member'}.` : `You will run as the ${ptxt} candidate against ${hn || 'the sitting member'} (${partyLong(hp)}).`)
    : posn === 'organiser' ? `You will organise the ${ptxt} association in ${r.name}${hn ? `, where ${hn} (${partyLong(hp)}) holds the seat` : ''}.`
    : `${r.name} becomes your home riding: an association to build and a local name to earn; no seat to contest.`;
  return { id: r.id, name: r.name, prov: r.prov, holderParty: hp, holderName: hn, closed, preview };
}
export function chooseRiding(state, world, ridingId) {
  const p = state.player, r = world.ridingById?.[ridingId];
  if (pos(state) === 'mp') return { ok: false, error: 'A sitting member already has a riding.' };
  if (!p.ridingDeferred) return { ok: false, error: 'You have already chosen your riding.' };
  if (!r) return { ok: false, error: 'No such riding.' };
  const holder = state.ridings?.[r.id]?.mp || null;
  const own = holder ? partyOf(state, world, holder) === p.party : false;
  if (pos(state) === 'candidate' && own && !NOMINATION_OPEN[p.party]) return { ok: false, error: `Your party protects a sitting member's nomination in ${r.name}: pick a seat another party holds.` };
  p.ridingId = r.id; p.ridingDeferred = false;
  if (!p.hometown || p.hometown === 'Ottawa') p.hometown = String(r.name).split('—')[0];
  p.provincialStanding ||= {}; if (p.provincialStanding[r.prov] == null) p.provincialStanding[r.prov] = 20;
  // a newcomer: known to nobody at home yet, an association that has only just met them
  setBar(state, 'local', Math.min(p.meters.local, 30), 'A riding that does not know you yet'); setBar(state, 'association', Math.min(p.association.health, 50), 'An association that has only just met you'); p.caseQueue.length = 0;
  p.chosenRidingWeek = state.week;
  try { homecoming(state, world); } catch { /* no record */ }   // unless the town is one that already knows them
  if (!p.people?.president) settleLocalPeople(state, world, r);
  if (pos(state) === 'candidate') p.contest = { kind: own ? 'nomination' : 'general', incumbentNpcId: holder && holder !== p.id ? holder : null, ridingId: r.id };
  // a nomination the leader guaranteed in another riding (a term agreed on joining the party: membership.joinParty)
  const ng = state.membership?.nominationGuarantee;
  if (pos(state) === 'candidate' && ng?.kind === 'other' && ng.party === p.party && !own) { p.contest.nominated = true; p.contest.heldWeek = state.week; ng.kind = 'used'; ng.riding = r.id; }
  state.log.push({ week: state.week, type: 'riding_chosen', ref: r.id });
  return { ok: true, text: `${r.name} it is. You start as a newcomer there: standing at home now builds from what you do.${p.contest?.kind === 'nomination' ? ' Your own party holds the seat, so you must win the nomination first.' : ''}` };
}

// ------------------------------------------------------------------------------------------------ seeking a nomination
// Batch 5: any partisan who holds no seat can seek their party's nomination: a staffer, an organiser, a lobbyist, a
// labour or business leader, a senator, a provincial member or a mayor. The door says plainly what is given up; the
// player becomes a candidate (the old position kept as formerPosition, to go back to after a loss), and the nomination
// scene and the campaign take it from there. A provincial member resigns the legislature, and a mayor takes leave from
// City Hall, on nomination day. A reporter has to leave the paper first.
const GIVES = {
  staffer: ['your job at party headquarters (you can come back to it if you lose)', 'the inside track on the leader\'s office'],
  organiser: ['your post as an organiser of the party (you can come back to it if you lose)', 'the neutrality an organiser owes every riding'],
  lobbyist: ['your clients and your retainers: a candidate cannot lobby the government it hopes to join', 'your income while the campaign lasts'],
  union: ['the presidency of your union local while you run', 'the claim to speak for all the members, whatever their vote'],
  business: ['the running of your firm while you run', 'your quiet access to ministers'],
  senator: ['your seat in the Senate, for good: a senator who runs for the Commons resigns', 'the appointment for life'],
  mla: ['your seat in the provincial legislature, on nomination day: a by-election back home', 'your standing in the provincial caucus'],
  mayor: ['City Hall, on nomination day: you take leave, and council names an acting mayor', 'the mayor\'s salary while the campaign lasts'],
};
/** The door on the Career page: whether the player can seek a nomination, where, and what it costs. */
export function nominationDoor(state, world) {
  const p = state.player, posn = pos(state);
  if (['mp', 'candidate'].includes(posn)) return null;
  if (posn === 'media') return { ok: false, media: true, why: 'A reporter seeks no nomination while on the paper\'s payroll. Resign from the paper first; then the door is open like anyone else\'s.' };
  if (!p.party || p.party === 'OTH' || (state.membership && ['independent', 'suspended'].includes(state.membership.status))) return { ok: false, why: 'A nomination is a party\'s to give: you need to be a member in good standing of a party first.' };
  const r = p.ridingDeferred ? null : world.ridingById?.[p.ridingId] || null;
  const choice = r ? ridingChoice(state, world, r) : null;
  return {
    ok: true, position: posn, gives: GIVES[posn] || ['what you do now, while the campaign lasts'], ridingId: r?.id || null, riding: r?.name || null,
    needsRiding: !r, closed: choice?.closed || null, preview: r ? seekPreview(state, world, r) : 'Choose the riding you will seek the nomination in.',
    leave: posn === 'mla' ? 'You resign your seat in the legislature on nomination day.' : posn === 'mayor' ? 'You take leave from City Hall on nomination day.' : null,
  };
}
function seekPreview(state, world, r) {
  const p = state.player, holder = state.ridings?.[r.id]?.mp || null, hp = holder ? partyOf(state, world, holder) : null;
  const hn = holder ? card(state, world, holder)?.name || 'the sitting member' : null;
  if (hp === p.party) return `${hn} holds ${r.name} for your party: you would contest the nomination against a sitting member, and the members of the association decide.`;
  const ent = entryOf(state, world, r.id, p.party, { create: false });
  const rival = ent && (ent.runs || []).length ? ent.n : null;
  return `${rival ? `${rival} ran here for your party before and wants the nomination again: the members decide at a meeting in six weeks or so.` : `No one else in your party is after the ${r.name} nomination: you would be acclaimed.`}${holder ? ` Then the election itself, against ${hn} (${partyLong(hp)}).` : ' The seat has no member now.'}`;
}
/**
 * Seek the nomination (confirmed on the door). ridingId: needed when the riding was put off. Sets formerPosition,
 * position 'candidate' and the contest ('nomination' when someone else wants it, 'general' when acclaimed).
 */
export function seekNomination(state, world, ridingId = null) {
  const door = nominationDoor(state, world);
  if (!door) return { ok: false, error: 'You are already a candidate or a member.' };
  if (!door.ok) return { ok: false, error: door.why, media: !!door.media };
  const p = state.player;
  const rid = door.ridingId || ridingId;
  const r = world.ridingById?.[rid];
  if (!r) return { ok: false, error: 'Choose a riding first.', needsRiding: true };
  const holder = state.ridings?.[r.id]?.mp || null;
  const own = !!holder && partyOf(state, world, holder) === p.party;
  if (own && !NOMINATION_OPEN[p.party]) return { ok: false, error: `${partyLong(p.party)} rules protect a sitting member's nomination in ${r.name}: pick a seat another party holds.` };
  const was = pos(state);
  p.formerPosition = was;
  p.formerPresent = p.present ? { ...p.present } : null;
  p.formerRidingId = p.ridingDeferred ? null : p.ridingId;
  p.position = 'candidate';
  if (p.ridingDeferred) {
    const res = chooseRiding(state, world, r.id);
    if (!res.ok) { p.position = was; return res; }
  } else {
    p.contest = { kind: own ? 'nomination' : 'general', incumbentNpcId: holder && holder !== p.id ? holder : null, ridingId: r.id };
  }
  // someone of the party who ran here before wants it too: an open nomination, decided by the members
  const ent = entryOf(state, world, r.id, p.party, { create: false });
  if (p.contest.kind === 'general' && ent && (ent.runs || []).length && !p.contest.nominated) p.contest = { kind: 'nomination', incumbentNpcId: null, ridingId: r.id, open: true };
  if (p.contest.kind === 'general') { p.contest.acclaimedWeek = state.week; onNominationDay(state, world); }
  p.contest.from = was;
  state.log.push({ week: state.week, type: 'seek_nomination', ref: r.id, from: was });
  logLive(state, { kind: 'nomination', what: `left ${POS_WORD[was] || 'the old job'} to seek the ${partyLong(p.party)} nomination in ${r.name}` });
  return { ok: true, contest: p.contest.kind, text: p.contest.kind === 'nomination' ? `You are seeking the ${partyLong(p.party)} nomination in ${r.name}. Sign up members before the meeting.` : `Nobody else came forward: you are the ${partyLong(p.party)} candidate in ${r.name}.${door.leave ? ` ${door.leave}` : ''}` };
}
const POS_WORD = { staffer: 'party headquarters', organiser: 'the party\'s organisation', lobbyist: 'the lobbying firm', union: 'the union local', business: 'the firm', senator: 'the Senate', mla: 'the provincial legislature', mayor: 'City Hall' };
/**
 * Nomination day (won or acclaimed): a provincial member resigns the legislature; a mayor takes leave; a senator
 * resigns. Each has a standing effect. Called from here and from live.tickNomination.
 */
export function onNominationDay(state, world) {
  const p = state.player, was = p.contest?.from || p.formerPosition;
  if (!p.formerPresent && !['senator'].includes(was)) return null;
  const prov = p.formerPresent?.prov || homeBase(state, world).prov;
  let text = null;
  if (was === 'mla') {
    p.formerLeft = 'resigned'; p.present = null;
    applyDelta(state, { path: `prov.${prov}`, amount: -4, reason: 'Resigned the provincial seat to run federally', kind: 'event' });
    applyDelta(state, { path: 'partyBase', amount: 1, reason: 'Gave up a sure seat to run for the party', kind: 'event' });
    text = `${p.name} resigns from the ${p.formerPresent?.place ? `legislature (${p.formerPresent.place})` : 'provincial legislature'} to carry the party's colours federally. A provincial by-election follows.`;
  } else if (was === 'mayor') {
    p.formerLeft = 'leave';
    applyDelta(state, { path: 'local', amount: 2, reason: 'Took leave from City Hall to run', kind: 'event' });
    applyDelta(state, { path: 'stress', amount: 2, reason: 'The campaign and City Hall at once', kind: 'event' });
    text = `${p.name} takes leave as mayor${p.formerPresent?.place ? ` of ${p.formerPresent.place}` : ''} to run; council names an acting mayor.`;
  } else if (was === 'senator') {
    p.formerLeft = 'resigned'; p.division = null;
    applyDelta(state, { path: 'profile', amount: 1.5, reason: 'Resigned from the Senate to run', kind: 'event' });
    text = `${p.name} resigns from the Senate to run for the House of Commons.`;
  }
  if (text) (state.continuityWire ||= []).push({ week: state.week, text });
  return text;
}
