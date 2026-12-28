Status: done

## What landed (V1a: every screen is paper on green leather under one light, by day and by lamp)
- `ui/styles/print.css`: four layers. `:root` states the SHEET (`--p-*`: light paper, dark ink in BOTH looks); the lamp
  look changes only the paper's tone, the desk, the keys and the stocks. New tokens: desk `--d-desk` `#1E3A2B` /
  `#12100C`, `--d-raise`, `--d-sunk`, `--d-ink`, `--d-gilt`, `--d-dim`, `--d-red`, `--d-link`, `--d-green`, `--d-rule`;
  rail `--d-rail`, `--d-rail2`, `--d-rail-ink`, `--d-rail-dim`, `--d-rail-gold`; keys `--k-cap`, `--k-cap2`, `--k-ink`;
  brass `--m-brass`, `--m-brass2`, `--m-brass-ink`; card `--a-card` (`.stock--card`); light `--lx`, `--ly`, and the
  stacks `--sh-1`, `--sh-2`, `--sh-3` (`--lift-1` is `--sh-1`, `--lift-2` is `--sh-3`). The three old grounds keep
  their property names. Sheet `#FBF8EF` by day, `#E6E0D0` by lamp, ink `#1B1A17`. `art/tokens.js` `GROUNDS` matches.
- Ground classes: `body, .g-desk` (the desk: `--p-*` and the old `--u-*`/`--ap-*` names point at `--d-*`, so a label
  written with `--p-ink` on the leather comes out light); `.g-rail, .pr-plate`; `.g-sheet, .ui-main, .ui-plain,
  .pr-testcard, .g-chrome` (the sheet, restated outright); stocks as before. A new screen puts its words in `.ui-main`
  or `.ui-plain` (or `.g-sheet`) and gets paper; anything left directly on `body` is a desk label and must be short.
- Party colours follow the ground, not the look: `--party-X-text` is the dark name on any paper, and the light
  variant only on `.g-desk, .g-rail, .pr-plate, .pr-strip, .ui-tabs, .ui-foot, .g-studio`. `ui/app.js` (the
  founded-party rule, one line) and `tests/ui/newparty.test.mjs` follow.
- `ui/styles/material.css`: tiles named once (`--m-leather`, `--m-paper`, `--m-walnut`, `--m-brass-tile`: WebP, and
  AVIF by `image-set` where supported); the desk on `html` (and under `.ui-waiting`); the lamp pool on `body::before`
  (fixed, z-index -2, behind the stage and every sheet); walnut bands on `html::before/::after` from 1500 px, each at
  most 150 px; `--m-edge`; the sheet list (`.m-sheet, .ui-main, .ui-plain, .ui-layout > .ui-side, .ui-side.pr-drawer,
  .pr-railbar, .pr-testcard, .ui-waiting-in`); `.m-lift`, `.m-held`; `.m-typed` (typed ink, the one text-shadow outside
  the tube); `--m-stamp-mask` and `.m-stamp`; `.m-brass` with `.m-brass-cut`. No viewport unit in this sheet or in
  stage.css (`tests/art/stage.test.js` holds that): sizes there are px or per cent.
- `ui/styles/shell.css`: the rail (dark, two ivory keys now 44 px, gold hours link with a 44 px target); tabs are a
  dark bar with an ivory current key on a phone and gilt labels on the leather from 1000 px; layout 10 px leather
  border and 14 px between sheets at 390, at 1280 a 760 px column and a 384 px card margin with leather either side;
  the strip, drawer, foot (44 px link), test card and rail bar re-grounded; the title is one sheet on the desk.
- Brass: `ui/core.js` exports `canEngrave()`; `applyPrefs()` sets `html.can-engrave`. `ui/screens/office.js`: the
  member's name is the plate (once on the screen). Flat is the design; the filter is on only at device scale 2 to 3.
- Tests: `tests/art/tokens.test.js` rewritten (10 tests: every new value, stacks fall down and right, grounds agree
  with tokens.js, text-shadow only on `.m-typed` and `.tube` across print, shell, stage and material);
  `tests/art/partytokens.test.js` grounds; `tests/ui/_contrast.mjs` exports `BODY_TEXT` (`.ui-prose p, .np-body p,
  .hs-body p, .ui-letter p`) held to 7 to 1, the rest 4.5 (3 large); `audit(page, { bodyText })` can override it.
