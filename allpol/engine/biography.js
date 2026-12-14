// The biography writes itself (owner, 7 Dec: "Auto populate the biography based on selections but allow a player to
// make changes"). From the answers and the record this composes a third-person life in the voice of a 1979 newspaper
// profile: several real paragraphs, real places and years, the real figures the record touches, varied sentence
// shapes and never a list in prose form. It also writes the one-paragraph press-kit version, the signature line,
// the hometown paper's profile of the newcomer and the timeline. Pure and seeded: the same answers give the same
// words, and changing one answer rewrites only the paragraph it belongs to.
//
// Hand edits are the player's: syncBio never overwrites an edited paragraph. When a later choice changes what that
// paragraph was written from, the new wording is offered beside it ("Update" or "Keep mine").
import { aOrAn } from './util.js';
import { rngFrom } from './rng.js';
import { PARTY_INFO, AMBITIONS } from './rules/creation.js';
import { OFFICES, BANNERS, PROV_NAME, PROV_REGION, LEGISLATURE, placeOf } from './rules/offices.js';
import { TRADES, TEMPERS, FLAWS, COLOURS, STYLED, JOB, tradeLabel, nativeFor, bornDefault } from './life.js';
import { titleOf, styleAs, neighbours, officeWeight, stature, spanLong, presentOffice, bannerMismatch, fedFamily, GAME_YEAR } from './record.js';

const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty'];
export const num = (n) => (n <= 20 ? NUM[n] : n < 60 ? `${TENS[Math.floor(n / 10)]}${n % 10 ? `-${NUM[n % 10]}` : ''}` : String(n));
const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const an = (w) => `${aOrAn(w)} ${w}`;
const list = (a) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const PRON = { m: { he: 'he', him: 'him', his: 'his', man: 'man' }, f: { he: 'she', him: 'her', his: 'her', man: 'woman' }, '?': { he: 'they', him: 'them', his: 'their', man: 'native' } };
const PARTY_PL = { PC: 'Progressive Conservatives', LIB: 'Liberals', NDP: 'New Democrats', SC: 'Social Crediters' };
const PARTY_A = { PC: 'a Progressive Conservative', LIB: 'a Liberal', NDP: 'a New Democrat', SC: 'a Social Crediter' };
const PARTY_SIDE = { PC: 'on the government side, six seats short of a majority, where every member\'s vote is counted twice', LIB: 'on the Opposition benches, among Liberals who are still surprised to be there', NDP: 'in the corner of the House the New Democrats call their own, twenty-six strong', SC: 'with the six Créditistes whose votes the government cannot do without' };
const EXPORTS = { farm: 'grain and grievances about freight rates', port: 'fish and petitions about the wharf', mill: 'lumber, paper and delegations', mining: 'ore and royal commissions', capital: 'civil servants and briefs', city: 'money and opinions', transport: 'freight and telegrams', town: 'letters to the minister' };
const TOWN_LINE = { Prairies: 'a grain elevator, a rink and a main street two blocks long', Atlantic: 'a wharf, a church and the weather', Quebec: 'a steeple, a caisse populaire and the river', Ontario: 'a main street, a fall fair and a branch plant', BC: 'a sawmill, a mountain and a long road out', North: 'a landing strip, a Bay store and a long winter' };

// ------------------------------------------------------------------------------------------------ the context
function context(world, c) {
  const l = c.life || {};
  const g = STYLED[l.styled]?.gender || (c.gender === 'f' || c.gender === 'm' ? c.gender : '?');
  const full = String(c.name || '').trim() || 'The newcomer';
  const sur = full.split(/\s+/).slice(-1)[0];
  // styled as nobody yet: the surname stands where a pronoun would
  const pr = g === '?' ? { he: sur, him: 'them', his: 'their', man: 'native' } : PRON[g];
  const position = c.position || null;
  const born = +l.born || (c.age ? GAME_YEAR - c.age : 0) || (position ? bornDefault(position) : 1939);
  const r = c.ridingDeferred ? null : world?.ridingById?.[c.ridingId] || null;
  const prov = l.homeProv || r?.prov || null;
  const town = String(l.hometown || c.hometown || (r ? r.name.split(/[—–]/)[0].trim() : '') || '').trim();
  const place = town ? placeOf(prov, town) : null;
  const region = PROV_REGION[prov] || r?.region || 'Ontario';
  const record = (c.record || []).filter((e) => OFFICES[e.kind]).slice().sort((a, b) => a.from - b.from || (a.to ?? 9999) - (b.to ?? 9999));
  const top = record.slice().sort((a, b) => officeWeight(b) - officeWeight(a))[0] || null;
  const outlet = world?.outletById?.[c.outlet]?.name || null;
  const party = position === 'media' ? null : c.party || null;
  const trades = [l.trade, l.trade2].filter((t) => TRADES[t]);
  const tradeWord = (t) => (t === 'indigenous_leader' ? 'community leader' : t === 'physician' ? (g === 'f' ? 'nurse' : 'doctor') : tradeLabel(t, prov, g).toLowerCase().replace(/ or .*/, '').replace('marchand général', 'storekeeper').replace('notaire', 'notary'));
  const native = l.native || (world ? nativeFor(world, c) : 'en');
  return {
    c, l, g, ...pr, He: cap(pr.he), His: cap(pr.his), full, sur, hon: STYLED[l.styled] ? `${STYLED[l.styled].label} ${sur}` : sur, position, born, age: GAME_YEAR - born,
    r, prov, town, place, region, provName: PROV_NAME[prov] || '', record, top, outlet, party, partyLabel: PARTY_INFO[party]?.label || '', trades, tradeWord, native,
    second: +l.second || 0, tempers: (l.temper || []).filter((t) => TEMPERS[t]).slice(0, 2), flaw: FLAWS[l.flaw] ? l.flaw : null, colour: COLOURS[l.colour] ? l.colour : null,
    want: AMBITIONS[l.want] ? l.want : (c.ambitions || [])[0] || null, job: l.job || null, st: stature(record), seed: (l.seed >>> 0) || 1,
    plan: position === 'media' ? 'reporter' : stature(record) >= 10 ? 'office' : 'newcomer',
  };
}
/** A picker that never opens two sentences running in the same shape. options: [shape, text][]. */
function picker(x, key) {
  const rng = rngFrom(x.seed, 'bio', key);
  // sentence patterns already used anywhere in this life (two offices are never told in the same words)
  const used = (x.used ||= new Set());
  const sig = (o) => `${o[0]}:${String(o[1]).replace(/\d+/g, '#').split(' ').slice(0, 3).join(' ')}:${String(o[1]).split(' ').slice(-2).join(' ').replace(/\d+/g, '#')}`;
  let last = null;
  return (options) => {
    const ok = options.filter((o) => o && o[1]);
    if (!ok.length) return '';
    const shaped = ok.filter((o) => o[0] !== last);
    const unseen = (shaped.length ? shaped : ok).filter((o) => !used.has(sig(o)));
    const pool = unseen.length ? unseen : shaped.length ? shaped : ok;
    const o = pool[Math.floor(rng.next() * pool.length) % pool.length];
    last = o[0];
    used.add(sig(o));
    return o[1];
  };
}
const posPhrase = (x) => {
  const P = x.partyLabel, rn = x.r?.name;
  switch (x.position) {
    case 'mp': return `the ${x.job === 'first' || !x.job ? 'new ' : ''}${P} member for ${rn || 'a riding still to be named'}`;
    case 'candidate': return rn ? `the ${P} candidate in ${rn}` : `a ${P} candidate looking for a riding`;
    case 'senator': return `a ${P} senator`;
    case 'staffer': return `a strategist for the ${P} party`;
    case 'organiser': return `an organiser for the ${P} party`;
    case 'media': return `a Press Gallery correspondent for ${x.outlet || 'a paper still to be named'}`;
    case 'mla': return 'a provincial member who is looking toward the Hill';
    case 'mayor': return 'a mayor with business on the Hill';
    case 'lobbyist': return 'a government-relations consultant with an office near the Hill';
    case 'union': return 'a labour leader with business on the Hill';
    case 'business': return `a businessman${x.g === 'f' ? '' : ''} whose cheques the ${P} party is glad to cash`.replace('businessman', x.g === 'f' ? 'businesswoman' : 'businessman');
    default: return 'a newcomer to Ottawa';
  }
};

