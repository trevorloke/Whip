// The news desk: each real outlet's own words for the week's big stories (owner review: "the government's fall is
// missing from the papers"). press.js decides WHO leads with WHAT; this module writes it in the paper's voice.
// Everything here is invented copy under DESIGN §12.4: it states only firm public facts (the anchors' documented
// outcomes and the code's own results, such as the tally), never a real person's private life, and puts no invented
// words in a real person's mouth. Pure tables and functions; no state, no randomness (callers pass the rotation k).
import { im } from './issuemeta.js';

/** The voice an outlet writes in, from its slant (CONTENT's outlets.json). */
export const VOICE_BY_SLANT = {
  establishment: 'broad', capital: 'broad', anglo_quebec: 'broad', atlantic: 'broad', western: 'broad', prairie: 'broad', pacific: 'broad',
  regional_en: 'broad', local_weekly: 'broad', magazine: 'broad', wire: 'broad', liberal_progressive: 'liberal', populist_right: 'tabloid',
  // English-only game (owner feedback 7 Dec): the French papers and Le Téléjournal print English, as if translated
  nationalist_fr: 'broad', federalist_fr: 'liberal', acadian: 'broad', populist_fr: 'tabloid', broadcast_en: 'tv', broadcast_fr: 'tv',
};
const KIND_VOICE = { broadsheet: 'broad', tabloid: 'tabloid', french_daily: 'broad', tv: 'tv', weekly: 'broad', wire: 'broad' };
export function voiceOf(o = {}) {
  const v = VOICE_BY_SLANT[o.slant] || KIND_VOICE[o.kind] || 'broad';
  return v;
}
/** No voice prints French any more (the tables stay for the record). */
export const isFrenchVoice = () => false;

/**
 * How big an anchor is. 'mega': every paper and the newscast lead with it (the government falls, a former Prime
 * Minister dies, a party leader quits). 'big': the national broadsheet and TV lead with it; the rest choose by beat.
 */
const TIER = {
  'H-1979-06-04-swearing-in': 'mega', 'H-1979-08-16-diefenbaker': 'mega', 'S-1979-11-21-trudeau-resigns': 'mega', 'S-1979-12-13-confidence-vote': 'mega',
  'V-1979-12-13': 'mega', 'S-1979-12-14-dissolution': 'mega', 'S-1979-12-18-trudeau-returns': 'mega', 'S-1980-02-18-election': 'mega',
  'H-1979-10-09-throne-speech': 'big', 'S-1979-12-11-budget': 'big', 'H-1979-11-10-mississauga': 'big', 'H-1979-07-11-wagner': 'big',
  'S-1979-11-19-prince-albert': 'big', 'S-1979-10-29-embassy-dropped': 'big', 'H-1979-11-04-tehran-embassy': 'big', 'S-1979-12-20-referendum-question': 'big',
  'H-1979-12-25-afghanistan': 'big', 'H-1980-01-29-canadian-caper': 'mega', 'S-1979-06-11-boat-people': 'big', 'P-1979-06-18-nl-election': 'normal',
};
const DOMAIN_TIER = { confidence: 'mega', election: 'mega', death: 'big', leadership: 'mega', parliament: 'big', budget: 'big', disaster: 'big' };
/** Mega stories outrank in this order when several fire in one week (the vote swallows the budget and the dissolution). */
const MEGA_RANK = ['V-1979-12-13', 'S-1979-12-13-confidence-vote', 'S-1979-12-14-dissolution', 'H-1979-08-16-diefenbaker', 'S-1979-11-21-trudeau-resigns', 'S-1979-12-18-trudeau-returns', 'H-1979-06-04-swearing-in', 'S-1980-02-18-election', 'H-1980-01-29-canadian-caper'];
export function storyTier(story = {}) { return TIER[story.id] || (story.vote && story.domain === 'confidence' ? 'mega' : null) || DOMAIN_TIER[story.domain] || (story.anchor ? 'normal' : 'issue'); }
export function storyRank(story = {}) {
  const t = storyTier(story);
  const base = t === 'mega' ? 300 : t === 'big' ? 200 : t === 'normal' ? 100 : 0;
  const i = MEGA_RANK.indexOf(story.id);
  return base + (i >= 0 ? 50 - i : 0);
}

const pick = (arr, k) => (arr && arr.length ? arr[((k % arr.length) + arr.length) % arr.length] : null);
const rot = (arr, k) => (arr && arr.length ? arr.map((_, i) => arr[(i + k) % arr.length]) : []);
const n2 = (x) => String(x ?? '');

// ------------------------------------------------------------------------------------------------ the vote
const list = (a) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
/**
 * A confidence vote told from the game's own cast (history.voteCast): whoever is Prime Minister, whoever brought down
 * the budget, whoever moved the motion, whoever voted with whom. English throughout; the French mastheads print it
 * as if translated.
 */
