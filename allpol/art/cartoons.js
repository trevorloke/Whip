// Editorial cartoons (ARCH §9.7; style bible 2, section 6). A cartoon is a real newspaper artefact: an ink drawing
// the paper printed. The game holds a catalogue of scenes (political metaphors, realSafe: no misconduct, illness,
// injury, death, intimacy or crime imagery for anyone); the engine picks the scene and the cast, and the GM (or
// CONTENT's templates) writes only the caption. Nothing is drawn in code: cartoon() shows the ink drawing held for
// the scene (an INK slot, assets/gen through plate()) with its caption in type beneath, and with no ink file it shows
// nothing at all, heading included. Signed by the outlet's fictional cartoonist.
import { esc, hash } from './util.js';
import { plate } from './plates.js';

// One spot colour per outlet (the style bible's spot tints; ink only on them): chosen by the paper's name.
export const SPOTS = { blue: '#9DB7DE', red: '#E8A59C', green: '#A9C9B0', ochre: '#E5C777' };
const SPOT_KEYS = Object.keys(SPOTS);
export const spotFor = (outletName) => SPOTS[SPOT_KEYS[hash(String(outletName || '')) % SPOT_KEYS.length]];
/** Each scene's ink drawing slot (an INK plate): the cartoon is shown only when the slot holds a file. */
export const TOON_BACKDROPS = {
  tightrope: 'toon-big-top',
  seesaw: 'toon-hill-lawn', tug_of_war: 'toon-hill-lawn', snakes_and_ladders: 'toon-hill-lawn', open_door: 'toon-hill-lawn', report_card: 'toon-hill-lawn',
  budget_axe: 'toon-commons-floor', hot_potato: 'toon-commons-floor', house_of_cards: 'toon-commons-floor', boxing_ring: 'toon-commons-floor', hockey_faceoff: 'toon-commons-floor', calendar_countdown: 'toon-commons-floor',
  gas_pump: 'toon-gas-station',
  rowboat: 'toon-open-sea', lifeboat: 'toon-open-sea', ship_of_state: 'toon-open-sea', canoe_one_paddle: 'toon-open-sea',
  the_long_wait: 'toon-snowbank', snowball: 'toon-snowbank',
  phone_booth: 'toon-prairie-road', crystal_ball: 'toon-prairie-road',
};
export const toonFor = (sceneId) => TOON_BACKDROPS[sceneId] || 'toon-hill-lawn';

export const SCENES = [
  { id: 'tightrope', title: 'The tightrope', castSlots: 1, labelSlots: ['rope'], propSlots: ['pole'], topics: ['minority', 'confidence', 'budget'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'seesaw', title: 'The seesaw', castSlots: 2, labelSlots: ['fulcrum'], propSlots: [], topics: ['minority', 'socred', 'confidence'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'budget_axe', title: 'The budget axe', castSlots: 1, labelSlots: ['axe'], propSlots: ['log'], topics: ['budget', 'economy'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'the_long_wait', title: 'The long wait', castSlots: 1, labelSlots: ['door'], propSlots: ['bench'], topics: ['backbench', 'minority'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'hot_potato', title: 'Hot potato', castSlots: 2, labelSlots: ['potato'], propSlots: [], topics: ['budget', 'economy', 'backbench', 'minority'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'calendar_countdown', title: 'The countdown', castSlots: 1, labelSlots: ['date'], propSlots: ['calendar'], topics: ['confidence', 'budget'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'gas_pump', title: 'At the pumps', castSlots: 1, labelSlots: ['price'], propSlots: ['pump'], topics: ['budget', 'economy'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'rowboat', title: 'All in one boat', castSlots: 2, labelSlots: ['boat'], propSlots: ['oars'], topics: ['minority', 'socred', 'backbench'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'tug_of_war', title: 'Tug of war', castSlots: 2, labelSlots: ['rope'], propSlots: [], topics: ['economy', 'minority', 'budget'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'crystal_ball', title: 'The crystal ball', castSlots: 1, labelSlots: ['ball'], propSlots: [], topics: ['confidence', 'economy', 'minority'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'open_door', title: 'The open door', castSlots: 1, labelSlots: ['door'], propSlots: [], topics: ['backbench', 'minority'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'snowball', title: 'The snowball', castSlots: 1, labelSlots: ['snowball'], propSlots: ['hill'], topics: ['budget', 'economy', 'confidence'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'phone_booth', title: 'Long distance', castSlots: 1, labelSlots: ['booth'], propSlots: [], topics: ['socred', 'minority', 'confidence'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'report_card', title: 'The report card', castSlots: 1, labelSlots: ['teacher'], propSlots: ['card'], topics: ['backbench', 'budget', 'economy'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'lifeboat', title: 'The lifeboat', castSlots: 3, labelSlots: ['boat'], propSlots: [], topics: ['confidence', 'minority'], satire: ['sharp', 'savage'] },
  { id: 'boxing_ring', title: 'The ring', castSlots: 2, labelSlots: ['belt'], propSlots: [], topics: ['confidence', 'economy', 'budget'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'house_of_cards', title: 'House of cards', castSlots: 1, labelSlots: ['card'], propSlots: [], topics: ['minority', 'confidence'], satire: ['sharp', 'savage'] },
  { id: 'ship_of_state', title: 'The ship of state', castSlots: 2, labelSlots: ['ship'], propSlots: ['wheel'], topics: ['economy', 'minority', 'budget'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'snakes_and_ladders', title: 'Snakes and ladders', castSlots: 1, labelSlots: ['ladder', 'snake'], propSlots: [], topics: ['backbench', 'minority'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'hockey_faceoff', title: 'The faceoff', castSlots: 2, labelSlots: ['puck'], propSlots: [], topics: ['confidence', 'minority', 'economy'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'canoe_one_paddle', title: 'One paddle', castSlots: 2, labelSlots: ['canoe'], propSlots: ['paddle'], topics: ['minority', 'socred', 'backbench'], satire: ['dry', 'sharp', 'savage'] },
].map((s) => ({ ...s, realSafe: true }));
export const SCENE_IDS = SCENES.map((s) => s.id);

/**
 * cartoon(cartoonView, { sizes }) -> html, or '' when no ink drawing is held for the scene. cartoonView (ARCH §8.2):
 * { sceneId, cast: [{who, label}], props, caption, outletName, signature }. The figure is the ink drawing, then the
 * caption and the cartoonist's signature in type; nothing is set on the drawing.
 */
export function cartoon(view, opts = {}) {
  const v = view || {};
  const scene = SCENES.find((s) => s.id === v.sceneId) || SCENES[0];
  const toon = toonFor(scene.id);
  const t = `Editorial cartoon${v.outletName ? ' from ' + v.outletName : ''}: ${scene.title}.`;
  const ink = plate(toon, { treatment: 'ink', ratio: '3:2', alt: t, sizes: opts.sizes || '(max-width: 640px) 100vw, 420px' });
  if (!ink) return '';
  const sig = v.signature || SIGS[hash(String(v.outletName || '')) % SIGS.length];
  return `<figure class="ap-toon" data-scene="${esc(scene.id)}" data-toon="${esc(toon)}">${ink}<figcaption class="ap-toon-cap"><span class="ap-toon-line">${esc(v.caption || '')}</span> <span class="ap-toon-sig">${esc(sig)}</span></figcaption></figure>`;
}

// Invented cartoonists' signatures, one per paper (chosen by the outlet's name).
const SIGS = ['by "Kip"', '— Dunphy', 'Marcotte ’79', '— Halloran', 'Sid B.', 'Lafleche', '— Tibbs', 'Moreau ’79'];