- Outside the entry's file list, same chain, each needed by the change: `ui/screens/office.js`, `ui/app.js` (one
  rule), `tests/ui/newparty.test.mjs`, `tests/art/partytokens.test.js`, `art/gallery.html` (its body is a sheet, its
  fixed grounds and swatches carry the new values), `index.html` (theme-color is the rail), and one line at the end of
  print.css (`.ap-poll-list tr.is-internal` no longer dimmed: at .8 it fell to 4.46 on the lamp sheet).
  `ui/styles/stage.css` needed nothing: the stage is still empty.

## Measured
- Contrast walk (`tests/ui/contrast.test.mjs`): pass, zero findings; 89.2 s alone under the lock, 87.4 s inside the
  full suite, on a loaded machine (under the 5 minutes). 33 screens x 2 widths x 2 looks, "both looks audited at
  every stop (33 of 33)", 14,658 pieces of text, 8,762 against sampled pixels. It also fails on sideways scroll:
  none at 390 or 1280.
- Sheet against the desk beside it, mean colours from screenshots (need 2.5): at 1280 the index 10.1 by day and
  11.7 by lamp, the office 8.5 and 9.8; at 390 the index 6.4 and 7.0, the office 7.3 and 7.7. (Bare paper against
  leather: 11.3 by day, 12.7 to 13.1 by lamp. The 390 figures include the sheet's shadow in the 10 px border.)
- Brass with `can-engrave` removed, cut ink against the plate's own sampled pixels at scale 1, 2 and 3 in both
  looks: lowest 6.24, 15th percentile 6.8, median 7.3 (need 5.5).
- First load (budget test), the same at 1280 and 390: 252 requests (cap 259), 8,126,317 bytes (cap 8,439,224),
  pictures 36,084 bytes (cap 150,000: the leather and paper tiles), no audio, no failed request. Since V0's measure
  that is 2 more requests and 54,674 more bytes; 7 requests of the allowance are left for V1b to V5.
- Suites, once each through the lock, after the last change: engine, content, art and audio 910 of 910 (855 s);
  browser 119 of 119 (779 s). The first engine run had one failure, `stage.test.js`: the materials sheet used
  viewport units, which that test forbids; the rules were moved or re-written (not the test) and the suite re-run.

## Looked at
- 390x844 and 1280x800, both looks: title, builder, index, office, board, thread, compose, newspaper, tv, messages,
  in-tray, settings, wrap, House, polls, person, Rolodex, career, Question Period, against the direction's
  `sheet-1280.png` and `sheet-390.png`. Also 600, 760, 1000, 1680 and 1920 (walnut bands), the More menu, the phone
  drawer open, the waiting screen, a confirm dialog (a memorandum held above the desk), a telegram strip, and
  keyboard focus on the rail, the tabs and the foot (a light blue ring that shows on leather and rail).
- The plate at scale 1, 1.5, 2 and 3, flat and engraved, both looks: flat is crisp everywhere; engraved is ragged at
  1 and 1.5 and reads as cut metal at 2 and 3, hence the gate.
- Shell controls under 44 px before: Home, Settings (40 px), the hours link and the foot link (14 px). After: none.

## Not done, and why
- Nothing in the entry is left out. Known exceptions to the 760 px column, left for the batches that own them: the
  builder (`.ui-plain`, 1100 px) and the stage screens (1200 px) are wider sheets; the person file at 390 is as
  cramped as it was before.
- The drawn cuts and faces still lie on the new materials (V1b). The Wire is still a full-width canary strip.

## Asked of other chains
- V2: Settings still names the looks "Day edition" and "Night desk" and shows the old swatches (`.pr-ls--day`,
  `.pr-ls--night` in desk.css); they should be Daylight and Lamplight with the desk in the sample.
- V1b and later screens: a block of words placed straight on `body` reads as a desk label (light type); wrap it in
  `.g-sheet` or `.m-sheet` to make it paper. Use `--sh-1/2/3` for any new shadow so the light stays one.
- ART: nothing. The tiles were used as shipped (the lamp wash over the leather is `rgba(13,10,7,.8)`).
