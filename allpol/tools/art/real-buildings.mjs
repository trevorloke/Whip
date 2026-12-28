// Real, recognisable buildings and landmarks: a picture of one is only ever a real photograph (design/STYLE-2.md,
// "Never"), so none is named or described in a picture prompt. Two lists: names, and the words a description of one
// needs. Plain words that fit any town (a church, a town hall, a barn) are not here. Used by the server's prompt test
// (functions-test/art-prompts.test.mjs), by tests/art/prompts.test.js and by generate.mjs, which refuses a prompt that
// matches. Pure module, no imports. Add to it freely.

/** Names of buildings, rooms, streets and landmarks. */
export const REAL_BUILDINGS = [
  // Ottawa and the capital's institutions
  /\bparliament(s|ary)?\b/i, /\bcent(re|er) block\b/i, /\b(east|west) block\b/i, /\bpeace tower\b/i, /\b[Tt]he Hill\b/, /\bvictoria tower\b/i, /\bconfederation (hall|building|square)\b/i,
  /\bhouse of commons\b/i, /\bcommons\b/i, /\bsenate\b/i, /\bupper[- ]house\b/i, /\bsupreme court\b/i, /\bbank of canada\b/i, /\bcentral bank\b/i, /\brideau\b/i, /\bvice-?regal\b/i, /\bgovernor/i,
  /\blangevin\b/i, /\bwellington street\b/i, /\bsparks street\b/i, /\bsussex\b/i, /\buplands\b/i, /\bunion station\b/i, /\bch[aâ]teau\b/i, /\bnational (gallery|arts centre|library|press)\b/i, /\bwar memorial\b/i,
  // the rest of Canada
  /\blegislature\b/i, /\blegislative\b/i, /\bnational assembly\b/i, /\bcn tower\b/i, /\bqueen'?s park\b/i, /\bcasa loma\b/i, /\bnotre[- ]dame\b/i, /\boratory\b/i, /\bolympic stadium\b/i, /\bhabitat\b/i,
  /\bcalgary tower\b/i, /\bsaddledome\b/i, /\bmaple leaf gardens\b/i, /\bthe forum\b/i, /\bcitadel\b/i, /\bsignal hill\b/i, /\bcabot tower\b/i, /\blions gate\b/i, /\bempress hotel\b/i, /\bbanff springs\b/i,
  // abroad
  /\bcapitol\b/i, /\bwhite house\b/i, /\bpentagon\b/i, /\bempire state\b/i, /\bstatue of liberty\b/i, /\btwin towers\b/i, /\bworld trade\b/i, /\bunited nations\b/i, /\bspace needle\b/i, /\bgolden gate\b/i,
  /\bbig ben\b/i, /\bwestminster\b/i, /\bbuckingham\b/i, /\bdowning street\b/i, /\btower bridge\b/i, /\bst\.? paul'?s\b/i, /\beiffel\b/i, /\blouvre\b/i, /\belys[eé]e\b/i, /\barc de triomphe\b/i, /\bversailles\b/i,
  /\bcolosseum\b/i, /\bvatican\b/i, /\bst\.? peter'?s\b/i, /\bst\.? mark'?s\b/i, /\brialto\b/i, /\bbrandenburg\b/i, /\breichstag\b/i, /\bberlin wall\b/i, /\bkremlin\b/i, /\bsch[oö]nbrunn\b/i, /\bbinnenhof\b/i,
  /\btiananmen\b/i, /\bforbidden city\b/i, /\btokyo tower\b/i, /\bopera house\b/i, /\bpyramids?\b/i, /\btaj mahal\b/i,
];

/** Words that describe one without its name. */
export const LANDMARK_WORDS = [
  /\bgothic\b/i, /\bneo-?classical\b/i, /\bart deco\b/i, /\bbyzantine\b/i, /\bmoorish\b/i, /\bmedieval\b/i, /\bdomes?\b/i, /\bdomed\b/i, /\bcupola\b/i, /\brotunda\b/i, /\bclock[- ]?tower/i, /\bbell[- ]?tower/i,
  /\b(central|lattice|broadcasting|telecommunications|observation|gate|iron) tower\b/i, /\bneedle\b/i, /\bobelisk\b/i, /\bspires?\b/i, /\bcathedral\b/i, /\bbasilica\b/i, /\babbey\b/i, /\bpalaces?\b/i,
  /\bcastle\b/i, /\bfortress\b/i, /\bpavilion\b/i, /\bcolosseum\b/i, /\bamphitheat/i, /\bruined arena\b/i, /\btemple\b/i, /\bmosque\b/i, /\bmonuments?\b/i, /\bmemorial\b/i, /\bstatues?\b/i, /\bguildhalls?\b/i,
  /\blandmarks?\b/i, /\bcourthouse\b/i, /\bcopper roofs?\b/i, /\bdebating chamber\b/i, /\b(green|red) benches\b/i, /\bthrones?\b/i, /\bspeaker'?s\b/i, /\bcanopied chair\b/i, /\bstate house\b/i, /\bcity hall\b/i,
];

/** The first real building a text names or describes, or null. */
export function buildingHit(text) {
  for (const re of [...REAL_BUILDINGS, ...LANDMARK_WORDS]) { const m = re.exec(String(text)); if (m) return m[0]; }
  return null;
}
