// Wide cuts (style bible 8 and 10): how a cut fills a banner. Every place on the 300×200 board names the band its
// subject stands in (t to b), its ground line (g) and what lies beside it (f). A slot of 2:1 or wider is drawn as
// that band only, so the place fills the height and the ground under it is less than a tenth of the picture; the
// board then runs on to the sides with the place's own surroundings (the next buildings of the street, the rest of
// the room, the field, the shore) in the cut's two inks, so a 4:1 band or an 8:1 office head is one picture, not a
// motif in the middle of an empty slot. Pure string functions.
import { R, Pa, L, C, Wn, crowd, tree, bush, rnd, n } from './cutparts.js';

// t, b: the band the subject stands in; g: the ground line; f: the surroundings; wall: an interior's wall colour
// ('T' tint, 'W' paper, 'I' ink); x0, x1: the subject's own width (default 20 to 280).
// name, t, b, g, f, x0, x1, wall ('-' for none)
const TABLE = `
hill 18 175 160 hill 30 270 -
tower-close 4 196 184 hill 10 290 -
corridor 18 172 - in 40 260 W
chamber 28 172 - chamber - - T
red-chamber 24 176 - chamber - - T
oak-door 23 177 - panel 30 270 W
mansard-block 10 164 152 city - - -
street 24 162 150 city 0 300 -
press-desks 26 166 - desks - - T
lamp-street 34 160 150 city 0 300 -
booth 28 172 - in - - T
bank 22 160 150 city 36 264 -
court 14 166 156 trees - - -
terminal 34 164 152 airfield 16 284 -
gate 28 162 150 trees 30 290 -
ballot-boxes 28 172 - in - - T
bar 28 172 - in - - T
station-hall 24 172 - in - - W
rotunda 8 172 - in - - T
office-desk 28 172 - office - - T
storefront 34 182 150 mainstreet 30 270 -
phone-table 28 172 - in - - T
fireplace 28 172 - in - - T
horseshoe 28 172 - in - - T
legislature 18 162 150 trees 40 260 -
stacking-chairs 28 172 - in - - T
boardroom 24 172 - in - - W
wharf 44 190 120 wharf 0 300 -
spire 0 178 150 village 30 290 -
town-hall 6 162 150 mainstreet 0 300 -
streetcar 12 182 150 city 0 300 -
elevator 0 182 150 prairie 60 240 -
pumpjack 66 178 150 prairie 40 260 -
port 34 178 120 port 0 300 -
bush-plane 80 188 124 lake 0 300 -
tally-board 26 174 - studio - - I
arena 8 172 - arena - - I
ballroom 24 172 - ballroom - - T
dispatch-box 28 172 - in - - T
bus 80 182 150 highway 40 262 -
lecterns 24 172 - studio - - I
bell-door 24 172 - panel - - W
printing-press 24 176 - press - - T
dome 12 164 150 trees 50 250 -
jet-wing 20 190 124 clouds 0 300 -
gas-pump 40 190 150 highway 36 264 -
puzzle 24 172 - in - - W
voter-queue 24 163 150 city 0 300 -
ledger 24 172 - in - - T
lawn-sign 24 172 - in - - T
lunch-table 24 172 - in - - T
typewriter 24 172 - in - - T
farm 44 166 150 farm 20 286 -
mill 8 178 150 mill 10 290 -
headframe 12 164 150 mine 0 300 -
suburb 56 180 150 suburb 20 290 -
downtown 2 166 150 city 16 300 -
mainstreet 16 170 150 mainstreet 0 300 -
lakeside 54 180 128 lake 0 300 -`;
export const FRAME = Object.fromEntries(TABLE.trim().split('\n').map((l) => {
  const [id, t, b, g, f, x0, x1, wall] = l.split(' ');
  const o = { t: +t, b: +b, f };
  if (g !== '-') o.g = +g;
  if (x0 !== '-') { o.x0 = +x0; o.x1 = +x1; }
  if (wall !== '-') o.wall = wall;
  return [id, o];
}));
const DEFAULT = { t: 24, b: 172, f: 'in', wall: 'T' };
export const frameOf = (place) => ({ x0: 20, x1: 280, ...(FRAME[place] || DEFAULT) });

