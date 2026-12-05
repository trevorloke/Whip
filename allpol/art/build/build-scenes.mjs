// Writes assets/cartoon-scenes.json from art/cartoons.js SCENES (ARCH §4.2, §9.7): the catalogue ENGINE's
// press.pickCartoon reads. Run: node art/build/build-scenes.mjs   (tests/art checks the two stay in sync)
import { writeFileSync } from 'node:fs';
import { SCENES } from '../cartoons.js';

const out = new URL('../../assets/cartoon-scenes.json', import.meta.url);
const rows = SCENES.map(({ id, title, castSlots, labelSlots, propSlots, topics, satire, realSafe }) =>
  ({ id, title, castSlots, labelSlots, propSlots, topics, satire, realSafe }));
writeFileSync(out, JSON.stringify(rows, null, 1) + '\n');
console.log(`wrote ${rows.length} scenes to assets/cartoon-scenes.json`);
