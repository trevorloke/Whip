// The first days after the break (owner, 7 Dec: party membership; "make it fun and high-impact"). Leaving a party,
// being put out of one, or crossing to another is not over when it is announced: there are the old colleagues in the
// lobby, the riding meeting that night, the first caucus in a new room. Each is a moment with a choice, taken once,
// with named people and consequences that last. membership.js opens the record (m.aftermath) when the move is made.
import { rngFor } from './rng.js';
import { applyDelta, setBar } from './effects.js';
import { addMemory, card as npcCard } from './npc.js';
import { leaderNow } from './ministry.js';
import { logLive } from './liverecord.js';
import { clamp, round } from './util.js';
import { mem, hasParty, statusOf, caucusPos, holdsSeat, partyAdj, partyNick, nameOf, readStatement, voicesIn, setIndepVote } from './membership.js';

const posOf = (state) => state.player?.position || 'mp';
const OPEN_WEEKS = 3;
const hasHome = (state) => !state.player.ridingDeferred && !!state.player.ridingId && ['mp', 'candidate', 'mla', 'mayor'].includes(posOf(state));

function moments(state, world) {
  const m = mem(state), a = m.aftermath, p = state.player;
  if (!a) return [];
  const r = hasHome(state) ? world.ridingById[p.ridingId] : null;
  const out = [];
  const old = a.from;
  const oldLeader = old ? nameOf(state, world, leaderNow(state, old)) : null;
  const stayed = (m.fallout?.stayed || []).map((id) => nameOf(state, world, id)).filter(Boolean);
  const turned = (m.fallout?.turned || []).map((id) => nameOf(state, world, id)).filter(Boolean);
  if (old && caucusPos(state)) out.push({
    id: 'lobby', title: 'The old colleagues in the lobby',
    text: a.kind === 'joined' ? `The first division after the walk, and the ${partyNick(state, old)} are coming out of their lobby as you come out of the other one. ${oldLeader ? `${oldLeader} is among them.` : ''} Forty people who were your colleagues last week have to decide where to look.`
      : `The bells have stopped and the ${partyNick(state, old)} are filing out past you. ${stayed.length ? `${stayed[0]} catches your eye.` : ''} ${turned.length ? `${turned[0]} is studying the carpet.` : ''} ${a.kind === 'expelled' ? 'A week ago you would have been walking with them.' : 'You chose this, and they all know it.'}`.replace(/\s+/g, ' '),
    options: [
      { id: 'hands', label: 'Shake every hand that is offered', preview: 'You stand where you are and let them come or not. The friends you kept stay kept; nobody can say you hid.' },
      { id: 'leader', label: `Go straight to ${oldLeader || 'the leader'} and say it to ${(() => { const g = old ? npcCard(state, world, leaderNow(state, old))?.gender : null; return g === 'f' ? 'her' : g === 'm' ? 'his' : 'their'; })()} face`, preview: 'Hard to do and hard to forget. A leader respects it or resents it, by temperament; the Gallery, watching from above, respects it.' },
      { id: 'past', label: 'Walk straight through without a word', preview: 'The photograph of the session. It hardens the ones who turned, and it is the picture the papers use.' },
    ],
  });
  if (r) out.push({
    id: 'riding', title: a.kind === 'joined' ? `The meeting in ${r.name}` : `The riding meeting that night`,
    text: a.kind === 'joined' ? `Two rooms are booked in ${r.name} tonight. In one, the ${partyAdj(state, a.to)} association wants a look at its new ${posOf(state) === 'mp' ? 'member' : 'candidate'}. In the other, the people who worked for you under the old colours want to know what they are supposed to do with their lawn signs.`
      : `The ${partyAdj(state, old)} association in ${r.name} has called a meeting for tonight in the Legion hall. ${m.fallout?.followed ? `About ${m.fallout.followed} of its members have said they are with you.` : 'Nobody has said they are with you yet.'} The rest are deciding, and ${nameOf(state, world, m.association?.oldPresident) || 'the president'}, who is staying with the party, has the keys to the campaign office in one hand.`,
    options: [
      { id: 'speak', label: 'Go home and speak to the hall, in your own words', preview: 'Four hours with the drive. What you say is judged as the riding would judge it: speak to them, about something real, and say what comes next.', text: true, hours: 4 },
      { id: 'questions', label: 'Go home and take every question until the hall is empty', preview: 'Five hours. No speech: you stand there until the last angry member has had a turn. It wears you out and it works.', hours: 5 },
      { id: 'letter', label: 'Stay in Ottawa and send a letter to be read out', preview: 'No hours. The hall hears your words in the president\'s voice, and notices the empty chair.' },
    ],
  });
  if (a.kind === 'joined' && caucusPos(state)) {
    const nl = nameOf(state, world, leaderNow(state, a.to)) || 'the leader';
    out.push({
      id: 'caucus', title: 'Your first caucus in the new room',
      text: `Wednesday morning, a different door. ${nl} says a sentence of welcome and the ${partyNick(state, a.to)} thump their desks, some harder than others. Then the meeting moves on, and it is up to you what the room remembers.`,
      options: [
        { id: 'listen', label: 'Sit at the back and listen', preview: 'Nobody resents a newcomer who knows it. The room warms a little.' },
        { id: 'speak', label: 'Stand and tell them why you came', preview: 'In your own words. A good few sentences make you one of them in a morning; a poor speech confirms what the doubters thought.', text: true },
        { id: 'lists', label: 'Bring your canvass lists and hand them to the party', preview: 'The names of everyone who ever put up a sign for you. The party office is delighted; some of the people on the list will not be.' },
      ],
    });
  }
  return out;
}