function voteCopyCast(v) {
  const y = n2(v.yeas), n = n2(v.nays), fell = v.survived === false;
  const big = Math.max(v.yeas || 0, v.nays || 0), small = Math.min(v.yeas || 0, v.nays || 0), tally = `${big}-${small}`;
  const PM = v.pmName, Sur = v.pmSur, SUR = String(Sur).toUpperCase(), her = v.pmShe ? 'her' : 'his', she = v.pmShe ? 'she' : 'he';
  const budget = v.kind === 'budget', supply = v.kind === 'supply';
  const on = budget ? `the ${v.finSur} budget` : supply ? 'Supply' : 'a motion of non-confidence';
  const what = v.moverName ? (budget ? `${v.moverName}'s subamendment to the motion on ${v.finName}'s budget` : supply ? `${v.moverName}'s Supply motion, which the opposition had made a matter of confidence` : `${v.moverName}'s motion of non-confidence`) : (budget ? `the opposition's subamendment to the motion on ${v.finName}'s budget` : supply ? 'an opposition Supply motion made a matter of confidence' : 'an opposition motion of non-confidence');
  const NICK = String(v.govNick).toUpperCase();
  const together = v.yeaWith?.length ? `${list(v.yeaWith)} voted ${v.yeaWith.length > 1 ? 'together ' : ''}for the motion` : 'The opposition voted for the motion';
  const helped = (v.nayWith || []).length ? ` The ${list(v.nayWith)} voted with the government.` : '';
  const sat = (v.satOut || []).length ? ` The ${list(v.satOut)} did not vote.` : '';
  const empty = v.govAbsent > 0 ? ` ${v.govAbsent === 1 ? 'One seat' : `${v.govAbsent} seats`} on the government side ${v.govAbsent === 1 ? 'was' : 'were'} empty when the bells stopped${fell && v.govAbsent >= big - small ? ', and that was the margin' : ''}.` : ' Every government member was in the chamber.';
  const opp = (v.oppLeaders || [])[0];
  const kindWord = v.minority ? 'minority government' : 'government';
  if (fell) {
    const next = v.dissolved ? `${PM} went to Rideau Hall the next morning and the Governor General granted a dissolution. The campaign begins on the record of a ${v.govAdj} government that lasted ${v.age}${budget ? `, and on the budget that ended it` : ''}.` : `${PM} is expected to go to Rideau Hall and ask the Governor General to dissolve Parliament; a general election would follow within about ten weeks.`;
    return {
      broad: [`${Sur} government defeated ${tally}; election to follow`, `${v.govNick} fall on ${budget ? 'budget vote' : 'confidence vote'}, ${tally}`, budget ? `House defeats ${v.finSur} budget` : `House votes no confidence in ${Sur}`, `${Sur} loses confidence of the House`, `Government falls ${tally}${v.moverSur ? ` on ${v.moverSur} motion` : ''}`],
      liberal: [`${budget ? `${v.finSur} budget` : 'Confidence vote'} brings down ${Sur}, ${tally}`, `${Sur} government falls after ${v.age}`, `The House has had enough of ${Sur}`],
      tabloid: [`${SUR} OUT!`, `${NICK} TOPPLED ${tally}`, `${SUR} FALLS — ELECTION!`, `${String(v.age).toUpperCase()} AND OUT`],
      devoir: [`The ${Sur} government is defeated`, `The House defeats ${on}, ${tally}`], presse: [`${Sur} falls: an election is coming`, `Beaten ${tally}, the ${Sur} government goes to the country`], jdm: [`${SUR} BEATEN!`, `THE ${NICK} FALL`],
      tv: [`The ${Sur} government has fallen`, 'Defeated in the House: Canadians go to the polls'], tvfr: [`The ${Sur} government is defeated`],
      deck: { en: `The House voted ${y} to ${n} for ${what}.${sat}`, fr: `The House voted ${y} to ${n} for ${what}.` },
      body: {
        en: [
          `The ${v.govAdj} ${kindWord} of ${PM} was defeated in the House of Commons on Thursday night, ${y} to ${n}, on ${what}.`,
          `${together}.${helped}${sat}${empty}`,
          next,
          opp ? `${opp} said the House had only done what the country would have done given the chance. ${PM} said ${she} would put ${her} record, and ${budget ? `${v.finSur}'s budget` : 'the vote itself'}, before the voters and let them judge who had been reckless.` : `${PM} said ${she} would put ${her} record before the voters.`,
        ],
        fr: [`The ${v.govAdj} ${kindWord} of ${PM} was defeated in the House of Commons on Thursday night, ${y} to ${n}, on ${what}.`, `${together}.${helped}${sat}`, next],
      },
      tvText: { en: `The government of ${PM} has fallen. Tonight the House of Commons voted ${y} to ${n} for ${what}, a vote of non-confidence.${v.dissolved ? ' Parliament is dissolved, and the country votes.' : ' An election is all but certain.'}`, fr: `The government of ${PM} has fallen: ${y} to ${n} in the Commons tonight.` },
      cartoon: { topic: 'confidence', scenes: ['house_of_cards', 'lifeboat', 'tightrope'], caption: { house_of_cards: '"Who moved the six of diamonds?"', lifeboat: 'The whips count the lifeboats.', tightrope: budget ? 'The net, it turns out, was in the budget.' : 'The net, it turns out, was a matter of confidence.' } },
    };
  }
  return {
    broad: [`${Sur} government survives ${budget ? 'budget vote' : 'confidence vote'}, ${tally}`, `${v.govNick} hang on${budget ? `: ${v.finSur} budget clears its test` : `, ${tally}`}`, v.minority ? 'Minority lives to fight another day' : 'Government turns back confidence motion'],
    liberal: [`${Sur} survives, ${tally}${(v.nayWith || []).length ? ', with help' : ''}`, budget ? `Budget survives; the argument does not end` : `${v.moverSur || 'Opposition'} motion fails, ${tally}`],
    tabloid: [`${SUR} HANGS ON!`, `CLOSE SHAVE ${tally}`, `${NICK} SQUEAK THROUGH`],
    devoir: [`The ${Sur} government survives${big - small <= 6 ? ', narrowly' : ''}`], presse: [`${Sur} survives the vote, ${tally}`], jdm: [`${SUR} PULLS THROUGH!`],
    tv: ['The government survives', `${Sur} holds on in the Commons`], tvfr: [`The ${Sur} government survives`],
    deck: { en: `The House voted ${y} to ${n} on ${what}; the government survived.`, fr: `The House voted ${y} to ${n}; the government survived.` },
    body: {
      en: [`${PM}'s ${kindWord} survived a vote of confidence on Thursday night, the House dividing ${y} to ${n} on ${what}.`, `${(v.nayWith || []).length ? `The ${list(v.nayWith)} voted with the government; their price, members said, will be paid later.` : 'The margin came down to who was in the chamber when the bells stopped.'}${sat}${empty}`, budget ? `The debate on ${v.finSur}'s budget continues${v.minority ? ', and so does the minority' : ''}.` : `${opp ? `${opp} said there would be another motion, and another after that.` : 'The opposition said there would be another motion.'} ${v.minority ? 'The arithmetic that produced tonight\'s vote has not changed.' : ''}`],
      fr: [`${PM}'s ${kindWord} survived a vote of confidence on Thursday night, ${y} to ${n}.`, budget ? 'The budget debate continues.' : 'The opposition promises another motion.'],
    },
    tvText: { en: `The ${Sur} government lives. Tonight the House voted ${y} to ${n} on ${what}, and the government survived.`, fr: `The ${Sur} government survives: ${y} to ${n} tonight in the Commons.` },
    cartoon: { topic: 'confidence', scenes: ['tightrope', 'seesaw'], caption: { tightrope: '"Steady," says {cast0}. "Steady."', seesaw: 'Still balancing.' } },
  };
}
function voteCopy(v) {
  if (v.pmName && v.hist === false) return voteCopyCast(v);
  const y = n2(v.yeas), n = n2(v.nays);
  const fell = v.survived === false;
  const socAbst = v.socred !== 'government';
  const big = Math.max(v.yeas || 0, v.nays || 0), small = Math.min(v.yeas || 0, v.nays || 0);
  const tally = `${big}-${small}`, tallyFr = `${big} à ${small}`;
  if (fell) {
    return {
      broad: [`Clark government defeated ${tally}; Canadians vote Feb. 18`, `Tories fall on budget vote, ${tally}`, `Minority ends: House defeats Crosbie budget`, `Clark loses confidence vote; election called`, `Government falls ${tally} on NDP subamendment`],
      liberal: [`Tory budget brings down Clark, ${tally}`, `Clark government falls; winter election set`, `House rejects 18-cent gas tax, and Clark with it`],
      tabloid: [`JOE'S GONE!`, `TORIES TOPPLED ${tally}`, `CLARK FALLS — ELECTION FEB. 18`, `SIX MONTHS AND OUT`],
      devoir: [`Le gouvernement Clark est renversé`, `La Chambre défait le budget Crosbie, ${tallyFr}`, `Élections le 18 février`],
      presse: [`Clark tombe : élections le 18 février`, `Défait par ${tallyFr}, le gouvernement Clark déclenche des élections`, `Le budget Crosbie emporte le gouvernement`],
      jdm: [`CLARK BATTU!`, `LES TORIES TOMBENT`, `ÉLECTIONS EN FÉVRIER!`],
      tv: [`The Clark government has fallen`, `Defeated in the House: Canadians go to the polls`],
      tvfr: [`Le gouvernement Clark est défait`],
      deck: { en: `The House voted ${y} to ${n} for Bob Rae's subamendment to the budget motion.${socAbst ? ' The Créditistes did not vote with the government.' : ''}`, fr: `La Chambre a adopté par ${y} voix contre ${n} le sous-amendement de Bob Rae à la motion budgétaire.` },
      body: {
        en: [
          `The Progressive Conservative government of Joe Clark was defeated in the House of Commons Thursday night, ${y} to ${n}, on the New Democrats' subamendment to John Crosbie's budget motion.`,
          socAbst ? 'The six Créditistes, whose votes the government needed, did not vote with it. Liberals and New Democrats voted together; members on both sides were seen counting the empty Tory seats before the bells stopped.' : 'Not even the Créditistes, who voted with the government, could make up the difference. Liberals and New Democrats voted together.',
          v.dissolved ? 'On Friday the Governor General granted Mr. Clark a dissolution. Canadians will vote on 18 February 1980, a winter campaign over an 18-cent gasoline tax and a government that lasted six months.' : 'Mr. Clark is expected to ask the Governor General to dissolve Parliament. A winter election would follow in February.',
        ],
        fr: [
          `Le gouvernement progressiste-conservateur de Joe Clark a été défait jeudi soir aux Communes, par ${y} voix contre ${n}, sur le sous-amendement néo-démocrate à la motion budgétaire de John Crosbie.`,
          socAbst ? 'Les six députés créditistes, dont le gouvernement avait besoin, ne l\'ont pas appuyé. Libéraux et néo-démocrates ont voté ensemble.' : 'Même l\'appui des créditistes n\'a pas suffi. Libéraux et néo-démocrates ont voté ensemble.',
          v.dissolved ? 'Vendredi, le gouverneur général a accordé la dissolution. Les Canadiens voteront le 18 février 1980, en plein hiver, sur une taxe de 18 cents le gallon et un gouvernement de six mois.' : 'M. Clark devrait demander la dissolution du Parlement. Des élections suivraient en février.',
        ],
      },
      tvText: { en: `The government of Joe Clark has fallen. Tonight the House of Commons voted ${y} to ${n} for an NDP subamendment to the budget, a vote of non-confidence.${v.dissolved ? ' Parliament is dissolved; the country votes on the eighteenth of February.' : ' An election is all but certain.'}`, fr: `Le gouvernement de Joe Clark est tombé. Ce soir, les Communes ont voté ${y} contre ${n} en faveur d'un sous-amendement néo-démocrate au budget.` },
      cartoon: { topic: 'confidence', scenes: ['house_of_cards', 'lifeboat', 'tightrope'], caption: { house_of_cards: '"Who moved the six of diamonds?"', lifeboat: 'Women and Créditistes first.', tightrope: 'The net, it turns out, was in the budget.' } },
    };
  }
  return {
    broad: [`Clark government survives budget vote, ${tally}`, `Tories hang on: Crosbie budget clears its first test`, `Minority lives to fight another day`],
    liberal: [`Clark survives, ${tally}, with help`, `Budget survives; the 18-cent tax stands`],
    tabloid: [`JOE HANGS ON!`, `CLOSE SHAVE ${tally}`, `TORIES SQUEAK THROUGH`],
    devoir: [`Le gouvernement Clark survit, de justesse`, `Le budget Crosbie franchit le premier vote`],
    presse: [`Clark survit au vote, ${tallyFr}`],
    jdm: [`CLARK S'EN SORT!`],
    tv: [`The government survives`, `Clark holds on in the Commons`],
    tvfr: [`Le gouvernement Clark survit`],
    deck: { en: `The House voted ${y} to ${n} on Bob Rae's subamendment; the government survived.`, fr: `La Chambre a voté ${y} contre ${n}; le gouvernement survit.` },
    body: {
      en: [`Joe Clark's minority government survived a confidence vote on its budget Thursday night, the House dividing ${y} to ${n} on the New Democrats' subamendment.`, v.socred === 'government' ? 'The Créditistes voted with the government. Their price, members said, will be paid later.' : 'The margin came down to who was in the chamber when the bells stopped.', 'The budget debate continues. So does the minority.'],
      fr: [`Le gouvernement minoritaire de Joe Clark a survécu jeudi soir à un vote de confiance sur son budget, par ${y} voix contre ${n}.`, 'Le débat budgétaire se poursuit, et la minorité aussi.'],
    },
    tvText: { en: `The Clark government lives. Tonight the House voted ${y} to ${n} on the NDP's subamendment to the budget, and the government survived.`, fr: `Le gouvernement Clark survit : ${y} voix contre ${n} ce soir aux Communes.` },
    cartoon: { topic: 'confidence', scenes: ['tightrope', 'seesaw'], caption: { tightrope: '"Steady," says {cast0}. "Steady."', seesaw: 'Still balancing.' } },
  };
}

