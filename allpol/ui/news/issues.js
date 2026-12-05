// The Newsstand's whole papers (FORUM-UX §4: "meat on the bones"). The engine assembles each week's front pages
// (Feed.pages); this module turns each into a full issue with sections, full articles, an editorial, columns,
// letters, the cartoon and the poll box. Text is built from the week's facts only: the engine's leads, the
// anchors' documented outcomes (firm or fairly sure), the fact pack (firm items only), the party lines on the live
// issues, and the player's own words. Presentation only; every number shown comes from the engine.
import { st, W, rng, who, extra, isoOf } from '../core.js';
import { liveIssues, partyLine, firstSentence, ministerOnIssue, leaders, callers } from '../forum/chatter.js';

const outletData = (id) => (W()?.outlets || []).find((o) => o.id === id) || null;
const voicesFor = (id) => (W()?.voices || []).filter((v) => v.outlet === id);
const factsAbout = (topics) => (W()?.factpack || []).filter((f) => f.conf === 'firm' && (f.topics || []).some((t) => topics.includes(t)));
const ISSUE_TOPICS = { embassy: ['foreign', 'government'], boat_people: ['immigration', 'refugees'], petro_can: ['energy'], oil_pricing: ['energy'], gas_tax: ['budget', 'energy'], mortgage_deductibility: ['budget', 'housing'], referendum: ['quebec', 'constitution'], inflation_rates: ['economy'], unemployment: ['economy'], fisheries: ['fisheries'], west_alienation: ['west', 'energy'], freedom_of_information: ['government'] };

/** All the issues for a published week: one per front page. */
export function issuesFor(week) {
  const s = st();
  const feed = s?.press?.feed?.[week];
  if (!feed || feed.pruned || !feed.pages) return [];
  return feed.pages.map((fp, i) => buildIssue(fp, feed, week, i));
}
export function issueFor(week, outletId) { return issuesFor(week).find((x) => x.outlet?.id === outletId) || null; }

function buildIssue(fp, feed, week, idx) {
  const o = fp.outlet || {};
  const od = outletData(o.id) || {};
  const r = rng('issue', week, o.id);
  const fr = o.lang === 'fr';
  const weekly = o.kind === 'weekly';
  const issues = liveIssues(week);
  const top = issues[idx % Math.max(1, issues.length)] || issues[0];
  const dateline = weekly ? (W().ridingById?.[s()?.player?.ridingId]?.name || 'LOCAL').split(/[—–-]/)[0] : od.city ? (o.lang === 'fr' ? od.city : 'OTTAWA') : 'OTTAWA';
  const sec = [];
  // ---- the lead, in full
  const leadA = article(`a-${week}-${o.id}-lead`, fp.lead, { o, fp, r, dateline, week, top, lead: true });
  // ---- the other front-page stories, in full
  const storyA = (fp.stories || []).map((x, i) => article(`a-${week}-${o.id}-s${i}`, x, { o, fp, r, dateline, week, top: issues[(idx + i + 1) % Math.max(1, issues.length)] }));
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
  const columns = [...(fp.columns || []).map((c) => ({ voice: c.voice, title: c.title || (fr ? 'Chronique' : 'Column'), body: [c.text] })),
    ...voices.filter((v) => v.kind === 'column' && v.bylineNpcId).slice(0, 2).map((v, i) => columnFor(week, v, issues[(idx + i + 2) % Math.max(1, issues.length)], fr))].slice(0, 2);
  const letters = (fp.letters || []).length ? fp.letters : lettersFor(week, o, r, fr);
  return {
    outlet: o, date: fp.date, dateLine: fp.dateLine, edition: fp.edition, price: fp.price,
    front: { ...fp, lead: { ...fp.lead, id: leadA.id }, stories: (fp.stories || []).map((x, i) => ({ ...x, id: storyA[i].id })) },
    sections: sec, editorial, columns, letters, cartoon: fp.cartoon || (o.kind === 'tabloid' ? feed.cartoon : null), poll: fp.poll || (idx === 0 ? feed.poll : null),
    obituaries: obits(week),
  };
}
const s = st;

