# Style bible: Period Print with a Big Board

This is the visual rulebook for the game. Read it before you change a screen, a piece of art or a stylesheet. The review surface is `art/gallery.html`. It shows every kit piece on its own ground and has toggles for Day edition, Night desk and 390 width. `tests/art/gallery.test.mjs` keeps it free of page errors, empty sections, sideways scroll and contrast failures.

## 1. The idea

The chrome is one sheet of paper. It is set in a Canadian modernist grotesque on a strict grid, with hairline rules instead of boxes and almost no colour.

Artefacts sit on that sheet as objects on their own paper stock: front page, Hansard column, telex, pink slip, memo, manila file, Rolodex card, boarding pass.

Broadcast and results screens switch to a dark studio.

Colour means one of three things: a party, a direction, or the one consequential action.

The poster style stays as art: the title, sunburst moments, the campaign poster, drawn portraits and plates. It is retired as chrome: no pills, no 3px boxes, no hard shadows on ordinary panels.

## 2. Three grounds

Every component declares exactly one ground. It takes both its background and its text colours from that ground's tokens, never by inheritance. No rule may set a background without also setting the colour.

| Ground | Hook | Tokens | Behaviour |
|---|---|---|---|
| Chrome | `.g-chrome` | `--p-*` | Switches between day and night. |
| Stock (any artefact) | `.g-stock` plus `.stock--newsprint`, `bond`, `pink`, `manila`, `canary` or `carbon` | `--a-*` | Always dark ink on light paper. At night the papers are lamp-lit sheets on a dark desk. |
| Studio | `.g-studio` | `--s-*` | The same in both looks. |

The `data-look` values stay `poster` and `night`. Their labels are "Day edition" and "Night desk".

## 3. Colour tokens

The figure in brackets is the contrast ratio of text on that ground.

### Chrome, day (`:root`)

| Token | Value | Use and ratio |
|---|---|---|
| `--p-paper` | `#EEE7D6` | Page ground |
| `--p-bond` | `#FBF8EF` | Cards and inputs |
| `--p-sunk` | `#E3DAC4` | Sunk areas |
| `--p-ink` | `#1B1A17` | Text: 14.1 on paper, 16.4 on bond, 12.5 on sunk |
| `--p-ink2` | `#544E45` | Secondary text: 6.7 / 7.8 / 5.9 |
| `--p-rule` | `#857C68` | Hairlines and input borders only, never text |
| `--p-red` | `#B3201A` | Text: 5.4 / 6.3 / 4.8 |
| `--p-redfill` | `#C8281E` | Fill with `#FFFFFF` text: 5.6 |
| `--p-blue` | `#1D3F8F` | Links and focus ring: 7.9 / 9.2 / 7.0 |
| `--p-green` | `#1E5B3A` | Text: 6.5 / 7.6 / 5.8 |
| `--p-gold` | `#D9A62B` | Fill only, with ink text (7.8). Never text on paper. |

The selected state is an ink fill with paper text (14.1).

### Chrome, night (`:root[data-look='night']`)

| Token | Value | Ratio |
|---|---|---|
| `--p-paper` | `#14171B` | |
| `--p-bond` | `#1E2228` | |
| `--p-sunk` | `#0E1013` | |
| `--p-ink` | `#EFE8D8` | 14.7 / 13.1 / 15.6 |
| `--p-ink2` | `#BDB5A4` | 8.8 / 7.8 / 9.4 |
| `--p-rule` | `#7F786A` | |
| `--p-red` | `#FF9086` | 8.2 / 7.3 |
| `--p-blue` | `#A3C0F5` | 9.8 / 8.7 |
| `--p-green` | `#8ED6A6` | 10.6 / 9.4 |
| `--p-gold` | `#E2B13C` | 9.1 as text; ink on it 8.8 |

`--p-redfill` stays `#C8281E` with white text. The selected state is a `--p-ink` fill with `#14171B` text.

### Stocks

Text on a stock is always `--a-ink #1B1A17`. The other stock text tokens are:

- secondary text: `--a-ink2 #4A453D`;
- red: `--a-red #8F1712`;
- links: `--a-blue #1D3F8F`;
- stamp green: `--a-green #17522D`.

| Stock | Day ground / night ground | Ink ratio |
|---|---|---|
| Newsprint | `#E9E2CF` / `#DCD4BF` | 13.5 / 11.8 |
| Bond | `#FBF8EF` / `#E6E0D0` | 16.4 / 13.2 |
| Pink slip | `#F4C5CC` / `#E8B5BD` | 11.4 / 9.8 |
| Manila | `#E6CF9C` / `#D8C08C` | 11.4 / 9.8 |
| Canary telex | `#F1E6A8` / `#E3D896` | 13.8 / 12.0 |
| Carbon blue | `#2B3A67`, with bond-coloured text | 10.4 |

