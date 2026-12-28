// The standing rooms of the forum, written from the game as it stands (owner feedback 7 Dec: the old template threads
// were thin and assumed the House of June 1979). Bills, committees, the Senate, the regional caucus, the caucus
// committees, party headquarters, the grassroots forum, the ministries, by-elections, the lobbies, the world desk,
// the Prime Minister's Office, cabinet and the department: each thread is built from who governs now, who holds which
// office, the seat count, the polls, the economy, the votes held and pending, the by-elections and races under way
// and the candidates by name. Cosmetic like the rest of the forum: nothing here moves a number.
import { st, W, g, rng, who, extra, weekOfLabel } from '../core.js';
import { sceneFacts, lowerKeep, partyTag, seatsWord, aOrAn } from '../bridge.js';
import * as C from './chatter.js';

const FULL = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit' };
const PLURAL = { PC: 'Conservatives', LIB: 'Liberals', NDP: 'New Democrats', SC: 'Créditistes' };
const nm = (id) => who(id)?.name || null;
const sn = (id) => String(nm(id) || '').split(' ').slice(-1)[0] || null;
const num = (n) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] ?? String(n);
const pct = (x) => `${Math.round(x)} per cent`;
const CLERK = () => extra('fic_office_of_the_clerk', 'Office of the Clerk', 'House of Commons', {});
const HQ = () => { const pa = st().player.party; const [n, r] = C.PARTY_HQ[pa] || C.PARTY_HQ.PC; return extra(`fic_${String(pa).toLowerCase()}_headquarters`, n, r, { party: pa }); };
const PMO_STAFF = () => extra('fic_pmo_principal_secretary', 'Principal Secretary', "Prime Minister's Office", { party: st().government?.party || 'PC' });
const CLERK_PC = () => extra('fic_clerk_privy_council', 'Clerk of the Privy Council', 'Privy Council Office', {});
const WIRE = () => extra('fic_wire_service', 'The Canadian Press', 'Wire', {});

/** The game as it stands, for the rooms: one read of the state per render of a board. */
export function standing(week = null) {
  const s = st(), w = W();
  // a past week reads the House as it stood that week (the snapshot kept at the wrap)
  const snap = week != null && week < s.week ? s.press?.snap?.[week] : null;
  if (snap) { const now = standing(); return { ...now, gov: snap.gov, opp: snap.opp, third: snap.third || [], seats: snap.seats || now.seats, pm: snap.pm || now.pm, pmName: nm(snap.pm) || now.pmName, inGov: s.player.party === snap.gov, polls: snap.regions?.length ? { ...(now.polls || {}), regions: snap.regions } : now.polls }; }
  let F = {};
  try { F = sceneFacts(s, w); } catch { F = {}; }
  const gov = s.government?.party || 'PC';
  const O = C.officers(), L = C.leaders();
  const opp = O.opposition || Object.keys(s.parties || {}).filter((k) => k !== gov && k !== 'OTH').sort((a, b) => (s.parties[b].seats || 0) - (s.parties[a].seats || 0))[0] || null;
  const seats = Object.fromEntries(Object.entries(s.parties || {}).filter(([k]) => k !== 'OTH' || (s.parties[k].seats || 0)).map(([k, x]) => [k, x.seats || 0]));
  const third = Object.keys(seats).filter((k) => k !== gov && k !== opp && k !== 'OTH' && seats[k] > 0).sort((a, b) => seats[b] - seats[a]);
  let polls = null;
  try { polls = g().view('polls'); } catch { polls = null; }
  const byes = Object.entries(s.house?.byElections || {}).map(([rid, b]) => ({ rid, name: w.ridingById[rid]?.name || rid, prov: w.ridingById[rid]?.prov, ...b }));
  const reports = (s.elections || []).filter((e) => e.kind === 'by');
  const general = (s.elections || []).filter((e) => e.kind === 'general').slice(-1)[0] || null;
  const campaign = s.flags?.campaign && s.electionDue ? { weeksLeft: Math.max(0, s.electionDue.week - s.week) } : null;
  const races = (s.races || []).filter((r) => r.status === 'open');
  const pm = s.government?.pm || L[gov] || null;
  const tally = Object.entries(seats).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ');
  return { ...F, s, w, gov, opp, third, seats, tally, O, L, pm, pmName: nm(pm) || 'the Prime Minister', polls, byes, reports, general, campaign, races, divisions: (s.house?.divisions || []).slice(-8), pending: s.house?.pendingVotes || [], mine: s.player.party, inGov: s.player.party === gov };
}
const figure = (S, r) => r.pick([`inflation at ${S.pi} per cent`, `a bank rate of ${S.bank} per cent`, `unemployment at ${S.u} per cent`, ...(S.poll ? [`${aOrAn(S.poll.pollster)} ${S.poll.pollster} that has the government at ${S.poll.gov}`] : []), S.minority ? `a government ${num(S.short)} ${S.short === 1 ? 'vote' : 'votes'} short of a majority` : `a majority of ${num(S.govSeats - S.majority + 1)}`]);
const econFigure = (S, r) => r.pick([`inflation at ${S.pi} per cent`, `a bank rate of ${S.bank} per cent`, `unemployment at ${S.u} per cent`]);
const critic = (S, party, k = 0) => { const l = S.L[party]; const pool = C.mpsOf(party).filter((id) => id !== l); return pool.length ? pool[(k * 7 + 3) % pool.length] : l; };

