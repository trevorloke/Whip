// A policy convention as the player meets it (owner, 7 Dec): one scene from the call to the morning after. Before
// the weekend: the bid for the host city, the resolutions book, the organising for and against the leader. Then three
// days, one beat on screen at a time: Friday's opening, workshops and suites; Saturday's plenary and the count rooms;
// Sunday's last votes, the leader's speech and the secret ballot. Every position has its own part; another party's
// convention is watched through the coverage. Nothing is booked: the player chooses to go, and pays the hours.
import { rngFrom } from './rng.js';
import { clamp, round } from './util.js';
import { weekStart, longDate } from './time.js';
import { applyDelta } from './effects.js';
import { logLive } from './liverecord.js';
import { freeHours } from './conversations.js';
import { liveIssues } from './issues.js';
import { outsideCaucus, mem } from './membership.js';
import { stages, ensureConventions, convById, pendingConv, calendarView, bidView, bidAct, bidRole, partyName, nameOf, homeCity, convDates, convDays, person, listOf, note, MS, STAGE_LABEL, cityOf, applyPitch } from './conventions.js';
import { runBeat, beatsOf, dayOfBeat, paperOf, keyResolutions, estimate, hallMood, floorRecord, committeeOf, fileOf, sideOf, leaderChoice, followAct, finishConvention, vp, adoptedLine } from './convfloor.js';
import { openingText, moodWord, workshopText, workshopYou, SUITES, suiteText, suitesPublic, debateLines, playerLines, voteText, plenaryYou, nightText, speechLines, playerSpeechLines, STANCES, speechVerdict, countLines, resultText, aftermathText, leaderAdvice, statusLines, convFacts, dayName, regionName, cap, num } from './convlines.js';
import { HOURS, LABOUR_PARTIES, WORKSHOPS, REGIONS, VOTE, FLOOR, LEAD, WINGS, EVERGREEN, POLES } from './rules/conventions.js';

const posOf = (state) => state.player?.position || 'mp';
const attr = (state, k) => state.player.attrs?.[k] ?? 5;
const AT_HOME = ['candidate', 'mla', 'mayor', 'union', 'business'];
const FLOOR_ROLES = ['leader', 'caucus', 'delegate', 'provincial', 'labour'];

/** The player's part in this convention, by position and party. */
export function convRole(state, world, conv) {
  const p = state.player, pos = posOf(state);
  const home = homeCity(state, world);
  const hostMayor = pos === 'mayor' && !!conv.host && home?.id === conv.host.id;
  if (pos === 'media') return { id: 'press', label: 'In the press room', vote: false, floor: false, inside: false, hostMayor: false };
  // a member suspended from caucus, or sitting as an independent, watches like anyone outside the party
  let suspended = false;
  try { suspended = outsideCaucus(state) && (mem(state).home || p.party) === conv.party; } catch { suspended = false; }
  const out = p.party !== conv.party || p.party === 'OTH' || suspended;
  if (out) return { id: hostMayor ? 'host' : 'watch', label: hostMayor ? 'The host mayor, at the head table on Friday' : suspended ? 'Outside the caucus: watching through the coverage' : 'Watching through the coverage', vote: false, floor: false, inside: false, hostMayor };
  if (state.parties[conv.party]?.leaderId === p.id) return { id: 'leader', label: 'The leader', vote: false, floor: true, inside: true, hostMayor };
  if (pos === 'mp' || pos === 'senator') return { id: 'caucus', label: 'A caucus delegate, in the front rows', vote: true, floor: true, inside: true, hostMayor };
  if (pos === 'mla') return { id: 'provincial', label: 'With the provincial wing\'s table', vote: true, floor: true, inside: true, hostMayor };
  if (pos === 'union') return LABOUR_PARTIES.includes(conv.party) ? { id: 'labour', label: 'Holding the affiliated unions\' card', vote: true, floor: true, inside: true, bloc: true, hostMayor } : { id: 'observer', label: 'In the observers\' gallery and the suites', vote: false, floor: false, inside: true, hostMayor };
  if (pos === 'business' || pos === 'lobbyist') return { id: 'observer', label: 'In the observers\' gallery and the suites', vote: false, floor: false, inside: true, hostMayor };
  return { id: 'delegate', label: pos === 'candidate' ? 'A delegate from your riding' : 'A delegate and floor manager', vote: true, floor: true, inside: true, manager: ['staffer', 'organiser'].includes(pos), hostMayor };
}
/** Return travel to the host city, in hours: from Ottawa for those who work there, from home for the rest. */
export function travelHours(state, world, conv) {
  if (!conv.host) return 0;
  const home = homeCity(state, world);
  if (AT_HOME.includes(posOf(state))) { if (home?.id === conv.host.id) return 1; return round(Math.max(3, Math.abs((home?.hours ?? 4) - conv.host.hours) + 3) * 2, 1); }
  return conv.host.id === 'ottawa' ? 1 : round(conv.host.hours * 2, 1);
}
const MODES = [['all', 'All three days', 3, 0], ['weekend', 'Saturday and Sunday', 2, 1], ['sunday', 'Sunday only: the speech and the vote', 1, 2]];
function attendOptions(state, world, conv, role) {
  const trip = travelHours(state, world, conv), free = round(freeHours(state), 1);
  const out = MODES.map(([id, label, days, from]) => { const hours = days * HOURS.day + trip; return { id, label, hours, from, ok: hours <= free + 1e-9, why: hours <= free + 1e-9 ? null : `Needs ${hours} hours (${days} day${days === 1 ? '' : 's'} of ${HOURS.day} and ${trip} of travel); you have ${free} free this week.`, preview: `${days === 3 ? 'Three days' : days === 2 ? 'Two days' : 'One day'} in ${conv.host.name} and the trip: ${hours} hours. You have ${free} free.` }; });
  out.push({ id: 'tv', label: role.id === 'press' ? 'Cover it from the newsroom, off the wire' : 'Watch the television special', hours: HOURS.tv, from: 3, ok: HOURS.tv <= free + 1e-9, why: HOURS.tv <= free + 1e-9 ? null : `Needs ${HOURS.tv} free hours.`, preview: `${HOURS.tv} hours. You see what the country sees and take no part${role.vote ? ': your ballot is not cast' : ''}.` });
  return out;
}

