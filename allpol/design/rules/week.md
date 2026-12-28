# The week that does not solve itself: rules to build from

> A copy of the tested paper. Where `../GAME-DIRECTION.md` says something else (its section B9 and Appendix 1), the direction wins.

This is the build document. `REPORT.md`, in the same folder, says how well these rules did when tested.

Every rule here for a **Member of Parliament** and for a **candidate without a seat** has been run on the real engine. Rules for the other nine positions (section 9) are a mapping only and have not been run. Anything else not tested is marked **[not tested]**.

The working code is in this folder. `rules.mjs` holds every number. `model.mjs` holds the formulas as pure functions. `week.mjs` joins them to the engine. A programmer can move the three files into `allpol/engine/` nearly as they are.

---

## 1. The idea in one page

- A week has 112 hours. **Seven claims** want them: the riding, the association, the House, the committee and the file, the caucus room, the Gallery (the press), and home.
- Each claim says how many hours it wants this week. In a sitting week the seven together want 130 to 155. You have 112 or fewer.
- Give a claim what it asks and it holds. Give more and it rises. Give less and it falls. About 20 hours moved from one claim to another is worth 8 points in a turn.
- **A claim that stands high asks for more.** Success costs hours. That is why no plan stays good for ever.
- Your two staffers disagree. Each hands you a week for their own side. Each card shows what it gains, what it costs and who gains if you take it.
- What you hold has **a line and a clock**. Fall under the line for six weeks and it goes to a named person. Every loss says why, in hours. Every loss has a way back.
- Too little rest makes you tired. Tired means fewer hours, weaker work and worse odds, and the desk says so.

---

## 2. State

One new record, `state.player.claims`. Plain JSON.

| Field | Type | Meaning |
|---|---|---|
| `v` | 1 | version of this record |
| `give` | `{riding, assoc, house, file, caucus, press}` | hours the player gives each claim this turn (same for both weeks). Home is what is left |
| `worn` | `{claim: 0..8}` | weeks in a row a claim has been pushed |
| `strain` | 0..100 | tiredness. Starts at 12. Copied to the old `meters.stress` each week |
| `laidUp` | weeks left | above 0 when the player is ill from overwork |
| `fixtures`, `next` | list of `{id, week, claim, hours, swing, name}` | this turn's set-pieces, and next turn's in pencil |
| `nextPhase` | `sitting`, `recess`, `campaign` | what next turn is |
| `held` | list of `{post, tier, claim, label, clock, warned, since, review}` | what the player holds. `clock` counts weeks under the line. `review` is the week of the next shuffle |
| `challenger` | `{id, name, s, bias, quietTo}` | the local rival for the nomination. `s` is strength, 0..100 |
| `meeting` | `null` or `{week, push, kind}` | a nomination meeting that has been called. `kind`: `challenge`, `writ`, `again` |
| `nomination` | `held` or `lost` | |
| `lostNomWeek`, `lostSeatWeek`, `lostCommittee`, `lastLost` | week, or `{tier, week}` | for the way back, and for "how long it took" |
| `hillRival` | `{id, name, s, bias, form}` | the colleague who wants the same posts |
| `friend` | `{id, name, t, lost, lostWeek, favour, nextFavour}` | one friendship. `t` is trust, 0..100 |
| `remembered` | 0..100 | what the riding remembers of you: a slow average |
| `nextOpening`, `committeeFrom`, `nextOffer` | week | when each may next happen |
| `lastWeek` | asks, given, counted, movement | for the desk and the wrap |
| `hist` | last 26 weeks | `{week, ask, gave, travel, usable, L, strain}`. The evidence for every sentence |
| `story` | last 400 entries | section 8 |
| `elections` | list | `{week, was, seat, ran, pts, margin, L}` |

`bias` for each rival is drawn once per game: normal, mean 0, spread 6. It makes some challengers hungrier than others.

### Who the people are

- **Challenger**: the engine's existing invented person `player.people.local_rival`. May be ambitious, sly and angry.
- **Hill rival**: a real colleague of the same party and region (or an invented one if there is none). Only ever does lawful things: stands for a post, wins it, speaks in your place. **Leave out ministers, party leaders, the Speaker and anyone who already holds a post above the one in play.** The prototype did not, and once sent a senior minister after a minor caucus job.
- **Friend**: an invented person who works for the party on the Hill. Never a real person, because a friendship that cools is a private matter we may not invent about a real one. In code: `generateNpc(state, world, {role: 'caucus_organizer', kind: 'party', region, party})`.

