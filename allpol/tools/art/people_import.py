#!/usr/bin/env python3
"""Place real people's archive prints in the game. It refuses to run unless the owner has said yes.

usage: python3 -I tools/art/people_import.py PEOPLE_LAYER --owner-said-yes [--basis-checked FILE] [--enable]
                                             [--assets allpol/assets] [--only id,id]
       python3 tools/art/people_import.py --self-test

This tool is built and NOT run. Every branch of the repository is previewed in public, so a photograph committed
is a photograph published. Whether genuine photographs of real office-holders are shown at all is the owner's
decision (owner question 1 of design/REALISM-PLAN.md), to be taken with advice on four matters: a living person's
image, image rights in Quebec, a face cut from a group photograph, and a genuine photograph beside invented news.
Until the owner says yes, assets/people/index.json stays {"v":1,"enabled":false,"people":{}} and no image of a real
person is tracked.

PEOPLE_LAYER  the directory outside the repository that holds the census and the prints:
                census.json        written by tools/art/people_census.py
                prints/<npc id>.png  the file print of the best photograph, made by tools/art/treat.py fileprint at
                                     512x640 (cut to 4:5 about the head, monochrome, one tone curve; no retouching,
                                     no enlargement by a model)

--owner-said-yes   without it the tool stops before it reads anything, and changes nothing.
--basis-checked    a JSON list of npc ids whose licence basis has been checked by a person qualified to say. A
                   print whose record says "basis to be checked" is left out unless its id is in this list.
--enable           write "enabled": true in the index. Without it the prints are placed and the layer stays off.
--assets           the asset directory (default: this repository's allpol/assets).

A print is placed only when all of these hold: the census names a best photograph for the person; its licence as
stated is public domain, CC0, CC BY or CC BY-SA; it is tied to the person by Wikipedia, Wikidata or the person's own
Commons category (never by a name match alone); a person looked at it and recorded that it shows one person and is a
photograph (the census entry's "seen"); its basis is "as stated" or the id is in --basis-checked; and the print
file is a 512x640 single-channel picture. Everything else is listed with its reason and left out.

It writes, per person: assets/people/<id>-512.<hash8>.avif and <id>-256.<hash8>.avif (the hash is of the file's
own bytes), assets/people/items/<id>.json (the credit, now naming the real files), and assets/people/index.json.
After it: node tools/credits/build.mjs, then the art tests; the tests that say the layer is off and empty are the
owner's switch and change with the owner's yes.
"""
import argparse
import hashlib
import io
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ALLPOL = os.path.dirname(os.path.dirname(HERE))
ACCEPTED = ['public domain', 'CC0', 'CC BY', 'CC BY-SA']
SIZE = (512, 640)
SMALL = (256, 320)
REFUSAL = """people_import.py: not run.
This tool places photographs of real people in the game. It runs only with --owner-said-yes, and that flag is
the owner's to give: owner question 1 in allpol/design/REALISM-PLAN.md, after advice on a living person's image,
image rights in Quebec, a face cut from a group photograph, and a genuine photograph beside invented news.
Nothing was read and nothing was changed."""


def index_text(enabled, people):
    """assets/people/index.json, one person a line, as the portrait index is written."""
    if not people:
        return json.dumps({'v': 1, 'enabled': bool(enabled), 'people': {}}, separators=(',', ':')) + '\n' if enabled else '{"v":1,"enabled":false,"people":{}}\n'
    rows = ['%s:%s' % (json.dumps(k), json.dumps(people[k], ensure_ascii=False, separators=(',', ':'))) for k in sorted(people)]
    return '{"v":1,"enabled":%s,"people":{\n%s\n}}\n' % ('true' if enabled else 'false', ',\n'.join(rows))


def why_not(entry, checked):
    """The reason this census entry gets no print, or None."""
    b = entry.get('best')
    if not b:
        return 'the census names no photograph'
    if b.get('licence') not in ACCEPTED:
        return 'licence not accepted: %s' % b.get('licence_stated')
    if str(b.get('identity', '')).endswith('to be confirmed by a person'):
        return 'tied to the person by no more than a name match or a category'
    seen = entry.get('seen') or {}
    if seen.get('shows') != 'one person' or seen.get('kind') != 'photograph':
        return 'nobody has recorded that it is a photograph of one person'
    if (b.get('basis') or {}).get('check') != 'as stated' and entry['id'] not in checked:
        return 'its licence basis is to be checked and the id is not in --basis-checked'
    return None


def encode(im, size):
    from PIL import Image
    buf = io.BytesIO()
    out = im if im.size == size else im.resize(size, Image.LANCZOS)
    out.save(buf, format='AVIF', quality=62)
    data = buf.getvalue()
    return data, hashlib.sha256(data).hexdigest()[:8]