Spot tints sit behind cuts, with ink only on them: blue `#9DB7DE`, red `#E8A59C`, green `#A9C9B0`, ochre `#E5C777`.

### Studio (the same in both looks)

| Token | Value | Use |
|---|---|---|
| `--s-bg` | `#0F1830` | Stage |
| `--s-bg2` | `#18244A` | Panels |
| `--s-bg3` | `#22315F` | Tracks and chips |
| `--s-text` | `#F5EFE0` | Text |
| `--s-dim` | `#B9C0D4` | Secondary text |
| `--s-gold` | `#F0BD4A` | Gold |
| `--s-live` | `#FF7A70` | On air |
| `--s-up` | `#7FD69A` | Gain |
| `--s-down` | `#FF8F88` | Loss |
| `--s-rule` | `#5A6AA8` | Decoration only |

### Party

Each party has four values, built in `art/tokens.js` (`tokensOf`, `partyTokens`). The app injects them as the variables `--party-<id>-fill`, `-on`, `-text` and `-mark`.

| Party | Fill (with text on it) | Text on day paper | Text on night and studio | Mark on night and studio |
|---|---|---|---|---|
| PC | `#1F4AA0` with white (8.3) | `#1F4AA0` | `#8FB4F2` | `#5B8BE6` |
| Liberal | `#CF2A2F` with white (5.2) | `#A61B1B` | `#FF8F88` | `#E0444A` |
| NDP | `#EF8B1D` with ink only (7.0) | `#8A4200` | `#FFB25A` | `#EF8B1D` |
| Social Credit | `#26753F` with white (5.7) | `#1F5E34` | `#7FD69A` | `#3FA862` |
| Other | `#5D6675` with white (5.8) | `#4A5260` | `#B7BFCC` | `#8791A3` |

- Party text never sits on pink or manila stock; use `--a-ink` there.
- A party mark on paper uses the fill with a 1.5px ink keyline.
- Prefer no text inside a party-coloured mark: put the value beside it in the ground's text colour.
- Parties founded in play get the same four values from `partyTokens(colour)`. Text must reach at least 4.5:1 and marks at least 3.0:1.
- Direction is never shown by colour alone. Use a triangle glyph and a signed number.

## 4. Type

There are four families, loaded in one Google Fonts request:

- **Archivo** (variable width and weight): all chrome, labels, numerals and studio graphics.
- **Newsreader** (optical size): everything meant to be read, such as posts, titles, newspapers and Hansard.
- **Courier Prime**: typed things only, such as memos, releases, telex, the Wire, slips and scripts.
- **UnifrakturMaguntia**: blackletter nameplates of classic broadsheets only.

The old variable names are kept and point at these families: `--u-display`, `--u-sans`, `--u-serif`, `--ap-sans`, `--ap-news`, `--ap-cond`, `--ap-serif`, `--ap-poster` and `--ap-jost`.

### Scale (size/line in px)

| Role | Setting |
|---|---|
| Label | 12/16 Archivo 700, caps, tracked .10em, three words or fewer |
| Caption | 13/18 |
| Small | 14/20 |
| Body | 16/24 Archivo 400 |
| Reading | 17/27 Newsreader (18/28 from 1000px), measure 66ch at most |
| h3 | 17/24 Archivo 700 |
| h2 | 22/28 Archivo 800 |
| Content title | 26/30 Newsreader 650 |
| Page nameplate | 32/36 Archivo 900, width 108 |
| Display | 48/46 Archivo 900, width 112 |
| Hero numeral | 72/66 Archivo 800, width 75 |

### Type rules

- Every number uses tabular lining numerals.
- Nothing renders under 12px, including SVG text at its displayed size.
- No text-shadow and no justified text.
- The display weight appears once per screen at most.

## 5. Space, grid, shape and elevation

**Spacing steps:** 4, 8, 12, 16, 24, 32, 48, 64.

**Grid:**

- Phone: one column with a 16px gutter.
- Desktop: 12 columns with 24px gutters and a 1200px maximum. The main column takes 8 columns and the margin rail 4.
- Stage screens (election night, convention, debate, division, newscast) collapse the rail.

**Rules instead of boxes:**

- a 3px ink rule over a section head;
- a 1px `--p-rule` line between rows;
- a 4px double rule under a nameplate.

**Corners:** square. Keys, inputs and paper artefacts get 2px. There are no pills. Only the television tube is rounded.

**Elevation:**

| Level | What it is | Treatment |
|---|---|---|
| 0 | Printed on the sheet | No box and no shadow |
| 1 | A loose sheet (artefacts) | Shadow `0 1px 0 rgba(0,0,0,.35), 0 10px 22px -12px rgba(0,0,0,.55)`. Slips may tilt 1.5 degrees at most. |
| 2 | Held in the hand (dialog, toast) | The level 1 shadow, doubled |