/** makeRooms({P, weeksBack, sittingWeeks, regionalName, myWhip}) → the thread builders, each (c) → ThreadDef[]. */
export function makeRooms({ P, weeksBack, sittingWeeks, regionalName }) {
  // ---------------------------------------------------------------------------------------------- bills
  function billThreads(c) {
    const S = standing();
    let B = null;
    try { B = g().view('bills'); } catch { B = null; }
    const bills = B ? [...B.active, ...B.recent] : [];
    if (!bills.length) {
      const sat = sittingWeeks(30);
      return [{ id: 'bill-order-paper', title: sat.length ? 'The Order Paper: no government bill yet' : 'The Order Paper is empty until the House meets', starter: CLERK(), week: Math.max(1, sat[0] || 1), posts: [P('system', null, Math.max(1, sat[0] || 1), 0, '09:00', sat.length ? `No government bill stands on the Order Paper. The ${FULL[S.gov] || S.gov} government of ${S.pmName} has ${S.govSeats} of ${seatsWord(S.total)}${S.minority ? `, ${num(S.short)} short of a majority: every bill it brings in will need votes from across the floor` : ''}.` : `No bill can be introduced until Parliament opens. The ${FULL[S.gov] || S.gov} government of ${S.pmName} will set out its programme in the Speech from the Throne; with ${S.govSeats} of ${seatsWord(S.total)}${S.minority ? `, ${num(S.short)} short of a majority, every bill will need votes from across the floor` : ' it can pass what it likes'}.`, { id: 'bill-op-1' })] }];
    }
    // the game's own Order Paper (legislation.js): each bill with its number, its stages as they went, the division
    // lists and where it stands; the debate from the minister and the critics of each party
    return bills.slice(0, 8).map((b, k) => {
      const issue = b.issue ? (W().issues || []).find((i) => i.id === b.issue) : null;
      const minister = b.minister?.id || C.ministerOnIssue(issue || { file: b.file });
      const oc = critic(S, S.opp, k), tc = S.third[0] ? critic(S, S.third[0], k) : null;
      const st = Object.fromEntries(b.stages.map((x) => [x.stage, x]));
      const intro = st.first?.week ?? b.noticed ?? c.week;
      const r = rng('bill', b.id, b.parl, c.week);
      const backs = (party) => b.support === 'all' || (Array.isArray(b.support) && b.support.includes(party));
      const stance = (party, k2) => backs(party)
        ? [`My party supports the principle of ${b.title}, and will say so at second reading. We will want to see it improved in committee.`, `We will vote for this bill. It is overdue, and the minister knows we would have brought in something like it ourselves.`][k2 % 2]
        : [`${issue ? `${C.partyLine(issue, party) || ''} ` : ''}The ${FULL[party] || party} members will vote against this bill at second reading.`, `The minister asks the House to take this bill on trust with ${figure(S, r)}. We will not.`][k2 % 2];
      const posts = [P('post', minister, intro, 1, '15:00', [`Mr. Speaker, I have the honour to move that Bill ${b.id}, ${b.title}, be now read a first time and printed. ${issue ? C.partyLine(issue, S.gov) || '' : 'The bill is a measure of the kind every session needs, and the government asks for its early passage.'}`.trim()], { id: `bill-${b.id}-m` })];
      const debate = st.second?.week ?? (b.at === 'second' && b.next?.week ? Math.min(c.week, b.next.week) : null);
      if (debate) {
        posts.push(P('post', oc, debate, 1, '16:00', [stance(S.opp, k)], { id: `bill-${b.id}-o` }));
        if (tc) posts.push(P('post', tc, debate, 2, '16:40', [`${stance(S.third[0], k + 1)}${S.minority && !backs(S.third[0]) ? ` And the minister should remember the arithmetic: ${seatsWord(S.govSeats)} do not pass a bill in a House of ${S.total}.` : ''}`], { id: `bill-${b.id}-t` }));
      }
      for (const x of b.stages.filter((y) => y.week != null && y.stage !== 'first')) {
        const div = x.yeas != null ? ` The House divided: yeas ${x.yeas}, nays ${x.nays}. ${x.lost ? 'Negatived: the bill is dead.' : 'Carried.'}` : '';
        const what = x.stage === 'second' ? `Second reading.${div}${x.lost ? '' : ` Referred to ${b.committee}.`}`
          : x.stage === 'committee' ? `Reported from ${b.committee}${r.chance(0.5) ? ' with amendments' : ' without amendment'}.`
            : x.stage === 'report' ? 'Report stage concluded; the bill as amended concurred in.'
              : x.stage === 'third' ? `Third reading.${div}${x.lost ? '' : ' The bill goes to the Senate.'}`
                : x.stage === 'senate' ? 'Passed by the Senate without amendment.' : 'Royal Assent.';
        posts.push(P('system', null, x.week, 3, '17:45', what, { id: `bill-${b.id}-${x.stage}` }));
      }
      const label = b.status === 'law' ? 'Royal Assent' : b.status === 'defeated' ? 'Defeated' : b.status === 'died' ? 'Died on the Order Paper' : b.status === 'notice' ? 'First reading' : String(b.atWords || '').replace(/^\w/, (m) => m.toUpperCase());
      const now = b.status === 'law' ? 'It is law.' : b.status === 'defeated' ? 'The House defeated it; it cannot come back this Parliament.' : b.status === 'died' ? 'Parliament was dissolved: the bill died on the Order Paper, and its fate is the next House\'s to decide.'
        : b.held ? `It waits for ${b.atWords}: the government has not called it, because on party lines it would lose.${S.minority ? ` The ${PLURAL[S.third[0]] || 'smaller parties'} hold the key.` : ''}`
          : b.next?.onPaper ? `${label}${b.next.dateLabel ? ` is on the Order Paper for ${b.next.dateLabel}` : ' is on the Order Paper this week'}.`
            : b.at === 'committee' ? `Before ${b.committee}; ${nm(minister) || 'the minister'} appears as a witness.` : b.at === 'senate' ? 'Before the Senate.' : `Waiting for ${b.atWords}.`;
      posts.push(P('system', null, c.week, 0, '09:00', `Stage: ${label}. ${now} (Bill numbers and stages are this game's own Order Paper, not the historical one.)`, { id: `bill-${b.id}-s` }));
      const last = Math.max(intro, ...b.stages.map((x) => x.week || 0));
      return { id: `bill-${b.parl}-${b.id}`, title: `Bill ${b.id}: ${String(b.title).replace(/^the /, 'The ')}`, starter: who(minister), week: Math.min(c.week, last), stage: label, tags: ['Government bill', ...(b.held ? ['Held'] : [])], posts };
    });
  }
  // ---------------------------------------------------------------------------------------------- committees
  function committeeThreads(c) {
    const S = standing();
    const list = [['agri', 'Agriculture', 'Agriculture'], ['fin', 'Finance, Trade and Economic Affairs', 'Finance'], ['trans', 'Transport and Communications', 'Transport|Communications'], ['ext', 'External Affairs and National Defence', 'External Affairs|Defence'], ['just', 'Justice and Legal Affairs', 'Justice'], ['fish', 'Fisheries and Forestry', 'Fisheries']];
    const mine = c.p.house?.committee;
    const sat = sittingWeeks(4);
    return list.map(([id, name, word], i) => {
      const isMine = !!mine && String(mine).toLowerCase().includes(id);
      const wk = sat[i % Math.max(1, sat.length)] || Math.max(1, c.week);
      const r = rng('com', id, wk);
      const minister = C.ministerFor(word);
      const chair = C.mpsOf(S.gov)[(i * 11 + 5) % Math.max(1, C.mpsOf(S.gov).length)] || null;
      const asker = critic(S, S.opp, i + 2), asker2 = S.third[0] ? critic(S, S.third[0], i) : null;
      const posts = !sat.length
        ? [P('system', null, Math.max(1, c.week), 1, '09:30', `The committee is struck when the House meets. Its ${num(Object.keys(S.seats).filter((k) => S.seats[k] > 0).length)} parties will share the seats in proportion: ${S.tally}.`, { id: `com-${id}-0` })]
        : [
          P('post', chair, wk, 1, '09:35', [`Order. The Standing Committee on ${name} resumes consideration of the estimates. ${minister ? `We have with us ${nm(minister)}, the ${C.ministerTitle(minister) || 'minister'}, and officials.` : 'Officials of the department are at the table.'}`], { id: `com-${id}-c` }),
          P('post', asker, wk, 1, '10:15', [[`With ${figure(S, r)}, can the ${minister ? 'minister' : 'officials'} tell the committee what this program will cost next year, and who will pay for it?`, `The estimates were written before ${econFigure(S, r)}. Which of these figures does the department still believe?`, `I have asked this three times. I will ask it a fourth: how many jobs, in which ridings, and by what date?`, `The ${minister ? 'minister' : 'department'} spent last year's vote by February. With ${econFigure(S, r)}, why should the committee believe this year's will last?`][(i + wk) % 4]], { id: `com-${id}-q` }),
          ...(minister ? [P('post', minister, wk, 1, '10:22', [['The honourable member will find the answer on page forty of the estimates, and I will be glad to read it to the committee.', 'I will undertake to provide the committee with that figure in writing, and before the House rises.', 'The honourable member asks a fair question and the fair answer is that it depends on what the provinces agree to.', 'The figure the honourable member wants is in the supplementary estimates, which the committee will have next week.', 'My officials are here and will give the committee the breakdown by province before we rise today.', 'I would rather tell the committee I do not know than guess, and I do not know. The department will write to the clerk.', 'That decision has not been taken, and when it is the committee will hear it from me and not from a newspaper.'][(i * 3 + c.week) % 7]], { id: `com-${id}-a` })] : []),
          ...(asker2 ? [P('post', asker2, wk, 1, '10:40', [[`${S.minority ? 'In a minority Parliament this committee can amend what it likes. ' : ''}My party's amendment is on the table, and I would ask the government members to read it before they vote it down.`, `I have three witnesses the government side has declined to call. ${S.minority ? 'The opposition has the votes on this committee to call them, and will.' : 'I will read their briefs into the record instead.'}`, 'The minister has answered every question but the one about cost. I will put it again when the officials are at the table.', `We will support the vote on the estimates if the department can show where the money went last year. ${S.minority ? 'Otherwise the government can count for itself.' : ''}`, 'I move that the committee travel. These decisions are felt a long way from this room, and we should hear from the people who feel them.', 'My party asks only that the clause be stood until the provinces have been heard. That is not obstruction; it is how a federation works.'][(i * 5 + c.week) % 6]], { id: `com-${id}-t` })] : []),
          ...(isMine ? [P('system', null, c.week, 1, '09:00', 'You sit on this committee. Committee work is planned in My Office, and what you do there is seen by the minister and by the Gallery.', { id: `com-${id}-me` })] : []),
        ];
      return { id: `com-${id}`, title: `Standing Committee on ${name}`, starter: who(chair) || CLERK(), week: wk, tags: isMine ? ['Your committee'] : [], posts };
    });
  }
  // ---------------------------------------------------------------------------------------------- the Senate
  function senateThreads(c) {
    const S = standing();
    const known = Object.values(c.s.generated || {}).filter((x) => x.notable === 'senator');
    if (!sittingWeeks(3).length) return [{ id: 'sen-adjourned', title: 'The Senate stands adjourned until Parliament meets', starter: CLERK(), week: Math.max(1, c.week), posts: [P('system', null, Math.max(1, c.week), 1, '14:00', `The Red Chamber is dark until the session opens. When it does, the ${FULL[S.gov] || S.gov} government of ${S.pmName} will ${S.gov === 'LIB' ? 'have its majority here' : 'face a Liberal majority here, appointed over many years'}; its committees will take up whatever the Commons sends, and lobbyists are already asking who will sit on them.`, { id: 'sen-adj-0' })] }];
    return sittingWeeks(3).map((wk, i) => {
      const r = rng('sen', wk);
      const live = C.liveIssues(wk).slice().sort((a, b) => (a.id < b.id ? -1 : 1));
      const iss = live[wk % Math.max(1, live.length)];
      const sen = known.length ? known[(wk + i) % known.length] : null;
      const leader = S.w.npcs && Object.values(S.w.ministry || []).find((m) => m.house === 'Senate' && S.gov === 'PC' && who(m.npcId))?.npcId;
      return { id: `sen-w${wk}`, title: `The Senate takes up ${iss ? lowerKeep(C.issueLabel(iss)) : 'supply'}: ${weekOfLabel(wk).replace(/^Week of /, '')}`, starter: CLERK(), week: wk, posts: [
        P('system', null, wk, 1, '14:00', `${['The Senate met at two o\'clock.', 'The Senate sat for three hours on Tuesday and two on Wednesday.', 'Honourable senators met after prayers and went at once to Orders of the Day.'][wk % 3]} ${S.gov === 'LIB' ? ['The government has its majority here, as it has had for a generation.', 'The government side had the numbers and did not need to count them.', 'Nothing the Commons sent was in any danger.'][wk % 3] : [`The ${FULL[S.gov] || S.gov} government is in a minority in this chamber, where the Liberal majority was appointed over many years.`, 'The Liberal majority let the government\'s business through, slowly, and made sure the delay was noticed.', `The government leader counted ${FULL[S.gov] || S.gov} heads and found, as always, too few.`][wk % 3]}`, { id: `sen-${wk}-s` }),
        ...(sen ? [P('post', extra(sen.id, sen.name, sen.roleLabel || 'Senator', { party: sen.party }), wk, 1, '14:20', [`Honourable senators, on ${iss ? lowerKeep(C.issueLabel(iss)) : 'the supply bill'}: this chamber does not defeat the Commons, but it may ask the Commons to think again, and with ${figure(S, r)} I intend to ask.`], { id: `sen-${wk}-a` })] : []),
        ...(leader ? [P('post', leader, wk, 1, '14:35', ['The government will take the honourable senator\'s question as notice, with the courtesy this chamber deserves and as much information as I am able to give.'], { id: `sen-${wk}-l` })] : []),
        P('system', null, wk, 2, '16:00', `The committee on ${r.pick(['Banking, Trade and Commerce', 'Legal and Constitutional Affairs', 'National Finance', 'Agriculture'])} will hear witnesses next week. ${c.p.position === 'senator' ? 'You may speak in this thread.' : 'Lobbyists have already asked for the witness list.'}`, { id: `sen-${wk}-c` }),
      ] };
    });
  }
  // ---------------------------------------------------------------------------------------------- regional caucus
  function regionalThreads(c) {
    const S = standing();
    const dw = c.p.people.deputy_whip;
    const mates = C.mpsOf(c.p.party).filter((id) => (c.w.ridingById[c.w.npcs[id]?.ridingId || c.s.generated?.[id]?.ridingId]?.prov || c.w.npcs[id]?.prov) === c.prov);
    return weeksBack(3).map((wk, k) => {
      // that week's regional poll: a past week quotes the numbers it had then (the snapshot kept at the wrap)
      const reg = standing(wk).polls?.regions?.find((x) => x.region === c.region) || null;
      const r = rng('reg', wk);
      const iss = C.liveIssues(wk).slice().sort((a, b) => (a.id < b.id ? -1 : 1));
      const top = iss[(wk + 2) % Math.max(1, iss.length)];
      const lead = dw || mates[0] || S.L[S.mine];
      const mineShare = reg?.shares?.[S.mine];
      return { id: `reg-w${wk}`, title: `${regionalName()}: ${top ? lowerKeep(C.issueLabel(top)) : 'the week'} and the numbers at home`, starter: who(lead), week: wk, tags: ['Private'], posts: [
        P('post', lead, wk, 2, '08:00', [`Breakfast in the Parliamentary Restaurant before caucus. ${reg ? `The regional numbers: we are at ${mineShare ?? '?'} in ${c.region}${reg.leader === S.mine ? ', and first' : `, and the ${PLURAL[reg.leader] || reg.leader} lead`}.` : 'Bring your riding numbers.'} ${mates.length ? `There are ${num(mates.length + (c.mp ? 1 : 0))} of us from the province; I want every one in the room.` : ''}`], { id: `reg-${wk}-0` }),
        ...r.shuffle(mates).slice(0, 2).map((id, i) => P('post', id, wk, 2, `08:${String(10 + i * 7).padStart(2, '0')}`, [i === 0 && top ? [`In my riding the only question is ${lowerKeep(C.issueLabel(top))}. ${C.firstSentence(C.partyLine(top, S.mine) || '') || 'We need a line we can say on a doorstep.'}`, `I had forty people in a church hall on Friday, and thirty of them asked about ${lowerKeep(C.issueLabel(top))}. I told them what we say in Ottawa; I am not sure I convinced the other ten.`, `On ${lowerKeep(C.issueLabel(top))}: the province is ahead of us, the papers are ahead of the province, and I would like not to learn our position from the ${c.prov === 'QC' ? 'Gazette' : 'Globe'}.`][wk % 3] : C.caucusLine(id, wk, i + 5)], { id: `reg-${wk}-${i + 1}` })),
        ...(S.campaign ? [P('post', lead, wk, 3, '08:30', [`Polling day is ${num(S.campaign.weeksLeft)} week${S.campaign.weeksLeft === 1 ? '' : 's'} off. Nobody from this province is in Ottawa after Thursday.`], { id: `reg-${wk}-c` })] : []),
      ] };
    });
  }
  // ---------------------------------------------------------------------------------------------- caucus committees
  function caucusCommitteeThreads(c) {
    const S = standing();
    const list = [['Energy', 'Energy', ['oil_pricing', 'petro_can', 'gas_tax']], ['Economic development', 'Finance', ['inflation_rates', 'unemployment', 'mortgage_deductibility']], ['Social policy', 'Health', ['boat_people', 'unemployment']], ['Justice and legal affairs', 'Justice', ['freedom_of_information', 'referendum']]];
    const live = C.liveIssues(c.week);
    return list.map(([name, word, ids], i) => {
      const wk = Math.max(1, c.week - i);
      const mps = C.mpsOf(c.p.party);
      const chair = mps[(i * 13 + 2) % Math.max(1, mps.length)] || S.L[S.mine];
      const iss = live.find((x) => ids.includes(x.id)) || live[i % Math.max(1, live.length)];
      const minister = S.inGov ? C.ministerFor(word) : null;
      return { id: `ccm-${i}`, title: `Caucus committee on ${lowerKeep(name)}: ${iss ? lowerKeep(C.issueLabel(iss)) : 'the estimates'}`, starter: who(chair), week: wk, tags: ['Private'], posts: [
        P('post', chair, wk, 1, '17:30', [`The committee meets Tuesday at 17:30 in the West Block. On the table: ${iss ? lowerKeep(C.issueLabel(iss)) : 'the estimates'}. ${minister ? `${nm(minister)} will attend for the first half hour, with staff.` : `Our critic will report on what the ${S.gov === S.mine ? 'department' : 'government'} is planning.`} Submissions by noon Monday.`], { id: `ccm-${i}-0` }),
        ...(iss ? [P('post', mps[(i * 5 + 9) % Math.max(1, mps.length)] || chair, wk, 2, '09:10', [`For the record before Tuesday: ${C.firstSentence(C.partyLine(iss, S.mine) || 'we have a position and we should use it.')} What we do not have is an answer for the member who is asked what it costs. With ${figure(S, rng('ccm', i, wk))}, we will be asked.`], { id: `ccm-${i}-1` })] : []),
      ] };
    });
  }
  // ---------------------------------------------------------------------------------------------- headquarters
  function hqThreads(c) {
    const S = standing();
    const me = S.mine, mySeats = S.seats[me] || 0;
    const nat = S.polls?.national?.find((x) => x.party === me);
    const hqName = (C.PARTY_HQ[me] || C.PARTY_HQ.PC)[0];
    const leader = S.L[me];
    const out = [];
    if (S.campaign) out.push({ id: `hq-campaign-${c.s.electionDue?.week}`, title: `The campaign: ${num(S.campaign.weeksLeft)} week${S.campaign.weeksLeft === 1 ? '' : 's'} to polling day`, starter: HQ(), week: c.week, sticky: true, tags: ['Sticky'], posts: [
      P('post', HQ(), c.week, 1, '08:00', [`To every candidate and campaign manager. We hold ${seatsWord(mySeats)}${nat ? ` and the last numbers have us at ${nat.pct}` : ''}. Sign orders close Friday; canvass kits and the leader's itinerary go out by bus parcel. ${leader ? `${nm(leader)} will be in ${rng('hq-tour', c.week).pick(['southwestern Ontario', 'the Lower Mainland', 'the Saguenay', 'Cape Breton', 'the Prairies'])} this week.` : 'The party has no leader on the road this week.'}`], { id: 'hq-c-0' }),
      P('post', extra('gen_hq_agent', rng('hq-ag', c.week).pick(['Gord Halvorsen', 'Pat Fennell', 'Lise Boucher']), 'Official agent'), c.week, 2, '20:10', ['A reminder from one who has signed the returns: every dollar is receipted, every sign is paid for before it goes up, and nobody but the agent spends money. The Election Expenses Act is not a suggestion.'], { id: 'hq-c-1' }),
    ] });
    for (const b of S.byes.filter((x) => x.status === 'called')) {
      const cs = (() => { try { return g().candidates([b.rid]); } catch { return []; } })();
      const ours = cs.find((x) => x.party === me);
      out.push({ id: `hq-by-${b.rid}`, title: `By-election in ${b.name}: volunteers wanted`, starter: HQ(), week: b.calledWeek || c.week, tags: ['Breaking'], posts: [
        P('post', HQ(), b.calledWeek || c.week, 1, '10:00', [`${b.name} votes ${weekOfLabel(b.pollingWeek).replace(/^Week of /, 'the week of ')}. ${ours ? `Our candidate is ${ours.name}${ours.runs?.length ? ', who has carried the colours there before' : ', a first-time candidate'}.` : 'The nomination meeting is being called.'} Every member who can give a weekend should give it; billets are arranged through this office.`], { id: `hq-by-${b.rid}-0` }),
      ] });
    }
    for (const rc of S.races.filter((x) => x.party === me)) out.push({ id: `hq-race-${rc.id}`, title: `The leadership: rules, delegates and the convention`, starter: HQ(), week: rc.openedWeek || c.week, tags: ['Sticky'], sticky: true, posts: [
      P('post', HQ(), rc.openedWeek || c.week, 1, '09:00', [`The national executive has set the rules. Each riding association elects its delegates at a meeting open to members in good standing; ${num((rc.candidates || []).length)} candidates have filed papers${(rc.candidates || []).length ? `: ${rc.candidates.slice(0, 4).map((x) => nm(x.id)).filter(Boolean).join(', ')}` : ''}. Headquarters is neutral, and will be seen to be.`], { id: `hq-race-${rc.id}-0` }),
    ] });
    const wk = Math.max(1, c.week - 1);
    const r = rng('hq', wk);
    out.push({ id: `hq-fund-${Math.floor(c.week / 8)}`, title: `${hqName}: where the money stands`, starter: HQ(), week: wk, posts: [
      P('post', HQ(), wk, 1, '10:00', [`${S.inGov ? 'Being in government fills a dinner' : 'Opposition is the season for small cheques'}. Every riding is asked for one fundraising event this quarter; with ${figure(S, r)} the fifty-dollar ticket is harder to sell than it was, and the tax credit is our best argument. ${mySeats ? `Associations in the ${mySeats} ridings we hold are asked to twin with one we do not.` : 'We hold no seats, so every dollar is a seed.'}`], { id: `hq-f-${wk}-0` }),
      P('post', extra('gen_hq_member', r.pick(['Gord Halvorsen', 'Pat Fennell', 'Lise Boucher', 'Hector MacRae']), 'Riding association secretary'), wk, 3, '20:10', [`${nat ? `At ${nat.pct} in the polls ${nat.change > 0.5 ? 'the calls are easier this month' : nat.change < -0.5 ? 'I am being asked what is wrong in Ottawa before I can ask for a cheque' : 'the regulars give and nobody new does'}.` : 'The regulars give and nobody new does.'} ${C.memberPost('hq', wk, 1)}`], { id: `hq-f-${wk}-1` }),
    ] });
    return out;
  }
  // ---------------------------------------------------------------------------------------------- grassroots
  function partyForumThreads(c) {
    const S = standing();
    const me = S.mine, leader = S.L[me];
    const nat = S.polls?.national?.find((x) => x.party === me);
    const names = ['Doug Ferrier', 'Marion Keats', 'Ron Lesperance', 'Gwen Talbot', 'Hector MacRae', 'Aldo Pirelli', 'Sandra Wiebe', 'Yvon Gagné', 'Thelma Oduya', 'Walter Brandt'];
    const lastBy = S.reports.slice(-1)[0] || null;
    return weeksBack(4).map((wk, i) => {
      const r = rng('pf', wk);
      const a = extra(`gen_pf_${wk}a`, names[(wk * 3) % names.length], 'Party member'), b = extra(`gen_pf_${wk}b`, names[(wk * 3 + 4) % names.length], 'Party member'), d = extra(`gen_pf_${wk}c`, names[(wk * 3 + 7) % names.length], 'Riding president');
      const iss = C.liveIssues(wk)[i % Math.max(1, C.liveIssues(wk).length)];
      const topics = [];
      if (S.campaign) topics.push({ title: `${num(S.campaign.weeksLeft)} weeks out: what are you hearing at the door?`, a: `Canvassed two polls last night. ${iss ? `Every third door wanted to talk about ${lowerKeep(C.issueLabel(iss))}; nobody wanted to talk about the leaders.` : 'Nobody wanted to talk about the leaders.'} Our vote is there if we get it out.`, b: `Same here, and the signs are going up faster than in the last one. But ${S.poll ? `the ${S.poll.pollster} has us ${nat && S.poll.lead === me ? 'ahead, which makes people lazy' : 'behind, which makes people quiet'}` : 'I would not trust any of it until the advance poll'}.` });
      if (S.races.some((x) => x.party === me)) { const rc = S.races.find((x) => x.party === me); const top = (rc.candidates || []).slice().sort((x, y) => (y.support || 0) - (x.support || 0)).slice(0, 2).map((x) => nm(x.id)).filter(Boolean); topics.push({ title: `The leadership: ${top.length ? top.join(' or ') : 'who is it to be'}?`, a: `Our delegate meeting is next week and the room is split. ${top[0] ? `${top[0]} has the organization` : 'Nobody has the organization'}${top[1] ? `; ${top[1]} has the speech` : ''}. I would like to hear from someone who has met them.`, b: 'I have met both. One listens and one waits for you to finish. I will not say which in a room this size.' }); }
      if (nat) topics.push({ title: nat.change < -0.8 ? `Down to ${nat.pct}: is anybody in Ottawa listening?` : nat.change > 0.8 ? `Up to ${nat.pct}: do not waste it` : `Stuck at ${nat.pct}: what moves it?`, a: `${leader ? `${sn(leader)} is` : 'The party is'} at ${nat.pct} in the average of the polls${S.seats[me] ? `, with ${seatsWord(S.seats[me])} in the House` : ''}. ${nat.change < -0.8 ? 'I have been a member for twenty years and I can tell you what that feels like on a doorstep.' : nat.change > 0.8 ? 'The worst thing we could do now is start measuring the curtains.' : 'Flat numbers mean nobody is hearing us, for good or ill.'}`, b: `What people ask me about is ${iss ? lowerKeep(C.issueLabel(iss)) : 'prices'}. ${iss && C.partyLine(iss, me) ? `Our line is a good one: "${C.firstSentence(C.partyLine(iss, me))}"` : 'We need a line a volunteer can say on a doorstep.'} Say it in every riding for a month and the number moves.` });
      if (S.div) topics.push({ title: `Yeas ${S.div.yeas}, nays ${S.div.nays}: what the vote told us`, a: `The House divided on ${S.div.title}: ${S.div.yeas} to ${S.div.nays}. ${S.minority ? `That is how close every vote is going to be with the government ${num(S.short)} short.` : 'The government has the numbers and used them.'} Was our caucus all there?`, b: `${S.inGov ? 'All there, and the whip counted twice.' : 'All there. The question is what we do with the next one.'} I would like our member to tell the association how the vote went, in person, before the weekly does.` });
      const head = (S.heads || []).find((h) => h?.headline && !/\b(dies|died|dead|death|funeral|mourn\w*|obituar\w*)\b/i.test(h.headline));
      if (head) topics.push({ title: `The papers say "${head.headline}". Are they right?`, a: `${head.outlet} led with it. I do not believe everything I read, but my neighbours do, and three of them raised it with me after church.`, b: `Half right. What it leaves out is ${iss ? lowerKeep(C.issueLabel(iss)) : 'the cost of living'}, which is what will decide the next election, whatever is on the front page this week.` });
      topics.push({ title: `Mortgages at ${S.bank} per cent: what do we tell people?`, a: `A young couple in our association renewed last week. With the bank rate at ${S.bank} and inflation at ${S.pi}, they asked me what the party intends to do about it, and I did not have much to say.`, b: `${S.inGov ? 'Tell them the truth: restraint hurts first and helps later, and nobody else is offering anything but more of what got us here.' : 'Tell them who has been in charge while it happened, and then tell them what we would do in the first budget. In that order.'}` });
      if (lastBy) topics.push({ title: `${lastBy.name}: what the by-election told us`, a: `${lastBy.winner === me ? 'We won it' : `We did not win it: ${lastBy.ballot?.[0]?.name || 'the other side'} did`}, by ${lastBy.margin} points. ${(lastBy.swing?.[me] ?? 0) >= 0 ? 'Our vote went up, which is the part to remember.' : `Our vote was down ${Math.abs(lastBy.swing?.[me] || 0)} points, and somebody should say why.`}`, b: 'By-elections flatter oppositions and punish governments. Take half of whatever it says and plan on that.' });
      if (iss) topics.push({ title: `Resolution for the next convention: ${lowerKeep(C.issueLabel(iss))}`, a: `Moved by our association: that the party ${S.inGov ? 'hold the government to' : 'commit itself to'} a clear position on ${lowerKeep(C.issueLabel(iss))}. ${C.memberPost('a', wk, i)}`, b: `Seconded, with one amendment: put a number in it. A resolution without a number is a wish.` });
      const t = topics[i % Math.max(1, topics.length)] || { title: 'Signs, money and the next campaign', a: C.memberPost('a', wk, i), b: C.memberPost('b', wk, i + 3) };
      return { id: `pf-w${wk}`, title: t.title, starter: a, week: wk, posts: [P('post', a, wk, 1, '19:30', [t.a], { id: `pf-${wk}-a` }), P('post', b, wk, 2, '21:05', [t.b], { id: `pf-${wk}-b` }), P('post', d, wk, 3, '07:50', [r.pick([`From the chair of a riding association: whatever we decide, decide it before the writ. ${S.minority ? 'A minority can fall on any Thursday.' : 'Four years go faster than you think.'}`, 'I will bring this thread to the executive on Monday. Half of them will have read it already.', `Headquarters reads this board, or says it does. ${leader ? `If ${sn(leader)}'s office is reading: we would like an answer.` : 'If anyone there is reading: we would like a leader.'}`])], { id: `pf-${wk}-c` })] };
    });
  }
  // ---------------------------------------------------------------------------------------------- the ministries
  function ministryThreads(c) {
    const S = standing();
    const r = rng('min', c.week);
    const WORD = { embassy: 'External Affairs', boat_people: 'Immigration', petro_can: 'Energy', mortgage_deductibility: 'Finance', oil_pricing: 'Energy', gas_tax: 'Finance', referendum: 'Federal-Provincial|Justice', inflation_rates: 'Finance', freedom_of_information: 'Justice', unemployment: 'Employment', fisheries: 'Fisheries', west_alienation: 'Energy|Agriculture' };
    const out = [];
    const seen = new Set();
    C.liveIssues(c.week).forEach((issue, i) => {
      const id = C.ministerFor(WORD[issue.id] || issue.file || 'Finance');
      if (!id || seen.has(id) || out.length >= 6) return;
      seen.add(id);
      const wk = Math.max(1, c.week - (i % 3));
      const title = C.ministerTitle(id) || 'Minister';
      const line = C.partyLine(issue, S.gov);
      const next = S.campaign ? 'The government will put its record on this file before the voters.' : c.sitting ? r.pick(['A bill will be before the House within the month.', 'The minister will make a statement in the House on Thursday.', 'The estimates for the program go to committee next week.']) : r.pick(['Officials will meet their provincial counterparts before the House returns.', 'The minister will consult the industry over the recess.', 'A discussion paper will be released before the session opens.']);
      out.push({ id: `min-${id}-${issue.id}`, title: `${title}: ${lowerKeep(C.issueLabel(issue))}`, starter: who(id), week: wk, posts: [P('release', id, wk, 1 + (i % 4), '11:00', [`OTTAWA. ${nm(id)}, ${title}, today set out where the ${FULL[S.gov] || S.gov} government stands on ${lowerKeep(C.issueLabel(issue))}. ${line || 'The government is reviewing the file and will report to the House.'}`, `"With ${econFigure(S, r)}, Canadians expect us to act and to be careful with their money," ${sn(id) ? `${who(id)?.gender === 'f' ? 'Mrs.' : 'Mr.'} ${sn(id)}` : 'the minister'} said. ${next}`], { releaseFrom: `Office of the ${title}`, id: `min-${id}-${issue.id}-r` })] });
    });
    if (!out.length) out.push({ id: 'min-none', title: 'No announcements this week', starter: CLERK(), week: c.week, posts: [P('system', null, c.week, 1, '11:00', `The ${FULL[S.gov] || S.gov} ministry of ${S.pmName} has issued no statements this week.`, { id: 'min-none-0' })] });
    return out;
  }
  // ---------------------------------------------------------------------------------------------- by-elections
  function byelectionThreads(c) {
    const S = standing();
    const out = [];
    const cause = (b) => (b.cause === 'death' ? 'died' : b.leaderSeat ? 'stepped aside so that the party leader could seek a seat' : 'resigned');
    for (const b of S.byes) {
      const former = nm(b.formerMp);
      const rep = S.reports.find((e) => e.ridingId === b.rid && e.week >= (b.vacantWeek || 0));
      const cs = (() => { try { return g().candidates([b.rid]); } catch { return []; } })();
      const posts = [P('system', null, b.vacantWeek || 1, 3, '12:00', `${former ? `${former}, the member for ${b.name}, has ${cause(b)}` : `The seat of ${b.name} is vacant`}. The Speaker has issued his warrant; the Prime Minister must name a date within six months.`, { id: `by-${b.rid}-v` })];
      if (b.status === 'called' || b.status === 'held') {
        posts.push(P('post', WIRE(), b.calledWeek || b.vacantWeek || 1, 1, '10:00', [`${b.name} will vote ${weekOfLabel(b.pollingWeek || c.week).replace(/^Week of /, 'in the week of ')}. ${cs.length ? `On the ballot: ${cs.map((x) => `${x.name} (${partyTag(x.party)}${x.player ? ', and that is you' : ''})`).join(', ')}.` : ''} ${S.minority ? `In a House where the government is ${num(S.short)} short, one seat is not a small thing.` : 'It changes nothing in the House and a good deal in the newspapers.'}`], { id: `by-${b.rid}-c` }));
        const gl = S.L[S.gov], ol = S.L[S.opp];
        if (gl && b.status === 'called') posts.push(P('post', gl, (b.calledWeek || c.week), 2, '11:30', [`We will fight for ${b.name}, and we will fight on our record. I will be there myself before polling day.`], { id: `by-${b.rid}-g` }));
        if (ol && b.status === 'called') posts.push(P('post', ol, (b.calledWeek || c.week), 2, '14:10', [`The people of ${b.name} have a chance the rest of the country does not have yet: to tell this government what they think of it.`], { id: `by-${b.rid}-o` }));
      }
      if (rep) posts.push(P('system', null, rep.week, 0, '23:30', `${rep.headline}. ${rep.ballot.map((x) => `${x.name} (${partyTag(x.party)}) ${x.votes.toLocaleString('en-CA')}`).join('; ')}. ${rep.reading}`, { id: `by-${b.rid}-r` }));
      out.push({ id: `by-${b.rid}`, title: `${b.name} by-election${b.status === 'held' ? ': the result' : b.status === 'called' ? `: polling ${weekOfLabel(b.pollingWeek || c.week).replace(/^Week of /, '')}` : ': the seat is vacant'}`, starter: CLERK(), week: rep?.week || b.calledWeek || b.vacantWeek || 1, tags: b.status === 'called' ? ['Breaking'] : [], posts });
    }
    // by-elections already held whose vacancy record is gone (a general election clears the list): the reports remain
    for (const rep of S.reports.filter((e) => !S.byes.some((b) => b.rid === e.ridingId))) out.push({ id: `by-rep-${rep.ridingId}-${rep.week}`, title: `${rep.name} by-election: the result`, starter: CLERK(), week: rep.week, posts: [P('system', null, rep.week, 0, '23:30', `${rep.headline}. ${rep.ballot.map((x) => `${x.name} (${partyTag(x.party)}) ${x.votes.toLocaleString('en-CA')}`).join('; ')}. ${rep.reading}`, { id: `by-rep-${rep.ridingId}-${rep.week}-0` })] });
    if (!out.length) out.push({ id: 'by-none', title: 'No seat is vacant', starter: CLERK(), week: Math.max(1, c.week), posts: [P('system', null, Math.max(1, c.week), 1, '09:00', `All ${seatsWord(S.total)} are filled: ${S.tally}. A by-election is called when a member dies or resigns; the candidates will be listed here by name, and anyone without a seat may seek a nomination.`, { id: 'by-none-0' })] });
    return out;
  }
  // ---------------------------------------------------------------------------------------------- the lobbies
  function lobbyThreads(c) {
    const S = standing();
    const WORD = { inflation_rates: 'Finance', oil_pricing: 'Energy', unemployment: 'Employment', boat_people: 'Immigration', fisheries: 'Fisheries' };
    const liveIds = new Set(C.liveIssues(c.week).map((i) => i.id));
    return C.LOBBIES.filter((l) => liveIds.has(l.issue)).map((l, i) => {
      const wk = Math.max(1, c.week - (i % 4));
      const r = rng('lob', l.id, wk);
      const issue = c.w.issueById?.[l.issue];
      const minister = C.ministerFor(WORD[l.issue] || 'Finance');
      const trust = S.polls?.issues?.find((x) => x.id === l.issue) || null;
      const a = extra(`gen_lobby_${l.id}`, l.who, 'Lobby');
      return { id: `lob-${l.id}`, title: `${l.name}: ${issue?.title || 'the brief to Ottawa'}`, starter: a, week: wk, posts: [
        P('post', a, wk, 2, '10:00', [l.text, `${minister ? `We have asked ${nm(minister)}, the ${C.ministerTitle(minister) || 'minister'}, for a meeting before ${c.sitting ? 'the estimates go to committee' : 'the House comes back'}.` : 'We have asked the government for a meeting.'} ${trust ? `Our members notice that voters trust the ${PLURAL[trust.owner] || trust.owner} most on this, at ${trust.trust?.[trust.owner]} per cent, and they notice who has earned it.` : ''}`], { id: `lob-${l.id}-0` }),
        ...(minister ? [P('post', minister, wk, 3, '15:20', [[`My door is open, and my deputy has the brief. I will say here what I will say in the meeting: with ${econFigure(S, r)}, nobody gets everything.`, 'I have read the brief. Parts of it are right, and the part about the cost is not.', `The government has heard this case before, and will hear it again. ${S.minority ? 'In this House it will be heard by every party.' : ''}`, 'A meeting, yes. A commitment, no: not before the estimates are tabled. I would rather disappoint you now than in the spring.', `I know the people who wrote this brief and I respect them. What I cannot do is treat ${issue ? lowerKeep(issue.title) : 'their file'} as though it were the only one on my desk.`, 'Send me the two pages, not the forty. If the case is as strong as you say, two will do.'][(i * 5 + c.week) % 6]], { id: `lob-${l.id}-1` })] : []),
        P('post', extra('fic_bryce_halloran', 'Bryce Halloran', 'Government relations'), wk, 3, '17:00', [[`For any member, senator or candidate who wants to hear more: lunch is on us, and so is the research. ${S.campaign ? 'Candidates of every party will get the same questionnaire this week.' : S.minority ? 'In a minority every vote has a price, and we prefer to know it early.' : ''}`, `${l.name} will be on the Hill on Tuesday, in Room 112-N, with the figures. Members of every party have been invited; the ones who come will be remembered.`, `We have sent every caucus the same two pages on ${issue ? lowerKeep(issue.title) : 'the brief'}. One has replied. We will publish which.`, `A reminder to candidates as well as members: ${l.name.toLowerCase()} vote, and they read what is said about them in this forum.`, `If your riding has a stake in ${issue ? lowerKeep(issue.title) : 'this'}, we have the numbers for it by county. Ask, and they are yours.`, `No lunch this week: a delegation instead, and it would like fifteen minutes with anyone who sits on the committee.`][(i * 5 + c.week) % 6]], { id: `lob-${l.id}-2` }),
      ] };
    });
  }
  // ---------------------------------------------------------------------------------------------- the world desk
  function foreignThreads(c) {
    const S = standing();
    const ext = C.ministerFor('External Affairs') || S.pm;
    const out = [];
    // what has really happened in this game: the anchors that fired, with the outcome this game recorded
    for (const a of (c.w.anchors || []).filter((x) => x.week <= c.week && ['foreign', 'international', 'immigration', 'external'].includes(x.domain))) {
      const rec = c.s.anchors?.[a.id];
      if (!rec?.fired) continue;
      out.push({ id: `for-${a.id}`, title: rec.title || a.title, starter: who(ext), week: a.week, posts: [
        P('post', WIRE(), a.week, 1, '07:00', [`${rec.title || a.title}. ${String(rec.outcome || '').replace(/\.$/, '')}.`], { id: `for-${a.id}-w` }),
        P('post', ext, a.week, 2, '11:15', [`${a.domain === 'immigration' ? 'Canada will do its part, and Canadians are already doing theirs in church basements across the country.' : 'The government is in touch with its allies and will keep the House informed. Canadians abroad should register with the nearest mission.'}`], { id: `for-${a.id}-m` }),
        ...(S.L[S.opp] ? [P('post', S.L[S.opp], a.week, 2, '15:30', [`The House will support the government where it is right. It would help to be told what the government intends before reading it in the newspapers.`], { id: `for-${a.id}-o` })] : []),
      ] });
    }
    for (const e of (c.s.log || []).filter((l) => l.type === 'world_event').slice(-8)) out.push({ id: `for-${e.ref}`, title: e.text, starter: WIRE(), week: e.week, posts: [
      P('post', WIRE(), e.week, 1, '07:00', [`${e.text}.`], { id: `for-${e.ref}-w` }),
      P('post', ext, e.week, 2, '11:15', [`The ${FULL[S.gov] || S.gov} government has noted the news and will have more to say in the House. ${S.minority ? 'On a matter like this I would hope the House could speak with one voice.' : ''}`], { id: `for-${e.ref}-m` }),
    ] });
    const emb = c.w.issueById?.embassy;
    if (emb && (!emb.until || C.liveIssues(c.week).some((i) => i.id === 'embassy')) && !c.s.flags?.embassy_closed) out.push({ id: 'for-embassy', title: 'The Jerusalem embassy promise', starter: who(ext), week: Math.min(c.week, 22), posts: [P('post', ext, 2, 1, '11:00', [C.partyLine(emb, S.gov) || 'The government is studying the question.'], { id: 'for-emb-0' }), ...(S.L[S.opp] ? [P('post', S.L[S.opp], 2, 2, '15:00', [C.partyLine(emb, S.opp) || 'The government should say what it means to do.'], { id: 'for-emb-1' })] : [])] });
    if (!out.length) out.push({ id: 'for-quiet', title: 'A quiet week abroad', starter: WIRE(), week: Math.max(1, c.week), posts: [P('post', WIRE(), Math.max(1, c.week), 1, '07:00', [`No dispatch this week moved the House. ${nm(ext) || 'The minister'} is in Ottawa.`], { id: 'for-quiet-0' })] });
    return out;
  }
  // ---------------------------------------------------------------------------------------------- PMO, cabinet, the department
  function pmoThreads(c) {
    const S = standing();
    return weeksBack(3).map((wk) => {
      const r = rng('pmo', wk); const iss = C.liveIssues(wk);
      const conf = S.pending.find((v) => v.confidence);
      const three = conf ? `the vote on ${lowerKeep(conf.motion)}: the whip has us at ${S.govSeats}, and we need ${S.majority}` : S.campaign ? `the tour: ${num(S.campaign.weeksLeft)} weeks, and ${S.pmName} is in three provinces by Friday` : S.poll ? `the ${S.poll.pollster}: ${S.poll.gov} for us${S.poll.lead !== S.gov ? `, ${S.poll.gap} behind the ${PLURAL[S.poll.lead] || S.poll.lead}` : `, ${S.poll.gap} ahead`}` : 'the caucus, which is restless';
      const m1 = C.ministerOnIssue(iss[0]), m2 = C.ministerOnIssue(iss[1] || iss[0]);
      return { id: `pmo-w${wk}`, title: `Morning issues meeting: ${weekOfLabel(wk)}`, starter: PMO_STAFF(), week: wk, tags: ['Private'], posts: [
        P('post', PMO_STAFF(), wk, 0, '08:15', [`Three things for ${S.pmName} this week. One: ${iss[0] ? lowerKeep(C.issueLabel(iss[0])) : 'the economy'}${m1 ? `; ${sn(m1)} has the lead and the line` : ''}. Two: ${iss[1] ? lowerKeep(C.issueLabel(iss[1])) : 'the House calendar'}${m2 && m2 !== m1 ? `; ${sn(m2)} is to stay out of the scrum until it is settled` : ''}. Three: ${three}.`, `Lines to the issues desk by noon. ${S.minority ? `We are ${num(S.short)} short in the House, so nobody freelances and nobody misses a vote.` : 'A majority forgives a good deal, but not surprises.'}`], { id: `pmo-${wk}-0` }),
        P('post', extra('fic_pmo_press_secretary', 'Press Secretary', "Prime Minister's Office", { party: S.gov }), wk, 0, '08:40', [r.pick([`The Gallery will ask about ${S.heads?.[0] ? `"${S.heads[0].headline}"` : 'the weekend papers'}. The answer is one sentence long and I will circulate it.`, `Two requests for the Prime Minister this week, both television. I have said yes to one. ${S.poll && S.poll.lead !== S.gov ? 'We need the pictures.' : 'We do not need the risk.'}`, 'If a minister is going to make news this week, I would like it to be on purpose.'])], { id: `pmo-${wk}-1` }),
      ] };
    });
  }
  function cabinetThreads(c) {
    const S = standing();
    return weeksBack(3).map((wk) => {
      const iss = C.liveIssues(wk).slice(0, 3);
      const items = iss.map((i, k) => { const m = C.ministerOnIssue(i); return `${k + 1}. ${i.title}: memorandum from ${m ? `the ${C.ministerTitle(m) || 'minister'} (${sn(m)})` : 'the minister responsible'}`; });
      const fin = C.ministerFor('Finance');
      return { id: `cab-w${wk}`, title: `Cabinet: ${weekOfLabel(wk)}`, starter: CLERK_PC(), week: wk, tags: ['Secret'], posts: [
        P('post', CLERK_PC(), wk, 3, '09:00', [`Agenda for Thursday, ${S.pmName} in the chair. ${items.join('. ') || '1. The fiscal framework'}. Memoranda circulate Monday; ministers who want an item added see the Privy Council Office.`, 'Cabinet confidence applies to everything said in this room.'], { id: `cab-${wk}-0` }),
        ...(fin ? [P('post', fin, wk, 3, '09:40', [`Before colleagues bring their memoranda: with ${figure(S, rng('cab', wk))}, the answer to anything that costs money is "what will you give up?" I would rather say so now than on Thursday.`], { id: `cab-${wk}-1` })] : []),
      ] };
    });
  }
  function departmentThreads(c) {
    const S = standing();
    const dept = c.p.minister?.department || (c.s.government?.pm === c.p.id ? 'the Privy Council Office' : null);
    const DEPUTY = extra('fic_deputy_minister', dept === 'the Privy Council Office' ? 'The Clerk of the Privy Council' : 'The Deputy Minister', dept ? (dept === 'the Privy Council Office' ? 'Clerk of the Privy Council' : `Deputy minister, ${dept}`) : 'Deputy minister', {});
    return weeksBack(3).map((wk) => {
      const r = rng('dept', wk); const i = r.pick(C.liveIssues(wk)) || null;
      return { id: `dept-w${wk}`, title: `Briefing note: ${i?.title || 'the estimates'}`, starter: DEPUTY, week: wk, tags: ['Private'], posts: [
        P('post', DEPUTY, wk, 1, '07:30', [`Minister, the department's advice on ${i?.title ? lowerKeep(i.title) : 'the estimates'}: ${r.pick(['proceed, but slowly; the provinces have not been consulted', 'the cost is higher than the platform assumed', 'it can be done by regulation, without a bill', 'we would recommend a task force first'])}. The numbers behind it: ${figure(S, r)}.`, `${S.minority ? `Officials note that the measure needs votes the government does not have (${S.govSeats} of ${S.total}); a version the ${PLURAL[S.third[0]] || PLURAL[S.opp] || 'opposition'} can accept is at tab C.` : 'Officials stand ready to draft a memorandum to cabinet.'} ${r.pick(['Your exempt staff and the department should not be briefing the press separately.', 'We can have options on your desk by Friday.', 'The Privy Council Office has asked to see it before it goes to committee.'])}`], { id: `dept-${wk}-0` }),
      ] };
    });
  }
  return { billThreads, committeeThreads, senateThreads, regionalThreads, caucusCommitteeThreads, hqThreads, partyForumThreads, ministryThreads, byelectionThreads, lobbyThreads, foreignThreads, pmoThreads, cabinetThreads, departmentThreads };
}