// ------------------------------------------------------------------------------------------------ paragraphs
function ledePara(x) {
  const pick = picker(x, 'lede');
  const town = x.town || x.provName || 'home';
  const pos = posPhrase(x);
  let lede;
  if (x.plan === 'reporter') {
    lede = pick([
      ['N', `${x.full}, ${x.age}, joins the Parliamentary Press Gallery this season for ${x.outlet || 'a paper still to be named'}.`],
      ['P', `The newest desk in the Press Gallery belongs to ${x.full} of ${x.outlet || 'a paper still to be named'}${x.town ? `, late of ${x.town}` : ''}.`],
      ['D', x.outlet ? `${x.outlet} has sent ${x.full} to the Hill, which says something about the kind of year ${x.outlet} is expecting.` : null],
      ['N', `${x.full} has a Gallery pass, a telephone and a deadline, and at ${x.age} intends to make all three count.`],
    ]);
  } else if (x.plan === 'office' && x.top) {
    const t = titleOf(x.top), where = x.top.place || (['prov', 'seat'].includes(OFFICES[x.top.kind].where) ? PROV_NAME[x.top.prov] : null) || x.town || PROV_NAME[x.top.prov] || town;
    const comes = ['mla', 'mayor'].includes(x.position) ? 'turns to federal politics' : 'comes to Ottawa';
    const style = styleAs(x.record);
    lede = pick([
      ['P', `${where} knew ${x.full} long before Ottawa did.`],
      ['N', `${x.full} ${x.top.to == null ? 'is' : 'has already been'} ${t}; ${x.he} ${comes} as ${pos} with a record most people in this town spend a career trying to assemble.`],
      ['D', `In ${x.top.from}, when ${x.full} became ${t}, nobody in ${where} was talking about Ottawa.`],
      officeWeight(x.top) < 18 ? null : ['O', `Ottawa is full of people who have never run anything larger than an office. ${x.full}, ${t} ${spanLong(x.top)}, is not one of them.`],
      ['Q', style ? `"${cap(style)}" is how ${x.full} will be introduced for the rest of ${x.his} life, and ${x.he} knows it.` : null],
    ]);
  } else {
    const exp = EXPORTS[x.place?.kind || 'town'];
    lede = pick([
      ['P', x.town ? `${x.town} has sent many things to Ottawa over the years, most of them ${exp}. This year it sends ${x.full}.` : null],
      ['N', `${x.full} is ${x.age}${x.town ? `, comes from ${x.town}` : ''}, and is ${pos}.`],
      ['D', x.town && x.party ? `In ${x.town} they will tell you that ${x.full} was always going to end up in politics; the only question was under whose banner.` : null],
      ['N', `${x.full}, ${x.age}, is ${pos}${x.town ? `, and ${x.town} is still getting used to the idea` : ''}.`],
      ['S', x.position ? `${x.full} is new to this, and would be the first to say so.` : `${x.full} has a name and not much else yet. The rest is still to be told.`],
    ]);
  }
  // where and when: the era, and one line of the place
  const line = x.place?.line || (x.town ? TOWN_LINE[x.region] : null);
  const b = x.born;
  const era = b < 1919 ? [
    ['H', `${x.He} was born in ${b}${x.town ? ` in ${x.town}` : ''}, old enough to have worked through the Depression and to remember the war as a grown ${x.man === 'native' ? 'adult' : x.man}.`],
    ['D', `Born in ${b}, ${x.he} belongs to the generation that learned thrift in the thirties and never unlearned it.`],
  ] : b < 1929 ? [
    ['D', `Born in ${b}, ${x.he} grew up in the Depression${x.town ? ` in ${x.town}` : ''} and came of age in wartime.`],
    ['H', `${x.He} was a child of the twenties and a teenager of the thirties, which ${x.he} says explains ${x.his} view of debt.`],
  ] : b < 1939 ? [
    ['H', `${x.He} is a child of the Depression, born in ${b}${x.town ? ` in ${x.town}` : ''}.`],
    ['D', `Born in ${b}, ${x.he} was old enough to remember the telegrams of the war years and too young to receive one.`],
  ] : b < 1946 ? [
    ['H', `${x.He} is a war baby, born in ${b}${x.town ? ` in ${x.town}` : ''}, raised on other people's rationing stories.`],
    ['D', `Born in ${b}, ${x.he} started school as the men came home and has never known the country at war.`],
  ] : [
    ['H', `${x.He} was born in ${b}, in the first years of the boom${x.town ? `, and grew up in ${x.town}` : ''}.`],
    ['D', `Born in ${b}, ${x.he} is of the generation that filled the new schools as fast as they could be built.`],
  ];
  const where = line && x.town ? pick([
    ['C', `${x.town} is ${line}, and ${x.he} has never pretended to come from anywhere else.`],
    ['C', `Home is ${x.town}: ${line}.`],
    ['C', `${x.He} still describes ${x.town} the way people there do: ${line}.`],
  ]) : '';
  return [lede, pick(era), where].filter(Boolean).join(' ');
}

