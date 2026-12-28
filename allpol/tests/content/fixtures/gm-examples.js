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
  // every slot filled: five people, a letter, a reply, three stories, a column, the wire, and a long piece of writing
  world_turn: {
    v: 1, doc_kind: 'news_story', group: false, lang: 'en', campaign_record: record, recent,
    request: {
      turn: { weeks: [19, 20], dates: '8 to 21 October 1979', house: 'sitting', seats: 'Progressive Conservative 136, Liberal 114, New Democrat 26, Social Credit 6; 142 for a majority; the government is Progressive Conservative, the Prime Minister Joe Clark' },
      you: { name: 'Peg Hollis, the member for Peterborough', called: 'Mrs. Hollis', he_or_she: 'she', hours_went_to: ['the constituency clinic', 'the doors', 'the riding executive', 'reading up on your file'],
        moved: ['your standing at home: 56 to 61 (your press release; the doors)', 'your standing with the whip: 48 to 45 (you missed a recorded division)', 'your list of donors: 164 to 176 (fundraising calls)'],
        wrote: [{ what: 'press release', title: 'Sponsor a family', text: Array.from({ length: 5 }, () => SUBMISSION.slice(0, 700)), quotes: ['Five neighbours, a spare room and a year of patience can save a family.', 'We have done this before, and we were better for it.'], landed: 'well; printed by The Globe and Mail and The Peterborough Examiner', strongest: 'the line about five neighbours', weakest: 'the second paragraph says what the first one said' }],
        seen_doing: ['asked the Minister of Finance in Question Period on 16 October 1979 what the gas tax will cost a family. The Minister had an answer ready.'] },
      people: ['Doreen Tasse', 'Dale Henderson', 'Diane Van Dusen', 'Terry Shewchuk', 'Wallace Anderson'].map((name, i) => ({ slot: `person_${i + 1}`, name, he_or_she: i % 2 ? 'he' : 'she', who: 'president of the union local at the General Electric plant', card: 'maverick, proud; shop-floor bluntness, distrusts Tories but votes for good MPs; "Put it on paper."', wants: 'to see it on paper', did: 'is waiting for it in writing', because: ['your call in the week of 8 October settled nothing', 'he said to you: "I would want to see that on paper before I repeat it."', 'it cost you in the riding'], about: 'A hundred and forty people at the plant have their notices, and they want to know whether there is a federal program.' })),
      advice: { due: true, still_open: ['Avery Lee (she): CMHC turned down the Water Street co-op; an answer is due by the week of 29 October', 'Wilfred Campbell (he): a new roof for the arena; an answer is due by the week of 29 October'], can_do: ['Pick one person whose regard you need and send a private message about their file, not yours.', 'write: press release, op-ed, caucus speech, S.O. 43 statement', 'call or write to anyone named here', 'answer an open request'] },
      letter: { from: 'Harold Pettigrew', he_or_she: 'he', who: 'regional deputy whip', card: 'loyalist, machine pol, cautious; brisk small-town hardware merchant; "No pairs Thursday."', purpose: 'wants a word before the week begins', facts: ['what he means to say: I like to know where my members are and what they are working on.', 'in the week of 8 October: you missed a recorded division'], you_can: ['call back', 'leave it'] },
      replies: [{ slot: 'reply_1', name: 'Bob Rae', he_or_she: 'he', who: 'MP for Broadview-Greenwood', card: 'quick, amused, a Rhodes scholar who plays the piano', real: true, title: 'On the gas tax', post: 'Eighteen cents is a week of milk in my riding. I will say so in caucus and I will say so here.', before: ['Ian Waddell: "Say what it costs before the other side says it for us."', 'Pauline Jewett: "I would sign that. Who is taking it to the critic?"'] }],
      stories: [['story_1', 'The Globe and Mail', 'Peg Hollis, the member for Peterborough: press release "Sponsor a family"'], ['story_2', 'The Ottawa Journal', 'The 31st Parliament opens'], ['story_3', 'Toronto Sun', 'Gas tax']].map(([slot, paper, subject]) => ({ slot, paper, slant: 'Bay Street broadsheet: fiscal prudence, national unity, faint disdain', by: 'Murray Fennimore', date: 'Saturday 20 October 1979', subject,
        facts: ['the minister on the file is John Crosbie, Minister of Finance; the government\'s position: short-term pain for long-term gain', 'the Liberals: a tax on driving to work', 'the New Democrats: the companies should pay', 'prices up 9.9 per cent in a year; unemployment 7.2 per cent', 'the last Gallup poll: the Liberals at 43, the Tories at 33, the New Democrats at 18'], quotes: slot === 'story_1' ? ['Five neighbours, a spare room and a year of patience can save a family.'] : [] })),
      column: { by: 'Claudette Vachon', paper: 'Le Devoir', stance: 'Quebec nationalist intellectual: the referendum, the constitution, Ottawa\'s blind spots', voice: 'elegant, sceptical', subject: 'The Quebec referendum', facts: ['Every federal party says it wants a No; they do not agree on who should say so.', 'the Liberals: Who speaks for Canada in Quebec?'] },
      world: { facts: ['The Bank of Canada raised the Bank Rate to 13 per cent on Thursday; the dollar is at 85.1 U.S. cents.', 'Social Credit will hold its national policy convention on the weekend of 18 to 20 April.'] },
    },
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
