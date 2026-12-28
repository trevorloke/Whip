// The Newsstand's whole papers (FORUM-UX §4: "meat on the bones"). The engine assembles each week's front pages
// (Feed.pages); this module turns each into a full issue with sections, full articles, an editorial, columns,
// letters, the cartoon and the poll box. Text is built from the week's facts only: the engine's leads, the
// anchors' documented outcomes (firm or fairly sure), the fact pack (firm items only), the party lines on the live
// issues, and the player's own words. Presentation only; every number shown comes from the engine.
import { st, W, rng, who, extra, isoOf } from '../core.js';
import { firstSentenceOf, skipAddress, lettersCopy, isoLongDate, quotesOf, govParty } from '../bridge.js';
import { stripLead } from '../../engine/util.js';
import { partyNames, partyLeaders } from '../kit/board.js';
import { SCENES } from '../../art/cartoons.js';
import { liveIssues, partyLine, firstSentence, ministerOnIssue, leaders, officers, callers, issueLabel, lowerLead } from '../forum/chatter.js';

const outletData = (id) => (W()?.outlets || []).find((o) => o.id === id) || null;
const voicesFor = (id) => (W()?.voices || []).filter((v) => v.outlet === id);
const factsAbout = (topics) => (W()?.factpack || []).filter((f) => f.conf === 'firm' && (f.topics || []).some((t) => topics.includes(t)));
// A fact that names a date later than the paper's ("budget of 11 December 1979" in a June paper) is not printed yet.
const MONTHS = { January: '01', February: '02', March: '03', April: '04', May: '05', June: '06', July: '07', August: '08', September: '09', October: '10', November: '11', December: '12' };
function factAfter(f, date) {
  const d = String(date || '');
  if (f.date && String(f.date) > d) return true;
  for (const m of String(f.text || '').matchAll(/\b(\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December) (19\d\d)\b/g)) {
    if (`${m[3]}-${MONTHS[m[2]]}-${m[1].padStart(2, '0')}` > d) return true;
  }
  for (const m of String(f.text || '').matchAll(/\b(19[89]\d)\b/g)) if (`${m[1]}-01-01` > d) return true;
  return false;
}
const ISSUE_TOPICS = { embassy: ['foreign', 'government'], boat_people: ['immigration', 'refugees'], petro_can: ['energy'], oil_pricing: ['energy'], gas_tax: ['budget', 'energy'], mortgage_deductibility: ['budget', 'housing'], referendum: ['quebec', 'constitution'], inflation_rates: ['economy'], unemployment: ['economy'], fisheries: ['fisheries'], west_alienation: ['west', 'energy'], freedom_of_information: ['government'] };

// French titles for the live issues (the data's titles are English) so a French paper never prints English.
const ISSUE_FR = { embassy: "L'ambassade à Jérusalem", boat_people: 'Les réfugiés de la mer', petro_can: 'Petro-Canada', mortgage_deductibility: 'La déduction des intérêts hypothécaires', oil_pricing: 'Le prix du pétrole', gas_tax: "La taxe sur l'essence", referendum: 'Le référendum', inflation_rates: "L'inflation et les taux", freedom_of_information: "L'accès à l'information", unemployment: 'Le chômage', fisheries: 'Les pêches', west_alienation: "Le malaise de l'Ouest" };
const titleOf = (issue, fr) => (fr ? ISSUE_FR[issue?.id] || 'Ottawa' : issue?.title || '');
/** All the issues for a published week: one per front page. */
export function issuesFor(week) {
  const s = st();
  const feed = s?.press?.feed?.[week];
  if (!feed || feed.pruned || !feed.pages) return [];
  const x = extraFor(week);
  const taken = new Set([feed.cartoon?.sceneId].filter(Boolean));
  return feed.pages.map((fp, i) => { const iss = buildIssue(fp, feed, week, i); iss.cartoon = cartoonFor(feed, fp.outlet || {}, week, taken); if (x && fp.outlet?.mastheadStyle !== 'monthly_magazine') iss.extra = x; return iss; });
}
/**
 * Each paper's own cartoon (one per outlet per turn): the cartoonist's paper prints the week's cartoon; every other
 * daily and weekly draws the same newsmakers in a different scene, captioned from the scene's own lines. A magazine
 * prints none.
 */