/**
 * Lay elements out from the subject's edges to the board's: right from x1, left from x0, each element w wide.
 * draw(x, w, i, side) → svg for the element occupying [x, x + w].
 */
function strip(X0, X1, x0, x1, width, draw) {
  let s = '';
  for (let x = x1, i = 0; x < X1 && i < 80; i++) { const w = width(i); s += draw(x, w, i, 1); x += w; }
  for (let x = x0, i = 0; x > X0 && i < 80; i++) { const w = width(i + 40); s += draw(x - w, w, i + 40, -1); x -= w; }
  return s;
}
const span = (X0, X1, y, h, f) => R(X0, y, X1 - X0, h, f);

// ------------------------------------------------------------------------------------------------ outside
/** Ground under the sides: paper with an ink line, or the tint (field, lawn, water). */
const ground = (k, X0, X1, F, f = k.W) => span(X0, X1, F.g, 200 - F.g, f) + L(`M${X0},${F.g} H${X1}`, k.I, 1.5);

const OUT = {
  // the next buildings of an Ottawa street: stone fronts in the darker screen, cornices and doors in ink, street trees
  city: (k, F, X0, X1) => ground(k, X0, X1, F) + strip(X0, X1, F.x0 - 6, F.x1 + 6, (i) => 30 + Math.round(rnd(i) * 34), (x, w, i) => {
    const room = F.g - F.t;
    const h = Math.round(room * (0.34 + rnd(i + 7) * 0.42));
    const top = F.g - h;
    let s = R(x + 1, top, w - 2, h, k.D3) + R(x - 1, top, w + 2, 3, k.I) + R(x + w / 2 - 4, F.g - 12, 8, 12, k.I);
    if (rnd(i + 3) > 0.5) s += Pa(`M${x + 2},${top} L${x + w / 2},${top - 10} L${x + w - 2},${top}Z`, k.I);
    s += Wn(x + 6, top + 8, Math.max(1, Math.floor((w - 8) / 10)), Math.max(1, Math.floor((h - 22) / 16)), 10, 16, 4, 8, k.W);
    if (i % 3 === 1) s += bush(x + w, F.g, 8 + rnd(i) * 5, k.I);
    else if (i % 4 === 2) s += R(x + w - 1, F.g - 30, 2, 30, k.I) + R(x + w - 4, F.g - 34, 8, 5, k.I);
    return s;
  }),
  // grounds and trees: a low hedge of shrubs and conifers along the ground under a line of far hills
  trees: (k, F, X0, X1) => ground(k, X0, X1, F) + strip(X0, X1, F.x0 - 4, F.x1 + 4, (i) => 26 + Math.round(rnd(i) * 20), (x, w, i) => {
    const hh = 24 + rnd(i + 9) * 34;
    return Pa(`M${x},${F.g} Q${x + w / 2},${n(F.g - hh)} ${x + w},${F.g}Z`, k.D3) + (i % 2 ? tree(x + w / 2, F.g, 22 + rnd(i) * 20, k.I) : bush(x + w / 2, F.g, 9 + rnd(i + 2) * 7, k.I));
  }),
  hill: (k, F, X0, X1, o) => {
    // the West Block and the East Block on either hand, then the trees of the hill down to the river
    const winter = o.winter, night = o.night;
    const blockFill = night ? k.I : k.D3, lit = night ? o.lit : k.W;
    const block = (x, w, towerAt, th) => R(x, F.g - 34, w, 34, blockFill) + Pa(`M${x},${F.g - 34} L${x + 4},${F.g - 42} H${x + w - 4} L${x + w},${F.g - 34}Z`, k.I)
      + R(towerAt - 7, F.g - th, 14, th, blockFill) + Pa(`M${towerAt - 9},${F.g - th} L${towerAt},${F.g - th - 22} L${towerAt + 9},${F.g - th}Z`, k.I)
      + Wn(x + 8, F.g - 28, Math.floor((w - 12) / 12), 2, 12, 12, 4, 7, lit, true);
    let s = block(-196, 132, -150, 74) + block(332, 124, 418, 62);
    s += strip(X0, X1, -206, 466, (i) => 38 + Math.round(rnd(i) * 16), (x, w, i) => (winter ? L(`M${x + w / 2},${F.g} V${F.g - 22} M${x + w / 2 - 8},${F.g - 12} L${x + w / 2},${F.g - 22} L${x + w / 2 + 8},${F.g - 14}`, k.I, 2) : bush(x + w / 2, F.g, 10 + rnd(i) * 6, k.I)));
    return s;
  },
  // the prairie: a flat field to the horizon, poles and their wire, a farmstead and a shelterbelt now and then
  prairie: (k, F, X0, X1) => ground(k, X0, X1, F, k.T) + L(`M${X0},${F.g + 10} H${X1} M${X0},${F.g + 16} H${X1}`, k.I, 1.5) + strip(X0, X1, F.x0 - 10, F.x1 + 10, () => 64, (x, w, i) => {
    let s = R(x + w - 1.5, F.g - 44, 3, 44, k.I) + R(x + w - 8, F.g - 40, 16, 2.5, k.I) + L(`M${x},${F.g - 38} Q${x + w / 2},${F.g - 30} ${x + w},${F.g - 38}`, k.I, 1);
    if (i % 3 === 1) s += R(x + 12, F.g - 26, 22, 26, k.D3) + Pa(`M${x + 10},${F.g - 26} L${x + 23},${F.g - 38} L${x + 36},${F.g - 26}Z`, k.I) + R(x + 38, F.g - 34, 8, 34, k.I) + Pa(`M${x + 38},${F.g - 34} a4,4 0 0 1 8,0Z`, k.I);
    else if (i % 3 === 2) s += [0, 1, 2, 3].map((j) => bush(x + 10 + j * 9, F.g, 6 + rnd(i + j) * 3, k.I)).join('');
    return s;
  }),
  farm: (k, F, X0, X1) => OUT.prairie(k, F, X0, X1),
  // an outport shore: the rock runs on with its houses, the sea below with a dory now and then
  wharf: (k, F, X0, X1) => span(X0, X1, F.g, 200 - F.g, k.T) + L(`M${X0},176 H${X1}`, k.W, 2) + strip(X0, X1, 0, 300, (i) => 40 + Math.round(rnd(i) * 20), (x, w, i) => {
    const top = F.g - 18 - rnd(i) * 20;
    let s = Pa(`M${x},${F.g} V${n(top + 6)} L${x + w / 2},${n(top)} L${x + w},${n(top + 8)} V${F.g}Z`, k.I);
    if (i % 2 === 0) s += R(x + w / 2 - 8, top - 10, 16, 12, k.W) + Pa(`M${x + w / 2 - 10},${n(top - 10)} l10,-8 l10,8Z`, k.I) + R(x + w / 2 - 2, top - 6, 4, 5, k.I);
    if (i % 3 === 1) s += Pa(`M${x + 8},${F.g + 34} h22 l-4,6 h-14Z`, k.I);
    return s;
  }),
  // the coast range: mountains with snow on their tops over the harbour
  port: (k, F, X0, X1) => span(X0, X1, F.g, 200 - F.g, k.T) + L(`M${X0},168 H${X1}`, k.W, 2) + strip(X0, X1, 0, 300, (i) => 60 + Math.round(rnd(i) * 40), (x, w, i) => {
    const top = 36 + rnd(i) * 40;
    return Pa(`M${x - 10},${F.g} L${x + w / 2},${n(top)} L${x + w + 10},${F.g}Z`, k.I) + Pa(`M${x + w / 2},${n(top)} l-9,14 l9,-4 l9,6Z`, k.W) + (i % 2 ? Pa(`M${x + 6},${F.g + 26} h40 l-6,8 h-28Z`, k.I) : '');
  }),
  // the north: a shore of black spruce over a lake
  lake: (k, F, X0, X1) => span(X0, X1, F.g, 200 - F.g, k.T) + L(`M${X0},${F.g + 34} q20,-4 40,0`, k.W, 2) + strip(X0, X1, 0, 300, () => 22, (x, w, i) => Pa(`M${x},${F.g} V${F.g - 10} Q${x + 11},${F.g - 16} ${x + 22},${F.g - 10} V${F.g}Z`, k.I) + tree(x + 11, F.g - 4, 20 + (i % 3) * 7, k.I) + (i % 5 === 2 ? L(`M${x},${F.g + 18} q11,-3 22,0`, k.W, 2) : '')),
  // the airfield: the apron, far hangars with round roofs, a parked airliner far off
  airfield: (k, F, X0, X1) => ground(k, X0, X1, F) + L(`M${X0},${F.g + 8} H${X1}`, k.T, 3) + strip(X0, X1, F.x0 - 8, F.x1 + 8, (i) => 70 + Math.round(rnd(i) * 30), (x, w, i) => {
    let s = Pa(`M${x + 4},${F.g} V${F.g - 22} Q${x + w / 2},${F.g - 50} ${x + w - 4},${F.g - 22} V${F.g}Z`, k.D3) + R(x + w / 2 - 12, F.g - 18, 24, 18, k.I);
    if (i % 2) s += Pa(`M${x + 10},${F.g - 6} h40 l6,-10 h4 l-2,10 q6,0 6,3 q0,3 -6,3 h-48 q-4,0 -4,-3Z`, k.I);
    return s;
  }),
  // the highway: the road runs on between poles, fields and the odd stand of trees
  highway: (k, F, X0, X1) => span(X0, X1, F.g, 200 - F.g, k.T) + L(`M${X0},176 H${X1}`, k.W, 3) + L(`M${X0},${F.g} H${X1}`, k.I, 1.5) + strip(X0, X1, F.x0 - 10, F.x1 + 10, () => 58, (x, w, i) => R(x + w - 1.5, F.g - 50, 3, 50, k.I) + R(x + w - 9, F.g - 46, 18, 2.5, k.I) + L(`M${x},${F.g - 44} Q${x + w / 2},${F.g - 36} ${x + w},${F.g - 44}`, k.I, 1) + (i % 2 ? bush(x + w / 2 - 6, F.g, 12 + rnd(i) * 6, k.I) + bush(x + w / 2 + 10, F.g, 8, k.D3) : tree(x + w / 2, F.g, 30, k.I))),
  // the village: steep-roofed houses with dormers along the river road
  village: (k, F, X0, X1) => ground(k, X0, X1, F) + span(X0, X1, 166, 34, k.T) + strip(X0, X1, F.x0 - 6, F.x1 + 6, (i) => 44 + Math.round(rnd(i) * 10), (x, w, i) => {
    const h = 26 + rnd(i) * 8;
    return R(x + 4, F.g - h, w - 8, h, i % 2 ? k.I : k.D3) + Pa(`M${x},${F.g - h} Q${x + 4},${F.g - h - 4} ${x + w / 2},${F.g - h - 22} Q${x + w - 4},${F.g - h - 4} ${x + w},${F.g - h}Z`, k.I) + R(x + w / 2 - 4, F.g - h - 12, 8, 7, k.W) + R(x + 10, F.g - h + 8, 6, 8, k.W) + R(x + w - 16, F.g - h + 8, 6, 8, k.W);
  }),
  // the suburb: more split-levels, a young tree on each lawn
  suburb: (k, F, X0, X1) => span(X0, X1, F.g, 200 - F.g, k.T) + L(`M${X0},${F.g} H${X1}`, k.I, 1.5) + L(`M${X0},172 H${X1}`, k.W, 3) + strip(X0, X1, F.x0 - 8, F.x1 + 8, (i) => 76 + Math.round(rnd(i) * 14), (x, w, i) => {
    const hw = w - 24;
    return Pa(`M${x + 2},${F.g - 36} L${x + 2 + hw / 2},${F.g - 50} L${x + hw + 6},${F.g - 36}Z`, k.I) + R(x + 6, F.g - 36, hw - 4, 36, i % 2 ? k.D3 : k.I) + R(x + 12, F.g - 28, 18, 10, k.W) + R(x + hw - 22, F.g - 24, 20, 24, k.W) + L(`M${x + hw - 22},${F.g - 16} h20 M${x + hw - 22},${F.g - 8} h20`, k.I, 1) + bush(x + w - 10, F.g, 7, k.I);
  }),
  // a main street of brick fronts: cornices, awnings and shop windows
  mainstreet: (k, F, X0, X1) => ground(k, X0, X1, F) + span(X0, X1, F.g + 6, 200 - F.g - 6, k.T) + strip(X0, X1, F.x0 - 2, F.x1 + 2, (i) => 40 + Math.round(rnd(i) * 26), (x, w, i) => {
    const h = 44 + Math.round(rnd(i + 5) * 40), top = F.g - h, light = i % 2 === 0;
    const face = light ? k.W : k.I, win = light ? k.I : k.W;
    return R(x, top, w, h, face) + L(`M${x},${top} V${F.g} M${x + w},${top} V${F.g}`, k.I, 1.5) + R(x - 1, top, w + 2, 5, k.I) + Wn(x + 6, top + 10, Math.max(1, Math.floor((w - 8) / 12)), Math.max(1, Math.floor((h - 34) / 16)), 12, 16, 6, 10, win, true)
      + Pa(`M${x + 2},${F.g - 22} h${w - 4} l4,8 h${-(w + 4)}Z`, k.T) + L(`M${x + 2},${F.g - 22} h${w - 4} l4,8 h${-(w + 4)}Z`, k.I, 1) + R(x + 6, F.g - 12, w - 12, 12, light ? k.D3 : k.T);
  }),
  // the mill town: frame houses up the bank, spruce behind, the river below
  mill: (k, F, X0, X1) => ground(k, X0, X1, F) + span(X0, X1, 160, 40, k.T) + strip(X0, X1, F.x0 - 4, F.x1 + 4, (i) => 34 + Math.round(rnd(i) * 8), (x, w, i) => (i % 3 === 2
    ? tree(x + w / 2 - 8, F.g, 34, k.I) + tree(x + w / 2 + 8, F.g, 28, k.I)
    : R(x + 4, F.g - 22, w - 8, 22, i % 2 ? k.I : k.D3) + Pa(`M${x + 1},${F.g - 22} L${x + w / 2},${F.g - 36} L${x + w - 1},${F.g - 22}Z`, k.I) + R(x + w / 2 - 3, F.g - 14, 6, 8, k.W))),
  // the mine: slag heaps, ore cars on a spur, company houses
  mine: (k, F, X0, X1) => ground(k, X0, X1, F) + L(`M${X0},${F.g + 6} H${X1}`, k.I, 1.5) + strip(X0, X1, F.x0 - 4, F.x1 + 4, (i) => 60 + Math.round(rnd(i) * 30), (x, w, i) => (i % 2
    ? Pa(`M${x},${F.g} Q${x + w / 2},${F.g - 60 - rnd(i) * 20} ${x + w},${F.g}Z`, k.D3) + Pa(`M${x + 8},${F.g + 4} h16 l-2,-10 h-12Z M${x + 30},${F.g + 4} h16 l-2,-10 h-12Z`, k.I)
    : [0, 1].map((j) => R(x + 6 + j * 26, F.g - 18, 20, 18, k.I) + Pa(`M${x + 4 + j * 26},${F.g - 18} l12,-10 l12,10Z`, k.I) + R(x + 12 + j * 26, F.g - 12, 6, 6, k.W)).join('') + tree(x + w - 6, F.g, 26, k.I))),
  // the jet's window: cloud tops below, far cloud banks
  clouds: (k, F, X0, X1) => span(X0, X1, F.g, 200 - F.g, k.W) + strip(X0, X1, 0, 300, () => 40, (x, w, i) => Pa(`M${x},${F.g + 4} q${w / 2},${-14 - (i % 3) * 4} ${w},0Z`, k.T)),
};

