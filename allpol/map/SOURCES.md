# Riding map: sources and licence

## Boundaries

`ridings-1976ro.topo.json` was traced from one map sheet:

- **Natural Resources Canada, *The National Atlas of Canada*, 5th edition, MCR 4020, "Canada – The 31st Parliament" (1980).**
  It shows the 282 electoral districts of the 1976 Representation Order (used in the 1979, 1980 and 1984 general
  elections), coloured by the party that won each one in 1979. It has 20 urban insets.
  - Dataset page: https://open.canada.ca/data/en/dataset/396ba3fa-da30-5beb-b4db-6f8564c078cf
  - Scan used (150 dpi, 6935 × 5360 px): https://ftp.geogratis.gc.ca/pub/nrcan_rncan/raster/atlas_5_ed/eng/peopleandsociety/politicalgeography/mcr4020.jpg_orig
  - sha256 of the scan: `9b3f73dbe3afa9caa57fa4c1e01e75bd11e83ad24536648c5bf6cf0a57bdc023`
  - Downloaded 5 December 2026.
- **Licence: Open Government Licence – Canada** (https://open.canada.ca/en/open-government-licence-canada).
  It allows copying, modifying and redistributing, including commercially and in a public game, provided the source
  is acknowledged.

**Required attribution** (shown in the demo footer and in every exported PNG):

> Boundaries: 1976 Representation Order, traced from Natural Resources Canada, Atlas of Canada 5th ed., MCR 4020
> "Canada – The 31st Parliament" (1980). Contains information licensed under the Open Government Licence – Canada.

The OGL does not license official symbols such as the Canada wordmark, the coat of arms or departmental logos. None
are copied: the map draws only the traced shapes. Do not present AllPol maps as official Government of Canada
products.

The scan itself is **not** committed. `allpol/tools/map/fetch-source.sh` downloads it into a separate directory and
checks the hash above.

## What was derived, and how

1. `tools/map/trace_atlas.py` splits the scan into the national map and the 20 insets (`frames-mcr4020.json`) and
   classifies the colours (four party fills, water, foreign land and black ink). 439 hand-placed seeds
   (`seeds-1976ro.json`, one or more per riding per frame, placed where the sheet prints each riding's map code)
   then mark each riding. Each seed snaps to its riding's 1979 winner colour; a watershed grows it only within that
   colour and the boundary ink beside it, never across open water or another party's fill. Polygons follow pixel
   edges, so neighbouring ridings share their borders exactly. Because the sheet is coloured by the 1979 result, the
   build checks every riding's traced colour against `data/ridings-1979.json` (`tools/map/trace-checks.mjs`).
2. `tools/map/build-map.mjs` (mapshaper) builds topology per frame, simplifies it, drops specks, computes a label
   point for each riding, derives province borders, merges all frames into one TopoJSON and checks the size budget.
3. Coordinates are sheet pixels (x right, y down) in the sheet's own Lambert conformal conic projection. The renderer
   draws the sheet layout as printed, with the insets in their printed places. The national map is 1:7 500 000
   (1 px ≈ 1.27 km). Montréal, Québec, Toronto and Ottawa are 1:250 000 (1 px ≈ 42 m); the other insets are
   1:500 000 (1 px ≈ 85 m).

The data are not survey-grade boundaries: they are a careful tracing of a small-scale printed map, good for a game
map and for clicking on ridings. Dense urban ridings appear only in their inset (115 of the 282 ridings). On the
national map their area is the locator box the Atlas printed; the renderer draws each box (`meta.frames.<inset>.locator`)
as a button that opens the inset.

## Known uncertainties

- Montréal inset: the sheet prints "36" (Laval-des-Rapides) on a strip that crosses the Rivière des Prairies, so
  QC-036 is drawn across the river there.
- A few national-map seeds in southern Quebec and southern Ontario were placed from small print. Each was checked
  against the 1979 winner colour. A boundary between two same-party neighbours may be off by a few kilometres.
- St. John's East / St. John's West (NL-006/007): their split on the rural Avalon outside the St. John's inset is
  approximate. The Avalon strip near (6607, 3315) is given to St. John's West (NL-001 is the colour there), and Bell,
  Little Bell and Kellys Islands to St. John's East.
- Island assignments believed right but not confirmed from a boundary source: Anticosti to Manicouagan (QC-041),
  Bowen Island to Capilano (BC-002), Akimiski, the Belcher Islands and the James Bay islands to Nunatsiaq (NT-001),
  the island east of the Saanich Peninsula to Esquimalt—Saanich (BC-006).
- A small piece of land south of the Hamilton locator box (near sheet pixel 5324, 4341 on the national map) carries no printed code; it is
  left unassigned rather than guessed.
- Some inset-only ridings reach the edge of their inset (for example Brampton—Georgetown, Halton, York North,
  Laprairie, Terrebonne, Fraser Valley West). Waterloo, Lincoln, Nepean—Carleton, Gatineau, Lac-Saint-Jean,
  Jonquière, Halifax West and St. John's East were checked and added to the national map; the others were not all
  checked against the national sheet, so a neighbour may hold a little of their outer land there.
- Inset locator boxes on the national map are not registered to the inset geometry. An inset is a separate drawing,
  not a zoom of national coordinates.

## Riding ids

Ids (`AB-005`, …) are computed once from `data/ridings-1979.json` (province code plus position in slug order, the
same rule as `engine/ids.js`). They are frozen in `data/riding-ids-1976ro.json`, which also records each riding's
Atlas map code, the frames that draw it, a short label name, the label language (`fr` for Quebec names other than
Mount Royal) and aliases (the sheet prints "LaSalle" for Lasalle). All 282 names matched exactly.

## Sources considered and not used

- The Wikimedia Commons SVG maps of the 1979 and 1980 elections: the site returned HTTP 429 (rate limited), so they
  were not used. Their licences vary by file.
- The Borealis historical-boundaries dataset: not fetched in this session.