const FARM = {
  Prairies: ['three sections of wheat and barley', 'the Crow rate'], AB: ['a cow-calf operation in the foothills', 'feeder cattle'], Quebec: ['forty head of Holsteins and a sugar bush', 'industrial milk'],
  PE: ['ninety acres of potatoes', 'Sebagos by the hundredweight'], BC: ['twenty acres of McIntosh and cherries', 'apples by the box'], Ontario: ['corn, soybeans and a few hogs', 'corn'], Atlantic: ['a mixed farm, with a woodlot for the bad years', 'pulpwood'], North: ['a market garden under the midnight sun', 'hay'],
};
function tradePara(x) {
  if (!x.trades.length) return '';
  const pick = picker(x, 'trade');
  const t = x.trades[0], w = x.tradeWord(t), town = x.town || 'home';
  // years in a full-time office were not spent at the trade
  const office = x.record.filter((e) => OFFICES[e.kind].weight >= 10).reduce((s, e) => s + Math.max(0, (e.to ?? GAME_YEAR) - e.from), 0);
  const yrs = Math.max(3, Math.min(40, x.age - 22 - Math.min(office, 30)));
  const Y = num(yrs), Yc = cap(Y);
  const farm = FARM[x.prov] || FARM[x.region] || FARM.Ontario;
  const fem = x.g === 'f';
  const B = {
    farmer: [
      ['T', `For ${Y} years ${x.he} farmed outside ${town}: ${farm[0]}. ${x.He} can still tell you the price of ${farm[1]} in any year you care to name.`],
      ['N', `${x.sur} is ${an(w)} and says so before ${x.he} says anything else. The land outside ${town}, ${farm[0]}, has been in the family longer than the party has had an office in the county.`],
      ['T', `Before any of this there was the farm, ${farm[0]}, and ${Y} years of watching the sky and the bank in roughly equal measure.`],
    ],
    fisher: ['Atlantic', 'BC'].includes(x.region) ? [
      ['T', fem ? `${x.He} worked the line at the fish plant in ${town} for ${Y} years, and kept the books for a longliner besides.` : `${x.He} fished out of ${town} for ${Y} years, from the time ${x.he} was strong enough to haul a trap.`],
      ['N', `${x.sur} knows the price per pound at the wharf, what the plant pays, and how far apart those two numbers can drift in a bad season.`],
      ['T', `The water came first. ${Yc} years of it, out of ${town}, and a licence ${x.he} has never given up.`],
    ] : [
      ['T', fem ? `${x.He} spent ${Y} years in the ${x.region === 'Prairies' ? 'mine office' : 'mill office'} at ${town}, which is where a town finds out who is being laid off and when.` : `${x.He} went ${x.region === 'Quebec' ? 'into the bush' : 'underground'} young and spent ${Y} years as ${an(w)} around ${town}.`],
      ['N', `${x.sur} has carried a lunch pail. ${Yc} years of shift work around ${town} left ${x.him} with a bad shoulder and firm opinions about company towns.`],
    ],
    lawyer: [
      ['T', `${x.He} practised law in ${town} for ${Y} years: wills, deeds, the odd jury, and a great many people who paid late or not at all.`],
      ['N', `${x.sur} was called to the bar and hung a shingle in ${town}. ${Yc} years of other people's troubles followed.`],
      ['Q', `A lawyer by training, ${x.he} says the practice in ${town} taught ${x.him} that most quarrels are about a fence and the rest are about a will.`],
    ],
    notaire: [
      ['T', x.prov === 'QC' ? `${x.He} was a notaire in ${town} for ${Y} years, which in a Quebec town means every marriage contract, every mortgage and every family's secrets crossed ${x.his} desk.` : `${x.He} ran the ${w.replace(/ manager$/, '')} in ${town} for ${Y} years and knows who in the district is good for a loan.`],
      ['N', `${x.sur} spent ${Y} years as ${an(w)} in ${town}. People who have signed papers in front of ${x.him} tend to remember it.`],
    ],
    teacher: [
      ['T', `${x.He} taught school in ${town} for ${Y} years. Half the people ${x.he} meets at home were once marked by ${x.him}, and some have not forgiven the grade.`],
      ['N', `${x.sur} is a teacher. A classroom in ${town}, ${Y} years of it, is where ${x.he} learned to hold a room that would rather be elsewhere.`],
      ['Q', `${x.He} says ${Y} years of teaching in ${town} were the best preparation for politics anyone could ask for: nobody listens, everybody talks, and the bell always rings too soon.`],
    ],
    union: [
      ['T', `${x.He} came up through the union hall in ${town}: steward, then organiser, ${Y} years of grievances, strike votes and coffee that could strip paint.`],
      ['N', `${x.sur} is a union ${fem ? 'woman' : 'man'}. ${x.He} signed ${x.his} first card in ${town} and spent ${Y} years signing up other people.`],
    ],
    small_business: [
      ['T', `For ${Y} years ${x.his} name was over a door in ${town}. ${cap(an(w))} gives credit in February and collects in October, and learns a good deal about ${x.his} neighbours in between.`],
      ['N', `${x.sur} is ${an(w)} from ${town}, with ${Y} years of meeting a payroll that was sometimes only ${x.his} own.`],
      ['T', `The business in ${town} came first: ${Y} years as ${an(w)}, open six days and doing the books on the seventh.`],
    ],
    executive: [
      ['T', `${x.He} spent ${Y} years on the way up a company ladder, the last of them in an office with a door, and can read a balance sheet faster than most ministers can find one.`],
      ['N', `${x.sur} comes from business: ${Y} years of budgets, boards and the kind of meeting where the decision was taken before anyone sat down.`],
    ],
    journalist: [
      ['T', `${x.He} learned the trade on the night desk${x.place?.paper ? ` at ${x.place.paper}` : ` in ${town}`} and spent ${Y} years asking people questions they would rather not answer.`],
      ['N', `${x.sur} was a reporter first. ${Yc} years of council meetings, fires and elections in ${town} taught ${x.him} what a story is and who is lying about it.`],
    ],
    physician: [
      ['T', `${x.He} practised in ${town} for ${Y} years and has ${fem ? 'nursed' : 'delivered'} a fair share of the people who now vote there.`],
      ['N', `${x.sur} is ${fem ? 'a nurse' : 'a doctor'}. ${Yc} years of house calls around ${town} is a long time to be trusted with what people do not tell their families.`],
    ],
    clergy: [
      ['T', `${x.He} had a pulpit in ${town} for ${Y} years: baptisms, weddings, and more funerals than ${x.he} likes to count.`],
      ['N', `${x.sur} came to politics from the church. ${Yc} years of Sunday mornings in ${town} taught ${x.him} to say something in twenty minutes and sit down.`],
    ],
    veteran: [
      ['T', `${x.He} gave ${Y} years to the service before coming home to ${town}, and still stands when the anthem is played on television.`],
      ['N', `${x.sur} is a soldier by training. The ${Y} years in uniform show in how ${x.he} runs a meeting: it starts on time and it ends.`],
    ],
    staffer: [
      ['T', `${x.He} has never held a job that was not politics: ${Y} years of envelopes, telephone banks and campaign offices that smelled of cold coffee.`],
      ['N', `${x.sur} is a party ${fem ? 'woman' : 'man'} to the bone. ${x.He} was licking stamps at an age when others were learning to drive, and has ${Y} years of campaigns behind ${x.him}.`],
    ],
    activist: [
      ['T', `${x.He} spent ${Y} years organising in ${town}: tenants, co-operatives, and meetings in church basements that ran past eleven.`],
      ['N', `${x.sur} started with a petition. ${Yc} years of community work in ${town} followed, most of it unpaid and all of it remembered.`],
    ],
    oilpatch: [
      ['T', x.region === 'Prairies' ? `${x.He} spent ${Y} years in the oil patch: leases, rigs and lunches in Calgary where a handshake still closed a deal.` : `${x.He} spent ${Y} years as ${an(w)}, and knows what a royalty is and who ends up paying it.`],
      ['N', `${x.sur} comes out of the resource business. ${Yc} years of it left ${x.him} with a working knowledge of geology and a low opinion of Ottawa's arithmetic.`],
    ],
    indigenous_leader: [
      ['T', `${x.He} has spoken for ${x.his} community for ${Y} years, to Indian Affairs officials who changed every eighteen months and to ministers who changed faster.`],
      ['N', `${x.sur} learned politics at the band office, where ${Y} years taught ${x.him} how long Ottawa can take to answer a letter.`],
    ],
  };
  let s = pick(B[t] || []);
  if (x.trades[1]) { const w2 = x.tradeWord(x.trades[1]); s += ` ${pick([['A', `There was a spell as ${an(w2)} as well, which ${x.he} mentions less often.`], ['A', `${x.He} has also been ${an(w2)}, and says the two trades have more in common than either would admit.`]])}`; }
  const COL = {
    curling: `In winter ${x.he} skips a curling rink and is said to be a poor loser.`, fiddle: `${x.He} plays the fiddle, well enough to be asked and too well to be allowed to stop.`, pilot: `${x.He} holds a bush pilot's licence and has landed on lakes that are not on every map.`,
    choir: `${x.He} sings in the church choir, second row, and has missed fewer Sundays than sittings.`, hockey: `${x.He} coaches peewee hockey, which ${x.he} calls the only politics that really matters to anyone.`, legion: `Friday evenings find ${x.him} at the Legion, where the talk is franker than at any caucus.`,
    crossword: `${x.He} does the crossword in ink, and finishes it.`, bees: `${x.He} keeps bees, and brings honey to people ${x.he} needs something from.`, boat: `${x.He} built a boat in the garage over three winters and had to take the door frame out to launch it.`,
    bridge: `${x.He} plays bridge for money and is rarely the one paying.`, snowshoes: `${x.He} runs the winter carnival at home, and has the frostbite to prove it.`, horses: `${x.He} shows horses at the fall fair and takes the ribbons more seriously than ${x.he} lets on.`,
  };
  if (x.colour) s += ` ${COL[x.colour]}`;
  return s;
}

