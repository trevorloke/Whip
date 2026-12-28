# Screen audit: where AllPol looks drawn, and what would have to become real

27 December 2026. Branch `realism` (main plus one note), nothing edited. Viewports 1280x800 and 390x844, Day edition, plus the Night desk for eleven screens.

## 0. What was done, and its limits

- A fresh game was started with the helper the browser tests use (`?gm=desk&seed=31`, the test character Peg Hollis, Progressive Conservative, Peterborough). Three turns were played through the interface (End the turn, waiting screen, turn report, next turn), to the fortnight of 16–29 July 1979.
- Every route in `ui/app.js` that an MP can reach was visited. Later states were reached with the engine calls the tests use: a sitting week for Question Period, a pending division, a leadership race to convention night, a by-election to its count, a general election (campaign, debate, election night, results), and a policy convention to the leader's count in 1982.
- 510 PNG files were saved: 118 day screens or states and 11 Night desk screens, at both widths, full page and fold. The list with routes is `/home/user/realism-work/shots/current/INDEX.md`.
- I looked at every fold shot at both widths (on 33 contact sheets in `/home/user/realism-work/audit/sheets/`) and at 18 full pages at reading size. I did not read every full page below the fold at 390. Where a remark depends on something below the fold I say which file it came from.
- Not covered: positions other than MP (senator, media, staffer, mayor and the rest, so their office headers and home boards were not seen), `#end`, `#senate`, `#civic`, `#seat`, `#nomination`, `#leader`, magazine covers, the boarding pass of a booked trip, the phone drawer, and hover and focus states. Sound was not assessed; the game has none.

## 1. The short version

The game today is a consistent, well-made print design. It is also, by the owner's new standard, a drawing from top to bottom. Four facts carry most of it:

1. **No photograph exists anywhere.** `assets/plates/manifest.json` lists 93 picture slots and every one has `"file": null`, so every slot shows its drawn "cut": a black silhouette on a flat pastel tint with a coarse halftone dot pattern. `assets/` is 140 KB in total: four party logos and five paper textures. `assets/CREDITS.md` says "The game ships no photographs", and Settings says "Everyone in AllPol is drawn, never photographed."
2. **Every face is a cartoon.** `art.face()` draws each person as a vector bobblehead: a large head, flat skin fill, dot eyes, a small suit, on a coloured sunburst roundel (`.ap-render--poster`, `.ap-poster-face-svg`, `.ap-cari--poster`). Real people (Joe Clark, Pierre Trudeau, Ed Broadbent, John Crosbie, Flora MacDonald) get the same treatment. A face appears on almost every screen: I counted about 20 on the index page alone.
3. **The page has no light.** The chrome is a flat `#EEE7D6` sheet with 1px rules and black-outlined capital-letter buttons. The broadcast screens are a flat navy `#0F1830`. Paper artefacts have a faint texture and a soft CSS shadow, and that is the only depth in the game. Nothing looks lit, nothing has a surface under it, and nothing has an edge.
4. **Most interaction is a form.** Choices are outlined button grids, radio lists, select menus and progress bars. The big moments (election night, convention ballots, a division) advance by pressing a "Next" key under a flat illustration.

The good news is structural. The content is already organised as period objects (a memo, pink phone slips, a telex roll, a press release, front pages, a Rolodex, a flap board, a television set, a radio), and one function, `art.plate(id)`, fills every picture slot from a manifest. The objects are the right ones; they are drawn as diagrams of themselves instead of looking like the things.

## 2. Things that appear on every screen

These are named once here and not repeated under each screen.

| Element | Where | What reads as drawn or as a web page | What real would be |
|---|---|---|---|
| Nameplate `header.pr-plate` | every in-game screen | The wordmark in Archivo Black with two outlined pill buttons (HOME, SETTINGS) carrying house and gear glyphs. A website header. | A masthead or desk edge with physical controls, or no header at all on staged screens. |
| The Wire strip `.ui-wire` | under the header | A flat canary bar with a black label box. It is a ticker, not a teletype. | A strip of real telex paper feeding through a slot, with platen shadow and type that lands. |
| Section tabs `.ui-tabs .ui-tab` | every screen; a fixed bar of six pictograms on the phone | Text tabs with a red underline; on the phone, six small black pictograms (speech bubble, lamp, telephone, paper, mace, star). App chrome. | Fewer, physical destinations (doors, desk objects) or a much quieter bar. |
| The margin `.ui-side` and the phone strip `.pr-strip` | right column at 1280; strip under the header at 390 | "112 of 112 hours free", a black progress bar, a full-width red END THE TURN button. This is the most web-like object in the game and it is on every page. | A day-timer page, a desk clock, an out-tray. |
| Buttons `.ui-btn`, `.ap-btn` | everywhere | 2px black outline, capitals, letter-spaced, square. The same button is used for "Call back now", "Rise for the Yeas" and "Mark all read". | Controls that belong to their object: a telephone key, a rubber stamp, a ballot, a division bell. |
| Faces `art.face()` | everywhere | See section 1. | Photographs of people: a studio portrait for the file, a wire photo in the paper, a television frame on the newscast. Generated faces for invented people only; real people need licensed archive photographs or no face. |
| Place pictures `art.plate()` → `.pl-cut` | board heads, heroes, stage heads | Silhouette, pastel tint, halftone dots. | Photographs or photoreal renders of the actual places, at a time of day and season. |
| Seals `art.seal()` `.ap-seal` and party chips | institution boards, posts, letterheads | One-colour line icons in a ring. Stickers. | Embossed or printed crests on the paper they belong to. The four party logos are real and can stay. |
| Icons `art.icon()` `.ap-icon` (63 of them) | headings, tabs, buttons | Solid black pictograms before headings ("On now", "The in-tray", "Bills before Parliament"). | Mostly removed; the object itself should say what it is. |
| Meters `.ap-meter`, `.ui-seg` | index, office, career, staff | Horizontal progress bars with a number at the right. | Handwritten or typed figures in a file, or a physical gauge where one would exist. |
| Stamps `art.stamp()` | "SUGGESTED", "RUMOUR", "2-LINE WHIP", "SWORN IN!" | Clean vector rectangles with rotated text. | Uneven ink, pressure, bleed into the paper fibre. |

## 3. Screen by screen

