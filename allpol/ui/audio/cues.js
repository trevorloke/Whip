// The cue table (style bible 2, section 11.3): what plays in each scene and at each moment of the stage seam.
// It holds no sound and touches no page: createCues() turns the details of allpol:scene and allpol:moment into a
// plan for the engine (ui/audio/engine.js), and is tested in Node (tests/audio/cues.test.js).
// Every scene and moment of ui/kit/stage.js is named here: with ids, with a rule ("hush", "fall"), or as SILENT.
// An id that is not in assets/audio/index.json yet is simply not heard: the cue or effect arrives with its batch.
export const SILENT = 'silent';
const DAY = 'wellington-street';
const NIGHT = 'desk-at-night';
const WON = 'victory-sting';
const LOST = 'defeat-sting';
const AGAIN = 240; // a statement gives way to the room and returns after four minutes under the same music

/** How a cue is played: passes (0: until the scene changes) and again (seconds of room before it returns; none: never). */
export const CUES = {
  'hill-1979': { passes: 1, again: AGAIN },
  [DAY]: { passes: 2, again: AGAIN },
  [NIGHT]: { passes: 2, again: AGAIN },
  order: { passes: 1, again: AGAIN },
  'top-of-the-hour-bed': { passes: 1 },
  'the-bells': { passes: 0 },
  'the-count': { passes: 0 },
  'night-shift': { passes: 0 },
  victory: { passes: 1 }, defeat: { passes: 1 }, 'in-memoriam': { passes: 1 },
};

// music: an id, null (the room carries the scene), "work" (the day cue, the night cue from lamp-on), "result" or "end".
// room: a list of looping beds, "desk" (the office by hour, season and weather) or "out" (the Hill outdoors).
// lead: a sting that states itself first. stems: true, the stems follow detail.progress; 0, the low stem alone.
const WORK = { music: 'work', room: 'desk' };
const PRESS = { music: null, room: ['room-newsroom'] };
const AIR = { lead: 'top-of-the-hour', music: 'top-of-the-hour-bed', room: ['room-tube'] };
const TRAIL = { music: DAY, room: ['room-hall'] };
export const SCENE = {
  title: { music: 'hill-1979', room: ['room-hill-outdoor'] },
  builder: { music: DAY, room: 'desk' },
  hill: { music: 'work', room: 'out' },
  board: WORK, thread: WORK, office: WORK, messages: WORK, people: WORK, polls: WORK, institution: WORK,
  newsstand: PRESS, paper: PRESS,
  broadcast: AIR, studio: AIR,
  house: { music: 'order', room: ['room-chamber'] },
  'question-period': { music: null, room: ['room-chamber'] },
  division: { music: 'the-bells', room: ['room-chamber'] }, // until the first count-tick; then the count has no music
  campaign: TRAIL, travel: TRAIL,
  'election-night': { music: 'the-count', stems: true, room: ['room-tube', 'room-hall'] },
  results: { music: 'result', room: 'desk' },
  convention: { music: 'the-count', stems: 0, room: ['room-hall'] },
  oath: { music: null, room: ['room-office-day'] },
  wait: { music: 'night-shift', stems: true, room: ['room-office-night', 'teletype-loop'] },
  review: { lead: 'first-light', music: DAY, room: 'desk' },
  ending: { music: 'end', room: ['room-office-night'] },
  settings: SILENT, // nothing of its own: what was playing goes on
};