// ------------------------------------------------------------------------------------------------ the three days: telling
const scene = (conv) => (conv.scene ||= { beats: {}, attend: null, allies: 0, intel: false });
const BEAT_TITLE = { arrive: 'The opening', workshops: 'The policy workshops', suites: 'The hospitality suites', night: 'The count rooms', lastvotes: 'The last votes', speech: 'The leader\'s speech', ballot: 'The vote on the leader', after: 'The morning after' };
const beatTitle = (conv, b) => { if (/^plenary/.test(b)) { const x = keyResolutions(conv)[+b.slice(7)]; return x ? `${x.no}: ${x.title}` : 'The plenary'; } return BEAT_TITLE[b] || b; };
const gmLine = (state, id) => state.live?.gmLines?.[id]?.text || null;
/** What the player sees of a beat that has been run (composed once, then kept with the convention). */
function tell(state, world, conv, beat, role) {
  const S = scene(conv), B = S.beats[beat];
  if (!B) return null;
  if (B.told) return B.told;
  const own = role.inside;
  const T = { paras: [], lines: null, rooms: null, you: null, summary: '' };
  if (beat === 'arrive') { T.paras = openingText(state, world, conv, B.mood, B.choice); T.summary = `The hall is ${moodWord(B.mood)}.`; }
  else if (beat === 'workshops') {
    T.rooms = workshopText(state, world, conv, B);
    T.you = workshopYou(state, conv, B);
    const k = { killed: 0, amended: 0, composite: 0 };
    for (const list of Object.values(B.rooms || {})) for (const y of list) if (k[y.what] != null) k[y.what]++;
    const left = paperOf(conv).filter((x) => x.status !== 'killed' && x.status !== 'merged').length;
    T.summary = `${left} resolution${left === 1 ? ' goes' : 's go'} to the floor${k.killed ? `; ${k.killed} died in the rooms` : ''}${k.amended ? `; ${k.amended} ${k.amended === 1 ? 'was' : 'were'} amended` : ''}${k.composite ? `; ${k.composite} ${k.composite === 1 ? 'composite was' : 'composites were'} made` : ''}.`;
  } else if (beat === 'suites') {
    if (own && (B.visits || []).length) { T.suites = suiteText(state, world, conv, B.visits, estimate(state, world, conv)); T.summary = `You visited ${listOf(T.suites.map((s) => s.label.replace(/^The /, 'the ')))}.`; }
    else { T.paras = [suitesPublic(state, conv)]; T.summary = 'The suites stayed open until two.'; }
  } else if (/^plenary/.test(beat)) {
    const x = conv.resolutions.find((y) => y.id === B.res);
    if (x) {
      T.lines = scene(conv).pre?.[beat] || debateLines(state, world, conv, x, { gm: gmDebate(state, conv, x) });
      T.you = own ? plenaryYou(state, conv, B, x) : null;
      T.paras = voteText(state, world, conv, x);
      T.result = { no: x.no, title: x.title, pct: x.result.pct, yes: x.result.yes, nay: x.result.no, carried: x.result.carried, members: x.result.members, caucus: x.result.caucus, atOdds: x.result.atOdds, need: x.result.need, byRegion: x.result.byRegion.map((g) => ({ region: regionName(g.region).replace(/^the /, ''), yes: g.yes, no: g.no })) };
      T.summary = `${x.no} ${x.result.carried ? 'carried' : 'lost'}, ${x.result.pct} per cent${x.result.atOdds ? '; caucus and members on opposite sides' : ''}.`;
    } else T.summary = 'No resolution was left for this slot.';
  } else if (beat === 'night') { T.paras = nightText(state, world, conv, B, { inside: own }); T.summary = B.room === 'save' ? 'You worked the leader\'s count room.' : B.room === 'sink' ? 'You worked the room on the ninth floor.' : 'The organisers counted until three.'; }
  else if (beat === 'lastvotes') {
    const res = (B.results || []).map((y) => { const x = conv.resolutions.find((z) => z.id === y.id); return { no: x.no, title: x.title, pct: y.pct, carried: y.carried, atOdds: x.result.atOdds, leader: x.leaderSide ? (x.leaderSide > 0) === y.carried : null }; });
    T.results = res;
    T.paras = [res.length ? 'Sunday morning, a thin hall, and the chairman moving at a gallop: the resolutions the workshops reported and the plenary had no time for are put one after another, two speakers each.' : 'There was nothing left on the order paper for Sunday morning.'];
    T.summary = res.length ? `${res.filter((y) => y.carried).length} of ${res.length} carried.` : 'Nothing left to vote.';
  } else if (beat === 'speech') {
    const sp = conv.speech, mood = hallMood(state, world, conv);
    const F = convFacts(state, world, conv);
    if (sp.unheard) { T.paras = [`The chairman called the leader, and the leader was not in ${F.hall}. After four minutes of a band playing to an empty lectern, the convention moved to the ballot without hearing the person it was voting on.`]; T.summary = 'The leader did not speak.'; }
    else {
      T.lines = sp.player ? playerSpeechLines(state, world, conv, S.speechText || '', mood) : speechLines(state, world, conv, mood, { gm: gmSpeech(state, conv) });
      if (sp.player && !T.lines.length) T.lines = speechLines(state, world, conv, mood);
      T.paras = [speechVerdict(sp.band), { embrace: 'The leader took the floor\'s verdicts as the party\'s own.', finesse: 'The leader thanked the floor for its advice and promised nothing.', defy: 'The leader told the floor where it was wrong.' }[sp.stance]];
      T.summary = `${F.leaderSur}: ${{ triumph: 'a triumph', success: 'a strong speech', desk: 'a sound speech', muddle: 'a weak speech', flop: 'a speech that fell flat', backfire: 'a speech that fell flat' }[sp.band]}.`;
    }
  } else if (beat === 'ballot') {
    T.count = countLines(state, world, conv);
    T.paras = resultText(state, world, conv);
    T.summary = `${conv.vote.pct} per cent approve.`;
  } else if (beat === 'after') { T.paras = aftermathText(state, world, conv); T.summary = { out: 'The leader is out.', resigns: 'The leader will step down.', stays: 'The leader stays, weakened.', consulting: 'The leader is consulting.', player_pending: 'Your decision.', confirmed: 'The leader is confirmed.' }[conv.aftermath?.decision] || ''; }
  B.told = T;
  return T;
}
stages.afterClose = (state, world, conv) => { const role = convRole(state, world, conv); for (const b of beatsOf(conv)) tell(state, world, conv, b, role); };
/** Lines the game master wrote for this convention's debates and speech (scene slots), if any. */
function gmDebate(state, conv, x) {
  const g = {};
  let any = false;
  for (const k of ['mover', 'for1', 'for2', 'against1', 'against2']) { const t = gmLine(state, `cv-${conv.id}-${x.id}-${k}`); if (t) { g[k] = t; any = true; } }
  return any ? g : null;
}
function gmSpeech(state, conv) { const out = []; let any = false; for (let i = 0; i < 8; i++) { const t = gmLine(state, `cv-${conv.id}-speech-${i}`); out.push(t); if (t) any = true; } return any ? out : null; }
/** What is in front of the player at a beat that has not been run: the scene so far and the choices. */
function ahead(state, world, conv, beat, role) {
  const S = scene(conv);
  const can = S.attend && S.attend !== 'tv' && role.id !== 'watch';
  const out = { id: beat, title: beatTitle(conv, beat), day: dayOfBeat(beat), paras: [], options: [], lines: null };
  const floor = can && role.floor, inside = can && role.inside;
  const opt = (id, label, preview, extra = {}) => out.options.push({ id, label, preview, ...extra });
  const F = convFacts(state, world, conv);
  if (beat === 'arrive') {
    out.paras = [`${dayName(0)} afternoon, ${F.hall}, ${F.city}. Registration closes at five; the opening is at half past.`];
    if (role.hostMayor && can) { opt('welcome:warm', 'Welcome the convention to your city', 'Three minutes from the head table: warm, short, the city\'s best face. The hall will like its host.'); opt('welcome:pointed', 'Welcome them, and say what the city needs', 'A welcome with an ask in it. The delegates will applaud; the head table may not.'); }
    if (inside) opt('lobby', 'Work the lobby', 'Skip the speeches and find the people with blocks of tables. One of them will stand with you tomorrow.');
    if (floor) opt('tables', 'Find your region\'s tables', 'Shake every hand, learn who is undecided. Organising a region tomorrow will count for more.');
    if (inside) opt('press', 'Give the reporters ten minutes', 'They remember who talked on a Friday.');
  } else if (beat === 'workshops') {
    const paper = paperOf(conv).filter((x) => x.status === 'paper');
    out.paras = ['Six rooms off the mezzanine, a chairman and a secretary in each, and the resolutions book open on every knee. This is where texts are amended, merged or quietly killed before the floor ever sees them.'];
    out.rooms = Object.entries(WORKSHOPS).map(([id, title]) => ({ id, title, items: paper.filter((x) => x.room === id).map((x) => resView(state, conv, x)) })).filter((r) => r.items.length);
    if (floor) for (const x of paper) {
      const twin = paper.find((y) => y !== x && y.key === x.key && y.room === x.room);
      const acts = [{ id: 'speak_for', label: 'Speak for it' }, { id: 'speak_against', label: 'Speak against it' }];
      if (x.stance !== 0) acts.push({ id: 'amend', label: 'Move to soften it' });
      if (twin && x.order < twin.order) acts.push({ id: 'merge', label: `Merge it with ${twin.no}` });
      acts.push({ id: 'table', label: 'Move to table it' });
      out.options.push({ id: x.id, group: x.room, label: `${x.no}: ${x.title}`, acts });
    }
    out.help = floor ? 'Choose one room and one move. Speaking makes a text likelier to survive or die and shifts the floor a little; an amendment softens it (Policy); a merger makes one composite of two (Backroom); a motion to table kills it if the room agrees (Backroom).' : null;
  } else if (beat === 'suites') {
    out.paras = [`Friday night, ${F.hotel}. Every suite with a bar in it has a door propped open.`];
    if (inside) { out.pick = 2; for (const s of SUITES) if (!(s.id === 'leader' && role.id === 'leader')) opt(s.id, s.id === 'money' ? (LABOUR_PARTIES.includes(conv.party) ? 'The union\'s suite' : 'The fundraisers\' suite') : s.label, s.preview); out.help = 'Choose two.'; }
    else out.paras.push(suitesPublicOnce(state, conv));
  } else if (/^plenary/.test(beat)) {
    const x = keyResolutions(conv)[+beat.slice(7)];
    if (!x) { out.paras = ['The workshops left nothing for this hour of the plenary.']; return out; }
    S.pre ||= {};
    out.lines = (S.pre[beat] ||= debateLines(state, world, conv, x, { gm: gmDebate(state, conv, x) }));
    out.res = resView(state, conv, x);
    const n = keyResolutions(conv).length;
    out.paras = [`Resolution ${+beat.slice(7) + 1} of ${n}. ${x.sponsor.name} is at the mover's microphone.`];
    if (floor) {
      const L = playerLines(conv, x);
      opt('for', 'Speak for it', L.for, { write: true, hint: 'Your own words (60 to 200) are judged; or speak from this note and trust your Oratory.' });
      opt('against', 'Speak against it', L.against, { write: true, hint: 'Your own words (60 to 200) are judged; or speak from this note and trust your Oratory.' });
      if (x.stance !== 0) opt('amend', 'Move an amendment', 'Strike the hardest clause. If the amendment carries the hall votes on a softer text, one the caucus can live with (Policy).');
      opt('broker', 'Leave the floor and broker a compromise', 'Miss the debate; bring the movers back with a text both will sign (Backroom). If it works it passes with two-thirds and counts as nobody\'s defeat.');
      for (const side of ['for', 'against']) opt(`organise:${side}`, `Organise the tables ${side} it`, `Work a region's tables instead of the microphone (Organization): one to two and a half points ${side}.`, { regions: REGIONS.map((r) => ({ id: r, label: regionName(r).replace(/^the /, '') })) });
      if (x.leaderSide && role.id !== 'leader') { opt('defend', 'Defend the leadership\'s position', `Speak ${x.leaderSide > 0 ? 'for' : 'against'} it and say it is the leader's view. The leader's office will remember; it also counts for the leader on Sunday.`, { write: true }); opt('embarrass', 'Embarrass the leadership', `Speak ${x.leaderSide > 0 ? 'against' : 'for'} it and name the leader's office as the obstacle. It counts against the leader on Sunday, and your name is written down.`, { write: true }); }
      if (role.bloc) { opt('bloc_for', 'Raise the affiliates\' card for it', 'A quarter of the hall moves with the unions: about four points.'); opt('bloc_against', 'Raise the affiliates\' card against it', 'A quarter of the hall moves with the unions: about four points.'); }
    }
  } else if (beat === 'night') {
    out.paras = [`Saturday night. Two rooms in ${F.hotel} are counting the same delegates for opposite reasons.`];
    if (inside) {
      opt('save', role.id === 'leader' ? 'Work the telephones yourself' : 'Join the leader\'s count room, openly', 'A night of calls to wavering delegates: up to a point on Sunday\'s vote. Everyone will know where you stood.');
      if (role.id !== 'leader') { opt('save:quiet', 'Help the leader\'s people quietly', 'Six-tenths of the effect; a small chance of being seen.'); opt('sink', 'Go to the ninth floor, openly', 'Calls against the leader: up to a point off Sunday\'s vote. If the leader survives, you will pay for it.'); opt('sink:quiet', 'Help the ninth floor quietly', 'Six-tenths of the effect; a chance in seven that a reporter or a staffer sees you.'); }
    }
  } else if (beat === 'lastvotes') out.paras = ['Sunday morning: the rest of the order paper, at a gallop.'];
  else if (beat === 'speech') {
    const fr = floorRecord(conv);
    out.paras = [`${cap(F.hall)} is full for the first time since Friday. The band has stopped. ${role.id === 'leader' ? 'They are waiting for you.' : `${F.leader} is at the side of the platform with a folder.`}`];
    if (role.id === 'leader' && can) {
      out.speech = { stances: STANCES, floor: { wins: fr.wins, losses: fr.losses, lost: fr.lost.map((x) => x.noun), won: fr.won.map((x) => x.noun) }, draft: speechDraft(state, world, conv), words: [300, 1300] };
      out.help = 'Choose how to meet what the convention did, then give the speech: your own words are judged like any major piece of writing; or deliver the staff\'s draft as it stands, which is safe and will not be remembered.';
    }
  } else if (beat === 'ballot') {
    out.paras = ['The ballot boxes are carried to the front by the scrutineers. One question: do you approve of the leader of the party? Two boxes. It is secret.'];
    out.estimate = estimate(state, world, conv);
    if (can && role.vote) { const b = role.bloc ? { bloc: true } : {}; opt('approve', role.bloc ? 'Cast the affiliates\' ballots: approve' : 'Mark your ballot: approve', role.bloc ? 'The affiliated unions vote as a block: about a point and a half.' : 'One ballot of many, and yours.', b); opt('disapprove', role.bloc ? 'Cast the affiliates\' ballots: disapprove' : 'Mark your ballot: disapprove', role.bloc ? 'The affiliated unions vote as a block: about a point and a half.' : 'One ballot of many, and yours. Nobody will know.', b); opt('abstain', 'Leave it blank', 'A spoiled ballot is counted as neither.', b); }
  } else if (beat === 'after') out.paras = ['The count is known. What the leader does with it comes next.'];
  if (!out.options.length && !out.speech) out.next = { label: can ? (beat === 'ballot' ? 'The ballots are counted ›' : 'Go on ›') : role.id === 'press' || role.id === 'watch' || S.attend === 'tv' ? 'Watch what happens ›' : 'Go on ›' };
  else if (beat !== 'speech') out.pass = { label: beat === 'ballot' ? 'Do not vote' : /^plenary/.test(beat) ? 'Keep your seat and listen' : beat === 'night' ? 'Go to bed' : 'Take no part in this', id: 'pass' };
  // the press and those outside the party have their own moves
  if (role.id === 'press' && S.attend && S.attend !== 'tv') out.press = pressOptions(conv, beat);
  if (role.id === 'watch' || role.id === 'host') out.react = reactOptions(state, conv, beat);
  return out;
}
const suitesPublicOnce = (state, conv) => (scene(conv).suitesPublic ||= suitesPublic(state, conv));
const resView = (state, conv, x) => ({ id: x.id, no: x.no || null, order: x.order || null, title: x.title, clause: x.clause, sponsor: `${x.sponsor.wing === 'player' ? state.player.name : x.sponsor.name}, ${x.sponsor.role}`, sponsorId: x.sponsor.npcId || null, kind: x.kind, kindLabel: { policy: 'Policy', constitutional: 'Party constitution (needs two-thirds)', rebuke: 'A rebuke' }[x.kind], leader: x.leaderSide > 0 ? 'The leader\'s office is for it' : x.leaderSide < 0 ? 'The leader\'s office is against it' : 'The leader\'s office is neutral', leaderSide: x.leaderSide, room: WORKSHOPS[x.room] || '', status: x.status, mine: !!x.player, plenary: x.plenary != null, workshop: x.workshop || null, amended: !!x.amended, composite: !!x.composite,
  lean: x.memberLean >= 0.35 ? 'The membership likes it' : x.memberLean <= -0.35 ? 'The membership is cool to it' : 'The membership is split', caucusLean: x.caucusLean >= 0.35 ? 'the caucus is for it' : x.caucusLean <= -0.35 ? 'the caucus is against it' : 'the caucus is divided',
  result: x.result ? { pct: x.result.pct, carried: x.result.carried, yes: x.result.yes, no: x.result.no, members: x.result.members, caucus: x.result.caucus, atOdds: x.result.atOdds, bound: x.result.bound, public: x.public || null } : null });