function officeSentences(x, e, pick, shared = false) {
  const d = OFFICES[e.kind], t = titleOf(e), nb = neighbours(e);
  const banner = e.banner && e.banner !== 'NONE' && d.banner !== 'none' && d.group !== 'party' ? ` as ${x.g === 'f' && BANNERS[e.banner]?.af ? BANNERS[e.banner].af : BANNERS[e.banner]?.a || PARTY_A[e.banner] || 'a party candidate'}` : '';
  const pred = nb.find((n) => n.role === 'predecessor'), beaten = nb.find((n) => n.role === 'opponent' && /fell/.test(n.line)), chief = nb.find((n) => n.role === 'chief');
  const across = nb.find((n) => n.role === 'opponent' && /floor|opposed/.test(n.line)), succ = nb.find((n) => n.role === 'successor'), next = nb.find((n) => n.role === 'opponent' && /next government/.test(n.line)), col = nb.find((n) => n.role === 'colleague');
  const ageThen = e.from - x.born;
  const out = [];
  // arrival
  if (e.kind === 'minister' && chief) out.push(pick([['D', `In ${e.from} ${chief.name} brought ${x.him} into cabinet as ${t}.`], ['H', `${x.He} entered the ${chief.name} cabinet in ${e.from} as ${t}.`]]));
  else if ((e.kind === 'fed_minister' || e.kind === 'parl_sec') && chief) out.push(pick([['D', `In ${e.from} ${chief.name} made ${x.him} ${t}.`], ['H', `${x.He} served the ${chief.name} ministry as ${t} from ${e.from}.`]]));
  else if (e.began === 'acclaimed') out.push(pick([['H', `${x.He} became ${t} by acclamation in ${e.from}; nobody could be found to run against ${x.him}.`], ['D', `In ${e.from} ${x.he} was acclaimed ${t}, which ${x.he} says is the only easy election ${x.he} ever had.`]]));
  else if (e.began === 'appointed' || d.banner === 'none') out.push(pick([['D', `In ${e.from} ${x.he} became ${t}.`], ['H', `${x.He} was ${t} ${spanLong(e)}.`], ['D', `From ${e.from} ${x.he} was ${t}.`]]));
  else out.push(pick([
    ['D', `In ${e.from}${ageThen <= 32 ? `, at ${num(ageThen)},` : ''} ${x.he} was elected ${t}${banner}.`],
    ['H', `${x.He} won election as ${t} in ${e.from}${banner}${beaten ? `, in the vote that ended the ${beaten.name} government` : pred ? `, succeeding ${pred.name}` : ''}.`],
    ['P', e.place ? `The voters of ${e.place} made ${x.him} ${t} in ${e.from}${banner}.` : null],
  ]));
  if (e.kind === 'premier' && (pred || beaten) && !/succeeding|ended the/.test(out[out.length - 1])) out.push(beaten ? `The result ended the ${beaten.name} years.` : `${x.He} took over from ${pred.name}.`);
  if (e.kind === 'mayor' && pred && !/succeeding/.test(out[out.length - 1])) out.push(`${x.He} followed ${pred.name} into the mayor's chair.`);
  if (chief && e.kind === 'member') out.push(`${x.He} sat on the government benches under ${chief.name}.`);
  if (across) out.push(e.kind === 'opposition' ? `For ${num(Math.max(1, (e.to ?? GAME_YEAR) - e.from))} years ${x.he} faced ${across.name} across the floor of ${LEGISLATURE[e.prov] || 'the House'}.` : `${x.He} sat in opposition to the ${across.name} government.`);
  if (col && e.kind === 'premier') out.push(`${col.name} was among ${x.his} ministers.`);
  // what it is remembered for
  const k = (e.known || []).filter(Boolean);
  if (k.length === 1) out.push(pick([['R', `${x.He} is remembered there for ${k[0]}.`], ['A', `Ask about those years and you will hear about ${k[0]}.`], ['T', `${cap(k[0])} belongs to those years.`]]));
  else if (k.length >= 2) out.push(pick([['R', `${cap(k[0])} belongs to those years; so does ${k[1]}.`], ['A', `Ask about that time and you will hear about ${k[0]}, and then, with less enthusiasm, about ${k[1]}.`], ['T', `${x.He} is remembered for ${k[0]} and for ${k[1]}, in that order.`]]));
  // the present office of a sitting mayor or provincial member
  if (e.current && e.to == null) {
    const po = presentOffice(null, { record: [e] });
    if (e.kind === 'mayor' || e.kind === 'reeve') out.push({ with: `${x.He} holds the office still, with a council that mostly votes ${x.his} way.`, split: `${x.He} holds the office still, with a council split down the middle and a gavel that sees hard use.`, against: `${x.He} holds the office still, against a council that would vote down the weather if ${x.he} moved it.` }[e.council || 'split']);
    else out.push(`${x.He} sits there still, on the ${po?.side || 'opposition'} side.`);
    return out;
  }
  // leaving
  if (shared) return out;
  const yrs = Math.max(1, (e.to ?? GAME_YEAR) - e.from);
  if (e.to == null) out.push(`${x.He} holds the post still.`);
  else if (e.ended === 'defeated') out.push(pick([['L', `The voters retired ${x.him} in ${e.to}${next ? `, when ${next.name} formed the next government` : ''}.`], ['L', `${x.He} was beaten in ${e.to}${next ? ` by ${next.name}` : ''} and says the result was fair, though not at length.`], ['L', `After ${num(yrs)} years it ended in defeat, in ${e.to}.`]]));
  else if (e.ended === 'resigned_federal') out.push(pick([['L', `${x.He} resigned in ${e.to} to try ${x.his} luck federally.`], ['L', `In ${e.to} ${x.he} gave it up for federal politics${succ ? `; ${succ.name} took the chair` : ''}.`]]));
  else if (e.ended === 'moved_on') out.push(pick([['L', `${x.He} moved on in ${e.to}.`], ['L', `That chapter closed in ${e.to}.`]]));
  else out.push(pick([['L', `${x.He} stepped down in ${e.to}${e.began === 'elected' || e.began === 'acclaimed' ? ', undefeated' : ''}${succ ? `, and ${succ.name} followed ${x.him}` : ''}.`], ['L', `After ${num(yrs)} years ${x.he} left at a time of ${x.his} own choosing, in ${e.to}.`], ['L', `${x.He} gave it ${num(yrs)} years and left in ${e.to}.`]]));
  if (succ && !out.some((s) => s.includes(succ.name))) out.push(`${succ.name} came after ${x.him}.`);
  return out;
}
function recordParas(x) {
  if (!x.record.length) return [];
  const heavy = x.record.filter((e) => officeWeight(e) >= 9).slice(0, 4), light = x.record.filter((e) => !heavy.includes(e));
  const paras = [];
  if (light.length) {
    const pick = picker(x, 'record:early');
    const first = light.map((e) => `${titleOf(e)} (${e.to == null ? `since ${e.from}` : e.from === e.to ? e.from : `${e.from} to ${e.to}`})`);
    const k = light.flatMap((e) => e.known || []).filter(Boolean)[0];
    paras.push({ key: 'record:early', text: [pick([
      light.every((e) => OFFICES[e.kind].group === 'local') ? ['H', `${x.He} served ${x.his} apprenticeship close to home, as ${list(first)}.`] : null,
      ['H', `${x.He} has been ${list(first)}.`],
      light.every((e) => OFFICES[e.kind].group !== 'outside') ? ['P', `Public life began at home: ${x.he} was ${list(first)}.`] : null,
      ['D', `Along the way ${x.he} was ${list(first)}.`],
    ]), k ? pick([['K', `People there still mention ${k}.`], ['K', `What is remembered from that time is ${k}.`]]) : '', light.some((e) => e.to == null || !['local', 'party'].includes(OFFICES[e.kind].group)) ? '' : pick([['S', 'It was unpaid, or nearly, and it was where the habit formed.'], ['S', `${x.He} says it taught ${x.him} that all politics is a drainage ditch somewhere.`], ['S', '']])].filter(Boolean).join(' ') });
  }
  heavy.forEach((e, i) => {
    const pick = picker(x, `record:${e.kind}:${e.from}`);
    // an office that ended on the same day as a larger one (a seat lost with the ministry) is told once, with the larger
    const shared = e.to != null && heavy.some((o) => o !== e && o.to === e.to && o.from >= e.from && officeWeight(o) > officeWeight(e));
    paras.push({ key: `record:${e.kind}:${e.from}`, text: officeSentences(x, e, pick, shared).filter(Boolean).join(' ') });
  });
  const mm = bannerMismatch(x.c);
  if (mm && paras.length) { const e = x.record.find((r) => r.id === mm.entry); if (e && x.partyLabel) paras[paras.length - 1].text += ` ${picker(x, 'mismatch')([['M', `That was under the ${BANNERS[e.banner]?.short || e.banner} banner. ${x.He} is ${PARTY_A[x.party] || 'in another party'} now, a change of colours that old colleagues have not forgotten.`], ['M', `${x.He} did all that as ${BANNERS[e.banner]?.a || 'something else'}; ${x.he} comes to Ottawa as ${PARTY_A[x.party] || 'something else'}, and will be asked about it.`]])}`; }
  return paras;
}

