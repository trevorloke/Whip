# Realistic rendering toolkit: research and prototypes

27 December 2026. Everything here was built and looked at on this machine (4 CPU cores, no GPU, headless Chromium).
Prototypes: `/home/user/realism-work/proto/render/`. Demo page: `/home/user/realism-work/proto/render/demo/index.html`
(serve the `proto/render` directory over HTTP; `?only=materials|blender|light|tv|photos|motion` shows one part).
Nothing in the repository was changed.

## Short answer

1. **Paper, cloth, felt and typed pages can be made procedurally and look real.** The typed memo and bond paper are the most convincing things made. Wood is the weakest procedural material.
2. **Blender Cycles by script produces a picture that reads as a photograph** when it has a lamp pool, depth of field and reflections: 40 s for 1280 × 720 at 64 samples plus a 0.5 s denoise. This is the best route found for hero plates of objects.
3. **CSS and SVG light on live text works and is cheap.** Stacked shadows, SVG lighting for engraving, a multiply "lamp" layer. No per-frame cost when nothing moves.
4. **A 1979 television picture works on live page content** with one SVG filter and three CSS overlay layers. WebGL is only needed for noise, real curvature and tearing.
5. **A true halftone must be baked offline.** The live CSS halftone works but is visibly coarser. The offline one looks like a newspaper.
6. **One offline grade makes mixed photographs match.** The live SVG version is close but cannot normalise exposure, so it is a fallback only.
7. **Imagery is cheap in bytes.** The 1280-wide rendered hero is 16 kB as AVIF. The game's weight problem is script and data (7.6 MB of 8.3 MB uncompressed), not pictures.

## What was not covered, and what did not work

- **Only Chromium was run.** Safari and Firefox notes below are from knowledge, not tests. They are marked.
- **No real phone, no real GPU.** WebGL ran on SwiftShader (software). WebGL costs here are pessimistic; everything else is CPU cost on a desktop core.
- **The frame-rate meter based on `requestAnimationFrame` read 60 fps for every case under 4× CPU throttle.** That number only describes the main thread, and CDP throttling does not slow raster or GPU work. I added trace-based costs per thread, which are the useful figures.
- Wikimedia Commons refused the search (HTTP 429). Test photographs came from the Library of Congress instead.
- The first WebGL run from a `file://` URL failed (tainted canvas). Re-run over HTTP worked.
- Not built: teletype line, page turn, folder opening, layered parallax. A rubber stamp was built as a small extra. See section 5 for how I would do the others.
- Not built in Blender: gavel, ballot box, television cabinet, lectern, newspaper stack. Only the desk set was rendered. The practicality list in 1b is judgement from that one scene.
- Type: no fonts were downloaded or tested. Licences in section 7 are from knowledge and must be checked at download.
- The apt Blender 4.0.2 has **no built-in denoiser** (`cycles.denoiser` has no options). I used the standalone Open Image Denoise 2.3.0 binary instead.
- System `python3` cannot import scipy (numpy 2.5 mismatch). The scripts run from a venv at `proto/render/.venv` (205 MB, numpy, scipy, Pillow).
- Stale contact sheets: `shots/tex_papers.png`, `tex_hard.png`, `tex_big.png` show the *first* texture pass, before tuning. `shots/demo_materials_*.png` show the current textures.

---

## 1. Materials without any outside image

### 1a. Procedural textures (numpy, tileable)

Script: `scripts/textures.py OUT_DIR`. 16 textures in 27 s. Every tile is periodic (noise is filtered in the frequency domain), so there is no seam. Output in `tex/` as PNG, WebP q82, AVIF q60 and JPEG q82; sizes in `tex/sizes.json`.