Studio panels have no border or shadow. They are a `--s-bg2` field with an 8px party or gold bar on the left edge.

The hard offset shadow survives only on the campaign poster and the title poster.

## 6. Components (build once)

- **Keys:** 44px high, with a 2px ink border, Archivo 700 caps.
  - One red filled key per screen, for the consequential act.
  - Ink-filled for the main ordinary act.
  - Outlined for the rest.
  - Underlined text links beyond that.
- **One meter everywhere:**
  - label;
  - 10px outlined track with an ink fill;
  - a tick for last turn's value;
  - the tabular value at the right;
  - the change as a triangle and a signed number.
- **Row:** a 40px sig or seal, a Newsreader title, one meta line and an unread dot. Rows are 64px on phones.
- **Segmented control:** the selection is ink-filled.
- **Dialog:** one memo-style dialog, shown as a bottom sheet on phones, in place of every `confirm()`.
- **Toasts:** telegram strips, one at a time, under the nameplate, cleared on navigation.
- **Empty state:** a cut at 64px, one sentence and one action.
- **Chips:** informational and square.

## 7. Texture (made by code, never generated)

- **Grain:** one tile per stock. It shifts luminance by 3 per cent at most.
- **Dot screens:** four SVG patterns of 1, 1.7, 2.5 and 3.3 radius on a 7px grid at 45 degrees.
- **Studio:** one radial lift at the top of the stage. 3px scan lines at 6 per cent appear on true screens only.
- **Rubber stamps:**
  - at least 80 per cent ink coverage;
  - visible before they animate;
  - never the only carrier of a result: CARRIED, NEGATIVED and whip lines are also HTML text.
- **Front pages only:** the fold line, the folio and the '30' end mark.
- **Chrome:** no dot ground.

## 8. Iconography

- **Pictograms:** solid one-colour, in a 40x40 box, one per destination.
- **Cuts:** small two-colour drawings of the real place. They tell places apart at 28px in rows, and appear large as the fallback of a picture slot.
- **Offices that post** get original drawn seals and typed letterheads. They never imitate real arms or wordmarks.
- **Ornament** is printer's furniture only: thick-thin rule, fleuron, and a pointing hand for the player's own lines.
- **Broadcast glyphs** always sit beside a word. The on-air mark reads 'ON AIR', never 'LIVE' or 'ONLINE'.
- **Party identity** is the real logo from `assets/logos` on a white square with a 1px keyline in both looks, plus the full name. Never letter codes in running text; `tests/ui/partycodes.test.mjs` is the guard.

## 9. Motion

The tokens live in `ui/styles/motion.css` (`--m-*`) and `ui/kit/motion.js` (`MOTION`).

**Durations:**

| Motion | Duration |
|---|---|
| Press | 120ms |
| Sheet arrival and page fade (main only) | 160ms |
| Enter | 240ms |
| Front page off the press | 320ms |
| Stamp thump | 140ms, from 1.15 to 1, easing `cubic-bezier(.3,1.5,.5,1)`, with a 2px shake on a defeat |
| Bar growth | 600ms |
| Count-up | 900 to 1400ms, on changed numbers only |
| Flap | 60ms |
| Stagger | 60ms, for 8 items at most |

The default easing is `cubic-bezier(.2,.8,.2,1)`.

**Motion rules:**

- Motion means a result arriving.
- One reveal per screen, played once per event (`once(key)`, session-scoped), with a visible Skip.
- Nothing loops except the on-air dot.
- The Wire is a stepping teletype line, never a marquee.
- **The sunburst:**
  - reserved for four moments: sworn in, an election declared, a leadership won, a government falling;
  - lasts 1.2s, in two inks, with pointer-events none;
  - routine results get a toast instead, never both.
- Pictures fade in over their fallback in 320ms and never shift layout.
- Under `prefers-reduced-motion` or `html.is-reduced`, the final state renders directly.

## 10. Pictures

One function, `plate(id, opts)`, fills every picture slot:

- a figure with a fixed aspect ratio holding the slot's drawn cut;
- plus an `img`, only when `assets/gen/manifest.json` lists a file for that id. An image error removes the `img`.

New art therefore lands by adding a file and a manifest line, with no code change.

**Placement:**

- At most one picture per screen region.
- No text is ever set over a picture.

**Three families:**

- **PLATE:** colour gouache. Its duotone variant is used for caucus, convention and victory.
- **WIRE:** greyscale, multiplied onto newsprint under a dot screen.
- **INK:** multiplied onto cartoon paper under the drawn heads.

**File sizes:**