// ------------------------------------------------------------------------------------------------ inside
const wallOf = (k, F) => (F.wall === 'W' ? k.W : F.wall === 'I' ? k.I : k.T);
const IN = {
  // the rest of the room: pilasters and tall windows, a dado rail, a screened wainscot
  in: (k, F, X0, X1) => {
    const light = F.wall === 'T' ? k.W : k.T;
    return strip(X0, X1, F.x0, F.x1, () => 64, (x, w) => R(x, F.t, 6, F.b - F.t, k.I) + Wn(x + 18, F.t + 14, 1, 1, 0, 0, 28, Math.max(30, (F.b - F.t) * 0.5), light, true) + L(`M${x},${F.b - 40} H${x + w}`, k.I, 2) + R(x, F.b - 38, w, 38, k.S)) + span(X0, X1, F.b - 4, 4, k.I);
  },
  // a panelled wall (the oak doors and the division lobby): the grid of panels runs on
  panel: (k, F, X0, X1) => strip(X0, X1, F.x0, F.x1, () => 20, (x) => Wn(x, F.t + 2, 1, 8, 0, 18, 19, 17, k.T)) + strip(X0, X1, F.x0, F.x1, (i) => 120 + (i % 2) * 20, (x, w) => R(x + w / 2 - 12, F.b - 60, 24, 58, k.I) + C(x + w / 2, F.b - 64, 10, k.I) + R(x + w / 2 - 18, F.b - 4, 36, 4, k.I)),
  // a chamber: the gallery's arched windows over the rail, the members' desks in rows
  chamber: (k, F, X0, X1) => strip(X0, X1, F.x0, F.x1, () => 26, (x) => Wn(x + 7, F.t + 10, 1, 1, 0, 0, 12, 36, k.W, true)) + span(X0, X1, F.t + 56, 4, k.I)
    + [0, 1, 2, 3].map((r) => span(X0, X1, F.t + 76 + r * 18, 8, k.I) + strip(X0, X1, F.x0, F.x1, () => 22, (x) => R(x + 4, F.t + 84 + r * 18, 3, 8, k.I))).join('') + span(X0, X1, F.b - 8, 8, k.I),
  // the press gallery: more desks, each with its typewriter and lamp
  desks: (k, F, X0, X1) => strip(X0, X1, F.x0, F.x1, () => 90, (x) => R(x + 8, 112, 74, 10, k.I) + R(x + 12, 122, 4, 38, k.I) + R(x + 74, 122, 4, 38, k.I) + R(x + 24, 98, 28, 14, k.W) + R(x + 26, 100, 24, 4, k.I) + L(`M${x + 58},70 V88`, k.I, 1.5) + Pa(`M${x + 48},98 L${x + 58},86 L${x + 68},98Z`, k.I) + Wn(x + 26, 36, 1, 1, 0, 0, 40, 50, k.W, true)) + span(X0, X1, 160, 40, k.W),
  // a member's office: bookcases and a filing cabinet along the wall, a flag on its stand
  office: (k, F, X0, X1) => strip(X0, X1, F.x0, F.x1, (i) => (i % 3 === 2 ? 44 : 70), (x, w, i) => (i % 3 === 2
    ? R(x + 8, 110, 28, 60, k.I) + L(`M${x + 8},130 h28 M${x + 8},150 h28`, k.W, 1.5) + R(x + 18, 118, 8, 3, k.W) + R(x + 18, 138, 8, 3, k.W) + R(x + 18, 158, 8, 3, k.W)
    : R(x + 6, 40, w - 12, 130, k.I) + [0, 1, 2, 3].map((r) => Array.from({ length: Math.floor((w - 20) / 7) }, (_, j) => R(x + 10 + j * 7, 46 + r * 30 + (rnd(i * 31 + r * 7 + j) > 0.7 ? 6 : 0), 5, 24 - (rnd(i * 31 + r * 7 + j) > 0.7 ? 6 : 0), rnd(i + r + j) > 0.5 ? k.T : k.W)).join('')).join(''))) + span(X0, X1, 168, 4, k.I),
  // the studio: lights on a grid overhead, monitors along the set
  studio: (k, F, X0, X1) => span(X0, X1, F.t + 6, 3, k.T) + strip(X0, X1, F.x0, F.x1, () => 60, (x, w, i) => L(`M${x + w / 2},${F.t + 8} V${F.t + 18}`, k.T, 2) + Pa(`M${x + w / 2 - 8},${F.t + 28} h16 l-3,-10 h-10Z`, k.W) + Pa(`M${x + w / 2 - 8},${F.t + 28} L${x + w / 2 - 22},${F.b - 50} H${x + w / 2 + 22} L${x + w / 2 + 8},${F.t + 28}Z`, k.D1)
    + (i % 2 ? R(x + 10, F.b - 70, w - 20, 36, k.W) + R(x + 14, F.b - 66, w - 28, 28, k.T) + [0, 1, 2].map((j) => R(x + 18 + j * 10, F.b - 46 - [16, 10, 6][j], 6, [16, 10, 6][j], k.I)).join('') + R(x + w / 2 - 2, F.b - 34, 4, 30, k.W) : '')) + span(X0, X1, F.b - 4, 4, k.T),
  // the convention floor: the crowd fills the hall, banners hang from the rafters
  arena: (k, F, X0, X1) => strip(X0, X1, F.x0, F.x1, () => 44, (x, w, i) => R(x + 4, 30, w - 8, 30, i % 2 ? k.T : k.W) + L(`M${x},40 H${x + w}`, k.I, 2)) + crowd(X0, F.x0, 150, k, k.S, 12) + crowd(F.x1 + 6, X1, 150, k, k.S, 12) + crowd(X0, F.x0, 170, k, k.W, 10) + crowd(F.x1 + 6, X1, 170, k, k.W, 10),
  // the hotel ballroom: chandeliers, balloons up against the ceiling, the crowd below
  ballroom: (k, F, X0, X1) => strip(X0, X1, F.x0, F.x1, () => 80, (x, w, i) => L(`M${x + 40},${F.t + 2} v12`, k.I, 1.5) + Pa(`M${x + 24},${F.t + 24} L${x + 40},${F.t + 14} L${x + 56},${F.t + 24} l-6,8 h-20Z`, k.I) + Wn(x + 26, F.t + 32, 5, 1, 7, 0, 2, 6, k.I)
    + [[12, 64], [30, 80], [52, 58], [70, 90], [20, 104]].map(([dx, y], j) => C(x + dx, y + rnd(i * 5 + j) * 10, 8, j % 2 ? k.W : k.I) + L(`M${x + dx},${y + 8 + rnd(i * 5 + j) * 10} q4,10 0,20`, k.I, 1)).join('')) + crowd(X0, F.x0, 172, k, k.I, 11) + crowd(F.x1 + 4, X1, 172, k, k.I, 11),
  // the press room: the web of paper runs on over its rollers, bundles stacked on the floor
  press: (k, F, X0, X1) => span(X0, X1, 160, 16, k.I) + strip(X0, X1, F.x0, F.x1, () => 80, (x, w, i) => C(x + 20, 70, 9, k.I) + C(x + 60, 70, 9, k.I) + C(x + 20, 70, 3, k.W) + C(x + 60, 70, 3, k.W) + R(x + 16, 70, 8, 90, k.I) + R(x + 56, 70, 8, 90, k.I)
    + (i % 2 ? [0, 1, 2, 3].map((j) => R(x + 28, 148 - j * 8, 26, 8, k.W) + L(`M${x + 28},${148 - j * 8} h26`, k.I, 1)).join('') : '')) + span(X0, X1, 58, 6, k.W) + L(`M${X0},58 H${X1} M${X0},64 H${X1}`, k.I, 1),
};

/** The sides of a wide cut, drawn before the place so the place covers its own ground. */
export function flanks(place, k, X0, X1, opts = {}) {
  const F = frameOf(place);
  const fn = OUT[F.f] || IN[F.f] || IN.in;
  return fn(k, F, X0, X1, opts);
}
/** The background of a wide cut's sides: an interior's wall colour, or null for the sky. */
export function wallFill(place, k) {
  const F = frameOf(place);
  return OUT[F.f] ? null : wallOf(k, F);
}