// ------------------------------------------------------------------------------------------------ the press room, and watching from outside
const PRESS = {
  arrive: { label: 'Work the lobby for quotes', text: (F) => `Three riding presidents and one member of the leader's staff, each "not for attribution", each with a different number for Sunday. Your notebook has the spread: it is wider than the party admits.` },
  workshops: { label: 'Sit in on the angriest workshop', text: (F) => 'Workshops are closed to cameras, not to notebooks. You have the mover\'s speech nearly word for word, and the name of the member who moved to table it.' },
  suites: { label: 'Count who goes into which suite', text: (F) => `You stood by the ice machine on the ninth floor for an hour with a list of the caucus. ${F.leaderSur}'s people will not enjoy the paragraph it makes.` },
  plenary: { label: 'Scrum the mover afterwards', text: () => 'The mover gave you ninety seconds at the foot of the platform stairs and one sentence nobody else has.' },
  night: { label: 'Wait outside the count rooms', text: () => 'At two in the morning an organiser with a list under his arm told you the number his room had reached, and then asked you not to print his name. You have both.' },
  lastvotes: { label: 'Check the tellers\' sheets', text: () => 'The tellers let you copy the regional breakdowns. Nobody else in the press room has them tonight.' },
  speech: { label: 'Read the embargoed text first', text: (F) => `The leader's office handed out the text at ten under embargo. You have marked the paragraph that was added by hand this morning, and you know what it replaced.` },
  ballot: { label: 'File the count for the first edition', text: () => 'You had an open line to the desk when the returning officer began to read. Your figure was in type before the applause had stopped.' },
  after: { label: 'Get the leader in the corridor', text: (F) => `${F.leader} gave you four words on the way to the car. They will lead the paper.` },
};
function pressOptions(conv, beat) { const k = /^plenary/.test(beat) ? 'plenary' : beat; const P = PRESS[k]; const S = scene(conv); const day = dayOfBeat(beat); return { act: P ? { id: 'work', label: P.label, done: !!S.pressActs?.[beat] } : null, file: ['suites', 'night', 'after'].includes(beat) ? { id: 'file', label: `File your ${dayName(day)} story before the deadline`, done: !!S.filed?.[day], notes: Object.keys(S.pressActs || {}).filter((b) => dayOfBeat(b) === day).length } : null }; }
function reactOptions(state, conv, beat) {
  const S = scene(conv), day = dayOfBeat(beat);
  if (S.reacts?.[day]) return { done: true, options: [] };
  const o = [];
  if (/^plenary/.test(beat) || beat === 'lastvotes') o.push({ id: 'scrum', label: 'Give the reporters a line on it', preview: 'An hour. Your reaction runs beside the story; your own party notices who had something to say.' });
  if (beat === 'lastvotes' || beat === 'after') o.push({ id: 'statement', label: 'Put out a statement', preview: 'An hour. What their convention passed, and what it means, in your words.' });
  if (beat === 'after' || beat === 'night') o.push({ id: 'message', label: 'Send a private word to an unhappy delegate', preview: 'An hour. Someone who lost on that floor is asking tonight whether they are in the right party. It may come to nothing; it may not.' });
  return { done: false, options: o };
}