function nowPara(x) {
  if (!x.position) return '';
  const pick = picker(x, 'now');
  const rn = x.r?.name, P = x.partyLabel, PL = PARTY_PL[x.party] || 'party', job = JOB[x.position]?.opts?.[x.job];
  const fresh = x.st === 0;
  const B = {
    mp: x.job === 'veteran' ? [
      ['D', `First elected in the sixties, ${x.he} has now been returned by ${rn || 'the riding'} more times than ${x.he} has been thanked for it, and sits ${PARTY_SIDE[x.party] || 'in the House'}.`],
      ['H', `${x.He} is a veteran of the House: ${rn || 'the riding'} has sent ${x.him} back, Parliament after Parliament, and ${x.he} has watched younger members pass ${x.him} on the way to the front bench.`],
    ] : x.job === 'second' ? [
      ['D', `First elected in 1974, ${x.he} was returned for ${rn || 'the riding'} on May 22 and sits ${PARTY_SIDE[x.party] || 'in the House'}.`],
      ['H', `${x.He} has one Parliament behind ${x.him}. ${rn || 'The riding'} sent ${x.him} back in May as ${PARTY_A[x.party] || 'its member'}, and ${x.he} knows where the committee rooms are.`],
    ] : [
      ['D', `On May 22 the voters of ${rn || 'the riding'} sent ${x.him} to the House of Commons as ${PARTY_A[x.party] || 'their member'}. ${x.He} sits ${PARTY_SIDE[x.party] || 'in the House'}.`],
      ['H', `${x.He} won ${rn || 'the riding'} for the ${PL} on May 22${fresh ? `, in ${x.his} first run for anything` : ''}, and took the oath in June.`],
      ['P', `${rn || 'The riding'} is ${x.his} now. ${x.He} carried it for the ${PL} in May and sits ${PARTY_SIDE[x.party] || 'in the House'}.`],
    ],
    candidate: [
      ['H', rn ? `${x.He} is the ${P} candidate in ${rn}, which at present belongs to somebody else.` : `${x.He} means to run for the ${PL}, and has not yet said where.`],
      ['D', rn ? `This year ${x.he} is asking ${rn} for its vote as ${PARTY_A[x.party]}, with no seat, no salary and a great many doors still to knock on.` : `For now ${x.he} is ${PARTY_A[x.party]} without a riding, which is a freedom that does not last.`],
    ],
    senator: [
      ['H', `${x.He} sits in the Senate as ${PARTY_A[x.party]}, ${x.job === 'long' ? 'summoned so long ago that the pages think the chair came with the building' : x.job === 'seventies' ? 'summoned in the seventies' : 'summoned this year'}, with a red leather chair and no voters to face.`],
      ['D', `These days ${x.he} answers to "Senator", which ${x.he} claims not to enjoy.`],
    ],
    staffer: [
      ['H', `${x.He} works for the ${P} party in Ottawa${job ? `, in ${job.label.replace(/^The /, 'the ').replace(/^A /, 'a ')}` : ''}: ${x.he} writes what other people say and is blamed for what they should not have said.`],
      ['D', `Now ${x.he} is one of the people around the ${PL} whose names are not on any door${job ? `, in ${job.label.replace(/^The /, 'the ').replace(/^A /, 'a ')}` : ''}.`],
    ],
    organiser: [
      ['H', `${x.He} organises for the ${PL}${rn ? ` out of ${rn}` : ''}: membership lists, nomination meetings and the long drive between them.`],
      ['D', `Today ${x.he} is the person the ${P} party telephones when a riding association has stopped answering its mail.`],
    ],
    media: [
      ['H', `${x.He} covers ${job ? job.label.replace(/^The /, 'the ').toLowerCase() === 'the hill' ? 'the Hill' : job.label.toLowerCase().replace('the west', 'the West').replace('quebec', 'Quebec') : 'the Hill'} for ${x.outlet || 'the paper'}, which means the House by day and the telephone by night.`],
      ['D', `Now the byline reads ${x.outlet || 'the paper'}, Ottawa${job ? `, and the beat is ${job.label.toLowerCase().replace('the west', 'the West').replace('quebec', 'Quebec').replace('the hill', 'the Hill')}` : ''}.`],
    ],
    mla: [
      ['H', `${x.He} has not left provincial politics, and makes no secret of looking east to Ottawa.`.replace('east', ['BC', 'Prairies', 'Ontario'].includes(x.region) ? 'east' : 'west')],
      ['D', `For now ${x.his} seat is in the legislature at home, and ${x.his} attention is increasingly on the federal ${PL}.`],
    ],
    mayor: [
      ['H', `${x.He} runs a town, and has come to the conclusion that most of what the town needs is decided in Ottawa.`],
      ['D', `These days ${x.he} spends as much time on the telephone to federal ministers' offices as in the council chamber.`],
    ],
    lobbyist: [
      ['H', `${x.He} is a consultant now${job ? `, for ${job.label.toLowerCase()}` : ''}: clients, briefs, and lunches at which nothing is asked for and everything is understood.`],
      ['D', `Today ${x.his} office is a short walk from the Hill and ${x.his} business is knowing who decides${job ? ` on ${job.label.toLowerCase()}` : ''}.`],
    ],
    union: [
      ['H', `${x.He} leads a union${job ? ` (${job.label.toLowerCase()})` : ''}, and the members who pay ${x.his} salary watch what ${x.he} does with it.`],
      ['D', `Now ${x.he} speaks for working people${job ? ` in ${job.label.toLowerCase()}` : ''} and expects Ottawa to listen.`],
    ],
    business: [
      ['H', `${x.He} runs a business${job ? ` (${job.label.toLowerCase()})` : ''}, meets a payroll, and gives to the ${P} party with an expectation of being heard.`],
      ['D', `Today ${x.he} is better known in boardrooms than on doorsteps, and the ${PL} know where to find ${x.him}.`],
    ],
  };
  return pick(B[x.position] || []);
}

