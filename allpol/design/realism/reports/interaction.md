# AllPol: interaction, motion and sound-hooks audit

27 December 2026. Branch `realism`, read only. Game served from `/home/user/whip-realism/allpol` on port 8803 (stopped at the end). Played in desk mode (the local server answers 404 for the API, so no model was called).

## 0. What was done, and what was not

**Done**

- Played as a new Liberal MP (Nova Scotia) with real taps at 390x844 (touch) through the builder, the oath, My Office, Messages, the forum (read, Hear hear, reply, aide's read, send), End the turn, the waiting screen and its mini game, the turn in review, the newsstand, a paper, the newscast, polls. Turns 1 and 2 by taps (`play.mjs`); turn 3 by taps under 4x CPU throttle, ending it into turn 4 (`measure.mjs`).
- Reached Question Period, a pending division (cast a vote), a held division, the campaign trail, election night (all five steps) and the riding results on the phone (`live.mjs`). The nine recess turns before the House sits, and the campaign weeks, were advanced through the engine hook the tests use, not by taps.
- Played the same first turn at 1280x800 with the mouse, and ran a keyboard-only pass (`keys.mjs`).
- Measured tap-to-drawn, long tasks, layout shifts and scroll frames at 390 wide, CPU throttled 4x.
- Read `ui/styles/motion.css`, `ui/kit/motion.js`, `ui/kit/delight.js`, `art/anim.js`, `art/juice.js` (head), `tests/ui/motion.test.mjs`, `design/STYLE.md` section 9, `ui/app.js`, `ui/core.js`, `ui/bridge.js`, `ui/kit/waiting.js`.

**Not done, or limited**

- The desktop play-through stopped at the waiting screen (the script's click on a mini-game answer timed out; cause not investigated). The turn report, newsstand and newscast were not played at 1280 with the mouse; the route tour at 1280 did screenshot them.
- A swearing-in to cabinet, a leadership result, a death and succession, and a party convention floor were not reached in play. They are described from code only.
- No reduced-motion play-through was run. Reduced-motion behaviour is from the code and the existing test.
- The wait between turns was 2.1 to 2.5 s because desk mode writes nothing. The real online wait (the owner calls it long) was not measured: calling the model is forbidden here.
- Web fonts were stubbed out in every run, as the tests do, so layout shift from font swap is not in the numbers.
- Scroll frame times come from headless Chromium with software compositing. They show the main thread is idle while scrolling; they do not show GPU raster cost on a real phone.
- No upgrade below was prototyped. Costs are estimates from reading the code.

Screenshots: `/home/user/realism-work/audit/shots/` (contact sheets `tour-phone-sheet.png`, `sheet-a.png`, `sheet-b.png`, `sheet-c.png`, `sheet-live-a.png`, `sheet-live-b.png`).

---

## 1. The headline findings

1. **Every action redraws the whole page from a string.** `render()` in `ui/app.js` (line 110) does `root.innerHTML = shell(body)` for every route change and for nearly every same-page action. The probe saw the root replaced on 25 of 30 tapped controls on the phone and 21 of 24 at 1280 (the exceptions: the add-to-plan select, Reply, Read it over, Open the paper, and one builder scroll link), including "I'll be there", a builder choice, and Hear hear. The page is fast (first change 3 to 50 ms unthrottled), but nothing can carry over between two states: no element survives to be moved, pressed, lifted or filed. This is the single fact that makes the game feel like a document being reloaded, and it sets the cost of every upgrade below.
2. **Keyboard focus is lost on every same-page action.** After pressing Enter on "I'll be there", on an appearance, or on Hear hear, `document.activeElement` was `BODY` each time. A keyboard player is thrown back to the top of the page after each choice. (A route change is handled: focus goes to the page heading.)
3. **There is no sound of any kind and no place to hang it.** No `AudioContext`, `<audio>` or `.play()` anywhere in `ui/`, `art/`, `engine/` or `index.html`. There is no event bus in `ui/app.js`, `ui/core.js` or `ui/bridge.js` (bridge is re-exports only). The engine's `Game` has an emitter with four events (`change`, `milestone`, `wire`, `gm-notice`); the client listens to three and **nobody listens to `wire`**.
4. **The motion rules today forbid most of what the owner is asking for.** "Nothing loops except the on-air dot", "one reveal per screen", "the page: main fades in over 160 ms, nothing rises or slides". These were written for a printed look. They need rewriting, not extending (section 4).
5. **The big moments are web pages with a button.** Election night is "tap for the next region", the page jumps 1,000 to 1,200 px per tap, and a milestone toast sat on top of the results for five seconds. A held division opens with the final count already printed; the chamber where members rise is 1,407 px down the page on a phone and the Skip key 2,253 px down. The newscast does not play until Play is tapped, then changes slide about every nine seconds with no movement in the picture.
6. **End the turn gives no feedback for about a second on a slow phone.** At 4x throttle the waiting screen appeared 972 ms after the tap, behind one 817 ms long task.
7. **The forum index is the heavy screen:** 6,300 to 6,500 DOM nodes, 9,200 px tall on a phone, 753 ms from tap to drawn at 4x (one 671 ms long task), and it is the screen the player returns to after every turn (834 ms, 806 ms of long tasks).

---

## 2. Catalogue of interaction patterns

"Root swap" means the whole of `#ui-root` was replaced. Times are unthrottled first-DOM-change times from `play.mjs`.

| Pattern | Where | What happens today | How it feels |
|---|---|---|---|
| Route change (tab bar, link) | everywhere | Root swap, scroll to 0, `main` fades in 160 ms (`m-fade`). Header, wire and tab bar are redrawn too. 20 to 110 ms. | A page load. No sense of going from one room to another; the office, the House and a newspaper arrive identically. |
| Same-page choice | office (32 re-renders with `keepScroll`), people (13), settings (7), forum (6), talk (5) | Root swap with scroll kept. 3 to 20 ms. | Instant, but the thing tapped vanishes and a new copy appears. Focus lost. No object moves (an accepted invitation does not go into the diary; it is just redrawn as accepted). |
| Builder choice (pill, radio list) | `#new` | Root swap per choice; chosen answer collapses to a line with a Change key; `ui-ink` and `ui-tl-in` play on the story panel. On desktop choosing a riding moved the scroll 646 to 448. | The best-feeling form in the game (the story writes itself), but still a form: pills, a search box, 95 radio inputs. |
| Sticky "Your story" bar | builder, phone | In the full-page capture it overlaps the "Your name" heading. | Minor. Seen in a stitched screenshot; not confirmed as a live overlap. |
| Text entry | name, search boxes, composer, signature, appearance topic | Plain inputs and one `textarea`; the composer sits on a "House of Commons Debates" sheet with a word meter. | The composer is the nearest thing to a physical object. Everything else is a web input. |
| Select | office "add to the plan" | A native `<select>`; first change at 104 ms. | The most form-like control in the game, at the centre of the main loop. |
| Disclosure | 7 to 11 `<details>` per page (presets, constituency office, "rest of the week", polls one by one) | Native open and shut, no motion. Controls inside a shut one are in the DOM but not reachable (three of my taps failed for this reason). | Fine, but abrupt, and it hides main-loop controls (presets, constituent requests, quests). |
| Drawer | phone strip "N on your desk" | Toggles `hidden`; content is drawn on open. Escape shuts it and returns focus. | Works. Pops, does not slide. |
| More menu | tab bar | Toggles `hidden`. Escape shuts it. | Works. Pops. |
| Toast (telegram strip) | under the header | One at a time, queued, 4.2 s (milestones 5.2 s), `role=status`, dismiss key. | Reads well. Covers content at the moment it matters: a milestone strip sat over Question Period and over election night. Tapping Reply while a strip was up caused a 0.024 layout shift attributed to `ui-toasts`. |
| Hear, hear / Shame | posts | Root swap, count goes up, a word and ten coloured confetti dots (`ui-cheer-up`, `ui-confetti`), a strip saying who will remember it. | The one control with a consequence you can feel. The confetti is the cartoon the owner means. |
| Reply | thread | No root swap; smooth scroll to the composer (14 to 2,291 px on the phone), focus in the text box. First change 95 ms; 461 ms at 4x. | Good. |
| Read it over (aide) | composer | In place, a memorandum sheet appears under the composer. | Good; one of four controls that change the page in place. |
| Send | composer | Root swap, scroll to 0, jump to the last page of the thread, strip "Caucus speech posted". Three long tasks (140, 131, 71 ms) at 4x. | The post you wrote disappears and you are at the top of a new page. No sense of having delivered something. |
| Phone slip | Messages, in-tray | A pink "While you were out" slip, slightly rotated, with checkboxes drawn on it. | The most physical object in the game, and it does nothing when touched except navigate. |
| Start a conversation | `#pm/new` | A search box and a list of 17 people; picking one is a root swap. | A contacts form. |
| End the turn | strip, rail, office | A confirm page (`#office/end`), then the waiting overlay cross-fades over the page. | Two taps, no weight. See section 5.1. |
| Waiting screen | overlay | Modal (page behind is `inert`), a drawn clock tower whose hands sweep, six stage pips, a teletype of headlines every 2.6 s, the whip's count game. Goes on by itself unless a round is running. | The most alive screen in the game. In desk mode it said "Done" within 1.5 s while the title still read "The fortnight is being written" and the sub-line "The papers are on your desk". |
| Turn in review | `#wrap/N` | 8,000 px page. Numbers count up (1.1 s), a stamp thumps, "Open the paper" unfolds a front page in place. | A long report. The counting numbers are the only motion; the result of two weeks arrives as a scroll. |
| Newsstand | `#news` | A front page drawn tilted on a rack; a link. | The tilt is a hint of a real object; it does not respond. |
| Newspaper issue | `#news/paper/..` | 7,600 to 8,400 px single column. | A web article. |
| Newscast | `#news/tv/..` | A drawn set in a rounded frame, Previous / Play / Next keys, 9 slides, 18 `tv-go` jump keys. Idle for 6 s: still on slide 0. After Play: one slide in 9 s. | A slide show. Nothing in the picture moves. |
| Question Period | `#qp` | Dark studio ground, two faces, the Speaker, a noise dial that swings (`setHeckle`, 650 ms), a Speaker's list of chips, "Next question" key. Each tap is a root swap and a smooth scroll to the new item. | The dial is good. Otherwise a list revealed one row per tap. |
| Division (pending) | `#vote/..` | Four keys (Rise for the yeas / nays, Stay seated, Stay away), the whip's line marked with a dashed ring; choice redraws the page. | Clear. No weight for a recorded vote. |
| Division (held) | `#vote/..` | Final count printed at once; a toast "Carried: yeas 140, nays 124". The chamber and the "Watch the members rise again" key are below the fold. | A result slip. |
| Election night | `#night` | Region by region on a key. Squares flip (`sb-flip`, up to ~100 at once), calls list, your riding's bars, then the sunburst "DECLARED". | The right idea, paced by a button, and the page jumps: 0 to 1,032, then to 2,225 px. |
| Sunburst | oath, declared, leader, government falls | 1.2 s, blue or gold rays over the whole screen, a tilted card. | Legible but it is a poster effect; it hides the page it celebrates. |
| Hover (desktop) | 103 hover rules of 4,435 | Colour changes. | Adequate. |
| Press | `.ui-btn:active` | `translateY(1px)`, shadow off, 120 ms. Only 3 `:active` rules in all the CSS. `-webkit-tap-highlight-color` is the browser default blue. | Buttons give a little. Links, cards, slips, rows and tabs give nothing. |
| Keyboard | all | Tab order is sensible; 30 `:focus-visible` rules; no ring was missing in the 14 stops checked on the office. No shortcut keys at all (g, n, j, k, ?, /, e, arrows did nothing). | Usable, slow, and broken by finding 2. |
| Touch targets | phone | Under 44 px in one dimension: 53 of 116 on the index, 12 of 99 on the office, 11 of 35 on a thread, 10 of 21 on the House. Under 28 px tall: 34 on the index (board and thread links are 16 px tall lines). | The index is the worst: a wall of text links. |
| Gestures | none | No `touchstart`, `pointermove`, drag or swipe handler anywhere. `pointerdown` is used once, in the builder, to defer a redraw. | Nothing can be dragged, swiped, flicked or held. |

What never moves: the header, the wire strip (it steps), the tab bar, every face, every scene picture, every chart after its first draw, the chamber (one `ap-glow` on your seat), the newsstand, the desk.

---

## 3. Measurements (390x844, touch, CPU throttled 4x)

From `scripts/measure-4x.json`. "Drawn" is the first frame after the first DOM change following the tap. Long tasks are those over 50 ms that began after the tap.

| Action | First change | Drawn | Long tasks (ms) | Nodes after |
|---|---|---|---|---|
| Tab to My Office | 104 | 179 | 132 | 1,547 |
| Office: accept an invitation | 64 | 109 | 80 | 1,509 |
| Office: add an appearance | 73 | 118 | 88 | 1,514 |
| Tab to Messages | 48 | 89 | none | 519 |
| Tab to Newsstand | 175 | 201 | 148 | 1,252 |
| Newsstand to a paper | 175 | 202 | 139 | 1,911 |
| Newsstand to the newscast | 125 | 156 | 77 | 1,264 |
| Tab to The House | 135 | 207 | 147 | 3,794 |
| **Tab to The Hill (forum index)** | **541** | **753** | **671** | 6,385 |
| Index to a board | 144 | 230 | 143 | 1,570 |
| Board to a thread | 88 | 189 | 134 | 749 |
| Thread: Hear, hear | 75 | 115 | 87 | 753 |
| Thread: Reply (composer) | 461 | 466 | none | 749 |
| Thread: Send the post | 31 | 227 (settled 472) | 140, 131, 71 | 1,382 |
| Strip to End the turn page | 89 | 127 | 72 | 384 |
| **End the turn to waiting screen on view** | | **972** | **817**, 52, 151 | |
| End the turn to resolved (desk mode) | | 2,109 | | |
| **Turn report to next turn (index)** | 565 | 834 | 71, **606**, 61, 68 | 6,486 |

- **Long tasks:** 29 over the session; 3 over 200 ms; the longest 817 ms (End the turn). Every route change costs one long task of 70 to 150 ms; the index costs 600 to 670 ms.
- **Layout shift:** session total 0.115 (0.075 not following input), 6 shifts. Sources named by the browser: `ui-toasts` (0.024, a strip leaving while the composer opened) and `ui-foot` (0.015, after sending a post). No shift was recorded on any route change. Fonts were stubbed, so font-swap shift is not counted.
- **Scroll** (touch fling of up to 6,000 px at 2,400 px/s, frame gaps from `requestAnimationFrame`):

| Screen | Height | Nodes | Median frame | Frames over 33 ms | Worst |
|---|---|---|---|---|---|
| Forum index | 9,242 | 6,385 | 16.7 | 0 of 159 | 16.8 |
| Newspaper issue | 7,630 | 1,911 | 16.7 | 0 of 160 | 16.8 |
| Turn in review | 8,093 | 1,292 | 16.7 | 0 of 159 | 16.8 |
| Polling brief | 4,623 | 1,292 | 16.7 | 0 of 104 | 16.8 |
| Rolodex | 3,791 | 2,434 | 16.7 | 0 of 83 | 16.8 |
| The House | 2,650 | 3,794 | 16.7 | 0 of 54 | 16.8 |
| My Office | 4,405 | 1,519 | 16.7 | 1 of 93 | 50 |
| Newscast | 4,566 | 1,264 | 16.7 | 1 of 96 | 116.7 |

Scrolling is not the problem: no script runs on scroll. The budget that matters is the redraw. Any transition added to route changes has to fit round a 70 to 150 ms main-thread block on ordinary screens and a 600 ms block on the index.

Unthrottled, the same actions drew in 3 to 110 ms.

---

## 4. The motion rules today

Sources: `design/STYLE.md` section 9, `ui/styles/motion.css` (loaded last), `ui/kit/motion.js`, `ui/kit/delight.js`, `art/anim.js`, `tests/ui/motion.test.mjs`.

**Tokens** (CSS `--m-*`, mirrored in `MOTION`): press 120 ms, sheet 160, page 160, enter 240, front page 320, stamp 140, bar 600, count 1100, flap 60, stagger 60 (8 items at most), burst 1200, picture 320. Easings: `cubic-bezier(.2,.8,.2,1)` and a "thump" overshoot `cubic-bezier(.3,1.5,.5,1)`.

**Rules as written**

- Motion means a result arriving. One reveal per screen, played once per event, with a visible Skip.
- The page: `main` fades in over 160 ms. Nothing rises or slides.
- Nothing loops except the on-air dot. `motion.css` actively switches off the title and hero rays.
- The sunburst is reserved for four moments (`sworn`, `declared`, `leader`, `fallen`); 1.2 s; `pointer-events: none`; routine results get a toast, never both. Toasts wait for a burst to clear.
- Pictures fade in over their fallback in 320 ms and never shift layout.
- Under reduced motion (system preference, or Settings, which sets `html.is-reduced`) the final state is drawn directly.

**Mechanisms**

- `once(key)` in `ui/kit/motion.js`: a session-scoped set (kept in `sessionStorage`, last 400 keys) so a re-render or a return visit shows the end state, not a replay. This matters because of finding 1: without it every root swap would replay every animation.
- `motionReduced()` and `art.reduced()`: two tests of the same thing, both consulted.
- `art/anim.js`: `play()` wraps the Web Animations API and applies the last keyframe under reduced motion. Helpers: `pulse`, `shake`, `flipCard`, `slideIn`, `revealFrontPage`, `stampOn`, `countUp`, `typeOut`/`typeDone`, `animateDivision` (rows rise, the count ticks, a banner is stamped; at most 8 s; abortable), `setHeckle`, `cascade`. The file header says "Sound-free".
- `ui/kit/delight.js`: `sunburst`, `cheer`, `stampsIn` (an IntersectionObserver that thumps stamps as they scroll into view, with a 2.5 s safety), `enter` (the 160 ms fade).

**What the test guards** (`tests/ui/motion.test.mjs`, two tests)

1. Under reduced motion a held division shows the final count, the result in words and no Skip; the turn report's numbers read their final value at once; election night is shown at its end with no step key; a burst, if present, has `is-still`.
2. The sunburst never takes a click (`pointer-events: none`, a link under it still works), only the four moments earn it, and its duration is exactly `1.2s`.

**Where the code and the rules disagree**

- `app.css` still declares infinite loops that the rules forbid (`ui-spin` on rays at lines 802 and 811, `ui-blink`, `ui-wait-pulse`, `ui-live-pulse`, `ap-tick` 40 s ticker, the caret). `motion.css` overrides the rays; the others run.
- `cheer()` checks `art.reduced()` only, not `motionReduced()`.
- 31 keyframes, 69 animation rules and 45 transition rules exist, against 39 reduced-motion lines spread over 11 files. There is no single switch.
- `revealFrontPage` is a 900 ms spin from 8 per cent scale through 720 degrees (the spinning-newspaper gag), not the 320 ms the table gives.

**What must change for the new direction.** Keep: `once`, Skip on every staged sequence, the reduced-motion contract and its test, "never takes a click", "never shifts layout". Replace: "nothing loops" (a room needs ambient life: a lamp, rain, a television picture), "one reveal per screen", "nothing rises or slides", the sunburst, the confetti, the spinning newspaper. Add: a rule that ambient motion is slow, small, stops when the tab is hidden, and is off under reduced motion; and one global switch (`html.is-reduced *` with a short allow-list) so new work cannot forget it.

---

## 5. Proposed upgrades

Cost key: **S** up to a day, **M** two to four days, **L** a week or more, for one builder, with tests. All are estimates; nothing was prototyped.

### 5.0 Foundations (do these first; everything else depends on them)

**F1. One stage seam** (section 6). Scenes and moments are announced from one module. The scene director, the sound and the music listen to it. **S.**

**F2. Keep what the player touched.** In `render()`, before the swap, record the focused control (its `data-action`, its data attributes and its index among same controls) and the pressed element's box; after the swap, put focus back on the matching control. Fixes finding 2 for every screen at once. **S.**

**F3. Scene transitions without rewriting the renderer.** Wrap the swap in `document.startViewTransition(() => { root.innerHTML = ... })` where the API exists; otherwise swap at once as today. Give the nameplate, the wire and the tab bar a `view-transition-name` so they hold still while the room changes, and name the one object that carries over (the paper you tapped, the folder, the slip) at the moment of the tap. Keyboard and touch are unaffected (it is the same navigation). Reduced motion: skip the transition call. Risk, unmeasured: the snapshot cost on the 6,400-node index on a slow phone, on top of its 600 ms redraw. Mitigation: no carried object into or out of the index, a plain cross-fade there, and F4. **M**, including a throttled measurement before it is adopted.

**F4. Shrink the index.** 6,385 nodes and 9,242 px on a phone, redrawn after every turn. Draw shut categories as headers only, and use `content-visibility: auto` on board groups. Not a styling job, but every scene transition into the game's home screen pays for it. **M.**

**F5. Immediate press feedback, everywhere.** One CSS block: every pressable thing (keys, cards, slips, rows, tabs, papers) answers within a frame on `:active` with the response of its material (section 5.2), and the tap highlight is set to transparent so the browser's blue flash goes. Keyboard: the same state on `:focus-visible` plus Enter or Space. Reduced motion: a shade change, no movement. **S.**

**F6. First paint before work.** End the turn and Send must draw their response, then start the engine: put the heavy call after two animation frames. Removes the 972 ms dead tap. **S.**

**F7. Toasts stop covering the stage.** On stage scenes (Question Period, division, election night, convention, newscast) hold milestone strips until the sequence ends, or dock them in the lower third as a caption. One condition in `toastNext()`. **S.**

### 5.1 The six big moments

Each sequence has: a Skip key on view from the first frame and reachable by Tab and Escape; an end state that is a complete, readable page; `once(key)` so a return shows the end state; under reduced motion the end state at once with one still picture and one sound cue. None of them blocks: the player can leave at any time.

**1. End the turn, and the wait.** Screens: `#office/end`, the waiting overlay, `#wrap`.
- *Now:* confirm page, cross-fade, a clock tower, a teletype; then an 8,000 px report.
- *Staging:* closing the day. The diary on the desk shuts (the plan you made is the page that closes), the desk lamp clicks off, and the view goes to the window: the Hill at dusk, going through the fortnight in light (the engine already reports six stages through `onProgress`; each stage is a change of light and a line on the teletype). The teletype stays, with paper and a carriage. The whip's count stays as it is, on a card on the sill. When the turn is ready the morning paper lands on the mat or the desk: the front page of the lead paper, face up. Tapping it (or Enter) opens the report; the report's first screen is that front page and the fortnight's four numbers, not a scroll.
- *Keyboard:* Enter confirms, Escape cancels before commit; the overlay is already a proper modal with focus moved in; the paper is a focused button.
- *Touch:* tap. No gesture required. Optional: pull the diary shut.
- *Reduced motion:* a still of the window at night, the stage list as text (as now), then the paper.
- *Sound:* lamp click, room tone, teletype ticks per line, music moves to the wait theme, the thud of the paper.
- *Cost:* **L** (new pictures for the window in several lights are the imagery team's; the sequencing is M).

**2. A division in the House.** Screens: `#vote/<id>` held and pending, the turn report's vote lines.
- *Now:* final count at the top; chamber 1,407 px down; Skip 2,253 px down.
- *Staging:* the bells first (the division bells are the cue; on a pending vote they ring on the House tab). Open on the chamber, full width, from the gallery, with the count as two brass counters over it and Skip beside them. The Speaker's "Call in the members". Rows rise and are counted as `animateDivision` already does, yeas then nays, the counters turning. Your own row is held a beat and marked. Then the Clerk's slip is handed up and the result is read; the stamp goes on the bill's page, not across the chamber. A confidence defeat holds on the silent chamber for a second before anything else appears.
- *Casting your vote (pending):* the four keys become the act itself: rise for the yeas, rise for the nays, stay seated, stay away, with the whip's line shown as the whip's note on your desk. The choice is confirmed in place (your seat in the chamber changes) without a redraw.
- *Keyboard:* the four choices are a radio group with arrow keys; Enter confirms; Escape skips the count.
- *Reduced motion:* the chamber as a still with all members shown by how they voted, the final counters, the result in words (what the test already asserts).
- *Sound:* bells, the chamber's murmur, the Clerk's count as soft ticks (not 282 clicks: one per row), desk-thumping on the result, silence on a government's fall.
- *Cost:* **M** (the animation exists; this is layout, pacing and the in-place vote).

**3. Question Period.** Screens: `#qp`, `#qp/<week>`.
- *Now:* one row per tap, with a good noise dial.
- *Staging:* the floor as a place: the Speaker's chair, the two front benches, your seat. The camera (a slow crop of one wide picture, not 3D) is on whoever has the floor. Questions and answers arrive as speech, typed at reading speed with `typeOut`, which the game already uses for streamed text. The noise in the House is the room itself (the murmur rises and falls with the dial) and the dial stays as the instrument. The Speaker's list is a slip in the Speaker's hand; your name moves up it. When it is your turn the light changes on your seat and the composer is your order paper: you are standing.
- *Pacing:* it runs by itself with a Pause key and a Next key; today's step-per-tap stays available as the reduced-motion and keyboard path.
- *Keyboard:* Space pauses, right arrow is next, Escape skips to the end; focus stays on the transport keys through each step (needs F2).
- *Touch:* tap anywhere on the floor for next.
- *Reduced motion:* today's behaviour with still pictures.
- *Sound:* room murmur tied to the dial value, "Order!" on the Speaker's intervention, desk thumps for a good line, heckle swell for a bad one.
- *Cost:* **M to L.**

**4. Election night.** Screens: `#night`, `#by/<id>`, `#results`.
- *Now:* five taps, page jumps of over 1,000 px, a toast over the board, then the sunburst.
- *Staging:* a television broadcast, full screen on the studio ground, that does not scroll. One fixed frame: the board (the squares the game already draws, as a lit studio board), the seat bar with the majority line, a lower third that carries calls as they come ("Saint John: Liberal gain from Progressive Conservative"), and a clock. Regions arrive on the clock as the polls close, at a pace of about 12 to 15 s a region, with Pause, Next region and Skip to the result always on view. Your own riding is a cut-in: the returning officer's count, every candidate, bars growing. The declaration is the anchor's desk card and the board locking, not a sunburst. Then the room: the winner's hall.
- *Keyboard:* Space pauses, right arrow next region, Escape or End to the result, Tab reaches board squares (each is already a link to a riding).
- *Touch:* tap the lower third for next; the board is pannable only if it overflows.
- *Reduced motion:* the finished board, the declaration in words, the results link (what the test asserts today).
- *Sound:* broadcast sting on opening, studio bed under the board, a short call tone per called seat (rate-limited to about four a second), the theme at the declaration; a different, smaller cue for your own riding.
- *Cost:* **L.** The data, the squares, the flip and the step logic exist in `live.js`; the fixed frame and the clock are new.

**5. A swearing-in, and a leadership result.** Screens: the oath in the builder (`create.js` line 555), cabinet appointments (`#cabinet`), `#convention`, `#race`.
- *Now:* the blue sunburst "SWORN IN!" over the welcome thread; "A NEW LEADER" in gold over the convention count. (Convention and cabinet not played; from code.)
- *Staging, the oath:* the Clerk's table. The Test Roll is a real page; your name is written on it (your typed name, in a hand); the Clerk's stamp. Then the door of the chamber. This is the first minute of the game and should be the best fifteen seconds in it.
- *Staging, cabinet:* Rideau Hall, the oath book, the Great Seal; the new title goes onto your nameplate, which is the one object that carries over to the header.
- *Staging, leadership:* the convention floor. Ballot by ballot as now, with the count posted on a hand-lettered board, a candidate dropping off and walking to another's box, and on the last ballot the hall goes up: placards, the band. The result is the hall, not an overlay.
- *Keyboard / touch:* each is a short sequence with Skip; the oath needs one deliberate act (Enter, or a tap on the roll) so the player takes it.
- *Reduced motion:* one still (the signed roll; the board with the final count) and the words.
- *Sound:* the room, the pen, the stamp, a short fanfare written for the game; for the convention, the hall.
- *Cost:* **M** each for sequencing, plus pictures.

**6. A death and succession.** Screens: `#end` (`week.js` line 176 on: an obituary page with a record table, tributes, what falls vacant), then `#new` with a successor.
- *Now:* (from code, not played) a newspaper obituary page with keys to read the papers, export, and continue with a new character.
- *Staging:* quiet. The music stops. The office with the lamp off and the chair empty; the flag on the Peace Tower at half-mast in the header picture; then the obituary as the paper it is, with a photograph. Tributes arrive one at a time as telegrams. No stamp, no counter, no cue louder than room tone. The hand-over ("continue the storyline with a new character") is the nameplate being changed on the office door.
- *Keyboard / touch:* nothing to do but read and choose; the choice keys appear after the page has settled, not under an animation.
- *Reduced motion:* the same page, still.
- *Sound:* silence, then a single slow theme; the Wire's bell for the bulletin.
- *Cost:* **M.**

### 5.2 How objects should respond

The rule for all of them: an object answers the finger within a frame, in the way its material would, and the same answer is available to the keyboard on focus and Enter. None needs a gesture; gestures are an extra on touch.

| Object | Where it is today | Response | Keyboard | Reduced motion | Cost |
|---|---|---|---|---|---|
| **Paper** (newspapers, memoranda, letters, Hansard sheets, the composer sheet) | newsstand, wrap, office memo, composer, turn report | Lifts on press (a shadow grows, 2 to 3 px rise), settles on release. A newspaper opens from the rack into the reading view as the same object (F3). A long paper turns by page or section, not one 8,000 px column, with the column staying available as "read as one page". A sheet you send slides off the desk. | Enter opens; Page Up/Down or arrows turn; Escape puts it back. | Shade change; opens at once. | M |
| **Folders and the in-tray** | `#intray`, office "4 in the in-tray", the phone drawer | The tray is a stack you can see the depth of. A folder opens with its tab; items are dealt out. Handled items go to the out-tray, visibly; that is the missing answer to "what did my tap do". | Tab through items; Enter opens; a key files it. | Count changes; no travel. | M |
| **Telephone and slips** | Messages, slips in the in-tray, tab badge | A waiting call is a lit line key on the phone, pulsing slowly (ambient, off under reduced motion). Picking up: receiver click, the line opens, the other person's first words are typed out. Slips are torn off the pad when answered. Choosing who to call is the Rolodex card, flipped to, not a list of 17 rows. | Enter picks up; Escape hangs up; arrow keys through the Rolodex. | Line shown as lit, no pulse; text at once. | M |
| **Stamps** | wrap stamp, grade boxes (`data-stamp-in`), division banner, seals | Keep the thump (140 ms, overshoot); add ink that is uneven and a slight offset each time (already seeded per word in `juice.js`); the page under it dips 1 px. Never over text. The player's own stamping (file, approve, decline) is press and hold for 150 ms on touch so it is deliberate, and Enter on keyboard. | Enter. | Stamp present, no thump. | S |
| **Boards** (departures board, seat bar, polling boards, the Speaker's list, convention count) | `#board/airport`, studio screens, `#polls`, `#convention` | Split-flap rows turn letter by letter with the existing 60 ms flap, capped; chalk or card boards are written, not faded. A changed row is the only thing that moves. Rows are pressable where they lead somewhere. | Tab to rows; Enter opens. | Final rows. | S to M |
| **Television** | `#news/tv`, election night, the wait | A 1979 set: it warms up (a line opening to a picture, about 400 ms), the picture has scan lines and slight bloom, the channel changes with a roll. The newscast plays when opened (sound permitting, section 6) with captions always on, and holds a lower third per item. The anchor still does not need to move; the graphics do. | Space play/pause, arrows previous/next, numbers for items. | Picture on at once; no roll, no flicker (flicker must never exceed three flashes a second in any mode). | M |
| **The diary** (the schedule) | My Office: an hour bar, invitations as cards, a `<select>` to add | A desk diary open to the fortnight. Invitations are cards on the desk; accepting one moves it onto the day (F3 gives the travel). The hours left are the blank lines. Adding is choosing from a tray of cards, not a select. Dragging a card to a day is an extra on touch and mouse; tap, then tap a day (or Enter, then arrows) is the base. | Full: arrows between days, Enter to place, Delete to remove. | Card appears on the day. | L (it is the main loop; needs care and its own tests) |
| **The Rolodex** | `#rolodex`, `#pm/new` | Cards flip through on wheel, swipe or arrows; the card you stop on can be pulled to call or write. `flipCard` exists. | Arrows, type-ahead by name, Enter. | A list, as now. | M |
| **Hear, hear** | posts | Desk-thumping, not confetti: the key gives twice, the count turns over, the room answers (sound). | Enter. | Count changes. | S |
| **The chamber map** | `#chamber`, `#house` | Seats answer hover and focus with the member's name plate; your seat is lit as now. Pinch or wheel zoom on a phone (3,300 nodes; keep it as one SVG). | Arrow keys seat to seat along a row. | Same without easing. | M |

### 5.3 Scene transitions

One wide rule: **a tab is a place, and going there is a cut with a cause.** Five kinds only, chosen by the pair of scenes, in one table next to `ROUTES`:

| Kind | Used for | Motion | Length |
|---|---|---|---|
| **Stay** | same scene, new content (board to thread, paper to paper, a same-page choice) | content cross-fades; chrome and scroll hold still | 120 to 160 ms |
| **Carry** | an object opens (newsstand to paper, slip to conversation, invitation to diary, card to person) | the tapped object grows into the new page | 220 to 280 ms |
| **Walk** | between rooms (Hill, Office, Messages, Newsstand, House) | the room's picture and light change behind fixed chrome: a dip through shadow, not a slide; the tab bar marker travels | 240 to 320 ms |
| **Cut to air** | into the newscast, election night, a convention | the set's warm-up | about 400 ms |
| **Curtain** | End the turn, an ending | section 5.1 | staged, skippable |

Keyboard and touch use the same navigation as now. Browser Back runs the same kind in reverse. Reduced motion: every kind becomes an instant swap; focus and the spoken page title behave as they do today. A transition never delays input: the new page is interactive as soon as it is in the DOM. Budget: nothing over 320 ms outside the curtain, and the walk must not start until the new DOM is ready (so the 70 to 150 ms redraw is hidden behind the press feedback of F5, not behind a frozen frame).

Rooms also carry time: the index already computes a mood from month, sitting and night (`heroMood` in `ui/kit/scene.js`). That one value should set the light of every room, and the music's variation.

**Cost of the transition system:** F3 plus the table, **M**. Pictures per room are the imagery work, not counted here.

---

## 6. Sound hooks

### 6.1 What exists

- No audio code and no bus (finding 3).
- Natural single points already in the code:
  - `render()` in `ui/app.js`: every scene change passes line 111 (`root.dataset.route = S.route.name`).
  - The one global click handler in `ui/app.js` (line 227): every `data-action` passes through it and it knows whether a screen handled it.
  - `toast()` in `ui/core.js`: every notice.
  - `sunburst()` and `cheer()` in `ui/kit/delight.js`: the big-moment and applause call sites (5 and 2 callers).
  - `openWaiting()` in `ui/kit/waiting.js`: start, each stage (`progress`), ready, close.
  - `play()` in `art/anim.js`: every stamp, shake, flip and front-page reveal; `animateDivision`'s `onCount` and `banner()`.
  - `wireGame()` in `ui/app.js` (line 327): the engine's `milestone` and `wire` events.
  - `ui/kit/dialog.js` and `ui/kit/newscast.js`: sheets and the newscast transport.

### 6.2 The seam

A new module `ui/kit/stage.js` (about 40 lines, no imports from screens, safe in Node):

```js
export const SCENES = Object.freeze([...]);   // fixed list below
export const MOMENTS = Object.freeze([...]);  // fixed list below
export function scene(name, detail = {})  { emit('allpol:scene',  name, detail, SCENES);  }
export function moment(name, detail = {}) { emit('allpol:moment', name, detail, MOMENTS); }
function emit(type, name, detail, list) {
  if (!list.includes(name)) { console.warn(type, name); return; }
  try { globalThis.document?.dispatchEvent(new CustomEvent(type, { detail: { name, ...detail, at: Date.now() } })); } catch { /* never breaks the game */ }
}
```

Rules:

- Two document events only: `allpol:scene` (where the player is; it replaces the last one) and `allpol:moment` (something happened; one-shot).
- The vocabulary is fixed and frozen in this file. A name not on the list warns and is dropped, so a typo cannot become a silent missing cue, and a test can assert every name has a cue (or a deliberate "no sound").
- Dispatching never throws, never waits, and does nothing when nobody listens. Screens do not know audio exists.
- Listeners: `ui/kit/sound.js` (effects), `ui/kit/music.js` (score), and the scene director of F3. Sound and music own the "nothing before the first tap or key press" rule (create or resume the `AudioContext` inside the first `pointerdown` or `keydown`; queue nothing from before it), the volume and mute preferences (two new keys through the existing `setPref` in `ui/core.js`: `music` and `sound`, 0 to 1, remembered in `localStorage` like the others), and pausing on `visibilitychange`.
- Captions: every moment that carries meaning by sound alone is already on screen as text; the seam must not become the only carrier of information.

**Scenes** (19). Detail carries `{ route, sitting, month, night, campaign, mood }`.

`title`, `builder`, `hill` (forum index, boards, threads, search), `office`, `messages`, `newsstand`, `paper`, `broadcast` (newscast, radio), `house` (House page, chamber, polls and map), `question-period`, `division`, `campaign`, `election-night`, `convention`, `studio` (results, polling brief), `wait`, `review` (turn report, fast-forward), `ending`, `settings`.

**Moments** (32).

- Navigation and touch: `press`, `open-sheet`, `close-sheet`, `page-turn`, `denied` (the "Not now" toast).
- Writing and talk: `post-sent`, `draft-saved`, `aide-read`, `message-sent`, `message-in`, `call-pickup`, `call-end`, `typing` (streamed text, rate-limited).
- Applause: `hear`, `shame`.
- Desk: `plan-set` (accept, add), `plan-cleared` (regrets, veto, remove), `stamp`, `filed`, `hired`.
- Turn: `turn-commit`, `turn-stage`, `turn-ready`, `turn-next`.
- News: `paper-lands`, `wire-urgent`, `on-air`.
- The House: `bells`, `count-tick`, `division-result` (`{ carried, confidence }`), `order` (the Speaker).
- Elections: `seat-called` (`{ own }`), `declared`.
- Honours and endings: `sworn`, `leader`, `government-falls`, `milestone` (`{ tier }`), `death`.

### 6.3 Exactly where each is dispatched

| Event | File and place | Note |
|---|---|---|
| `scene(...)` | `ui/app.js` `render()`, right after `root.dataset.route = S.route.name` (line 111). Scene name from a fourth column added to `ROUTES` (for example `night: [live, true, 'night', 'election-night']`), with one override: `news` with `args[0] === 'tv'` or `'radio'` is `broadcast`, `news/paper` is `paper`. Dispatch only when the scene name or its detail changed, so same-page redraws are silent. | The only scene dispatch besides the wait. |
| `scene('wait')`, then the previous scene again | `ui/kit/waiting.js` `openWaiting()` after the element is appended; `close()` | The overlay is not a route. |
| `moment('turn-stage', { id })` | `waiting.js` `progress()` when `stage` changes | six per turn |
| `moment('turn-ready')` | `waiting.js` `ready()` | the paper lands |
| `moment('turn-commit')` | `ui/screens/office.js` `commitWeek()` first line (222); `ui/screens/week.js` fast-forward at line 257 | |
| `moment('turn-next')` | `week.js` `onAction` `next-week` | |
| `moment('press', { act })` | `ui/app.js` global click handler, after `const act = a.dataset.action` (line 234). Plus one delegated listener in the same place for `a[href^="#"]` so links and tabs are covered. | One place for every key in the game. The sound module maps `act` to a material (key, paper, phone) from a small table; unknown actions get the default key. |
| `moment('denied')` | same handler, in its `catch` (line 245) | |
| `moment('open-sheet')` / `close-sheet` | `ui/kit/dialog.js` open and close; `margin()` and the More toggle in `app.js` | |
| `moment('milestone', { tier })` | `ui/app.js` `wireGame()`, inside `game.on('milestone', ...)` (line 342) | |
| `moment('wire-urgent')` | `ui/app.js` `wireGame()`: add `game.on('wire', ...)`. The engine already emits it at `engine/api.js` 583 and 584; today nothing hears it. | Also the hook for a visible bulletin. |
| `moment('message-in', { n })` | `ui/app.js` `shell()`: when `pendingPm()` is greater than the last value seen | one place, no engine change |
| `moment('paper-lands')` | `ui/app.js` `shell()`: when `newPapers()` turns true; and `art/anim.js` `revealFrontPage()` | |
| `moment('hear')` / `moment('shame')` | `ui/kit/delight.js` `cheer()`, by its word | callers at `forum.js` 538 and 563 need no change |
| `moment('sworn' / 'declared' / 'leader' / 'government-falls')` | `ui/kit/delight.js` `sunburst()`, mapping its existing `o.moment` (`fallen` becomes `government-falls`), before the `once` test returns, guarded by the same `once` key | all five call sites covered: `create.js` 555, `live.js` 473 and 476, `week.js` 220, `house.js` 268. When the sunburst is replaced by staged sequences the dispatch stays in the replacement. |
| `moment('stamp')` | `art/anim.js` `stampOn()`; `delight.js` `stampsIn()` `go()` | |
| `moment('count-tick', { yeas, nays })` | `ui/screens/house.js` `play()` inside the `onCount` callback (line 259) | one per row, not per member |
| `moment('division-result', { carried, confidence })` | `house.js` `play()` after the counts are set (line 262) | |
| `moment('bells')` | `house.js` `mount()` for a pending vote, once per vote id (`once`) | |
| `moment('order')` | `ui/screens/live.js` `mount()` on a Question Period step whose item is the Speaker's | needs the step's kind; in `live.js` only |
| `moment('seat-called', { own })` | `live.js` `mount()` at line 472 where the night's step is counted up; one per newly shown call, capped | |
| `moment('on-air')` | `ui/kit/newscast.js` `play()`; `live.js` when night step 0 becomes 1 | |
| `moment('post-sent')` | `ui/screens/forum.js` after `postWriting` resolves (line 645) | |
| `moment('aide-read')`, `draft-saved` | `forum.js` `comp-preread`, `comp-draft` handlers | |
| `moment('message-sent')`, `call-pickup`, `call-end` | `ui/screens/talk.js`: `pm-send` after `sendMessage` resolves (line 140), `pm-open`, `pm-close` | |
| `moment('typing')` | `art/anim.js` `typeOut()`, at most one per 60 ms | covers the composer stream, conversations and the wire page |
| `moment('plan-set')` / `plan-cleared` / `hired` / `filed` | from the `press` table by action name (`invite`, `plan-add`, `plan-take`, `appear` / `plan-veto`, `plan-remove`, `plan-clear` / `staff-hire` / `slip`, `card`) in the sound module, so `office.js` is not touched | |
| `moment('page-turn')` | `ui/screens/news.js` on paper section change; `week.js` `wrap-open-paper` | |
| `moment('death')` | `ui/screens/week.js` ending `mount()` when `e.kind === 'death'`, `once` per ending | |

Total: about 25 dispatch lines in 12 files, of which the three in `ui/app.js` (`render`, the click handler, `wireGame`) carry most of the game.

### 6.4 Where music changes

| Scene | Music |
|---|---|
| `title` | main theme (after the first tap) |
| `builder` | a quiet variation; builds as the story fills |
| `hill`, `office`, `messages` | room beds, by time of day and season from the scene detail; recess is lighter, sitting is busier |
| `newsstand`, `paper` | near silence: street or room tone |
| `broadcast` | the newscast's own sting, then nothing under speech |
| `house` | the chamber's hush |
| `question-period` | no music; the room is the sound |
| `division` | bells, then silence, then the result |
| `campaign` | a travelling theme, tempo rising by weeks to go |
| `election-night` | broadcast theme, then a held bed; the declaration |
| `convention` | the hall; a band on the result |
| `wait` | the wait theme (it is the longest listen in the game and needs the most variety) |
| `review` | resolves the wait theme; major or minor by the turn's net result (the report already has a net figure) |
| `ending` | silence, then one slow theme |
| `settings` | whatever was playing, ducked |

Changes are cross-fades of one to two seconds at a bar line; a `moment` may duck the music briefly but only `scene` changes it.

---

## 7. Order of work and cost

| Step | What | Cost |
|---|---|---|
| 1 | F1 the seam, F2 focus kept, F5 press feedback, F6 first paint, F7 toasts off the stage | 5 x S |
| 2 | Sound and music listeners on the seam, preferences, first-gesture unlock, captions check | M |
| 3 | F4 shrink the index; F3 transitions with a throttled measurement | 2 x M |
| 4 | End the turn and the wait | L |
| 5 | Election night as a broadcast | L |
| 6 | Division; Question Period | M, M to L |
| 7 | The diary (schedule) | L |
| 8 | Paper, telephone, in-tray, television, boards, Rolodex | M each |
| 9 | Oath, cabinet, leadership; death and succession | M each |

New tests needed: the seam's vocabulary (every dispatched name is on the list; every listed name has a cue or a stated silence); focus is on the same control after a same-page action; no sound before a gesture; mute is remembered; every staged sequence has Skip on view and, under reduced motion, its end state at once (extend `tests/ui/motion.test.mjs`); tap-to-drawn budgets at 4x from `scripts/measure.mjs` kept as a guard.

## 8. Files

- Report: `/home/user/realism-work/audit/interaction.md`
- Scripts (mine; the directory also holds other agents' files): `/home/user/realism-work/audit/scripts/lib.mjs`, `play-phone-1.mjs`, `tour.mjs`, `play.mjs`, `measure.mjs`, `live.mjs`, `keys.mjs`
- Data: `/home/user/realism-work/audit/scripts/measure-4x.json`, `keys.json`, `tour-phone.json`, `tour-desk.json`, `play-phone.json`, `play-desk.json`, `live-phone.log`, `serve-8803.log`, `serve-8803.pid`
- Screenshots: `/home/user/realism-work/audit/shots/` (`phone/`, `tour-phone/`, `tour-desk/`, `play-phone/`, `play-desk/`, `live-phone/`, `keys-phone/`, and the contact sheets named in section 0)