// ------------------------------------------------------------------------------------------------ before the weekend: resolutions and organising
/** Files the player can write a resolution on, with the ways it could pull. */
function resolutionChoices(state, world, conv) {
  const k = conv.party;
  const files = [...liveIssues(state, world).filter((i) => POLES[i.id]).map((i) => fileOf(i.id)), ...EVERGREEN.map((e) => fileOf(e.id))].filter(Boolean).slice(0, 16);
  return files.map((f) => { const mine = sideOf(state, k, f.id), other = mine === 'a' ? 'b' : 'a'; const line = adoptedLine(state, k, f.id); return { id: f.id, title: f.title, line: line ? `Set at ${line.city || 'the last convention'}: to ${line.text}` : `The party's position: to ${vp(f[mine])}`, dirs: [{ id: 'further', label: 'Go further', text: `to ${vp(f[mine])}, in law, within the first session of the next Parliament` }, { id: 'affirm', label: 'Reaffirm the line', text: `to stand by the party's position: to ${vp(f[mine])}` }, { id: 'change', label: 'Change course', text: `to ${vp(f[other])}` }] }; });
}
function resDraft(state, world, conv, key, dir) {
  const f = fileOf(key);
  if (!f) return '';
  const mine = sideOf(state, conv.party, key), other = mine === 'a' ? 'b' : 'a';
  const pole = dir === 'change' ? other : mine;
  const F = convFacts(state, world, conv);
  return `WHEREAS ${f[`why${pole.toUpperCase()}`]};\n\nWHEREAS the ${F.party} Party stands at ${F.poll} per cent in the polls and must say plainly where it stands on ${f.noun};\n\nBE IT RESOLVED that this convention commit the party to ${vp(f[pole])}${dir === 'further' ? ', in law, within the first session of the next Parliament' : dir === 'change' ? ', and that the caucus be asked to speak and vote accordingly' : ''}.`;
}
function speechDraft(state, world, conv) {
  const S = scene(conv);
  return (S.speechDraft ||= speechLines(state, world, { ...conv, id: `${conv.id}-draft`, speech: { stance: 'finesse', band: 'desk' } }, 55).map((l) => l.text).join('\n\n'));
}
function pitchDraft(state, world, conv, b) {
  const c = cityOf(b);
  return `To the national executive: ${c.name} asks to host the convention of ${convDates(conv)}.\n\nThe hall: ${c.hall}, which seats ${num(c.cap)}, with meeting rooms for every workshop. The rooms: ${num(c.rooms)} within walking distance, led by ${c.hotel}. The guarantee: $${num(b.guarantee)}, pledged in writing.\n\nThe reason: ${b.reasons[0] || `the party needs to be seen in ${regionName(c.region)}`}. A convention here says so without a word being spoken.\n\nThe ${c.name} committee, ${b.people.assoc.name} and the riding associations, and ${b.people.wing.name} for the provincial wing, are ready to begin work the day the executive votes.`;
}
/** The organising for and against the leader, as the player may see and join it (own party only). */
function orgView(state, world, conv, role) {
  if (!role.inside) return null;
  const O = conv.org || { player: 0, acts: [] };
  const open = ['order', 'book', 'live'].includes(conv.status) && conv.week - state.week <= LEAD.order && state.phase === 'open' && !conv.vote;
  const left = Math.max(0, 3 - O.acts.filter((a) => a.week === state.week && a.region !== 'the count room').length);
  const capP = (state.player.meters?.caucus || 0) >= 70 || (state.player.posts || []).length ? VOTE.playerCapSenior : VOTE.playerCap;
  return { total: round(O.player || 0, 1), cap: capP, acts: O.acts.slice(-8), open, left, hours: HOURS.organise, exposed: !!O.exposed, leader: role.id === 'leader', regions: REGIONS.map((r) => ({ id: r, label: regionName(r).replace(/^the /, '') })), why: open ? (left ? null : 'Three regions a week is all one organiser can work. More next week.') : conv.vote ? 'The vote has been taken.' : state.phase !== 'open' ? 'The week is done.' : `The delegate lists go out with the order paper, ${Math.max(0, conv.week - LEAD.order - state.week)} week${conv.week - LEAD.order - state.week === 1 ? '' : 's'} from now.` };
}

// ------------------------------------------------------------------------------------------------ the scene
/** The convention as the player sees it now. id: a convention's id, or a party's (its next one), or null (the player's own party's). */
export function convScene(state, world, id = null) {
  ensureConventions(state, world);
  const mineParty = posOf(state) === 'media' ? null : state.player.party;
  const lastOf = (k) => state.conventions.list.filter((c) => c.status === 'held' && c.party === k).slice(-1)[0] || null;
  const recent = (c) => (c && state.week - (c.heldWeek ?? -99) <= 16 ? c : null);
  // with no id: the player's own party's convention (one just held stays in view while its work is open), else the next of any party
  const conv = (id && convById(state, id)) || (id && (pendingConv(state, id) || lastOf(id))) || (mineParty && (recent(lastOf(mineParty)) && !(pendingConv(state, mineParty)?.bids.length) ? lastOf(mineParty) : pendingConv(state, mineParty) || lastOf(mineParty))) || state.conventions.list.filter((c) => !['held', 'cancelled'].includes(c.status)).sort((a, b) => a.week - b.week)[0] || state.conventions.list.slice(-1)[0] || null;
  if (!conv) return { calendar: calendarView(state, world), none: true };
  const role = convRole(state, world, conv);
  const k = conv.party, S = scene(conv);
  const now = state.week === conv.week && !!conv.host && !!conv.done.book;
  const held = conv.status === 'held';
  const out = {
    id: conv.id, party: k, partyName: partyName(state, k), n: conv.n, status: conv.status, stage: STAGE_LABEL[conv.status] || conv.status, week: conv.week, weeksLeft: Math.max(0, conv.week - state.week), dates: convDates(conv), days: convDays(conv), delegates: conv.delegates, small: conv.small,
    role: { id: role.id, label: role.label, own: role.inside, vote: role.vote, hostMayor: role.hostMayor }, host: conv.host ? { ...conv.host } : null, postponed: conv.postponed.slice(-2),
    leader: { id: conv.leaderAtVote || state.parties[k].leaderId, name: nameOf(state, world, conv.leaderAtVote || state.parties[k].leaderId), player: (conv.leaderAtVote || state.parties[k].leaderId) === state.player.id },
    steps: [...MS.map((s) => ({ id: s, label: { bids: 'Bids open', shortlist: 'The shortlist', visit: 'Site visits', award: 'The executive chooses the city', call: 'Call for resolutions', deadline: 'Resolutions close', order: 'The order paper', book: 'The resolutions book' }[s], week: conv.done[s] || conv.ms[s], done: !!conv.done[s] })), { id: 'convention', label: 'The convention', week: conv.week, done: held }],
    news: (conv.news || []).slice(-8).reverse(), calendar: calendarView(state, world),
  };
  // the bid
  if (conv.bids.length || conv.status === 'called') { out.bid = bidView(state, world, conv); const mine = conv.bids.find((b) => b.player && ['lead', 'join'].includes(b.player.role)); if (mine && out.bid.acts.pitch) out.bid.pitchDraft = pitchDraft(state, world, conv, mine); }
  // the resolutions
  if (conv.resolutions.length) {
    const paper = paperOf(conv);
    const show = role.inside || role.id === 'press' || paper.length > 0;
    const list = paper.length ? paper : conv.resolutions.slice().sort((a, b) => b.salience - a.salience);
    out.book = { stage: conv.status, count: conv.resolutions.length, paper: paper.length > 0, items: (show ? list : []).map((x) => resView(state, conv, x)), out: paper.length ? conv.resolutions.filter((x) => x.status === 'out').length : 0, mine: conv.resolutions.find((x) => x.player) ? resView(state, conv, conv.resolutions.find((x) => x.player)) : null, committee: role.inside ? committeeOf(state, world, conv).map((m) => ({ ...m, lobbied: !!conv.comLobby?.[m.key] })) : [] };
    const canWrite = role.inside && role.id !== 'observer' && conv.status === 'resolutions' && !conv.closed && state.phase === 'open';
    out.book.acts = { write: canWrite && !out.book.mine ? { files: resolutionChoices(state, world, conv), hours: HOURS.resolution } : null, writeWhy: role.inside && !out.book.mine ? (conv.closed || !['resolutions'].includes(conv.status) ? 'Resolutions are closed.' : state.phase !== 'open' ? 'The week is done.' : role.id === 'observer' ? 'Resolutions come from members with a vote on the floor.' : null) : null,
      lobby: role.inside && !!out.book.mine && ['resolutions'].includes(conv.status) && state.phase === 'open' && Object.keys(conv.comLobby || {}).length < 3, lobbyWhy: out.book.mine && conv.status !== 'resolutions' ? 'The committee has set the order paper.' : null };
  }
  // the count and the organising
  if (conv.done.book || conv.status === 'order' || conv.vote) { if (!conv.vote) out.estimate = estimate(state, world, conv); out.org = orgView(state, world, conv, role); }
  // the three days
  if (now || held || conv.status === 'live') {
    const beats = beatsOf(conv);
    const at = beats.findIndex((b) => !S.beats[b]);
    const done = at < 0;
    const needAttend = !held && !S.attend && role.id !== 'watch' && role.id !== 'host';
    out.live = { strip: null, mood: null, attend: S.attend, attendOptions: needAttend ? attendOptions(state, world, conv, role) : null, beats: [], current: null, over: done, open: state.phase === 'open' && !held };
    if (role.id === 'host' && !S.attend && !held) out.live.attendOptions = attendOptions(state, world, conv, role).filter((o) => ['all', 'tv'].includes(o.id)).map((o) => (o.id === 'all' ? { ...o, label: 'Go to the hall on Friday to welcome them', hours: HOURS.day + travelHours(state, world, conv), ok: HOURS.day + travelHours(state, world, conv) <= freeHours(state) + 1e-9, preview: 'You sit at the head table for the opening and give the city\'s welcome; the rest you follow in the coverage.' } : { ...o, label: 'Send a letter of welcome and follow the coverage', hours: 0, ok: true, why: null, preview: 'An alderman reads your letter.' }));
    beats.forEach((b, i) => { if (S.beats[b]) { const T = tell(state, world, conv, b, role); out.live.beats.push({ id: b, title: beatTitle(conv, b), day: dayOfBeat(b), dayName: dayName(dayOfBeat(b)), ...T, choice: S.beats[b].choice ? true : false }); } });
    if (!done && !held && !needAttend && !out.live.attendOptions && state.phase === 'open') {
      const b = beats[at];
      out.live.current = ahead(state, world, conv, b, role);
      const key = keyResolutions(conv).length;
      out.live.strip = `${dayName(dayOfBeat(b))} · ${cap(conv.host.hall.replace(/^the /, ''))} · ${/^plenary/.test(b) ? `Resolution ${+b.slice(7) + 1} of ${key}` : beatTitle(conv, b)}`;
      out.live.day = dayOfBeat(b);
    } else if (!done && !held && state.phase !== 'open') out.live.closed = 'The week is over: what was left of the convention went on without you.';
    out.live.mood = hallMood(state, world, conv);
    out.live.moodWord = moodWord(out.live.mood);
    if (held) out.live.over = true;
    out.live.left = done ? 0 : beats.length - at;
    out.live.warn = !done && !held && S.attend && S.attend !== 'tv' ? `If you end the turn now, the rest of the convention goes on without you: ${role.vote ? 'your ballot is not cast' : role.id === 'leader' ? 'the hall votes without hearing you' : 'you take no further part'}.` : null;
  }
  if (conv.vote) {
    const v = conv.vote;
    out.vote = { approve: v.approve, disapprove: v.disapprove, valid: v.valid, spoiled: v.spoiled, pct: v.pct, band: v.band, bandLabel: { out: '50 per cent or less: the leader is out', weak: 'Under 70: a leader in this band usually resigns', safe: '70 or more: confirmed' }[v.band], members: v.members, caucus: v.caucus, count: countLines(state, world, conv), reasons: (v.terms || []).slice(0, 6).map((t) => ({ sign: t.value >= 0 ? '+' : '−', text: t.label })), yours: role.inside ? v.playerMark : null, speech: conv.speech ? { band: conv.speech.band, stance: conv.speech.stance, unheard: !!conv.speech.unheard } : null };
    const am = conv.aftermath;
    if (am) { out.aftermath = { decision: am.decision, text: aftermathText(state, world, conv), challengers: (am.challengers || []).map((c) => c.name), interim: am.interimName || null, raceId: am.raceId || null, caretaker: !!am.caretaker };
      if (am.decision === 'player_pending' && am.leader === state.player.id) out.aftermath.choice = { advice: leaderAdvice(state, world, conv), options: [{ id: 'resign', label: 'Resign', preview: 'You stay until the party has chosen, then go back to being a member. Your character and your seat are unchanged.' }, { id: 'rerun', label: 'Resign and run again', preview: 'Open the race and stand in it. You start as the best-known name; every rival will quote the number.' }, { id: 'stay', label: 'Stay', preview: `Your standing in the party falls to about ${Math.max(5, Math.round(v.pct - 25))} of 100, the caucus is weaker, ${listOf((am.challengers || []).map((c) => c.name)) || 'your critics'} organise, and the next vote starts three points lower.` }] }; }
  }
  if (held) { out.lines = Object.entries(state.parties[k].lines || {}).filter(([, l]) => l.convId === conv.id).map(([key, l]) => ({ title: l.title, text: l.text, pct: l.pct, bound: l.bound, ignored: !!l.ignored, honoured: !!l.honoured, plank: l.plank || null, public: conv.resolutions.find((x) => x.key === key && x.public)?.public || null })); out.followups = role.inside ? (conv.followups || []).map((f) => ({ id: f.id, kind: f.kind, title: f.title, text: f.text, hours: f.hours, due: f.due, weeksLeft: Math.max(0, f.due - state.week), done: f.done || null, choose: ['honour', 'answer'].includes(f.kind), late: state.week > f.due })) : []; out.memory = role.inside ? (conv.memory || []).slice(0, 8) : []; out.absent = !!conv.absent; }
  return out;
}

