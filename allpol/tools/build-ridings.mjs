// Builds data/ridings.json (ARCH §4.2) from the SOURCE files ridings-1979.json and people-1979.json,
// and from data/npcs-mps.json (run build-mps.mjs first).
// - ids: engine/ids.js ridingIds() ("ON-071"; never renumbered)
// - baseShares: the real 1979 shares / 100, renormalized to sum 1 (D15)
// - locks: leaders, ministers (incl. ministers of state), the Speaker, House officers, anchored seats (DESIGN §3.3)
// - travelBand: DESIGN §2.3 (Ottawa area 0, ON/QC 4, Atlantic 8, Prairies 10, BC 12, North 16)
// - personalVote: Prince Albert only (Diefenbaker) [est]
import { ridingIds } from '../engine/ids.js';
import { data, writeData } from './lib.mjs';

const src = data('ridings-1979.json');
const mps = data('npcs-mps.json');
const rid = ridingIds(src);
const mpByRiding = new Map(mps.map((m) => [m.ridingId, m]));

const OTTAWA_AREA = new Set(['ON|Nepean—Carleton', 'ON|Ottawa Centre', 'ON|Ottawa West', 'ON|Ottawa—Carleton', 'ON|Ottawa—Vanier', 'QC|Hull', 'QC|Gatineau']);
const BAND = { Ontario: 4, Quebec: 4, Atlantic: 8, Prairies: 10, BC: 12, North: 16 };
const LEADERS = new Set(['joe-clark', 'pierre-trudeau', 'ed-broadbent', 'fabien-roy']);
const SPEAKER = new Set(['james-jerome']);
// Chief Government Whip (Kempling, verified in people-1979 houseOfficers), Opposition House Leader and whip, NDP House Leader.
const HOUSE_OFFICERS = new Set(['bill-kempling', 'allan-maceachen', 'thomas-lefebvre', 'stanley-knowles']);
// Anchored seats: Prince Albert (Diefenbaker; vacancy and by-election set piece) and Burin—St. George's
// (Jamieson leaves to lead the Newfoundland Liberals; by-election 19 Sep 1979).
const ANCHORED = new Set(['john-diefenbaker', 'donald-jamieson']);
// Core cast (Stage 2 CONTENT): voiced Tier S/A figures in npcs-core.json keep their seats, so no player start
// writes them out of the world. Social Credit MPs other than Roy stay pickable (DESIGN §3.3: a SoCred player
// displaces one of the other five). lockReason 'anchor' (they are anchored figures, DESIGN §3.3).
const CORE_CAST = new Set(['bob-rae', 'jean-chretien', 'marc-lalonde', 'andre-ouellet', 'herb-gray', 'jeanne-sauve',
  'lloyd-axworthy', 'monique-begin', 'bill-blaikie', 'pauline-jewett', 'george-hees', 'robert-coates']);
const isMinister = (roles) => roles.some((r) => /^(Minister|Secretary of State|President of the|Leader of the Government|Postmaster|Solicitor General|Prime Minister)/.test(r));

function shares(o) {
  const keys = ['PC', 'LIB', 'NDP', 'SC', 'OTH'];
  const tot = keys.reduce((s, k) => s + (o[k] || 0), 0) || 1;
  const out = {};
  let acc = 0;
  keys.forEach((k, i) => {
    out[k] = i < keys.length - 1 ? Math.round(((o[k] || 0) / tot) * 10000) / 10000 : 0;
    acc += out[k];
  });
  out.OTH = Math.round((1 - acc) * 10000) / 10000;
  if (out.OTH < 0) { out.PC += out.OTH; out.OTH = 0; }
  return out;
}

const out = src.map((r) => {
  const id = rid.get(r);
  const mp = mpByRiding.get(id);
  if (!mp) throw new Error('no MP for ' + id);
  const pid = mp.sourceId;
  let lockReason = null;
  if (LEADERS.has(pid)) lockReason = 'leader';
  else if (SPEAKER.has(pid)) lockReason = 'speaker';
  else if (isMinister(mp.roles1979)) lockReason = 'minister';
  else if (HOUSE_OFFICERS.has(pid)) lockReason = 'house_officer';
  else if (ANCHORED.has(pid)) lockReason = 'anchor';
  else if (CORE_CAST.has(pid)) lockReason = 'anchor';
  const r80 = r.result1980 || null;
  return {
    id,
    name: r.name,
    prov: r.provinceCode,
    region: r.region,
    setting: r.setting,
    language: r.language,
    margin: r.margin,
    marginPct: r.margin1979Pct,
    electors: r.electors1979,
    turnoutPct: r.turnout1979Pct,
    baseShares: shares(r.shares1979),
    votes1979: r.votes1979,
    winner1979: r.winner1979,
    secondPlace1979: r.secondPlace1979,
    mpNpcId: mp.id,
    locked: lockReason !== null,
    heldBy: lockReason ? mp.id : null,
    lockReason,
    travelBand: OTTAWA_AREA.has(r.provinceCode + '|' + r.name) ? 0 : BAND[r.region],
    personalVote: pid === 'john-diefenbaker'
      ? { party: 'PC', npcId: mp.id, pts: 12, conf: 'est', note: 'design value: share of the 1979 PC vote that was Diefenbaker\'s own; removed when the seat falls vacant (ARCH §6.6)' }
      : null,
    shares1980: r80 ? shares(r80.shares) : null,
    winner1980: r80 ? r80.winner : null,
    winner1980Name: r80 ? r80.winnerName : null,
    conf: {
      winner1979: r.confidence.winner1979 === 'verified' ? 'firm' : 'fairly_sure',
      shares1979: 'fairly_sure',
      results1980: r.confidence.results1980 === 'verified' ? 'firm' : 'fairly_sure',
      setting: 'est',
      language: 'est',
      travelBand: 'est',
    },
  };
});
out.sort((a, b) => (a.id < b.id ? -1 : 1));
writeData('ridings.json', out, { compactRows: true });
const locked = out.filter((r) => r.locked);
console.log('ridings.json', out.length, 'ridings;', locked.length, 'locked;', 'PC unlocked:', out.filter((r) => r.winner1979 === 'PC' && !r.locked).length);
