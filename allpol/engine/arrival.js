// Arrivals: the Clerk's file on each character, written from the position (owner feedback 7 Dec: a reporter is not
// sworn in; a lobbyist is not a Member of Parliament). The player is snapshotted on the day they arrive, so the first
// character's oath stays in the record after a successor takes up the story, and each successor gets an arrival of
// their own, dated the week they begin. Everything here is plain words: no ids, no underscores, no placeholders.
import { BACKGROUNDS, TRAITS, AMBITIONS } from './rules/creation.js';
import { PROV_NAME, LEGISLATURE } from './rules/offices.js';
import { JOB } from './life.js';
import { partyLong } from './util.js';
import { homeBase } from './home.js';
import { recordLines } from './record.js';

const POS_ROLE = { mp: 'Member of Parliament', candidate: 'candidate', senator: 'Senator', staffer: 'party staffer', organiser: 'party organiser', media: 'Press Gallery reporter', mla: 'member of the provincial legislature', mayor: 'mayor', lobbyist: 'government-relations consultant', union: 'labour leader', business: 'business leader' };
const plain = (s) => String(s || '').replace(/_/g, ' ').trim();
const list = (a) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const LANG_WORD = ['none', 'a little', 'working', 'fluent'];

/** The player as the Clerk files them on the day they arrive (a plain object, kept in the save). */
export function arrivalSnap(state, world) {
  const p = state.player, pos = p.position || 'mp';
  const hb = homeBase(state, world), r = hb.riding;
  const job = JOB[pos]?.opts?.[p.life?.job]?.label || null;
  let clients = [];
  if (pos === 'lobbyist') { try { clients = (state.player.office?.book?.clients || []).filter((c) => c.status === 'active').map((c) => c.name).filter(Boolean).slice(0, 4); } catch { clients = []; } }
  const lang = ['en', 'fr'].filter((l) => (p.lang?.[l] || 0) > 0).map((l) => `${l === 'en' ? 'English' : 'French'} (${l === p.native ? 'native' : LANG_WORD[p.lang[l]] || 'some'})`);
  return {
    id: p.id, name: p.name, age: p.age, gender: p.gender, position: pos, party: p.party, outlet: p.outlet ? world.outletById?.[p.outlet]?.name || null : null,
    division: p.division ? PROV_NAME[p.division] || null : null, riding: r ? r.name : null, prov: r ? r.prov : null, homeTown: hb.town, homeProv: PROV_NAME[hb.prov] || null,
    present: p.present ? { kind: p.present.kind, place: p.present.place || null, prov: p.present.prov || null, words: p.present.words || null, legislature: LEGISLATURE[p.present.prov] || null } : null,
    priorService: p.priorService || 'first', contest: p.contest?.kind || null, job, clients,
    background: (p.background || []).map((b) => BACKGROUNDS[b]?.label || plain(b)).filter(Boolean),
    traits: (p.traits || []).map((t) => TRAITS[t]?.label || plain(t)).filter(Boolean),
    ambitions: (p.ambitions || []).map((a) => AMBITIONS[a] || plain(a)).filter(Boolean),
    lang, styledAs: p.styledAs || '', record: recordLines(p.record || []).slice(0, 4), bio: String(p.bioKit || p.bio || '').trim().slice(0, 600), gmNote: p.gmNote || '',
  };
}
/** Note the player's arrival (at creation, and when a successor begins). */
export function recordArrival(state, world, { successor = false, carried = [] } = {}) {
  (state.arrivals ||= []).push({ id: state.player.id, week: Math.max(1, state.week || 1), date: state.date || null, successor, carried, snap: arrivalSnap(state, world) });
  if (state.arrivals.length > 12) state.arrivals.splice(1, state.arrivals.length - 12);   // the first is kept always
  return state.arrivals[state.arrivals.length - 1];
}

/**
 * The Clerk's file for a snapshot: the arrival thread (oath, accreditation, summons or appointment) and the file.
 * @returns {{sworn: boolean, oathTitle: string, oathLine: string, firstDay: string, fileTitle: string, fileLines: string[], role: string}}
 */
