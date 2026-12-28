// The numbers of the count in the House (GAME-DIRECTION.md B5 and Appendix 1; design/rules/count SPEC). G4 ports the
// tested table here, and every number of it changes only here, with a measurement.
export const HOUSE_COUNT = Object.freeze({
  notice: { three: [5, 75], confidence: 90 },   // three lines: the forecast stands between these, or a confidence vote under 90
  own: ['side', 'away', 'against'],
});
/** How many lines the whip draws under a vote, from the forecast in 100. */
export const linesFor = (forecast, confidence = false) => ((forecast >= 5 && forecast <= 75) || (confidence && forecast < 90) ? 3 : forecast > 75 ? 2 : 1);
