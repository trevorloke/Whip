#!/usr/bin/env python3
"""Download the outside work the desk and window scenes use (tools/blender/sources.json). Standard library only.

usage: python3 -I tools/blender/fetch.py OUT_DIR [--check]

OUT_DIR  a directory outside the repository; each asset gets its own directory inside it. The files are untrusted
         data: no script lives there and nothing in it is run. A file already there with the right size and md5 is
         kept. --check downloads nothing and exits 1 when a file is missing or wrong.

Every asset in the list is CC0 as its own site states it. Requests carry a generic User-Agent and nothing else.
"""
import hashlib
import json
import os
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
HOSTS = ('https://dl.polyhaven.org/',)
UA = 'Mozilla/5.0 (compatible; asset-research/1.0)'


def good(path, f):
    if not os.path.isfile(path) or os.path.getsize(path) != f['size']:
        return False
    with open(path, 'rb') as fh:
        return hashlib.md5(fh.read()).hexdigest() == f['md5']


def main(argv):
    if not argv or argv[0].startswith('-'):
        sys.exit(__doc__)
    out, check, bad, got, kept = argv[0], '--check' in argv, [], 0, 0
    with open(os.path.join(HERE, 'sources.json'), encoding='utf8') as fh:
        assets = json.load(fh)['assets']
    for a in assets:
        base = os.path.realpath(os.path.join(out, a['id']))
        for f in a['files']:
            path = os.path.realpath(os.path.join(base, f['path']))
            if not path.startswith(base + os.sep) or not f['url'].startswith(HOSTS):
                sys.exit(f"refused: {a['id']} {f['path']}")
            if good(path, f):
                kept += 1
                continue
            if check:
                bad.append(f"{a['id']}/{f['path']}")
                continue
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with urllib.request.urlopen(urllib.request.Request(f['url'], headers={'User-Agent': UA}), timeout=120) as r:
                data = r.read(f['size'] + 1)
            with open(path, 'wb') as fh:
                fh.write(data)
            if not good(path, f):
                os.unlink(path)
                sys.exit(f"{a['id']}/{f['path']}: not the file the list describes")
            got += 1
            time.sleep(0.5)
    print(f'{kept} files in place, {got} fetched, {len(bad)} missing')
    if bad:
        sys.exit('missing: ' + ', '.join(bad))


main(sys.argv[1:])