// ------------------------------------------------------------------------------------------------ the anchors
const COPY = {
  'H-1979-06-04-swearing-in': () => ({
    broad: ['Clark sworn in as Prime Minister', 'A new government takes office in Ottawa', 'Clark, 39, heads PC minority', 'Tories take the reins after 16 years out'],
    liberal: ['Clark sworn in; minority to govern "as if a majority"', 'A young Prime Minister and a thin margin'],
    tabloid: ['JOE TAKES OVER', 'NEW BOSS IN OTTAWA', 'THE TORIES ARE BACK'],
    devoir: ['M. Clark prend le pouvoir', 'Un gouvernement minoritaire, peu de Québécois'], presse: ['Joe Clark assermenté', 'Le nouveau cabinet Clark'], jdm: ['JOE CLARK AU POUVOIR'],
    tv: ['A new Prime Minister', 'The Clark ministry is sworn in'], tvfr: ['Joe Clark assermenté'],
    deck: { en: 'The Progressive Conservatives hold 136 of 282 seats.', fr: 'Les progressistes-conservateurs détiennent 136 des 282 sièges.' },
    body: { en: ['Joe Clark was sworn in as Prime Minister at Rideau Hall on Monday, the youngest man to hold the office, at the head of a Progressive Conservative minority: 136 seats of 282.', 'The new ministry has few members from Quebec, where the Tories won two seats. The Liberals, out of office for the first time since 1963, sit across the aisle with 114.'], fr: ['Joe Clark a été assermenté lundi à Rideau Hall comme premier ministre, à la tête d\'un gouvernement progressiste-conservateur minoritaire : 136 sièges sur 282.', 'Le Québec n\'a élu que deux députés conservateurs; le nouveau cabinet s\'en ressent.'] },
    tvText: { en: 'Joe Clark is Prime Minister. He was sworn in today at Rideau Hall with a minority of 136 seats in a House of 282.', fr: 'Joe Clark est premier ministre. Il a été assermenté aujourd\'hui à Rideau Hall.' },
  }),
  'S-1979-06-11-boat-people': () => ({
    broad: ['Churches answer Ottawa\'s call on refugees', 'Sponsors line up for the boat people', 'Ottawa to match private refugee sponsors'],
    liberal: ['Canadians open their doors to the boat people', 'Families sign up to sponsor refugees'],
    tabloid: ['WHO PAYS FOR THE BOAT PEOPLE?', 'REFUGEE PLAN: THE BILL'],
    devoir: ['Les réfugiés de la mer : Ottawa compte sur les paroisses'], presse: ['Parrainage des réfugiés : les Québécois répondent'], jdm: ['LES RÉFUGIÉS ARRIVENT'],
    tv: ['The boat people: Canada responds'], tvfr: ['Les réfugiés de la mer'],
    body: { en: ['Church groups and families are signing up to sponsor refugees from Indochina under a plan that matches private sponsors with government places.', 'Immigration officials say the target will be reviewed over the summer.'], fr: ['Paroisses et familles s\'inscrivent pour parrainer des réfugiés d\'Indochine; Ottawa promet d\'égaler les parrainages privés.'] },
    tvText: { en: 'Across the country church basements are filling with volunteers: Canadians are signing up to sponsor refugees from Indochina.', fr: 'Partout au pays, des bénévoles s\'inscrivent pour parrainer des réfugiés d\'Indochine.' },
  }),
  'P-1979-06-18-nl-election': () => ({
    broad: ['Peckford wins Newfoundland', 'Newfoundland Tories win 33 of 52'], liberal: ['Peckford sweeps Newfoundland'], tabloid: ['PECKFORD ROMPS HOME'],
    devoir: ['Terre-Neuve : victoire de Peckford'], presse: ['Les conservateurs de Peckford l\'emportent à Terre-Neuve'], jdm: ['TERRE-NEUVE : PECKFORD GAGNE'],
    tv: ['Newfoundland votes'], tvfr: ['Terre-Neuve aux urnes'],
    body: { en: ['Brian Peckford\'s Progressive Conservatives won 33 of 52 seats in Newfoundland on Monday.'], fr: ['Les progressistes-conservateurs de Brian Peckford ont remporté 33 des 52 sièges à Terre-Neuve.'] },
    tvText: { en: 'In Newfoundland, Brian Peckford\'s Conservatives have won a majority: 33 seats of 52.', fr: 'À Terre-Neuve, les conservateurs de Brian Peckford sont majoritaires.' },
  }),
  'H-1979-07-01-dominion-day': () => ({
    broad: ['Crowds fill the Hill for Dominion Day', 'A birthday on Parliament Hill'], liberal: ['Dominion Day: the country celebrates'], tabloid: ['HAPPY BIRTHDAY, CANADA!'],
    devoir: ['Fête du Dominion : la colline en fête'], presse: ['La fête du Canada sur la colline'], jdm: ['BONNE FÊTE, CANADA!'],
    tv: ['Dominion Day on the Hill'], tvfr: ['La fête du Dominion'],
    body: { en: ['Thousands crowded Parliament Hill for Dominion Day, the new government\'s first.'], fr: ['Des milliers de personnes se sont rassemblées sur la colline du Parlement pour la fête du Dominion.'] },
    tvText: { en: 'On Parliament Hill today, thousands came out for Dominion Day.', fr: 'Sur la colline, des milliers de personnes ont fêté le Dominion.' },
  }),
  'H-1979-07-11-wagner': () => ({
    broad: ['Claude Wagner dies at 54', 'Senator Wagner, Tory voice of Quebec, dies', 'Wagner dead; Clark loses a Quebec ally'],
    liberal: ['Claude Wagner, judge and politician, dies'], tabloid: ['WAGNER DEAD AT 54'],
    devoir: ['Claude Wagner n\'est plus', 'Décès du sénateur Claude Wagner'], presse: ['Le sénateur Claude Wagner est mort'], jdm: ['CLAUDE WAGNER EST MORT'],
    tv: ['Senator Claude Wagner has died'], tvfr: ['Mort de Claude Wagner'],
    body: { en: ['Claude Wagner, the former Quebec justice minister who ran against Joe Clark for the Progressive Conservative leadership in 1976, died in Montreal. He was 54 and sat in the Senate.', 'His death leaves a Senate seat empty and the government with one voice fewer from Quebec.'], fr: ['Claude Wagner, ancien ministre de la Justice du Québec et candidat à la direction conservatrice en 1976, est mort à Montréal. Il avait 54 ans et siégeait au Sénat.'] },
    tvText: { en: 'Claude Wagner has died in Montreal at 54. He ran against Joe Clark for the Conservative leadership in 1976 and sat in the Senate.', fr: 'Claude Wagner est mort à Montréal. Il avait 54 ans.' },
  }),
  'H-1979-08-16-diefenbaker': () => ({
    broad: ['John Diefenbaker dies at 83', 'The Chief is dead', 'Diefenbaker, 13th Prime Minister, dies in Ottawa', 'A prairie lawyer who led the nation: Diefenbaker dies'],
    liberal: ['Diefenbaker dies; a champion of rights remembered', 'Farewell to the Chief'], tabloid: ['THE CHIEF IS DEAD', 'DIEF DIES AT 83', 'GOODBYE, DIEF'],
    devoir: ['John Diefenbaker est mort', 'Mort de l\'ancien premier ministre Diefenbaker'], presse: ['Le « Chef » n\'est plus', 'John Diefenbaker meurt à 83 ans'], jdm: ['DIEFENBAKER EST MORT'],
    tv: ['John Diefenbaker has died', 'The Chief: 1895 to 1979'], tvfr: ['Mort de John Diefenbaker'],
    deck: { en: 'He will lie in state on Parliament Hill before the journey home to Saskatoon.', fr: 'Il sera exposé en chapelle ardente au Parlement avant d\'être inhumé à Saskatoon.' },
    body: { en: ['John George Diefenbaker, Prime Minister from 1957 to 1963 and member for Prince Albert, died at his home in Ottawa. He was 83.', 'He will lie in state in the Hall of Honour. A state funeral will be followed by burial in Saskatoon.', 'His death leaves Prince Albert without a member. Ottawa expects a by-election before the year is out.'], fr: ['John George Diefenbaker, premier ministre de 1957 à 1963 et député de Prince Albert, est mort chez lui à Ottawa, à 83 ans.', 'Il sera exposé en chapelle ardente au Parlement; des funérailles d\'État précéderont l\'inhumation à Saskatoon.'] },
    tvText: { en: 'John Diefenbaker is dead. The former Prime Minister, the Chief, died today at his home in Ottawa. He was 83, and still the member for Prince Albert.', fr: 'John Diefenbaker est mort aujourd\'hui à Ottawa, à l\'âge de 83 ans.' },
    cartoon: { topic: 'backbench', scenes: ['the_long_wait'], caption: { the_long_wait: 'Prince Albert, empty.' } },
  }),
  'H-1979-09-19-burin-byelection': () => ({
    broad: ['Liberals hold Burin—St. George\'s'], liberal: ['Grits keep Jamieson\'s old seat'], tabloid: ['GRITS HOLD THE ROCK'],
    devoir: ['Burin—St. George\'s reste libéral'], presse: ['Les libéraux conservent Burin—St. George\'s'], jdm: ['LES LIBÉRAUX GARDENT BURIN'],
    tv: ['A Liberal hold in Newfoundland'], tvfr: ['Élection partielle à Terre-Neuve'],
    body: { en: ['Roger Simmons held Burin—St. George\'s for the Liberals in Wednesday\'s by-election, the seat Don Jamieson left to lead the Newfoundland Liberals.'], fr: ['Roger Simmons a conservé Burin—St. George\'s pour les libéraux à l\'élection partielle de mercredi.'] },
    tvText: { en: 'In Newfoundland, the Liberals have held Burin—St. George\'s in a by-election.', fr: 'Les libéraux conservent Burin—St. George\'s.' },
  }),
  'H-1979-10-09-throne-speech': () => ({
    broad: ['Throne Speech opens the 31st Parliament', 'Clark sets out his program', 'Parliament opens; Clark promises restraint', 'The House sits at last'],
    liberal: ['Throne Speech: big promises, thin majority', 'Clark\'s agenda meets a hostile House'], tabloid: ['FINALLY, THEY GO TO WORK', 'BACK TO WORK, BOYS', 'THE SHOW STARTS'],
    devoir: ['Discours du Trône : le Québec cherche sa place', 'Le 31e Parlement s\'ouvre'], presse: ['Le discours du Trône ouvre la session', 'M. Clark présente son programme'], jdm: ['ENFIN AU TRAVAIL!'],
    tv: ['Parliament opens', 'The Speech from the Throne'], tvfr: ['Le discours du Trône'],
    deck: { en: 'Four months after the election, the House sits for the first time.', fr: 'Quatre mois après les élections, la Chambre siège enfin.' },
    body: { en: ['The 31st Parliament opened Tuesday with the Speech from the Throne, read in the Senate chamber by the Governor General, four months after the Progressive Conservatives won the election.', 'The Commons met for the first time, chose its Speaker and turned to the government\'s program. Question Period begins this week, and with it the minority\'s daily test.'], fr: ['Le 31e Parlement s\'est ouvert mardi avec le discours du Trône, lu au Sénat par le gouverneur général, quatre mois après les élections.', 'La période des questions commence cette semaine, et avec elle l\'épreuve quotidienne de la minorité.'] },
    tvText: { en: 'Parliament is back. Four months after the election, the Governor General read the Speech from the Throne today and the House of Commons sat for the first time.', fr: 'Le Parlement reprend ses travaux : le gouverneur général a lu aujourd\'hui le discours du Trône.' },
  }),
  'S-1979-10-29-embassy-dropped': () => ({
    broad: ['Government drops Jerusalem embassy move', 'Stanfield advice ends embassy affair', 'Embassy stays in Tel Aviv'],
    liberal: ['Clark backs down on Jerusalem', 'A campaign promise quietly buried'], tabloid: ['JOE BACKS DOWN', 'EMBASSY FLIP-FLOP'],
    devoir: ['Ottawa renonce à déménager l\'ambassade'], presse: ['L\'ambassade restera à Tel-Aviv'], jdm: ['CLARK RECULE'],
    tv: ['The embassy promise is dropped'], tvfr: ['L\'ambassade reste à Tel-Aviv'],
    body: { en: ['The government will not move Canada\'s embassy in Israel from Tel Aviv to Jerusalem. The decision follows the advice of Robert Stanfield, who was asked to study the promise.', 'The opposition called it the end of a promise that should never have been made.'], fr: ['Le gouvernement renonce à déménager l\'ambassade du Canada de Tel-Aviv à Jérusalem, sur l\'avis de Robert Stanfield.'] },
    tvText: { en: 'The government has dropped its promise to move Canada\'s embassy to Jerusalem, on Robert Stanfield\'s advice.', fr: 'Ottawa renonce à déménager son ambassade à Jérusalem.' },
  }),
  'H-1979-11-04-tehran-embassy': () => ({
    broad: ['Students seize U.S. embassy in Tehran', 'Americans held hostage in Iran'], liberal: ['Hostages taken at U.S. embassy in Tehran'], tabloid: ['HOSTAGES!'],
    devoir: ['Téhéran : l\'ambassade américaine occupée'], presse: ['Prise d\'otages à Téhéran'], jdm: ['OTAGES À TÉHÉRAN'],
    tv: ['Hostages in Tehran'], tvfr: ['Prise d\'otages à Téhéran'],
    body: { en: ['Iranian students seized the United States embassy in Tehran on Sunday and took its staff hostage.'], fr: ['Des étudiants iraniens ont pris d\'assaut l\'ambassade américaine à Téhéran et pris son personnel en otage.'] },
    tvText: { en: 'In Iran, students have seized the American embassy in Tehran and taken its staff hostage.', fr: 'À Téhéran, l\'ambassade américaine est occupée.' },
  }),
  'H-1979-11-10-mississauga': () => ({
    broad: ['Derailment forces mass evacuation in Mississauga', 'Chlorine fears empty a city', 'Train fire: 220,000 leave their homes'],
    liberal: ['Mississauga empties after rail disaster', 'A city evacuated: the chlorine car'], tabloid: ['CITY IN FLIGHT', 'POISON GAS TRAIN TERROR'],
    devoir: ['Mississauga évacuée'], presse: ['Déraillement à Mississauga : 220 000 évacués'], jdm: ['UNE VILLE ÉVACUÉE!'],
    tv: ['Mississauga evacuated'], tvfr: ['Déraillement à Mississauga'],
    body: { en: ['A Canadian Pacific freight train carrying chlorine and propane derailed and burned in Mississauga late Saturday. About 220,000 people were moved out of their homes as crews worked on a leaking chlorine car.'], fr: ['Un train de marchandises du Canadien Pacifique transportant du chlore et du propane a déraillé à Mississauga; environ 220 000 personnes ont été évacuées.'] },
    tvText: { en: 'In Mississauga tonight, a city is empty. A freight train carrying chlorine and propane derailed and burned, and about 220,000 people have left their homes.', fr: 'À Mississauga, quelque 220 000 personnes ont été évacuées après un déraillement.' },
  }),
  'S-1979-11-19-prince-albert': (v) => {
    const who = v.winnerName || 'The new member';
    const pty = { NDP: 'New Democrat', LIB: 'Liberal', PC: 'Progressive Conservative', SC: 'Créditiste' }[v.winnerParty] || '';
    const ptyFr = { NDP: 'néo-démocrate', LIB: 'libéral', PC: 'conservateur', SC: 'créditiste' }[v.winnerParty] || '';
    const tory = v.winnerParty === 'PC';
    return {
      broad: [tory ? 'Tories keep Diefenbaker\'s seat' : `${pty}s take Diefenbaker's old seat`, `Prince Albert elects ${who}`],
      liberal: [tory ? 'Prince Albert stays Tory' : 'Prince Albert rebukes the government'], tabloid: [tory ? 'TORIES HOLD DIEF\'S SEAT' : 'TORIES LOSE DIEF\'S SEAT'],
      devoir: ['Prince Albert : la partielle'], presse: [`Prince Albert élit un ${ptyFr}`], jdm: ['PRINCE ALBERT A VOTÉ'],
      tv: ['Prince Albert votes'], tvfr: ['Partielle à Prince Albert'],
      body: { en: [`${who}${pty ? ` (${pty})` : ''} won the Prince Albert by-election on Monday, in the seat John Diefenbaker held for 26 years.`], fr: [`${who} a remporté l'élection partielle de Prince Albert, l'ancienne circonscription de John Diefenbaker.`] },
      tvText: { en: `In Prince Albert, the voters have chosen ${who} to succeed John Diefenbaker.`, fr: 'À Prince Albert, l\'élection partielle est tranchée.' },
    };
  },
  'S-1979-11-21-trudeau-resigns': () => ({
    broad: ['Trudeau quits as Liberal leader', 'Trudeau steps down after 11 years', 'End of an era: Trudeau to resign'],
    liberal: ['Trudeau bows out', 'Liberals face life after Trudeau'], tabloid: ['TRUDEAU QUITS!', 'PIERRE CALLS IT QUITS', 'BYE-BYE PIERRE'],
    devoir: ['M. Trudeau s\'en va', 'Pierre Elliott Trudeau quitte la direction libérale'], presse: ['Trudeau démissionne', 'La fin d\'une époque'], jdm: ['TRUDEAU DÉMISSIONNE!'],
    tv: ['Pierre Trudeau is stepping down', 'Trudeau resigns'], tvfr: ['Pierre Trudeau démissionne'],
    deck: { en: 'The Liberals will choose a new leader at a convention in the spring.', fr: 'Les libéraux choisiront un nouveau chef au printemps.' },
    body: { en: ['Pierre Elliott Trudeau told Liberal members of Parliament on Wednesday that he will step down as leader of the party. A leadership convention is planned for March.', 'He led the Liberals for eleven years and was Prime Minister from 1968 until June. He stays on as Leader of the Opposition until a successor is chosen.'], fr: ['Pierre Elliott Trudeau a annoncé mercredi qu\'il quittera la direction du Parti libéral. Un congrès est prévu en mars.', 'Il a dirigé les libéraux pendant onze ans et a été premier ministre de 1968 à juin dernier.'] },
    tvText: { en: 'Pierre Trudeau is leaving. Today he told the Liberal caucus he will step down as leader; a convention will choose his successor in the spring.', fr: 'Pierre Trudeau quitte la direction du Parti libéral.' },
    cartoon: { topic: 'minority', scenes: ['open_door'], caption: { open_door: 'The door marked "Exit" swings both ways.' } },
  }),
  'S-1979-12-11-budget': (v = {}) => (v.adapted && v.finName ? {
    // another minister's budget, or another government's: its own budget, told with this game's names and none of
    // the measures history's budget is remembered for
    broad: [`${v.finSur} budget: restraint now, relief later`, `${v.finSur} brings down the ${v.govAdj} government's budget`, 'Budget holds the line on spending; opposition unimpressed'],
    liberal: [`${v.finSur}'s budget asks families to wait`, 'Budget offers little for the jobless, critics say'], tabloid: ['BUDGET: WHO PAYS?', 'TIGHTEN YOUR BELT', `${String(v.finSur).toUpperCase()}'S BILL ARRIVES`],
    devoir: [`The ${v.finSur} budget: restraint, and a deficit to argue over`], presse: [`${v.finSur} budget asks for patience`], jdm: ['BUDGET: WHO PAYS?'],
    tv: [`The ${v.finSur} budget`], tvfr: [`The ${v.finSur} budget`],
    body: { en: [`Finance Minister ${v.finName} brought down the ${v.govAdj} government's budget on Tuesday night: restraint on spending, measures on energy, and a deficit the House will argue about until it votes.`, 'The opposition parties said at once that they would vote against it.'], fr: [`Finance Minister ${v.finName} brought down the ${v.govAdj} government's budget on Tuesday night.`] },
    tvText: { en: `The ${v.govAdj} government's budget is before the House tonight. ${v.finName} called it a budget for hard times. The opposition parties called it a reason to vote the government out.`, fr: `The ${v.finSur} budget was brought down tonight.` },
    cartoon: { topic: 'budget', scenes: ['budget_axe'], caption: {} },
  } : {
    broad: ['Crosbie budget: 18 cents on a gallon of gas', 'Short-term pain, says Crosbie', 'Budget raises gas tax, cuts deficit'],
    liberal: ['Budget hits drivers, families', 'Crosbie\'s 18-cent gamble'], tabloid: ['18 CENTS!', 'YOUR DOLLAR SHRINKS', 'GAS GOUGE'],
    devoir: ['Le budget Crosbie : 18 cents le gallon'], presse: ['L\'essence augmente de 18 cents'], jdm: ['L\'ESSENCE MONTE DE 18 CENTS!'],
    tv: ['The Crosbie budget'], tvfr: ['Le budget Crosbie'],
    body: { en: ['Finance Minister John Crosbie\'s first budget adds an excise tax of 18 cents a gallon on gasoline and promises the mortgage-interest credit the Tories campaigned on.', 'The opposition parties said at once they would vote against it.'], fr: ['Le premier budget du ministre des Finances John Crosbie impose une taxe d\'accise de 18 cents le gallon sur l\'essence.'] },
    tvText: { en: 'Eighteen cents a gallon. That is the price of John Crosbie\'s first budget, brought down tonight in the House.', fr: 'Dix-huit cents le gallon : le budget Crosbie a été présenté ce soir.' },
    cartoon: { topic: 'budget', scenes: ['gas_pump', 'budget_axe'], caption: {} },
  }),
  'S-1979-12-18-trudeau-returns': () => ({
    broad: ['Trudeau returns to lead Liberals into election', 'Trudeau changes his mind'], liberal: ['Trudeau is back'], tabloid: ['HE\'S BACK!', 'PIERRE RETURNS'],
    devoir: ['M. Trudeau revient'], presse: ['Trudeau reprend la direction libérale'], jdm: ['TRUDEAU REVIENT!'],
    tv: ['Pierre Trudeau is back'], tvfr: ['Le retour de Pierre Trudeau'],
    body: { en: ['At his caucus\'s request, Pierre Trudeau withdrew his resignation on Tuesday and will lead the Liberals in the February election.'], fr: ['À la demande de son caucus, Pierre Trudeau retire sa démission et mènera les libéraux aux élections de février.'] },
    tvText: { en: 'Pierre Trudeau is back. Today he withdrew his resignation and said he will lead the Liberals into the election.', fr: 'Pierre Trudeau revient à la tête des libéraux.' },
  }),
  'S-1979-12-20-referendum-question': () => ({
    broad: ['Lévesque tables referendum question', 'Quebec sets its question'], liberal: ['The question: Quebec asks for a mandate to negotiate'], tabloid: ['THE QUESTION'],
    devoir: ['La question référendaire est déposée'], presse: ['Voici la question'], jdm: ['LA QUESTION!'],
    tv: ['Quebec\'s referendum question'], tvfr: ['La question référendaire'],
    body: { en: ['René Lévesque\'s government made public the wording of its referendum question on sovereignty-association.'], fr: ['Le gouvernement Lévesque a rendu public le libellé de sa question référendaire sur la souveraineté-association.'] },
    tvText: { en: 'In Quebec City, René Lévesque has tabled his referendum question.', fr: 'À Québec, René Lévesque dépose la question référendaire.' },
  }),
};
COPY['S-1979-12-13-confidence-vote'] = voteCopy;
COPY['V-1979-12-13'] = voteCopy;
COPY['S-1979-12-14-dissolution'] = (v) => (v.yeas != null ? voteCopy({ ...v, survived: false, dissolved: true }) : {
  broad: ['Parliament dissolved; election Feb. 18'], liberal: ['A winter election'], tabloid: ['ELECTION!'], devoir: ['Élections le 18 février'], presse: ['Le Parlement est dissous'], jdm: ['ÉLECTIONS!'], tv: ['Parliament is dissolved'], tvfr: ['Le Parlement est dissous'],
  body: { en: ['The Governor General granted a dissolution on Friday. Canadians vote on 18 February 1980.'], fr: ['Le gouverneur général a accordé la dissolution. Les Canadiens voteront le 18 février 1980.'] },
  tvText: { en: 'Parliament is dissolved. Canadians vote on the eighteenth of February.', fr: 'Le Parlement est dissous; élections le 18 février.' },
});

