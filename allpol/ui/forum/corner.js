// The independents' corner (owner, 7 Dec: party membership). A member who sits with no party has no caucus room;
// what they have is the far end of the opposition benches, the other members who sit there, votes that are their
// own, and a Speaker who finds them a question when there is time. This board is written from the game as it
// stands. Also here: the notice a member suspended from caucus reads on the locked doors of the party rooms.
import { st, W, g, rng, who, extra, weekOfLabel } from '../core.js';
import { isSitting, sitsIn, partyLine } from '../bridge.js';

const CLERK = () => extra('fic_office_of_the_clerk', 'Office of the Clerk', 'House of Commons', {});
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const num = (n) => NUM[n] ?? String(n);

/** What a suspended member reads on the door of every party room. */
export function suspendedNotice() {
  let v = null;
  try { v = g().party(); } catch { v = null; }
  const sp = v?.discipline?.suspension;
  if (!sp) return 'You are suspended from caucus. The way back is on your Party page.';
  const todo = sp.rows.filter((r) => !r.met).map((r) => r.text);
  return `You are suspended from the ${sp.partyName} caucus: its rooms are closed to you until the whip lifts it. The way back: ${todo.length ? todo.join(' ') : 'it is walked. Ask the whip to lift the suspension, on your Party page.'}`;
}

const LINES = [
  (n, P) => `They tell me a party is a team. I was on one. I notice the team never asked how ${P} felt about the trade.`,
  () => 'The whips have each been past this desk twice today, which is twice more than in my last year in caucus. Remarkable what a loose vote does for one\'s popularity.',
  () => 'I had four minutes in the debate yesterday, after everyone with a party had gone home. Hansard records the speech. It does not record the audience, which was the Deputy Speaker and a page.',
  () => 'A constituent asked me which side I am on. I said the side nearest the door to the lobby. He thought I was joking.',
  () => 'The Library still answers my questions and the dining room still takes my reservations. Everything else, one finds, came from the party.',
  () => 'For anyone new down here: the Table officers will explain how to get on the Speaker\'s list. It is a short list and we are at the bottom of it, but it is a list.',
  () => 'I voted with the government on Tuesday and against it on Thursday and slept soundly both nights. I recommend it.',
  () => 'There is talk of the few of us comparing notes before each division. I have been in a caucus; I know how that story ends. Still, I will come to the coffee.',
];

/** makeCorner({ P }) → { threads(c) }: the board's threads, from the state of the House. */
export function makeCorner({ P }) {
  function threads(c) {
    const s = st(), w = W();
    let v = null;
    try { v = g().party(); } catch { v = null; }
    if (!v || v.status === 'member') return [];
    const wk = c.week, out = [];
    const clerk = CLERK();
    const A = v.arithmetic;
    const me = who(s.player.id);
    const mp = (s.player.position || 'mp') === 'mp' && v.seat;
    if (mp) {
      const others = v.corner;
      out.push({ id: 'ind-seats', title: 'Who sits here', starter: clerk, week: wk, sticky: true, tags: ['Sticky'], posts: [
        P('post', clerk, wk, 0, '09:00', [
          `Members who belong to no recognised party are seated at the far end of the opposition side, to the Speaker's left. As of ${weekOfLabel(wk)} that is ${num(others.length + 1)} member${others.length ? 's' : ''}: ${[me?.name, ...others.map((o) => `${o.name} (${o.riding}${o.suspended ? ', under suspension from a caucus' : ''})`)].filter(Boolean).join('; ')}.`,
          'An independent member is recognised in debate after the parties have spoken, serves on no committee unless the House appoints one, and is called in Question Period when the Speaker has time, which by custom is a question every few weeks. A group of three or more who notify the Speaker that they act together are treated more generously.',
          `The count today: ${A.line}`,
        ]),
        ...(v.group.length ? [P('post', me, wk, 1, '10:15', [`For the record of this corner: ${v.group.map((x) => x.name).join(' and ')} and I compare notes before each division and share whatever questions the Speaker allows us.${v.groupRecognised ? ' The Speaker has been notified, and recognises us as a group.' : ''}`])] : []),
      ] });
      const votes = (s.house.pendingVotes || []).slice(0, 4);
      if (votes.length) out.push({ id: 'ind-votes', title: 'Free votes: the divisions to come', starter: clerk, week: wk, sticky: true, tags: ['Division'], posts: votes.map((x, i) => P('post', clerk, x.week || wk, 1, `0${9 + i}:30`, [
        `${x.motion}${x.confidence ? ' (a matter of confidence)' : ''}. Moved from the ${x.sponsor === 'opposition' ? 'opposition' : 'government'} side; ${(() => { const gv = s.government?.party || 'PC'; const op = Object.keys(s.parties || {}).filter((k) => k !== gv && k !== 'OTH').sort((a, b) => (s.parties[b].seats || 0) - (s.parties[a].seats || 0))[0]; const say = (l) => (l === 'abstain' ? 'abstain' : `vote ${l === 'yea' ? 'Yea' : 'Nay'}`); return `the government will ${say(partyLine(s, x, { party: gv }))}${op ? ` and the Official Opposition ${say(partyLine(s, x, { party: op }))}` : ''}`; })()}.`,
        `No whip instructs a member who sits here. ${x.playerVote ? `You have told the Table you will vote ${x.playerVote === 'yea' ? 'Yea' : x.playerVote === 'nay' ? 'Nay' : x.playerVote}.` : 'You have not said how you will vote; a member who does not rise for either side is recorded as abstaining.'} Cast or change your vote under Recorded Divisions.`,
        x.confidence ? (A.minority ? `The government has ${A.govSeats} and a majority is ${A.majority}: on this one, the ${num(Math.max(1, A.seats.OTH || 1))} vote${(A.seats.OTH || 1) === 1 ? '' : 's'} at this end of the chamber may be the ones that matter.` : `The government has ${A.govSeats}, a majority; it does not need this corner today.`) : null,
      ].filter(Boolean))) });
      const r = rng('ind', wk, s.seed);
      const speakers = others.slice(0, 3);
      if (speakers.length) out.push({ id: `ind-talk-w${wk}`, title: sitsIn(st(), w, wk) ? 'Notes from the far end of the chamber' : 'Notes from the recess', starter: who(speakers[0].id), week: wk, tags: ['This week'], posts: speakers.map((o, i) => P('post', o.id, wk, 2 + i, `1${1 + i}:${String(10 + i * 17).padStart(2, '0')}`, [LINES[(r.int(0, LINES.length - 1) + i * 3) % LINES.length](o.name, o.name.split(' ')[0])])) });
    } else {
      out.push({ id: 'ind-outside', title: 'Outside the parties', starter: clerk, week: wk, sticky: true, tags: ['Sticky'], posts: [P('post', me, wk, 0, '09:00', [
        `${v.statusLine} ${v.footing ? `You work now as: ${v.footing.toLowerCase()}.` : ''}`,
        'No party room is open to you. What you keep is your own name, the people who still take your calls, and whatever you build next.',
      ])] });
    }
    if (v.quests.length) out.push({ id: 'ind-ways', title: 'Ways forward, and ways back', starter: me, week: wk, tags: ['Private'], posts: [P('post', me, wk, 0, '08:30', [
      ...v.quests.map((q) => `${q.title} (${q.status}): ${q.goal}`),
      v.application ? `Your application to the ${v.application.nick} is ${v.application.status}.` : 'A party chooses its own members: applying to one is done from your Party page (My Office, or Career).',
    ])] });
    return out;
  }
  return { threads };
}