export function clerkFile(snap) {
  const s = snap || {}, pos = s.position || 'mp', party = partyLong(s.party);
  const who = `${s.name}${s.age ? `, ${s.age}` : ''}`;
  const where = s.riding ? `${s.riding}${s.prov ? ` (${PROV_NAME[s.prov] || s.prov})` : ''}` : null;
  const home = s.homeTown ? `${s.homeTown}${s.homeProv ? `, ${s.homeProv}` : ''}` : null;
  const job = s.job ? s.job.replace(/\.$/, '') : null;
  let role, fileTitle, head, oathLine, firstDay;
  switch (pos) {
    case 'mp':
      role = `Member for ${s.riding || 'the riding'}`;
      fileTitle = `Member's file: ${s.name}`;
      head = `${who}, Member of Parliament for ${where || 'the riding'}. ${party}. ${s.priorService === 'second' ? 'Second term (first elected 1974)' : s.priorService === 'veteran' ? 'A veteran of three Parliaments or more' : 'First elected 22 May 1979'}.`;
      oathLine = `${s.name} took the oath of allegiance before the Clerk and signed the Test Roll as Member for ${s.riding || 'the riding'}.`;
      firstDay = 'Thank you. I intend to earn it.';
      break;
    case 'media':
      role = `Press Gallery, ${s.outlet || 'the paper'}`;
      fileTitle = `Press accreditation: ${s.name}`;
      head = `${who}, accredited to the Parliamentary Press Gallery for ${s.outlet || 'a daily paper'}.${job ? ` Beat: ${job}.` : ''} A Gallery pass admits the holder to the galleries, the lobbies and the reading room; it carries no party.`;
      oathLine = `The Press Gallery has accredited ${s.name} of ${s.outlet || 'the paper'}. The pass is on a chain; the desk is in the Centre Block, under the eaves.`;
      firstDay = `First day in the Gallery. I have a notebook, a telephone that works most of the time and a deadline at six. Anyone who wants to be quoted knows where to find me.`;
      break;
    case 'senator':
      role = `Senator for ${s.division || 'the province'}`;
      fileTitle = `Senate summons: ${s.name}`;
      head = `${who}, summoned to the Senate for ${s.division || 'the province'}. Sits with the ${party} caucus.${job ? ` Summoned: ${job.toLowerCase()}.` : ''}`;
      oathLine = `${s.name} was introduced in the Senate chamber and took the oath as Senator for ${s.division || 'the province'}.`;
      firstDay = `The Red Chamber is quieter than the other place, and reads every word. I mean to be worth reading.`;
      break;
    case 'staffer':
      role = job ? `on staff: ${job.toLowerCase()}` : 'party staffer';
      fileTitle = `Staff appointment: ${s.name}`;
      head = `${who}, appointed to the ${party} staff${job ? `: ${job.toLowerCase()}` : ''}. A Hill pass, an office with no window and a telephone that rings for someone else.`;
      oathLine = `${s.name} starts work on the ${party} staff this week. The Hill pass is issued by the Clerk's office on the principal's signature.`;
      firstDay = `First day on staff. I have read the clippings, the briefing books and the seating plan. Now the telephone.`;
      break;
    case 'organiser':
      role = job ? `party organiser (${job.toLowerCase()})` : 'party organiser';
      fileTitle = `Organiser's appointment: ${s.name}`;
      head = `${who}, ${party} organiser${job ? `, ${job.toLowerCase()}` : ''}${s.riding ? ` in ${s.riding}` : s.homeProv ? ` in ${s.homeProv}` : ''}. The lists, the halls and the next campaign.`;
      oathLine = `${s.name} starts work as a ${party} organiser this week.`;
      firstDay = `First day on the job. A list of poll captains, a box of index cards and a car that needs tires. We start with the telephone.`;
      break;
    case 'candidate':
      role = s.riding ? `${party} candidate in ${s.riding}` : `${party} candidate, riding to be chosen`;
      fileTitle = `Candidate's file: ${s.name}`;
      head = `${who}, ${s.riding ? `${s.contest === 'nomination' ? 'seeking the' : 'the'} ${party} ${s.contest === 'nomination' ? 'nomination' : 'candidate'} in ${where}` : `${party}, seeking a nomination; the riding is still to be chosen`}. No seat yet: the public galleries are open to every citizen.`;
      oathLine = `${s.name} starts work this week as a ${party} candidate${s.riding ? ` in ${s.riding}` : ''}.`;
      firstDay = `First day as a candidate. Lawn signs ordered, a list of doors, and a speech I will give forty times. Let us begin.`;
      break;
    case 'mla': {
      const P = s.present;
      role = `member of ${P?.legislature || 'the provincial legislature'}`;
      fileTitle = `Member of the legislature: ${s.name}`;
      head = `${who}, member of ${P?.legislature || 'the provincial legislature'}${P?.place ? ` for ${P.place}` : ''}. ${party}.${P?.words ? ` ${P.words}` : ''}`;
      oathLine = `${s.name} starts the federal season this week: still a provincial member${P?.prov ? ` in ${PROV_NAME[P.prov] || P.prov}` : ''}, with an eye on Ottawa.`;
      firstDay = `The province first, Ottawa in view. I have a seat to keep and a party in both capitals to answer to.`;
      break;
    }
    case 'mayor': {
      const P = s.present;
      const city = P?.place || s.homeTown || 'the town';
      role = `mayor of ${city}`;
      fileTitle = `Mayoralty: ${s.name}`;
      head = `${who}, mayor of ${city}${s.homeProv ? `, ${s.homeProv}` : ''}.${P?.words ? ` ${P.words}` : ''} Ottawa's grants and the province's rules come to the same desk.`;
      oathLine = `${s.name}, mayor of ${city}, starts the federal season this week: the town's case, put in Ottawa.`;
      firstDay = `Council Tuesday, Ottawa Thursday. The town's case is simple, and I intend to make it in person.`;
      break;
    }
    case 'lobbyist':
      role = 'government-relations consultant';
      fileTitle = `Client list: ${s.name}`;
      head = `${who}, government-relations consultant, Ottawa.${job ? ` The practice: ${job.toLowerCase()}.` : ''}${s.clients?.length ? ` Clients on file: ${list(s.clients)}.` : ' Clients are listed as they are signed.'} A visitor's pass, renewed by the week.`;
      oathLine = `${s.name} opens the practice this week: an office on Sparks Street, a visitor's pass and a list of people to see.`;
      firstDay = `The office is open. I put the client's case plainly, to the people who decide it, and I keep my word. That is the whole of the trade.`;
      break;
    case 'union':
      role = 'labour leader';
      fileTitle = `Union office: ${s.name}`;
      head = `${who}, labour leader${job ? `, for ${job.toLowerCase()}` : ''}. The members' case, put to Ottawa.`;
      oathLine = `${s.name} starts the federal season this week for the members.`;
      firstDay = `The members sent me to Ottawa with one instruction: come back with something. I mean to.`;
      break;
    case 'business':
      role = 'business leader';
      fileTitle = `Business file: ${s.name}`;
      head = `${who}, business leader${job ? `: ${job.toLowerCase()}` : ''}. A payroll, a board and opinions about Ottawa.`;
      oathLine = `${s.name} starts the federal season this week: the firm's case, and the party's dinners.`;
      firstDay = `A payroll to meet and a government to persuade. I will start with the second.`;
      break;
    default:
      role = POS_ROLE[pos] || 'in public life';
      fileTitle = `File: ${s.name}`;
      head = `${who}, ${role}.`;
      oathLine = `${s.name} starts work this week.`;
      firstDay = 'Let us begin.';
  }
  const lines = [head];
  if (home && pos !== 'mp') lines.push(`Home: ${home}.`);
  if (s.background?.length) lines.push(`Before this: ${list(s.background.map((x) => x.toLowerCase()))}.`);
  if (s.traits?.length) lines.push(`Known as: ${list(s.traits.map((x) => x.toLowerCase()))}.`);
  if (s.lang?.length) lines.push(`Languages: ${list(s.lang)}.`);
  if (s.record?.length) lines.push(`On the record: ${s.record.join('; ')}.`);
  if (s.ambitions?.length && pos !== 'media') lines.push(`Ambitions on file: ${list(s.ambitions.map((x) => x.charAt(0).toLowerCase() + x.slice(1)))}.`);
  if (s.bio) lines.push(s.bio);
  return { sworn: pos === 'mp' || pos === 'senator', oathTitle: pos === 'mp' ? `Sworn in: ${s.name}, ${s.riding || ''}`.replace(/, $/, '') : pos === 'senator' ? `Sworn in: ${s.name}, Senator for ${s.division || 'the province'}` : `Starts work: ${s.name}, ${role}`, oathLine, firstDay, fileTitle, fileLines: lines.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean), role };
}