| Material | Size px | WebP | AVIF | By eye |
|---|---|---|---|---|
| Bond letterhead (laid lines) | 512 | 25 kB | 16 kB | Real. Tooth and faint laid lines hold at 1× and 2×. |
| Newsprint | 512 | 47 kB | 37 kB | Real. Specks and fibre read correctly. |
| Manila | 512 | 30 kB | 19 kB | Good after reducing mottle. |
| Carbon copy | 512 | 24 kB | 15 kB | Acceptable. Reads as pale blue tissue; the carbon smudge needs to come from the type layer, not the paper. |
| Onion skin | 512 | 16 kB | 10 kB | Acceptable. Cockle is visible; real translucency needs a layer under it in CSS. |
| Typed memo (uneven ink) | 816 × 1056 | 111 kB | 78 kB | **The best result.** Per-letter pressure, baseline habit per letter, ribbon weave, ink spread. |
| Walnut | 1024 | 174 kB | 124 kB | Good at swatch size after a second pass. First pass had hard ring edges and looked like stacked planks. |
| Oak | 1024 | 301 kB | 225 kB | Fair. Still reads as generated at full size. Heavy. |
| Green leather | 512 | 44 kB | 26 kB | Fair. First pass looked like crazed paint; finer cells fixed most of it. |
| Brushed brass | 512 | 30 kB | 18 kB | Good as a base. Needs a moving highlight on top (CSS gradient) to look like metal. |
| Brass nameplate, baked | 900 × 260 | 24 kB | 16 kB | Good. V-cut lettering with dark fill and a lit lip. |
| Baize | 512 | 78 kB | 60 kB | Real. |
| Book cloth (red, navy) | 512 | 63 / 48 kB | 21 / 15 kB | Real. The weave survives AVIF well. |
| Marble | 1024 | 45 kB | 22 kB | Fair. Some contour-line artefacts in the veins. |
| Tyndall-style limestone | 1024 | 105 kB | 50 kB | Plausible mottle. Would need a reference photograph to judge properly. |

All 16: 1.16 MB WebP, 0.74 MB AVIF.

Lessons:

- Fine, isotropic materials (paper, felt, cloth) are easy and convincing. Materials with large structure (wood figure, marble veins) are where procedural work shows.
- A flat tile never looks real on its own. It looks real once it is lit: a gradient, a shadow, a highlight. Budget the lighting layer with every material.
- The typed page is made by drawing each letter separately with random pressure and offset, blurring, then thresholding against a ribbon texture. The same idea works live in CSS with less fidelity (two `text-shadow` layers for ink spread; see section 2).

### 1b. Blender Cycles still life, by script

Script: `scripts/desk_still.py`, run as `blender -b -P desk_still.py -- OUT.png TEX_DIR W H SAMPLES hero|top`.
The scene is built in code: walnut desk, leather blotter with blotting paper, manila folder, three sheets with a lifted corner, a typed memo (texture from 1a), a walnut wedge with an engraved brass plate (height map from 1a), a pen, one warm spot lamp, two emissive cards for the brass to reflect, 50 mm lens at f/5.6.

Cycles must be enabled first: `addon_utils.enable('cycles')`. CPU only.

| Render | Samples | Time |
|---|---|---|
| 640 × 360 test | 24 | 4.3 s |
| 960 × 540 test | 48 | 25.6 s |
| 1280 × 720 hero | 64 | **40.4 s**, then denoise 0.55 s |
| 1280 × 720 hero | up to 500, adaptive (threshold 0.015) | **102.5 s**, no denoise needed |
| 1600 × 1100 top-down plate | 160 | 118 s, then denoise 1.1 s |

Denoiser: Open Image Denoise 2.3.0 standalone binary (Apache 2.0), wrapped by `scripts/oidn_png.py` (PNG to PFM and back, LDR mode). 64 samples plus denoise is indistinguishable from 500 samples at page size. Compare `blender/desk_hero_1280_64spp_oidn.png` with `blender/desk_hero_1280_raw.png`.

**Does it look photographed?** The three-quarter view (`blender/desk_hero_1280_raw.png`) does, at the size a game would show it. What sells it: the lamp pool falling off into darkness, the soft focus on the near edge, the lamp reflected in the polish, the highlight sliding across the brass, the gap shadows between sheets. What gives it away on a close look: the wood grain is smeared along one axis and reads as motion blur; the leather grain is too regular; everything is too clean (no dust, no edge wear, no fingerprints). The top-down plate (`blender/desk_top_1600_oidn.png`) is weaker, because a straight-down view has no depth of field or reflection to hide the wood.