File names are stems in `/home/user/realism-work/shots/current/`; add `-1280.png`, `-390.png`, `-fold`.

### Title and settings

**Title** (`title`, `title-in-game`, Night: `title-in-game-night`). Component `.ui-title.pr-title`, picture `.pr-title-pic` → plates `title-hill-dusk` (1:1) and `title-hill-dusk-tall` (4:5).
- Drawn: a solid black Centre Block with white lozenge windows on flat salmon pink, under a field of very large black halftone dots that takes 60% of the screen at 1280. A white triangle roof and a clock face with two hands. The Night version is the same shape with yellow windows, a white disc moon and five white dots for stars. This is a concert poster. It is the first thing a player sees and it announces a cartoon.
- Web form: the right column is a wordmark, a sentence, two stacked buttons and a disclosure triangle. The Home menu and saved games are boxes of outlined buttons; the save card has a cartoon face.
- Real: the Hill at dusk as a photograph or a photoreal scene with a lit clock, river haze and window light, moving slightly; the menu as something in that scene or over it with real depth.

**Settings** (`settings`, `settings-before-game`). `.ui-fs` field sets with radio rows. A pure form, three columns of radios and outlined buttons, 2,107 px tall. The two "look" previews are small flat cards. The sentence "Everyone in AllPol is drawn, never photographed" (in `ui/screens/settings.js`) and the credits paragraph "The game ships no photographs" will be untrue after this work. There is no sound section at all.

### Character builder (`builder-1-blank`, `builder-1` to `builder-5`, `builder-0-zero`)

Component `.ui-create.ui-life`; steps `.ui-steps.ui-life-steps`; position cards `.pl-tile` (cut tiles from the `room-*` slots); poster `.ui-life-poster` (`art.posterPreview`); the likeness editor `art.avatarBuilder`.
- Drawn: eleven position cards, each a small pastel cut (a desk and lamp, a typewriter, lawn signs, a boardroom table). The right column is a "VOTE PEG HOLLIS" screenprint: a blue duotone line face with halftone shading. The blank state shows a grey head-and-shoulders placeholder ("Your likeness goes here"). The likeness editor (step 5, `builder-5`) is a cartoon avatar maker with a SHUFFLE button.
- Web form: numbered step pills across the top, a text input with Mr./Mrs./Miss/Ms. buttons, dice buttons, and on steps 2 to 5 grids of 12 to 20 outlined option boxes ("Lawyer", "Teacher", "Can hold a hall", "Prime Minister"). Step 3 is five rows of chips. The timeline at the right is a list with dots. `builder-0-zero` is two radio lists side by side.
- Real: the player's own file being assembled: a passport-style photograph, a typed biography sheet that fills in, a nomination paper, a campaign poster that looks printed and pasted up. Choosing a face should be choosing among photographs, not sliding cartoon parts. The position cards need photographs of the rooms.

### The Hill: index, boards, threads, composer

**Index** (`index`, `index-campaign`, Night: `index-night`). 3,983 px tall at 1280 and 9,361 px at 390.
- Hero `.ui-hero` (`.ui-hero-art`, plates `hill-summer`, `hill-autumn`, `hill-winter`, `hill-night`): a 1280x200 strip of blue halftone sky, three black buildings and ten black circle trees. In winter the trees become arrows and the ground turns white (`index-campaign`). It is the weakest picture in the game for its prominence: it is on the home page at every visit.
- "Order of the day" memo (`.g-stock.stock--bond`): typed, with TO/FROM/RE. This already reads as an object. It lacks real paper, a clip, and a desk under it.
- "Where you stand": six `.ap-meter` bars. A dashboard.
- "Most applauded this week": three quote cards with cartoon faces.
- Eleven board categories, each with a 4:1 cut banner (Centre Block, the chamber, an oak door on blue tiles, mansard roofs, press desks, a street, a jet, curtains, a lamp-lit street) and each board row with a 28 px thumbnail of the same cut. About thirty tiny pastel thumbnails in two columns: sticker-like.
- Right column: face avatars for "On your desk" and "People to know", then text lists.
- Real: the home screen should be a place, not a directory: the Hill in today's weather and season, and the player's desk with today's memo, slips and papers on it. The board list can stay a list; its pictures should be photographs or go.

**A board** (`board-commons`, `board-caucus`, `board-releases`, `board-gossip`, `board-division`, `board-riding`, `board-venues`). Head `.ui-pagehead`, banner `.pl-cut` 4:1, thread rows `.ap-trows`.
- Drawn: the banner is the whole identity of the room and it is a silhouette: the Commons as green stripes converging on a white triangle; the caucus room as a black arched door on blue tiles with two dots for eyes of a doorknob; the Hot Room as black desks on yellow. An empty board shows the cut again as a 40 px thumbnail above "Nothing has been posted here yet".
- Web form: breadcrumb, NEW THREAD button, a table of rows with face, title, replies, last post. A 2004 forum, on purpose.
- Real: a photograph of the room across the head, lit for the time of day and whether the House sits. The rest can stay a readable list.

**A thread** (`thread`, `thread-release`, `thread-reference`, `thread-riding-office`, `thread-hansard`, `thread-division`, `welcome-thread`; Night: `thread-night`). Posts `.ui-post.pr-post`, author column, `.ui-post-body`, signature box, "Hear, hear" button, reply composer `.ui-composer.pr-composer`.
- Drawn: the cartoon face in the author column of every post; institution posts carry a ring seal instead. The arrival burst on the welcome thread (`.ui-burst-word`, "SWORN IN!" over grey-blue comic rays filling the screen, in `welcome-thread-*-fold`) is the most comic-book moment in the game.
- Web form: the post is a bordered box with a sunk left column; the signature is an outlined box of small sans text; HEAR, HEAR is an outlined button with a number.
- Already object-like: a press release renders as a typed sheet with "FOR IMMEDIATE RELEASE" and "-30-"; a whip notice is a pink slip with a stamp; Hansard is set as a Hansard column.
- Real: photographs for people; the release, the whip slip and Hansard as real paper; applause as something heard and seen, not a counter.

