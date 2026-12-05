# Riding map pipeline (1976 Representation Order)

Builds `allpol/map/ridings-1976ro.topo.json` (282 ridings, national map plus 20 urban insets) and the id
crosswalk `allpol/data/riding-ids-1976ro.json`. Source and licence: `allpol/map/SOURCES.md`.

| File | What it is |
| --- | --- |
| `fetch-source.sh` | Downloads the MCR 4020 scan into a new empty directory outside the repo and checks its sha256. |
| `frames-mcr4020.json` | The national map and inset rectangles on the sheet (sheet pixels), titles, scales, each inset's locator box on the national map, and `unassigned` points. |
| `seeds-1976ro.json` | 439 hand-placed seed points: where each riding's printed map code sits, per frame. |
| `checks-1976ro.json` | Geographic checks with a reason for every exception: allowed unlabelled blobs, allowed far parts, ridings required on the national map. |
| `trace-checks.mjs` | Validates a trace against the checks and the 1979 winners; used by `build-map.mjs` and the tests. |
| `trace-check.json` | Compact stage-1 report written by the build and committed (fill, other-party %, area per riding; stray land; far parts). |
| `trace_atlas.py` | Stage 1 (Python): segments the scan into ridings and writes per-frame GeoJSON in sheet pixels. |
| `make-crosswalk.mjs` | Writes the frozen id crosswalk from `data/ridings-1979.json`; `--check` refuses id changes. |
| `build-map.mjs` | Stage 2 (Node + mapshaper): fails on any trace check, then topology, simplification, label points, province borders (`<frame>_prov`), one TopoJSON, size budgets. |

## Rebuild

```sh
npm install                                   # mapshaper is a devDependency
python3 -m venv /tmp/mapvenv && /tmp/mapvenv/bin/pip install -r allpol/tools/map/requirements.txt
allpol/tools/map/fetch-source.sh /tmp/mapdata/atlas1979
node allpol/tools/map/make-crosswalk.mjs --check
/tmp/mapvenv/bin/python -I allpol/tools/map/trace_atlas.py /tmp/mapdata/atlas1979/mcr4020_orig.jpg \
  allpol/tools/map/frames-mcr4020.json allpol/tools/map/seeds-1976ro.json /tmp/maptrace
node allpol/tools/map/build-map.mjs /tmp/maptrace
npm run test:map
```

Treat the downloaded scan as untrusted data: keep it in its own directory, run Python on it with `-I`, and run nothing
from inside that directory. `trace_atlas.py --debug` also writes label rasters; `--only national,toronto` traces some
frames; `--data DIR` points at another `data/` directory (default `allpol/data`, for the 1979 winners).

How the trace works: each pixel is classed as a party fill (hatched urban fills too), water, foreign land or ink. Each
seed moves to the nearest solid pixel of its riding's 1979 winner colour. A coloured area with one riding's seeds goes
to that riding whole; an area shared by several ridings is split by a watershed that never leaves that colour (plus
the boundary ink beside it). Small holes left by printed lettering are filled, lettering over foreign land is dropped,
and its `report.json` lists per frame: each riding's dominant fill, the share of another party's solid fill, parts far
from the main body (true pixel gap over 25 px), unlabelled land, missing ridings and seed problems.
`build-map.mjs` refuses to build unless `trace-checks.mjs` passes all of it.

## Changing things

- A riding drawn in the wrong place: move or add its seed in `seeds-1976ro.json` (`[x, y, "ID"]` in sheet pixels),
  retrace, rebuild. Two seeds of different ridings in one coloured area split it by watershed.
- Land printed in a colour other than its riding's winner (the Îles-de-la-Madeleine, colour fringes beside thick ink):
  an "any" seed, `[x, y, "ID", "any"]`, takes the colour class of the pixel under it.
- Land with no printed code whose riding cannot be told from the sheet: add it to the frame's `unassigned` list with a
  note; it is left blank rather than guessed.
- A build failure from the checks: fix the seeds, or, if the geography is real (an island, a riding that leaves the
  inset and comes back), add an allowance with its reason to `checks-1976ro.json`. Stale allowances also fail.
- A riding newly drawn on the national map: add it to `nationalRequired` so it cannot silently disappear.
- A name correction in `data/ridings-1979.json`: ids are frozen. Add the old name as an alias in the crosswalk
  rather than renumbering; `make-crosswalk.mjs --check` fails on any id change.