function temperPara(x) {
  const pick = picker(x, 'temper');
  const out = [];
  const T = {
    hall: [`${x.he} can hold a hall`, `${x.he} can quiet a room with a sentence`], camera: [`the camera likes ${x.him}`, `${x.he} looks better on television than is quite fair`],
    names: [`${x.he} never forgets a name`, `${x.he} remembers your name, your children's names and what you asked for last time`], brief: [`${x.he} reads the whole brief`, `${x.he} has read the document, including the appendix`],
    counts: [`${x.he} knows the count before the vote`, `${x.he} never calls a vote ${x.he} has not already counted`], early: [`the light in ${x.his} office is the last one off`, `${x.he} is at the desk before the cleaners leave`],
    hide: [`nothing gets under ${x.his} skin`, `${x.he} has the hide for this business`], doors: [`${x.he} knows every doorstep at home`, `${x.he} could find any kitchen in the district in the dark`],
    room: [`${x.he} can fill a room and pay for it`, `${x.he} can sell a table of ten before lunch`], own: [`nobody tells ${x.him} what to think`, `${x.he} goes ${x.his} own way and always has`],
    loyal: [`${x.he} stands by ${x.his} leader`, `${x.he} has never left a leader in the lurch`], quick: [`${x.he} picks things up fast`, `${x.he} can master a file over a weekend`],
  };
  const FL = { stubborn: `${x.he} does not back down, even when ${x.he} should`, short_fuse: `${x.he} has a temper`, aloof: `${x.he} keeps ${x.his} own company`, indecisive: `${x.he} takes ${x.his} time making up ${x.his} mind`, vain: `${x.he} never passes a mirror`, homebody: `${x.he} would rather be home`, loose_lips: `${x.he} tells a good story to whoever is listening`, gaffe_prone: `${x.he} says it first and thinks about it afterwards`, abrasive: `${x.his} tongue is sharper than it needs to be` };
  const ts = x.tempers.map((t, i) => T[t][(x.seed + i) % 2]);
  if (ts.length) {
    const frame = pick([['F', 'People who have worked with {him} say'], ['F', 'The word at home is that'], ['F', 'Friends say'], ['F', 'Those who have sat across a table from {him} report that']]).replace('{him}', x.him);
    out.push(`${frame} ${list(ts)}${x.flaw ? pick([['G', `; they add, when pressed, that ${FL[x.flaw]}`], ['G', `. They will also tell you that ${FL[x.flaw]}`]]) : ''}.`);
  } else if (x.flaw) out.push(`It is said of ${x.him} that ${FL[x.flaw]}.`);
  // languages
  const other = x.native === 'fr' ? 'English' : 'French';
  if (x.native === 'fr') out.push([`${x.He} is a francophone, and ${x.his} English is, by ${x.his} own account, a work in progress.`, `${x.His} first language is French; ${x.his} English gets ${x.him} through a handshake and a headline.`, `${x.His} first language is French, and ${x.he} works in English when the room requires it.`, `${x.He} is at home in both languages, which in this town is worth a good deal.`][x.second]);
  else if (x.l.second != null || x.tempers.length) out.push([`${x.He} has no ${other}, and knows what that costs in this town.`, `${x.His} ${other} gets ${x.him} through a handshake and a menu.`, `${x.He} works in ${other} when ${x.he} has to, carefully.`, `${x.He} is at home in both languages, which in this town is worth a good deal.`][x.second]);
  // what they are after
  const W = {
    pm: [`Ask what ${x.he} wants and ${x.he} will talk about the riding. Ask ${x.his} friends and they say: 24 Sussex Drive, eventually.`, `${x.He} has never said aloud that ${x.he} wants to be Prime Minister. ${x.He} has never denied it either.`],
    leader: [`${x.He} wants to lead ${x.his} party one day, and is patient enough not to say so yet.`, `Leadership is the word ${x.his} friends use when ${x.he} is out of the room.`],
    finance_external: [`${x.He} wants one of the great departments, Finance or External Affairs, and is willing to earn it the slow way.`, `The ambition is a senior portfolio: Finance, or External.`],
    win_seat: [`First ${x.he} wants a seat in the House. Everything else can wait for that.`, `What ${x.he} wants is simple and hard: a nomination, then a riding, then the oath.`],
    bring_home: [`What ${x.he} wants is something home can see: a wharf, a plant, an agency with a payroll.`, `${x.He} measures politics by what comes home, and intends to bring something.`],
    pass_bill: [`${x.He} wants one law with ${x.his} name in the debates, and already knows which one.`, `There is a bill ${x.he} means to see passed. ${x.He} carries a draft of it.`],
    constitution: [`${x.He} wants the constitution brought home and changed, and expects to have a hand in it.`, `The constitution is ${x.his} cause: patriation, the division of powers, the lot.`],
    speaker: [`${x.He} would like, one day, to be Speaker, and has been seen reading Beauchesne for pleasure.`],
    premier: [`Ottawa, ${x.his} friends say, is a detour: the Premier's office at home is the destination.`, `${x.He} wants to be Premier, and thinks the road there runs through the Hill.`],
    mayor: [`What ${x.he} really wants is the mayor's chain at home. Ottawa is how ${x.he} means to earn it.`],
    build_party: [`${x.He} wants seats for the party where it has never had any, and counts them one riding at a time.`, `The ambition is not personal, or not only: ${x.he} wants the party built at home.`],
    socred_national: [`${x.He} believes Social Credit can be a national force again, which is not a crowded belief.`],
    kingmaker: [`${x.He} would rather choose a leader than be one.`, `${x.His} ambition is to be the person the next leader owes.`],
    serve_25: [`${x.He} intends to outlast them all: twenty-five years, if the voters allow.`],
    run_paper: [`${x.He} wants to run the paper everyone reads before breakfast, and regards the Gallery as the way there.`],
    scoop: [`${x.He} wants one story that is still quoted in twenty years.`, `What ${x.he} is after is the story: the one that changes something.`],
    first_call: [`${x.He} wants to be the first telephone call when it matters.`, `The ambition is influence, quietly held: to be consulted before the decision.`],
    better_deal: [`${x.He} wants a better deal for the people ${x.he} speaks for, and will take it from whichever party offers it.`],
  };
  if (x.want && W[x.want]) out.push(W[x.want][(x.seed >>> 3) % W[x.want].length]);
  return out.join(' ');
}

