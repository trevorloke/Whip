# The music: thirteen pieces the owner chose, picked by the game to fit the scene

28 December 2026. This replaces the twelve-cue score of the plan (assets.json, "music") and section 11.3 of STYLE-2 where
they differ. The owner's answers are in `progress/listening.md`.

**No new music is written.** The owner's complaint about round one was sameness, and the cure was variety. The cues that
were still to be composed (order, night-shift, first-light, victory, defeat, in-memoriam, the-count) are dropped.
`wellington-street` and `desk-at-night` are taken out of the game. Two things that are sounds, not music, are still made:
the division bells and a news ident of a few seconds.

## The pieces

| id in the game | title | what it is | length |
|---|---|---|---|
| hill-1979 | The Hill, 1979 | the title theme | 1:06 |
| late-sitting | Late Sitting | fast swing; vibraphone and piano | 2:04 |
| backbench-boogaloo | Backbench Boogaloo | soul-jazz; electric piano, organ, congas | 2:18 |
| keep-on-burning | Keep On Burning | a real street brass band | 1:27 |
| dapper-dan | Dapper Dan | real hot jazz, six players | 1:15 |
| valse-soir-de-neige | Valse d'un soir de neige | café waltz; accordion, guitar, bass | 1:32 |
| claire-fontaine | À la claire fontaine | real strings and guitar, a song Quebec knows | 1:09 |
| allons-voir | Allons voir | real fast fiddle dance | 1:23 |
| westbound | Westbound, Day Three | driving road rock | 2:07 |
| arena-lights | Arena Lights | blues-rock shuffle, the hard one | 1:38 |
| prairie-highway | Prairie highway | two loud guitars, bass, drums, organ | 1:00 |
| sundown | Sundown | straight guitar rock, major key | 1:21 |
| hotcake-syrup | Hotcake Syrup | mid-tempo guitar rock, made in Vancouver | 1:23 |

The files are the ones the owner heard, **byte for byte**. They are in `assets/audio/music/`, with their sha256 in
`tests/audio/files.test.js`. (The page they were chosen on is gone; it stands in commit 5b1921d.) Do not re-encode, trim, loop or
"improve" them. They are 2 dB louder than the title theme: put `gain_db: -2` in the record and turn them down in the player.

## What plays where

Pools are in order of fit. "Under" is 8 dB below "front".

| scene | pool | level |
|---|---|---|
| title; oath | The Hill, 1979 | front |
| builder | nothing until a name is typed; then Backbench Boogaloo; once a home province is chosen, the next piece comes from that province's road pool | under |
| working screens by day (hill, office, messages, people, polls, board, thread, institution) | Backbench Boogaloo, Dapper Dan, Hotcake Syrup; with a Quebec seat also À la claire fontaine | under |
| the same screens at dusk and at night | Late Sitting; Valse d'un soir de neige (first from November to March); Sundown (May to September) | under |
| house, outside Question Period | the room alone by day; Late Sitting in an evening sitting | under |
| question-period, division, newsstand, paper | none: the room carries it | |
| broadcast, studio | the news ident, then none | |
| travel and campaign in Quebec, and in francophone ridings of New Brunswick and Ontario | Allons voir, À la claire fontaine; Valse d'un soir de neige in the evening | under; front on arrival |
| travel and campaign in the Prairies and British Columbia | Westbound Day Three, Prairie highway, Sundown | the same |
| travel and campaign in Ontario and the Atlantic | Hotcake Syrup, Sundown, Westbound Day Three | the same |
| travel in the North | the wind and the room; no music | |
| a rally or a leader's tour stop | Arena Lights, Keep On Burning | front |
| convention | Keep On Burning on the floor; Arena Lights on a leadership ballot; nothing under the leader's speech or a count | front |
| election-night | the television and the room until the first seat; Arena Lights, under, while seats come in | under |
| the player's side wins (declared, results, a leadership) | Keep On Burning | front |
| the player's side loses | two seconds of nothing, then Valse d'un soir de neige | under |
| review (the morning after the turn) | the least recently heard piece of the day pool; after a loss, À la claire fontaine | under |
| wait (the turn resolves) | what is playing goes on | |
| government-falls | two seconds with every bus muted, then The Hill, 1979 | front |
| death, ending | the bell, silence, then The Hill, 1979 once | under |