### The seven standings are the engine's own meters

| Claim | Meter | Attribute that helps | Side |
|---|---|---|---|
| The riding | `local` | retail | home |
| The association | `association.health` | organization | home |
| The House | `whip` (read as (whip + 100) / 2) | oratory | Hill |
| The committee and the file | `leader.competence` | policy | Hill |
| The caucus room | `caucus` | backroom | Hill |
| The Gallery | `press` | media | Hill |
| Home | `family` | none | home |

---

## 3. The numbers

All of them live in `rules.mjs`. Nobody should put a number anywhere else.

### Hours each claim asks for when it stands at 50

| | Riding | Assoc. | House | File | Caucus | Gallery | Home |
|---|---|---|---|---|---|---|---|
| Member, House sitting | 28 | 11 | 22 | 18 | 11 | 8 | 32 |
| Member, recess | 38 | 13 | 0 | 13 | 8 | 8 | 32 |
| Member, campaign | 62 | 8 | 0 | 0 | 4 | 10 | 30 |
| Candidate, not in a campaign | 38 | 16 | 0 | 0 | 11 | 10 | 32 |
| Candidate, campaign | 64 | 10 | 0 | 0 | 4 | 10 | 30 |

A candidate also gives **14 hours a week to earning a living**, outside a campaign. Members pay **travel** from `world.ridingById[id].travelBand` in a sitting week when riding and association together get 6 hours or more.

---

## 4. The formulas

Read `L` as a claim's standing, 0 to 100.

### 4.1 What a claim asks

```
ask = base × (0.10 + 0.90 × L / 50) + duty + set-piece hours + favour
```