File size is small because the picture is dark and soft: 1280-wide hero 39 kB WebP, 16 kB AVIF; 960-wide 13 kB AVIF; 640-wide 7.5 kB AVIF. Top plate 1600 × 1100: 131 kB WebP, 73 kB AVIF.

**Practical to model by script** (boxes, lathe profiles, extrusions, arrays, image textures):

- Desk set: blotter, nameplate, pen, folders, paper stacks, in-tray, ink stand, ashtray, banker's lamp (lathe base, half-cylinder shade).
- Gavel and block (two lathe profiles).
- Ballot box (box, slot, hasp), ballots as folded sheets.
- Television cabinet (box, bezel, curved glass, knobs), with the screen left as a hole for live content.
- Lectern with microphones (box, cylinders, bent tubes).
- Stack of newspapers (folded-sheet meshes with a halftone front page as texture). The fold bulge needs care.
- A split-flap board as an object. For the working board, DOM is better (section 5).
- Brass plaques, seals, stamps, a despatch box, a row of books in book cloth.

**Not practical by script** (use photographs or generated images, then grade them):

- People, hands, faces, crowds.
- Cloth with believable drape: flags, coats, curtains.
- The House chamber, with its carved wood and stone tracery; Centre Block; any real building.
- Vehicles, trees, landscape, weather.
- Buttoned leather chairs, a rotary telephone with its coiled cord (possible, but hours each).

Recommendation: fix the wood before building more. Either use the walnut tile from 1a as the base colour with a bump map (the height map is already exported as `tex/wood_walnut_height.png`), or add ring structure to the shader. Add a roughness map with smudges and a little dust to every surface.

---

## 2. Light and depth in CSS and SVG

Demo section 2 (`shots/demo_light_1280.png`, `demo_light_night_1280.png`, and the 390 versions). The letter, the nameplate text and the stamp are live DOM text.

What worked:

- **Paper on a desk: four stacked `box-shadow` layers.** A hairline edge, a tight dark contact shadow (1 px), a penumbra (4 px), and a wide soft ambient layer with negative spread. One shadow looks like a card in a web page; four look like paper. On hover or focus the sheet lifts 5 px and the shadows spread.
- **Paper curl.** A separate blurred, skewed element under one corner, plus a `hard-light` gradient on the corner itself. A first attempt with a `z-index:-1` pseudo-element failed: the sheet has a transform, so the shadow painted over the paper. The shadow must be a sibling under the sheet.
- **Engraved brass with live text.** `feSpecularLighting` on the blurred alpha of the text with a negative `surfaceScale`, a dark flood for the cut, and a light lip from an offset copy. The plate is the brushed tile plus two gradients (a broad lamp reflection in `screen`, a top-to-bottom falloff) and five inset and outer shadows. This reads as engraved metal and the text stays real text (the element has an `aria-label`).
- **Blind emboss** with `feDiffuseLighting`, multiplied onto the paper. It works, but the result is faint: a crescent of shadow. The lighting output for a flat surface is grey, so it must be rescaled to white (slope 1.27 at 52° elevation) or the filter paints a grey box.
- **Typewriter ink spread on live text:** two `text-shadow` layers at 0.6 px and 0.9 px in the ink colour.
- **Rubber stamp:** `feTurbulence` plus `feDisplacementMap` for the broken edge, a second turbulence as an alpha mask for missing ink, `mix-blend-mode: multiply`.
- **Night lamp:** one full-size layer with a warm radial gradient in `multiply`, and a small `screen` glow. The whole desk goes from day to lamp-lit with one class.

What did not work well:

