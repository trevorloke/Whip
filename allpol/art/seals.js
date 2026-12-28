// The seals of the offices that post in the game (the Bank, the Court, the Clerk, Rideau Hall, Elections, the Auditor
// General, the Library, Statistics Canada, the Uplands desk). A letter from an office carries a blind seal: a ring
// pressed into the paper with no ink and no drawing in it (.m-emboss, ui/styles/material.css). The office is named in
// type beside it, and for a screen reader in its label.
import { esc } from './util.js';

/** The offices, each with its own ink (all at least 7:1 on bond) and the name the letterhead sets. */
export const SEALS = Object.freeze({
  bank: { name: 'Bank of Canada', ink: '#17522D', address: '234 Wellington Street, Ottawa' },
  court: { name: 'Supreme Court of Canada', ink: '#8F1712', address: 'Wellington Street, Ottawa' },
  clerk: { name: 'Office of the Clerk', ink: '#1D3F8F', address: 'House of Commons, Ottawa' },
  rideau: { name: 'Government House', ink: '#4A2C6B', address: '1 Sussex Drive, Ottawa' },
  elections: { name: 'Elections Canada', ink: '#1B1A17', address: '440 Coventry Road, Ottawa' },
  auditor: { name: 'Office of the Auditor General', ink: '#5A3A0C', address: '240 Sparks Street, Ottawa' },
  library: { name: 'Library of Parliament', ink: '#17522D', address: 'Parliament Hill, Ottawa' },
  statcan: { name: 'Statistics Canada', ink: '#1D3F8F', address: "Tunney's Pasture, Ottawa" },
  uplands: { name: 'Uplands information desk', ink: '#2B3A67', address: 'Ottawa International Airport' },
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

/** seal(key, { size=40, title }) → html: the blind emboss of an office that has a seal, '' for anybody else. */
export function seal(key, opts = {}) {
  const S = SEALS[key];
  if (!S) return '';
  return `<span class="m-emboss" data-seal="${esc(key)}" role="img" aria-label="${esc(opts.title || `Seal: ${S.name}`)}" style="--em:${Number(opts.size) || 40}px"></span>`;
}

/** letterhead(key, { size }) -> html: the seal and the office's name set in type, for the head of its posts. */
export function letterhead(key, opts = {}) {
  const S = SEALS[key];
  if (!S) return '';
  return `<div class="ap-letterhead-office" data-seal="${esc(key)}">${seal(key, { size: opts.size || 40 })}<div><b>${esc(S.name)}</b><span>${esc(opts.address || S.address)}</span></div></div>`;
}