**Composer** (`composer`, `composer-filled`, `composer-staffread`). `form.ui-composer`.
- The press release form is the best existing example of an object-as-interface: a bond sheet headed "FOR IMMEDIATE RELEASE", Courier text, "-30-" at the foot. But it is a `<textarea>` with a resize handle, a word-count bar with red tick marks under it, and three text links ("A first draft", "Read it over", "Write it for me"). After Send, the staff reading appears as more boxes.
- Real: a sheet in a typewriter or on a blotter, with the staffers' notes as handwriting in the margin or a clipped note.

**What's new and search** (`whats-new`, `search`). Lists. 7,887 px tall at 1280 after three turns. No pictures besides face thumbnails. They read as web pages and can, provided they sit on something.

### Messages, the in-tray, My Office

**Messages** (`messages`, `messages-new`, `messages-conversation`; Night: `messages-night`). Slips `.ap-slip` on `.stock--pink`.
- Close to real already: the "WHILE YOU WERE OUT" slip has the right form (M, of, tick boxes, typed message) and sits at a slight angle with a shadow.
- Still drawn: the pink is flat, the angle is a CSS rotate, a cartoon face in a blue ring is printed on the slip where no slip has a face, and the actions under it are three outlined buttons (CALL BACK NOW, IGNORE IT, WHO IS THIS?). "Start a conversation" (`messages-new`) is a search field over a grid of name cards with faces. An opened slip (`messages-conversation`) is one slip and two buttons on an empty page.
- Real: a pad of slips on a spike or under a telephone, handwriting or a typewriter with uneven ink, and a telephone to pick up.

**In-tray** (`intray`). The same slips in two columns, then letters and cards further down (2,035 px). The heading has a telephone glyph. Real: a wire tray with a stack whose height shows how much is waiting.

**My Office** (`office`, `office-staff`, `office-aides`, `end-turn`, `while-you-were-away`, `fast-forward`; Night: `office-night`). 2,725 px at 1280.
- Head: plate `room-mp-office` as a wide band (black bookcases, a desk, a lamp, an arched window on green), the player's poster portrait overlapping it, a 60 px thumbnail of the riding cut (`room-constituency-office`) and a bordered "14 in the in-tray" button.
- Body: an hours bar; an invitation row with two buttons; the staff's proposed week as a typed sheet with a SUGGESTED stamp and ACCEPT / Accept and edit / Veto buttons; an "Add an activity" `<select>`; the diary as a ruled table; five meters; two slips; a text input "On what?" with six option boxes; lobbyist cards with three buttons.
- This is the screen that most reads as an admin form: one select menu, one text input, about 25 outlined buttons and seven bars in one view.
- `office-staff`: a staff card with a face, skill as five dots, a morale bar and rows of capital-letter buttons (CASEWORK / ORGANISING / THE LOCAL PRESS; THANK THEM / GIVE A RAISE / PUSH THEM HARDER). `office-aides`: a matrix of four-option button rows. `end-turn`: the `hill-night` cut over a small typed plan. `fast-forward` and `while-you-were-away` at week 7 are nearly empty pages (a black bar with two buttons; one sentence).
- Real: the office as a room seen from the chair. The desk carries the diary (a real day-timer page; `ui/kit/daytimer.js` already models it), the in-tray, the telephone, the typewriter; staff are people at the door. Planning the week is writing in the diary, not choosing from a select.

### People

**Rolodex** (`people`). `.ui-rolodex`, cards `.ui-rolocard` with two punched slots drawn at the top (`.ap-rolodex-hole`), a poster face, typed name, party chip and a five-box regard scale. The card idea is right; the cards are flat cream rectangles in a two-column grid with a filter bar of party chips above. Real: an actual rotary card file, cards with rounded tabs and wear, photographs clipped or stapled.

**A person** (`person-clark`, `person-crosbie`, `person-generated`; Night: `person-clark-night`). Dossier on `.stock--manila`: `.pr-dossier-plate` (a poster portrait, about 110x130 at 1280), `.pr-dossier-facts` in Courier, and a region plate at the right (`region-alberta`: two pumpjacks on ochre; `region-atlantic`: houses and a boat on blue). Then "Get in touch": four square icon buttons (Phone call, Meeting, Dinner at the Château, Letter or telex).
- The portrait of the Prime Minister is a smiling cartoon on a yellow sun. This is the single clearest "cartoony" image in the game after the title.
- At 390 the regard label is clipped at the right edge ("Wa" for "Warm" in `person-clark-390-fold`): a layout fault, noted for whoever rebuilds the card.
- Real: a manila file with a photograph paper-clipped to it, typed and handwritten notes, clippings. The four contact buttons become the telephone, the diary, a restaurant card and letter paper.

**Career** (`career`). 3,650 px. The player's portrait with CHANGE YOUR LIKENESS; six meters; thirteen thin merit bars; six objective cards with open circles; a brown "Milestones" shelf with one gold badge (`.ui-badge`, "Ribbon Cutter"); three small face cards for rivals and friends; a tan "scrapbook" bar; the life story and timeline. Bars and badges: a game HUD. Real: a scrapbook with clippings and photographs pasted in, a wall of framed things, a personnel file.

**The ministry** (`cabinet`). A bulleted list of links under a heading. No picture at all. Real: the cabinet photograph on the steps of Rideau Hall is the obvious image, but it would show real people; a cabinet table with name cards would not.

**Your party** (`party`, `party-apply`). A segmented warning bar, paragraphs, and two-step radio-like option boxes ("1. Which party", "2. How you approach them"). A form.

### The House

**House hub** (`house`, `house-sitting`, `house-after-election`; Night: `house-night`). On `.g-studio`. 3,844 px in a sitting week.
- Four party tiles with a real logo, a cartoon leader head and a seat number; a seat bar with the majority mark; the chamber diagram; "On now" boxes; the Order Paper as a week grid of dashed boxes; the confidence estimate as three bordered boxes; bills as seven-station progress lines.
- The chamber (`art.chamber()`, `.ap-seat`, `.ap-member`, `.ap-table-of-house`): a top-down green rectangle with brown bench bars and 282 small coloured lozenges, the Speaker as a cartoon face in a brown box, the Table as a brown square with coloured dots. It reads as a board game. It is used on the hub, on `#chamber` and on every division.
- Flat navy everywhere; the dashed Order Paper boxes look like a wireframe.
- Real: the chamber as a photograph or a 3D view from the gallery or from the player's own seat, with green leather, oak, brass and the light from the west windows; members as figures in seats; the Order Paper as the printed Order Paper; bills as documents moving between places.