- **Glass.** `backdrop-filter` can blur and brighten what is behind, but it cannot bend it. The paperweight looks like a bubble sticker. Glass objects should be rendered (Blender) or avoided.
- **The first lamp gradient was too tight**, and at 390 width the bottom of the letter and the whole nameplate fell into black. A lamp layer in `multiply` lowers text contrast everywhere outside the pool. Rule: reading surfaces sit inside the pool, the gradient's darkest stop over any text is checked for contrast, and the lamp darkens the desk more than the paper.

Cost: with nothing animating, zero frames are produced (trace: 0 swaps). Toggling the lamp is a compositor fade.

Browser support (from knowledge, not tested here):

- `box-shadow`, gradients, `mix-blend-mode`, `background-blend-mode`: all current browsers.
- SVG filters applied to HTML through `filter: url(#id)`: Chromium, Firefox and Safari. Safari runs them on the CPU, and large filtered areas are slow there; keep filtered elements small (a nameplate, a stamp, a seal) and never filter a whole screen in Safari without testing.
- `feTurbulence` is slow everywhere. Use it for small static elements only.
- `backdrop-filter`: Chromium, Firefox 103 and later, Safari (needed the `-webkit-` prefix before 18).

---

## 3. A 1979 television picture

Demo section 3 (`shots/demo_tv_1280.png`, `demo_tv_curved_390.png`, `demo_tv_poweron_*.png`).

### Works on live page content (CSS and SVG)

One SVG filter, `#ntsc`, on the picture container, with real DOM text and an `<img>` inside:

- soft luma: a 0.55 × 0.3 px blur, then a luminance matrix;
- chroma smear: the source shifted 1.5 px and blurred 3.2 px horizontally only, converted to "colour minus luma, halved, plus 0.5" in one `feColorMatrix`, then recombined with `feComposite arithmetic` (k2=1, k3=2, k4=−1). The half-and-offset step matters: a direct subtraction clamps negative values and loses half the colour;
- bloom: highlights above about 0.6, blurred 5 px, added back at 0.5.

Three CSS layers on top: scan lines and RGB phosphor stripes as two repeating gradients in `multiply`; a vignette and a glass streak; an inset shadow for the tube edge. Power-on is a keyframe animation (a white line that opens vertically, then desaturated and over-bright for a moment).

Curvature on live content also works in Chromium: `feDisplacementMap` driven by a 128 × 96 map made on a canvas at run time. The corners pull in by about 13 px. Two cautions: edges show slight stair-stepping from the 8-bit map, and clicks still land where the element was before bending, so nothing interactive should sit near the corners.

The character-generator look came from the treatment more than the face: heavy sans capitals, white and yellow only, a hard black edge on every letter (four `text-shadow` offsets), flat colour slabs with no gradient or transparency, tabular numbers. After the chroma smear, the yellow title bleeds into the blue slab the way a period caption does.

### Needs canvas or WebGL

Per-pixel snow every frame, scan lines that follow the curve, line jitter and tearing, ghosting, a rolling picture. The WebGL version (a fragment shader fed by a 2D canvas) does all of these.

A fault in the WebGL prototype: the 240 scan lines do not divide the canvas height evenly, and with the barrel curve they produce **moiré rings**. The scan-line count must be an integer fraction of the canvas height in device pixels, and the canvas must be sized in device pixels.

### Measured at 390 width, CPU throttled 4×, 4 s each

`measure/results.json`. rAF rate was 60 in every row; the columns are CPU time from the trace.

| Case | Frames presented | Raster + GPU ms per second | Main-thread ms in 4 s |
|---|---|---|---|
| Live DOM + SVG filter, number changes every 500 ms | 8 (only on change) | 47 | about 40 |
| Same, with displacement curvature | 8 | 32 | about 30 |
| WebGL, 60 fps | 244 | **734** (software GL) | 52 |
| WebGL, 30 fps | 122 | 360 | 53 |

Reading: the live-DOM picture costs nothing while still, and about 15 to 25 ms of raster each time its content changes. So do not scroll a ticker *inside* the filtered element at 60 fps; put moving parts outside the filter or on a canvas. The WebGL figure is software rendering of a 390 × 292 canvas; on a phone GPU the shader is trivial, but this was not measured.

