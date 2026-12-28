# The desk, seen from straight above

*From the project's lead, 28 December. For the builder of the desk's picture (batch A23) and the builder of the desk's screen (S1, later G7). For how the desk looks and is built, this paper goes before `GAME-DIRECTION.md`.*

## Changed on 28 December, 18:45 UTC (the lead)

The first renders are what I hoped for: the light through the window and the lamp make it a real desk. Keep their composition and their light. Three things are new since the first version of this paper; the text below has them in it.

1. **The wide pictures are 1760 by 800 units, not 1280 by 800**, at the same scale and with the same top left corner. The first 1280 units stay exactly as they are. The stage follows the height of the window, so a 16:9 screen sees about 1420 units and a flat laptop window about 1600. The tall pictures stay as they are.
2. **Two things more: `newspaper` and `tag`**, and the crack of `plate-cracked` has its place.
3. **Land early.** The pictures that are finished may go to realism before the last thing is done.

## Why

The desk is the game's main screen. Everything on it is a flat thing: a typed notice, six photographs, two folders, a diary. Flat things look right only when they are seen from straight above, on a surface that is seen from straight above too. Laid over a view from the chair they look pasted on.

I tried it: a two-minute render and a page of HTML. Look at these first, at full size (they are in `/home/user/realism-work/direction/desk/`):

- `target-night.jpg`, `target-morning.jpg`: what the screen should feel like. It is a rough mock. The layout is not a proposal; the light, the materials and the sense that these are real things on a real desk are.
- `plate-test-night.jpg`, `plate-test-morning.jpg`: the surface alone, as rendered.
- `above-test.py`: the scene, 60 lines on top of `allpol/tools/blender/room.py`. `mock.html`: the page.

**What is still wrong in the mock, and must be right in the game:** the papers look pasted on, because they are equally white everywhere. A real sheet is bright near the lamp and dim far from it, and the shadow of the window's bars runs across it. See "Light on paper" below: that one thing makes it real.

## The set (batch A23 makes it, `ui/kit/deskset.js` hands it out)

One unit of the stage is one pixel of a stage 1280 wide and 800 high. The stage is scaled as a whole, by the height of the window; it is never re-arranged on a wide screen. The desk itself goes on to the right: the wide pictures (the surface and the light on paper, in four lights) are **1760 by 800 units**, and `--dk-w` says 1760px. Everything that matters lies in the first 1280. To the right of them the files at the edge are whole, then bare walnut going into the dark; nothing of interest lies there. A wide file of the surface may weigh up to 260 KB at the largest size; take the quality down before the size.

```js
// ui/kit/deskset.js: pure string functions, no state, safe in Node. Everything it draws is aria-hidden.
export const DESK_LIGHTS = ['morning', 'afternoon', 'dusk', 'night'];
export function deskTop(light, { previous } = {})   // → html: the surface, filling its parent, wide and tall pictures both.
                                                     //   previous: the light it was, for a cross-fade (a cut under reduced motion)
export function deskThing(name, light, { className } = {})  // → html: one object with its own shadow, or '' when there is no file
export const THINGS;                                 // name → { w, h } in stage units, so that a screen can leave room
export function deskVars(light)                      // → style text: --dk-paper (the picture of the light on paper), --dk-ink …
```

- **The surface**, in four lights: walnut, a green leather pad, the banker's lamp coming in at the top left, a fountain pen, spectacles. The middle is empty. Nothing in it can be pressed.
- **Things**, each a cut-out with its own shadow, by day and by lamp: `telephone`, `keys`, `cup`, `folder`, `diary` (open, ruled, empty), `plate` (a small blank brass plate on two screws), `plate-cracked` (the crack runs from edge to edge at about x 145 to 175 of 200, because the label is cut in the left two thirds: it is the largest thing on the plate and goes through no letter), `plate-gone` (two screw holes and a paler patch), `print-back` (the back of a photograph, lying face down), `drawer` (the front edge of the desk with its brass pull), `newspaper` (one folded paper lying flat, about 236 by 150 units: the upper half of the fold, grey columns and an empty band where the headline goes, no lettering at all, for the screen sets the headline in type), `tag` (a small manila tag on a string, blank, about 120 by 44).
- **The light on paper**, in four lights: what a sheet of white paper would look like if it covered the whole desk. Nobody sees it as a picture.

### Light on paper

Every sheet, slip, card and print border on the desk takes its ground from `--dk-paper`, shifted so that the sheet shows the piece of light that falls where it lies:

```css
.dk-sheet { background-image: var(--dk-paper); background-size: var(--dk-w) var(--dk-h); background-position: calc(-1 * var(--x)) calc(-1 * var(--y)); }
```

`--x` and `--y` are the sheet's place on the stage (the screen sets them after it is laid out, and again when the window changes). It lies under the words and never over them. The picture is made so that ink on it is at least 4.5 to 1 at its darkest place, and small type 7 to 1 where that can be had.

### Where things come from

The light comes from the upper left, by day through a window whose bars lie across the desk, by night from the lamp. Shadows fall down and to the right (`--lx`, `--ly` of the style book). The lower right corner is the darkest: that is where the face in shadow lies.

## The screen (S1, then G7)

- No word stands on the surface itself. Words are on paper, card, brass or a tag.
- The things that can be pressed are the player's: the telephone (anybody), the keys (the rooms; the tag names the room where something is being argued), the drawer, the diary, the folders, the prints, the notice, the newspaper. Each is one `<button>` or link with its picture inside it and its name on a small tag. A thing whose file is missing is still there as its tag.
- On a phone the page scrolls. The tall picture lies under its first part, and the leather goes on below it. The telephone, the keys and the drawer are not shown there: the strip of keys at the bottom has them.
- The chair's view is not lost. When the player sits down for the first time in a session, he sees the room for about a second (`room-mp-office`, or the room of his position), then looks down at his desk. One tap skips it, and with reduced motion it does not happen.
- Until A23 has landed, `deskset.js` exists in its first form (the leather tile, no things, plain paper), so nobody waits. It becomes better without a change to the screen.