**A division** (`division`, `division-counting`, `division-result`, `thread-division`). `.ui-votenight`, `pr-vp-*`. A heading, the motion in a tan bar, the chamber diagram, and four buttons: RISE FOR THE YEAS, RISE FOR THE NAYS, STAY SEATED, STAY AWAY. The count animates lozenges. The stage plate `event-division-lobby` exists (a bell and a door) and appears on the board. The most dramatic act a member performs is a button over a diagram. Real: bells, the lobby doors, members standing row by row, the Clerk's tally sheet, the Speaker reading the result.

**Question Period** (`qp`, `qp-your-turn`, `qp-result`). `.ui-qp` on studio. Three cartoon heads in roundels (the questioner, Mr. Speaker, the minister), a half-dial "noise in the House" gauge with a needle (`.sb-noise-dial`: Quiet / Order! / Uproar), the Speaker's list as coloured chips, and NEXT QUESTION / READ TO THE END keys. At the player's turn, option boxes. It is a talk-show graphic. Real: the floor from the member's place, the Speaker in the Chair, the member opposite rising, desks being thumped, sound doing the work of the gauge.

**The chamber page** (`chamber`). The diagram at full width. See above.

**On now** (`live-hub`). A list; in recess one paragraph on an empty page.

### Polls, the Pulse, results

**The Pulse** (`pulse`; Night: `pulse-night`) and **the polling brief** (`polls`, `news-polls`). Studio ground. The polling-average line chart (`art.trend`), seats by province as stacked bars, party tiles with cartoon heads, the seat bar, four economy tiles with step sparklines (`.sb-econ`), regional small multiples, leader approval tiles, issue bars, advice boxes.
- As data graphics these are clear and accurate, and a chart is allowed to be a chart. What is wrong is the finish: modern dashboard styling (thin anti-aliased lines, rounded markers, gradient-free navy tiles) rather than anything a 1979 pollster, newspaper or broadcaster produced.
- The leader heads again.
- Real: a pollster's typed report with hand-ruled charts, a newspaper chart printed in halftone on newsprint, or broadcast graphics as a 1979 character generator made them, seen on a television tube. The bank rate could be the Bank's own announcement sheet.

**Election night** (`election-night-start`, `-mid`, `-final`). `.ui-night`, board `.sb-board`, squares `.sb-sq`, declared line `.sb-declared`, swingometer `.sb-swing`, rosette `.sb-winner-rosette`, hemicycle.
- Head: plate `event-election-night` (a black studio wall with pink bar-chart easels and a row of white lamp triangles). Then an ON AIR card, five region clocks, four party tiles with cartoon heads, the seat bar, a "DECLARED" banner, the winner as a large cartoon head with a red rosette, a red and blue half-dial swingometer, 282 coloured squares by region, a dot hemicycle, and the player's riding as three bars. It advances with THE FIRST RESULTS and SKIP TO THE RESULT keys in a sticky bar that covers content at the fold.
- This is the owner's "MAJOR event" and it is a flat infographic poster with a paging button. Nothing moves like television, nobody is in a room, there is no crowd, no desk, no set.
- Real: a 1979 network election set on a television picture: the anchor desk, the big board with flip numbers, rear-projection maps, a results crawl, cut-aways to a headquarters ballroom and a riding hall, phosphor glow and scan lines; then the room the player is actually in (the campaign office, the hall) with a television in it.

**Results** (`results`, `results-detail`, `results-1979`). Head plate `event-hq-victory` (pink balloons, black lamps and a row of black heads): the most childlike cut in the set. Then tiles, bars, a riding table with face thumbnails and a long list of seats changing hands as pairs of party chips with arrows (the 1280 page is far longer than 2,300 px). Before any election, `#results` is one sentence on an empty page.

**By-election** (`by-election`, `by-election-night`). A ballot list with coloured dots, three bars, gold action boxes; on the night the `inst-elections` cut (ballot boxes on a table in front of arched windows) over an ON AIR card and two keys. A general election in miniature and equally flat.

**Campaign and debate** (`campaign`, `campaign-debate`, `campaign-debate-result`). Four leader cards with cartoon heads and red "CAMPAIGN -0.4" chips; the debate plate `event-debate-studio` (three white lecterns and a blue disc on black); the debate as four heads on a navy strip with a rounds table; the leaders' tours as a flat beige map of Canada with coloured pins (`art.provinceMap`, `.ap-map`). Real: the tour as wire photographs from each stop, the debate as a television picture of a studio with lecterns and a moderator.

### Conventions and leadership

**Convention calendar** (`convention-calendar`). Four bordered cards with party logos and FOLLOW IT buttons.

**Policy convention** (`convention-bidding`, `-resolutions`, `-attend`, `-floor`, `-plenary`, `-count`). `.ui-cv`. Head plate `event-convention-hall` (a black arena with grey-blue stage blocks and a strip of blue dots for the crowd), then a flat royal-blue banner with the logo, a nine-box timeline of stages with tick marks, a day strip with three dots ("The hall is buoyant"), and beats that advance with GO ON. The leader's count is a single bar with ticks at 50 and 70. The host city section is bars, a flat map and bordered cards. 5,600 to 9,000 px tall.
- A three-day convention is presented as an accordion of text with a progress bar. The hall is never seen, the microphones are buttons, the ballot is a button.
- Real: the hall with banners, placards, a podium and balloons in the net; a delegate badge on a lanyard; the resolutions book as a printed booklet; a paper ballot dropped in a box; the count read from the stage.

**Leadership** (`leadership-race`, `leadership-convention-start`, `-ballots`, `-result`). The same arena cut and blue banner. Candidates are cards with cartoon heads, slogans and TALK TO THE CANDIDATE buttons. Each ballot is a set of blue bars with a face per row; a dropped candidate is a small head with an arrow to another head; the winner is a dashed box with a head and a blue rosette. Real: the tally board being changed by hand, candidates walking to another's box, the floor demonstration, the winner at the podium.

### The newsstand