// sfx: one effect or several. duck: decibels the music dips under a foreground effect. gap: least seconds between
// two plays. sting: a short piece of music (the music dips 9 dB). after: seconds before the sting. rule: no file.
const RETURN = { sfx: 'typewriter-return' };
const DRAWER = { sfx: 'file-drawer' };
const STAMP = { sfx: 'rubber-stamp', duck: 6 };
const LAMP = { sfx: 'lamp-switch' };
const TUBE = { sfx: 'tv-switch-on', duck: 6 };
const verdict = (d) => (d.won == null ? null : d.won ? WON : LOST);
export const MOMENT = {
  press: { sfx: 'key-press' },
  'open-sheet': { sfx: 'paper-slide' },
  'close-sheet': { sfx: 'paper-settle' },
  'page-turn': { sfx: 'page-turn' },
  denied: { sfx: 'denied' },
  'post-sent': RETURN, 'message-sent': RETURN, 'draft-saved': RETURN,
  'aide-read': DRAWER, filed: DRAWER,
  'message-in': (d) => (d.place === 'call' ? { sfx: 'telephone-ring', duck: 6 } : SILENT), // only a call rings
  'call-pickup': { sfx: 'handset-lift' },
  'call-end': { sfx: 'handset-down' },
  typing: { sfx: 'typewriter-key', gap: 0.5 }, // sent on a line break, never on each key
  hear: { sfx: ['desk-thump', 'murmur-approve'] },
  shame: { sfx: 'murmur-shame' },
  'plan-set': { sfx: 'pencil-tick' },
  'plan-cleared': { sfx: 'pencil-rub' },
  stamp: STAMP, 'turn-commit': STAMP, milestone: STAMP,
  hired: { sfx: 'hired-handshake-chair' },
  'turn-stage': SILENT, 'turn-ready': SILENT, 'turn-next': SILENT, // their progress raises the stems of the wait
  'paper-lands': { sfx: 'newspaper-thump', duck: 6 },
  'wire-urgent': { sfx: 'teletype-bells', duck: 6 },
  'on-air': TUBE, 'cut-to-air': TUBE,
  'cut-from-air': { sfx: 'tv-switch-off' },
  bells: SILENT, // the division bell joins the room until the count begins
  'count-tick': { sfx: 'count-tick' },
  'division-result': (d) => ({ sting: verdict(d) }),
  order: { rule: 'hush' }, // the chamber falls quiet: the room drops 12 dB and comes back over three seconds
  'seat-called': (d) => ({ sfx: 'flap-board', sting: d.own ? verdict(d) : null }),
  declared: (d) => (d.won == null ? SILENT : { sfx: d.won ? 'crowd-cheer' : 'crowd-groan', duck: 6 }),
  sworn: { sfx: ['pen-scratch', 'camera-shutters', 'applause-hall'] },
  leader: (d) => ({ sfx: ['crowd-cheer', 'applause-hall'], duck: 6, sting: verdict(d) }),
  'government-falls': (d) => ({ rule: 'fall', sting: verdict(d), after: 2 }), // two seconds with every bus muted
  death: { sfx: 'bell-toll' },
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

/** createCues() → { scene(detail) → plan, moment(detail) → action }. It remembers the lamp, the count and progress. */
export function createCues() {
  const mem = { at: null, plan: null, dark: false, lamp: null, bells: false, counting: false, progress: 0, death: false };
  function plan() {
    const d = mem.at;
    if (!d) return mem.plan; // Settings before any other scene: nothing yet
    const row = SCENE[d.name];
    const night = mem.lamp ?? mem.dark;
    let music = row.music;
    if (music === 'work') music = night ? NIGHT : DAY;
    else if (music === 'result') music = d.won == null ? null : d.won ? 'victory' : 'defeat';
    else if (music === 'end') music = mem.death ? 'in-memoriam' : d.won == null ? null : d.won ? 'victory' : 'defeat';
    if (d.name === 'division' && mem.counting) music = null;
    const room = row.room === 'desk' ? desk(d, night) : row.room === 'out' ? (night ? desk(d, true) : ['room-hill-outdoor']) : [...row.room];
    if (mem.bells) room.push('division-bell-loop');
    const how = CUES[music] || { passes: 1 };
    return (mem.plan = {
      music, passes: how.passes, again: how.again || 0, lead: row.lead || null,
      level: row.stems === true ? mem.progress : row.stems === 0 ? 0 : null, room,
    });
  }
  return {
    scene(d) {
      if (!d || !SCENE[d.name]) return mem.plan;
      // the story's light moved on: follow the clock again until a lamp is switched by hand
      if (dark(d) !== mem.dark) { mem.dark = dark(d); mem.lamp = null; }
      if (SCENE[d.name] !== SILENT) {
        if (d.name !== mem.at?.name) { mem.bells = mem.counting = false; mem.progress = 0; }
        if (typeof d.progress === 'number') mem.progress = d.progress;
        mem.at = d;
      }
      return plan();
    },
    moment(d) {
      const row = d && MOMENT[d.name];
      if (!row) return {};
      let turn = false; // does this moment change what the scene plays
      if (d.name === 'lamp-on' || d.name === 'lamp-off') { mem.lamp = d.name === 'lamp-on'; turn = true; }
      if (d.name === 'bells') { mem.bells = !mem.counting; turn = true; }
      if (d.name === 'count-tick' && !mem.counting) { mem.counting = true; mem.bells = false; turn = true; }
      if (d.name === 'death') mem.death = true;
      if (typeof d.progress === 'number' && d.progress !== mem.progress) { mem.progress = d.progress; turn = true; }
      const act = typeof row === 'function' ? row(d) : row;
      return { ...(act === SILENT ? {} : act), plan: turn && mem.at ? plan() : null };
    },
  };
}