// ------------------------------------------------------------------------------------------------ the three short forms
function kit(x) {
  const s = [];
  s.push(`${x.full}, ${x.age}, is ${posPhrase(x)}.`);
  const tw = x.trades.map((t) => x.tradeWord(t));
  const rec = x.record.slice().sort((a, b) => officeWeight(b) - officeWeight(a)).slice(0, 3).sort((a, b) => a.from - b.from).map((e) => `${titleOf(e)} (${e.to == null ? `since ${e.from}` : `${e.from}–${String(e.to).slice(2)}`}${e.banner && e.banner !== 'NONE' && OFFICES[e.kind].banner !== 'none' && fedFamily(e.banner) !== x.party ? `, ${BANNERS[e.banner]?.short || e.banner}` : ''})`);
  const verb = x.record.every((e) => e.to != null) ? 'was' : 'has been';
  const from = tw.length ? `${cap(an(list(tw)))}${x.town ? ` from ${x.town}` : ''}` : '';
  if (rec.length) s.push(from ? `${from}, ${x.he} ${verb} ${list(rec)}.` : `${x.He} ${x.town ? `comes from ${x.town} and ` : ''}${verb} ${list(rec)}.`);
  else if (from) s.push(`${x.He} is ${from.charAt(0).toLowerCase()}${from.slice(1)}.`);
  else if (x.town) s.push(`${x.He} comes from ${x.town}.`);
  const k = x.top?.known?.[0];
  if (k) s.push(`${x.He} is remembered for ${k}.`);
  if (x.tempers.length) s.push(`By reputation ${list(x.tempers.map((t) => TEMPERS[t].kit))}.`);
  s.push(x.second >= 2 ? 'Works in both official languages.' : x.native === 'fr' ? 'Francophone.' : x.second === 1 ? 'A little French.' : '');
  return s.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}