**Newsstand** (`newsstand`, `newsstand-after-election`; Night: `newsstand-night`). Papers fanned on a navy ground (`art.newsstand`), each a miniature front page at an angle. Filter keys (PAPERS, THE WIRE, THE NATIONAL, MORNING OPEN LINE, GALLERY GOSSIP, POLLS, HANSARD) are outlined buttons.
- The fanned papers are the nearest thing in the game to a photograph of objects, and they still read as flat cards: no fold, no thickness, no stack, no string, no street.
- Real: a Sparks Street news kiosk or a pile on the desk: folded broadsheets with a visible fold line, tabloids, newsprint grain, edge shadow, the top paper catching light.

**A front page** (`frontpage`, `frontpage-2`, `frontpage-tabloid`, `frontpage-after-election`; Night: `frontpage-night`). `.ap-paper` on `.stock--newsprint`, masthead `.ap-mh`, lead picture `art.leadPicture` → `wire-*` plates, byline sig faces.
- Good: the page architecture is right. Distinct nameplates per paper (italic Gazette, blackletter Le Droit, red-box tabloid Sun, the Star with its star), weather ear, edition line, decks, bylines, turn lines, folio, "-30-". The EXTRA edition after the election ("LIBERALS TO FORM A MINORITY") is strong typography.
- Drawn: the lead picture, about 550x365 at 1280, is the Parliament silhouette under halftone dots, or a pair of gateposts, or a bus. Inset in its corner is a line-drawn "sig" head of the Prime Minister. This is the largest picture on the page and it is clip art. Bylines carry tiny line-drawn heads, which no 1979 news page did.
- In the turn report the same lead picture rendered as an almost empty box with a small white rectangle in the corner (`turn-report-3-1280.png`, the Gazette block): the cut did not draw there.
- The inside sections sit under flat pastel bars (blue NATIONAL, yellow BUSINESS, pink EDITORIALS AND OPINION) with icon tiles, which is the print design leaking into the newspaper.
- The paper is a rectangle with a soft shadow; the newsprint texture is faint.
- Real: black-and-white wire photographs with real halftone screening and slight misregistration, cutlines and credit lines; newsprint with show-through, a centre fold, ink gain; the page lying on a desk under a lamp at night.

**The editorial cartoon** (`frontpage`, bottom; `art.cartoon`, 21 scenes). Two bobbleheads on a tightrope over a sunburst with a label. A cartoon is the one place a cartoon belongs, but this one is vector clip art in the same style as every portrait. A 1979 editorial cartoon is pen and brush with crosshatching; it should look hand-inked and be the only drawing on the page.

**An inside page** (`inside-page`). `art.articlePage`. One story with a drop cap, a byline and a 90x110 line-drawn head captioned "Joe Clark, Prime Minister". The line head is the only picture.

**Television** (`tv-newscast`, `tv-newscast-2`; Night: `tv-newscast-night`). `.ap-tv`, `.ap-tv-set`, `.ap-tv-screen`, backdrop `.sb-tv-backdrop` → plates `set-national`, `set-private`, `set-telejournal`; slides `art.tvSlide`.
- The set is a brown rounded rectangle with a darker rounded screen. Before Play it shows seven flat colour bars. A slide shows a cartoon anchor in glasses in front of a blue wireframe globe on halftone, with a flat red lower third. Under it: PREVIOUS, PLAY, NEXT and nine square dots. The whole newscast script is printed beside it as a typed column with REPORT / ON SCREEN / THE PANEL tags.
- It is a slideshow with a transcript. The owner asked for "real narrative, working graphics, punditry"; visually this is the furthest from it.
- Real: a wood-grain 1979 set with a curved tube, glass reflection, scan lines, slight bloom and chroma bleed; an anchor who is a photographed or filmed-looking person at a real desk; over-the-shoulder graphics, supers and a results board as the period made them; sound. The transcript becomes optional captions.

**Radio** (`radio`). `ui/kit/radio.js`. A brown rounded box with a speaker grille of thin lines, an AM dial strip with a red needle, three line lamps and a line-drawn host face; the calls are rounded white rows. A toy radio. Real: a table radio with a lit dial, a cloth grille and a tuning knob that turns, and the calls heard.

**The Wire** (`wire`). `art.wireStrip` on `.stock--canary`. Yellow paper with tractor-feed holes down both sides, Courier capitals, a boxed BULLETIN slug, a block cursor, "-30-". Convincing in form. It needs real roll paper (curl, perforation tear, ribbon unevenness) and a machine.

**Gallery Gossip** (`gossip`). A newsprint column with a keyhole roundel, a line-drawn columnist head and blue RUMOUR stamps. The stamps are clean vectors.

**Hansard** (`hansard`). A correctly set Hansard page (centred small capitals, column numbers). Keep the setting; give it paper.

### Institutions

**Bank of Canada, Supreme Court, Rideau Hall, Uplands airport, Elections Canada, Auditor General** (`institution-*`, `institution-*-thread`). Each board has a ring seal beside its name, a 4:1 cut, and one "instrument":
- Bank (`inst-bank`): a black temple front between dotted office blocks on green; then "11.50%" in large type over a step line. The real building is a 1930s granite block inside a 1979 glass tower, which the cut does not resemble.
- Court (`inst-court`): a green roofed block with flagpoles; the bench as nine black chair silhouettes in an arc (`.ui-bench`, `.ui-bench-seat`) with names under them.
- Rideau Hall (`inst-rideau-hall`): black gates and round trees on green; an "Engagements" card with a double rule.
- Uplands (`inst-uplands`): a jet and a control tower on blue; a departures flap board (`.sb-flap`, `.pr-flapwrap`): white capitals on dark cells, "AC 166 WASHINGTON BOARDING THIS WEEK 18 H".
- Elections Canada (`inst-elections`): ballot boxes on a table; "$25,000" in large type.
- Auditor General: a street cut (the same `place-wellington` street as the category) and a typed ledger table.
- Reference threads: a letterhead with the seal, then prose.
- The flap board and the ledger are good object ideas. The buildings are generic silhouettes that could be anywhere; these are six of the most photographed buildings in Ottawa.
- Real: an exterior or interior photograph of each (the Court's grand hall, the ballroom at Rideau Hall, the Uplands terminal and tarmac, the Bank's vault or garden court); the Bank Rate as the Thursday press notice; the bench as nine robed figures or nine named chairs in the real courtroom; a split-flap board with real flaps that turn and click.

### Between turns