function article(id, x, { o, fp, r, dateline, week, top, lead = false }) {
  const fr = o.lang === 'fr';
  const body = [...(x.body || []).filter(Boolean)];
  const player = st().player;
  const mine = x.tag === 'player';
  if (mine) {
    const doc = latestPlayerDoc(week);
    if (doc?.text) {
      const sents = String(doc.text).split(/(?<=[.!?])\s+/).filter((t) => t.length > 20);
      if (sents[1]) body.push(`${fr ? 'Le député a ajouté' : 'The member went on'}: "${sents[1].slice(0, 220)}"`);
      if (sents[2] && r.chance(0.6)) body.push(`${fr ? 'Puis' : 'And'}: "${sents[2].slice(0, 200)}"`);
    }
    const opp = r.pick(['LIB', 'NDP']);
    body.push(fr ? `L'opposition n'a pas tardé à réagir. « Des mots », a lancé un député ${opp === 'LIB' ? 'libéral' : 'néo-démocrate'}.` : `The opposition was not impressed. "Words," said a ${opp === 'LIB' ? 'Liberal' : 'New Democrat'} member who asked not to be named. "We will see what the minister actually signs."`);
    body.push(fr ? `Le bureau du député dit recevoir des appels de partout dans la circonscription.` : `${player.name}'s constituency office said the phones had been busy all week.`);
  } else if (top) {
    const ln = partyLine(top, 'PC');
    const opp = partyLine(top, r.pick(['LIB', 'NDP']));
    if (lead && ln) body.push(fr ? `Au gouvernement, on maintient le cap : « ${firstSentence(ln)} »` : `In Ottawa the government held its line. "${firstSentence(ln)}" a senior official said.`);
    if (opp) body.push(fr ? `L'opposition y voit autre chose : « ${firstSentence(opp)} »` : `The opposition saw it differently. "${firstSentence(opp)}"`);
    for (const f of factsAbout(ISSUE_TOPICS[top.id] || []).slice(0, lead ? 2 : 1)) body.push(f.text);
  }
  if (lead && !mine) body.push(fr ? 'Les sondages de la semaine n\'ont guère changé la donne.' : r.pick(['On the Hill, members were already counting heads for the next vote.', 'Nobody on Parliament Hill expected the matter to be settled before Christmas.', 'The Press Gallery bar had its own view, which cannot be printed.']));
  const quotes = [];
  if (top && !mine && x.photo && x.photo.party) {
    const ln = partyLine(top, x.photo.party);
    if (ln && x.photo.kind === 'real') quotes.push({ who: x.photo, text: firstSentence(ln) });
  }
  return {
    id, section: lead ? (fr ? 'À la une' : 'Front page') : null, headline: x.headline, deck: x.deck || null, kicker: x.kicker || null, byline: x.byline || reporterOf(o.id), dateline,
    date: fp.date, body: body.length ? body : [fr ? 'Rien de neuf sur la Colline.' : 'Nothing new on the Hill.'], photo: x.photo || null, photoCaption: x.photo ? `${x.photo.name}${x.photo.role ? ', ' + x.photo.role : ''}` : null,
    quotes, pullQuote: mine && x.deck ? { text: x.deck.replace(/^"|"$/g, ''), who: who(player.id) } : null, threads: threadLinks(week, mine), tags: mine ? ['player'] : [],
  };
}
function latestPlayerDoc(week) {
  const docs = Object.values(st().player.docs || {}).filter((d) => d.week === week && d.text);
  return docs.sort((a, b) => (b.result?.score ?? 0) - (a.result?.score ?? 0))[0] || null;
}
function threadLinks(week, mine) {
  const out = [];
  if (mine) out.push({ id: `rel-${week}`, title: 'Press releases this week' });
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
  for (const d of divs) body.push(fr ? `Vote : ${d.title || d.motion} — ${d.yeas} pour, ${d.nays} contre.` : `The House divided on ${(d.title || d.motion || 'a motion').toLowerCase()}: ${d.yeas} yeas, ${d.nays} nays. ${d.confidence ? (d.survived ? 'The government survived.' : 'The government fell.') : d.carried ? 'Carried.' : 'Negatived.'}`);
  for (const h of hans) { const doc = st().player.docs[h.docId]; if (doc?.text) body.push(`${st().player.name} (${W().ridingById[st().player.ridingId]?.name}): "${doc.text.split(/(?<=[.!?])\s+/)[0].slice(0, 200)}"`); }
  if (!body.length) body.push(fr ? 'La Chambre a siégé ; l\'opposition a posé ses questions ; le gouvernement a répondu, plus ou moins.' : 'The House sat. The opposition asked its questions. The government answered them, after a fashion.');
  return { id: `a-${week}-${o.id}-house`, section: fr ? 'Aux Communes' : 'On the Hill', headline: fr ? 'Ce qui s\'est dit à la Chambre' : divs.length ? 'How the House voted' : 'What was said in the House', byline: reporterOf(o.id), dateline: 'OTTAWA', date: isoOf(week, 5), body, threads: [{ id: `qp-${week}`, title: 'Oral Questions' }] };
}
function businessArticle(week, o, r, fr, top) {
  const e = st().economy?.weekly;
  if (!e) return null;
  const body = [];
  if (e.prime != null) body.push(fr ? `Le taux préférentiel des banques s'établit à ${e.prime} %.` : `The chartered banks' prime rate stood at ${e.prime} per cent.`);
  if (e.cad != null) body.push(fr ? `Le dollar canadien a terminé la semaine à ${e.cad} cents américains.` : `The Canadian dollar closed the week at ${e.cad} cents U.S.`);
  if (e.cpi != null) body.push(fr ? `L'inflation annuelle : ${e.cpi} %.` : `Consumer prices were running ${e.cpi} per cent above a year ago.`);
  body.push(fr ? 'Les économistes de Bay Street restent prudents.' : r.pick(['Bay Street economists were cautious.', 'Mortgage brokers said the phones were quiet.', 'The bond market shrugged.']));
  return { id: `a-${week}-${o.id}-biz`, section: fr ? 'Économie' : 'Business', headline: fr ? 'Taux, dollar, prix' : 'Rates, the dollar and prices', byline: reporterOf(o.id), dateline: o.lang === 'fr' ? 'MONTRÉAL' : 'TORONTO', date: isoOf(week, 5), body };
}
function editorialFor(week, o, od, top, r, fr) {
  if (!top) return null;
  const stance = od.stance || '';
  const gov = partyLine(top, 'PC'), opp = partyLine(top, 'LIB');
  const p = st().player;
  const mine = Object.values(p.docs || {}).some((d) => d.week === week && d.result && ['triumph', 'success'].includes(d.result.band));
  const body = fr
    ? [`${top.title} : le gouvernement Clark répète que ${firstSentence(gov || '').toLowerCase()}`, `L'opposition réplique que ${firstSentence(opp || '').toLowerCase()}`, 'Nous attendons des actes.']
    : [`On ${top.title.toLowerCase()}, the government's position is this: ${firstSentence(gov || 'it is studying the matter.')}`, `The Liberals answer that ${firstSentence(opp || 'it is not good enough.').replace(/^./, (c) => c.toLowerCase())}`,
      r.pick(['Both are half right, which in Ottawa is a good week.', 'Neither side has yet said what it would cost, or who would pay.', 'A minority Parliament rewards the patient. It punishes the clever.', 'Canadians have heard the speeches. They would like to see the bill.']),
      ...(mine && o.kind !== 'weekly' ? [`One backbencher, ${p.name} of ${W().ridingById[p.ridingId]?.name}, said something sensible about it this week. The front bench might listen.`] : [])];
  return { headline: fr ? `${top.title} : assez d'hésitations` : r.pick([`${top.title}: time to decide`, `${top.title}, again`, `The trouble with ${top.title.toLowerCase()}`]), body, stance: stance ? `This paper's view: ${stance}.` : null, outlet: o };
}
function columnFor(week, v, issue, fr) {
  const r = rng('column', week, v.voice_id);
  const voice = who(v.bylineNpcId);
  const ln = issue ? partyLine(issue, r.pick(['PC', 'LIB', 'NDP'])) : '';
  const body = [
    r.pick([`Ottawa, the week of ${isoOf(week, 0)}. The Hill smells of floor wax and ambition.`, 'They say a week is a long time in politics. In a minority it is a geological age.', 'I went looking for the government this week. I found its press secretary.', 'Somebody has to say it, so it may as well be me.']),
    issue ? `On ${issue.title.toLowerCase()}, the line this week was "${firstSentence(ln)}" Fine. Now try saying it in a Legion hall.` : '',
    r.pick(['The Tories have the offices but not, yet, the habits of government.', 'The Liberals have the habits of government but not the offices, and it shows.', 'The New Democrats have neither and enjoy themselves more than anyone.', 'Watch the Créditistes. Five votes can be worth more than a hundred.']),
    `— ${v.register ? '' : ''}${voice?.name || ''}`.trim(),
  ].filter(Boolean);
  return { voice, title: r.pick(['Notes from the Hill', 'Between ourselves', 'The view from the Gallery', 'Ottawa letter', 'Plain talk']), body };
}
function lettersFor(week, o, r, fr) {
  const lines = callers(week, 3).map((t) => t.replace(/^Caller from [^:]+:\s*/, ''));
  const towns = ['Kingston', 'Moose Jaw', 'Sudbury', 'Halifax', 'Red Deer', 'Trois-Rivières', 'Brandon', 'Nanaimo'];
  return lines.slice(0, 3).map((t, i) => ({ headline: r.pick(['Enough is enough', 'A word for Ottawa', 'Not in my name', 'Credit where due', 'Who pays?']), text: t, from: `${r.pick(['H. Moreau', 'E. Fraser', 'D. Kowalchuk', 'M. Leblanc', 'J. Peters', 'R. Singh', 'A. MacNeil'])}, ${towns[(week + i) % towns.length]}` }));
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
