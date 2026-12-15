// The head of a board page (print look, picture plumbing item 6): a kicker with the street address, the board's
// nameplate, one live line, then the board's banner (a picture slot: its drawn cut until a picture lands; 3:1 on a
// wide screen, 2:1 on a phone). The slot ids are listed here so tools/art/import.mjs check can find them.
import { esc, plate } from '../../art/index.js';

/** Board id → picture slot (manifest id). Boards not listed take their category's slot. */
export const BOARD_PLATES = {
  clerk: 'inst-library', library: 'inst-library', archives: 'inst-library', senate: 'place-senate', division: 'event-division-lobby',
  bank: 'inst-bank', court: 'inst-court', airport: 'inst-uplands', foreign: 'inst-uplands', rideau: 'inst-rideau-hall', elections: 'inst-elections',
  byelections: 'inst-elections', pressclub: 'inst-press-club', fmc: 'inst-conference-centre', provinces: 'inst-conference-centre', auditor: 'place-wellington',
  newsstand: 'place-sparks-street', riding: 'room-constituency-office', cities: 'region-toronto', convention: 'event-convention-hall', conventions: 'event-convention-hall',
  legislature: 'room-legislature', council: 'room-council-chamber', unionhall: 'room-union-hall', clc: 'room-union-hall', boardroom: 'room-boardroom', bcni: 'room-boardroom',
  warroom: 'room-backroom', natoffice: 'room-backroom', hq: 'room-backroom', lobbies: 'place-backroom-booth', firm: 'place-backroom-booth', venues: 'inst-press-club',
  broadcast: 'place-hot-room', gm_ask: 'place-hot-room', gm_suggest: 'place-hot-room', corner: 'place-centre-block',
  commons: 'place-commons', qp: 'place-commons', so43: 'place-commons', business: 'place-commons', bills: 'place-commons', committees: 'place-commons', hansard: 'place-commons',
  caucus: 'place-caucus-door', regional_caucus: 'place-caucus-door', caucus_committees: 'place-caucus-door', whip: 'place-caucus-door',
  pmo: 'place-langevin', treasury: 'place-langevin', cabinet: 'place-langevin', department: 'place-langevin', ministries: 'place-langevin',
};
/** Category id → picture slot. */
export const CAT_PLATES = {
  hill: 'place-centre-block', parliament: 'place-commons', party: 'place-caucus-door', independents: 'place-centre-block', government: 'place-langevin',
  institutions: 'place-wellington', media: 'place-hot-room', country: 'region-prairie', world: 'inst-uplands', backrooms: 'place-backroom-booth', ottawa: 'place-sparks-street',
};
// the party rooms are shown as a duotone in the party's light tint
const DUO = new Set(['place-caucus-door', 'event-convention-hall']);
export const PARTY_TINT = { PC: '#9DB7DE', LIB: '#E8A59C', NDP: '#E5C777', SC: '#A9C9B0' };
/** Where each board is, as a kicker over its name (the category's district when a board has no address of its own). */
const ADDRESS = {
  committees: 'West Block, Parliament Hill', pmo: 'Langevin Block, Wellington Street', cabinet: 'Centre Block, Parliament Hill', bank: '234 Wellington Street',
  court: '301 Wellington Street', rideau: '1 Sussex Drive', foreign: '125 Sussex Drive', airport: 'Uplands, south of the city', newsstand: 'The Sparks Street Mall',
  venues: 'Rideau Street and Metcalfe Street', gossip: 'Centre Block, the Press Gallery', releases: 'Centre Block, the Press Gallery', scrums: 'Centre Block, outside the Chamber',
  ministries: 'Tunney\'s Pasture', fmc: 'The Government Conference Centre, Rideau Street',
};
const CAT_ADDRESS = { hill: 'Centre Block, Parliament Hill', parliament: 'Centre Block, Parliament Hill', party: 'Centre Block, Parliament Hill', independents: 'Centre Block, Parliament Hill', government: 'Wellington Street', institutions: 'Wellington Street and Sussex Drive', media: 'Centre Block, the Press Gallery', country: 'From sea to sea', world: 'Abroad', backrooms: 'Behind the curtains', ottawa: 'Sparks Street after six' };

export const boardPlateId = (id, cat) => BOARD_PLATES[id] || CAT_PLATES[cat] || 'place-centre-block';
export const boardAddress = (id, cat, hqName) => (id === 'hq' && hqName && /\d/.test(hqName) ? hqName : ADDRESS[id] || CAT_ADDRESS[cat] || 'Ottawa');

/**
 * boardHead({ id, cat, name, desc, live, party, hqName, picture }) → html: kicker, nameplate, the label, one live line
 * and the banner. live is a short html string the caller builds (escaped there). picture: {id, live} replaces the
 * board's banner slot (the riding board shows the player's own riding as a place).
 */
export function boardHead(v) {
  const pid = v.picture?.id || boardPlateId(v.id, v.cat);
  const duo = DUO.has(pid) && PARTY_TINT[v.party];
  const banner = plate(pid, { ratio: '4:1', className: 'pr-board-banner', eager: true, sizes: '(max-width: 760px) 100vw, 800px', ...(v.picture?.live ? { live: v.picture.live } : {}), ...(v.picture?.cut ? { cut: v.picture.cut } : {}), ...(duo ? { treatment: 'duotone', party: PARTY_TINT[v.party] } : {}) });
  return `<header class="pr-boardhead"><p class="pr-kicker">${esc(boardAddress(v.id, v.cat, v.name))}</p>${v.seal ? `<div class="pr-boardhead-title">${v.seal}<h1 class="pr-boardhead-name">${esc(v.name || '')}</h1></div>` : `<h1 class="pr-boardhead-name">${esc(v.name || '')}</h1>`}${v.desc ? `<p class="pr-boardhead-desc">${esc(v.desc)}</p>` : ''}${v.live ? `<p class="pr-boardhead-live">${v.live}</p>` : ''}${banner}</header>`;
}
