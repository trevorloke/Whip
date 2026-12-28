# The price of a vote: rules to build

> A copy of the tested paper. Where `../GAME-DIRECTION.md` says something else (its section B5 and Appendix 1), the direction wins. The owner has decided the open questions that stood at the end.

The rules below are the ones that were tested (the second frozen set, checksums in `out/frozen-2.txt`). The working code is `rules.mjs` (the rules), `issues.mjs` (the table of what each bill does to each kind of riding), `players.mjs` (the rival, your colleague, the whips' offices, the count a player is shown) and `bench.mjs` (the order of play). Where this page and the code differ, section 19 says so. How well the rules did is in `REPORT.md`.

## 1. In short

Before a close vote there are three evenings. Every member has a number on one line: above +10 he votes Yea, below -10 he votes Nay, between the two he stays away. You spend hours to learn where a few members stand and to push them. So does a named rival on the other side. A colleague on your side works too, with fewer hours. Some pushes are paid for now, in hours; the strongest are promises, paid for later. After the vote the game counts again as if you had stayed silent, so it can say truthfully whether you changed the result.

## 2. Words

- **Points**: places on a member's line. Never shown to the player.
- **Side**: +1 if the player wants the Yeas to win, -1 if the Nays. It follows the party's line. A party told to abstain wants the government to survive.
- **Margin on paper**: Yeas less Nays if the bells rang now, with no surprises.
- **Own whip's office**: the player's party's whips, who work with or without the player. The other side has one too.
- **Rival**: one invented person who works for the other side.
- **Colleague**: one invented person who works for the player's side, beside him or without him.
- **Evening**: a round, not a real clock. Nothing is timed.

## 3. State

Add to the save. All of it is plain data.

```
state.count = {
  v: 1,
  word: 50,                       // 0-100: what your word is worth
  standing: 50,                   // 0-100: credit with your own whip's office
  shut:   { npcId: week },        // door shut to you until this week
  watch:  { npcId: week },        // his own whip watches him until this week
  met:    { npcId: n },           // promises kept to him; his wants are dealt again each time
  known:  { 'parl|npcId': n },    // you have sounded him out (n = met at that time)
  rival:  { parl, npcId, style, word: 55, standing: 60, trust: {}, promises: [], shut: {} },
  mate:   { parl, npcId },        // your side's own fixer; his word (50) and standing (55) start fresh each vote
  work:   { voteId: Contest }     // votes being worked now; removed after the bells
}
Contest = { side, evening: 0..2, spent, pairs: {'1': 0|1, '-1': 0|1}, lent: 0|1, sounded: [npcId],
            pushes: [ { to, by: 'you'|'mate'|'rival'|'whip+'|'whip-', k, kind, n, evening, heardByYou, heardByRival, back } ] }
```

Use what exists for the rest:

- Trust is `state.npcs[id].rel.trust` (0-100, starts at 40).
- Favours owed to you are `rel.owedToPlayer`. At most 1 counts for each member here.
- Promises go in `state.player.promises`, with these fields added: `src: 'count'`, `kind`, `vote`, `cost: {h, s}`, `calledFor`. A new status, `lapsed`, joins `open`, `kept` and `broken`.

A member's number is not saved. It is worked out again from the seed each time, so the save stays small. Every chance draw is keyed: `rngFrom(state.seed, purpose, voteId, memberId, evening)`. The order of clicks must never change a draw.

**New data file** `data/count-issues.json`: the table now in `issues.mjs`. For each of 23 issues and 16 standing bills, estimates and motions: which of the six ideology axes it touches, and which kinds of riding gain or lose (-15 to +15) with a short reason ("the price of moving grain"). These figures are my judgement from the period. They need a reader who knows the ridings.

## 4. How a member's vote is decided

`S = line + own view + riding + fear + pushes`. Yea is positive.

**Line.** Yea +, Nay -, free or abstain 0. The size is

`48 + loyalty + (leader's security - 70) / 6 + 10 if watched`, never less than 12.

Use 52 in place of 48 on confidence, and 42 in committee. Ministers, party leaders and House officers always vote the line and cannot be worked.

**Loyalty** is dealt once a Parliament: a normal draw, mean 0, spread 5. Traits add: loyalist +10, cautious +5, maverick -12, gambler -5, proud -3.

**Own view.** `sign x (0.35 x d + draw)`. `d` is how far his ideology is from his own party's average on the bill's axes, turned so that plus means "agrees with this government". The draw has spread 9 and is fixed for that member and that issue for the whole game. `sign` is +1 on the government's business and -1 on an opposition motion. On a free vote, measure from zero, not from the party's average.

**Riding.** `sign x (0.9 x table value x (0.6 + 0.5 x M) + draw)`. The draw has spread 5 and is fixed for that riding and issue. `M` is how unsafe the seat is, from the last election's margin in points:

|Margin|under 5|5 to 10|10 to 18|18 to 30|30 or more|
|---|---|---|---|---|---|
|M|1.3|1.0|0.7|0.45|0.3|

**Fear of an election**, on confidence only, always toward keeping the government. Take the last margin plus the party's change in the polls since the last election: under 0, 26 points; under 5, 20; under 10, 11; under 16, 5. Add 6 if the last election was under 40 weeks ago. Government members feel 0.4 of it.

**Free or independent members** also get a draw with spread 8 on each vote.

**The three answers.** `S > 10` Yea. `S < -10` Nay. Otherwise he stays away. For a party told to abstain the edge is 10 + 0.45 x the base hold (48 or 52), about 32 to 33, so it takes more to move him either way.

**Known absences**, announced at the start: 5 in 100 on ordinary votes, 1.5 on confidence (2.5 for the government's side). One in five of these can be brought back.

## 5. Who can be moved, and why it is never everybody

Most members sit 25 or more points from a change. One push is worth 5 to 40, and each later push on the same member is worth less. On a close vote the median was 23 of 282 within 20 points of a change (2,213 floor and free votes, 120 seeds). The careful computer player could afford to work two or three of them.

**Each member has**, dealt from the seed once a Parliament:

- **A first and a second want**, from the seven kinds in section 9. The odds follow his riding, margin and traits (weights in `person()`). A new pair is dealt after you keep a promise to him.
- **At most one thing that puts him off.** "Will not be seen to gain": a project or a committee seat sends him 8 points away. "Will not be pushed": pressure at home sends him 10 points away, and steadying him works at 0.3. Odds 14 and 28 in 100, or 34 and 21 if he is an honest broker or has integrity over 78. A member whose first want is a project or a seat never has the first one.

## 6. Which votes are open

A vote is open to work if the margin on paper is within **5**, or within **8** on confidence. A free vote is always open. (When your side wants the Yeas, take 1 from the margin first, because a tie loses.) All others are shown as settled, in one line. Show at most three open votes a fortnight, heaviest first.

**The House leader must be allowed to call votes he may lose.** Today `HOUSE.callMargin` is 2, so no close government bill is ever called. Set it to **-8**. Without this change there is no game here.

## 7. An evening, in order

1. Each side's own whip's office steadies one doubtful member of its own (section 11).
2. The two sides work. **The side that wants the Yeas goes second**, because the mover has the last word. The player is told which it is. On the player's side the colleague goes first and says what he did, then the player.
3. What was heard: each push has a chance of reaching the other side: 60 in 100 if it was on their own member, 25 if not.

Three evenings, then the bells. The player has at most **5 hours an evening**. The tests gave him **14 hours a fortnight** for all of this, promises included. Hours come out of the same 224 as everything else. If the player does nothing, the evenings run without him when the turn ends, and his colleague works alone.

## 8. The moves

`fade` = 1, 0.65, 0.35, 0.2 for your side's first, second, third and later push on that member. `W` = your word / 50, between 0.25 and 1.1. You may use each kind of move once on a member in a vote.

|Move|Hours now|Points toward you|Limits and cost|
|---|---|---|---|
|**Sound him out**|1|none: shows his lean, both his wants, what puts him off, and who has been to see him|If your word is under 50 he tells you less (section 13)|
|**Argue**|2|`(7 + up to 14 of 0.7 x (his view and fear on your side) + (trust - 40)/8) x fade x W`, at least 1|Best on somebody who half agrees|
|**Promise**|2|`value x match x belief x fade`|Section 9. Owed only if he moves|
|**Call in a favour**|1|`32 x fade`|Needs a favour owed. Uses it up|
|**Press him at home**|2|`(14 + 1.6 x his riding's interest on your side) x M x fade`, at most 32|Not on the last evening. Trust -8. If his riding is more than 6 points against you: -6 instead|
|**Steady your own**|2|`14 x W x (0.5 + standing/100) x fade`|Own party only|
|**Bring back an absent friend**|2|He votes: 85 in 100 from Ontario or Quebec, 65 from farther|Standing -3. Only those who can come|
|**Pair**|1|18, and it can only bring him as far as staying away|Other side only, and only a member within 36 points of the middle will agree. One a side a vote, and only if you have a known absence. Not on confidence. Word 40 or more. Standing -2|

**A good turn**, in a fortnight with hours to spare: 4 hours for a member you have sounded, trust +8 and one favour owed. Word 25 or more. Hold at most five favours.

## 9. Promises

|Kind|Value|Cost to keep|Due in|
|---|---|---|---|
|A project for the riding (government side only)|36|8 hours, 6 standing|13 weeks|
|Your vote when he asks for it|36|your vote, 8 standing|26 weeks|
|A seat on the committee he wants|34|2 hours, 10 standing|10 weeks|
|A day in his riding|30|10 hours|8 weeks|
|His file off his desk|27|6 hours|4 weeks|
|Cover if he is blamed|27|3 hours, 4 standing|2 weeks|
|His name on it, not yours|22|3 standing|1 week|

- **Match**: 1 for his first want, 0.7 for his second, 0.35 for anything else.
- **Belief**: `(half your word + half his trust) / 48`, between 0.25 and 1.15, then less 5 in 100 for each promise you still owe, never below half.
- **He delivers first.** You owe it only if he moved your way at the bells, or already stood with you and stayed. If he did not, the promise is void and nothing is lost.
- **Your vote when he asks.** On a later open vote where his party is on the other side, 45 times in 100 he asks. Keep it: you vote his way, which costs your side two, and your whip notes it. Refuse: broken. Not asked within 26 weeks: lapsed.
- **The player keeps or breaks each one on purpose.** On the due date an unkept promise is broken. The desk shows it in the fortnight before. The game never keeps one for him.

**What follows**

|Event|Your word|His trust|Also|
|---|---|---|---|
|Kept|+3|+12|If trust is now 60 or more, he owes you a favour. His wants are dealt again|
|Broken|-14|-30|Trust -8 with every member of his party from his region. His door is shut 26 weeks, to everything except pressure at home|
|Lapsed|0|0|He mentions it once|

**Standing** returns 2 a fortnight up to 60. A worked vote won gives +1.5, lost -0.5.

**A member who voted off his line after being worked** is watched by his own whip for 26 weeks (+10 hold).

## 10. The rival

**Who.** One invented person for each side that opposes the player, made with `generateNpc`, new each Parliament. Never a real person. He has a name, a face, and one of three styles that the player can learn:

|Style|Steady|Promise|Argue|Press|Fetch|Breaks his promises|
|---|---|---|---|---|---|---|
|Steady hand|1.5|0.8|1.0|0.6|1.2|8 in 100|
|Raider|0.8|1.1|1.2|1.4|1.0|25 in 100|
|Paymaster|0.9|1.6|0.8|0.8|1.0|45 in 100|

**Hours, which are the difficulty setting.** Normal: 3 an evening, 4 on confidence, money bills and third readings. Hard: 4 and 6. Easy: 2 and 2. Every move he uses takes 2 hours, so Normal is one move on small nights and two on big ones.

**How he chooses.** He keeps the same kind of count the player is shown, with his own errors (section 13). He really knows the wants of 60 members in 100; for others he guesses. For each member within 30 points of the edge and each move he can pay for, he works out how much his chance of winning would rise, times the style number, divided by hours, times (1 + a draw with spread 0.25). He takes the best, and repeats while hours last. He stops if his chance is over 98.5 or under 1 in 100, or if nothing helps by 0.002 an hour.

He uses only steady, argue, promise, press and fetch, by the same rules as the player. He has his own word, trust and promises. When he breaks one, that member's trust in him falls, and his promises are believed less. The player can hear of it.

**Left out, because it was not tested:** a rival who bids for the player's own vote. It is worth trying once this works.

## 11. Your colleague, and the whips' offices

**The colleague** is the player's side's own fixer: invented, made with `generateNpc`, new each Parliament. He plays by the rival's rules in the "steady hand" style with **2 hours an evening**, so one move. He works on every open vote, whether or not the player does. The player always sees his moves. His promises are his own to keep.

He is needed. In the first version a silent player's side had nobody, and governments fell almost at once (see the report). He also lets the same world run fairly for a reporter or a mayor, who never works a vote: then each side has its fixer and the player none. In that case give both fixers the rival's hours, so the world does not lean (not tested).

He is a person the story can use: the one who wants the same post, or who takes the credit.

**The whips' offices.**

Each evening, for each side: 2 hours, one "steady" of `14 x fade` (x 0.3 if he will not be pushed) on the member of its own party it believes is nearest to 2 points inside the edge. Its reading has an error with spread 8. It leaves alone anybody more than 18 points safe or 14 points gone. Any party's office will do this without a player.

## 12. The bells

For each member: add a last thought (spread 5), then a surprise absence (1 in 100; 0.3 on confidence), then read the three answers. Ministers, leaders, officers and the player have neither. The player votes as declared, or with his line if he has not declared. A tie is lost: the Speaker keeps things as they are.

**Then count again without the player.** Copy the contest as it stood on the first evening, run three evenings with the player silent, and ring the same bells with the same draws. The colleague and the rival still work, so this is a fair comparison. (Say "without your calls", never "in another world".) If the two results differ, the player changed the result. Both counts together took about a hundredth of a second a vote on this machine.

## 13. What the player sees, and what stays uncertain

**Nothing here is a number of points, a percentage or a form.** The sheet is the whip's canvass card: paper, pencil, five names.

**The five names** are those nearest to a change of mind that would help, by the player's own reading; one or two may be absent friends. Any other member can be looked up. (Held-out test, 120 seeds: with five names the careful player won 74.6 in 100, with everybody 76.9. In tuning, three names cost him about 6.)

**A lean in words**, from the player's side:

|Points toward you|Words|
|---|---|
|over 30|Firm with you|
|10 to 30|Leaning to you|
|-10 to 10|In the corridor (will stay away)|
|-30 to -10|Leaning to them|
|under -30|Firm with them|

**How sure** is shown by the pencil. Faint: "they say". Plain: "your whip says" (own party). Ink: "he told you himself". The errors are 11, 6 and 3 points. A reading is always pulled toward what his whole party does: `party mean + k x (reading - mean)`, `k = spread² / (spread² + error²)`. If your word is under 50, add 0.12 for each point below to the error of a sounding.

**The count** is one sentence and one bar with a soft edge: "If nothing changes, the bill is lost by about two." Work it out from each member's chances, not from his most likely answer. Then allow for the rival: take off 0.4 for each evening he still has and 0.5 for hope, and widen by 1.6. With that allowance the count was honest (see the report). Without it, it was not.

**A move, before it is made**, in words: "Should be enough" (the member changes his answer at least 75 times in 100), "Might be enough" (35 to 75), "Not enough alone". Beside a promise, always the price and the date: "You would owe him a day in Kenora by 14 December."

**What the player hears of the rival**: "Two Liberals say Mr. Laframboise has been to see them." Only what was heard in step 3 of an evening, or told in a sounding.

**What nobody knows**: the last thought, who is caught in the snow, what the rival did unheard, and whether an invented member will tell you he has changed his mind. A real member who agreed and then changes his mind always says so to your face. If it is his last thought, he finds you before the bells and tells you.

**Phone (390 wide), top to bottom**: the sentence; the bar; five names, one line each, with a lean word and a face; tap a name to open his card with at most four moves on it and "more"; hours left tonight; one brass button, "Call it a night". By keyboard: arrows move along the names, Enter opens, 1 to 9 choose a move, N ends the evening.

**After the bells**: three lines before anything else. The result. Whether you changed it. What you now owe and to whom.

## 14. What the engine must record

On the division record (`state.house.divisions[n]`), for a worked or open vote:

```
count: { side, paper, margin, without: { yeas, nays, carried }, changed: true|false,
         openOdds, lastOdds,              // the sentence shown at the start and before the bells (0-1)
         rival: npcId, hours, lent: npcId|null,
         yours: [ { to, k, kind, evening, from, to2, did } ],      // from / to2: 'yea'|'nay'|'away'; at most 8
         his:   [ { to, k, kind, evening, did, heard } ],          // at most 8
         refused: [ { to, why: 'bought'|'pushed'|'riding'|'shut' } ],
         owed:  [promiseId], turned: npcId|null }                  // turned: the one member whose answer alone decided it
```

Keep the lists on the last 40 worked votes, then only `side, paper, margin, without, changed` (`compact.js`). About 700 bytes each by my estimate.

Also:

- **Memory** (`addMemory`) for each member worked: kept +4, broken -10 and public, "came to you before the vote on C-14 and you gave him nothing" 0. Tag `count`, with the vote id, so that he can name it later.
- **Log**: `count_changed`, `count_saved`, `count_lost`, `promise_kept`, `promise_broken`, `vote_lent`, `rival_broke_word`.

**Who reads it**

- *The review* leads with `changed`. "The bill passed 139 to 137. Without your two calls it would have lost by one." If false, it says who did decide it, or that nobody could have.
- *The papers* get facts only: the result, who broke ranks, who was absent, and the player's part if a push was heard. They never print a price for a real member. They may say he "was seen with" the player.
- *People later*: the member, his friends in the region, the rival and the whip each have a line that names the vote. The strongest memory opens the next talk.
- *The book*, always one tap away: "Words given and owed", both ways, with dates.

## 15. The files it touches

|File|Change|
|---|---|
|`engine/count.js` (new)|All of the above, as pure functions, from `rules.mjs` and the rival, colleague and whips from `players.mjs`|
|`data/count-issues.json` (new), `engine/data.js`|The table, and loading it|
|`engine/rules/balance.js`|A `COUNT` block with every number here. `HOUSE.callMargin: -8`. `npcAttendanceBase`, the two confidence attendances and `whipHourAbsenceCut` are no longer used outside the historical replay|
|`engine/house.js`|`division()`: unless `historical`, take each member's vote from `count.bells()`. The test copy shows where (`allpol-copy/engine/house.js`, marked "prototype hook"). `routineDivision()` and `confidenceVote()`: write the `count` record. `partyLine()` is unchanged and stays the one source of the line|
|`engine/legislation.js`|`callBill()` uses the new margin. The committee stage holds a counted vote (section 16)|
|`engine/turn.js`|Step 7: count promises that fall due. Step 10: run any evenings not played, then the bells|
|`engine/conversations.js`|`checkPromises()` handles `src: 'count'` by section 9, not by the old trust ranges|
|`engine/confidence.js`|Accords stay. They change the line, and the line feeds these rules. Do not also move single members of a party that has an accord|
|`engine/discipline.js`|A lent vote goes through `noteVote()` like any vote off the line|
|`engine/npc.js`|`addFavour`, `addMemory`, `generateNpc` (the rival and the colleague)|
|`engine/api.js`, `engine/views.js`|`countView(voteId)`, `countMove(voteId, npcId, {k, kind})`, `countNight(voteId)`, `keepWord(promiseId)`|
|`engine/state.js`, `engine/save.js`, `engine/compact.js`|New save version; an old save starts with `word: 50` and an empty book|
|`engine/history.js`, `engine/newsdesk.js`, `engine/press.js`|Read the record|
|`engine/aides.js`|Fast-forward (section 17)|
|`ui/screens/house.js`, `ui/news/hansard.js`|The sheet, the bells, the three lines after|

`countView` returns: `{sentence, low, high, need, evening, hoursLeft, lastWord: 'you'|'them', names: [{id, lean, sure, wants, putsOff, askedBy, moves: [{k, kind, label, hours, guess, owe}]}], heard: [...], owed: [...]}`. Every string is ready to print. No points in it.

## 16. A majority House: the same count, upstairs

A majority government rarely loses on the floor, so close votes dry up. When a fortnight has no open vote on the floor and a government bill is before the House, its **committee** votes. Twenty members, seats by party strength, the government holding 11 or 12. Hold is 42. Everything else is the same. Weight 0.8. A lost committee vote amends the bill or sends it back; it does not bring the government down. The same members sit on that committee all Parliament.

Use the same rules for a vote in caucus or on a riding executive before the House first sits. **This was not tested.** It is how the player could meet the count in the first turn.

## 17. The eleven positions, rank, fast-forward, the AI

- **A member** does all of the above. A minister, whip or leader has the same moves; more hours an evening is the only difference I would try first (not tested).
- **A staffer** runs the sheet for his member and spends his member's word. **A lobbyist** works for a client on one bill: no "your vote", no "steady", no pair. **A reporter** can only sound people out, and publishes a count that can be right or wrong. **A senator** does it in the Senate. The others see the count and may be asked for help. Where there is no vote to lend, leave that kind out and deal another want. None of this was tested.
- **Fast-forward.** The aides work no votes for you. The two whips' offices, the rival and the colleague go on. Promises due are listed first, and the clock stops for one that would break.
- **The AI** may say the member's refusal or acceptance in his own voice, from the facts in the record. It never sees or sets a number. With no AI, the lines come from the phrase tables. The player is never told which.

## 18. Real people

- A real member may refuse, bargain in public matters, vote against his party, stay away, or change his mind and say so.
- He is never shown taking money, a job or a private gain for a vote, and never breaks his word in secret. An office offered for a vote is an offence in Canadian law. That is why the list has "a seat on the committee he wants" and not "a post".
- The wants in the test are dealt by the seed. For a real member the card says what he would like *in this game*, never that he held out for it in life.
- The rival, anything secret and anything shabby belong to invented people.

## 19. Where the tested code differs from this page

1. In the tests pressure at home worked at once. The page keeps that.
2. The tested rival and colleague could offer a project from the opposition side. The build should not allow it. With that corrected, on 60 tuning games, silent, cheapest and careful players won 54, 69 and 78 in 100, against 54, 70 and 79.
3. The tested pair was offered only on members it could work on, which gives a hint away. The build should offer it and let him say no.
4. In the tests, a member of a party that abstains could be worked by both sides like any other. The page keeps that.
5. The rival's own broken promises were drawn by chance, not chosen.
6. The importance of votes in the tests was 3 for confidence, 1.5 for money and third readings, 1 for other bills, 0.8 in committee, 0.7 for opposition motions. It is used only to rank votes and to score the computer players.

## 20. Tests to write

1. The same seed and the same choices give the same result, whatever the order of screens.
2. The historical replay of 13 December 1979 is untouched.
3. A silent player and "count again without the player" give the same result, always.
4. A promise to a member who did not move is never owed.
5. No vote, card or paper shows a real member with a price, a job or money.
6. Over 40 seeds and three years, on Normal: a silent player wins 45 to 60 in 100 close votes; the careful computer player 70 to 84; random play is not below silence by more than 3; the liar wins fewer than the careful one; what the count shows as 80 to 90 in 100 happens 70 to 95.
   Over 20 seeds of whole games: count how many governments fall by week 30, silent and careful, and compare with the report.
7. The sheet fits 390 pixels with five names and no sideways scrolling, and every action works from the keyboard.
