// The cue table: what plays in each scene and at each moment of the stage seam. The music column is
// design/realism/MUSIC-DIRECTION.md (the thirteen pieces the owner chose); rooms and effects are the style bible 2,
// section 11.3. It holds no sound and touches no page: createCues() turns the details of allpol:scene and
// allpol:moment into a plan for the engine (ui/audio/engine.js), and is tested in Node (tests/audio/cues.test.js).
// Every scene and moment of ui/kit/stage.js is named here: with ids, with a rule ("hush", "fall"), or as SILENT.
// Every effect and bed it names is a file of assets/audio/index.json; one that cannot be had is simply not heard.
export const SILENT = 'silent';
const FRONT = 0;
const UNDER = -8; // decibels: under reading

/**
 * The pools, each in order of fit. spare: heard only when no file of the pool can be had, so that a scene never loses
 * its music if one recording has to come out. No pool stands for a people, and no piece is ever put forward as one's.
 */
export const POOLS = {
  title: { pool: ['hill-1979'] }, // also the oath, a fall and the ending
  day: { pool: ['backbench-boogaloo', 'dapper-dan', 'hotcake-syrup'] },
  dayQuebec: { pool: ['backbench-boogaloo', 'dapper-dan', 'hotcake-syrup', 'claire-fontaine'] }, // a Quebec seat
  night: { pool: ['late-sitting', 'valse-soir-de-neige'] },
  nightSnow: { pool: ['valse-soir-de-neige', 'late-sitting'] }, // November to March
  nightWarm: { pool: ['late-sitting', 'valse-soir-de-neige', 'sundown'] }, // May to September
  builder: { pool: ['backbench-boogaloo'] },
  sitting: { pool: ['late-sitting'] }, // the House in the evening
  quebec: { pool: ['allons-voir', 'claire-fontaine'] }, // and francophone ridings of New Brunswick and Ontario
  quebecNight: { pool: ['allons-voir', 'claire-fontaine', 'valse-soir-de-neige'] },
  west: { pool: ['westbound', 'prairie-highway', 'sundown'] },
  east: { pool: ['hotcake-syrup', 'sundown', 'westbound'] }, // Ontario and the Atlantic
  rally: { pool: ['arena-lights', 'keep-on-burning'] },
  floor: { pool: ['keep-on-burning'], spare: ['arena-lights'] }, // a convention
  ballot: { pool: ['arena-lights'] },
  count: { pool: ['arena-lights'] }, // election night, once seats come in
  won: { pool: ['keep-on-burning'], spare: ['arena-lights'] },
  lost: { pool: ['valse-soir-de-neige'] },
  morningAfterLoss: { pool: ['claire-fontaine'], spare: ['valse-soir-de-neige'] },
  none: { pool: [] },
};

/** The pool of the road for a place: a province code, with "-fr" for a francophone riding ("NB-fr"), or a region's name. */
export function road(place, night = false) {
  const s = String(place || '').replace(/^region-/, '').toUpperCase();
  if (/^(YT|NT|NU|NORTH)/.test(s)) return 'none'; // the wind and the room: there is no piece for the North
  if (/^(QC|PQ|QUEBEC)/.test(s) || /^(NB|ON)-FR$/.test(s)) return night ? 'quebecNight' : 'quebec';
  if (/^(MB|SK|AB|BC|PRAIRIE|ALBERTA|WEST)/.test(s)) return 'west';
  return 'east';
}
const north = (place) => road(place) === 'none';

// music: how the scene chooses (see wish() below); null: nothing of its own, what is playing goes on.
// room: a list of looping beds, "desk" (the office by hour, season and weather), "out" (the Hill outdoors) or
// "road" (the hall, or the wind in the North). lead: a sound that states itself once on arrival (the news ident).
// step: an effect heard once on the way in (footsteps in the corridor of the House), at most every three minutes.
const WORK = { music: 'work', room: 'desk' };
const PRESS = { music: 'none', room: ['room-newsroom'] };
const AIR = { lead: 'top-of-the-hour', music: 'none', room: ['room-tube'] };
const TRAIL = { music: 'road', room: 'road' };
export const SCENE = {
  title: { music: 'title', room: ['room-hill-outdoor'] },
  builder: { music: 'builder', room: 'desk' },
  hill: { music: 'work', room: 'out' },
  board: WORK, thread: WORK, office: WORK, messages: WORK, people: WORK, polls: WORK, institution: WORK,
  newsstand: PRESS, paper: PRESS,
  broadcast: AIR, studio: AIR,
  house: { step: 'footsteps-corridor', music: 'sitting', room: ['room-chamber'] },
  'question-period': { music: 'none', room: ['room-chamber'] },
  division: { music: 'none', room: ['room-chamber'] }, // the division bells join the room until the count
  campaign: TRAIL, travel: TRAIL,
  'election-night': { music: 'night', room: ['room-tube', 'room-hall'] },
  results: { music: 'result', room: 'desk' },
  convention: { music: 'convention', room: ['room-hall'] },
  oath: { music: 'oath', room: ['room-office-day'] },
  wait: { music: null, room: ['room-office-night', 'teletype-loop'] },
  review: { music: 'review', room: 'desk' },
  ending: { music: 'end', room: ['room-office-night'] },
  settings: SILENT, // nothing of its own: what was playing goes on, and its room
};

