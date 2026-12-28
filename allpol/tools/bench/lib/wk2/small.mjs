import { readFileSync } from 'node:fs'; import { table, mean } from './desk-deal.mjs';
const rows = readFileSync(process.argv[2], 'utf8').trim().split('\n').map(JSON.parse), T = table(rows); void mean;
const cols = ['score', 'seat', 'posts', 'standing', 'place', 'first%', 'beats accept%', 'lose seat', 'nomin', 'post', 'people lost', 'friends', 'yes of 6', 'strain'];
console.log('planner'.padEnd(11), cols.map((c) => c.padStart(8)).join(' ')); for (const [k, v] of Object.entries(T)) console.log(k.padEnd(11), cols.map((c) => String(v[c]).padStart(Math.max(8, c.length))).join(' '));