Recommendation: the live-DOM version is the base for every broadcast screen (readable, selectable, accessible, no cost at rest). Add WebGL only for a staged full-screen moment, behind a capability check and `prefers-reduced-motion`, with the live-DOM version as the fallback. Check contrast on the final composite: the scan-line layer at 62% removes roughly a third of the light.

---

## 4. Photograph treatment

Script: `scripts/photo_treat.py grade|halftone`. Run with `python -I` on downloaded files.

Test pictures (Library of Congress, "No known restrictions on publication"; in `/home/user/realism-work/research/downloads/loc-photos/`):

| File | Title | Author | Date | Item |
|---|---|---|---|---|
| `highsmith_25782.jpg` | Interior, Robert S. Vance Federal Building and U.S. Courthouse | Carol M. Highsmith | 2013 | loc.gov/pictures/item/2014630101 |
| `highsmith_02280.jpg` | Interior stair, James T. Foley U.S. Post Office and Courthouse, Albany | Carol M. Highsmith | 2007 | loc.gov/pictures/item/2010718863 |
| `detroit_4a08253.jpg` | [Parliament buildings, Ottawa] | Detroit Publishing Co. | 1890 to 1901 | loc.gov/pictures/item/2016800180 |

These are test inputs only. If any is used in the game it must be entered in `assets/CREDITS.md`.

### One 1979 stock

Steps, in order: levels from percentiles; half-strength grey-world balance; saturation pulled to a common level; halation (highlights blurred at 1.2% and 0.4% of width, added to red strongly, green weakly); a little neutral bloom; slight softening; three channel curves (lifted toe, long shoulder, warm highlights, cool shadows); a small dye-crosstalk matrix; clumped grain strongest in mid-tones; light fall-off.

Result (`shots/grade_compare_1.jpg`, `_2.jpg`, `_3.jpg`, and demo section 4): two modern digital colour pictures and one 1890s glass plate come out looking like they belong to the same set. Lamps and windows get a red-orange fringe. The first grain setting (0.040) was far too heavy and looked like sand; 0.015 is right at 1024 wide.

Cost: about 2 s per 1024-wide picture. A graded 1024 × 683 picture is 149 kB JPEG q88, 70 kB WebP, 35 kB AVIF. Grain costs bytes: the grade roughly keeps JPEG size level but AVIF smooths some grain away. If grain matters, add it live as one shared overlay instead of baking it.

### Live version

SVG filter `#film79`: the same curves as `feComponentTransfer` tables, halation, softening, saturation, grain from `feTurbulence`. It looks close (third column in demo section 4) but warmer and brighter, because a filter cannot measure the picture, so there is no levels or balance step. Use it only for pictures that arrive at run time (generated images), and prefer to run the grade on the server before the picture is sent.

### Halftone

Offline: a 45° round-dot threshold screen computed at 4× and averaged down, an unsharp mask before screening, ink limited to 5% to 92%, dot gain, uneven impression, printed on the newsprint tile. `photos/highsmith_25782_halftone.png` **looks like a newspaper photograph.** The Blender desk also screens well (`photos/desk_hero_halftone.png`).

Live: the picture in greyscale at reduced contrast, a rotated grey dot pattern over it at 50% opacity, `filter: contrast(14)` on the wrapper, `multiply` onto newsprint. It is a real variable-dot screen with no extra download, but mid-tone detail is poorer and dots are rougher (demo section 4, right).

Two delivery facts:

- A halftone must be shown at exactly the size it was baked for (or exactly half). Any other scale gives moiré. Bake one file per column width at 2×.
- Halftones compress badly: 640 × 427 is 683 kB PNG, 362 kB lossless WebP, 140 kB lossy WebP q85, **77 kB AVIF q60**. Use AVIF.

---

## 5. Atmosphere and motion

Built and measured (390 width, 4× CPU throttle, 4 s, `measure/results.json`):