/**
 * The paper's own copy for an anchor story, or null when the desk has none (press.js then uses the topic banks).
 * vars: {yeas, nays, survived, socred, dissolved, winnerName, winnerParty}.
 */
export function anchorCopy(story, vars = {}) {
  const f = COPY[story?.id] || (vars.yeas != null && vars.pmName ? voteCopy : null);   // any confidence vote of the game's own
  return f ? f({ ...vars }) : null;
}
/** The headlines this voice may print for an anchor, rotated by k. */
export function anchorHeadlines(copy, voice, k = 0) { return rot(copy?.[voice] || copy?.broad || [], k); }

// ------------------------------------------------------------------------------------------------ the live issues
// Headline banks per live issue, so a quiet week still reads like a newspaper (and never one line eleven weeks running).
const ISSUE_HEADS = {
  embassy: { en: ['Embassy promise costs Canadian contracts', 'Arab states warn Ottawa over Jerusalem', 'Stanfield to study the embassy move', 'Business fears fallout from embassy pledge'], tabloid: ['EMBASSY MESS', 'JERUSALEM JAM'], fr: ['L\'ambassade à Jérusalem inquiète les exportateurs', 'Jérusalem : M. Stanfield à la rescousse'] },
  boat_people: { en: ['Refugee sponsors outrun the quota', 'More boat people to come, Ottawa says', 'Towns ready homes for refugee families', 'Sponsorship drive passes its target'], tabloid: ['REFUGEES: HOW MANY?', 'CHURCHES SAY YES'], fr: ['Les parrainages dépassent les quotas', 'Les familles d\'accueil se multiplient'] },
  petro_can: { en: ['Petro-Canada sale splits the cabinet', 'Who will buy Petro-Canada?', 'Petro-Can privatization stalls', 'Polls favour keeping Petro-Canada'], tabloid: ['SELL PETRO-CAN? YOU BET', 'PETRO-CAN FOR SALE'], fr: ['Petro-Canada : la vente divise le cabinet', 'Qui achètera Petro-Canada?'] },
  mortgage_deductibility: { en: ['Homeowners wait for the mortgage credit', 'Mortgage plan: who gains, who pays', 'Mortgage credit to cost Ottawa millions'], tabloid: ['WHERE\'S OUR MORTGAGE BREAK?', 'HOMEOWNERS WAIT'], fr: ['Le crédit hypothécaire se fait attendre', 'Hypothèques : qui y gagne?'] },
  oil_pricing: { en: ['Ottawa and Alberta far apart on oil', 'Lougheed holds firm on the price of crude', 'Oil talks resume without a deal', 'Consumers brace for dearer oil'], tabloid: ['GAS GOING UP AGAIN', 'ALBERTA SAYS PAY UP'], fr: ['Pétrole : Ottawa et l\'Alberta loin d\'une entente', 'Le prix du pétrole divise le pays'] },
  gas_tax: { en: ['Motorists count the cost of 18 cents', 'Gas tax angers drivers', 'The 18-cent question'], tabloid: ['18 CENTS!', 'GAS GOUGE'], fr: ['La taxe de 18 cents irrite les automobilistes'] },
  referendum: { en: ['Referendum date still a mystery', 'Ottawa weighs its answer to Quebec', 'Federalists organize for the referendum', 'Ryan\'s Liberals ready the No'], tabloid: ['QUEBEC: THE BIG QUESTION', 'WILL QUEBEC GO?'], fr: ['La question référendaire se précise', 'Le camp du Non s\'organise', 'Ottawa et le Québec : le dialogue de sourds'] },
  inflation_rates: { en: ['Rates climb; Bay Street wants a plan', 'Bank rate hits a record', 'Dollar slips as rates rise', 'Mortgage rates climb again', 'Inflation runs ahead of paycheques'], tabloid: ['RATES SOAR AGAIN', 'YOUR DOLLAR SHRINKS', 'MORTGAGE MISERY'], fr: ['Les taux d\'intérêt freinent le Québec', 'Taux records, dollar en baisse', 'L\'inflation gruge les salaires'] },
  freedom_of_information: { en: ['Access bill promises open government', 'Freedom of information: the bill at last', 'Secrets and the new government'], tabloid: ['WHAT ARE THEY HIDING?'], fr: ['L\'accès à l\'information enfin', 'Le projet de loi sur l\'accès à l\'information'] },
  unemployment: { en: ['Jobless rate stuck above 7 per cent', 'Plant layoffs worry Ontario towns', 'Young workers hardest hit by unemployment'], tabloid: ['NO JOBS, NO HOPE', 'LAYOFFS!'], fr: ['Le chômage, angle mort d\'Ottawa', 'Mises à pied en série'] },
  fisheries: { en: ['Fishermen want Ottawa\'s ear', 'Fish plants wait for word from Ottawa', 'The 200-mile limit and who fishes it'], tabloid: ['FISH FIGHT'], fr: ['Les pêcheurs réclament Ottawa'] },
  west_alienation: { en: ['The West wants a fairer deal', 'Prairie anger at Ottawa grows', 'Westerners ask what Ottawa does for them'], tabloid: ['THE WEST IS MAD AS HELL'], fr: ['Le malaise de l\'Ouest'] },
};
const ISSUE_TV = {
  embassy: 'The government\'s promise to move the embassy to Jerusalem is still costing it, abroad and at home.',
  boat_people: 'More Canadians are signing up to sponsor refugees from Indochina than Ottawa planned for.',
  petro_can: 'The future of Petro-Canada divides the cabinet and the country.',
  mortgage_deductibility: 'Homeowners are still waiting for the mortgage-interest credit the Conservatives promised.',
  oil_pricing: 'Ottawa and Alberta are still far apart on the price of oil.',
  gas_tax: 'Drivers are counting the cost of eighteen cents a gallon.',
  referendum: 'In Quebec, both camps are getting ready for the referendum.',
  inflation_rates: 'Interest rates are up again, and the dollar is down.',
  freedom_of_information: 'The government says its freedom of information bill will open the files.',
  unemployment: 'More than seven Canadians in a hundred who want work cannot find it.',
  fisheries: 'In Atlantic Canada, the fishery wants Ottawa\'s attention.',
  west_alienation: 'In the West, anger at Ottawa is growing.',
};
const ISSUE_TV_FR = { referendum: 'Au Québec, les deux camps se préparent au référendum.', inflation_rates: 'Les taux d\'intérêt montent encore, le dollar recule.', oil_pricing: 'Ottawa et l\'Alberta ne s\'entendent toujours pas sur le prix du pétrole.' };
/** Headlines for a live issue in this voice (falls back to the English bank in caps for a tabloid). */
export function issueHeadlines(issueId, voice, k = 0) {
  const b = ISSUE_HEADS[issueId] || (im(issueId)?.heads ? { en: im(issueId).heads, tabloid: [] } : null);
  if (!b) return [];
  const list = voice === 'jdm' ? (b.fr || []).map((h) => h.toUpperCase()) : isFrenchVoice(voice) ? b.fr || [] : voice === 'tabloid' ? [...(b.tabloid || []), ...(b.en || []).map((h) => h.toUpperCase())] : b.en || [];
  return rot(list, k);
}
// When a paper has used up an issue's own lines (seven papers a week now, for years), the desk frames the issue
// afresh. Neutral frames only: no invented splits, leaks or numbers.
const ISSUE_NOUN = { embassy: 'the embassy pledge', boat_people: 'the refugee plan', petro_can: 'Petro-Canada', mortgage_deductibility: 'the mortgage credit', oil_pricing: 'oil prices', gas_tax: 'the gas tax', referendum: 'the referendum', inflation_rates: 'interest rates', freedom_of_information: 'the access bill', unemployment: 'jobs', fisheries: 'the fishery', west_alienation: 'the West' };
const FRAMES = ['Opposition presses Ottawa on {n}', '{N} back before the House', 'No answer yet on {n}', 'Premiers want a say on {n}', '{N}: a test for the government', 'Backbenchers uneasy over {n}', 'What {n} will cost, and who pays', '{N}: the numbers Ottawa has not given', 'The clock runs on {n}', 'Ministers hold the line on {n}', '{N} divides the House', 'Ottawa under fire over {n}', 'New questions on {n}', '{N}: decision put off again', 'Where the parties stand on {n}', '{N}: the regions want answers', 'Caucus hears an earful on {n}', 'A long week for {n}', '{N}: both sides dig in', 'Time running short on {n}', 'The quiet fight over {n}', '{N}: what the polls say', 'Who speaks for the government on {n}?', '{N}, and the vote nobody wants'];
const TAB_FRAMES = ['{N}: PAY UP', 'WHO PAYS FOR {N}?', '{N}: STILL WAITING', 'OTTAWA DUCKS ON {N}', '{N} MESS DRAGS ON', 'ENOUGH TALK ON {N}', '{N}: THE REAL COST', 'HEAT RISES OVER {N}', 'MPs FEEL THE HEAT ON {N}', '{N}: ANSWER THE QUESTION', '{N}: WHO BLINKS?', 'NO DEAL ON {N}'];
/** Fresh headlines for an issue once its bank is used up. */
export function framedHeadlines(issueId, voice, k = 0) {
  const n = ISSUE_NOUN[issueId] || im(issueId)?.noun;
  if (!n) return [];
  const N = n.replace(/^the /, '');
  const up = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  if (voice === 'tabloid') return rot(TAB_FRAMES, k).map((f) => f.replace('{N}', N.toUpperCase()));
  return rot(FRAMES, k).map((f) => f.replace('{N}', up(N === 'West' ? 'The West' : N)).replace('{n}', n));
}
/** Fresh angles on a titled story (an anchor), each paper from its own city. */
export function titledHeadlines(title, o = {}, voice = 'broad', k = 0) {
  if (!title) return [];
  const city = o.city || 'Ottawa';
  const list = [`${title}: the view from ${city}`, `After ${title}: what happens now`, `${title}: who gains, who loses`, `${title}: the questions that remain`, `${city} reacts: ${title}`, `${title}: the morning after`];
  return rot(list, k).map((h) => (voice === 'tabloid' ? h.toUpperCase() : h));
}
export function issueTvLine(issueId, fr = false) { return (fr ? ISSUE_TV_FR[issueId] : null) || (fr ? null : ISSUE_TV[issueId] || im(issueId)?.lede) || null; }

