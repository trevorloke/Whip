// Builds data/npcs-fictional.json, data/names.json and data/npc-generator.json from tools/content/
// (fictional.mjs, names.mjs). Ids: engine/ids.js fictionalId(name) → fic_<slug>.
import { slug } from '../engine/ids.js';
import { writeData } from './lib.mjs';
import { REPORTERS, MEDIA_EXTRA, DEPUTY_WHIPS, OTHERS, RIDING_TEMPLATES } from './content/fictional.mjs';
import { FIRST, LAST, GENERATOR } from './content/names.mjs';
import { REAL_OUTLETS } from './content/media.mjs';

const REAL_OUTLET_IDS = new Set(REAL_OUTLETS.map((o) => o.id));

const ficId = (name) => 'fic_' + slug(name);
const people = [];
const seen = new Set();
function add(p, extra) {
  const id = extra.id || ficId(p.name);
  if (seen.has(id)) throw new Error('duplicate fictional id ' + id);
  seen.add(id);
  const { nick, ...rest } = p;
  people.push({
    id,
    name: p.name,
    nickname: nick || null,
    real: false,
    gender: p.gender,
    born: p.born,
    tier: extra.tier,
    kind: extra.kind,
    role: p.role || extra.role,
    ...(p.roleLabel ? { roleLabel: p.roleLabel } : {}),
    party: p.party === undefined ? null : p.party,
    prov: p.prov || null,
    region: p.region || null,
    outlet: p.outlet || null,
    beat: p.beat || null,
    byline: p.byline || null,
    stance: p.stance || null,
    wants: p.wants || null,
    traits: p.traits || [],
    voice: p.voice,
    lookHints: p.lookHints || null,
    storylineId: p.storyline || null,
    secretsAllowed: p.secretsAllowed !== false,
    secrets: [],
    hiddenRole: null,
    conf: 'est',
    note: REAL_OUTLET_IDS.has(p.outlet) ? 'invented person at a real outlet (owner rule 27); any resemblance to a real journalist is unintended' : 'fictional; any resemblance to a real person is unintended',
    ...Object.fromEntries(Object.entries(rest).filter(([k]) => ['languages'].includes(k))),
  });
}
for (const r of REPORTERS) add(r, { tier: 'A', kind: 'reporter', role: 'gallery_reporter' });
for (const r of MEDIA_EXTRA) add(r, { tier: 'A', kind: 'media' });
for (const w of DEPUTY_WHIPS) add({ ...w, party: 'PC', traits: ['Loyalist', 'Machine pol', 'Cautious'] }, {
  tier: w.region === 'Ontario' ? 'S' : 'A', kind: 'deputy_whip', role: 'regional_deputy_whip',
  // Stable alias ids the engine uses for "the player's whip contact" (GM-CONTRACT §5.4 example).
  id: 'fic_' + slug(w.region) + '_deputy_whip',
});
for (const o of OTHERS) add(o, { tier: o.role === 'pmo_confidant' ? 'S' : 'A', kind: o.role === 'pmo_confidant' ? 'staff' : 'lobbyist' });

const deputyNames = Object.fromEntries(DEPUTY_WHIPS.map((w) => ['fic_' + slug(w.region) + '_deputy_whip', w.name]));
writeData('npcs-fictional.json', {
  meta: {
    note: 'Authored fictional people (ARCH §4.2). Real-name safety: every name is checked against npcs-mps.json and npcs-core.json by tests/content. lookHints use ART LOOK v1 words; ART fills the rest from the id seed.',
    deputyWhipIds: deputyNames,
    conf: 'est',
  },
  people,
  ridingTemplates: RIDING_TEMPLATES.map((t) => ({ ...t, idPattern: 'gen_NNNN', secretsAllowed: !!t.secretsAllowed, conf: 'est' })),
});

writeData('names.json', {
  meta: {
    composition: 'first = first[lang][gender][birthDecade]; last = last[region][lang]. Regions as in ridings-1979.json; decades 1910s-1950s (clamp older to 1910s).',
    conf: 'est',
  },
  first: FIRST,
  last: LAST,
});
writeData('npc-generator.json', GENERATOR);
console.log('npcs-fictional.json', people.length, 'people,', RIDING_TEMPLATES.length, 'templates; names.json; npc-generator.json');