// ------------------------------------------------------------------------------------------------ acting
function spend(state, hours) {
  if (hours > freeHours(state) + 1e-9) return `Needs ${hours} free hours this week; you have ${Math.max(0, round(freeHours(state), 1))}.`;
  const h = state.player.hours;
  h.cardHours = (h.cardHours || 0) + hours;
  return null;
}
const DAY_WHAT = ['the opening, the workshops and the suites', 'the plenary and the count rooms', 'the last votes, the speech and the ballot'];
/**
 * The player acts. act: 'attend' (arg: mode); 'beat' (arg: the option id; arg2: {band, text, region, res, act});
 * 'next'; 'org' (arg: 'save'|'sink', arg2: {region, quiet}); 'resolution' / 'res-lobby'; 'decide'; 'follow'; the
 * press's 'work' and 'file'; an outsider's 'react'; anything else is a move in the bid (conventions.bidAct).
 */
export function convAct(state, world, id, act, arg = null, arg2 = null) {
  const conv = convById(state, id);
  if (!conv) return { ok: false, error: 'No such convention.' };
  const role = convRole(state, world, conv);
  const S = scene(conv), k = conv.party, pn = partyName(state, k);
  if (act === 'decide') return leaderChoice(state, world, id, arg);
  if (act === 'follow') return followAct(state, world, id, arg, arg2, (h) => spend(state, h));
  if (state.phase !== 'open') return { ok: false, error: 'The week is done. Go on to the next turn first.' };
  if (act === 'attend') {
    if (state.week !== conv.week || !conv.host) return { ok: false, error: `The convention opens on ${longDate(convDays(conv)[0])}.` };
    if (conv.status === 'held') return { ok: false, error: 'The convention is over.' };
    if (S.attend) return { ok: false, error: 'You have made your arrangements.' };
    const o = (role.id === 'host' ? convScene(state, world, id).live.attendOptions : attendOptions(state, world, conv, role)).find((x) => x.id === arg);
    if (!o) return { ok: false, error: 'Choose how much of the convention to attend.' };
    if (!o.ok) return { ok: false, error: o.why };
    const err = o.hours ? spend(state, o.hours) : null;
    if (err) return { ok: false, error: err };
    S.attend = arg; S.hours = o.hours;
    // the days not attended go by without the player
    const from = role.id === 'host' ? 0 : o.from;
    for (const b of beatsOf(conv)) if (dayOfBeat(b) < from) runBeat(state, world, conv, b, null);
    if (role.id === 'host' && arg === 'tv') S.attend = 'tv';
    logLive(state, { kind: 'convention', what: arg === 'tv' ? `followed the ${pn} policy convention in ${conv.host.name} ${role.id === 'press' ? 'from the newsroom' : 'on television'}` : `went to ${conv.host.name} for ${arg === 'all' ? 'all three days' : arg === 'weekend' ? 'the Saturday and Sunday' : 'the Sunday'} of the ${pn} policy convention (${role.label.charAt(0).toLowerCase()}${role.label.slice(1)})` });
    return { ok: true, text: arg === 'tv' ? 'You will follow it from a distance.' : `${o.hours} hours set aside for ${conv.host.name}: ${DAY_WHAT.slice(from).join('; ')}.` };
  }
  if (act === 'beat' || act === 'next') {
    if (state.week !== conv.week || !conv.host || !conv.done.book) return { ok: false, error: `The convention opens on ${longDate(convDays(conv)[0])}.` };
    if (conv.status === 'held') return { ok: false, error: 'The convention is over.' };
    if (!S.attend && role.id !== 'watch') return { ok: false, error: 'Decide first whether you are going.' };
    const beats = beatsOf(conv);
    const b = beats.find((x) => !S.beats[x]);
    if (!b) return { ok: false, error: 'The convention is over.' };
    const present = S.attend && S.attend !== 'tv' && role.id !== 'watch';
    let choice = null;
    if (act === 'beat' && arg && arg !== 'pass') {
      if (!present) return { ok: false, error: role.id === 'watch' ? 'You are not a delegate of this party: you can watch, and react.' : 'You are watching on television: you take no part.' };
      choice = parseChoice(state, world, conv, role, b, String(arg), arg2 || {});
      if (choice.error) return { ok: false, error: choice.error };
    }
    // a host mayor from outside the party takes part in Friday's opening only
    if (role.id === 'host' && b !== 'arrive') choice = null;
    const B = runBeat(state, world, conv, b, choice);
    if (b === 'speech' && choice?.text) S.speechText = String(choice.text).slice(0, 9000);
    const T = tell(state, world, conv, b, role);
    record(state, world, conv, role, b, B, T, choice);
    if (b === beats[beats.length - 1]) finishConvention(state, world, conv);
    return { ok: true, beat: b, text: T?.you || T?.summary || 'Done.', won: /^plenary/.test(b) && choice && B.result ? ((['for', 'bloc_for'].includes(choice.act) || (choice.act === 'organise' && choice.side !== 'against') || (choice.act === 'defend' && B.result && conv.resolutions.find((x) => x.id === B.res)?.leaderSide > 0)) === B.result.carried) : null, result: B.result || null, vote: B.vote || null };
  }
  if (act === 'work' || act === 'file') {
    if (role.id !== 'press' || !S.attend || S.attend === 'tv') return { ok: false, error: 'That is the work of a reporter in the hall.' };
    const beats = beatsOf(conv), b = beats.find((x) => !S.beats[x]) || 'after';
    const F = convFacts(state, world, conv);
    if (act === 'work') {
      const P = PRESS[/^plenary/.test(b) ? 'plenary' : b];
      if (!P || S.pressActs?.[b]) return { ok: false, error: 'You have worked this hour already.' };
      (S.pressActs ||= {})[b] = true;
      applyDelta(state, { path: 'press', amount: 0.4, reason: `Reporting at the ${pn} convention`, source: 'live', kind: 'event' });
      const text = P.text(F);
      logLive(state, { kind: 'convention', what: `${P.label.charAt(0).toLowerCase()}${P.label.slice(1)} at the ${pn} convention in ${F.city}`, how: text });
      return { ok: true, text };
    }
    const day = dayOfBeat(b);
    if (S.filed?.[day]) return { ok: false, error: 'You have filed today.' };
    const notes = Object.keys(S.pressActs || {}).filter((x) => dayOfBeat(x) === day).length;
    const r = rngFrom(state.seed, conv.id, 'file', day);
    const good = attr(state, 'media') + notes * 1.5 + r.normal(0, 1.5) >= 6;
    (S.filed ||= {})[day] = true;
    applyDelta(state, { path: 'press', amount: good ? 1.6 : 0.6, reason: `Filed from the ${pn} convention`, source: 'live', kind: 'event' });
    applyDelta(state, { path: 'profile', amount: good ? 1 : 0.3, reason: `Filed from the ${pn} convention`, source: 'live', kind: 'event' });
    const text = good ? `Your ${dayName(day)} story leads the paper's convention page, with ${notes ? `${notes === 1 ? 'the detail' : 'the details'} nobody else had` : 'a clean account of the day'}. The desk sends one word: "More."` : `Your ${dayName(day)} story runs on the inside pages, a competent account of what the wire also had.${notes ? '' : ' The desk asks, mildly, what you did all day.'}`;
    logLive(state, { kind: 'convention', won: good ? true : null, what: `filed the ${dayName(day)} story from the ${pn} convention in ${F.city}`, how: text });
    return { ok: true, text };
  }
  if (act === 'react') {
    if (!['watch', 'host'].includes(role.id)) return { ok: false, error: 'You are inside the hall: say it there.' };
    const beats = beatsOf(conv), b = beats.find((x) => !S.beats[x]) || 'after', day = dayOfBeat(b);
    if (S.reacts?.[day]) return { ok: false, error: 'One reaction a day is what the reporters will use.' };
    const err = spend(state, 1);
    if (err) return { ok: false, error: err };
    (S.reacts ||= {})[day] = arg;
    const F = convFacts(state, world, conv), p = state.player;
    const fr = floorRecord(conv);
    let text = '';
    const mineParty = posOf(state) !== 'media' && p.party !== 'OTH';
    if (arg === 'scrum') { applyDelta(state, { path: 'press', amount: 0.6, reason: `Reacted to the ${pn} convention`, source: 'live', kind: 'event' }); if (mineParty) applyDelta(state, { path: 'partyBase', amount: 0.5, reason: `Had a line on the ${pn} convention`, source: 'live', kind: 'event' }); text = `Your line runs in the fourth paragraph of tomorrow's story: the ${F.nick} "${fr.losses ? 'cannot agree among themselves, and want to run the country' : 'have passed fine words; we will see what they do with them'}".`; }
    else if (arg === 'statement') { applyDelta(state, { path: 'profile', amount: 0.5, reason: `Statement on the ${pn} convention`, source: 'live', kind: 'event' }); if (mineParty) applyDelta(state, { path: 'partyBase', amount: 0.8, reason: `Statement on the ${pn} convention`, source: 'live', kind: 'event' }); text = `Your statement goes out on the wire within the hour. Two papers use it; your own party's research office asks for a copy.`; }
    else if (arg === 'message') { const sore = fr.lost[0]?.sponsor || paperOf(conv).find((x) => x.result && !x.result.carried)?.sponsor || null; const r = rngFrom(state.seed, conv.id, 'message', day); const ok = sore && r.chance(0.25 + attr(state, 'backroom') * 0.04); if (mineParty && ok) applyDelta(state, { path: 'partyBase', amount: 1.5, reason: `A ${pn} riding president is listening`, source: 'live', kind: 'event' }); text = sore ? (ok ? `${sore.name}, whose resolution on ${paperOf(conv).find((x) => x.sponsor === sore)?.noun || 'the file'} went down, wrote back the same night: "I am not leaving. But I will have coffee." It is a beginning.` : `${sore.name} did not answer. A convention's losers go home angry at their own party, which is not the same as being ready for another.`) : 'Nobody on that floor lost badly enough to be listening tonight.'; }
    else return { ok: false, error: 'Choose a reaction.' };
    logLive(state, { kind: 'convention', what: `${{ scrum: 'gave reporters a line on', statement: 'put out a statement on', message: 'sent a private word to an unhappy delegate at' }[arg]} the ${pn} policy convention in ${F.city}`, how: text, private: arg === 'message' });
    return { ok: true, text };
  }
  if (act === 'org') {
    if (!role.inside) return { ok: false, error: 'Organising delegates is for members of the party.' };
    const V = orgView(state, world, conv, role);
    if (!V.open) return { ok: false, error: V.why || 'Not now.' };
    if (!V.left) return { ok: false, error: V.why };
    const side = arg === 'sink' ? 'sink' : 'save';
    if (role.id === 'leader' && side === 'sink') return { ok: false, error: 'You are the leader.' };
    const o = arg2 || {};
    const region = REGIONS.includes(o.region) ? o.region : REGIONS[0];
    const err = spend(state, HOURS.organise);
    if (err) return { ok: false, error: err };
    const O = (conv.org ||= { player: 0, acts: [] });
    const r = rngFrom(state.seed, conv.id, 'org', state.week, O.acts.length);
    const home = homeCity(state, world)?.region === region;
    const g = round(clamp(0.3 + (attr(state, 'organization') - 3) * 0.12 + (home ? 0.2 : 0) + ((state.player.meters.caucus || 30) - 30) / 200 + r.range(0, 0.3), 0.3, 1.2) * (o.quiet ? VOTE.quiet : 1), 2);
    O.player = round(clamp((O.player || 0) + (side === 'save' ? g : -g), -V.cap, V.cap), 2);
    O.acts.push({ week: state.week, side, region, quiet: !!o.quiet, pts: g });
    if (o.quiet && r.chance(VOTE.exposure)) O.exposed = true;
    if (!o.quiet) O.open = side;
    const text = `${side === 'save' ? `Four hours on the telephone to ${regionName(region)}: riding presidents, delegate chairmen, the people who fill the buses. You make ${conv.leaderName || nameOf(state, world, state.parties[k].leaderId)}'s case` : `Four hours on the telephone to ${regionName(region)}, asking delegates whether they can win another election behind this leader`}${o.quiet ? ', and ask each of them to keep your name out of it' : ''}. About ${g} of a point${O.exposed && o.quiet ? '. One of them repeated the call to the leader\'s office: you have been seen' : ''}.`;
    logLive(state, { kind: 'convention', private: !!o.quiet && !O.exposed, what: `organised delegates in ${regionName(region)} ${side === 'save' ? 'for' : 'against'} the leader before the ${pn} convention${o.quiet ? ' (quietly)' : ''}`, how: `Worth about ${g} of a point on the approval vote.` });
    return { ok: true, text };
  }
  if (act === 'resolution') {
    const o = arg2 || {};
    if (!role.inside || role.id === 'observer') return { ok: false, error: 'Resolutions come from members with a vote on the floor.' };
    if (conv.status !== 'resolutions' || conv.closed) return { ok: false, error: 'Resolutions are closed.' };
    if (conv.resolutions.some((x) => x.player)) return { ok: false, error: 'You have filed your resolution.' };
    const f = fileOf(arg);
    if (!f) return { ok: false, error: 'Choose a file.' };
    if (!o.skipHours) { const err = spend(state, HOURS.resolution); if (err) return { ok: false, error: err }; }
    const mine = sideOf(state, k, f.id), other = mine === 'a' ? 'b' : 'a';
    const dir = ['further', 'affirm', 'change'].includes(o.dir) ? o.dir : 'further';
    const stance = dir === 'further' ? 1 : dir === 'affirm' ? 0 : -1;
    const band = o.band || 'desk';
    const bonus = { triumph: 1.6, success: 1, desk: 0.4, muddle: 0, flop: -0.6, backfire: -0.8 }[band] ?? 0.4;
    const r = rngFrom(state.seed, conv.id, 'player-res');
    const p = state.player;
    const x = { id: `r${conv.resolutions.length + 1}`, key: f.id, issueId: f.dated ? f.id : null, title: `${f.title}: ${{ further: 'go further', affirm: 'reaffirmation', change: 'a change of course' }[dir]}`, short: f.title, noun: f.noun, clause: dir === 'further' ? `${vp(f[mine])}, in law, within the first session of the next Parliament` : dir === 'affirm' ? `stand by the party's position: to ${vp(f[mine])}` : `${vp(f[other])}`, pole: dir === 'change' ? other : mine, stance, kind: 'policy', sponsor: { wing: 'player', name: p.name, role: role.id === 'caucus' ? 'caucus' : role.id === 'leader' ? 'the leader' : 'delegate', region: homeCity(state, world)?.region || 'Ontario' }, leaderSide: role.id === 'leader' ? 1 : stance === 0 ? 1 : stance > 0 ? 0 : -1,
      memberLean: round(clamp(WINGS.player.member + (stance === 0 ? 0.25 : stance > 0 ? 0.3 : -0.3) + bonus * 0.2 + r.normal(0, 0.12), -1, 1), 2), caucusLean: round(clamp((stance === 0 ? 0.5 : stance > 0 ? -0.2 : -0.4) + (role.id === 'caucus' ? 0.2 : 0) + bonus * 0.1 + r.normal(0, 0.12), -1, 1), 2), salience: round(clamp(2.8 + bonus + (p.meters.profile || 0) / 40, 1, 5), 1), room: { economy: 'economy', energy: 'energy', unity: 'nation', west: 'nation', atlantic: 'economy', social: 'social', world: 'world', house: 'party' }[f.topic] || 'economy', status: 'pool', player: true, band, bandBonus: bonus, text: String(o.text || '').slice(0, 2400) };
    conv.resolutions.push(x);
    logLive(state, { kind: 'convention', won: ['triumph', 'success'].includes(band) ? true : ['flop', 'backfire'].includes(band) ? false : null, what: `filed a resolution on ${f.noun} for the ${pn} policy convention (${x.title.split(': ')[1]})`, quote: o.text || null, how: `The resolutions committee's first reading: ${{ triumph: 'the best-drafted text in the book', success: 'a strong text', desk: 'a workmanlike text', muddle: 'a text that needs work', flop: 'a text that will struggle', backfire: 'a text that will struggle' }[band]}.` });
    return { ok: true, text: `Your resolution is in the book: that the party ${x.clause.replace(/^stand by/, 'stand by')}. The committee sets the order paper the week of ${longDate(weekStart(conv.ms.order), false)}; three of its members will take a call.` };
  }
  if (act === 'res-lobby') {
    const mineR = conv.resolutions.find((x) => x.player);
    if (!mineR) return { ok: false, error: 'File a resolution first.' };
    if (conv.status !== 'resolutions') return { ok: false, error: 'The committee has set the order paper.' };
    const m = committeeOf(state, world, conv).find((x) => x.key === arg);
    if (!m) return { ok: false, error: 'No such member of the committee.' };
    conv.comLobby ||= {};
    if (conv.comLobby[m.key]) return { ok: false, error: `You have spoken to ${m.name}.` };
    if (Object.keys(conv.comLobby).length >= 3) return { ok: false, error: 'Three calls to the committee is the limit before it is called pressure.' };
    const err = spend(state, 2);
    if (err) return { ok: false, error: err };
    const r = rngFrom(state.seed, conv.id, 'com', m.key);
    const g = round(clamp(0.3 + (attr(state, 'backroom') - 3) * 0.12 + r.range(0, 0.4), 0.2, 0.9), 2);
    conv.comLobby[m.key] = g;
    mineR.lobby = round(Math.min(2, (mineR.lobby || 0) + g), 2);
    const text = g >= 0.6 ? `${m.name} read your text while you were on the line and said it would be "hard to leave off the paper". From the ${m.role.replace('of the resolutions committee', '').trim()}, that is a promise.` : `${m.name} listened and said the committee has ${conv.resolutions.length} texts and room for ${conv.small ? 'five' : 'nine'}. "I will remember that you called."`;
    logLive(state, { kind: 'convention', private: true, what: `lobbied ${m.name} of the ${pn} resolutions committee for a place on the order paper`, how: text });
    return { ok: true, text };
  }
  return bidAct(state, world, id, act, arg, arg2);
}
function parseChoice(state, world, conv, role, b, arg, o) {
  const [head, tail] = arg.split(':');
  if (b === 'arrive') { if (head === 'welcome') return role.hostMayor ? { how: 'welcome', tone: tail || 'warm' } : { error: 'Only the host mayor welcomes the hall.' }; if (!role.inside) return { error: 'You are not in the hall.' }; return { how: head }; }
  if (b === 'workshops') { if (!role.floor) return { error: 'Observers do not speak in the workshops.' }; const x = paperOf(conv).find((y) => y.id === head && y.status === 'paper'); if (!x || !['speak_for', 'speak_against', 'amend', 'merge', 'table'].includes(tail)) return { error: 'Choose a resolution and what to do about it.' }; return { res: x.id, act: tail, room: x.room }; }
  if (b === 'suites') { if (!role.inside) return { error: 'The suites are for the party and its guests.' }; const v = arg.split(',').filter((id) => SUITES.some((s) => s.id === id) && !(id === 'leader' && role.id === 'leader')).slice(0, 2); if (!v.length) return { error: 'Choose a suite or two.' }; return { visits: v }; }
  if (/^plenary/.test(b)) {
    if (!role.floor) return { error: 'Observers have no voice on the floor.' };
    const x = keyResolutions(conv)[+b.slice(7)];
    if (!x) return { error: 'Nothing is before the hall.' };
    if (['for', 'against'].includes(head)) return { act: head, band: o.band || null, text: o.text || null };
    if (['defend', 'embarrass'].includes(head)) return x.leaderSide && role.id !== 'leader' ? { act: head, band: o.band || null, text: o.text || null } : { error: 'The leader\'s office has taken no side on this one.' };
    if (head === 'amend') return x.stance !== 0 ? { act: 'amend' } : { error: 'There is nothing in it to soften.' };
    if (head === 'broker') return { act: 'broker' };
    if (head === 'organise') return { act: 'organise', side: tail === 'against' ? 'against' : 'for', region: REGIONS.includes(o.region) ? o.region : conv.host.region };
    if (['bloc_for', 'bloc_against'].includes(head)) return role.bloc ? { act: head } : { error: 'Only the affiliates\' delegate holds that card.' };
    return { error: 'Not possible.' };
  }
  if (b === 'night') { if (!role.inside) return { error: 'You are not in the hotel.' }; if (!['save', 'sink'].includes(head)) return { error: 'Choose a room.' }; if (role.id === 'leader' && head === 'sink') return { error: 'You are the leader.' }; return { room: head, quiet: tail === 'quiet' }; }
  if (b === 'speech') { if (role.id !== 'leader') return { error: 'Only the leader speaks now.' }; if (!STANCES.some((s) => s.id === head)) return { error: 'Choose how to meet what the convention did.' }; return { stance: head, band: o.band || 'desk', written: !!o.text, text: o.text || null }; }
  if (b === 'ballot') { if (!role.vote) return { error: 'You have no ballot.' }; if (!['approve', 'disapprove', 'abstain'].includes(head)) return { error: 'Approve, disapprove, or leave it blank.' }; return { mark: head, bloc: !!role.bloc }; }
  return { error: 'There is nothing to choose here.' };
}
/** Write what the player just did (and saw) into the live record the game master reads. */
function record(state, world, conv, role, b, B, T, choice) {
  const pn = partyName(state, conv.party), city = conv.host.name;
  const own = role.inside;
  if (/^plenary/.test(b) && B.result) {
    const x = conv.resolutions.find((y) => y.id === B.res);
    const verb = !choice ? 'watched the debate on' : { for: 'spoke at the microphone for', against: 'spoke at the microphone against', defend: 'defended the leadership at the microphone on', embarrass: 'attacked the leadership\'s position at the microphone on', amend: 'moved an amendment to', broker: 'brokered a compromise on', organise: `organised the ${regionName(choice.region || 'Ontario')} tables ${choice.side === 'against' ? 'against' : 'for'}`, bloc_for: 'cast the affiliated unions\' card for', bloc_against: 'cast the affiliated unions\' card against' }[choice.act] || 'watched the debate on';
    logLive(state, { kind: 'convention', won: choice && own ? T?.you && B.result ? ((['for', 'bloc_for', 'broker'].includes(choice.act) || (choice.act === 'organise' && choice.side !== 'against')) ? B.result.carried : ['against', 'bloc_against'].includes(choice.act) ? !B.result.carried : null) : null : null, topic: x.noun, what: `${verb} resolution ${x.no} (${x.title.toLowerCase()}) at the ${pn} convention in ${city}`, quote: choice?.text || null, how: `${x.result.carried ? 'Carried' : 'Lost'}, ${x.result.pct} per cent${x.result.atOdds ? '; the caucus and the members voted on opposite sides' : ''}.` });
  } else if (b === 'workshops' && choice) logLive(state, { kind: 'convention', what: `took part in the ${WORKSHOPS[choice.room]?.toLowerCase() || 'policy'} workshop at the ${pn} convention in ${city}`, how: T?.you || null });
  else if (b === 'suites' && choice) logLive(state, { kind: 'convention', private: true, what: `spent Friday night in the hospitality suites of the ${pn} convention (${listOf((B.visits || []).map((v) => SUITES.find((s) => s.id === v)?.label.replace(/^The /, 'the ') || v))})` });
  else if (b === 'night' && choice) logLive(state, { kind: 'convention', private: !!choice.quiet && !B.exposed, what: `worked the ${choice.room === 'save' ? 'leader\'s count room' : 'count room of the leader\'s opponents'} on the Saturday night of the ${pn} convention${choice.quiet ? ' (quietly)' : ''}`, how: B.exposed ? 'It was noticed.' : null });
  else if (b === 'arrive' && choice?.how === 'welcome') logLive(state, { kind: 'convention', what: `welcomed the ${pn} convention to ${city} as its mayor`, how: choice.tone === 'pointed' ? 'The welcome carried a request for the city.' : 'The hall gave its host a warm hand.' });
  else if (b === 'speech' && role.id === 'leader') logLive(state, { kind: 'convention', won: ['triumph', 'success'].includes(conv.speech.band) ? true : ['flop', 'muddle', 'backfire'].includes(conv.speech.band) ? false : null, what: conv.speech.unheard ? `did not give the leader's speech to the ${pn} convention in ${city}` : `gave the leader's speech to the ${pn} convention in ${city} (${{ embrace: 'embracing what the floor had passed', finesse: 'finessing what the floor had passed', defy: 'defying the floor' }[conv.speech.stance]})`, quote: choice?.text || null, how: conv.speech.unheard ? 'The hall voted without hearing its leader.' : speechVerdict(conv.speech.band) });
  else if (b === 'ballot' && choice && own) logLive(state, { kind: 'convention', private: true, what: `marked a ballot on the leader at the ${pn} convention: ${choice.mark}` });
}