**Waiting** (`waiting`, `waiting-game`, `waiting-game-answer`, `waiting-ready`, `waiting-live`). `.ui-waiting`; plate `event-press-hall` (a black press with four white rollers on yellow, columns with ball tops); clock `.pr-tower-stone` (an outline drawing of the Peace Tower clock, 70 px, with a red second hand and a count-up); six stage segments; "The whip's count" quiz card with a cartoon face and four party-colour doors (`.pr-door`); a canary wire box typing three lines.
- Everything here is a diagram: a drawn press, a drawn clock, a progress bar in six pieces, a quiz.
- Real: this is the natural place for atmosphere and music. The press hall running (real presses, paper web, noise), the Peace Tower clock at the actual hour in the night sky, the teletype hammering.

**Turn report** (`turn-report-1`, `turn-report-3`). `.ui-wrap`. 4,389 px. "The fortnight in numbers" (navy tiles with large numerals and coloured triangles), "Needs you", a ledger of bars with small italic reasons, "The Commentariat" (three columnists, each a line-drawn head over a column), the front page, the polling brief as bars, Gallery Gossip, lists.
- A scorecard followed by clippings. The numbers panel is a game HUD in the middle of a period piece.
- Real: the morning after: the papers land on the desk, a clipping file from the staff with passages underlined, the whip's note, a typed summary.

## 4. The 25 worst offenders, ranked

Ranked by how much each one makes a first-time viewer say "cartoon", weighting how often it is seen and how large it is.

| # | What | Component or selector | Where | Why it ranks here |
|---|---|---|---|---|
| 1 | Bobblehead portraits of everyone, including real people | `art.face()`; `.ap-render--poster`, `.ap-poster-face-svg`, `.ap-cari--poster`; 53 real and 25 fictional looks in `art/looks.js`, the rest generated | Every screen: posts, slips, rolodex, dossier, party tiles, QP, ballots, election night, newscast, saves | The loudest and most frequent signal. A smiling cartoon Prime Minister cannot coexist with "realistic". |
| 2 | Title picture | `.pr-title-pic`, plates `title-hill-dusk`, `title-hill-dusk-tall`, `hill-night` | Title, Home menu | First impression; 60% of the first screen; silhouette and giant dots. |
| 3 | Halftone silhouette "cuts" in every picture slot | `art.plate()` → `art.cut()`, `.pl-cut`; 57 distinct cuts serving 93 slots | Board heads, heroes, office head, stage heads, dossiers, newspapers | The house illustration style; flat pastel plus black shapes plus dots. |
| 4 | Index hero strip | `.ui-hero`, `.ui-hero-art`; `hill-summer/autumn/winter/night` | The home page, every visit | Black circle trees and three block buildings across the full width. |
| 5 | Newspaper lead "photographs" | `art.leadPicture`, plates `wire-*` (27) | Every front page, the turn report | The biggest picture on the most realistic object is clip art, with a line-drawn head inset. |
| 6 | The television newscast | `.ap-tv-set`, `.ap-tv-screen`, `.sb-tv-backdrop`, `art.tvSlide`; plates `set-*` | Newsstand → The National, CTV | A brown rounded box, colour bars, a cartoon anchor, a slide pager. |
| 7 | Election night | `.ui-night`, `.sb-board`, `.sb-swing`, `.sb-winner-rosette`; plate `event-election-night` | `#night` | The biggest event in the game is a flat infographic with a rosette and a Next key. |
| 8 | The chamber diagram | `art.chamber()`; `.ap-seat`, `.ap-table-of-house` | House hub, `#chamber`, every division | A board-game plan of the most important room in the game. |
| 9 | The campaign poster and the likeness editor | `.ui-life-poster`, `art.posterPreview`, `art.avatarBuilder` | Builder (all five steps), Career | The player's own face is a cartoon they assemble from parts. |
| 10 | Results head: balloons and heads | plate `event-hq-victory` | `#results` | The most childlike cut, on the payoff screen. |
| 11 | Convention hall and the blue banner | plate `event-convention-hall`; `.ui-cv` head | Policy and leadership conventions | The hall is never seen; a flat arena icon and a web banner stand in. |
| 12 | Question Period stage | `.ui-qp`; `.sb-noise-dial` | `#qp` | Three heads and a gauge in place of the House in uproar. |
| 13 | Builder position cards | `.pl-tile`, `art.cutTile`; plates `room-*` | Builder step 1 | Eleven pastel icons as the first choice the player makes. |
| 14 | The "SWORN IN!" burst and rays | `.ui-burst-word`, `.ui-hero-rays`, `ui/kit/delight.js` | First arrival; milestone moments | Comic-book rays across the whole screen. |
| 15 | Waiting screen press and clock | plate `event-press-hall`; `.pr-tower-stone`; `.pr-door` | Between every turn | Seen every turn for seconds to minutes; a diagram of a press and a toy clock. |
| 16 | Board thumbnails and icon tiles | `art.cutTile` 28 px thumbs on the index; section icons on inside pages | Index (about 30), inside pages | Sticker sheet effect. |
| 17 | Debate and campaign pictures | plates `event-debate-studio`, `event-campaign-bus`; `art.provinceMap` `.ap-map` | `#campaign` | Lecterns as white trapezoids; a flat beige map with pins. |
| 18 | The editorial cartoon | `art.cartoon()`, `.ap-toon`, 21 scenes, 7 `toon-*` backdrops | Editorial pages | A cartoon should be here, but hand-inked; this is the same clip art as the portraits. |
| 19 | Rosettes, badges and the milestone shelf | `.sb-winner-rosette`, `.sb-ribbon`, `.ui-badge`, `art.badgeShelf` | Election and convention results, Career | Game achievements; prize-ribbon clip art. |
| 20 | Institution seals and letterheads | `art.seal()`, `.ap-seal`, `art.letterhead` (9 seals) | Institution boards and their posts | One-colour ring icons standing in for crests. |
| 21 | Institution buildings | plates `inst-bank`, `inst-court`, `inst-rideau-hall`, `inst-uplands`, `inst-elections` | Institution boards | Generic silhouettes for famous real buildings. |
| 22 | The radio | `ui/kit/radio.js`, `art.radioCard` | Newsstand → Morning open line | A toy radio. |
| 23 | Meters and bars as the main feedback | `.ap-meter`, `.ui-seg`, the hours bar in `.ui-side` | Index, office, career, staff, turn report | Dashboard language on every management screen. |
| 24 | My Office as a form | `ui/screens/office.js`: one `<select>`, one text input, about 25 `.ui-btn` | `#office` | The player's room is an admin panel. |
| 25 | Flat chrome and flat studio | `.g-chrome` `#EEE7D6`; `.g-studio` `#0F1830`; `.ui-btn` | Everywhere | No light, surface or depth; uniform outlined capital buttons for every act. |