| Prototype | rAF fps | Worst frame | Main-thread ms in 4 s | Compositor ms in 4 s | Note |
|---|---|---|---|---|---|
| Split-flap board, 3 × 13 flaps all cycling | 59.8 | 33 ms (one drop) | **1130** (script 540, style 317, layout 178, paint 98) | 136 | The heaviest. |
| Push-in still + canvas snow (two depths) + stepped grain | 60 | 16.8 | 105 | 463 | Cheap. |
| Scene change, View Transitions (focus pull) | 59.8 | 33 ms | 170 | 942 | Blur of a full snapshot is the cost. |
| Scene change, class-based fallback | 60 | 16.8 | 130 | 321 | Cheaper than the API. |

Notes:

- **Split-flap.** Four half-cards per character, `rotateX` only. It reads as a real board. The prototype restarts each animation with a forced reflow (`offsetWidth`), which is where the layout time comes from; use the Web Animations API instead. Keep simultaneous flaps to about 40 on a phone. With reduced motion it sets the final character at once.
- **Weather.** One 2D canvas, device-pixel ratio capped at 2, about 1 flake per 900 px². Far flakes are small and slow; near flakes are large and half transparent. Rain is the same loop with short strokes. With reduced motion it draws one still frame.
- **Grain.** A 128 px noise tile made once on a canvas, in `overlay` at 16%, moved in six `steps()` positions. No per-frame script.
- **Push-in.** A transform animation on the image only (22 s, 1.0 to 1.12). The compositor does it.
- **View Transitions.** `document.startViewTransition` with the old view blurring and brightening out and the new one blurring in. From knowledge: same-document transitions are in Chromium 111 and later, Safari 18 and later, and Firefox since late 2025 (verify). Always feature-detect; the class-based fallback in the demo (blur out, swap, blur in) is the same effect and was cheaper here.

Not built; how I would do them:

- **Teletype line:** a typed-memo style line revealed one character at a time with `steps()`, a carriage that returns, sound from the audio work. Cheap.
- **Rubber stamp:** built (section 2). 0.34 s scale-and-settle, no per-frame cost.
- **Page turn:** a real curl needs WebGL or a pre-rendered sprite. A cheap version (the sheet lifts, slides and drops with shadow changes) is enough.
- **Folder opening:** a CSS 3D flap on `rotateY` with a moving shadow, or a short Blender sequence as an image strip.
- **Parallax:** two or three layers cut from one Blender scene (render passes per object) moved by pointer or tilt; with reduced motion, still.

---

## 6. Delivery

### What the game loads today (measured)

`measure/game_first_load.json`, first screen at 390 width, local test server, **no compression**:

| Type | Requests | Bytes |
|---|---|---|
| Script | 199 | 5.26 MB |
| Data (fetch) | 34 | 2.32 MB |
| Stylesheets | 13 | 0.52 MB |
| Fonts (Google) | 2 + 1 CSS | 0.22 MB |
| Document | 1 | 4 kB |
| **Total** | **249** | **8.32 MB** |

Largest: `data/ridings-1979.json` 607 kB, `data/people-1979.json` 330 kB, `data/ridings.json` 208 kB, `data/npcs-core.json` 190 kB, `engine/office.js` 174 kB.

On Cloudflare Pages text is compressed. Sampled gzip ratios: JSON 12%, script 31 to 34%. A rough estimate of the compressed first load is 2.3 to 2.5 MB over 249 requests. That is an estimate, not a measurement. The repository's whole `assets` and `art` directories are under 1 MB today; the largest file anywhere is far below 25 MiB.

### Formats

- AVIF first, WebP second, through `<picture>` or CSS `image-set()`. From knowledge: AVIF is in Chromium 85, Firefox 93 and Safari 16 and later; WebP everywhere. A JPEG is only needed for link previews.
- Measured savings of AVIF over WebP: plates 45 to 60% smaller, paper tiles 35 to 40%, book cloth 65 to 70%, halftones 45%.
- Do not ship PNG for any texture (10 to 20 times larger).

### Sizes