// ------------------------------------------------------------------------------------------------ written pieces (judged)
const WRITE = { pitch: { kind: 'convention_pitch', min: 60 }, resolution: { kind: 'convention_resolution', min: 30 }, floor: { kind: 'convention_floor', min: 25 }, speech: { kind: 'leader_speech', min: 120 } };
/** May the player write this now? what: 'pitch' | 'resolution' | 'floor' | 'speech'. Returns {ok, kind, hours, issue, min} or {ok: false, error}. */
export function writeCheck(state, world, id, what, opts = {}) {
  const conv = convById(state, id), W = WRITE[what];
  if (!conv || !W) return { ok: false, error: 'No such piece.' };
  if (state.phase !== 'open') return { ok: false, error: 'The week is done. Go on to the next turn first.' };
  const role = convRole(state, world, conv), S = scene(conv);
  const beat = beatsOf(conv).find((x) => !S.beats[x]);
  if (what === 'pitch') {
    const mine = conv.bids.find((b) => b.player && ['lead', 'join'].includes(b.player.role));
    if (!mine || mine.status === 'cut') return { ok: false, error: 'You are not on a bid committee.' };
    if (mine.player.pitchBand) return { ok: false, error: 'The pitch has gone in.' };
    if (!['bidding', 'shortlist'].includes(conv.status)) return { ok: false, error: 'The executive has stopped reading pitches.' };
    return { ok: true, kind: W.kind, hours: HOURS.pitch, min: W.min, issue: null };
  }
  if (what === 'resolution') {
    if (!role.inside || role.id === 'observer') return { ok: false, error: 'Resolutions come from members with a vote on the floor.' };
    if (conv.status !== 'resolutions' || conv.closed) return { ok: false, error: 'Resolutions are closed.' };
    if (conv.resolutions.some((x) => x.player)) return { ok: false, error: 'You have filed your resolution.' };
    if (!fileOf(opts.key)) return { ok: false, error: 'Choose a file.' };
    return { ok: true, kind: W.kind, hours: HOURS.resolution, min: W.min, issue: fileOf(opts.key).dated ? opts.key : null };
  }
  if (state.week !== conv.week || conv.status === 'held' || !S.attend || S.attend === 'tv') return { ok: false, error: 'You are not in the hall.' };
  if (what === 'floor') {
    if (!/^plenary/.test(beat || '') || !role.floor) return { ok: false, error: 'There is no microphone open to you now.' };
    const x = keyResolutions(conv)[+beat.slice(7)];
    if (!['for', 'against', 'defend', 'embarrass'].includes(opts.act)) return { ok: false, error: 'Speak for it or against it.' };
    return { ok: true, kind: W.kind, hours: 0, min: W.min, issue: x?.issueId || null };
  }
  if (beat !== 'speech' || role.id !== 'leader') return { ok: false, error: 'It is not your speech to give.' };
  if (!STANCES.some((s) => s.id === opts.stance)) return { ok: false, error: 'Choose how to meet what the convention did.' };
  return { ok: true, kind: W.kind, hours: 0, min: W.min, issue: null };
}
/** The piece has been judged: put its band to work. */
export function writeApply(state, world, id, what, band, text, opts = {}) {
  const conv = convById(state, id);
  if (what === 'pitch') { const err = spend(state, HOURS.pitch); if (err) return { ok: false, error: err }; const b = applyPitch(state, world, conv, band, text); return { ok: !!b, band, text: `The pitch for ${cityOf(b).name} is with the executive: ${{ triumph: 'the best in the file, and they are saying so', success: 'a strong pitch', desk: 'a workmanlike pitch', muddle: 'a muddled pitch; it will not help much', flop: 'it has hurt the bid', backfire: 'it has hurt the bid' }[band] || 'received'}.` }; }
  if (what === 'resolution') return { ...convAct(state, world, id, 'resolution', opts.key, { dir: opts.dir, band, text }), band };
  if (what === 'floor') return { ...convAct(state, world, id, 'beat', opts.act, { band, text }), band };
  return { ...convAct(state, world, id, 'beat', opts.stance, { band, text }), band };
}
/** A first draft from the staff (or the committee's secretary), for the player to rewrite. */
export function writeDraft(state, world, id, what, opts = {}) {
  const conv = convById(state, id);
  if (!conv) return '';
  if (what === 'pitch') { const mine = conv.bids.find((b) => b.player && ['lead', 'join'].includes(b.player.role)); return mine ? pitchDraft(state, world, conv, mine) : ''; }
  if (what === 'resolution') return resDraft(state, world, conv, opts.key, opts.dir || 'further');
  if (what === 'speech') return speechDraft(state, world, conv);
  if (what === 'floor') { const S = scene(conv); const beat = beatsOf(conv).find((x) => !S.beats[x]) || ''; const x = /^plenary/.test(beat) ? keyResolutions(conv)[+beat.slice(7)] : null; if (!x) return ''; const L = playerLines(conv, x); const side = opts.act === 'against' || (opts.act === 'defend' && x.leaderSide < 0) || (opts.act === 'embarrass' && x.leaderSide > 0) ? 'against' : 'for'; return L[side]; }
  return '';
}