export function cartoonFor(feed, o, week, taken = new Set()) {
  const base = feed?.cartoon;
  if (!base) return null;
  if (o.id === feed.cartoonOutletId) return base;
  if (o.mastheadStyle === 'monthly_magazine' || o.kind === 'tv' || o.kind === 'radio' || o.kind === 'wire') return null;
  const n = Math.max(1, (base.cast || []).filter((c) => c?.who).length);
  const pool = SCENES.filter((sc) => sc.castSlots <= n && !taken.has(sc.id));
  const scene = rng('cartoon', week, o.id || '').pick(pool.length ? pool : SCENES.filter((sc) => sc.castSlots <= n));
  if (!scene) return null;
  taken.add(scene.id);
  const label = (base.cast || []).map((c) => c?.label).find(Boolean) || '';
  const cast = (base.cast || []).filter((c) => c?.who).slice(0, scene.castSlots).map((c) => ({ who: c.who, label: null }));
  const sat = st()?.settings?.content?.satire || 'sharp';
  const lines = W()?.cartoonCaptions?.[scene.id] || {};
  const tpl = lines[sat] || lines.sharp || lines.dry || '{cast0} has a week of it.';
  const caption = tpl.replace(/\{cast0\}/g, cast[0]?.who?.name || 'The minister').replace(/\{cast1\}/g, cast[1]?.who?.name || 'the opposition').replace(/\{label\}/g, label ? label.toLowerCase() : 'the file');
  return { sceneId: scene.id, cast, labels: Object.fromEntries((scene.labelSlots || []).map((l) => [l, label])), props: Object.fromEntries((scene.propSlots || []).map((p) => [p, p])), caption, outletName: o.name || '', signature: null };
}
/**
 * The Extra's figures when this turn's papers carry a general election result (an election held after the last
 * published week and no later than this one): seats, the change, the leaders, every riding's winner.
 */
export function extraFor(week) {
  const s = st();
  const prior = Object.keys(s?.press?.feed || {}).map(Number).filter((w) => w < week);
  const after = prior.length ? Math.max(...prior) : -Infinity;
  const els = s?.elections || [];
  let idx = -1;
  for (let i = els.length - 1; i >= 0; i--) if (els[i]?.kind === 'general' && els[i].week > after && els[i].week <= week) { idx = i; break; }
  if (idx < 0) return null;
  const e = els[idx];
  const seats = { ...(e.seats || {}) };
  const total = Object.values(seats).reduce((a, b) => a + (+b || 0), 0) || 282;
  const byId = W()?.ridingById || {};
  const ridings = Object.entries(e.ridings || {}).map(([id, r]) => ({ id, name: byId[id]?.name || id, prov: byId[id]?.prov || '', party: (Array.isArray(r) ? r[0] : r?.party) || 'OTH' })).filter((r) => r.prov);
  return {
    seats, prevSeats: e.prevSeats || null, total, majority: Math.floor(total / 2) + 1, isMajority: Boolean(e.majority), government: e.government || null,
    leaders: partyLeaders(), names: partyNames(Object.keys({ ...seats, ...(e.prevSeats || {}) })), ridings, mine: e.mine?.id || null,
    href: `#results/${idx}`, ridingHref: (id) => `#results/${idx}/${id}`, electionWeek: e.week,
  };
}
export function issueFor(week, outletId) { return issuesFor(week).find((x) => x.outlet?.id === outletId) || null; }

