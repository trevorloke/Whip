// Real 1979-era Canadian media and polling names (ARCH §4.2, §13.2). Since owner rule 27 the OUTLETS themselves are
// real (tools/content/media.mjs); this list now guards the INVENTED names only: column titles, the generic local
// fallbacks and the fictional pollster names may not equal or contain one of these (case- and accent-insensitive).
// The list is from general knowledge of the period and is deliberately broad; it is a blocklist, not a claim
// that every title was publishing in 1979. Add to it freely.

export const REAL_NEWSPAPERS = [
  // national and Ontario
  'The Globe and Mail', 'Globe and Mail', 'Toronto Star', 'The Toronto Star', 'Toronto Sun', 'The Toronto Sun', 'Financial Post',
  'Financial Times of Canada', 'Ottawa Citizen', 'The Citizen', 'Ottawa Journal', 'The Journal', 'Le Droit', 'Hamilton Spectator', 'The Spectator',
  'London Free Press', 'Windsor Star', 'Kitchener-Waterloo Record', 'The Record', 'Kingston Whig-Standard', 'Whig-Standard',
  'Peterborough Examiner', 'The Examiner', 'Sudbury Star', 'Sault Star', 'North Bay Nugget', 'The Nugget', 'Brantford Expositor', 'The Expositor',
  'St. Catharines Standard', 'The Standard', 'Guelph Mercury', 'Oshawa Times', 'Belleville Intelligencer', 'The Intelligencer', 'Barrie Examiner',
  'Chronicle-Journal', 'Thunder Bay Chronicle', 'Timmins Daily Press', 'Cornwall Standard-Freeholder', 'Brockville Recorder',
  'Owen Sound Sun Times', 'Sarnia Observer', 'The Observer', 'Stratford Beacon Herald', 'Beacon Herald', 'Niagara Falls Review', 'Welland Tribune',
  // Quebec
  'La Presse', 'Le Devoir', 'Le Journal de Montréal', 'Journal de Montréal', 'Le Journal de Québec', 'Journal de Québec', 'Le Soleil',
  'Montreal Gazette', 'The Gazette', 'Montreal Star', 'The Montreal Star', 'Le Nouvelliste', 'La Tribune', 'La Voix de l\'Est', 'Le Quotidien',
  'Le Progrès-Dimanche', 'Dimanche-Matin', 'Sherbrooke Record', 'Quebec Chronicle-Telegraph', 'Chronicle-Telegraph', 'Montréal-Matin', 'Le Jour',
  'Allô Police', 'Photo-Police', 'Le Lundi', 'L\'actualité', 'Le Réveil',
  // Atlantic
  'Chronicle-Herald', 'The Chronicle Herald', 'Mail-Star', 'The Mail-Star', 'Halifax Herald', 'Cape Breton Post', 'Telegraph-Journal',
  'Evening Times-Globe', 'Times-Globe', 'Daily Gleaner', 'The Gleaner', 'Moncton Times', 'Times-Transcript', 'L\'Évangéline', 'L\'Acadie Nouvelle',
  'Evening Telegram', 'The Telegram', 'Daily News', 'Western Star', 'The Guardian', 'Charlottetown Guardian', 'Journal-Pioneer', 'Truro Daily News',
  'New Glasgow Evening News', 'Amherst Daily News',
  // West and North
  'Winnipeg Free Press', 'Free Press', 'Winnipeg Tribune', 'The Tribune', 'Brandon Sun', 'Regina Leader-Post', 'Leader-Post',
  'Saskatoon StarPhoenix', 'Star-Phoenix', 'StarPhoenix', 'Prince Albert Daily Herald', 'Moose Jaw Times-Herald', 'Calgary Herald',
  'Calgary Albertan', 'The Albertan', 'Calgary Sun', 'Edmonton Journal', 'Edmonton Sun', 'Lethbridge Herald', 'Medicine Hat News',
  'Red Deer Advocate', 'Vancouver Sun', 'The Province', 'Victoria Times', 'Daily Colonist', 'Times-Colonist', 'Times Colonist',
  'Kamloops Daily News', 'Nanaimo Daily Free Press', 'Prince George Citizen', 'Whitehorse Star', 'News/North', 'Yellowknifer',
  'Western Producer', 'Alberta Report', 'Western Report',
  // magazines, wires, newsletters
  'Maclean\'s', 'Saturday Night', 'Canadian Forum', 'This Magazine', 'Chatelaine', 'Weekend Magazine', 'The Canadian', 'Reader\'s Digest',
  'Time', 'Newsweek', 'The Last Post', 'Canadian Business', 'Canadian Press', 'The Canadian Press', 'Broadcast News', 'United Press Canada',
  'Southam News', 'FP News Service', 'Presse canadienne', 'Associated Press', 'Reuters', 'Hill Times', 'The Hill Times', 'Parliamentary Names and Numbers',
  'Canadian Labour', 'Le Travail', 'Our Times', 'Toronto Life', 'Quill & Quire', 'Ottawa Magazine',
];