`region`, `season`, `phase` and `won` are in the scene detail already (`ui/kit/stage.js`, `DETAIL_KEYS`). Where a screen does
not send its region yet, ask for it in your progress note and fall back to the player's home province.

There is no piece for the North or for First Nations, Inuit and Métis subjects. The owner declined the one that was ours and
a commission is "not now". Those scenes have their own sound (wind, snow, a hall, a stove) and no music. Never fill the gap with
one of the thirteen as if it belonged to a people, and never label any piece "Indigenous".

## How the game chooses

1. If the piece that is playing is in the new scene's pool, it carries on. Moving between screens must never chop the music.
2. A new scene must last four seconds before it changes the music. The title, a rally, a result and a fall act at once.
3. A piece plays through once. No loops. Then the room is alone for 100 to 200 seconds, then the next piece.
4. The next piece is the one in the pool heard longest ago. The history is kept between visits (localStorage), so a reload does
   not start the same piece again. Nothing repeats within ten minutes unless its pool holds nothing
   else. (It was twenty until 28 December: with three pieces for the desk, that left the room silent for some ten minutes at a time. Now the longest is about four.)
5. A change fades the old piece out over 2.5 seconds; the new one starts after a second and a half of room.
6. A foreground sound dips the music by 9 dB. Speech-like moments (an oath, a verdict, a speech) dip it to nothing.
7. Same game, same picks: the choice uses the story clock and the history, not a random number that a test cannot repeat.

## How it is played

- **Stream, do not decode.** A two-minute stereo piece takes over 40 MB decoded, and the cap is 60 MB for everything. Use two
  `<audio>` elements feeding the music bus through `createMediaElementSource`, one playing and one fading. Decoded buffers stay for
  the short sounds and the bells.
- **iPhone.** Both elements must be started inside the first tap or key (play, then pause at once), or Safari refuses them later.
  If an element is refused, ask again on the next gesture. The game never shows an error for sound.
- Nothing is fetched before the first gesture. One piece is fetched at a time, when it is chosen.
- When the tab is hidden the music pauses, and it goes on from the same place.
- Volume, music on or off, sound on or off: as built in AU2. No radio, no track list on the desk: the owner chose "the game picks
  it". The credits screen lists the thirteen with their makers.

## Budgets, changed by this note

Largest piece 2,800,000 bytes; music in all 23,000,000; the library as a whole 50,000,000. First load is unchanged: no audio before
the first gesture. The tonal gates of round one do not apply to a piece the owner has approved by ear; length, loudness, true peak,
"it decodes" and the checksum do.

## Rights, to be finished before anything goes to main

Every piece has a record: title, maker, year, source page, licence and its link, what was changed (cut, faded, level), sha256.

| piece | licence | still to do |
|---|---|---|
| hill-1979, late-sitting, backbench-boogaloo, valse-soir-de-neige, westbound, arena-lights | ours | the licences of the sample sets are in the makers' reports: carry them into the credits |
| prairie-highway | made by an open music model (ACE-Step 1.5, MIT) on the build machine | say so in the credits; a store will ask |
| sundown | CC BY 4.0, Josh Woodward, his own site | his credit line as he asks for it |
| keep-on-burning | CC BY-SA 3.0, LowDown Brass Band | read the licence on the band's own release page, not only at the archive |
| dapper-dan | CC BY-SA 3.0, Shirazz; tune by Albert Von Tilzer, 1921 | the tune is free in Canada and the United States; it may be protected in Europe until the end of 2028 |
| claire-fontaine, allons-voir | CC BY-SA 4.0, Demi-sel | |
| hotcake-syrup | CC BY-SA 2.5, Derek K. Miller (died 2011) | give the credit with care |

Share-alike, decided by the lead for the holding branch: yes, on these terms.

- Our cut of each recording is offered under the recording's own licence. The credits page says so and links to the file.
- They are separate files played as background. They are never cut to picture: no trailer, no filmed sequence, no timed scene.
- Whether a game may use share-alike music without more is a legal question nobody here can settle. **Before the game is sold, the
  owner gets a written yes from each act, or a lawyer's reading, or the piece comes out.** Each pool still works with any one of the
  five missing: test that.
