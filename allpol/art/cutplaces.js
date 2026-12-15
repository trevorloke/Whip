// More places for the cuts (style bible 8 and 10): the kinds of riding a member comes from (a farm, a mill town, a
// mine, a suburb, a downtown, a main street, a lake), the Peace Tower close to, and the redrawn Langevin Block,
// Uplands, the red chamber and the press room, so that places, regions and ridings have their own silhouettes rather
// than one dark block with windows. Each draws on the 300×200 board in ink (I), paper (W), the tint (T) and the
// screens (S, D1, D3); art/cutwide.js says how each runs on in a wide slot. Pure string functions; no text is drawn.
import { R, Pa, L, C, Wn, tree, bush, towerGroup } from './cutparts.js';

export const MORE_PLACES = {
  // a farm: a gambrel-roofed barn and its silo over the furrows, the house and a windbreak beside it
  farm: (k) => R(0, 150, 300, 50, k.T) + L('M0,150 H300', k.I, 1.5) + [0, 1, 2].map((i) => L(`M0,${158 + i * 7} H300`, k.I, 1)).join('')
    + R(26, 112, 42, 38, k.I) + Pa('M20,114 L47,92 L74,114Z', k.I) + R(34, 122, 9, 11, k.W) + R(51, 122, 9, 11, k.W) + R(42, 136, 9, 14, k.W)
    + Pa('M84,150 V100 L96,72 L140,54 L184,72 L196,100 V150Z', k.I) + Pa('M140,54 L184,72 L196,100 V150 H140Z', k.S)
    + R(122, 112, 36, 38, k.W) + L('M122,112 L158,150 M158,112 L122,150 M122,112 h36 v38 h-36Z', k.I, 2.5) + Pa('M131,82 h18 v16 h-18Z', k.W) + L('M84,100 L96,72 L140,54 L184,72 L196,100', k.W, 2)
    + R(204, 66, 26, 84, k.I) + Pa('M204,66 A13,13 0 0 1 230,66Z', k.I) + L('M204,86 h26 M204,106 h26 M204,126 h26', k.W, 1.5) + R(217, 66, 13, 84, k.S)
    + bush(252, 150, 14, k.I) + bush(274, 150, 11, k.I) + tree(292, 150, 34, k.I),
  // a mill town: the mill's saw-tooth roof and two stacks smoking over the river, a log boom, houses up the bank
  mill: (k) => R(0, 150, 300, 50, k.W) + R(0, 160, 300, 40, k.T) + L('M0,160 H300', k.I, 1.5)
    + C(186, 30, 9, k.S) + C(198, 20, 12, k.S) + C(216, 14, 10, k.S) + C(220, 40, 7, k.S) + C(232, 32, 9, k.S)
    + R(180, 42, 12, 66, k.I) + R(214, 54, 12, 54, k.I) + R(178, 42, 16, 4, k.I) + R(212, 54, 16, 4, k.I)
    + Pa('M86,150 V106 L110,90 V106 L134,90 V106 L158,90 V106 L182,90 V106 H244 V150Z', k.I) + Wn(94, 116, 7, 1, 20, 0, 10, 14, k.W) + R(196, 120, 40, 30, k.W) + L('M196,120 h40 M206,120 v30 M216,120 v30 M226,120 v30', k.I, 1.5) + R(182, 106, 62, 44, k.S)
    + [[20, 124], [46, 130], [62, 118]].map(([x, y]) => R(x, y, 18, 150 - y, k.I) + Pa(`M${x - 2},${y} L${x + 9},${y - 10} L${x + 20},${y}Z`, k.I) + R(x + 6, y + 6, 6, 6, k.W)).join('')
    + [0, 1, 2, 3, 4].map((i) => Pa(`M${40 + i * 32},${170 + (i % 2) * 6} h26 a3,3 0 0 1 0,6 h-26 a3,3 0 0 1 0,-6Z`, k.W) + L(`M${40 + i * 32},${173 + (i % 2) * 6} h26`, k.I, 1)).join('')
    + tree(262, 150, 40, k.I) + tree(282, 150, 32, k.I),
  // a mining town: the headframe with its sheave wheel over the shaft, the hoist house, a smelter stack, slag
  headframe: (k) => R(0, 150, 300, 50, k.W) + L('M0,150 H300', k.I, 1.5) + Pa('M0,150 Q44,96 96,150Z', k.D3)
    + Pa('M118,150 L136,40 H146 L164,150 H156 L141,52 L126,150Z', k.I) + Pa('M146,40 L186,150 H178 L143,52Z', k.I) + L('M124,124 H160 M128,98 H154 M132,72 H150 M124,124 L154,98 L128,98 L150,72', k.I, 2) + L('M160,124 L176,124 M152,98 L168,98', k.I, 2)
    + C(141, 36, 11, k.I) + C(141, 36, 7, k.W) + C(141, 36, 2.5, k.I) + L('M141,47 V150', k.I, 1)
    + R(180, 116, 56, 34, k.I) + Pa('M176,116 L208,98 L240,116Z', k.I) + Wn(186, 124, 3, 1, 16, 0, 8, 9, k.W) + R(208, 98, 32, 52, k.S)
    + C(268, 12, 8, k.S) + C(282, 8, 10, k.S) + C(290, 22, 7, k.S) + R(258, 18, 12, 132, k.I) + R(256, 18, 16, 4, k.I)
    + [10, 36, 62].map((x) => R(x, 134, 20, 16, k.I) + Pa(`M${x - 2},134 l12,-10 l12,10Z`, k.I) + R(x + 7, 139, 6, 6, k.W)).join('') + Pa('M92,154 h22 l-2,-10 h-18Z', k.I) + C(97, 155, 2.5, k.I) + C(109, 155, 2.5, k.I),
  // a suburb: a bungalow and a split-level on their lawns, a station wagon in the drive, young trees on stakes
  suburb: (k) => R(0, 150, 300, 50, k.T) + L('M0,150 H300', k.I, 1.5) + L('M0,172 H300', k.W, 3) + Pa('M118,150 h34 l14,30 h-62Z', k.W)
    + Pa('M28,106 L88,84 L162,106Z', k.I) + R(36, 106, 120, 44, k.I) + R(48, 116, 42, 18, k.W) + L('M62,116 v18 M76,116 v18', k.I, 2) + R(118, 116, 32, 34, k.W) + L('M118,124 h32 M118,132 h32 M118,140 h32', k.I, 1.5) + R(98, 124, 10, 26, k.W) + L('M60,84 V66 M52,70 H68 M54,74 H66', k.I, 1.5)
    + R(186, 114, 46, 36, k.I) + Pa('M182,114 L209,100 L236,114Z', k.I) + R(228, 98, 50, 52, k.I) + Pa('M224,98 L253,84 L282,98Z', k.I) + R(194, 122, 26, 12, k.W) + R(236, 106, 34, 14, k.W) + R(240, 128, 14, 10, k.W) + R(228, 98, 50, 52, k.S)
    + Pa('M114,166 V158 Q114,150 122,150 H144 L152,144 H174 Q180,144 182,152 L184,166Z', k.I) + R(122, 152, 22, 6, k.W) + R(154, 147, 18, 6, k.W) + C(128, 167, 6, k.I) + C(172, 167, 6, k.I) + C(128, 167, 2, k.W) + C(172, 167, 2, k.W)
    + bush(14, 150, 9, k.I) + R(13, 130, 1.5, 20, k.I) + bush(172, 150, 8, k.I) + bush(290, 150, 9, k.I),
  // a downtown: towers of different heights and tops, ribbon windows, a spire, two curved towers, the street below
  downtown: (k) => R(0, 150, 300, 50, k.T) + L('M0,150 H300', k.I, 1.5) + L('M0,170 h20 M40,170 h20 M80,170 h20 M120,170 h20 M160,170 h20 M200,170 h20 M240,170 h20 M280,170 h20', k.W, 2)
    + R(30, 60, 30, 90, k.D3) + R(134, 50, 28, 100, k.D3) + R(254, 70, 34, 80, k.D3)
    + Pa('M64,150 V64 H70 V44 H78 V30 H92 V44 H100 V64 H106 V150Z', k.I) + [0, 1, 2, 3, 4, 5, 6, 7].map((i) => L(`M70,${74 + i * 9} H100`, k.W, 2)).join('')
    + R(112, 84, 40, 66, k.I) + Wn(116, 88, 6, 1, 6, 0, 3, 58, k.W)
    + R(160, 40, 30, 110, k.I) + Pa('M160,40 L175,22 L190,40Z', k.I) + R(174, 4, 2, 20, k.I) + Wn(164, 48, 4, 8, 7, 12, 4, 7, k.W)
    + Pa('M200,150 V62 Q202,52 222,48 V150Z', k.I) + Pa('M228,150 V42 Q246,46 250,58 V150Z', k.I) + [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => L(`M204,${66 + i * 9} H220 M232,${62 + i * 9} H248`, k.W, 1.5)).join('')
    + R(16, 118, 46, 32, k.I) + Wn(20, 124, 4, 2, 11, 12, 6, 6, k.W) + R(256, 112, 44, 38, k.I) + Wn(260, 118, 4, 2, 10, 14, 5, 7, k.W) + R(200, 62, 50, 88, k.S),
  // a main street: brick fronts with cornices and awnings, a church steeple behind, lamps and a parked car
  mainstreet: (k) => R(0, 150, 300, 50, k.W) + R(0, 156, 300, 44, k.T) + L('M0,150 H300', k.I, 1.5)
    + Pa('M150,74 L159,22 L168,74Z', k.D3) + R(150, 74, 18, 30, k.D3)
    + [[6, 52, 74, 0], [58, 48, 92, 1], [106, 64, 62, 0], [170, 46, 98, 1], [216, 50, 70, 0], [266, 40, 84, 1]].map(([x, w, h, light]) => {
      const top = 150 - h, face = light ? k.W : k.I, win = light ? k.I : k.W;
      return R(x, top, w, h, face) + L(`M${x},${top} V150 M${x + w},${top} V150`, k.I, 1.5) + R(x - 1, top, w + 2, 5, k.I) + Pa(`M${x + w / 2 - 10},${top} l10,-8 l10,8Z`, k.I) + Wn(x + 6, top + 10, Math.floor((w - 8) / 12), Math.max(1, Math.floor((h - 34) / 16)), 12, 16, 6, 10, win, true)
        + Pa(`M${x + 2},128 h${w - 4} l4,8 h${-(w + 4)}Z`, k.T) + L(`M${x + 2},128 h${w - 4} l4,8 h${-(w + 4)}Z`, k.I, 1) + R(x + 6, 138, w - 12, 12, light ? k.D3 : k.T);
    }).join('')
    + R(100, 108, 2, 42, k.I) + C(101, 106, 4, k.I) + R(212, 108, 2, 42, k.I) + C(213, 106, 4, k.I) + Pa('M120,170 v-8 l6,-8 h28 l6,8 v8Z', k.I) + C(128, 171, 4, k.I) + C(152, 171, 4, k.I),
  // a lake: a cottage with its screened porch and dock, a canoe drawn up, pines and the far shore
  lakeside: (k) => R(0, 128, 300, 72, k.T) + Pa('M0,128 Q60,112 120,120 T240,114 T300,122 V128Z', k.D3)
    + R(40, 106, 62, 28, k.I) + Pa('M32,108 L71,82 L110,108Z', k.I) + R(46, 112, 26, 16, k.W) + L('M54,112 v16 M62,112 v16', k.I, 1.5) + R(84, 86, 6, 14, k.I) + R(80, 116, 10, 18, k.W)
    + R(98, 132, 76, 5, k.I) + [104, 130, 156].map((x) => R(x, 137, 3, 12, k.I)).join('') + Pa('M150,160 Q192,172 234,160 Q192,166 150,160Z', k.I) + L('M150,160 Q192,170 234,160', k.I, 2)
    + [[196, 64], [214, 76], [232, 58], [252, 72], [270, 62], [288, 80], [10, 92], [24, 100]].map(([x, h]) => tree(x, 132, h, k.I)).join('') + Pa('M190,134 q20,-12 44,-4 l12,6Z', k.I)
    + L('M30,176 q12,-3 24,0 M110,186 q12,-3 24,0 M250,180 q12,-3 24,0', k.W, 2),
  // the Peace Tower close to: the tower over the main door, the front's gables and lancet windows either side, the
  // Centennial Flame's basin on the walk
  'tower-close': (k) => R(0, 184, 300, 16, k.W) + L('M0,184 H300', k.I, 1.5)
    + [14, 206].map((x) => R(x, 104, 80, 80, k.D3) + L(`M${x},104 V184 M${x + 80},104 V184`, k.I, 2) + Pa(`M${x - 2},104 L${x + 40},74 L${x + 82},104Z`, k.I) + Wn(x + 10, 116, 4, 2, 18, 32, 8, 22, k.W, true) + R(x + 36, 84, 8, 10, k.W)).join('')
    + `<g transform="translate(150,184) scale(1.12)">${towerGroup({ ink: k.I, paper: k.W, roof: k.W, flag: k.W, shade: k.S })}</g>`
    + Pa('M112,196 Q150,186 188,196Z', k.I) + Pa('M146,188 q4,-14 4,-18 q4,8 4,18Z', k.T),
  // the Langevin Block: sandstone, its copper mansard and dormers, the corner pavilions and the centre tower with
  // their tall roofs, chimneys
  'mansard-block': (k) => R(0, 152, 300, 48, k.W) + L('M0,152 H300', k.I, 1.5)
    + R(44, 92, 212, 60, k.W) + L('M44,92 V152 M256,92 V152', k.I, 2) + Pa('M38,92 L50,62 H250 L262,92Z', k.I) + Wn(62, 70, 9, 1, 20, 0, 8, 14, k.W, true) + R(86, 50, 6, 14, k.I) + R(208, 50, 6, 14, k.I)
    + Wn(76, 100, 6, 2, 10, 24, 5, 14, k.I, true) + Wn(176, 100, 6, 2, 10, 24, 5, 14, k.I, true) + L('M44,120 H256', k.I, 1.5)
    + [[28, 30], [242, 30]].map(([x, w]) => R(x, 72, w, 80, k.W) + L(`M${x},72 V152 M${x + w},72 V152 M${x},72 H${x + w}`, k.I, 2) + Pa(`M${x - 4},72 L${x + w / 2},30 L${x + w + 4},72Z`, k.I) + R(x + w / 2 - 1, 22, 2, 10, k.I) + Wn(x + 8, 82, 2, 3, 9, 22, 5, 14, k.I, true)).join('')
    + R(132, 60, 36, 92, k.W) + L('M132,60 V152 M168,60 V152', k.I, 2) + Pa('M128,60 L150,10 L172,60Z', k.I) + Wn(142, 68, 2, 2, 12, 22, 6, 16, k.I, true) + Pa('M140,152 V128 A10,10 0 0 1 160,128 V152Z', k.I)
    + R(150, 92, 106, 60, k.S) + R(257, 72, 15, 80, k.S),
  // Uplands: the jet at the gate over the apron, the low terminal behind, the control tower
  terminal: (k) => R(0, 152, 300, 48, k.W) + L('M0,152 H300', k.I, 1.5) + L('M0,160 H300', k.T, 3)
    + R(10, 108, 280, 44, k.W) + L('M10,108 V152 M290,108 V152', k.I, 1.5) + R(8, 104, 284, 5, k.I) + Wn(16, 114, 14, 1, 20, 0, 14, 12, k.T) + R(150, 108, 140, 44, k.S)
    + R(256, 50, 12, 58, k.I) + Pa('M244,50 H280 L274,34 H250Z', k.I) + R(250, 38, 24, 9, k.W) + L('M262,34 V24', k.I, 1.5)
    + Pa('M36,146 Q36,130 56,128 H226 L238,128 Q256,130 260,136 Q262,142 252,146Z', k.I)
    + Pa('M224,128 L236,90 H250 L248,128Z', k.I) + R(230, 88, 30, 5, k.I) + Pa('M200,118 h34 q6,0 6,5 q0,5 -6,5 h-34Z', k.I)
    + Wn(70, 133, 14, 1, 10, 0, 4, 5, k.W) + Pa('M40,134 q4,-4 10,-4 v6Z', k.W)
    + Pa('M110,144 L150,170 H166 L146,144Z', k.I) + L('M80,146 V156 M200,146 V156', k.I, 2) + C(80, 157, 3, k.I) + C(200, 157, 3, k.I),
  // the red chamber: down the aisle to the throne under its canopy, the benches either side, the coffered ceiling
  // and the great paintings on the walls
  'red-chamber': (k) => R(20, 26, 260, 148, k.T)
    + Pa('M20,26 H280 L212,62 H88Z', k.I) + L('M54,44 H246 M88,26 L106,62 M150,26 V62 M212,26 L194,62', k.T, 1.5)
    + Pa('M20,26 L88,62 V124 L20,174Z', k.S) + Pa('M280,26 L212,62 V124 L280,174Z', k.S)
    + Pa('M30,56 L74,72 V104 L30,100Z', k.W) + L('M30,56 L74,72 V104 L30,100Z', k.I, 2) + Pa('M270,56 L226,72 V104 L270,100Z', k.W) + L('M270,56 L226,72 V104 L270,100Z', k.I, 2)
    + Pa('M128,124 V78 L150,62 L172,78 V124Z', k.I) + Pa('M141,124 V96 A9,9 0 0 1 159,96 V124Z', k.W) + R(112, 106, 12, 18, k.I) + R(176, 106, 12, 18, k.I)
    + Pa('M88,124 H212 L280,174 H20Z', k.W) + Pa('M130,124 H170 L196,174 H104Z', k.T)
    + [0, 1, 2, 3].map((i) => Pa(`M${86 - i * 18},${128 + i * 12} L${120 - i * 4},${128 + i * 12} V${134 + i * 12} L${80 - i * 18},${136 + i * 12}Z`, k.I) + Pa(`M${214 + i * 18},${128 + i * 12} L${180 + i * 4},${128 + i * 12} V${134 + i * 12} L${220 + i * 18},${136 + i * 12}Z`, k.I)).join('')
    + Pa('M140,150 H160 L164,160 H136Z', k.I),
  // the press room: a rotary press with the white web of paper running over its cylinders, folded papers stacking
  'printing-press': (k) => R(20, 26, 260, 150, k.T) + R(20, 160, 260, 16, k.I)
    + Wn(34, 32, 5, 1, 50, 0, 32, 22, k.W)
    + R(46, 70, 72, 90, k.I) + R(132, 70, 72, 90, k.I) + C(82, 96, 15, k.W) + C(82, 96, 7, k.I) + C(82, 132, 15, k.W) + C(82, 132, 7, k.I) + C(168, 96, 15, k.W) + C(168, 96, 7, k.I) + C(168, 132, 15, k.W) + C(168, 132, 7, k.I)
    + L('M20,62 H64 Q82,62 82,80 V114 Q82,114 100,114 H150 Q168,114 168,96 V80 Q168,62 186,62 H214 L232,112', k.W, 7) + L('M20,62 H64 Q82,62 82,80 V114 H150 Q168,114 168,96 V80 Q168,62 186,62 H214 L232,112', k.I, 1)
    + R(212, 112, 68, 6, k.I) + R(216, 118, 4, 42, k.I) + R(272, 118, 4, 42, k.I)
    + [0, 1, 2].map((i) => Pa(`M${226 + i * 14},112 l10,-10 h12 l-10,10Z`, k.W)).join('')
    + [0, 1, 2, 3, 4].map((i) => R(226, 152 - i * 7, 40, 7, k.W) + L(`M226,${152 - i * 7} h40`, k.I, 1)).join('') + R(118, 70, 14, 90, k.S),
};

export const MORE_TINTS = { farm: 'green', mill: 'blue', headframe: 'ochre', suburb: 'green', downtown: 'blue', mainstreet: 'red', lakeside: 'blue', 'tower-close': 'blue' };
export const MORE_LABELS = {
  farm: 'A barn and its silo on a farm', mill: 'A paper mill on the river', headframe: 'A mine headframe and smelter stack', suburb: 'Split-level houses on a suburban street',
  downtown: 'Office towers downtown', mainstreet: 'Brick shopfronts on a main street', lakeside: 'A cottage and dock on a lake', 'tower-close': 'The Peace Tower over the main door of the Centre Block',
};
