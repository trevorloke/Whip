// The seals of the offices that post in the game (the Bank, the Court, the Clerk, Rideau Hall, Elections, the Auditor
// General, the Library, Statistics Canada, the Uplands desk). An office posts under its embosser's mark: its letters
// pressed into the paper inside a ring, with no drawing in it (.m-emboss, ui/styles/material.css). The office is named
// in type beside it, and for a screen reader in its label. Its letters carry a printed letterhead and no seal.
import { esc } from './util.js';

/** The offices, each with its own ink (all at least 7:1 on bond) and the name the letterhead sets. */
export const SEALS = Object.freeze({
  bank: { name: 'Bank of Canada', mark: 'BC', ink: '#17522D', address: '234 Wellington Street, Ottawa' },
  court: { name: 'Supreme Court of Canada', mark: 'SC', ink: '#8F1712', address: 'Wellington Street, Ottawa' },
  clerk: { name: 'Office of the Clerk', mark: 'HC', ink: '#1D3F8F', address: 'House of Commons, Ottawa' },
  rideau: { name: 'Government House', mark: 'GH', ink: '#4A2C6B', address: '1 Sussex Drive, Ottawa' },
  elections: { name: 'Elections Canada', mark: 'EC', ink: '#1B1A17', address: '440 Coventry Road, Ottawa' },
  auditor: { name: 'Office of the Auditor General', mark: 'AG', ink: '#5A3A0C', address: '240 Sparks Street, Ottawa' },
  library: { name: 'Library of Parliament', mark: 'LP', ink: '#17522D', address: 'Parliament Hill, Ottawa' },
  statcan: { name: 'Statistics Canada', mark: 'ST', ink: '#1D3F8F', address: "Tunney's Pasture, Ottawa" },
  uplands: { name: 'Uplands information desk', mark: 'YOW', ink: '#2B3A67', address: 'Ottawa International Airport' },
});
export const SEAL_IDS = Object.freeze(Object.keys(SEALS));

// which posting office (an author's id, or its office key) takes which seal
const BY_KEY = [
  [/boc_office|^bank$/, 'bank'], [/scc_registrar|^court$/, 'court'],
  [/office_of_the_clerk|clerk_privy_council|tb_secretary|^clerk$/, 'clerk'], [/government_house|^rideau$/, 'rideau'],
  [/chief_electoral_officer|^elections$/, 'elections'], [/auditor_general|^auditor$/, 'auditor'],
  [/library_research|^library$/, 'library'], [/statcan|^statcan$/, 'statcan'],
  [/yow_desk|parl_relations|protocol_office|^uplands$|^airport$/, 'uplands'],
];
/** sealKeyOf(id) -> the seal for an office's author id (fic_office_…) or board id, or null for a person. */
export function sealKeyOf(id) {
  const s = String(id || '');
  if (!s) return null;
  for (const [re, k] of BY_KEY) if (re.test(s)) return k;
  return null;
}

/** seal(key, { size=40, title }) → html: the embossed letters of an office that has a mark, '' for anybody else. */
export function seal(key, opts = {}) {
  const S = SEALS[key];
  if (!S) return '';
  return `<span class="m-emboss" data-seal="${esc(key)}" role="img" aria-label="${esc(opts.title || `Seal: ${S.name}`)}" style="--em:${Number(opts.size) || 40}px"><b aria-hidden="true">${esc(S.mark)}</b></span>`;
}

/** letterhead(key) -> html: the office's name and address as its printed letterhead, for the head of its posts. */
export function letterhead(key, opts = {}) {
  const S = SEALS[key];
  if (!S) return '';
  return `<div class="ap-letterhead-office" data-seal="${esc(key)}"><div><b>${esc(S.name)}</b><span>${esc(opts.address || S.address)}</span></div></div>`;
}