// How a pool is played. now: it acts at once; any other scene must last four seconds first. cut: it starts from
// silence even if the piece already fits. room: seconds of nothing before it. hold: it plays to its end while
// ordinary scenes pass. once: it does not return. arrive: in front at first, then under.
const WON = { key: 'won', ...POOLS.won, db: FRONT, now: true };
const LOST = { key: 'lost', ...POOLS.lost, db: UNDER, now: true, cut: true, fade: 0.6, room: 2 };
const FALL = { key: 'fall', ...POOLS.title, db: FRONT, now: true, cut: true, fade: 0.05, room: 2, hold: true };
const TOLL = { key: 'toll', pool: [], db: UNDER, now: true, fade: 1 };
const END = { key: 'end', ...POOLS.title, db: UNDER, now: true, cut: true, once: true, fade: 1, room: 5 }; // after the bell and a silence

const BELL = 'division-bell-loop';
// sfx: one effect or several. duck: decibels the music dips under a foreground effect. gap: least seconds between
// two plays. mute: seconds the music is dipped to nothing under words (an oath, a verdict). music: a wish that takes
// over from the scene's (a win, a loss, a fall). rule: no file.
const DIP = 9;
const RETURN = { sfx: 'typewriter-return' };
const DRAWER = { sfx: 'file-drawer' };
const STAMP = { sfx: 'rubber-stamp', duck: DIP };
const LAMP = { sfx: 'lamp-switch' };
const TUBE = { sfx: 'tv-switch-on', duck: DIP };
const verdict = (d) => (d.won == null ? null : { ...(d.won ? WON : LOST), hold: true });
export const MOMENT = {
  press: { sfx: 'key-press' },
  'open-sheet': { sfx: 'paper-slide' },
  'close-sheet': { sfx: 'paper-settle' },
  'page-turn': { sfx: 'page-turn' },
  denied: { sfx: 'denied' },
  'post-sent': RETURN, 'message-sent': RETURN, 'draft-saved': RETURN,
  'aide-read': DRAWER, filed: DRAWER,
  'message-in': (d) => (d.place === 'call' ? { sfx: 'telephone-ring', duck: DIP } : SILENT), // only a call rings
  'call-pickup': { sfx: 'handset-lift' },
  'call-end': { sfx: 'handset-down' },
  typing: { sfx: 'typewriter-key', gap: 0.5 }, // sent on a line break, never on each key
  hear: { sfx: ['desk-thump', 'murmur-approve'] },
  shame: { sfx: 'murmur-shame' },
  'plan-set': { sfx: 'pencil-tick' },
  'plan-cleared': { sfx: 'pencil-rub' },
  stamp: STAMP, 'turn-commit': STAMP, milestone: STAMP,
  hired: { sfx: 'hired-handshake-chair' },
  'turn-stage': SILENT, 'turn-ready': SILENT, 'turn-next': SILENT, // what is playing goes on
  'paper-lands': { sfx: 'newspaper-thump', duck: DIP },
  'wire-urgent': { sfx: 'teletype-bells', duck: DIP },
  'on-air': TUBE, 'cut-to-air': TUBE,
  'cut-from-air': { sfx: 'tv-switch-off' },
  bells: { room: BELL }, // the division bells join the room, and stop dead when the count begins
  'count-tick': { sfx: 'count-tick' },
  'division-result': { mute: 4 }, // the Speaker reads the numbers
  order: { rule: 'hush' }, // the chamber falls quiet: the room drops 12 dB and comes back over three seconds
  'seat-called': { sfx: 'flap-board' }, // the first one brings the music in
  declared: (d) => (d.won == null ? SILENT : { sfx: d.won ? 'crowd-cheer' : 'crowd-groan', duck: DIP, music: verdict(d) }),
  sworn: { sfx: ['pen-scratch', 'camera-shutters', 'applause-hall'], mute: 4 },
  leader: (d) => ({ sfx: ['crowd-cheer', 'applause-hall'], duck: DIP, music: verdict(d) }),
  'government-falls': { rule: 'fall', music: FALL }, // two seconds with every bus muted, then the theme
  death: { sfx: 'bell-toll', music: TOLL },
  'lamp-on': LAMP, 'lamp-off': LAMP,
};

const dark = (d) => d.phase === 'dusk' || d.phase === 'night';
function desk(d, night) {
  const beds = [night ? 'room-office-night' : 'room-office-day', 'bed-clock'];
  if (!night) beds.push('bed-street');
  if (d.season === 'winter') beds.push('bed-radiator');
  if (d.weather === 'rain') beds.push('rain-on-glass');
  return beds;
}

