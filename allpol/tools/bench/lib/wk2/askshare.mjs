// How often do the six ask for at least 1.3 and 1.2 times the open hours? From a file of played games. node askshare.mjs <games.jsonl>
import { readFileSync } from 'node:fs';
const rows = readFileSync(process.argv[2], 'utf8').trim().split('\n').map(JSON.parse), st = {};
for (const r of rows) { if (!['accept', 'careful'].includes(r.bot)) continue; for (const [ph, asked, open] of r.asks6) { for (const k of [ph, 'all']) { const x = (st[k] ||= { n: 0, a13: 0, a12: 0, a10: 0, r: [] }); x.n++; const q = asked / open; if (q >= 1.3) x.a13++; if (q >= 1.2) x.a12++; if (q >= 1) x.a10++; x.r.push(q); } } }
for (const [k, x] of Object.entries(st)) { x.r.sort((a, b) => a - b); console.log(k.padEnd(9), 'n', x.n, '| >=1.3', Math.round(100 * x.a13 / x.n) + '%', '| >=1.2', Math.round(100 * x.a12 / x.n) + '%', '| >=1', Math.round(100 * x.a10 / x.n) + '%', '| median', x.r[x.r.length >> 1].toFixed(2), '| lowest tenth', x.r[Math.floor(x.r.length / 10)].toFixed(2)); }