Close behind: line-drawn "sig" heads on bylines and columns (`art.face` rendering `sig`), vector stamps, the fanned newsstand cards, the nine-chair bench, pictogram tab bar on the phone.

## 5. What already reads as real, or nearly, and should be kept

- **The object vocabulary.** Memo, pink "While you were out" slip, press release sheet with "-30-", telex roll with feed holes, Hansard column, manila dossier, Rolodex card, flap board, ledger, engagements card. The forms are period-correct. They need material, light and a surface, not replacement.
- **Newspaper typography and page architecture.** Distinct nameplates (`art/news/masthead.js`), headline hierarchy, decks, bylines, edition ears, folios, the EXTRA edition. Keep all of it and put photographs and newsprint under it.
- **Typed text.** Courier Prime for everything typed and Newsreader for reading are right for 1979 and very legible. Keep the families and the reading measure.
- **The three grounds** (`.g-chrome`, `.g-stock`, `.g-studio` in `design/STYLE.md`). They map directly onto three physical things: the desk, paper objects on it, and a television picture. The contrast rules attached to them should carry over unchanged.
- **The Night desk idea.** "The same sheet under a lamp" is already a lighting concept; at present it only swaps the background to `#14171B`. It is the easiest place to show real light (a lamp pool, paper glowing, a dark room).
- **Data graphics as information.** The polling average, seat bar with the majority mark, province bars and hemicycle are clear, accessible and tested. Keep the structure and the numbers; change the rendering to something a 1979 medium would produce.
- **The four party logos.** Real, credited in `assets/CREDITS.md`.
- **The paper textures** in `assets/tex/` (bond, canary, manila, newsprint, pink). They exist but are faint; they show the intent.
- **The picture plumbing.** `art.plate(id)` with `assets/plates/manifest.json` (id, aspect, focal point, alt text, average colour, tool, prompt hash, reviewed flag) and a live resolver for generated art. A photograph lands by adding a file and a manifest line; an empty slot falls back to the cut. Alt text for all 93 slots is already written and describes real scenes ("Parliament Hill at dusk: the Centre Block and the Peace Tower above the Ottawa River, under a warm evening sky").
- **Phone layout discipline.** I saw no sideways scroll in the 390 fold shots (seen by eye, not measured).

## 6. Every picture slot today and what is drawn in it

### 6a. Manifest slots (`assets/plates/manifest.json`): 93 ids, 0 files

Aspect ratios: 3:2 (55), 4:1 (17), 2:1 (12), 4:5 (4), 16:9 (3), 1:1 (1), 3:1 (1). 57 distinct cuts are shared among them, so many slots show the same drawing.

| Family | Count | Ids | Where shown | What is drawn now |
|---|---|---|---|---|
| Title | 2 | `title-hill-dusk` (1:1), `title-hill-dusk-tall` (4:5) | Title | Centre Block silhouette on pink, giant dots |
| Hill | 4 | `hill-summer`, `hill-autumn`, `hill-winter`, `hill-night` (2:1) | Index hero by season; End the turn; vote nights; Night title | Three block buildings and circle trees; winter and night variants |
| Places | 9 | `place-centre-block`, `place-commons`, `place-senate`, `place-caucus-door`, `place-langevin`, `place-wellington`, `place-hot-room`, `place-sparks-street`, `place-backroom-booth` (4:1) | Index categories and board banners | Tower close-up; chamber stripes; red chamber; oak door; mansard block; street; press desks; lamp street; booth |
| Institutions | 8 | `inst-bank`, `inst-court`, `inst-uplands`, `inst-rideau-hall`, `inst-elections`, `inst-press-club`, `inst-conference-centre`, `inst-library` (4:1) | Institution board banners | Temple front; block with flags; jet and tower; gates; ballot boxes; bar; station hall; rotunda |
| Rooms | 11 | `room-mp-office`, `room-constituency-office`, `room-campaign-office`, `room-senate-office`, `room-backroom`, `room-organiser`, `room-lobby-lunch`, `room-council-chamber`, `room-legislature`, `room-union-hall`, `room-boardroom` (3:2) | My Office head by position; builder position cards; riding board | Desk and lamp; storefront row; phone table; fireplace; typewriter; lawn signs; lunch table; horseshoe; legislature; stacking chairs; boardroom |
| Regions | 8 | `region-atlantic`, `-quebec`, `-ontario-town`, `-toronto`, `-prairie`, `-alberta`, `-bc`, `-north` (3:2) | Person dossier; builder home step; riding heads | Wharf; spire; town hall; streetcar; elevator; pumpjacks; port; bush plane |
| Events | 9 | `event-election-night`, `-convention-hall`, `-hq-victory`, `-hq-concession`, `-budget`, `-campaign-bus`, `-debate-studio`, `-division-lobby` (2:1 or 3:1), `-press-hall` | Stage heads of live screens; waiting screen; Wire page; turn report | Tally board; arena; balloons; stacking chairs; dispatch box; bus; lecterns; bell and door; press |
| TV sets | 3 | `set-national`, `set-private`, `set-telejournal` (16:9) | Behind the anchor | Globe or panel backdrops |
| Trips | 2 | `trip-washington`, `trip-abroad` (3:2) | Boarding pass postcard (not captured) | Dome; jet wing |
| Magazine covers | 3 | `cover-energy`, `cover-unity`, `cover-election` (4:5) | Newsmagazine cover (not captured) | Gas pump; puzzle; voter queue |
| News pictures | 27 | `wire-*` (3:2): gas queue, pumpjacks, housing street, bank front, factory gate, assembly line, picket, wharf, grain train, farm auction, church basement, dead lake, hospital, pensioners, rally hall, conference table, airfield, embassy gate, hill snow, hill lawn, scrum, podium, polling queue, ballot count, convention floor, campaign bus, half-mast | Front page lead picture, by story topic | A cut borrowed from another family (for example `wire-hospital` shows the town hall, `wire-pensioners` the fireplace, `wire-picket` the voter queue) |
| Cartoon backdrops | 7 | `toon-hill-lawn`, `-commons-floor`, `-open-sea`, `-big-top`, `-gas-station`, `-prairie-road`, `-snowbank` (3:2) | Behind editorial cartoon scenes | Cuts in the ink treatment |