// ------------------------------------------------------------------------------------------------ what is on, and where things stand
/** Entries for the "On now" list: bids, books and conventions in play. */
export function conventionNow(state, world) {
  ensureConventions(state, world);
  const out = [], p = state.player;
  const mineParty = posOf(state) === 'media' ? null : p.party;
  for (const c of state.conventions.list) {
    if (c.status === 'cancelled') continue;
    const own = c.party === mineParty, pn = partyName(state, c.party);
    const href = `#convention/${c.id}`;
    if (c.status === 'held') {
      const pend = c.aftermath?.decision === 'player_pending' && c.aftermath.leader === p.id;
      const fol = own && (c.followups || []).some((f) => !f.done && state.week <= f.due);
      if (state.week - c.heldWeek <= 2 || pend) out.push({ id: c.id, href, label: `${pn} convention, ${c.host?.name}: ${c.vote?.pct} per cent`, note: pend ? 'The decision is yours: resign, run again, or stay.' : c.vote?.band === 'out' ? 'The leader is out. See the count and what followed.' : c.vote?.band === 'weak' ? 'A wounded leader. See the count and what followed.' : 'The leader is confirmed. See the count and the resolutions.', urgent: !!pend });
      else if (fol) out.push({ id: c.id, href, label: `After ${c.host?.name}: work the convention left you`, note: `${(c.followups || []).filter((f) => !f.done && state.week <= f.due).length} task${(c.followups || []).filter((f) => !f.done).length === 1 ? '' : 's'} open.`, urgent: false });
      continue;
    }
    const t = c.week - state.week;
    if (t <= 0 && c.host && c.done.book) { const S = c.scene || {}; const left = beatsOf(c).some((b) => !S.beats?.[b]); out.push({ id: c.id, href, label: `${pn} convention, live from ${c.host.name}`, note: own ? (!S.attend ? 'Three days in the hall, or the television special: your choice, and your hours.' : left ? 'The convention is in session. Your next move is waiting.' : 'It is over. See the count.') : 'Watch it day by day: the floor fights, the speech, the count.', urgent: state.phase === 'open' && left && (own || !S.attend) }); continue; }
    if (['bidding', 'shortlist', 'visited'].includes(c.status)) {
      const R = bidRole(state, world, c);
      const mine = !!R.mine, can = R.canBid && !mine && (c.status === 'bidding' || c.bids.some((b) => b.city === R.home?.id && b.status !== 'cut'));
      if (own || mine || R.mayor || R.press || R.lobbyist) out.push({ id: `${c.id}-bid`, href, label: `The ${pn} convention: ${c.status === 'bidding' ? `${c.bids.length} cities are bidding` : c.status === 'shortlist' ? 'the shortlist is out' : 'the executive votes next'}`, note: mine ? (c.status === 'visited' ? `The executive votes in ${Math.max(1, c.ms.award - state.week)} week${c.ms.award - state.week === 1 ? '' : 's'}: count the board.` : `${cityOf(R.mine).name}'s bid needs you.`) : R.execSeat ? 'You have a vote on the executive.' : R.leader ? 'The executive is waiting to hear whether the leader has a preference.' : can ? `${R.home.name} could have it. Put the city forward.` : R.press ? 'A contest worth a story.' : 'Follow the contest, or back a city.', urgent: state.phase === 'open' && (mine || can || (!!R.execSeat && c.status !== 'bidding' && !c.playerVote)) });
      continue;
    }
    const canWrite = own && !['observer', 'watch', 'host'].includes(convRole(state, world, c).id);
    if (canWrite && c.status === 'resolutions' && !c.closed) out.push({ id: `${c.id}-res`, href, label: `The ${pn} convention: resolutions are open`, note: c.resolutions.some((x) => x.player) ? 'Your resolution is filed. Lobby the committee for a place on the order paper.' : `Write a resolution for ${c.host?.name || 'the convention'} before the book closes.`, urgent: state.phase === 'open' && !c.resolutions.some((x) => x.player) && c.ms.deadline - state.week <= 2 });
    else if (c.host && t <= 8) out.push({ id: c.id, href, label: `${pn} convention in ${c.host.name}, ${t} week${t === 1 ? '' : 's'} away`, note: own ? (c.done.order ? 'The order paper is out and the delegates are being counted, for the leader and against.' : 'The resolutions committee is at work.') : 'The order paper and the count, as the papers have them.', urgent: false });
  }
  return out;
}
/** Where the conventions stand, in short lines for the game master's context (the player's own party's first). */
export function conventionStatus(state, world) {
  const list = (state.conventions?.list || []).filter((c) => c.status !== 'cancelled');
  const mineParty = posOf(state) === 'media' ? null : state.player.party;
  const live = list.filter((c) => (c.status === 'held' ? state.week - c.heldWeek <= 3 : c.week - state.week <= 30)).sort((a, b) => (b.party === mineParty) - (a.party === mineParty) || Math.abs(a.week - state.week) - Math.abs(b.week - state.week));
  const out = [];
  for (const c of live.slice(0, 2)) { try { out.push(...statusLines(state, world, c, { own: c.party === mineParty })); } catch { /* a line less */ } }
  return out.slice(0, 2);
}
export { attendOptions, resDraft, speechDraft, pitchDraft };