const ROLE_SHORT = { candidate: 'candidate', senator: 'Senator', staffer: 'party strategist', organiser: 'party organiser', mla: 'provincial member', mayor: 'mayor', lobbyist: 'lobbyist', union: 'labour leader', business: 'business leader' };
function sig(x) {
  const parts = [x.full];
  if (x.position === 'mp') parts.push(`MP for ${x.r?.name || '…'}`);
  else if (x.position === 'media') parts.push(`Press Gallery, ${x.outlet || '…'}`);
  else if (x.position) parts.push(`${x.partyLabel ? `${PARTY_INFO[x.party]?.short} ` : ''}${ROLE_SHORT[x.position] || ''}${x.r && x.position === 'candidate' ? `, ${x.r.name}` : ''}`.trim());
  const style = styleAs(x.record);
  const cur = x.record.find((e) => e.current && e.to == null);
  if (cur && ['mayor', 'mla'].includes(x.position)) parts[1] = `${PARTY_INFO[x.party]?.short ? `${PARTY_INFO[x.party].short} · ` : ''}${cap(titleOf(cur))}`;
  if (style && x.top && !(cur === x.top && ['mayor', 'mla'].includes(x.position))) parts.push(`${style.replace(/^the /, '')}${x.top.to != null ? ` (${x.top.from}–${String(x.top.to).slice(2)})` : ''}`);
  else if (x.trades.length) parts.push(x.tradeWord(x.trades[0]));
  return parts.filter(Boolean).join(' · ');
}
const HEAD_VERB = { mp: 'TAKES SEAT IN COMMONS', candidate: 'TO CARRY {P} BANNER', senator: 'CALLED TO THE SENATE', staffer: 'JOINS {P} BRASS IN OTTAWA', organiser: 'TO RUN {P} MACHINE', media: 'TAKES PRESS GALLERY DESK', mla: 'HAS EYE ON OTTAWA', mayor: 'TAKES OUR CASE TO OTTAWA', lobbyist: 'HANGS OUT SHINGLE IN OTTAWA', union: 'TO SPEAK FOR LABOUR IN OTTAWA', business: 'HAS OTTAWA\'S EAR' };
function paper(x) {
  const pick = picker(x, 'paper');
  const town = x.town || x.r?.name?.split(/[—–]/)[0] || '';
  const mast = x.place?.paper ? x.place.paper.replace(/^the /, 'The ') : town ? `The ${town} Weekly` : 'The Home Paper';
  const TOWN = town.toUpperCase();
  const style = styleAs(x.record);
  const verb = (HEAD_VERB[x.position] || 'OFF TO OTTAWA').replace('{P}', (PARTY_INFO[x.party]?.short || 'PARTY').toUpperCase());
  const head = !x.position ? `${TOWN ? `${TOWN} ` : ''}${x.man.toUpperCase()} IN THE NEWS` : pick([
    ['A', style && x.top?.to != null && ['local', 'prov', 'fed'].includes(OFFICES[x.top.kind].group) ? `${style.replace(/^the /, '').replace(/ of .*/, '').replace(/ for .*/, '').toUpperCase()} ${verb}` : null],
    ['B', TOWN ? `${TOWN}'S ${x.sur.toUpperCase()} ${verb}` : null],
    ['C', TOWN ? `${TOWN} ${x.man.toUpperCase()} ${verb}` : `${x.sur.toUpperCase()} ${verb}`],
  ]);
  const Q = {
    hall: `"${x.He} could talk a dog off a meat wagon," says a man who has sat through more than one of ${x.his} speeches.`, camera: `"${x.He} was on the supper-hour news once and my mother asked who the film star was," a neighbour says.`,
    names: `"${x.He} knew my children's names before I had finished telling ${x.him} mine," says a neighbour of many years.`, brief: `"${x.He} reads the fine print. Then ${x.he} reads it to you," a former colleague recalls.`,
    counts: `"I have never seen ${x.him} surprised by a vote," says a man who has lost several to ${x.him}.`, early: `"If you want ${x.him}, telephone at seven in the morning. ${x.He} will have been up for two hours," says a friend.`,
    hide: `"You could not insult ${x.him} if you tried, and some have tried," says an old opponent, not unkindly.`, doors: `"There is not a kitchen in this district ${x.he} has not had tea in," a neighbour says.`,
    room: `"${x.He} sold me two tickets to a dinner I did not want to attend, and I thanked ${x.him}," a local merchant admits.`, own: `"Nobody ever told ${x.him} what to think. Several have regretted trying," says a former teacher.`,
    loyal: `"${x.He} was with the party when it could meet in a telephone booth," says a long-time organiser.`, quick: `"Tell ${x.him} once. That is all it takes," a former employer recalls.`,
  };
  const quote = x.tempers.length ? Q[x.tempers[(x.seed >>> 2) % x.tempers.length]] : `"We will see," said one man at the Co-op, which ${town ? `in ${town}` : 'at home'} passes for enthusiasm.`;
  const tw = x.trades.length ? x.tradeWord(x.trades[0]) : null;
  const p1 = `${x.position === 'mayor' || x.position === 'mla' ? (town.toUpperCase() || 'HOME') : 'OTTAWA'}: ${x.full}, ${x.age}, ${tw ? `${x.town ? `the ${x.town} ${tw}` : an(tw)}` : style ? style : town ? `of ${town}` : 'a newcomer'}, ${{
    mp: `took ${x.his} seat in the House of Commons this month as the ${x.partyLabel} member for ${x.r?.name || 'the riding'}`, candidate: x.r ? `will carry the ${x.partyLabel} banner in ${x.r.name}` : `will seek a ${x.partyLabel} nomination`, senator: 'has been called to the Senate of Canada',
    staffer: `has joined the ${x.partyLabel} party's staff in Ottawa`, organiser: `has been named an organiser for the ${x.partyLabel} party`, media: `starts this season as a parliamentary correspondent for ${x.outlet || 'a national paper'}`,
    mla: 'is being spoken of for federal politics', mayor: 'has been to Ottawa three times this year on the town\'s business and expects to go again', lobbyist: 'has opened a consulting office in the capital',
    union: 'will speak for the union in Ottawa', business: 'has become a familiar face at party dinners in the capital',
  }[x.position] || 'is going to Ottawa'}.`;
  const recLine = x.top ? `${x.hon} was ${titleOf(x.top)} ${spanLong(x.top)}${x.top.known?.[0] ? ` and is remembered for ${x.top.known[0]}` : ''}.` : tw ? `${x.hon} has not held public office before.` : '';
  return { masthead: mast, headline: head.replace(/\s+/g, ' ').trim(), paras: [p1, [recLine, quote].filter(Boolean).join(' ')] };
}

const WORLD_YEARS = [[1929, 'The Crash'], [1939, 'War'], [1945, 'Peace'], [1949, 'Newfoundland joins'], [1957, 'Diefenbaker'], [1960, 'The Quiet Revolution'], [1967, 'Centennial'], [1968, 'Trudeau'], [1970, 'The October Crisis'], [1973, 'The oil shock'], [1976, 'The Parti Québécois wins'], [1979, 'Clark sworn in']];
function timeline(x) {
  const out = [{ year: x.born, label: `Born${x.town ? ` in ${x.town}` : ''}`, kind: 'life' }];
  if (x.trades.length) out.push({ year: Math.min(GAME_YEAR - 1, x.born + 21), label: cap(x.tradeWord(x.trades[0])), kind: 'life' });
  for (const e of x.record) out.push({ year: e.from, to: e.to ?? GAME_YEAR, label: cap(titleOf(e)), kind: 'office', still: e.to == null });
  if (x.position) out.push({ year: GAME_YEAR, label: cap(posPhrase(x).replace(/^(the|an?) (new )?/, '')), kind: 'now' });
  for (const [y, label] of WORLD_YEARS) if (y >= x.born && y <= GAME_YEAR) out.push({ year: y, label, kind: 'world' });
  return out.sort((a, b) => a.year - b.year || (a.kind === 'world' ? 1 : -1));
}

/**
 * Compose everything written about the character from the answers.
 * @returns {{paras: {key, text}[], text: string, kit: string, sig: string, paper: {masthead, headline, paras}, timeline: object[], plan: string}}
 */
export function compose(world, c) {
  const x = context(world, c);
  const paras = [];
  const push = (key, text) => { const t = String(text || '').replace(/\s+/g, ' ').trim(); if (t) paras.push({ key, text: t }); };
  push('lede', ledePara(x));
  push('trade', tradePara(x));
  for (const p of recordParas(x)) push(p.key, p.text);
  push('now', nowPara(x));
  push('temper', temperPara(x));
  return { paras, text: paras.map((p) => p.text).join('\n\n'), kit: kit(x), sig: sig(x), paper: paper(x), timeline: timeline(x), plan: x.plan };
}

// ------------------------------------------------------------------------------------------------ the player's edits
export const BIO_MAX = 3000;
const words = (s) => new Set(String(s || '').toLowerCase().match(/[a-zà-ÿ0-9']+/g) || []);
function similar(a, b) { const A = words(a), B = words(b); if (!A.size || !B.size) return 0; let n = 0; for (const w of A) if (B.has(w)) n++; return n / Math.max(A.size, B.size); }
/**
 * Bring the stored biography up to date with a fresh composition. Untouched paragraphs follow the answers; a
 * paragraph the player has edited is never overwritten: if its source changed, the new wording waits in `pending`.
 * @param {{paras: {key, auto, text, mine, pending}[]}|null} meta
 */
export function syncBio(meta, composed) {
  const prev = meta?.paras || [];
  const out = [];
  const seen = new Set();
  for (const p of composed.paras) {
    const old = prev.find((q) => q.key === p.key);
    seen.add(p.key);
    if (!old) out.push({ key: p.key, auto: p.text, text: p.text, mine: false, pending: null });
    else if (!old.mine) out.push({ key: p.key, auto: p.text, text: p.text, mine: false, pending: null });
    else out.push({ ...old, pending: old.auto !== p.text ? p.text : old.pending && old.pending !== p.text ? p.text : old.pending || null });
  }
  // the player's own paragraphs, and edited paragraphs whose source has gone, stay where they were
  prev.forEach((q, i) => {
    if (seen.has(q.key) || !q.mine) return;
    // after the paragraph it used to follow (so a paragraph added at the end stays at the end)
    let at = 0;
    for (let k = i - 1; k >= 0; k--) { const j = out.findIndex((o) => o.key === prev[k].key); if (j >= 0) { at = j + 1; break; } }
    out.splice(at, 0, { ...q, pending: null, orphan: !String(q.key).startsWith('mine:') });
  });
  return { paras: out };
}
/** The biography as one text (paragraphs separated by a blank line). */
export const bioText = (meta) => (meta?.paras || []).map((p) => p.text).filter(Boolean).join('\n\n').slice(0, BIO_MAX);
/** Paragraphs waiting on the player: the source changed under an edited paragraph. */
export const bioPending = (meta) => (meta?.paras || []).filter((p) => p.mine && p.pending).map((p) => ({ key: p.key, mine: p.text, update: p.pending }));
/**
 * The player edited the whole text. Paragraphs are matched to the ones they came from (by position when the count
 * is unchanged, otherwise by likeness); a changed paragraph becomes the player's, a new one is the player's own.
 */
export function editBio(meta, text) {
  const prev = meta?.paras || [];
  const parts = String(text || '').slice(0, BIO_MAX).split(/\n\s*\n/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const used = new Set();
  let own = prev.filter((p) => String(p.key).startsWith('mine:')).length;
  const out = parts.map((t, i) => {
    let j = -1;
    if (parts.length === prev.length) j = i;
    else { let best = 0.45; prev.forEach((p, k) => { if (used.has(k)) return; const s = Math.max(similar(t, p.text), similar(t, p.auto)); if (s > best) { best = s; j = k; } }); }
    if (j >= 0 && !used.has(j)) { used.add(j); const p = prev[j]; return t === p.text ? p : { ...p, text: t, mine: t !== p.auto, pending: t === p.auto ? null : p.pending }; }
    return { key: `mine:${++own}`, auto: '', text: t, mine: true, pending: null };
  });
  // a paragraph the player deleted stays deleted: remembered as an empty edit so it is not written back
  prev.forEach((p, k) => { if (!used.has(k) && p.auto && !String(p.key).startsWith('mine:')) out.push({ ...p, text: '', mine: true, pending: null, cut: true }); });
  return { paras: out };
}
/** Take the update for one paragraph, or keep the player's wording (the offer is then withdrawn). */
export function resolvePending(meta, key, accept) {
  return { paras: (meta?.paras || []).map((p) => (p.key !== key || !p.pending ? p : accept ? { ...p, auto: p.pending, text: p.pending, mine: false, pending: null, cut: false } : { ...p, auto: p.pending, pending: null })) };
}
/** Start again from the answers: every paragraph rewritten (the player asked for it). */
export const rewriteBio = (composed) => syncBio(null, composed);