- Plates at 640, 960, 1280 and 1920 wide. Phones get a **portrait crop** rendered for them (780 wide for 390 CSS px at 2×), not the landscape plate scaled down.
- Cap at 2× device pixels. A soft, grainy picture gains nothing at 3×.
- Tiles at 512 px shown at 256 CSS px (so 2× sharp). Avoid 1024 tiles; the oak tile at 225 kB AVIF costs more than three rendered plates.

### Loading

- Blur-up placeholder: a 24 px wide WebP is 158 bytes (212 as base64). Inline it as the background, blur with CSS, fade the real image in on `decode()`.
- `loading="lazy"` and `decoding="async"` on everything below the first screen; explicit `width` and `height` always.
- Preload only the first screen's plate (`<link rel="preload" as="image" imagesrcset=… fetchpriority="high">`). Before a staged moment, fetch its plates during the screen before.
- Self-host fonts as subset WOFF2 and preload the two used on the first screen.

### Budget (proposed)

| Scope | Imagery budget | Basis |
|---|---|---|
| First load | 300 kB | one plate 20 to 75 kB AVIF, four 512 tiles at 15 to 40 kB, placeholders inline |
| Fonts, first load | 200 kB | today 224 kB for two variable files |
| Any ordinary screen | 250 kB, lazy | one plate, a few 640-wide photographs at 10 to 35 kB |
| A newspaper page | 200 kB | two baked halftones at column width (20 to 80 kB each) |
| A staged moment | 1 MB, prefetched | several plates, a short image strip |

Pictures will add little. The larger win for first load is splitting script and data, which is outside this task.

### Cloudflare Pages

25 MiB per file. Nothing here comes near it; the risk is audio or video, not images. From knowledge, to verify: 20,000 files per deployment on the free plan. Four sizes × two formats × two crops is 16 files per plate, so 100 plates is 1,600 files.

---

## 7. Type

### Loaded today (measured)

One Google Fonts request for Archivo (variable width and weight), Newsreader (variable optical size and weight, with italic), Courier Prime 400 and 700, and UnifrakturMaguntia. On first load two files arrive: Newsreader 133 kB and Archivo 91 kB. The fonts come from a third-party host, which costs a connection and cannot be preloaded reliably.

### Candidates (from knowledge; confirm each licence at download)

| Job | Face | Licence | Note |
|---|---|---|---|
| Typed memos, releases | **TT2020** | OFL | Built to look typed: several variants of each letter, uneven strike. First choice. |
| Typed, lighter | Courier Prime (loaded) | OFL | Too clean alone. Add the ink-spread shadows and per-letter jitter. |
| Worn typewriter | Special Elite | Apache 2.0 | One weight. For carbon copies. |
| Electric typewriter | IBM Plex Mono | OFL | Selectric descent; its italic suits a ministerial office. |
| Federal letterhead, forms, signs | TeX Gyre Heros | GUST Font License | A Helvetica. The federal identity of the 1970s was Helvetica. |
| News headlines, gothic | Libre Franklin | OFL | Franklin Gothic. |
| News headlines, serif | Libre Bodoni; Old Standard TT; Libre Caslon | OFL | Period broadsheet headline styles. |
| News body | Newsreader (loaded); Tinos | OFL; Apache 2.0 | Tinos has the proportions of Times. |
| Schoolbook, Hansard | TeX Gyre Schola | GUST Font License | A Century Schoolbook. |
| Nameplate blackletter | UnifrakturMaguntia (loaded); Chomsky | OFL | |
| Broadcast captions | Archivo (loaded) or TeX Gyre Heros Bold | OFL; GUST | The edge, flat colour and chroma smear do the period work. |
| Split-flap, departures | Archivo at narrow width; Barlow Condensed | OFL | |

In the demo I used "Courier 10 Pitch" and "Bitstream Charter" because they are installed here. They are not web fonts in the game.

Recommendation: self-host; subset to Latin with French accents; one typed face (TT2020), one Helvetica, one news serif, plus what is loaded now. Keep the total under 200 kB on first load by loading the typed and headline faces when first used.

---