// ------------------------------------------------------------------------------------------------ commentary
// Columns, letters and gossip in desk mode: written from the week's lead and the outlet's own register, rotated by
// week so the same column never runs twice. Opinions belong to invented columnists and readers.
const COLUMN_OPENERS = {
  broad: ['A minority Parliament is a negotiation that never ends.', 'Ottawa likes to say it is studying a question. This week it studied {topic}.', 'There is a kind of week in Ottawa when nothing happens loudly. This was one.', 'The Prime Minister\'s men are fond of the word "restraint". The country is waiting to see whose.', 'Watch the Créditistes. Five or six votes can be worth more than a hundred speeches.'],
  liberal: ['Ask the family on the next street what {topic} means to them, and you will get a better answer than Ottawa\'s.', 'Somebody has to speak for the people who do not have a lobbyist. This week, on {topic}, nobody did.', 'Governments are judged by what they do for the people who did not vote for them.', 'The Tories promised to run the country like a business. Nobody asked which business.'],
  tabloid: ['Here\'s the thing about Ottawa: it never runs out of your money.', 'Joe\'s gang had another week. So did your gas bill.', 'They want to talk about {topic}. You want to pay the mortgage. Guess who wins.', 'Another week on the Hill. Another speech. Another bill for you.'],
  devoir: ['À Ottawa, on parle beaucoup du Québec; on l\'écoute moins.', 'Le gouvernement Clark découvre qu\'un pays ne se gouverne pas comme un caucus.', 'Il faut bien que quelqu\'un le dise : {topic} n\'est pas une affaire de comptables.'],
  presse: ['Une semaine, en politique, c\'est long; en gouvernement minoritaire, c\'est une éternité.', 'Les Québécois regardent Ottawa avec un mélange de patience et d\'agacement.'],
  jdm: ['Encore une semaine à Ottawa, encore une facture pour vous.'],
};
const COLUMN_TURNS = {
  en: ['The government will say it has a plan. It may even have one.', 'The opposition, for its part, has discovered the joys of being against things.', 'In the corridors, the talk is of arithmetic: who is in town, who is paired, who is ill.', 'None of this will be settled before the next vote, which is the only thing anyone on the Hill really counts.', 'There is a lesson here for the back benches: the front bench is not listening, but the riding is.', 'The Liberals have the habits of government without the offices, and it shows.', 'The Tories have the offices without, yet, the habits, and that shows too.'],
  tabloid: ['Meanwhile, back in the real world, the bills keep coming.', 'Somebody in that cabinet should try filling a tank on a Friday.', 'Grits, Tories, New Democrats: same suits, same lunch.', 'Don\'t hold your breath.'],
  fr: ['Le gouvernement dira qu\'il a un plan. Il en a peut-être un.', 'L\'opposition, elle, découvre le plaisir d\'être contre.', 'Dans les couloirs, on compte les voix, rien d\'autre.', 'Le Québec, lui, attend toujours qu\'on lui parle franchement.'],
};
const COLUMN_TITLES = { en: ['Notes from the Hill', 'The view from the Gallery', 'Ottawa letter', 'Between ourselves', 'Plain talk', 'On the Hill', 'Inside Ottawa'], fr: ['Lettre d\'Ottawa', 'Vu de la tribune', 'Entre nous', 'Bloc-notes'], tabloid: ['STRAIGHT TALK', 'THE HILL', 'OTTAWA WATCH'] };
/** A column of three short paragraphs and a title, in the outlet's voice, about the week's lead topic. */
export function columnCopy({ voice = 'broad', topic = 'the week', lead = null, k = 0 }) {
  const fr = isFrenchVoice(voice);
  const open = pick(COLUMN_OPENERS[voice] || COLUMN_OPENERS.broad, k).replace('{topic}', topic);
  const turns = fr ? COLUMN_TURNS.fr : voice === 'tabloid' ? COLUMN_TURNS.tabloid : COLUMN_TURNS.en;
  const mid = lead ? (fr ? `Cette semaine, tout le monde parlait de ceci : ${lead}.` : `This week the talk was of one thing: ${lead.replace(/[.!]$/, '').replace(/^The /, 'the ')}.`) : pick(turns, k + 3);
  const close = pick(turns, k + 1);
  const title = pick(fr ? COLUMN_TITLES.fr : voice === 'tabloid' ? COLUMN_TITLES.tabloid : COLUMN_TITLES.en, k);
  return { title, body: [open, mid, close].filter((x, i, a) => x && a.indexOf(x) === i) };
}