/** A French paper's dateline in English letters (MONTRÉAL → MONTREAL): the game prints English only. */
const enCity = (c) => String(c || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function buildIssue(fp, feed, week, idx) {
  const o = fp.outlet || {};
  const od = outletData(o.id) || {};
  const r = rng('issue', week, o.id);
  const fr = false; // English only (owner feedback 7 Dec): French papers appear translated; mastheads and names stay French
  const weekly = o.kind === 'weekly';
  const issues = liveIssues(week);
  const top = issues[idx % Math.max(1, issues.length)] || issues[0];
  const dateline = weekly ? (W().ridingById?.[s()?.player?.ridingId]?.name || 'LOCAL').split(/[—–-]/)[0] : od.city ? (o.lang === 'fr' ? enCity(od.city) : 'OTTAWA') : 'OTTAWA';
  const sec = [];
  // ---- the lead, in full
  // each article draws on the issue it is about (the engine names it); an anchor story or the player's own gets none
  const issueOf = (x, fallback) => (x?.issueId ? issues.find((i) => i.id === x.issueId) || (W().issues || []).find((i) => i.id === x.issueId) || null : x?.anchorId || x?.tag === 'player' || x?.tag === 'riding' ? null : fallback);
  const leadA = article(`a-${week}-${o.id}-lead`, fp.lead, { o, fp, r, dateline, week, top: issueOf(fp.lead, top), lead: true });
  // ---- the other front-page stories, in full
  const storyA = (fp.stories || []).map((x, i) => article(`a-${week}-${o.id}-s${i}`, x, { o, fp, r, dateline, week, top: issueOf(x, x.issueId === undefined ? issues[(idx + i + 1) % Math.max(1, issues.length)] : null) }));
  sec.push({ id: 'news', title: fr ? 'Nouvelles' : weekly ? 'Around the riding' : 'National', articles: [leadA, ...storyA] });
  // ---- the House page: Hansard and the week's procedure
  const house = houseArticle(week, o, r, fr);
  if (house) sec.push({ id: 'house', title: fr ? 'Aux Communes' : 'On the Hill', articles: [house] });
  // ---- the region / business page
  const biz = businessArticle(week, o, r, fr, top);
  if (biz && !weekly) sec.push({ id: 'business', title: fr ? 'Économie' : 'Business', articles: [biz] });
  // ---- opinion
  const editorial = editorialFor(week, o, od, top, r, fr);
  const voices = voicesFor(o.id);
  const columns = [...(fp.columns || []).map((c) => ({ voice: c.voice, title: c.title || (fr ? 'Chronique' : 'Column'), body: String(c.text || '').split(/\n+/).filter(Boolean) })),
    ...voices.filter((v) => v.kind === 'column' && v.bylineNpcId).slice(0, 2).map((v, i) => columnFor(week, v, issues[(idx + i + 2) % Math.max(1, issues.length)], fr))].slice(0, 2);
  const letters = (fp.letters || []).length ? fp.letters : lettersFor(week, o, r, fr);
  return {
    outlet: o, date: fp.date, dateLine: fp.dateLine, edition: fp.edition, price: fp.price,
    front: { ...fp, lead: { ...fp.lead, id: leadA.id }, stories: (fp.stories || []).map((x, i) => ({ ...x, id: storyA[i].id })) },
    sections: sec, editorial, columns, letters, cartoon: fp.cartoon || null, poll: fp.poll || (idx === 0 ? feed.poll : null),
    obituaries: obits(week),
  };
}
const s = st;

function article(id, x, { o, fp, r, dateline, week, top, lead = false }) {
  const fr = false;
  const body = [...(x.body || []).filter(Boolean)];
  const full = x.long || body.length >= 4; // the copy desk already wrote the story in full: add nothing generic to it
  const player = st().player;
  const mine = x.tag === 'player';
  if (mine && x.long) {
    // a story written in full, the desk's or one written for this turn, stands as it is: nothing is added behind it
  } else if (mine) {
    const doc = player.docs?.[x.docId], printed = body.join(' ');
    const more = doc ? quotesOf(st(), W(), doc).filter((q) => !printed.includes(q.slice(0, 40))) : [];
    if (more[0]) body.push(`${player.name} went on: "${more[0]}"`);
    if (more[1] && r.chance(0.6)) body.push(`And: "${more[1]}"`);
    const opp = r.pick(['LIB', 'NDP'].filter((k) => k !== player.party));
    if (doc && player.party === govParty(st())) body.push(`The opposition was not impressed. "Words," said a ${opp === 'LIB' ? 'Liberal' : 'New Democrat'} member who asked not to be named. "We will see what the minister actually signs."`);
    if ((player.position || 'mp') === 'mp') body.push(`${player.name}'s constituency office said the phones had been busy all week.`);
  } else if (top && !fr && !full) {
    // the parties' lines are English: a French paper paraphrases (its own lead paragraph comes from the engine)
    const ln = partyLine(top, 'PC');
    const opp = partyLine(top, r.pick(['LIB', 'NDP']));
    const has = (line) => body.some((b) => line && String(b).includes(firstSentence(line).slice(0, 40)));
    if (lead && ln && !has(ln)) body.push(fr ? `Au gouvernement, on maintient le cap : « ${firstSentence(ln)} »` : `In Ottawa the government held its line. "${firstSentence(ln)}" a senior official said.`);
    if (opp && !has(opp)) body.push(fr ? `L'opposition y voit autre chose : « ${firstSentence(opp)} »` : `The opposition saw it differently. "${firstSentence(opp)}"`);
    for (const f of factsAbout(ISSUE_TOPICS[top.id] || (top.topic ? [top.topic] : [])).filter((f) => !factAfter(f, fp.date)).slice(0, lead ? 2 : 1)) body.push(f.text);
  }
  if (lead && !mine && !full) body.push(fr ? 'Les sondages de la semaine n\'ont guère changé la donne.' : r.pick(['On the Hill, members were already counting heads for the next vote.', 'Nobody on Parliament Hill expected the matter to be settled before Christmas.', 'The Press Gallery bar had its own view, which cannot be printed.']));
  const quotes = [];
  if (top && !fr && !mine && x.photo && x.photo.party) {
    const ln = partyLine(top, x.photo.party);
    // only a federal front-bencher speaks the party's line: never a premier, a senator or a backbencher (facts review)
    const speaks = x.photo.ridingName && /Prime Minister|Minister|Leader|critic|House Leader|Whip/i.test(x.photo.role || '') && !/Premier|Senator|Mayor/i.test(x.photo.role || '');
    if (ln && x.photo.kind === 'real' && speaks) quotes.push({ who: x.photo, text: firstSentence(ln) });
  }
  return {
    id, section: lead ? (fr ? 'À la une' : 'Front page') : null, headline: x.headline, deck: x.deck || null, kicker: x.kicker || null, byline: x.byline || reporterOf(o.id),
    dateline: body[0] && stripLead(body[0]) !== String(body[0]).trim() ? null : dateline, // a reporter's piece may be filed with its own
    date: fp.date, body: body.length ? body : [fr ? 'Rien de neuf sur la Colline.' : 'Nothing new on the Hill.'], photo: x.photo || null, photoCaption: null, // the art adds "Name — role" itself
    quotes, pullQuote: mine ? ownWords(x, body, week, player) : null, threads: threadLinks(week, mine), tags: mine ? ['player'] : [],
  };
}
/** The player's own words, pulled out of a story about them: the desk's deck when it is a quotation, else a line the story quotes from what they wrote. */
function ownWords(x, body, week, player) {
  const own = (text) => ({ text, who: who(player.id) });
  if (/^["“].*["”]$/.test(String(x.deck || '').trim())) return own(x.deck.trim().slice(1, -1));
  const plain = (t) => String(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const said = Object.values(player.docs || {}).filter((d) => d.week <= week && d.week > week - 13 && d.text).map((d) => ` ${plain(d.text)} `).join('|');
  const lines = [...body.join('\n').matchAll(/["“]([^"”\n]{30,170})["”]/g)].map((m) => m[1].replace(/,$/, '.')).filter((t) => said.includes(` ${plain(t)} `));
  const best = lines.sort((a, b) => b.length - a.length)[0];
  return best ? own(best) : null;
}
function threadLinks(week, mine) {
  const out = [];
  if (mine) { const t = Object.values(st().ui?.threads || {}).find((x) => x.board === 'releases' && x.week === week); out.push(t ? { id: t.id, title: t.title } : { id: `rel-${week}-0`, title: 'Press releases this week' }); }
  if (st().house?.sitting) out.push({ id: `qp-${week}`, title: 'Oral Questions this week' });
  return out;
}
function reporterOf(outletId) {
  const n = Object.values(W().npcs).find((x) => x.kind === 'reporter' && (x.outlet === outletId || x.outletId === outletId));
  return n ? who(n.id) : null;
}
function houseArticle(week, o, r, fr) {
  const sitting = !!(st().wraps?.[week]?.sitting ?? st().house?.sitting);
  const divs = (st().house?.divisions || []).filter((d) => d.week === week);
  const hans = (st().press?.hansard || []).filter((h) => h.week === week);
  if (!divs.length && !hans.length && !sitting) return null;
  const body = [];
  const MOTION_FR = { 'Bob Rae\'s NDP subamendment to the budget motion (non-confidence)': 'le sous-amendement néo-démocrate de M. Bob Rae à la motion budgétaire (censure)', 'Second reading of a government bill': 'la deuxième lecture d\'un projet de loi du gouvernement', 'An opposition motion on energy prices': 'une motion de l\'opposition sur le prix de l\'énergie', 'Concurrence in a committee report': 'l\'adoption d\'un rapport de comité', 'Supplementary estimates (B)': 'le budget supplémentaire des dépenses (B)' };
  for (const d of divs) {
    const passed = d.confidence ? !d.survived : d.yeas > d.nays;
    body.push(fr
      ? `La Chambre s'est prononcée sur ${MOTION_FR[d.title || d.motion] || d.titleFr || 'une motion'} : ${d.yeas} pour, ${d.nays} contre. ${d.confidence ? (d.survived ? 'Le gouvernement survit.' : 'Le gouvernement est renversé ; le Parlement sera dissous.') : passed ? 'Adoptée.' : 'Rejetée.'}`
      : `The House divided on ${lowerLead(d.title || d.motion || 'a motion')}: ${d.yeas} yeas, ${d.nays} nays. ${d.confidence ? (d.survived ? 'The government survived.' : 'The government fell, and Parliament will be dissolved.') : passed ? 'Carried.' : 'Negatived.'}`);
  }
  // the player's words as Hansard prints them: the first full sentence after "Mr. Speaker," (never cut at "Mr.")
  for (const h of hans) {
    const doc = st().player.docs[h.docId];
    if (!doc?.text) continue;
    const said = firstSentenceOf(skipAddress(doc.text)).slice(0, 240);
    const rid = W().ridingById[st().player.ridingId]?.name;
    body.push(fr ? `${st().player.name} (${rid}) : « ${said} »` : `${st().player.name} (${rid}): "${said}"`);
  }
  if (!body.length) body.push(fr ? 'La Chambre a siégé ; l\'opposition a posé ses questions ; le gouvernement a répondu, plus ou moins.' : 'The House sat. The opposition asked its questions. The government answered them, after a fashion.');
  return { id: `a-${week}-${o.id}-house`, section: fr ? 'Aux Communes' : 'On the Hill', headline: fr ? 'Ce qui s\'est dit à la Chambre' : divs.length ? 'How the House voted' : 'What was said in the House', byline: reporterOf(o.id), dateline: 'OTTAWA', date: isoOf(week, 5), body, threads: [{ id: `qp-${week}`, title: 'Oral Questions' }] };
}
// French figures: a decimal comma and a space before the per cent sign ("12,5 %")
const frn = (x) => String(x).replace('.', ',');
function businessArticle(week, o, r, fr, top) {
  const e = st().economy?.weekly;
  if (!e) return null;
  const body = [];
  if (e.prime != null) body.push(fr ? `Le taux préférentiel des banques s'établit à ${frn(e.prime)} %.` : `The chartered banks' prime rate stood at ${e.prime} per cent.`);
  if (e.cad != null) body.push(fr ? `Le dollar canadien a terminé la semaine à ${frn(e.cad)} cents américains.` : `The Canadian dollar closed the week at ${e.cad} cents U.S.`);
  if (e.cpi != null) body.push(fr ? `L'inflation annuelle : ${frn(e.cpi)} %.` : `Consumer prices were running ${e.cpi} per cent above a year ago.`);
  body.push(fr ? 'Les économistes de Bay Street restent prudents.' : r.pick(['Bay Street economists were cautious.', 'Mortgage brokers said the phones were quiet.', 'The bond market shrugged.']));
  return { id: `a-${week}-${o.id}-biz`, section: fr ? 'Économie' : 'Business', headline: fr ? 'Taux, dollar, prix' : 'Rates, the dollar and prices', byline: reporterOf(o.id), dateline: o.lang === 'fr' ? 'MONTREAL' : 'TORONTO', date: isoOf(week, 5), body };
}
function editorialFor(week, o, od, top, r, fr) {
  if (!top) return null;
  const stance = od.stance || '';
  // who governs and who leads the attack are the game's own (not the 1979 line-up on trust)
  const G = st().government?.party || 'PC', O = officers().opposition || (G === 'LIB' ? 'PC' : 'LIB');
  const pmName = String(who(st().government?.pm)?.name || 'Clark').split(' ').slice(-1)[0];
  const OPP = { PC: 'Conservatives', LIB: 'Liberals', NDP: 'New Democrats', SC: 'Créditistes' }[O] || 'opposition';
  const gov = partyLine(top, G), opp = partyLine(top, O);
  const p = st().player;
  const mine = Object.values(p.docs || {}).some((d) => d.week === week && d.result && ['triumph', 'success'].includes(d.result.band));
  const body = fr
    ? [`${titleOf(top, true)} : le gouvernement ${pmName} répète qu'il étudie la question, et l'opposition qu'il tarde trop.`, r.pick(['Les deux ont à moitié raison, ce qui, à Ottawa, fait une bonne semaine.', 'Personne n\'a encore dit combien cela coûtera, ni qui paiera.', 'Un Parlement minoritaire récompense la patience.']), 'Nous attendons des actes.']
    : [`On ${issueLabel(top)}, the government's position is this: ${firstSentence(gov || 'it is studying the matter.')}`, `The ${OPP} answer that ${lowerLead(firstSentence(opp || 'it is not good enough.'))}`,
      r.pick(['Both are half right, which in Ottawa is a good week.', 'Neither side has yet said what it would cost, or who would pay.', 'A minority Parliament rewards the patient. It punishes the clever.', 'Canadians have heard the speeches. They would like to see the bill.']),
      ...(mine && o.kind !== 'weekly' ? [`One backbencher, ${p.name} of ${W().ridingById[p.ridingId]?.name}, said something sensible about it this week. The front bench might listen.`] : [])];
  return { headline: fr ? `${titleOf(top, true)} : assez d'hésitations` : r.pick([`${top.title}: time to decide`, `${top.title}, again`, `The trouble with ${issueLabel(top)}`]), body, stance: null, outlet: o }; // the house stance is the desk's brief, never printed (art review)
}
function columnFor(week, v, issue, fr) {
  const r = rng('column', week, v.voice_id);
  const voice = who(v.bylineNpcId);
  const ln = issue ? partyLine(issue, r.pick(['PC', 'LIB', 'NDP'])) : '';
  if (fr) {
    return { voice, title: r.pick(['Lettre d\'Ottawa', 'Entre nous', 'Vu de la tribune']), body: [
      r.pick(['Une semaine, en politique, c\'est long. En gouvernement minoritaire, c\'est une ère géologique.', 'J\'ai cherché le gouvernement cette semaine. J\'ai trouvé son attaché de presse.', 'Il faut bien que quelqu\'un le dise.']),
      issue ? `${titleOf(issue, true)} : on nous répète la même ligne. Qu'on aille l'expliquer dans un sous-sol d'église.` : '',
      r.pick(['Les conservateurs ont les bureaux, pas encore les habitudes du pouvoir.', 'Les libéraux ont les habitudes du pouvoir, pas les bureaux, et ça paraît.', 'Surveillez les créditistes : cinq votes peuvent en valoir cent.']),
      `— ${voice?.name || ''}`.trim(),
    ].filter(Boolean) };
  }
  const body = [
    r.pick([`Ottawa, the week of ${isoLongDate(isoOf(week, 0))}. The Hill smells of floor wax and ambition.`, 'They say a week is a long time in politics. In a minority it is a geological age.', 'I went looking for the government this week. I found its press secretary.', 'Somebody has to say it, so it may as well be me.']),
    issue ? `On ${issueLabel(issue)}, the line this week was "${firstSentence(ln)}" Fine. Now try saying it in a Legion hall.` : '',
    r.pick(['The Tories have the offices but not, yet, the habits of government.', 'The Liberals have the habits of government but not the offices, and it shows.', 'The New Democrats have neither and enjoy themselves more than anyone.', 'Watch the Créditistes. Five votes can be worth more than a hundred.']),
    `— ${v.register ? '' : ''}${voice?.name || ''}`.trim(),
  ].filter(Boolean);
  return { voice, title: r.pick(['Notes from the Hill', 'Between ourselves', 'The view from the Gallery', 'Ottawa letter', 'Plain talk']), body };
}
function lettersFor(week, o, r, fr) {
  // one bank, no repeated heads or texts, the writers' towns from the topic's own region (newsdesk.js)
  const topics = liveIssues(week).slice(0, 3).map((i) => ({ embassy: 'world', boat_people: 'social', petro_can: 'energy', oil_pricing: 'energy', gas_tax: 'economy', mortgage_deductibility: 'economy', referendum: 'unity', inflation_rates: 'economy', unemployment: 'economy', fisheries: 'atlantic', west_alienation: 'west' }[i.id] || i.topic || 'house'));
  return lettersCopy({ fr, topics: topics.length ? topics : ['house'], n: 3, k: week + (o.id || '').length });
}
function obits(week) {
  const out = [];
  for (const a of (W().anchors || []).filter((x) => x.week === week && /dies$/.test(x.title) && x.conf === 'firm')) {
    const id = a.npcId || (/Diefenbaker/.test(a.title) ? 'npc_john_diefenbaker' : /Wagner/.test(a.title) ? 'npc_claude_wagner' : null);
    out.push({ who: (id && who(id)) || extra('gen_obit_' + a.id, a.title.replace(/ dies$/, ''), ''), text: a.realOutcome || a.title });
  }
  return out;
}
void ministerOnIssue; void leaders;