def place(layer, assets, checked, enable, only=None, log=print):
    from PIL import Image
    with open(os.path.join(layer, 'census.json'), encoding='utf-8') as f:
        census = json.load(f)
    out_dir = os.path.join(assets, 'people')
    items = os.path.join(out_dir, 'items')
    os.makedirs(items, exist_ok=True)
    people, left = {}, []
    for e in census.get('people', []):
        pid = e.get('id', '')
        if only and pid not in only:
            continue
        if not re.match(r'^npc_[a-z0-9_]+$', pid):
            left.append((pid, 'not an npc_ id'))
            continue
        reason = why_not(e, checked)
        src = os.path.join(layer, 'prints', pid + '.png')
        if not reason and not os.path.exists(src):
            reason = 'no print at prints/%s.png' % pid
        if not reason:
            im = Image.open(src)
            if im.size != SIZE:
                reason = 'the print is %dx%d, not %dx%d' % (im.size + SIZE)
            else:
                im = im.convert('L')
        if reason:
            left.append((pid, reason))
            continue
        b, files = e['best'], {}
        for size in (SIZE, SMALL):
            data, h = encode(im, size)
            name = '%s-%d.%s.avif' % (pid, size[0], h)
            with open(os.path.join(out_dir, name), 'wb') as f:
                f.write(data)
            files[str(size[0])] = {'file': name, 'type': 'image/avif', 'w': size[0], 'h': size[1], 'bytes': len(data)}
        for old in os.listdir(out_dir):
            if old.startswith(pid + '-') and old.endswith('.avif') and old not in [v['file'] for v in files.values()]:
                os.remove(os.path.join(out_dir, old))
        px = list(im.resize((16, 20)).getdata())
        avg = int(round(sum(px) / len(px)))
        rec = {
            'id': pid, 'kind': 'person', 'person': e.get('name'), 'how': 'archival', 'title': re.sub(r'^File:', '', b['title']),
            'author': b.get('author') or 'not stated', 'source': b['source_page'], 'date': b.get('date_stated'),
            'licence': b['licence'], 'licence_name': b['licence_stated'], 'licence_url': b.get('licence_url') or '',
            'licence_of_our_file': b['licence_stated'],
            'changes': 'Cut to 4:5 about the head, made monochrome with one tone curve, resized to 512x640 and 256x320. No retouching.',
            'files': [files['512'], files['256']], 'placed': True, 'living': e.get('living'),
            'group': (b.get('group') or {}).get('guess'), 'basis': (b.get('basis') or {}).get('kind'),
            'basis_check': 'checked by a person' if pid in checked else (b.get('basis') or {}).get('check'),
            'seen': e.get('seen'), 'reviewed': True,
        }
        with open(os.path.join(items, pid + '.json'), 'w', encoding='utf-8') as f:
            json.dump(rec, f, ensure_ascii=False, indent=2)
            f.write('\n')
        people[pid] = {'files': {'256': files['256']['file'], '512': files['512']['file']}, 'w': SIZE[0], 'h': SIZE[1],
                       'avg': '#%02x%02x%02x' % (avg, avg, avg), 'year': b.get('year'),
                       'credit': {'author': rec['author'], 'source': rec['source'], 'licence': rec['licence'], 'licence_name': rec['licence_name']}}
    with open(os.path.join(out_dir, 'index.json'), 'w', encoding='utf-8') as f:
        f.write(index_text(enable, people))
    log('placed %d print%s; the layer is %s' % (len(people), '' if len(people) == 1 else 's', 'ON' if enable else 'off'))
    for pid, reason in left:
        log('left out %s: %s' % (pid, reason))
    log('now run: node tools/credits/build.mjs && npm run test:art')
    return people, left


def self_test():
    bad = 0

    def check(ok, what):
        nonlocal bad
        if not ok:
            bad += 1
            print('FAIL ' + what)
    check(index_text(False, {}) == '{"v":1,"enabled":false,"people":{}}\n', 'the empty index is the committed one')
    best = {'licence': 'CC BY', 'licence_stated': 'CC BY 2.0', 'identity': "in the person's Commons category", 'basis': {'check': 'as stated'}}
    seen = {'shows': 'one person', 'kind': 'photograph'}
    check(why_not({'id': 'npc_x', 'best': best, 'seen': seen}, set()) is None, 'a clean entry is placed')
    check('no photograph' in why_not({'id': 'npc_x'}, set()), 'no photograph, no print')
    check('nobody has recorded' in why_not({'id': 'npc_x', 'best': best}, set()), 'an unseen picture is left out')
    check('name match' in why_not({'id': 'npc_x', 'best': dict(best, identity='name match only (the name is in the file title): to be confirmed by a person'), 'seen': seen}, set()), 'a name match is left out')
    tc = dict(best, basis={'check': 'basis to be checked'})
    check('to be checked' in why_not({'id': 'npc_x', 'best': tc, 'seen': seen}, set()), 'an unchecked basis is left out')
    check(why_not({'id': 'npc_x', 'best': tc, 'seen': seen}, {'npc_x'}) is None, 'a checked basis is placed')
    check('not accepted' in why_not({'id': 'npc_x', 'best': dict(best, licence=None), 'seen': seen}, set()), 'an unaccepted licence is left out')
    check('--owner-said-yes' in REFUSAL, 'the refusal names the flag')
    print('self-test: %d wrong' % bad)
    return 1 if bad else 0


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    if '--self-test' in argv:
        return self_test()
    if '--owner-said-yes' not in argv:          # before anything is parsed, read or written
        sys.stderr.write(REFUSAL + '\n')
        return 2
    ap = argparse.ArgumentParser(description="Place real people's archive prints. Runs only with --owner-said-yes.")
    ap.add_argument('layer')
    ap.add_argument('--owner-said-yes', action='store_true')
    ap.add_argument('--basis-checked')
    ap.add_argument('--enable', action='store_true')
    ap.add_argument('--assets', default=os.path.join(ALLPOL, 'assets'))
    ap.add_argument('--only')
    a = ap.parse_args(argv)
    checked = set()
    if a.basis_checked:
        with open(a.basis_checked, encoding='utf-8') as f:
            checked = set(json.load(f))
    place(os.path.abspath(a.layer), os.path.abspath(a.assets), checked, a.enable, set(a.only.split(',')) if a.only else None)
    return 0


if __name__ == '__main__':
    sys.exit(main())
