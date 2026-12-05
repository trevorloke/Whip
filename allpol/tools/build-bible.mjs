#!/usr/bin/env node
// Builds functions/allpol/api/_lib/prompts/bible.generated.js (the full game bible, kept for tests/content) and
// world-sections.generated.js (the sections the server's rule book, _lib/bible.js, appends for bible@0.3): the L0 world bible (DESIGN §13.7) = the hand-written parts in
// prompts/bible/*.js + sections generated from data/ (fact pack, platforms, core voice cards, the event
// digest, outlets and voices, cartoon scenes). The output is one byte-stable string; tests/content checks that
// the committed file equals a fresh build and stays under 28k estimated tokens (chars / 4).
// Usage: node tools/build-bible.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, data } from './lib.mjs';
import { ROLE } from '../../functions/allpol/api/_lib/prompts/bible/01-role.js';
import { RULES } from '../../functions/allpol/api/_lib/prompts/bible/02-rules.js';
import { REAL_PEOPLE } from '../../functions/allpol/api/_lib/prompts/bible/03-real-people.js';
import { TONE } from '../../functions/allpol/api/_lib/prompts/bible/04-tone.js';
import { RUBRIC } from '../../functions/allpol/api/_lib/prompts/bible/05-rubric.js';
import { EXEMPLARS } from '../../functions/allpol/api/_lib/prompts/bible/06-exemplars.js';

export const BIBLE_VERSION = 'allpol-bible@0.2.0';
export const PROMPTS = join(ROOT, '..', 'functions', 'allpol', 'api', '_lib', 'prompts');
const OUT = join(PROMPTS, 'bible.generated.js');
const OUT_SECTIONS = join(PROMPTS, 'world-sections.generated.js');
let SECTIONS = null;

const OFFICE = {
  prime_minister: 'Prime Minister', leader_of_the_opposition: 'Leader of the Opposition', party_leader: 'party leader',
  opposition_house_leader: 'Opposition House Leader', chief_government_whip: 'Chief Government Whip', chief_opposition_whip: 'Chief Opposition Whip',
  ndp_house_leader: 'NDP House Leader', speaker: 'Speaker', governor_general: 'Governor General', party_president: 'PC national president',
  party_elder: 'party elder', private_citizen: 'private citizen', candidate: 'by-election candidate', special_representative: 'special representative',
};
function roleLine(p) {
  const out = [];
  for (const r of p.roles || []) {
    if (r.office === 'mp') continue;
    if (r.office === 'minister' || r.office === 'minister_of_state') { out.push(r.file); continue; }
    if (r.office === 'critic') { out.push(`${r.file} critic`); continue; }
    out.push(r.file && ['private_citizen', 'special_representative', 'party_leader'].includes(r.office) ? `${OFFICE[r.office]}: ${r.file}` : OFFICE[r.office] || r.office.replace(/_/g, ' '));
  }
  const mp = (p.roles || []).find((r) => r.office === 'mp');
  if (mp) out.unshift(`MP for ${mp.file}`);
  return out.slice(0, 3).join('; ');
}
const PARTY = { PC: 'PC', LIB: 'Liberal', NDP: 'NDP', SC: 'Social Credit' };

