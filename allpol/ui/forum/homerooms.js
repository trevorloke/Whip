// A home room for each position outside the House (batch 8): 'Your legislature' for a provincial member, the 'Council
// chamber' for a mayor, 'The union hall', 'The boardroom' for a business leader, 'The firm' for a lobbyist, the 'War
// room' for a staffer and the 'National office' for an organiser. Every thread is written from that position's own
// running files (engine/posfiles.js, through the office view) and what the player did with them; each room is shown
// only to its own position. Pure functions of the game: no browser needed.
import { st, g, extra, weekOfLabel } from '../core.js';

const cap = (t) => String(t || '').charAt(0).toUpperCase() + String(t || '').slice(1);
const money = (n) => `$${Math.round(+n || 0).toLocaleString('en-CA')}`;
const office = () => { try { return g().office(); } catch { return null; } };
const workOf = (prefix) => (st().player.office?.work || []).filter((w) => w.kind === 'work' && String(w.id).startsWith(prefix)).slice(-6).reverse();
const BOT = (id, name, role) => extra(`fic_${id}`, name, role, {});

/** The room per position: its id, the position it belongs to, its names, and the thread builder. */
export function makeHomeRooms({ P }) {
  const wk = () => Math.max(1, st().week);
  /** A thread of the player's own work in this room, newest first, each with its narration. */
  const workThread = (id, title, prefix, by) => {
    const done = workOf(prefix);
    if (!done.length) return null;
    return { id, title, starter: by, week: done[0].week, order: 3, tags: ['Your work'], posts: done.map((w, i) => P('post', st().player.id, w.week, 2, `${String(10 + i).padStart(2, '0')}:00`, [`${w.label}.`, ...String(w.narration || '').split(/\n+/).filter(Boolean).slice(0, 3)], { id: `${id}-${w.week}-${i}` })) };
  };
  const newsThread = (id, title, by) => {
    const o = office();
    const news = o?.fileNews || [];
    if (!news.length) return null;
    return { id, title, starter: by, week: wk(), order: 1, tags: ['This week'], posts: news.map((t, i) => P('system', null, wk(), 0, `0${8 + i}:00`.slice(-5), t, { id: `${id}-n${i}` })) };
  };

  // ---------------------------------------------------------------------------------------------- the legislature
  function legislatureThreads() {
    const f = office()?.files;
    if (!f || f.position !== 'mla') return [];
    const SPK = BOT('provincial_speaker', `Office of the Clerk, ${f.legislature}`, 'Provincial legislature');
    const out = [];
    out.push({ id: 'leg-paper', title: `The order paper: ${cap(f.legislature)}`, starter: SPK, week: wk(), order: 0, tags: ['Order paper'], posts: [
      P('system', null, wk(), 0, '09:00', `Government bills before the house, as they stand this week: ${f.bills.map((b) => `${b.title} (${b.stage})${b.mine ? ', yours' : ''}`).join('; ') || 'none'}.`, { id: 'leg-paper-0' }),
      P('system', null, wk(), 0, '09:05', `The government holds ${f.seats.gov} of ${f.total} seats${f.minority ? ', a minority: it lives from vote to vote' : ''}. You sit on the ${f.side} side.`, { id: 'leg-paper-1' }),
    ] });
    out.push({ id: 'leg-qp', title: `Question Period: ${cap(f.legislature)}`, starter: SPK, week: wk(), order: 1, tags: ['Question Period'], posts: (f.questions || []).length
      ? f.questions.map((q, i) => P('post', st().player.id, q.week || wk(), 2, `14:${String(10 + i * 7).padStart(2, '0')}`, [`On ${q.topic || 'the government\'s record'}${q.how ? ` (${String(q.how).replace(/_/g, ' ')})` : ''}: the question is on the record of the house.`], { id: `leg-qp-${i}` }))
      : [P('system', null, wk(), 2, '14:00', 'Oral questions begin at two o\'clock. You have not yet put one this session; the opposition benches are watching who does.', { id: 'leg-qp-0' })] });
    out.push({ id: 'leg-survival', title: f.minority ? 'Will the government survive the session?' : 'The government\'s majority', starter: SPK, week: wk(), order: 2, tags: [f.minority ? 'Minority' : 'Majority'], posts: [
      P('system', null, wk(), 1, '11:00', f.minority ? `Survival, as the press gallery counts it: ${Math.round(f.survival)} in 100. Below fifteen the government falls and the province goes to the polls.` : 'With a working majority the government\'s business goes through; the questions are where it can be hurt.', { id: 'leg-sv-0' }),
      P('system', null, wk(), 1, '11:05', f.election.lost ? 'You lost your seat at the last election.' : `The next provincial election is due ${f.election.weeksLeft > 0 ? `in ${f.election.weeksLeft} weeks` : 'now'}; your opponent is ${f.election.rival}.`, { id: 'leg-sv-1' }),
    ] });
    return [newsThread('leg-news', 'This week at the legislature', SPK), ...out, workThread('leg-work', 'Your work in the legislature', 'mla_', SPK)].filter(Boolean);
  }
  // ---------------------------------------------------------------------------------------------- the council chamber
  function councilThreads() {
    const f = office()?.files;
    if (!f || f.position !== 'mayor') return [];
    const CL = BOT('city_clerk', `The clerk of ${f.place}`, 'City Hall');
    return [
      newsThread('cou-news', `This week at ${f.place} City Hall`, CL),
      { id: 'cou-agenda', title: `Council agenda: the by-laws before council`, starter: CL, week: wk(), order: 0, tags: ['Agenda'], posts: [P('system', null, wk(), 0, '19:00', `Council meets ${f.nextMeeting <= wk() ? 'this week' : `in the week of ${weekOfLabel(f.nextMeeting).replace(/^Week of /, '')}`}. On the agenda: ${f.agenda.map((b) => `${b.title} (${b.stage})`).join('; ')}.`, { id: 'cou-ag-0' })] },
      { id: 'cou-minutes', title: `Minutes of the council of ${f.place}`, starter: CL, week: wk(), order: 1, tags: ['Minutes'], posts: (f.minutes || []).length ? f.minutes.map((m, i) => P('system', null, m.week || wk(), 1, `2${i % 4}:00`, typeof m === 'string' ? m : m.text, { id: `cou-min-${i}` })) : [P('system', null, wk(), 1, '20:00', 'No minutes yet this term: council has not met under your chair.', { id: 'cou-min-0' })] },
      { id: 'cou-members', title: 'Around the council table', starter: CL, week: wk(), order: 2, tags: ['Council'], posts: [P('system', null, wk(), 1, '18:30', f.council.map((m) => `${m.name} (ward ${m.ward}): ${m.lean}`).join('. ') + '.', { id: 'cou-mem-0' })] },
      { id: 'cou-money', title: `${cap(f.grant.project)}, and the municipal budget`, starter: CL, week: wk(), order: 3, tags: ['Grant', 'Budget'], posts: [
        P('system', null, wk(), 2, '10:00', `The application to Ottawa under ${f.grant.program} for $${f.grant.amount} million: ${f.grant.stageWord}.`, { id: 'cou-g-0' }),
        P('system', null, wk(), 2, '10:10', (f.budget.stage === 'adopted' && f.budget.adoptedYear ? `The ${f.budget.adoptedYear} budget is adopted: a mill rate of ${f.budget.millRate}${f.budget.shortfall ? `, with ${money(f.budget.shortfall)} carried forward` : ''}.` : `The ${f.budget.year} budget: a mill rate of ${f.budget.millRate}, a shortfall of ${money(f.budget.shortfall)}, ${f.budget.stage}.`), { id: 'cou-b-0' }),
      ] },
      workThread('cou-work', 'From the mayor\'s office', 'mayor_', CL),
    ].filter(Boolean);
  }
  // ---------------------------------------------------------------------------------------------- the union hall
  function unionThreads() {
    const f = office()?.files;
    if (!f || f.position !== 'union') return [];
    const SEC = BOT('union_secretary', `${cap(f.union)}: the secretary's office`, 'Union head office');
    const locals = f.locals.map((l, i) => ({ id: `uni-local-${l.no}`, title: `Local ${l.no}, ${l.town}: ${l.employer}`, starter: SEC, week: wk(), order: 1 + i, tags: [cap(l.status)], posts: [
      P('system', null, wk(), 1, '19:30', `${l.members.toLocaleString('en-CA')} members at ${l.employer} in ${l.town}. The contract expires in the week of ${weekOfLabel(l.expires).replace(/^Week of /, '')}. ${l.status === 'settled' ? 'Settled.' : `The company offers ${l.offer} per cent; the members ask ${l.ask}.`}`, { id: `uni-l${l.no}-0` }),
      ...(l.vote ? [P('system', null, l.vote.week || wk(), 2, '22:00', `The strike vote: ${l.vote.yes} per cent yes${l.vote.yes >= 50 ? ', a mandate' : ', no mandate'}.`, { id: `uni-l${l.no}-v` })] : []),
      ...(l.settled ? [P('system', null, l.settled.week || wk(), 3, '16:00', `Settled at ${l.settled.at} per cent, against an ask of ${l.settled.ask}.`, { id: `uni-l${l.no}-s` })] : []),
    ] }));
    return [
      newsThread('uni-news', 'At the union hall this week', SEC),
      ...locals,
      { id: 'uni-fund', title: 'The strike fund and the CLC convention', starter: SEC, week: wk(), order: 9, tags: ['Treasury'], posts: [P('system', null, wk(), 1, '10:00', `The strike fund stands at ${money(f.strikeFund)}. The Canadian Labour Congress meets in convention in the week of ${weekOfLabel(f.clc.week).replace(/^Week of /, '')}.`, { id: 'uni-fund-0' })] },
      workThread('uni-work', 'From the president\'s office', 'union_', SEC),
    ].filter(Boolean);
  }
  // ---------------------------------------------------------------------------------------------- the boardroom
  function boardroomThreads() {
    const f = office()?.files;
    if (!f || f.position !== 'business') return [];
    const c = f.company;
    const SEC = BOT('corporate_secretary', `${c.name}: the corporate secretary`, 'Head office');
    return [
      newsThread('brd-news', 'This week at head office', SEC),
      { id: 'brd-board', title: `The board of ${c.name}`, starter: SEC, week: wk(), order: 0, tags: ['Board'], posts: [P('system', null, wk(), 1, '08:30', `${c.employees.toLocaleString('en-CA')} employees and a payroll of ${money(c.payroll)} a year. The board's mood: ${c.mood >= 60 ? 'content' : c.mood >= 40 ? 'watchful' : 'restless'}. ${(c.board || []).map((d) => (typeof d === 'string' ? d : d.name)).join(', ')} sit with you.`, { id: 'brd-b-0' })] },
      { id: 'brd-dinner', title: `The ${f.fundraising.party} dinner: tables sold`, starter: SEC, week: wk(), order: 1, tags: ['Fundraising'], posts: [P('system', null, wk(), 2, '11:00', `${f.fundraising.sold} of ${f.fundraising.target} tables sold for the dinner in the week of ${weekOfLabel(f.fundraising.dinnerWeek).replace(/^Week of /, '')}.`, { id: 'brd-d-0' })] },
      { id: 'brd-trade', title: `The trade file: ${f.trade.title}`, starter: SEC, week: wk(), order: 2, tags: ['Ottawa'], posts: [P('system', null, wk(), 2, '15:00', `Where it stands in Ottawa: ${f.trade.stageWord}.`, { id: 'brd-t-0' })] },
      workThread('brd-work', 'From the president\'s office', 'biz_', SEC),
    ].filter(Boolean);
  }
  // ---------------------------------------------------------------------------------------------- the firm
  function firmThreads() {
    const o = office();
    const book = o?.lobby?.book;
    if (!book) return [];
    const AS = BOT('firm_associate', 'The firm: the associates', 'Government relations');
    const clients = (book.clients || []).map((c, i) => ({ id: `firm-${c.id}`, title: `${cap(c.name)}: ${c.want}`, starter: AS, week: wk(), order: i, tags: [`${c.weeksLeft} weeks left`], posts: [
      P('system', null, wk(), 1, '09:00', `The retainer: ${money(c.fee)}. The file: ${c.progress} of ${c.need}. ${c.weeksLeft} weeks to deliver.`, { id: `firm-${c.id}-0` }),
      ...c.log.map((l, j) => P('system', null, l.week || wk(), 2, `1${j}:00`, `${l.name}: ${l.outcome}.`, { id: `firm-${c.id}-l${j}` })),
    ] }));
    const past = (book.past || []).length ? [{ id: 'firm-past', title: 'Files closed', starter: AS, week: wk(), order: 9, tags: ['Archive'], posts: [P('system', null, wk(), 1, '17:00', book.past.map((c) => `${cap(c.name)} (${c.status}): ${c.want}`).join('. ') + '.', { id: 'firm-past-0' })] }] : [];
    return [...clients, ...past, workThread('firm-work', 'From the partners\' room', 'lob_', AS)].filter(Boolean);
  }
  // ---------------------------------------------------------------------------------------------- the war room
  function warRoomThreads() {
    const f = office()?.files;
    if (!f || f.position !== 'staffer') return [];
    const pr = f.principal;
    const CH = BOT('war_room', 'The war room', f.work?.employer || 'The office');
    return [
      newsThread('war-news', 'This morning in the war room', CH),
      { id: 'war-principal', title: `${pr?.name || 'The principal'}${pr?.title ? `, ${pr.title}` : ''}: where you stand`, starter: CH, week: wk(), order: 0, tags: ['Principal'], posts: [P('system', null, wk(), 0, '07:30', `${pr?.name || 'Your principal'} rates your work at ${Math.round(pr?.regard ?? 0)}. Question Period books written: ${f.qpBooks}. Stories leaked or killed: ${f.leaks}.`, { id: 'war-p-0' })] },
      workThread('war-work', 'The briefing notes', 'staff_', CH),
    ].filter(Boolean);
  }
  // ---------------------------------------------------------------------------------------------- the national office
  function nationalOfficeThreads() {
    const f = office()?.files;
    if (!f || f.position !== 'organiser') return [];
    const ND = BOT('national_office', 'The national office', f.principal?.name ? `${f.principal.name}, ${f.principal.title || 'national director'}` : 'Party organisation');
    return [
      newsThread('nat-news', 'From the national office this week', ND),
      { id: 'nat-numbers', title: 'The organisation in numbers', starter: ND, week: wk(), order: 0, tags: ['Members'], posts: [P('system', null, wk(), 0, '09:00', `${f.signed} new members signed of ${f.target}. ${f.captains} poll captains trained. ${f.delegates} convention delegates delivered.`, { id: 'nat-n-0' })] },
      { id: 'nat-noms', title: 'Nominations: the ridings and who runs', starter: ND, week: wk(), order: 1, tags: ['Nominations'], posts: [P('system', null, wk(), 1, '10:00', (f.nominations || []).length ? f.nominations.map((n) => `${n.riding}: ${n.who || 'no candidate yet'} (${n.status})`).join('. ') + '.' : 'No nomination is open this month.', { id: 'nat-nom-0' })] },
      workThread('nat-work', 'From the field', 'org_', ND),
    ].filter(Boolean);
  }
  return { legislatureThreads, councilThreads, unionThreads, boardroomThreads, firmThreads, warRoomThreads, nationalOfficeThreads };
}

/** Which home room belongs to which position (the board id is the key). */
export const HOME_ROOMS = Object.freeze({ legislature: 'mla', council: 'mayor', unionhall: 'union', boardroom: 'business', firm: 'lobbyist', warroom: 'staffer', natoffice: 'organiser' });
