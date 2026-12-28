// The December vote of the Saint John game on the tested rules, with only invented members open to a bargain.
import fs from 'node:fs'; import * as R from '../rules.mjs'; import { makeHouse, sideOf, otherParty, world, INV } from '../house.mjs'; import { reading, brokerEvening, colleagueEvening, deputyEvening, STYLES, expected } from '../players.mjs'; import { newBroker } from '../bench.mjs';
const [file='play/game-41.json', which='w28', mode='sheet'] = process.argv.slice(2); INV.n=56; R.setT({ invHold:-8, realHold:6 });
const L=JSON.parse(fs.readFileSync(file)); const H=makeHouse(L,{party:'PC'}); H.book=R.newBook();
for (const v of L.votes) { H.at(v); H.youId=L.playerId; H.inv?.delete(L.playerId); const C=R.openVote(H,v); const live=v.free||Math.abs(C.paper.m-1)<=R.T.open[C.conf]; console.log('turn',v.turn+1,'w'+v.week,v.confidence?'CONF':'','paper',C.paper.y+'-'+C.paper.n,'away',C.paper.a,live?'LIVE':'',v.motion.slice(0,80)); }