// Letters: a reader's complaint, about a topic, from a place where that topic makes sense (never a wharf in Moose Jaw).
const LETTERS = {
  economy: { head: ['Who pays?', 'The cost of borrowing', 'A word on interest rates'], text: ['Sir: my husband and I renewed our mortgage this month at a rate we could not have imagined five years ago. Ottawa talks about restraint. We are living it.', 'Sir: every month the grocery bill goes up and the paycheque does not. I would like one politician to explain how that adds up.', 'Sir: the young families on my street are not asking for much. A rate they can live with would do.'], places: ['Scarborough', 'Burnaby', 'Hamilton', 'Laval', 'Winnipeg', 'Kitchener'] },
  energy: { head: ['At the pumps', 'Oil and the rest of us', 'Fill \'er up'], text: ['Sir: I drive forty miles to work. Every cent on a gallon comes out of my children\'s winter boots.', 'Sir: Alberta has the oil and Ottawa has the bills. The rest of us have the furnace.', 'Sir: before anyone sells Petro-Canada, I would like to know who is buying.'], places: ['Sudbury', 'Red Deer', 'Brandon', 'Moncton', 'Peterborough', 'Kamloops'] },
  house: { head: ['A word for Ottawa', 'Enough is enough', 'Minority rules'], text: ['Sir: I voted for a change of government, not for a summer of waiting. When does the House sit?', 'Sir: a minority Parliament should mean more co-operation, not less. Both sides could try it.', 'Sir: our member should spend less time in Ottawa and more at home. Or the other way around. We have not decided.'], places: ['Kingston', 'Brockville', 'Belleville', 'Truro', 'Saskatoon', 'Nanaimo'] },
  unity: { head: ['One country', 'Listening to Quebec'], text: ['Sir: I learned my French at night school at forty-five. I would like Ottawa to make the same effort.', 'Sir: nobody in my town wants to see the country break. We would like someone to say so in plain words.'], places: ['Sherbrooke', 'Hull', 'Cornwall', 'Montreal', 'Moncton'] },
  social: { head: ['Credit where due', 'Our refugee family'], text: ['Sir: our parish sponsored a family of six from Vietnam. They arrived on Tuesday. Nothing Ottawa has done this year has made me prouder.', 'Sir: pensioners on fixed incomes are the forgotten Canadians of this inflation.'], places: ['Guelph', 'Lethbridge', 'Fredericton', 'Victoria', 'London'] },
  atlantic: { head: ['Fish and Ottawa', 'From down home'], text: ['Sir: the wharf in our harbour has been falling in since 1971. Every government promises to fix it.', 'Sir: the fishery feeds this coast. Ottawa should come and look at it in February.'], places: ['Lunenburg', 'Glace Bay', 'Yarmouth', 'Grand Bank', 'Souris'] },
  west: { head: ['The view from the West', 'Out here'], text: ['Sir: we grow the wheat and pump the oil, and Ottawa still treats us like a branch office.', 'Sir: the Crow rate is not a slogan out here. It is the price of a crop.'], places: ['Moose Jaw', 'Medicine Hat', 'Prince Albert', 'Swift Current', 'Grande Prairie'] },
  world: { head: ['Canada abroad', 'A small voice'], text: ['Sir: Canada used to be known for keeping the peace. I would like to be known for that again.', 'Sir: foreign policy should not be made at campaign rallies.'], places: ['Ottawa', 'Toronto', 'Halifax', 'Winnipeg'] },
};
const LETTERS_FR = { head: ['Un mot pour Ottawa', 'Assez, c\'est assez', 'Qui paie?', 'Le Québec et les autres', 'Merci quand même'], text: ['Monsieur le directeur, les taux d\'intérêt étranglent les jeunes familles de mon quartier. Ottawa, lui, étudie la question.', 'Monsieur le directeur, l\'essence est devenue un luxe pour ceux qui travaillent loin de chez eux.', 'Monsieur le directeur, à force de parler du Québec, Ottawa pourrait peut-être l\'écouter.', 'Monsieur le directeur, notre paroisse accueille une famille vietnamienne. C\'est la plus belle nouvelle de l\'année.', 'Monsieur le directeur, le député est venu au sous-sol de l\'église. Ça, ça compte.'], places: ['Trois-Rivières', 'Rimouski', 'Sherbrooke', 'Chicoutimi', 'Joliette', 'Saint-Jérôme', 'Granby'] };
const SIGNERS = ['H. Moreau', 'E. Fraser', 'D. Kowalchuk', 'M. Leblanc', 'J. Peters', 'R. Singh', 'A. MacNeil', 'B. Lindqvist', 'G. O\'Rourke', 'T. Nakamura', 'P. Gagnon', 'S. Wiebe', 'K. Doucette', 'L. Rossi'];
const SIGNERS_FR = ['H. Moreau', 'M. Leblanc', 'J. Tremblay', 'L. Gagnon', 'R. Côté', 'A. Bouchard', 'G. Lavoie', 'C. Pelletier'];
/**
 * n letters for a paper, about the week's topics, with distinct headings and signers. k rotates by week and outlet
 * so the same letter never appears in two papers or two weeks running.
 */