export const REAL_NETWORKS = [
  'CBC', 'Radio-Canada', 'Société Radio-Canada', 'SRC', 'CTV', 'Global', 'Global Television', 'TVA', 'Télé-Métropole', 'TQS', 'Radio-Québec',
  'TVOntario', 'TVO', 'Citytv', 'CHUM', 'CITY-TV', 'Knowledge Network', 'ACCESS', 'Newsworld', 'The National', 'The Journal', 'Le Téléjournal',
  'Téléjournal', 'CTV National News', 'W5', 'The Fifth Estate', 'the fifth estate', 'Question Period', 'This Hour Has Seven Days', 'As It Happens',
  'Morningside', 'Cross Country Checkup', 'Sunday Morning', 'Front Page Challenge', 'Canada AM', 'Market Place', 'Marketplace', 'Le Point',
  'Le Point de mire', 'Format 60', 'Les Affaires publiques', 'NTV', 'CJOH', 'CFTO', 'CKVU', 'CHAN', 'BCTV', 'CFRN', 'CFCN', 'CKCK', 'CKY', 'CJAY',
  'CHCH', 'CKCO', 'CFPL', 'CHEK', 'MITV', 'ATV', 'CFTM', 'CFCF', 'CKMI', 'CHLT', 'CKSH', 'CJBR', 'CHSJ', 'CKCW', 'CJON', 'CBNT',
];

// Prominent AM/FM call signs of the period. The radio name pattern uses no call letters at all; this list guards
// against any authored station name that does.
export const REAL_CALL_SIGNS = [
  'CFRB', 'CHUM', 'CKEY', 'CKFH', 'CFTR', 'CHFI', 'CJBC', 'CBL', 'CFRA', 'CKOY', 'CFGO', 'CKBY', 'CJAD', 'CKGM', 'CFCF', 'CKAC', 'CJMS', 'CKVL',
  'CHRC', 'CJRP', 'CHNS', 'CJCH', 'CHFX', 'CJCB', 'CFNB', 'CFBC', 'CKCW', 'VOCM', 'CJON', 'CFCY', 'CJOB', 'CKY', 'CKRC', 'CJME', 'CKRM', 'CKCK',
  'CFQC', 'CKOM', 'CKBI', 'CFCN', 'CFAC', 'CHQR', 'CKXL', 'CFRN', 'CHED', 'CJCA', 'CKNW', 'CJOR', 'CKWX', 'CFUN', 'CHQM', 'CJVI', 'CKDA',
  'CKLW', 'CKPC', 'CHML', 'CKOC', 'CKTB', 'CKLB', 'CHOK', 'CFPL', 'CJBK', 'CKPR', 'CKSO', 'CHNO', 'CKGB', 'CHEX', 'CKWS', 'CFJR', 'CJET',
];

// Polling and research firm brands (the in-game rendered pollster must not use one of these unless
// settings.realPollsters is on; pollsters.json carries the real names in `name` on purpose and is exempt).
export const REAL_POLLSTERS = [
  'Gallup', 'Canadian Institute of Public Opinion', 'CIPO', 'CROP', 'SORECOM', 'IQOP', 'Institut québécois d\'opinion publique', 'Environics',
  'Angus Reid', 'Decima', 'Goldfarb', 'Complan', 'Carleton', 'Canadian Facts', 'Thompson Lightstone', 'Contemporary Research Centre', 'Gregg',
  'Insight Canada', 'Ekos', 'Léger', 'Compas', 'Pollara', 'Nanos', 'Ipsos', 'Abacus', 'Harris', 'Roper', 'Yankelovich',
];

export const ALL_REAL = [...REAL_NEWSPAPERS, ...REAL_NETWORKS, ...REAL_CALL_SIGNS, ...REAL_POLLSTERS];

const fold = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/^(the|le|la|les|l')\s*/, '').trim();
const words = (s) => fold(s).split(/[^a-z0-9']+/).filter(Boolean);

/**
 * Does `name` equal a real name, or contain a multi-word real name, or contain a real call sign/acronym as a word?
 * Single generic words that real papers share ("Journal", "Standard", "Herald") only match on equality.
 * @returns {string|null} the real name hit
 */
export function realHit(name, list = ALL_REAL) {
  const f = fold(name);
  const ws = new Set(words(name));
  for (const r of list) {
    const fr = fold(r);
    if (!fr) continue;
    if (f === fr) return r;
    const rw = words(r);
    if (rw.length >= 2 && f.includes(fr)) return r;
    if (rw.length === 1 && /^[A-Z0-9-]{3,}$/.test(r) && ws.has(fr)) return r;   // call signs and acronyms as whole words
  }
  return null;
}
