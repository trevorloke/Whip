# Riding map pipeline (1976 Representation Order)

Builds `allpol/map/ridings-1976ro.topo.json` (282 ridings, national map plus 20 urban insets) and the id
crosswalk `allpol/data/riding-ids-1976ro.json`. Source and licence: `allpol/map/SOURCES.md`.

| File | What it is |
| --- | --- |
| `fetch-source.sh` | Downloads the MCR 4020 scan into a new empty directory outside the repo and checks its sha256. |
| `frames-mcr4020.json` | The national map and inset rectangles on the sheet (sheet pixels), titles and scales. |
| `seeds-1976ro.json` | 403 hand-placed seed points: where each riding's printed map code sits, per frame. |
| `trace_atlas.py` | Stage 1 (Python): segments the scan into ridings and writes per-frame GeoJSON in sheet pixels. |
| `make-crosswalk.mjs` | Writes the frozen id crosswalk from `data/ridings-1979.json`; `--check` refuses id changes. |
| `build-map.mjs` | Stage 2 (Node + mapshaper): topology, simplification, label points, one TopoJSON, size budgets. |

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
frames. Its `report.json` lists, per frame, missing ridings, seeds that landed in the wrong place and the dominant
printed party colour of each riding (useful to check a seed against the 1979 winner; hatched city areas read wrong).

## Changing things

- A riding drawn in the wrong place: move or add its seed in `seeds-1976ro.json` (`[x, y, "ID"]` in sheet pixels),
  retrace, rebuild. Two seeds of different ridings in one coloured area split it by watershed.
- A name correction in `data/ridings-1979.json`: ids are frozen. Add the old name as an alias in the crosswalk
  rather than renumbering; `make-crosswalk.mjs --check` fails on any id change.
