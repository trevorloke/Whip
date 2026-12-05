// Request bodies (`data`, API.md §3.1) built from the GM-CONTRACT §4–§5 examples, for rendering the per-turn
// instructions and estimating fresh-input token sizes. Deliberately full-sized (the contract's maximum card counts).
const record = {
  player: { id: 'pc_0', name: 'Peg Hollis', party: 'PC', riding: { id: 'ON-061', name: 'Peterborough', province: 'ON', language: 'anglophone', setting: 'urban' },
    age: 41, gender: 'f', languages: { en: 3, fr: 1 }, background: ['teacher', 'municipal'], traits: ['networker', 'local_legend', 'policy_wonk'],
    posts: [], ambitions: ['bring_home'], gmNote: 'Former alderman and history teacher; owes her start to the Lift Lock crowd; the old hardware store went under in 1975. Wary of Toronto developers; loves the fall fair.' },
  settings: { satire: 'sharp', corruption: 'rumour_only' },
  divergence: { govt: 0, 'leaders.LIB': 0 },
  canon: Array.from({ length: 12 }, (_, i) => ({ id: `C${i + 1}`, fact: 'The Lakefield post office now opens at nine again after the member\'s letter to the Postmaster General.', week: i + 2 })),
  chronicle: 'Peg Hollis arrived in Ottawa in June 1979 as the new Progressive Conservative member for Peterborough. '.repeat(12),
  fictionalNpcs: Array.from({ length: 10 }, (_, i) => ({ id: `gen_${String(i + 1).padStart(4, '0')}`, name: 'Doreen Tasse', role: 'constituency secretary' })),
};
const recent = {
  weekSummaries: Array.from({ length: 4 }, (_, i) => `wk ${19 - i}: You spent the week in the riding and in committee; the Lift Lock anniversary went well; the whip noticed a missed vote; the Toronto Sun quoted you on Petro-Canada. `.repeat(2)),
  headlines: Array.from({ length: 8 }, () => 'Clark cabinet split on Petro-Can sale, Tories admit'),
  stateDigest: { sitting: true, gallup: { PC: 33, LIB: 43, NDP: 18, OTH: 6, week: 18 }, issues: ['energy', 'petro_can', 'embassy'], economy: { cpi: 9.2, unemployment: 7.2, prime: 13.0 }, houseBusiness: ['Address in Reply debate'] },
};
const shortCard = (id, name, real = true) => ({ id, name, real, party: 'PC', role: 'Minister of Finance', region: 'Atlantic', voice: 'Newfoundland wit, quick and cutting, self-deprecating, loves a one-liner', stance: 'deficit first; short-term pain for long-term gain' });
const fullCard = (id, name, real = true) => ({
  ...shortCard(id, name, real), traits: ['Witty', 'Combative', 'Fiscal hawk'], ideologyWords: 'right on spending, centre on the federation, keen on Atlantic development',
  ambition: 'a credible budget', fear: 'being outflanked by the Finance department', guardrails: real ? 'Play as the 1979 public figure; never invent private misconduct, health or family events.' : null,
  impression: 'Thinks the member is earnest, useful on the Ontario count, a little green.', perceptions: ['Crosbie believes Hollis will vote for the budget whatever it costs her.'],
  facts: ['Regard: Warm; owes player 1 favour (D-07, wk 31)', 'Player broke a promise wk 22'], memory: ['wk 20: you hedged on Petro-Can in caucus', 'wk 24: you praised the budget in the riding weekly'], lang: 'en',
});
const SUBMISSION = 'PETERBOROUGH, July 9, 1979. Peg Hollis, MP for Peterborough, today asked the churches, service clubs and neighbourhood groups of the riding to form sponsorship groups for refugee families from Indochina. '.repeat(14);