/** The first days: the moments still open (and what was done in those already taken). null when there are none. */
export function aftermathView(state, world) {
  if (!hasParty(state)) return null;
  const m = mem(state), a = m.aftermath;
  if (!a || state.week - a.week > OPEN_WEEKS) return null;
  const ms = moments(state, world).map((x) => ({ ...x, done: a.done[x.id] || null }));
  if (!ms.length) return null;
  const speaker = statusOf(state) === 'independent' && posOf(state) === 'mp' && holdsSeat(state) && !m.firstQp;
  return { kind: a.kind, week: a.week, weeksLeft: Math.max(0, a.week + OPEN_WEEKS - state.week), moments: ms, open: ms.filter((x) => !x.done).length,
    qp: speaker ? 'The Speaker has let it be known that the new independent member will be called in Question Period at the first sitting: one question, by courtesy, with the whole House curious what you will do with it.' : null };
}

/** Take one of the moments. id: lobby | riding | caucus; choice: an option id; text: for the spoken ones. */
export function aftermathAct(state, world, id, choice, text = '', freeHours = null) {
  const m = mem(state), a = m.aftermath, p = state.player;
  if (!a || state.week - a.week > OPEN_WEEKS) return { ok: false, error: 'That week has passed.' };
  const mo = moments(state, world).find((x) => x.id === id);
  if (!mo) return { ok: false, error: 'No such moment.' };
  if (a.done[id]) return { ok: false, error: 'You have had that moment; it does not come twice.' };
  const opt = mo.options.find((o) => o.id === choice);
  if (!opt) return { ok: false, error: 'Not one of the choices.' };
  if (opt.hours) {
    if (state.phase !== 'open') return { ok: false, error: 'The turn is done. Go on to the next turn first.' };
    if (freeHours != null && opt.hours > freeHours + 1e-9) return { ok: false, error: `Needs ${opt.hours} free hours this week.` };
    p.hours.cardHours = (p.hours.cardHours || 0) + opt.hours;
  }
  const rng = rngFor(state, 'aftermath', id, a.week);
  const fx = [];
  const d = (path, amount, why) => { const x = applyDelta(state, { path, amount, reason: why, kind: 'event' }); if (x) fx.push({ path, amount: round(x, 1) }); };
  const old = a.from, oldLeaderId = old ? leaderNow(state, old) : null;
  const r = hasHome(state) ? world.ridingById[p.ridingId] : null;
  let out = '';
  if (id === 'lobby') {
    const stayed = m.fallout?.stayed || [], turned = m.fallout?.turned || [];
    const others = old ? voicesIn(state, world, old, 6).map((v) => v.id) : [];
    if (choice === 'hands') {
      for (const f of (stayed.length ? stayed : others.slice(0, 3)).slice(0, 4)) addMemory(state, world, f, { what: 'shook your hand in the lobby in front of the whole caucus', effect: 6, salience: 3, tags: ['party'] }, { spread: false });
      d('caucus', 2, 'Stood in the lobby and took what came');
      const n = (stayed.length ? stayed : others).slice(0, 2).map((x) => nameOf(state, world, x)).filter(Boolean);
      out = `You stand by the pillar and wait. ${n.length ? `${n.join(' and ')} cross${n.length === 1 ? 'es' : ''} the floor of the lobby to you, and after that it is easier for the others.` : 'Three of them come over; it is enough.'} Nobody who walks past can say afterwards that you would not look at them.`;
    } else if (choice === 'leader') {
      const warm = rng.chance(0.5 + (m.left?.q || 0.4) * 0.3 - (m.left?.reason === 'leader' ? 0.35 : 0));
      if (oldLeaderId) addMemory(state, world, oldLeaderId, { what: warm ? 'was told to their face, and respected it' : 'was confronted in the lobby in front of the caucus', effect: warm ? 12 : -8, salience: 4, tags: ['party'] }, { spread: false });
      d('press', 1.5, 'Faced the old leader in the lobby');
      d('stress', 2, 'Faced the old leader');
      out = `${nameOf(state, world, oldLeaderId) || 'The leader'} sees you coming and waits. ${warm ? 'It takes a minute and a half. There is a handshake at the end of it that neither of you had planned, and the Gallery, leaning over the rail, writes it down.' : 'It takes thirty seconds, and the answer is a nod and a turned back. The Gallery writes that down too; but you said it to the face and not to a microphone.'}`;
    } else {
      for (const f of turned.slice(0, 4)) addMemory(state, world, f, { what: 'was walked past in the lobby without a word', effect: -5, salience: 3, tags: ['party'] }, { spread: false });
      d('profile', 2, 'The walk through the lobby: the picture of the week');
      d('caucus', -2, 'Walked past old colleagues without a word');
      out = `You do not slow down. The lobby goes quiet in a wave ahead of you and loud again behind. A photographer who has no business being there gets the frame: forty backs, one face. It runs on four front pages.`;
    }
  } else if (id === 'riding') {
    const followedBefore = p.association?.members || 0;
    if (choice === 'speak') {
      const read = readStatement(state, world, text, { about: old || a.to, wants: 'reason' });
      const amt = (read.q - 0.38) * 14;
      d('local', amt, amt >= 0 ? 'Spoke to the riding meeting and carried the hall' : 'Spoke to the riding meeting and lost the hall');
      if (p.association) { p.association.members = Math.round(followedBefore * (1 + clamp((read.q - 0.35) * 0.9, -0.25, 0.5))); setBar(state, 'association', clamp((p.association.health || 40) + (read.q - 0.4) * 20, 5, 100), 'Spoke to the riding meeting', 'live'); }
      d('stress', 2, 'The riding meeting');
      out = `${read.words ? `You drive home and speak for ten minutes without the party's banner behind you. ${read.q >= 0.6 ? `When you finish there is a silence, and then the back of the hall starts to clap, and it comes forward row by row.` : read.q >= 0.42 ? 'They hear you out. Some nod. Nobody walks out, and tonight that is a result.' : 'It does not carry. A man at the back asks who you think sent you to Ottawa, and gets the bigger hand.'}` : 'You stand up and find you have nothing prepared. The hall waits, and then stops waiting.'} ${read.notes.slice(0, 2).join(' ')}`;
      a.quote = read.words >= 8 ? String(text).replace(/\s+/g, ' ').trim().slice(0, 300) : null;
    } else if (choice === 'questions') {
      d('local', 3.5, 'Took every question at the riding meeting');
      d('stress', 4, 'Three hours of questions at the riding meeting');
      if (p.association) { p.association.members = Math.round(followedBefore * 1.18) + 12; setBar(state, 'association', clamp((p.association.health || 40) + 6, 5, 100), 'Took every question at the riding meeting', 'live'); }
      out = `You take the first question at eight and the last at eleven-twenty. ${r ? `A woman who has canvassed ${r.name.split(/[—–-]/)[0].trim()} for the party since Diefenbaker` : 'A woman who has canvassed for the party for twenty years'} tells you exactly what she thinks of you and then asks what time she should come in on Saturday. The caretaker turns the lights off around you.`;
    } else {
      d('local', -2.5, 'Sent a letter to the riding meeting instead of coming');
      if (p.association) p.association.members = Math.round(followedBefore * 0.85);
      { const pn = nameOf(state, world, m.association?.oldPresident); out = `${pn || 'The president'} reads your letter aloud in a flat voice and puts it down on the table. Somebody asks where you are. "In Ottawa," says ${pn ? pn.split(' ')[0] : 'the president'}, and lets the word stand.`; }
    }
    if (statusOf(state) === 'independent') setIndepVote(state, world);
  } else if (id === 'caucus') {
    const nl = leaderNow(state, a.to);
    if (choice === 'listen') { d('caucus', 3, 'Listened at the first caucus'); d('whip', 2, 'A newcomer who knows it'); out = 'You take a chair near the door and say nothing for two hours. Three members introduce themselves on the way out, which is three more than spoke to you on the way in.'; }
    else if (choice === 'speak') {
      const read = readStatement(state, world, text, { about: a.to, wants: 'letter' });
      const amt = (read.q - 0.4) * 16;
      d('caucus', amt, amt >= 0 ? 'Told the new caucus why you came' : 'A first speech the new caucus did not warm to');
      if (nl) addMemory(state, world, nl, { what: read.q >= 0.55 ? 'heard you tell the caucus why you came, and was glad of the choice' : 'winced through your first speech to caucus', effect: read.q >= 0.55 ? 6 : -3, salience: 3, tags: ['party'] }, { spread: false });
      out = `${read.words ? `You stand. ${read.q >= 0.6 ? 'It is short, it names nobody on the other side unkindly, and it ends with what you will do for them. The desks are thumped properly this time.' : read.q >= 0.42 ? 'It is received politely, which from a caucus hearing a stranger is not nothing.' : 'It runs long and sounds like an argument with the room you left. The whip looks at the clock.'}` : 'You stand, and say that you are glad to be here, and sit down. Nobody minds.'} ${read.notes.slice(0, 1).join(' ')}`;
    } else {
      d('partyBase', 6, 'Handed your canvass lists to the new party');
      d('local', -1.5, 'Old supporters found their names on another party\'s list');
      if (p.association) setBar(state, 'association', clamp((p.association.health || 40) + 8, 5, 100), 'Handed your canvass lists to the new party', 'live');
      if (nl) addMemory(state, world, nl, { what: 'was handed your riding lists on the first day', effect: 5, salience: 3, tags: ['party'] }, { spread: false });
      out = 'Four shoeboxes of index cards go across the table to the party\'s national organiser, who handles them like banknotes. By the weekend some of the people on those cards have had a telephone call they did not expect, from a party they did not vote for.';
    }
  }
  a.done[id] = { choice, text: out, week: state.week };
  logLive(state, { kind: 'party', what: `${{ lobby: { hands: 'stood in the lobby and shook the hands of old colleagues', leader: 'went up to the old leader in the lobby, face to face', past: 'walked through the old colleagues in the lobby without a word' }, riding: { speak: 'spoke to the riding meeting at home', questions: 'took every question at the riding meeting at home', letter: 'sent a letter to the riding meeting instead of attending' }, caucus: { listen: 'sat quietly through a first caucus with the new party', speak: 'told the new caucus why they had come', lists: 'handed the riding\'s canvass lists to the new party' } }[id][choice]}`, quote: a.quote && id === 'riding' && choice === 'speak' ? a.quote : null, how: out.split('. ').slice(0, 2).join('. ') + '.' });
  return { ok: true, text: out, effects: fx };
}
void partyNick;