- WebP at two widths. PLATE is at most 150 KB and 50 KB; WIRE 70 KB and 25 KB; INK 50 KB and 20 KB.
- Never upscale.
- The whole library stays under 8 MB.
- No screen loads more than 250 KB of raster at first paint.

**Prompts.** Every prompt is PREFIX + subject + SUFFIX, verbatim:

**PLATE prefix:** "Flat gouache poster illustration in the manner of a late-1970s Canadian travel poster and newsmagazine cover: bold simplified hard-edged shapes, flat unshaded colour, dry-brush edges, no outlines, no gradients, no photographic detail, light paper grain. Limited palette: cream, warm near-black, brick red, deep blue, forest green, ochre gold. Scene: "

**PLATE suffix:** " The year is 1979. Any people are tiny anonymous figures seen from behind or far away, with no visible faces. No text anywhere: no letters, numbers, logos or emblems; every sign, placard, banner, flag, clock face and screen is a plain blank shape. Main subject in the middle third of the height, calm plain areas above and below. No border, no watermark."

**WIRE prefix:** "Black-and-white Canadian newspaper wire photograph from 1979, fast 35 mm film in available light: coarse grain, deep blacks, slightly soft focus, plain documentary framing from several metres back. Subject: "

**WIRE suffix:** " Cars, clothes and equipment of the late 1970s. Every person is anonymous: seen from behind or as a small distant figure, nobody faces the camera, no face is recognisable. No readable text anywhere: signs, placards, licence plates, papers and screens are blank or turned away; no logos or emblems. Monochrome only, no border, no watermark."

**INK prefix:** "Editorial cartoon background drawn with dip pen and brush in black India ink on white paper, in the manner of a 1970s newspaper cartoonist: loose confident outlines, cross-hatched shadows, generous empty white space in the lower centre where figures will be added later. Scene: "

**INK suffix:** " No people or animals. No lettering, numbers, signs, labels or signature. Black ink on pure white only, no grey wash, no colour, no border."

**Review gate.** Before any generated file is committed:

- A reviewer looks at every image at full size.
- The reviewer rejects any image with a letter-like mark, a numeral, a logo, a readable face, or a resemblance to a known person.
- The manifest records the tool, the date, the prompt hash and `reviewed: true`.
- Never name a real person in a prompt.

## 11. Faces and party

People are always drawn by `art/portrait.js`. No generated image shows a person up close.

**Three renderings of one LOOK** (`frame` option):

| Frame | Where | What it looks like |
|---|---|---|
| `poster` | 96px and up | The colour portrait |
| `cut` | Newsprint | Skin as paper; hair and cloth as ink or dot tints |
| `sig` | Under 56px | Head cropped to about 86 per cent, features 40 per cent larger, no sun disc, a 1px separation line |

**Sizes and names:**

- Faces come in 40, 56, 96 and 128px.
- Under 56px a name always sits beside the face.
- Each party leader and senior minister has one fixed mark at small sizes (`SIG_MARKS` in `art/looks.js`).

**Expressions follow the result:**

- shout on the floor;
- pleased for winners and much-applauded posts;
- grim on a defeat or a concession.

A character with no title yet shows a neutral silhouette.

**Party identity:**

- The logo on its white square, the name, and a 6px bleed bar on the left edge of an author strip, seat or result row.
- Winners get rosettes.
- Media players carry the black-and-canary press pass, never a party bar.
- Offices use seals.

**The campaign poster** is a two-ink screenprint:

- the portrait as a coarse halftone;
- the party ink plus black;
- a 2px misregistration;
- paper grain;
- the hard offset shadow.

## 12. Standing decisions

- **The fiction notice** lives only in Settings, About, and the collapsed 'Before you start' on the title.
- **English only.** French nameplates and mottoes stay. Section labels and datelines are in English.
- **'Simulated polls'** wording appears once, in About.
- **When the first generated file lands,** reword `assets/CREDITS.md` and the Settings line: people are always drawn; places may be generated illustrations.

## 13. Rules for every builder

**Where code goes:**

- New CSS goes in new files linked in `index.html` after `convention.css`, in this order:
  1. `ui/styles/print.css`
  2. `shell.css`
  3. `plates.css`
  4. `studio.css`
  5. `papers.css`
  6. `boards.css`
  7. `desk.css`
  8. `motion.css`
- Do not rewrite `app.css` or `art.css`.
- Class prefixes: `pr-` (print), `pl-` (plates), `sb-` (studio and board), `np-` (newspapers).
- New JS goes in new modules. Keep edits to shared screens small.

**Every new art function:**

- is a pure string function;
- has an `aria-label` and a text or table equivalent;
- gets a section in `art/gallery.html` and a unit test.

**Every screen change must:**

- keep `tests/ui/contrast.test.mjs` green at 390 and 1280 in both looks;
- cause no horizontal scroll;
- leave no dead button.