Seen in the captures, at least: title, all four hill plates, seven of nine places, six of eight institutions, `room-mp-office`, `room-constituency-office`, the eleven room tiles in the builder, `region-alberta` and `region-atlantic`, six of nine events, one TV set, at least three wire pictures (the Hill, the embassy gate, one more on Le Droit that I could not identify from the shot), one cartoon backdrop. This list is from the fold shots and is a minimum.

### 6b. Picture slots outside the manifest (all generated in code)

| Slot | Function | Where | What is drawn |
|---|---|---|---|
| Portrait, three renderings (poster, cut, sig) and frames (roundel, card, tv, polaroid) | `art.face()`, `art.renderFor()`, `art.caricature()` | Everywhere; sizes from about 22 px (thread rows) to 160x200 (career, dossier) | Vector bobblehead; a line-drawn version on newsprint |
| Player's campaign poster | `art.posterPreview()` `.ui-life-poster` | Builder, press kit | Duotone line portrait over a "VOTE" band |
| Likeness editor | `art.avatarBuilder()` | Builder step 5, Career | Cartoon part picker with Shuffle |
| Blank likeness | grey silhouette | Builder before a name | Head-and-shoulders placeholder |
| Board thumbnails | `art.cutTile()` `.pl-tile` | Index rows, empty boards, search results | 28 to 40 px cuts |
| Seals and letterheads | `art.seal()`, `art.letterhead()` | Institution boards and posts; Clerk, Library | Ring icons |
| Party logos, chips, tags | `art.logo()`, `art.partyChip()` | Everywhere | The four real logos (PNG) on white squares |
| Chamber | `art.chamber()` | House hub, `#chamber`, divisions | Top-down plan |
| Maps | `art.provinceMap()`, `ui/kit/ridingmap.js` | Campaign tours, convention host cities, election night "Map" tab | Flat beige Canada with pins; riding squares |
| Broadcast board | `art.seatBoard()`, `seatGrid`, `seatArc`, `swingometer`, `declared`, `flapBoard` | House, Pulse, election night, results, airport | Tiles, squares, dial, banner, flap cells |
| Charts | `art.trend()`, `smallMultiples`, `ranked`, `spark` | Pulse, polls, turn report, Bank | Line and bar charts |
| TV set and slides | `art.tvCard()`, `art.newscast()`, `art.tvSlide()`, `art.studioGraphic()` | Newscast | Brown set, colour bars, anchor slide, graphics slides |
| Radio | `art.radioCard()` | Morning open line | Brown set with dial |
| Newsstand fan and nameplate thumbnails | `art.newsstand()`, `art.nameplateThumb()` | Newsstand | Tilted miniature pages; six nameplate keys |
| Front page lead picture and caption cut | `art.leadPicture()`, `art.captionCut()` | Front pages, inside pages | A `wire-*` plate with a sig face inset |
| Extra edition and magazine cover | `art.extraEdition()`, `art.magazineCover()` | After an election; newsmagazine | Type-led page; cover plate with bands |
| Editorial cartoon | `art.cartoon()` (21 scenes) | Editorial page | Bobbleheads in a stock scene with labels |
| Stamps, badges, rosettes, envelope, diary | `art.stamp()`, `art.badge()`, `art.badgeShelf()`, `art.envelope()`, `art.diary()` | Slips, staff week, gossip, career, results | Vector marks |
| Waiting clock | `.pr-tower-stone` in `ui/kit/waiting.js` | Waiting screen | Outline Peace Tower clock |
| Arrival and milestone scenes | `ui/kit/scene.js` (`.ui-hero-rays`, `.ui-hero-roundel`), `ui/kit/delight.js` (`.ui-burst-word`) | First arrival, milestones | Sunburst rays, word burst |
| Bench | `.ui-bench`, `.ui-bench-seat` | Supreme Court board | Nine chair silhouettes |
| Scrapbook | Career "The scrapbook" bar | Career | A tan bar; clipped front pages go here |

## 7. Faults noticed in passing (not part of the realism question, but builders will meet them)

- `turn-report-3-1280.png`: the Gazette's lead picture is an empty frame with a small white box; the same story on `frontpage-1280.png` draws the cut.
- `person-clark-390-fold.png`, `person-crosbie-390-fold.png`: the regard word is clipped at the right edge of the dossier.
- Sticky live keys cover content at the top of the fold on `election-night-start`, `leadership-convention-ballots`, `qp`, `qp-result` and `convention-count` at 1280.
- `fast-forward` and `while-you-were-away` at week 7 are almost empty pages.
- `#results` before any election, `#live` in recess and `#cabinet` have no picture and little content: natural places for a photograph.
- The first-pass script could not open `#thread/cau-w1` and `#thread/rel-1-0` at week 7 (those threads had rolled off); threads were captured in the second pass from the board's current list.
- The 1280 newscast slides after pressing Next were not saved as separate files (the role-based button lookup found nothing; the key is `[data-action="tv-next"]`). A slide is visible in `tv-newscast-2-1280`, `tv-newscast-390`, and both Night newscast shots.
- The phone drawer (`#pr-drawer`) was not captured: the click on `[data-action="margin"]` timed out; I did not find out why.

## 8. Files

- Screenshots and index: `/home/user/realism-work/shots/current/` (510 PNG, `INDEX.md`, four `index*.json` capture logs).
- Contact sheets: `/home/user/realism-work/audit/sheets/` (22 sheets at 1280, 11 at 390, three composite sheets of full pages).
- Scripts: `/home/user/realism-work/audit/scripts/` (`capture.mjs`, `fixup.mjs`, `mkindex.mjs`, `sheets.sh`, `probe.mjs`, `probe2.mjs`, `fontcheck.mjs`, logs).
- This report: `/home/user/realism-work/audit/screens.md`.
