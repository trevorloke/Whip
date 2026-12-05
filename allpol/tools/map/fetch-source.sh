#!/usr/bin/env bash
# Downloads the MCR 4020 scan (Atlas of Canada 5th ed., "Canada - The 31st Parliament", 1980) into a new, empty
# directory OUTSIDE the repository and checks its sha256. The scan is not committed: only the derived map is.
#
#   allpol/tools/map/fetch-source.sh /path/to/new/empty/dir
set -euo pipefail
dir=${1:?usage: fetch-source.sh NEW_EMPTY_DIR}
url='https://ftp.geogratis.gc.ca/pub/nrcan_rncan/raster/atlas_5_ed/eng/peopleandsociety/politicalgeography/mcr4020.jpg_orig'
sha='9b3f73dbe3afa9caa57fa4c1e01e75bd11e83ad24536648c5bf6cf0a57bdc023'
mkdir -p "$dir"
if [ -n "$(ls -A "$dir")" ]; then echo "$dir is not empty" >&2; exit 1; fi
curl -fsSL -A 'AllPolResearch/0.1 (game history research)' -o "$dir/mcr4020_orig.jpg" "$url"
echo "$sha  $dir/mcr4020_orig.jpg" | sha256sum -c -