## Recommended toolkit

| Job | Use | Measured cost | Avoid |
|---|---|---|---|
| Paper stocks, felt, book cloth | Procedural 512 tiles (`textures.py`), AVIF | 10 to 60 kB each; 27 s to make all | 1024 tiles; PNG |
| Typed pages as images | Per-letter typed renderer in `textures.py` | 78 kB AVIF per page at 816 × 1056 | A clean monospace on flat cream |
| Typed pages as live text | Typed face + two ink shadows + paper tile | no frame cost | |
| Wood, leather, stone surfaces | Inside a Blender plate, lit; procedural tile as base map | see next row | Flat wood tile as a page background at full size |
| Objects and hero plates | Blender Cycles by script, 64 samples + Open Image Denoise | 40 s per 1280 × 720; 16 to 75 kB AVIF | Top-down views with nothing to reflect; glass in CSS |
| Paper depth on a desk | Four stacked shadows, separate curl shadow, lift on focus | no frame cost at rest | A single drop shadow; a `z-index:-1` shadow inside a transformed sheet |
| Engraved or embossed lettering | SVG lighting filter on small live text | no frame cost at rest | Filtering large areas, especially in Safari |
| Night look | One multiply lamp layer + small screen glow | one compositor fade | Text outside the lamp pool |
| Television picture | `#ntsc` SVG filter + three CSS layers on live DOM | 15 to 25 ms raster per content change | Moving content inside the filter; scan lines that do not divide the height |
| Television extras | WebGL only for staged moments | 12 ms per frame in software GL; GPU not measured | WebGL as the only way to read results |
| Photographs | Offline grade (`photo_treat.py grade`) | 2 s each; 35 kB AVIF at 1024 | Live grade as the main route; grain above 0.015 |
| Newspaper pictures | Offline halftone baked per column width at 2×, AVIF | 77 kB at 640 × 427 | Scaling a halftone; lossless formats |
| Split-flap | DOM, transforms, Web Animations API | 28% of a 4×-throttled main thread for 39 flaps | Forced reflow per flap; more than about 40 at once |
| Weather, grain, push-in | 2D canvas + stepped noise tile + one transform | about 3% main thread | Per-frame full-screen filters |
| Scene changes | Focus pull; View Transitions where present | 0.3 to 0.9 s of compositor work per 4 s of continuous use | Relying on the API without the fallback |
| Delivery | AVIF then WebP, portrait crops, 24 px inline placeholder, lazy load | 158 bytes per placeholder | 3× images; third-party font host |

## Files

Report: `/home/user/realism-work/research/rendering.md`

Scripts (`/home/user/realism-work/proto/render/scripts/`): `textures.py`, `desk_still.py`, `photo_treat.py`, `oidn_png.py`, `contact.py`, `commons_search.py` (failed with 429).

Demo (`/home/user/realism-work/proto/render/demo/`): `index.html`, `demo.css`, `demo.js`.

Measurements (`/home/user/realism-work/proto/render/measure/`): `run.cjs`, `results.json`, `results_run1_fileurl.json` (first run, WebGL invalid), `game_first_load.json`, `blender_hero.log`, `batch2.log`, `textures_run.txt`.

Outputs: `/home/user/realism-work/proto/render/tex/` (16 textures in four formats, height maps, `sizes.json`), `/home/user/realism-work/proto/render/blender/` (hero, 64-sample, denoised, top-down, two early tests), `/home/user/realism-work/proto/render/photos/` (originals resized, grades, halftones), `/home/user/realism-work/proto/render/shots/` (demo screenshots at 390 and 1280 per section, `game_today_390.png`, three grade comparisons, three stale contact sheets).

Downloads: `/home/user/realism-work/research/downloads/loc-photos/` (three photographs and their catalogue records), `/home/user/realism-work/research/downloads/oidn/` (Open Image Denoise 2.3.0), `/home/user/realism-work/research/downloads/commons-photos/` (empty apart from `credits.json`).

Python environment: `/home/user/realism-work/proto/render/.venv/`.
