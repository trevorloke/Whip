// What each question before the House touches: which of the engine's six ideology axes it is about, and which ridings
// gain or lose if the government's measure passes. Data only. In the game this would sit in data/count-issues.json.
// `axes`: weights on the engine's axes (econ, fed, quebec, energy, social, continental).
// `rides`: [test, points, reason]. Points are for the GOVERNMENT'S measure passing: + good for the riding, - bad.
// A test is a list of words; all must hold. Words: a region, a province code, rural/urban/suburban, francophone.
export const ISSUES = {
  oil_pricing: { axes: { energy: 1, fed: 0.4 }, rides: [[['AB'], 14, 'oil'], [['ON'], -12, 'the price at the pump'], [['Atlantic'], -10, 'heating oil'], [['QC', 'rural'], -8, 'heating oil']] },
  petro_can: { axes: { energy: 1, econ: 0.5 }, rides: [[['AB', 'urban'], 8, 'the oil offices'], [['Atlantic'], -8, 'offshore work'], [['ON', 'urban'], -5, 'a national oil company']] },
  mortgage_deductibility: { axes: { econ: 1 }, rides: [[['suburban'], 13, 'new mortgages'], [['QC', 'urban'], -9, 'a riding of tenants'], [['rural'], -4, 'few mortgages']] },
  gas_tax: { axes: { energy: 0.6, econ: 0.6 }, rides: [[['rural'], -15, 'long drives and farm fuel'], [['suburban'], -8, 'commuters'], [['AB'], 6, 'oil']] },
  referendum: { axes: { quebec: 1, fed: 0.6 }, rides: [[['QC'], 10, 'money for Quebec'], [['Prairies'], -7, 'who pays'], [['Atlantic'], 9, 'equalization']] },
  constitution: { axes: { quebec: 1, fed: 0.8 }, rides: [[['QC'], -9, 'Quebec was not asked'], [['Prairies'], -8, 'control of resources'], [['ON', 'urban'], 5, 'the Charter']] },
  freedom_of_information: { axes: { social: 0.5 }, rides: [[['urban'], 4, 'the newspapers want it']] },
  unemployment: { axes: { econ: 1 }, rides: [[['Atlantic'], -15, 'seasonal work'], [['QC', 'rural'], -11, 'seasonal work'], [['AB'], 6, 'labour is short'], [['ON', 'suburban'], 5, 'employers']] },
  recession: { axes: { econ: 1 }, rides: [[['Atlantic'], 12, 'jobs'], [['ON', 'urban'], 10, 'the plants are closing'], [['QC', 'urban'], 9, 'jobs'], [['AB'], -5, 'the bill']] },
  fisheries: { axes: { econ: 0.5, fed: 0.4 }, rides: [[['Atlantic', 'rural'], 15, 'the boats'], [['BC', 'rural'], 9, 'the boats'], [['Prairies'], -3, 'the cost']] },
  boat_people: { axes: { social: 1 }, rides: [[['urban'], 6, 'sponsors in the churches'], [['QC', 'rural'], -7, 'our own unemployed first'], [['ON', 'rural'], -4, 'letters against']] },
  auto_industry: { axes: { econ: 0.8, continental: 0.6 }, rides: [[['ON', 'urban'], 14, 'the assembly lines'], [['ON', 'suburban'], 11, 'the parts plants'], [['BC'], -6, 'the bill'], [['Prairies'], -7, 'the bill']] },
  acid_rain: { axes: { econ: 0.4, continental: 0.8 }, rides: [[['ON', 'rural'], 12, 'the lakes'], [['QC', 'rural'], 9, 'the maples'], [['AB'], -8, 'the plants'], [['NS'], -5, 'coal']] },
  energy_security: { axes: { energy: 1, fed: 0.6 }, rides: [[['AB'], -15, 'control of oil'], [['SK'], -9, 'control of oil'], [['ON'], 9, 'the price at the pump'], [['Atlantic'], 8, 'the offshore']] },
  farm_debt: { axes: { econ: 0.8 }, rides: [[['Prairies', 'rural'], 15, 'farm loans'], [['ON', 'rural'], 11, 'farm loans'], [['QC', 'rural'], 9, 'dairy loans'], [['urban'], -4, 'the cost']] },
  crow_rate: { axes: { econ: 0.8, fed: 0.4 }, rides: [[['SK', 'rural'], -15, 'the cost of moving grain'], [['MB', 'rural'], -12, 'the cost of moving grain'], [['AB', 'rural'], -8, 'the cost of moving grain'], [['BC', 'urban'], 9, 'the port'], [['QC', 'rural'], -7, 'feed prices']] },
  wage_restraint: { axes: { econ: 1 }, rides: [[['ON', 'urban'], -9, 'public servants'], [['QC', 'urban'], -8, 'public servants'], [['suburban'], 5, 'taxpayers']] },
  pensions: { axes: { econ: 0.7, social: 0.4 }, rides: [[['Atlantic'], 9, 'old-age cheques'], [['rural'], 6, 'old-age cheques'], [['BC'], 6, 'retired people']] },
  medicare: { axes: { econ: 0.9, social: 0.3 }, rides: [[['Atlantic'], 7, 'hospitals'], [['ON'], -5, 'the doctors'], [['AB'], -7, 'user fees'], [['urban'], 5, 'hospitals']] },
  inflation_rates: { axes: { econ: 0.8 }, rides: [[['suburban'], -10, 'mortgage rates'], [['rural'], -8, 'farm loans']] },
  deficit: { axes: { econ: 1 }, rides: [[['Atlantic'], -8, 'what would be cut'], [['suburban'], 5, 'taxpayers']] },
  west_alienation: { axes: { fed: 1, energy: 0.6 }, rides: [[['Prairies'], -9, 'the West is not heard'], [['BC'], -6, 'the West is not heard']] },
  embassy: { axes: { social: 0.6 }, rides: [[['ON', 'urban'], -5, 'cancelled contracts']] },
  // the bills every session carries
  borrowing: { axes: { econ: 1 }, rides: [[['Atlantic'], 6, 'works in the riding'], [['suburban'], -5, 'the debt']] },
  income_tax: { axes: { econ: 1 }, rides: [[['suburban'], 7, 'taxpayers'], [['Atlantic'], -6, 'who gains'], [['urban'], -4, 'who gains']] },
  statute_law: { axes: { social: 0.2 }, rides: [] },
  criminal_law: { axes: { social: 1 }, rides: [[['rural'], 6, 'law and order'], [['urban'], -5, 'the legal clinics']] },
  labour_code: { axes: { econ: 1 }, rides: [[['ON', 'urban'], 8, 'the locals'], [['BC', 'rural'], 7, 'the locals'], [['AB'], -7, 'employers']] },
  customs: { axes: { continental: 1, econ: 0.4 }, rides: [[['QC', 'urban'], 9, 'clothing and shoes'], [['Prairies', 'rural'], -8, 'the price of machinery']] },
  housing: { axes: { econ: 0.7 }, rides: [[['urban'], 8, 'rents'], [['rural'], -3, 'the cost']] },
  shipping: { axes: { econ: 0.3 }, rides: [[['Atlantic'], 7, 'the coast'], [['BC'], 7, 'the coast']] },
  small_business: { axes: { econ: 0.4 }, rides: [[['rural'], 6, 'main street'], [['suburban'], 5, 'main street']] },
  bank_act: { axes: { econ: 0.6, continental: 0.7 }, rides: [[['QC', 'rural'], -5, 'the caisses'], [['ON', 'urban'], 4, 'the banks']] },
  pension_plan: { axes: { econ: 0.8 }, rides: [[['QC'], -5, 'the Quebec plan'], [['Atlantic'], 6, 'old-age cheques']] },
  elections_act: { axes: { social: 0.2 }, rides: [] },
  budget: { axes: { econ: 1, energy: 0.4 }, rides: [[['rural'], -9, 'the fuel tax'], [['Atlantic'], -8, 'who pays'], [['suburban'], 5, 'the credits']] },
  supply: { axes: { econ: 0.4 }, rides: [[['Atlantic'], 5, 'works in the riding']] },
  throne: { axes: { econ: 0.5, fed: 0.4 }, rides: [] },
  motion: { axes: { econ: 0.5, fed: 0.4 }, rides: [] },
};
export const issueKeyOf = (v) => {
  if (v.issue && ISSUES[v.issue]) return v.issue;
  const k = String(v.key || '').replace(/^issue-/, '').replace(/-\d{4}(-\d+)?$/, '');
  if (ISSUES[k]) return k;
  if (v.kind && ISSUES[v.kind]) return v.kind;
  return 'motion';
};
const REGION = { Atlantic: 1, Quebec: 1, Ontario: 1, Prairies: 1, BC: 1, North: 1 };
export function rideStake(issue, riding) {
  const def = ISSUES[issue];
  let best = null;
  for (const [test, n, why] of def?.rides || []) {
    const ok = test.every((w) => (REGION[w] ? riding.region === w : ['rural', 'urban', 'suburban'].includes(w) ? riding.setting === w : w === 'francophone' ? riding.language === w : riding.prov === w));
    if (ok && (!best || Math.abs(n) > Math.abs(best.n) || test.length > best.len)) best = { n, why, len: test.length };
  }
  return best || { n: 0, why: null };
}