export function lettersCopy({ fr = false, topics = ['house'], n = 3, k = 0 }) {
  const out = [];
  const usedHead = new Set(), usedText = new Set();
  for (let i = 0; out.length < n && i < n * 4; i++) {
    if (fr) {
      const head = pick(LETTERS_FR.head, k + i), text = pick(LETTERS_FR.text, k * 3 + i);
      if (usedHead.has(head) || usedText.has(text)) continue;
      usedHead.add(head); usedText.add(text);
      out.push({ headline: head, text, from: `${pick(SIGNERS_FR, k + i * 5)}, ${pick(LETTERS_FR.places, k + i)}` });
      continue;
    }
    const t = topics[i % topics.length] || 'house';
    const L = LETTERS[t] || LETTERS.house;
    const head = pick(L.head, k + Math.floor(i / topics.length)), text = pick(L.text, k * 3 + i);
    if (usedHead.has(head) || usedText.has(text)) continue;
    usedHead.add(head); usedText.add(text);
    out.push({ headline: head, text, from: `${pick(SIGNERS, k * 7 + i * 5)}, ${pick(L.places, k + i)}` });
  }
  return out;
}

// Gallery Gossip in desk mode: item shapes rotated by week (the GM writes them when online).
const GOSSIP_FORMS = [
  (a) => `Overheard in the Parliamentary Restaurant: ${a}`,
  (a) => `Which member was telling the Château bar that ${a.replace(/^./, (c) => c.toLowerCase())}`,
  (a) => `Word in the West Block corridors: ${a}`,
  (a) => `A little bird on the Hill says ${a.replace(/^./, (c) => c.toLowerCase())}`,
  (a) => `Seen and heard: ${a}`,
  (a) => `Gallery wags have it that ${a.replace(/^./, (c) => c.toLowerCase())}`,
];
/** A gossip item from a code angle: one sentence, one full stop. */
export function gossipLine(angle, k = 0) {
  const a = String(angle || '').trim().replace(/[.…]+$/, '');
  if (!a) return '';
  if (/^(which|who|what|why)\b/i.test(a) || /\?$/.test(a)) return a.endsWith('?') ? a : `${a}?`;
  // a finished item (a fallback written as a whole gossip line) runs as it is
  if (/[:;]/.test(a) || /[.!?]\s/.test(a)) return /[.!?]["”]$/.test(a) ? a : `${a}.`.replace(/([.!?])\.$/, '$1');
  return `${pick(GOSSIP_FORMS, k)(a)}.`.replace(/\.\.$/, '.');
}

// ------------------------------------------------------------------------------------------------ French
/** French titles for the live issues (the data's titles are English) so a French paper never prints English. */
export const ISSUE_FR = { embassy: "L'ambassade à Jérusalem", boat_people: 'Les réfugiés de la mer', petro_can: 'Petro-Canada', mortgage_deductibility: 'La déduction des intérêts hypothécaires', oil_pricing: 'Le prix du pétrole', gas_tax: "La taxe sur l'essence", referendum: 'Le référendum', inflation_rates: "L'inflation et les taux", freedom_of_information: "L'accès à l'information", unemployment: 'Le chômage', fisheries: 'Les pêches', west_alienation: "Le malaise de l'Ouest" };
/** A French paper's lead paragraph by topic (the parties' lines are English). */
export const FR_BODY = {
  house: 'Le gouvernement minoritaire de M. Clark compte ses appuis à la Chambre des communes, où chaque vote peut devenir une question de confiance.',
  economy: 'La hausse des taux d\'intérêt pèse sur les ménages et les petites entreprises, et l\'opposition réclame un plan.',
  energy: 'Le prix du pétrole divise Ottawa et les provinces productrices; les consommateurs québécois attendent la facture.',
  unity: 'À l\'approche du référendum, Ottawa cherche encore sa réponse au gouvernement Lévesque.',
  world: 'La politique étrangère du nouveau gouvernement fait débat jusque dans ses propres rangs.',
  social: 'Paroisses et familles se mobilisent; Ottawa promet de suivre le rythme des parrainages.',
  west: 'L\'Ouest réclame sa part, et le gouvernement Clark doit ménager ses appuis albertains.',
  atlantic: 'Les députés des Maritimes rappellent au gouvernement le poids de la pêche.',
  local: 'Les régions attendent des nouvelles d\'Ottawa.',
};
/** French numbers: 12,5 % and 85,5 cents. */
export const frNum = (x) => String(x).replace(/(\d)\.(\d)/g, '$1,$2');

/** The faces that belong on an anchor story's front pages (the newsmaker first; never a bystander). */
const STORY_FACES = {
  'H-1979-06-04-swearing-in': ['npc_joe_clark', 'npc_flora_macdonald', 'npc_john_crosbie', 'npc_walter_baker', 'npc_erik_nielsen'],
  'S-1979-06-11-boat-people': ['npc_ron_atkey', 'npc_flora_macdonald', 'npc_joe_clark'],
  'P-1979-06-18-nl-election': ['npc_brian_peckford'],
  'H-1979-07-01-dominion-day': ['npc_joe_clark', 'npc_ed_schreyer'],
  'H-1979-07-11-wagner': ['npc_claude_wagner', 'npc_joe_clark'],
  'H-1979-08-16-diefenbaker': ['npc_john_diefenbaker', 'npc_joe_clark', 'npc_pierre_trudeau', 'npc_robert_stanfield'],
  'H-1979-10-09-throne-speech': ['npc_joe_clark', 'npc_ed_schreyer', 'npc_james_jerome', 'npc_pierre_trudeau', 'npc_ed_broadbent'],
  'S-1979-10-29-embassy-dropped': ['npc_robert_stanfield', 'npc_flora_macdonald', 'npc_joe_clark'],
  'S-1979-11-21-trudeau-resigns': ['npc_pierre_trudeau', 'npc_allan_maceachen', 'npc_jean_chretien', 'npc_john_turner', 'npc_joe_clark'],
  'S-1979-12-11-budget': ['npc_john_crosbie', 'npc_joe_clark', 'npc_herb_gray', 'npc_bob_rae'],
  'S-1979-12-13-confidence-vote': ['npc_joe_clark', 'npc_bob_rae', 'npc_john_crosbie', 'npc_pierre_trudeau', 'npc_ed_broadbent', 'npc_fabien_roy'],
  'V-1979-12-13': ['npc_joe_clark', 'npc_bob_rae', 'npc_john_crosbie', 'npc_pierre_trudeau', 'npc_ed_broadbent', 'npc_fabien_roy'],
  'S-1979-12-14-dissolution': ['npc_joe_clark', 'npc_ed_schreyer', 'npc_pierre_trudeau'],
  'S-1979-12-18-trudeau-returns': ['npc_pierre_trudeau', 'npc_allan_maceachen', 'npc_joe_clark', 'npc_ed_broadbent'],
  'S-1979-12-20-referendum-question': ['npc_rene_levesque', 'npc_claude_ryan', 'npc_pierre_trudeau'],
};
export const storyFaces = (id) => STORY_FACES[id] || [];

/** French paragraphs for the live issues (two each, rotated by week). */
const FR_ISSUE = {
  embassy: ['Le déménagement de l\'ambassade à Jérusalem inquiète les exportateurs canadiens; Ottawa a confié le dossier à Robert Stanfield.', 'Les pays arabes menacent des contrats canadiens; le gouvernement Clark cherche une sortie honorable.'],
  boat_people: ['Paroisses et familles se mobilisent pour parrainer des réfugiés d\'Indochine; Ottawa promet d\'égaler les parrainages privés.', 'Les parrainages privés dépassent les prévisions du ministère; les régions accueillent leurs premières familles.'],
  petro_can: ['La privatisation de Petro-Canada divise le cabinet Clark; les sondages montrent que les Canadiens tiennent à la société d\'État.', 'Qui achètera Petro-Canada? À Ottawa, personne ne veut répondre avant le budget.'],
  mortgage_deductibility: ['Le crédit d\'impôt hypothécaire promis par les conservateurs se fait attendre, et il coûtera cher au Trésor.', 'Les propriétaires attendent leur crédit; les locataires, eux, se demandent ce qu\'ils y gagnent.'],
  oil_pricing: ['Ottawa et l\'Alberta ne s\'entendent toujours pas sur le prix du pétrole; les consommateurs de l\'Est attendent la facture.', 'Le prix du baril divise le pays : l\'Ouest veut le prix mondial, l\'Est veut se chauffer.'],
  gas_tax: ['La taxe de 18 cents le gallon irrite les automobilistes, au Québec comme ailleurs.'],
  referendum: ['À l\'approche du référendum, Ottawa cherche encore sa réponse au gouvernement Lévesque.', 'Les deux camps s\'organisent; au fédéral, on hésite sur le ton à prendre.', 'Le camp du Non attend Claude Ryan; le gouvernement Clark parle de « communauté de communautés ».'],
  inflation_rates: ['La hausse des taux d\'intérêt pèse sur les ménages et les petites entreprises, et l\'opposition réclame un plan.', 'Le taux d\'escompte atteint un sommet; le dollar canadien glisse et les hypothèques coûtent plus cher.'],
  freedom_of_information: ['Le gouvernement promet d\'ouvrir les dossiers de l\'État avec son projet de loi sur l\'accès à l\'information.'],
  unemployment: ['Plus de sept Canadiens sur cent qui cherchent du travail n\'en trouvent pas; au Québec, c\'est davantage.', 'Les mises à pied se multiplient dans les usines; les jeunes sont les plus touchés.'],
  fisheries: ['Les pêcheurs de l\'Atlantique réclament l\'attention d\'Ottawa.'],
  west_alienation: ['Le malaise de l\'Ouest grandit; le gouvernement Clark doit ménager ses appuis albertains.'],
};
export function frIssueBody(issueId, k = 0) { const a = FR_ISSUE[issueId]; return a ? pick(a, k) : null; }

/** Lead-ins for the newscast, by the size of the story. */
export function tvLeadIn(tier, fr = false, k = 0) {
  if (fr) return pick(['Bonsoir.', 'Bonsoir. En manchette ce soir :'], k);
  if (tier === 'mega') return 'Good evening.';
  return pick(['Good evening.', 'Good evening. Our top story tonight:', 'Good evening.', 'Good evening. First tonight:'], k);
}

// The riding paper's own news: a local lead with a body that matches its headline (owner review: the weekly's
// headline and its paragraph were about different things).
const LOCAL_LEADS = [
  { h: 'MP\'s office swamped with cases', b: 'The constituency office on the main street says the phones have not stopped: pensions, unemployment insurance, immigration papers and passports.' },
  { h: 'Council wants federal help for the arena roof', b: 'Town council voted this week to ask Ottawa for help with the arena roof, and to send the bill to the member\'s office first.' },
  { h: 'Fall fair draws record crowd', b: 'The fall fair drew its biggest crowd in years, and the member worked the beef barn and the pie table.', months: [8, 9, 10] },
  { h: 'Legion honours its veterans', b: 'The Legion branch honoured its veterans at a dinner this week; the member was among the guests.' },
  { h: 'Plant workers wait for word', b: 'Workers at the plant on the edge of town are still waiting to hear whether the second shift will be cut. The union has written to the member.' },
  { h: 'Churches open doors to refugee families', b: 'Two churches in town have signed up to sponsor refugee families from Indochina; volunteers are collecting winter coats.', from: '1979-06-25' },
  { h: 'Member back from Ottawa, office swamped', b: 'Back from Ottawa for the weekend, the member found a waiting room full of constituents at the riding office.' },
  { h: 'Riding office hears from the town', b: 'Letters to the riding office this week were about the price of gas, interest rates and a pothole on the county road.' },
  { h: 'Minor hockey asks for ice time', b: 'Minor hockey parents say there is not enough ice to go around this winter, and want the federal recreation grant back.', months: [10, 11, 12, 1, 2] },
  { h: 'Farmers count the cost of rates', b: 'Area farmers say the interest on their operating loans has never been higher. Some want the member to take it up in Ottawa.' },
  { h: 'Summer students find work at last', b: 'The federal summer job program has placed students at the museum, the conservation area and the hospital.', months: [6, 7, 8] },
  { h: 'Main street merchants feel the pinch', b: 'Shopkeepers on the main street say customers are counting every dollar this season.' },
  { h: 'Hospital board pleads for a new wing', b: 'The hospital board says the old wing will not pass another inspection, and has asked the member to carry its case to Ottawa.' },
  { h: 'Post office hours cut, residents fume', b: 'Residents are angry that the post office will close at noon on Saturdays. A petition is circulating at the hardware store.' },
  { h: 'Seniors ask about the pension cheque', b: 'A meeting at the seniors\' centre this week turned into a long list of questions about the old age pension, and the member took notes.' },
  { h: 'High school band off to the nationals', b: 'The high school band leaves for the national festival next month; the member has promised to write the Prime Minister about the bus fare.' },
  { h: 'Rail line\'s future in doubt', b: 'Shippers and the town council fear the branch line will be abandoned. The member says the file is on the minister\'s desk.' },
  { h: 'Mill shift cut; families worry', b: 'The mill will drop a shift after the holidays. Families on the east side are wondering how they will meet the mortgage.' },
  { h: 'Library wins a federal grant', b: 'The public library will get a federal grant for its new reading room, the member\'s office announced.' },
  { h: 'Local sailor home on leave', b: 'A local sailor is home on leave from the navy; his mother says he will be back aboard his ship by Christmas.' },
  { h: 'Snowplough budget runs dry early', b: 'The township says the snowplough budget will not last the winter, and the reeve wants the province and Ottawa to help.', months: [11, 12, 1, 2] },
  { h: 'Thanksgiving food drive tops its goal', b: 'The food bank\'s Thanksgiving drive brought in more than it hoped; the member\'s staff helped sort the tins.', months: [10] },
  { h: 'Remembrance Day crowd fills the square', b: 'Hundreds stood in the cold at the cenotaph on Sunday. The member laid a wreath on behalf of the Government of Canada.', months: [11] },
  { h: 'Christmas parade goes ahead in the snow', b: 'The Santa Claus parade went ahead on Saturday despite the snow; the member rode on the Legion float.', months: [11, 12] },
  { h: 'Small business wants help with the rates', b: 'The chamber of commerce says local shops cannot borrow at these rates, and wants the member to say so in the House.' },
  { h: 'Ferry and bridge fees under fire', b: 'Commuters say the tolls are a tax on getting to work. The member has promised to ask the department.' },
  { h: 'Unemployment office lines grow', b: 'There were lines out the door at the Canada Manpower office on Monday, staff said.' },
  { h: 'Band council seeks a meeting', b: 'The band council has asked the member for a meeting about the land claim and the new school.' },
  { h: 'Arena fundraiser beats its target', b: 'The arena fundraising committee says the barbecue and the bingo pushed it past its target.' },
  { h: 'Town fights to keep its RCMP detachment', b: 'Residents packed the town hall to oppose closing the RCMP detachment, and the member promised to raise it in Ottawa.' },
];
/** True when a headline is one of the desk's own riding leads (its body lives here). */
export function isLocalLeadHeadline(h) { return LOCAL_LEADS.some((x) => x.h === h); }
/** The paragraph that belongs to one of the desk's own riding headlines, or null. */
export function localLeadBody(h) { return LOCAL_LEADS.find((x) => x.h === h)?.b || null; }
/** The riding paper's local lead for the week: {headline, body}. */
export function localLead(week, date, avoid = []) {
  const month = Number(String(date || '').slice(5, 7)) || 6;
  const ok = LOCAL_LEADS.filter((x) => (!x.months || x.months.includes(month)) && (!x.from || String(date) >= x.from) && !avoid.includes(x.h));
  const all = ok.length ? ok : LOCAL_LEADS;
  const x = pick(all, week * 5);
  return { headline: x.h, body: x.b };
}

// ------------------------------------------------------------------------------------------------ names in running text
// An issue's name as it reads mid-sentence (player review: "the quebec referendum", "jerusalem embassy", "canada").
const ISSUE_LABEL = {
  embassy: 'the Jerusalem embassy', boat_people: 'the Indochinese refugees', petro_can: 'Petro-Canada', mortgage_deductibility: 'the mortgage interest credit',
  oil_pricing: 'the price of oil', gas_tax: 'the 18-cent excise', referendum: 'the Quebec referendum', inflation_rates: 'interest rates and inflation',
  freedom_of_information: 'freedom of information', unemployment: 'unemployment', fisheries: 'the Atlantic fishery', west_alienation: 'Western alienation',
};
/** "the Quebec referendum": an issue's name for the middle of a sentence. */
export function issueLabel(issue) {
  if (!issue) return 'this';
  const id = typeof issue === 'string' ? issue : issue.id;
  if (ISSUE_LABEL[id]) return ISSUE_LABEL[id];
  if (im(id)?.say) return im(id).say;
  return lowerLead(typeof issue === 'string' ? issue.replace(/_/g, ' ') : issue.title || id);
}
const COMMON_FIRST = new Set(['the', 'a', 'an', 'we', 'our', 'this', 'that', 'these', 'those', 'it', 'its', 'there', 'they', 'their', 'when', 'what', 'if', 'as', 'in', 'on', 'for', 'with', 'no', 'not', 'nobody', 'every', 'all', 'any', 'some', 'second', 'concurrence', 'supplementary', 'an', 'government', 'opposition', 'jobs', 'mortgage', 'oil', 'inflation', 'freedom', 'pension', 'pensions', 'sell', 'keep', 'cut', 'lower', 'higher', 'more', 'less', 'one', 'two', 'three', 'ottawa\'s']);
/** Lower-case the first letter only when the first word is an ordinary word (never "Canada", "Quebec", "Petro-Canada", "I"). */
export function lowerLead(t) {
  const s = String(t || '');
  const w = s.split(/[\s,:;]/)[0];
  return COMMON_FIRST.has(w.toLowerCase()) && !/^I$/.test(w) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}