/**
 * Scene slots for the game master (world_turn sceneSlots): the movers' speeches for a convention that sits next
 * week, one per leading resolution, so the live game master writes the floor in its own words. Desk mode writes them
 * itself (convlines.js).
 */
export function convSlots(state, world, week = state.week + 1) {
  const out = [];
  for (const c of state.conventions?.list || []) {
    if (c.week !== week || !c.host || ['held', 'cancelled'].includes(c.status)) continue;
    const pn = partyName(state, c.party);
    for (const x of paperOf(c).filter((y) => !y.player).slice(0, 4)) out.push({ slot_id: `cv-${c.id}-${x.id}-mover`, kind: 'convention', speaker: x.sponsor.name, speaker_id: x.sponsor.npcId || null, party: c.party, role: `${x.sponsor.role}, moving a resolution at the ${pn} policy convention in ${c.host.name}`, to: null, topic: x.short, topic_id: x.issueId || null,
      note: `a mover's speech from a floor microphone, addressed to Mr. Chairman and the delegates; the resolution: that the party ${x.clause}; the leader's office is ${x.leaderSide > 0 ? 'for it' : x.leaderSide < 0 ? 'against it' : 'neutral'}; the membership ${x.memberLean >= 0.3 ? 'likes it' : x.memberLean <= -0.3 ? 'is cool to it' : 'is split'}` });
  }
  return out.slice(0, 4);
}