/**
 * createCues(home) → { scene(detail) → plan, moment(detail) → action, wish() → the scene's music as it stands }.
 * plan: { music: a wish for the conductor (music.js) or null, lead, step, room, and dead: a bed that stops at once }. home() → { prov, fr, month }: the player's seat
 * or home province, whether that riding is francophone, and the month, for whatever the scene's detail does not say.
 * It remembers the lamp, the count, the seats called and the last result.
 */
export function createCues(home = () => ({})) {
  const mem = { at: null, plan: null, dark: false, lamp: null, bells: false, counting: false, seats: false, lost: false };
  const lit = () => mem.lamp ?? mem.dark; // true: the lamp is on
  function wish() {
    const d = mem.at;
    if (!d) return null;
    const { prov = null, fr = false, month = null } = home() || {};
    const night = lit(), story = `${d.phase}|${d.season}`;
    const at = d.region || (prov && fr ? `${prov}-fr` : prov);
    const of = (name, more) => ({ key: name, ...POOLS[name], db: UNDER, story, ...more });
    const work = () => {
      if (!night) return of(prov === 'QC' ? 'dayQuebec' : 'day', { key: 'day' });
      const snow = month ? month >= 11 || month <= 3 : d.season === 'winter';
      const warm = month ? month >= 5 && month <= 9 : d.season === 'summer';
      return of(snow ? 'nightSnow' : warm ? 'nightWarm' : 'night', { key: 'night' });
    };
    switch (SCENE[d.name].music) {
      case null: return null;
      case 'title': return of('title', { db: FRONT, now: true });
      case 'oath': return of('title', { key: 'oath', db: FRONT });
      case 'work': return work();
      case 'builder': return prov ? of(road(at, night), { key: 'builder', keep: POOLS.builder.pool }) : of('builder');
      case 'sitting': return of(night ? 'sitting' : 'none');
      case 'road': {
        if (d.place === 'rally' || d.place === 'tour') return of('rally', { db: FRONT, now: true });
        const name = road(at, night);
        return of(name, { key: `road ${at || ''}`, arrive: true });
      }
      case 'convention':
        if (mem.counting || d.place === 'speech' || d.place === 'count') return of('none');
        return of(d.place === 'ballot' ? 'ballot' : 'floor', { db: FRONT });
      case 'night': return of(mem.seats ? 'count' : 'none');
      case 'result': return d.won == null ? of('none') : { ...(d.won ? WON : LOST), story };
      case 'review': return mem.lost ? of('morningAfterLoss') : { ...work(), ...POOLS[prov === 'QC' ? 'dayQuebec' : 'day'], key: 'day' };
      case 'end': return { ...END, story };
      default: return of('none');
    }
  }
  function plan(music = wish(), arriving = false) {
    const d = mem.at;
    if (!d) return mem.plan; // Settings before any other scene: nothing yet
    const row = SCENE[d.name], night = lit();
    const room = row.room === 'desk' ? desk(d, night) : row.room === 'out' ? (night ? desk(d, true) : ['room-hill-outdoor'])
      : row.room === 'road' ? [north(d.region || home()?.prov || '') ? 'room-north' : 'room-hall'] : [...row.room];
    if (mem.bells) room.push(BELL);
    return (mem.plan = { music, lead: row.lead || null, step: arriving ? row.step || null : null, room });
  }
  const result = (won) => { if (won != null) mem.lost = !won; };
  return {
    wish,
    scene(d) {
      if (!d || !SCENE[d.name]) return mem.plan;
      // the story's light moved on: follow the clock again until a lamp is switched by hand
      if (dark(d) !== mem.dark) { mem.dark = dark(d); mem.lamp = null; }
      if (SCENE[d.name] === SILENT) return mem.at ? { ...plan(), music: null, lead: null } : mem.plan;
      const arriving = d.name !== mem.at?.name;
      if (arriving) {
        if (mem.at?.name === 'review') mem.lost = false; // the morning after has passed
        mem.bells = mem.counting = mem.seats = false;
      }
      if (d.name === 'results') result(d.won);
      if (d.progress > 0) mem.seats = true;
      mem.at = d;
      return plan(wish(), arriving);
    },
    moment(d) {
      const row = d && MOMENT[d.name];
      if (!row) return {};
      let turn = false; // does this moment change what the scene plays
      if (d.name === 'lamp-on' || d.name === 'lamp-off') { mem.lamp = d.name === 'lamp-on'; turn = true; }
      if (d.name === 'bells') { mem.bells = !mem.counting; turn = true; }
      let dead = null; // the bells do not fade: the first member counted stops them
      if (d.name === 'count-tick' && !mem.counting) { mem.counting = true; if (mem.bells) dead = BELL; mem.bells = false; turn = true; }
      if (d.name === 'seat-called' && !mem.seats) { mem.seats = true; turn = true; }
      if (d.name === 'declared' || d.name === 'government-falls') result(d.won);
      if (d.name === 'leader') { result(d.won); if (mem.counting) { mem.counting = false; turn = true; } } // the count is over
      const act = typeof row === 'function' ? row(d) : row;
      const p = turn && mem.at ? plan() : null;
      return { ...(act === SILENT ? {} : act), plan: p && dead ? { ...p, dead } : p };
    },
  };
}