export function buildBible() {
  const facts = data('factpack-1979.json');
  const firm = facts.filter((f) => f.conf === 'firm');
  const soft = facts.filter((f) => f.conf !== 'firm');
  const factText = `# The 1979 fact pack

Cite these ids in factual_errors. State [firm] items as fact. The second list is believed but not confirmed: refer to it loosely ("that autumn", "by most accounts"), never with false precision.

**Firm**
${firm.map((f) => `${f.id}. ${f.text}`).join('\n')}

**Believed, not confirmed (speak of these vaguely)**
${soft.map((f) => `${f.id}. ${f.text}`).join('\n')}`;

  const issues = data('issues-1979.json');
  const platformText = `# Live issues and party lines (June 1979 to February 1980)

The brief's partyLine is what counts for the message score; this list is background. Weeks are game weeks.
${issues.map((i) => `- **${i.title}** (weeks ${i.liveWeek}–${i.untilWeek ?? 'on'}). ${Object.entries(i.partyLines || {}).map(([p, l]) => `${PARTY[p] || p}: ${l}`).join(' ')}`).join('\n')}`;

  const core = data('npcs-core.json').filter((p) => p.tier === 'S' || p.tier === 'A');
  const cards = core.map((p) => {
    const v = p.voice || {};
    const tics = (v.tics || []).slice(0, 2).join('; ');
    const q = (p.realQuotes || []).filter((x) => x.text).slice(0, 1).map((x) => ` Real quote: "${x.text}"`).join('');
    return `- ${p.id} | ${p.name} (${PARTY[p.party] || 'non-partisan'}; ${roleLine(p) || 'public figure'}). Voice: ${v.register || 'formal, period-correct'}${tics ? `. Tics: ${tics}` : ''}.${q}`;
  });
  const voiceText = `# Voice cards: the core real cast (${core.length})

All are real 1979 public figures (real: true); the real-people rules apply to every line. Requests send a fuller card when one speaks; these keep their voices steady between requests. Offices are as of June 1979 unless the campaign record says otherwise.
${cards.join('\n')}`;

  const anchors = data('anchors-1979.json');
  const anchorText = `# The real track (anchored events, June 1979 to February 1980)

Code sends an anchor when it is due, with its outcome. Never narrate one early, never change its outcome, and once the campaign record shows divergence, follow the record.
${anchors.map((a) => `- ${a.date} (week ${a.week}) ${a.title}${a.conf !== 'firm' ? ` [${a.conf}]` : ''}`).join('\n')}`;

  const outlets = data('outlets.json');
  const outletText = `# The press (all fictional)

${outlets.outlets.map((o) => `- ${o.id}: ${o.name}${o.show ? ` (${o.show})` : ''}, ${o.kind}, ${o.lang}, ${o.city}. ${o.stance}. Motto: "${o.motto}".`).join('\n')}
- Riding weeklies: "${outlets.localPatterns.weekly}"; French hebdos: "${outlets.localPatterns.hebdo}". Local AM radio: "${outlets.radioPattern.name}", with the ${outlets.radioPattern.show} phone-in.
- Rendered polls carry "${outlets.pollster.name}" or a roster pollster's name chosen by code; numbers come only from code.
- Gallery Gossip runs in ${outlets.outlets.find((o) => o.id === outlets.gossipColumn.outletId)?.name}. The editorial cartoonist signs "Kip".

**Commentariat voices** (requests list the ones to use this week):
${outlets.voices.map((v) => `- ${v.voice_id} (${v.kind}): ${v.stance}; register: ${v.register}.`).join('\n')}`;

  const scenes = Object.keys(data('cartoon-captions.json')).filter((k) => k !== 'conf');
  const cartoonText = `# Cartoon scenes

Code picks one scene a week from: ${scenes.join(', ')}. Each is a stock political metaphor (a tightrope over a gorge, a seesaw, a budget axe, a rowboat taking water, a tug of war, a crystal ball, a report card…). Your caption makes the week's story fit the picture.`;

  const newsFeed = TONE.slice(TONE.indexOf('# The news feed and the Commentariat'));
  SECTIONS = { newsFeed, voices: voiceText, press: outletText, cartoons: cartoonText };
  return [ROLE, REAL_PEOPLE, RULES, TONE, RUBRIC, EXEMPLARS, factText, platformText, voiceText, anchorText, outletText, cartoonText].join('\n\n').replace(/\r/g, '') + '\n';
}

const text = buildBible();
const file = `// GENERATED by tools/build-bible.mjs from prompts/bible/*.js and allpol/data/. Do not edit by hand.\n// ${BIBLE_VERSION}: ${text.length} chars, about ${Math.ceil(text.length / 4)} tokens. Not sent to the model as a whole:\n// the server's rule book is _lib/bible.js, which appends world-sections.generated.js.\nexport const BIBLE_VERSION = ${JSON.stringify(BIBLE_VERSION)};\nexport const BIBLE_TEXT = ${JSON.stringify(text)};\n`;
const sectionsFile = `// GENERATED by tools/build-bible.mjs from prompts/bible/04-tone.js and allpol/data/. Do not edit by hand.\n// The sections _lib/bible.js appends to the judge-calibrated rule book (bible@0.3): the news-feed guide, the voice\n// cards of the core real cast, the fictional press and the cartoon scenes.\nexport const WORLD_SECTIONS = ${JSON.stringify(SECTIONS, null, 1)};\n`;
if (process.argv.includes('--check')) {
  const cur = readFileSync(OUT, 'utf8');
  const curS = readFileSync(OUT_SECTIONS, 'utf8');
  if (cur !== file || curS !== sectionsFile) { console.error('the generated bible files are stale: run node tools/build-bible.mjs'); process.exit(1); }
  console.log('bible up to date');
} else {
  writeFileSync(OUT, file);
  writeFileSync(OUT_SECTIONS, sectionsFile);
  console.log(`prompts/bible.generated.js: ${text.length} chars, ~${Math.ceil(text.length / 4)} tokens; world-sections.generated.js written`);
}