- At 0 a claim asks a tenth of its base. At 50 it asks its base. At 100 it asks 1.9 times its base.
- `duty` is what the posts you hold add to their own claim: committee seat 2, small caucus post 3, tier 1 post 6, tier 2 post 12 (10 after your staff's help), tier 3 post 18 (14 after help). None in a campaign.
- `favour` is 8 hours on the caucus claim in a week your friend asks for something.

### 4.2 Hours that count

```
base'   = base + duty + set-piece + favour
own     = ( min(h, base') + max(0, h − base') × fresh ) × skill × work
counted = own + staff
skill   = 0.85 + 0.03 × attribute          (attribute 1 to 10)
work    = 1, 0.96, 0.90 or 0.80            (section 4.4)
staff   = 6 + staffer's skill              (riding staffer on the riding; Hill staffer on the file,
                                            or on the Gallery for a candidate)
```

### 4.3 Repeating yourself, shown

- A week in which you give a claim 1.25 times its base (with duty) or more adds one to `worn`. Any other week takes one off.
- `fresh = max(0.40, 1 − 0.08 × worn)`. It applies only to hours **above** the base.
- The claim shows it from the first week: "Third week running. Extra hours count 76 per cent."

### 4.4 How a claim moves, and tiredness

```
change in L for the week = rate × (counted − ask), held to between −6 and +6
rate: riding 0.20, association 0.30, House 0.20, file 0.22, caucus 0.30, Gallery 0.30, home 0.20
```

The House claim moves `whip` by twice this, because that meter runs from −100 to 100.

```
change in strain = 0.45 × (32 − hours at home) − 1, held to between −10 and +9
```

If home stands under 30, an hour at home rests you only three quarters as well.

| Strain | Word on the desk | Hours lost a week | Work counts | Odds at a set-piece |
|---|---|---|---|---|
| 0 | Fresh | 0 | 100% | no change |
| 35 | Tired | 6 | 96% | −8 points |
| 55 | Worn out | 14 | 90% | −16 |
| 75 | Running on nerves | 24 | 80% | −28 |
| 92 | Laid up for 2 weeks | 56 | | health −12; strain set to 60 |

Half of any stress the rest of the game causes (a card, a lost vote) is added to strain.

### 4.5 Set-pieces

A set-piece is one thing on a date that wants you in the room: a plant-gate meeting, a minister before your committee.

- **When.** Sitting turn: one at home and one on the Hill. Recess: one at home (80 per cent) and one on the Hill (50 per cent). Campaign: one in the riding. They fall in the first week of a turn. They are drawn a turn ahead and shown in pencil.
- **Which claim.** Home: riding 3 in 5, association 2 in 5. Hill, sitting: file 2 in 5, House, caucus and Gallery 1 in 5 each. Hill, recess: file, caucus or Gallery, equal.
- **Size.** 8 to 12 hours. A swing of 6 to 9 points.
- **Made or missed.** You were there if the hours counted for that claim reach 90 per cent of its ask.
- **Chance it comes off** = 0.62 + 0.04 × (attribute − 5) + (L − 50) / 400 + tiredness, held to between 0.15 and 0.92.
- **It came off**: + swing × (0.70 + 0.0075 × Gallery standing). A press that knows you makes it count for more.
- **You were there and it fell flat**: a quarter of that.
- **You missed it**: −0.7 × swing. The rival on that side went in your place and gains 4 in strength.

Content needed: at least eight named set-pieces per claim, each with one line for each of the three results. The prototype has none of this text.

### 4.6 The two staff weeks

The riding staffer and the Hill staffer each make one. Rules for making them:

1. Keep 27 hours for rest, or 38 if strain is 50 or more.
2. For your own claims, weakest first, go for `ask + push × base × f`, where `f = (75 − L) / 25`, held to between −0.6 and 1. So a staffer pushes what is weak and only holds what is strong.
   - Riding staffer: riding push 0.28, association 0.40. In a campaign: riding 0.30 only.
   - Hill staffer: file 0.28, caucus 0.20, House 0.12. In a campaign: Gallery 0.20, caucus 0.20. For a candidate: Gallery 0.40, caucus 0.40.
   - If a nomination meeting has been called, the Hill staffer adds the association, push 0.30, first.
3. Spread what is left as an equal share of the **base** over the other claims (the Gallery at 0.9 of that share).
4. If hours are still over, raise the push until they are gone.

**Which card lies on top**: the riding staffer's in a campaign or when a nomination meeting is called. Otherwise the side whose set-pieces have the bigger swing. If equal, turn about.

**Nothing is booked.** If the player accepts neither and moves no hours, `give` is empty, the hours become rest, and every claim falls.

### 4.7 The price on the card

`forecast(M, plan)` runs the same formulas forward two weeks with average luck. The card shows whole numbers per claim. It is the true rule, not a hint, so the player can trust it.

### 4.8 The challenger at home

```
target = 92 − 0.65 × association − 0.45 × riding + bias
s moves one tenth of the way to target each week
```

- From week 14, if `s` reaches 58 outside a campaign, they **file**. A meeting is called for 8 weeks later.
- In a campaign, if `s` is 48 or more and polling day is more than 5 weeks off, they stand. The meeting is in 2 weeks.
- After you win a meeting, `s` drops to 18 and nobody may file for 52 weeks.

**The hall.** Your share of the vote, before luck:

```
50 + 0.5 × (association − 42) + 0.2 × (riding − 45) − 0.4 × (s − 50)
   + 0.06 per association hour given above the base since the meeting was called (at most 8)
   + 2 if your friend's trust is 60 or more, − 2 if the friend is lost
```

Luck is normal with a spread of 5. At 50 or more you keep it. The desk shows this number every turn: "If they voted tonight: you 46, Kowalski 54."

**If you lose it**: you still sit until the writ, and you are not on the ballot. You may take the ordinary way out that exists in the game already: sit and run as an independent, seek another riding, or join another party.

**Way back**: 16 weeks later, if the association stands at 42, members sign and a new meeting is called 8 weeks on.

### 4.9 The colleague on the Hill

```
target = 95 − 0.35 × file − 0.30 × caucus − 0.30 × House + bias
s moves one tenth of the way each week
form = normal, spread 7, drawn again after each opening   (a good or bad season; shown on the desk)
```

**An opening** comes in week 12 and then every 13 weeks, not in a campaign. The rung is the next one up from what you hold: small caucus post (tier 0.5), then critic, parliamentary secretary, regional chair or prized committee (tier 1), then front-bench critic for an opposition party (tier 2). Ministries stay with the engine's own cabinet code.

You are **not ready** if the post's claim is under its line (4.10) or the House is under 35. Then the rival takes it. Otherwise:

```
you   = 0.35 × post's claim + 0.20 × caucus + 0.25 × House + 0.10 × Gallery + 0.10 × file ± 3 for the friend + luck (spread 4)
rival = 46, 60, 66 or 70 (by tier 0.5, 1, 2, 3) + 0.25 × (s − 50) + form + luck (spread 5)
```

Higher wins.

**The shuffle.** Every 26 weeks a post of tier 1 or more is weighed again by the same formula. The holder gets no head start. The date is on the desk.

### 4.10 A line and a clock

| What you hold | Line (its claim must stand at) |
|---|---|
| Committee seat | 25 |
| Small caucus post | 32 |
| Tier 1 | 40 |
| Tier 2 | 46 |
| Tier 3 | 52 |

The House must also stand at 20 for all of them. Each week under adds one to the clock. Each good week takes one off. At 2 the desk warns. **At 6 it goes to the rival.** The clock stops in a campaign.

**Committee seats** are struck in week 20, for a member with file 25 and House 25. **Way back**: from 6 weeks after losing one, checked every 4 weeks: file 35 and House 35. **Way back for a post**: the next opening.

### 4.11 A friend's trust

- Trust starts at 55 and drifts toward caucus standing + 20: 12 per cent of the way each week going up, 6 per cent going down.
- Every 8 weeks the friend asks for a favour: 8 hours on the caucus claim that week. Kept: +10. Missed: −9.
- Under 25 the friend stops taking your calls. Back at 40, they come round.
- A friend is worth 3 points in a contest for a post and 2 in the nomination hall. A lost one costs the same.

### 4.12 Election night

Points added to the player's party in the player's riding (`extraPts` in the engine's own count):

```
name   = ( 0.3 × riding now + 0.7 × remembered − 59 ) / 2.6, held to ±10
ground = ( average weekly riding hours in the campaign − 64 ) / 4, held to ±3
press  = ( Gallery − 30 ) / 20, held to ±1
remembered moves 3 per cent of the way to the riding's standing each week, from 50
```

The engine already gives `(local − 50) / 8`, held to 6. Hand it the difference, so that the total is the sum above. One point is worth about one point of margin (measured, 70 games).

So a riding cannot be won back in the last month. Show "what the riding remembers" beside the riding's standing all the time, or the loss will feel like a trick.

After a defeat: posts and committee go. The challenger gains 10. If the association is under 40 or the challenger is at 60 or more, the nomination is lost too.

**Way back**: the nomination and the next election; or any by-election; or, from 26 weeks after defeat and every 13 weeks after that, if the caucus room stands at 38, a 35 per cent chance that the party finds you a seat to fight. A sitting member of your party retires and a by-election is called for 6 weeks later. (Retiring is lawful. The text must give no reason that reflects on the member.)

---

## 5. The order of things

**A turn opens** (`beginWeek`, first week of a pair): `openTurn` moves `next` into `fixtures`, draws the new `next`, and sets a favour if one is due.

**Each week**, inside `resolveWeek`:

1. The engine's fixed blocks run as now.
2. `resolveClaims`: work out asks, counted hours, movement, set-pieces, strain, the friend, both rivals. Write `hist` and `lastWeek`.
3. The engine runs the rest of the week as now (House, cards, events).
4. `settle`: the friend, lines and clocks, the shuffle, the committee, the opening, the nomination.
5. If there is an election: `beforeElection`, the count, `afterElection`.

All chance comes from the engine's seeded streams (`rngFor(state, 'claims-week')`, `'claims-settle'`, `'claims-fixtures'`, `'claims-seat-offer'`). The same seed and the same choices give the same game.

---

## 6. What this replaces

These must be switched off for a player who has the new record. If they stay, the old easy points drown the new rules: today every bar the staff's week touches climbs to near 100 by itself.

- Hour payoffs (`source: 'hours'`) on `local`, `association`, `whip`, `leader.competence`, `caucus`, `press`, `family`, `stress`. Other effects of an activity (money, casework done, promises kept, objectives counted) stay.
- Hidden weekly drifts, by reason: "No executive meeting this week", "Memories fade", "The riding expects more of a popular member", "Away in Ottawa", "A good week", "At national caucus", "Not at national caucus", "House duty done", "Long hours", "The absentee MP", and the penalty for old cases.
- The bonus for quarterly objectives: keep 35 per cent of it.
- The old hidden selection rounds for posts (`careerRounds`), for members only.
- The hidden repeat penalty (1, 0.7, 0.5, 0.35) in `resolveActivities`.
- The old hour budget cuts for stress. Tiredness does that work now, in the open.

**Activities stay.** They become how the hours of a claim are spent. `toActivities` in `week.mjs` turns claim hours into the engine's own activities, in the order below. The player may open a claim and change the mix.

| Claim | Activities, in order |
|---|---|
| Riding | casework, clinic, local events, door-knocking; in a campaign canvass, vote-pulling, endorsements, local media |
| Association | executive meeting, fundraising calls, membership drive, phone bank, nomination work |
| House | national caucus and House duty first, then extra House duty, whip duty |
| File | committee work, file study, briefing books |
| Caucus room | regional caucus, social circuit, a lunch with a mentor, regional tour |
| Gallery | a word with a reporter, language lessons |

**Side quests, lobbyists' promises and invitations** each name a claim and a number of hours. They are fulfilled by hours in that claim, like a set-piece. **[not tested]**

---

## 7. What the player sees

No form, no sliders in a table. It is the player's desk.

**The desk, from top to bottom on a phone 390 pixels wide:**

1. **The hours.** A brass tray with a number: "112 hours. You are tired: 106." Under it, one line: "They want 141."
2. **Two typed sheets, one from each staffer.** The top one is clipped over the other. Each has a name and a face, a title, a line in their own voice, and the price. Example:

   > **Diane MacLeod: Go home this fortnight.**
   > Riding up 10. Association up 2.
   > File down 8. House down 4. Gallery down 3.
   > You miss the energy committee on Thursday. Reimer will be there.

   > **Brenda Pelletier: Stay on the Hill.**
   > File up 10. Caucus up 1.
   > Riding down 10. Association down 3.
   > You miss the plant gate. Kowalski will be there.

   Two buttons each: **Take this week** and **Start from this one**.
3. **Seven folders**, one per claim. Each folder's tab shows its standing as a word and a number, an arrow, and "asks 28, has 12". Tapping opens it: plus and minus 1 hour, plus and minus 5, what the hours will do, and the activities inside. A worn claim has a coffee ring and the words "third week running: extra hours count 76 per cent".
4. **What you hold**, on small brass plates. Each has a line of text: "Regional chair. Safe." or "Regional chair. Under the line: 4 weeks left. Caucus room 36, needs 40." and "Weighed again in October: you 58, Reimer 61."
5. **The two who want it.** Two photographs side by side: the challenger at home, the colleague on the Hill. Under each, one true line: "Kowalski is signing members. If they voted tonight: you 46, Kowalski 54."
6. **Next fortnight, in pencil.** Its set-pieces, and what each will want.

**Words, not only colours.** Arrows and numbers carry the meaning. Colour helps.

**Keyboard.** Tab moves through the sheets, then the folders. Left and right change a folder's hours by 1, shift by 5. 1 and 2 take the first or second sheet. Enter opens. All targets are at least 44 pixels.

**When hours run over**, the folder that would take the last hour says who loses it: "Nothing left. From which?" It never cuts silently.

**A loss is a scene, not a line in a list.** The brass plate is unscrewed. The named person appears. One sentence says why, from `because()`. One line says the way back. Then the desk has a gap where the plate was. The gap stays until it is filled.

**Never shown:** whether the AI is on. If it is, it may write the staffer's line and the rival's line. It is given the numbers and may not change them.

---

## 8. What the engine records, and who uses it

`tell(state, kind, text, extra)` adds to `claims.story`. The extra fields matter more than the text: they let the review and the papers write their own.

| `kind` | When | Extra |
|---|---|---|
| `fixture_won`, `fixture_flat`, `fixture_missed` | a set-piece | `claim`, `d` (points), `minor: true` |
| `post_won`, `post_kept`, `post_missed`, `opening_unready` | an opening or a shuffle | `post`, `tier`, `loss: 'opening'` |
| `post_warning` | clock at 2 | |
| `post_lost` | clock at 6, or a shuffle | `loss: 'post'` or `'committee'`, `post`, `tier`, `to`, `how` |
| `committee_won`, `committee_passed` | | `back: 'committee'`, `after` |
| `challenge`, `nomination_won`, `nomination_lost`, `nomination_lost_again`, `reopened` | | `loss: 'nomination'`, `to`; or `back`, `after` |
| `seat_lost`, `seat_held`, `seat_offer`, `seat_won` | | `loss: 'seat'`, `why` (`vote` or `nomination`); or `back`, `after` |
| `friend_lost`, `friend_back` | | `loss: 'friend'`; or `back`, `after` |
| `laid_up` | strain at 92 | |

`loss` always names a thing lost. `back` always names a thing regained, and `after` is the number of weeks it took.

**The reason sentence.** `because(state, claim, 8)` reads `hist`: "The association asked for about 7 hours a week over the last 8 weeks and was given 2." The numbers are counted, not written. If the claim was given as much as it asked over those weeks, do not print this sentence: name the last missed set-piece and its week, or the week the standing fell under the line (see section 13, test 8). Every loss carries a reason or a name.

**The review of the turn** leads with the newest entry that has `loss` or `back`; then `post_won`; then the set-piece with the largest movement; then the largest movement of any claim, from `lastWeek`. It says what the player chose first and what followed second.

**The papers.** On `loss: 'seat'`, `loss: 'nomination'`, `post_won` and `post_lost` of tier 1 or more, `challenge` and `seat_won`, send one story to the news desk with the claim, the numbers and the names. The local weekly takes nominations and missed riding set-pieces. The Hill papers take posts and shuffles. A story about a real colleague may say only that they won, stood, spoke or were preferred.

**People raise it later.** Anyone whose claim was under-fed for 8 weeks may open with it. The number is in `hist`.

**The biography** takes every entry with `loss` or `back`, with its date.

---

## 9. The other nine positions **[not tested: starting values only]**

The same seven slots. Only names, meters and hours change. Each needs its own run before it ships. `patron.x` is the engine's existing `player.patrons.x`.

| Position | Home side | Hill side | First thing to lose |
|---|---|---|---|
| Senator | province (`profile`) 14, party at home (`partyBase`) 8 | Senate (`whip`) 20, committee (`leader.competence`) 20, caucus 14, Gallery 8 | committee chair |
| Party staffer | home riding 6, party 8 | principal (`patron.principal`) 34, file 18, caucus 12, Gallery 12 | the job: the principal lets you go |
| Party organiser | nominations 24, members (`partyBase`) 20 | director (`patron.director`) 22, caucus 12, donors 14, Gallery 4 | the region |
| Journalist | readers (`patron.readers`) 22, home town 4 | editor (`patron.editor`) 28, sources (`press`) 26, the Hill beat 16 | the beat, then the column |
| Provincial member | riding 28, association 10 | legislature (`patron.legislature`) 24, file 14, caucus 12, Gallery 8 | the critic's post |
| Mayor | town (`local`) 30, association 6 | council (`patron.council`) 28, budget 14, Ottawa (`caucus`) 8, local press 8 | the council vote, then the chain of office |
| Lobbyist | home town 4, party 6 | clients (`patron.clients`) 30, ministers' offices (`caucus`) 24, file 18, Gallery 6 | a client |
| Labour leader | locals (`patron.members`) 30, labour council 10 | bargaining (`groups.labour`) 26, Ottawa (`caucus`) 12, party 8, Gallery 10 | the presidency, at convention |
| Business leader | plant towns 10, donors 16 | board (`patron.board`) 28, chamber (`groups.business`) 16, ministers (`caucus`) 14, press 8 | the board's confidence |

Home (rest) is 32 in every row. The posts these positions can hold already exist in the engine as ladders. Each needs a line, a claim and a rival. The challenger becomes the invented person who wants that job.

**An independent**: the caucus room and the friend go quiet (ask 0, no movement). There is no nomination to lose, so the challenger instead takes the party's nomination and stands against you. The House asks 14, not 22. Election points as above, through the engine's existing independent vote.

**No riding chosen yet**: riding and association ask nothing until one is chosen.

---

## 10. Things asked for by name

Nothing is cut.

| Asked for | Where it goes |
|---|---|
| Eleven positions | section 9 |
| Conventions, bidding, the leadership vote | unchanged. A convention weekend is a set-piece of 20 hours on the caucus claim |
| Independent, expulsion, joining another party | unchanged. All three are now real answers to a lost nomination |
| Constituency office | it is the riding claim. The riding staffer's hours count there |
| The two staffers | the two weeks are theirs. Hiring a better one is worth hours every week |
| Travel time | charged in the 112, as now |
| Lobbyists, side quests | hours inside a claim, with a date |
| 112 hours; staff only propose; nothing booked | kept exactly |
| Fast-forward with aides | below |

**Fast-forward [not tested].** The aides run the top sheet at 0.8 of its hours' effect, attend no set-pieces, and answer letters as now. Fast-forward stops for: a warning on something you hold, a challenge, a meeting next turn, an opening next turn, an election. So it is safe for a few weeks, and costs you if you live in it.

---

## 11. Files touched

| File | Change |
|---|---|
| `engine/claims.js` (new) | `week.mjs` |
| `engine/claimsmodel.js` (new) | `model.mjs` |
| `engine/rules/claims.js` (new) | `rules.mjs` |
| `engine/effects.js` | `applyDelta`: return 0 for the muted payoffs; damp objective bonuses |
| `engine/activities.js` | `hoursBudget` returns `usable()`; drop the hidden repeat penalty |
| `engine/turn.js` | call `openTurn` in `beginWeek`; `resolveClaims` after `fixedBlockEffects`; `settle` where the committee is struck; skip `careerRounds` for members |
| `engine/continuity.js` | `tickElections`: `beforeElection` for the points, `afterElection` for what follows |
| `engine/office.js` | `proposeSchedule` returns the two staff weeks; `chooseAlternative` swaps them |
| `engine/api.js` | `setClaim(claim, hours)`, `takeWeek(id)`, `view('claims')` |
| `engine/aides.js` | fast-forward uses the top sheet; the new stops |
| `engine/state.js` | `SAVE_VERSION` 2: an old save gets `newRecord()`, its rival and friend, on load |
| `engine/press.js`, `engine/newsdesk.js` | stories from `claims.story` |
| `engine/biography.js` | entries from `loss` and `back` |
| `ui/screens/office.js`, `ui/screens/week.js`, `ui/screens/people.js` | the desk, the wrap, the two rivals |

The exact edits to the four existing engine files used in the test are in `build-patch.mjs`. Each is a few lines.

---

## 12. Awkward cases

- **Asked hours are given but the budget shrank** (tired since the plan was made): cut all six claims by the same share and say so on the wrap.
- **The hill rival or the challenger dies, retires or changes party**: pick another. Strength carries over at half.
- **A by-election win in another riding**: new association, new challenger at strength 25, nobody files for 30 weeks.
- **Player is a minister**: no committee seat. The clock and the shuffle apply to the ministry.
- **Player changes party**: caucus claim to 25, friend's trust −20, posts gone, nomination `lost` until the new association has a meeting.
- **A turn that resolves one week** (`pairsNext` false): everything runs once.
- **An empty `because`**: before 8 weeks have passed, use the weeks there are.

---

## 13. Tests to keep

Run these on the real engine whenever a number changes. At least 100 seeds of 60 turns. Never tune on the seeds used to check.

1. For the player who always accepts, the seven asks add up to more than the usable hours in 95 per cent of sitting turns. (Measured: 97. The first target was every test player. The Hill specialist reached only 73.)
2. Always accepting the top sheet finishes in the middle third of the test players. (Measured: 5.3 of 9.)
3. A player who compares the two sheets beats one who always takes the top one, in 7 of 10 games. (**Not met.** Measured: 61 of 100.)
4. A player who moves hours by hand and looks ahead beats it in 9 of 10. (Measured: 95 and 98 of 100.)
5. No fixed set of shares beats Accept on average over 12 seeds (`exploit.mjs`, 250 random plans).
6. No test player comes first in more than 6 games of 10. (**Not met.** Measured: the career planner, 74 of 100.)
7. The player who does nothing loses the seat at the first election, every time. (Measured: 97 of 97.)
8. Every entry with `loss` has a reason or a name in it. (Measured: yes, all 5,016.) No reason may say that a claim was given as much as it asked. When the counted hours round to the ask or more, name the real cause: the last set-piece missed on that claim and its week, or else the week its standing last fell under the line. (**Not met.** The prototype's reason was empty in 203 of 1,034.)
9. Same seed, same choices, same game.