export const EXAMPLES = {
  judge: {
    v: 1, doc_kind: 'press_release', group: false, lang: 'en', campaign_record: record, recent,
    request: { meta: { week: 6 }, docKind: 'press_release', rubricColumn: 'press', weights: { clarity: 0.2, message: 0.2, relevance: 0.2, persuasion: 0.2, audience_fit: 0.15, authenticity: 0.05 },
      brief: { title: 'Press release', audience: 'riding weeklies', issue: 'boat-people sponsorship', wordBand: [150, 400], cap: 450, partyLine: 'Canada will do its share and more. Private sponsorship lets every church, club and family group save a life, and the government will match them.', newsHook: 'The government will match private sponsorships one for one.' },
      submissionMeta: { title: 'Sponsor a family', lang: 'en', words: 420 }, factPackIds: ['F001', 'F010'],
      reactionVoices: Array.from({ length: 8 }, (_, i) => shortCard(`npc_x${i}`, 'John Crosbie')), weekIssues: ['boat_people', 'embassy'] },
    submission: SUBMISSION,
  },
  qp_exchange: {
    v: 1, doc_kind: 'speech', group: false, lang: 'en', campaign_record: record, recent,
    request: { meta: { week: 29 }, stage: 'supplementary', docKind: 'qp_supplementary', rubricColumn: 'qp', weights: { clarity: 0.2, message: 0.15, relevance: 0.3, persuasion: 0.2, audience_fit: 0.1, authenticity: 0.05 },
      brief: { title: 'Question Period', audience: 'the House', issue: 'the 18-cent excise', wordBand: [30, 90], cap: 90, partyLine: 'Short-term pain for long-term gain.', newsHook: null },
      submissionMeta: { title: 'Supplementary', lang: 'en', words: 60 }, factPackIds: ['F070', 'F071'], reactionVoices: Array.from({ length: 8 }, (_, i) => shortCard(`npc_y${i}`, 'Bob Rae')),
      weekIssues: ['gas_tax'], minister: fullCard('npc_john_crosbie', 'John Crosbie'), file: 'Finance', maidenQuestion: false, heckleMood: 'rowdy',
      previous: { question: 'Mr. Speaker, will the Minister tell the House which parent pays the seven dollars and twenty cents?', minister_reply: 'Mr. Speaker, the honourable member has discovered arithmetic. '.repeat(6) } },
    submission: 'Mr. Speaker, the Minister calls it arithmetic. The parents of Haliburton call it groceries. Will he exempt school buses, yes or no?',
  },
  npc_turn: {
    v: 1, doc_kind: 'letter', group: false, lang: 'en', campaign_record: record, recent,
    request: { meta: { week: 27 }, thread: { id: 't_0042', channel: 'meeting', privacy: 'private', topic: 'the budget vote and the Peterborough data centre', summary: 'The member asked for help on the data centre; the minister wants her vote. '.repeat(3),
      last: Array.from({ length: 6 }, (_, i) => ({ who: i % 2 ? 'npc_john_crosbie' : 'player', text: 'We need the centre in Peterborough before the election, Minister, or I lose the riding. '.repeat(2) })) },
      npc: fullCard('npc_john_crosbie', 'John Crosbie'), playerMessageWords: 64,
      menus: { intents: ['no_change', 'warmer', 'cooler', 'wants_something', 'offers_deal', 'refuses', 'ends_meeting'],
        deals: [{ id: 'D-04', label: 'Support you for regional caucus deputy chair', terms: 'Crosbie speaks for you to the Ontario chair before the shuffle.' }], asks: [{ id: 'A-02', label: 'Appear at my fall fair' }] },
      exchangeNo: 3, exchangeCap: 6 },
    submission: 'Minister, I will vote for the budget. I am asking only that the data centre stays on the list, and that you say so to the Treasury Board before Christmas.',
  },
  world_turn: {
    v: 1, doc_kind: 'news_story', group: false, lang: 'en', campaign_record: record, recent,
    request: { meta: { week: 20 }, weeks: [20], ledgerDigest: Array.from({ length: 10 }, () => 'Local 56→61: fall fair, casework'),
      candidates: Array.from({ length: 8 }, (_, i) => ({ id: `EV-B14#${i}`, template: 'B14', title: 'Plant layoffs at a branch plant', region: 'ON', params: [{ key: 'severity', allowed: ['minor', 'major'] }], summary: 'A branch plant announces layoffs; the union local calls the MP; the mayor calls the minister.' })),
      maxEvents: 2,
      anchorsDue: [{ id: 'H-1979-10-09-house-opens', title: 'The 31st Parliament opens', outcome: 'code-computed: Throne Speech read', facts: ['F040', 'F005'] }],
      npcMoves: Array.from({ length: 12 }, (_, i) => ({ npc_id: `npc_m${i}`, action: 'policy_crusade', target: null, note: 'pushes the Petro-Can sale in cabinet' })),
      gossip: Array.from({ length: 6 }, (_, i) => ({ gossip_id: `G-20-${i}`, about: 'pc_0', angle: 'a Tory backbencher seen lunching with Créditistes at the Parliamentary Restaurant' })),
      inboxSlots: Array.from({ length: 3 }, (_, i) => ({ slot_id: `S-20-${i}`, from_npc_id: 'fic_ontario_deputy_whip', purpose: 'remind the member about Thursday attendance', reply_options: ['R-call', 'R-ignore'] })),
      commentaryVoices: [{ voice_id: 'V-globe-col', outlet: 'The Globe and Mail', stance: 'Bay Street broadsheet', kind: 'column' }, { voice_id: 'V-openline', outlet: 'the morning open-line show, Peterborough AM radio', stance: 'riding callers', kind: 'callin' },
        { voice_id: 'V-cartoon', outlet: 'The Globe and Mail', stance: 'editorial cartoon', kind: 'cartoon' }, { voice_id: 'V-sun-col', outlet: 'Toronto Sun', stance: 'populist tabloid', kind: 'column' },
        { voice_id: 'V-letter-riding', outlet: 'The Peterborough Examiner', stance: 'a reader', kind: 'letter' }, { voice_id: 'V-rival-mp', outlet: 'Hansard', stance: 'an opposition MP', kind: 'mp_statement' }],
      cartoon: { scene_id: 'tightrope', cast: [{ npc_id: 'npc_joe_clark', name: 'Joe Clark', label: 'the Government' }], props: { rope: 'the budget' }, topic: 'budget' },
      outlets: [{ outlet_id: 'O-globe', kind: 'broadsheet' }, { outlet_id: 'O-national', kind: 'tv' }, { outlet_id: 'O-local-ON-061', kind: 'weekly' }, { outlet_id: 'O-tsun', kind: 'tabloid' }, { outlet_id: 'O-ledevoir', kind: 'french_daily' }],
      playerStory: { picked_up: true, outlet_id: 'O-globe', headline_hint: 'Peterborough MP rallies churches for boat people', quotable: 'Five neighbours, a spare room and a year of patience can save a family.' },
      newNpcSlots: [{ slot_id: 'N-20-1', role: 'riding weekly reporter', constraints: 'fictional; anglophone; Peterborough' }, { slot_id: 'N-20-2', role: 'union local president', constraints: 'fictional; anglophone; Peterborough' }],
      cards: Array.from({ length: 40 }, (_, i) => shortCard(`npc_c${i}`, 'Flora MacDonald')),
      headlineBand: [5, 8], doorstepHint: 'Gas prices; the post office hours; people liked the fall fair speech.' },
    submission: null,
  },
  compact: {
    v: 1, doc_kind: 'memo', group: false, lang: 'en', campaign_record: record, recent: null,
    request: { meta: { week: 27 }, mode: 'thread', thread: { id: 't_0042', channel: 'meeting', participants: ['pc_0', 'npc_john_crosbie'],
      transcript: Array.from({ length: 8 }, (_, i) => ({ who: i % 2 ? 'npc_john_crosbie' : 'player', text: 'We need the centre in Peterborough before the election, Minister. '.repeat(2) })) } },
    submission: null,
  },
};

/** Fresh input for a kind (chars): per-turn instructions + recent + request + submission. The bible and the
 *  campaign record are cached (L0, L1) and are not fresh input (GM-CONTRACT §8). */
export function freshChars(kind, instructions, d) {
  return instructions.length + JSON.stringify(d.recent || '').length + JSON.stringify(d.request || '').length + JSON.stringify(d.submission || '').length;
}
