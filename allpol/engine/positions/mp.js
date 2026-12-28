// A member of Parliament (GAME-DIRECTION.md Appendix 2, and B11 for the rooms).
export const MP = Object.freeze({
  id: 'mp',
  claims: [
    { id: 'riding', label: 'The riding', side: 'home' }, { id: 'assoc', label: 'The association', side: 'home' },
    { id: 'house', label: 'The House', side: 'work' }, { id: 'file', label: 'The committee and the file', side: 'work' },
    { id: 'caucus', label: 'The caucus room', side: 'work' }, { id: 'press', label: 'The Gallery', side: 'work' },
    { id: 'home', label: 'Home', side: 'home' },
  ],
  chairs: [{ claim: 'riding', n: 3 }, { claim: 'assoc', n: 2 }, { claim: 'house', n: 2 }, { claim: 'file', n: 1 }, { claim: 'caucus', n: 2 }, { claim: 'press', n: 2 }],
  lever: 'vote',
  count: 'house',
  five: [
    { who: 'the deputy whip', looks: 'house' }, { who: 'the caucus chair', looks: 'caucus' }, { who: 'a committee chair', looks: 'file' },
    { who: 'the press secretary', looks: 'press' }, { who: 'the leader\'s secretary', looks: 'all', breaksTie: true },
  ],
  lose: ['committee', 'post', 'nomination', 'seat'],
  rival: { home: 'nomination', work: 'post' },
  next: ['prized_committee', 'parl_secretary', 'minister_of_state', 'minister'],   // rules/thresholds.js POSTS; in opposition a critic, for the second
  words: {
    project: 'move his wharf along', vote: 'your vote, or your voice in committee, when he asks', seat: 'speak for his seat on a committee', visit: 'a day of yours in his riding',
    file: 'take a file off his desk', cover: 'stand by him if he is blamed', credit: 'his name on the bill',
  },
  folders: ['riding', 'hill'],      // the riding staffer, and the Hill staffer (player.office.staff)
  rooms: [
    { id: 'lobby', name: 'The Members\' Lobby', binds: false }, { id: 'caucus', name: 'The caucus room', binds: true }, { id: 'gallery', name: 'The Press Gallery', binds: false },
    { id: 'office', name: 'The constituency office', binds: false }, { id: 'chateau', name: 'The Château Laurier', binds: false }, { id: 'floor', name: 'The convention floor', binds: false },
    { id: 'wellington', name: 'Wellington Street', binds: false }, { id: 'work', name: 'The committee\'s room', binds: false },
  ],
});
