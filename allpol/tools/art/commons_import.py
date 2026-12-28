#!/usr/bin/env python3
"""Fetch photographs from Wikimedia Commons with the facts a credit needs. Standard library only.

usage: with-commons-lock python3 -I tools/art/commons_import.py LIST.txt OUT_DIR [--width 3840] [--max-mb 40] [--preview]
       python3 tools/art/commons_import.py --self-test

LIST.txt  one Commons file title a line ("File:..." or the bare name), optionally followed by a TAB and the slot id
          it is meant for. Lines starting with # are skipped.
OUT_DIR   a NEW directory outside the repository for the downloads. They are untrusted data: no script lives
          there, and every later tool is given the path as an argument.

For each title the script asks the Commons API for the licence, author, date and source page, and accepts ONLY
public domain, CC0, CC BY and CC BY-SA, as the source's own record states them. Nothing is decided from memory: a
file whose record carries no accepted licence is refused, and so is "no known copyright restrictions", which is an
institution's statement and not a licence. The original file is fetched (not a preview) unless it is over --max-mb,
in which case Wikimedia's own scaled copy at --width is taken and the record says so. It writes:

  OUT_DIR/<slug>.<ext>            the photograph
  OUT_DIR/records/<slug>.json     the credit, in the form tools/art/import.mjs takes with --credit
  OUT_DIR/manifest.json           every fact the API gave, with the sha256 of each file
  OUT_DIR/rejected.json           the titles refused, each with its reason

Rules this script keeps by itself:
  - One client at a time. Wikimedia allows a shared address about ten requests a minute, so every request is made
    while holding one lock file and at least seven seconds after the last request by anyone holding it. Run it
    through with-commons-lock; run alone, it takes the same lock itself (COMMONS_LOCK names the file).
  - Requests carry a generic User-Agent and nothing about who is asking or why. No contact address is sent.
  - A public-domain claim that rests only on United States status, or whose basis the record does not give, is
    imported with a warning in the record: read the source page before the picture is used.
"""
import argparse
import fcntl
import hashlib
import html
import json
import os
import re
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

API = 'https://commons.wikimedia.org/w/api.php'
UA = 'Mozilla/5.0 (compatible; asset-research/1.0)'
MIN_INTERVAL = max(7.0, float(os.environ.get('COMMONS_INTERVAL', '7')))
_SHARED = '/home/user/realism-work/locks'
LOCK_FILE = os.environ.get('COMMONS_LOCK') or os.path.join(_SHARED if os.path.isdir(_SHARED) else tempfile.gettempdir(), 'commons.lock')
STAMP_FILE = LOCK_FILE + '.last'
# widths Wikimedia's thumbnailer serves reliably to anonymous clients
STD_WIDTHS = [250, 330, 500, 960, 1280, 1920, 3840]

REJECT_RE = re.compile(r'(^|[-_ ])(nc|nd)([-_ ]|$)|non-?commercial|no ?deriv|fair use|non-free|all rights', re.I)
URLS = {
    'CC0': 'https://creativecommons.org/publicdomain/zero/1.0/',
}


# ---------------------------------------------------------------- the licence, from the source's own record
def classify(code, short):
    """(accepted, class, note) from the API's licence code and short name. The class is one of the four outside
    licence values of the credits: public domain, CC0, CC BY, CC BY-SA."""
    code = (code or '').strip().lower()
    short_l = (short or '').strip().lower()
    if not code and not short_l:
        return False, None, 'the record states no licence'
    for s in (code, short_l):
        if s and REJECT_RE.search(s):
            return False, None, 'not accepted: %s' % (short or code)
    if code.startswith('cc0') or code == 'cc-zero' or short_l.startswith('cc0') or 'cc0' in short_l.split():
        return True, 'CC0', ''
    if code.startswith('pd') or code.startswith('cc-pd') or short_l.startswith('public domain') or short_l == 'pd':
        return True, 'public domain', ''
    if code.startswith('cc-by-sa') or short_l.startswith('cc by-sa'):
        return True, 'CC BY-SA', ''
    if re.match(r'cc-by(-\d|$)', code) or re.match(r'cc by( \d|$)', short_l):
        return True, 'CC BY', ''
    if short_l.startswith('no restrictions') or 'no known' in short_l:
        return False, None, '"no known copyright restrictions" is a statement, not a licence: it needs a person to decide'
    return False, None, 'not one of public domain, CC0, CC BY, CC BY-SA: %s' % (short or code)


def self_test():
    cases = [
        ('cc-by-sa-3.0', 'CC BY-SA 3.0', 'CC BY-SA'), ('cc-by-sa-4.0', 'CC BY-SA 4.0', 'CC BY-SA'),
        ('cc-by-2.0', 'CC BY 2.0', 'CC BY'), ('cc-by-4.0', 'CC BY 4.0', 'CC BY'), ('cc0', 'CC0', 'CC0'),
        ('pd', 'Public domain', 'public domain'), ('pd-usgov', 'Public domain', 'public domain'),
        ('cc-by-nc-2.0', 'CC BY-NC 2.0', None), ('cc-by-nc-sa-4.0', 'CC BY-NC-SA 4.0', None), ('cc-by-nd-2.0', 'CC BY-ND 2.0', None),
        ('', 'No restrictions', None), ('', 'Fair use', None), ('', '', None), ('gfdl', 'GFDL', None),
        ('ogl-c', 'OGL-C 2.0', None), ('', 'All rights reserved', None), ('cc-by-sa-2.5-ca', 'CC BY-SA 2.5 ca', 'CC BY-SA'),
    ]
    bad = 0
    for code, short, want in cases:
        ok, cls, _ = classify(code, short)
        if (cls if ok else None) != want:
            bad += 1
            print('FAIL %r %r gave %r, wanted %r' % (code, short, cls if ok else None, want))
    assert slug('File:Centre Block - Parliament Hill.jpg') == 'centre-block-parliament-hill'
    assert MIN_INTERVAL >= 7
    assert 'Mozilla/5.0 (compatible; asset-research/1.0)' == UA
    print('self-test: %d licence cases, %d wrong' % (len(cases), bad))
    return 1 if bad else 0


# ---------------------------------------------------------------- one client at a time, seven seconds apart
def lock_inherited():
    """True when this process was started under with-commons-lock: flock(1) leaves the locked file open in its child."""
    try:
        want = os.path.realpath(LOCK_FILE)
        for fd in os.listdir('/proc/self/fd'):
            try:
                if os.path.realpath(os.readlink('/proc/self/fd/' + fd)) == want:
                    return True
            except OSError:
                pass
    except OSError:
        pass
    return False


_held = []


def take_lock():
    if _held or lock_inherited():
        _held.append(True)
        return
    os.makedirs(os.path.dirname(LOCK_FILE), exist_ok=True)
    f = open(LOCK_FILE, 'a')
    sys.stderr.write('waiting for the Commons lock (%s)\n' % LOCK_FILE)
    fcntl.flock(f, fcntl.LOCK_EX)
    _held.append(f)


def pace():
    """Sleep until seven seconds after the last request made by any holder of the lock, then stamp the time."""
    last = 0.0
    try:
        with open(STAMP_FILE) as f:
            last = float(f.read().strip() or 0)
    except (OSError, ValueError):
        pass
    wait = MIN_INTERVAL - (time.time() - last)
    if 0 < wait <= MIN_INTERVAL:
        time.sleep(wait)
    try:
        with open(STAMP_FILE, 'w') as f:
            f.write('%.3f' % time.time())
    except OSError:
        pass


def get(url, timeout=180, retries=8):
    """GET with the lock held, paced, with Retry-After honoured."""
    take_lock()
    last = None
    for i in range(retries):
        pace()
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            last = e
            if e.code == 429 or e.code >= 500:
                ra = e.headers.get('Retry-After')
                delay = min(180, int(ra) + 2) if ra and ra.isdigit() else 20 * (i + 1)
                sys.stderr.write('  [%d from the server, waiting %d s]\n' % (e.code, delay))
                time.sleep(delay)
                continue
            raise
        except Exception as e:  # noqa: BLE001  (a dropped connection: wait and try again)
            last = e
            time.sleep(5 * (i + 1))
    raise last


def api(params, cache_dir):
    p = dict(params)
    p.setdefault('format', 'json')
    p.setdefault('formatversion', '2')
    url = API + '?' + urllib.parse.urlencode(sorted(p.items()))
    cf = None
    if cache_dir:
        os.makedirs(cache_dir, exist_ok=True)
        cf = os.path.join(cache_dir, hashlib.sha1(url.encode()).hexdigest() + '.json')
        if os.path.exists(cf):
            with open(cf, encoding='utf-8') as f:
                return json.load(f)
    d = json.loads(get(url, timeout=90).decode('utf-8'))
    if 'error' in d:
        sys.stderr.write('  [api error %s, trying once more]\n' % d['error'].get('code'))
        time.sleep(20)
        d = json.loads(get(url, timeout=90).decode('utf-8'))
    if cf and 'error' not in d and 'query' in d:
        with open(cf, 'w', encoding='utf-8') as f:
            json.dump(d, f)
    return d


def strip_html(s):
    if s is None:
        return ''
    s = re.sub(r'<br\s*/?>', ' ', s)
    s = re.sub(r'<[^>]+>', '', s)
    return re.sub(r'\s+', ' ', html.unescape(s)).strip()


def plain_date(s):
    """The date as a reader sees it: Commons appends its own machine-readable copy (\"date QS:P571,+1973-06-...\")."""
    return re.sub(r'\s*date QS:.*$', '', s or '').strip()


def year_of(datestr):
    m = re.search(r'(1[89]\d\d|20\d\d)', datestr or '')
    return int(m.group(1)) if m else None


def slug(title):
    base = os.path.splitext(re.sub(r'^File:', '', title))[0]
    s = re.sub(r'[^A-Za-z0-9]+', '-', base).strip('-').lower()
    return s[:70] or 'file'


FILTER = 'LicenseShortName|License|LicenseUrl|UsageTerms|Artist|Credit|DateTimeOriginal|DateTime|ImageDescription|ObjectName|Copyrighted|AttributionRequired|Restrictions|Categories|Permission|Attribution'


def imageinfo(titles, width, cache_dir):
    """{title: facts} for the titles (each with 'File:'), forty to a request."""
    out = {}
    for i in range(0, len(titles), 40):
        chunk = titles[i:i + 40]
        d = api({'action': 'query', 'prop': 'imageinfo', 'titles': '|'.join(chunk), 'iiprop': 'url|size|mime|extmetadata|sha1|user',
                 'iiextmetadatafilter': FILTER, 'iiextmetadatalanguage': 'en', 'iiurlwidth': str(width)}, cache_dir)
        norm = {n['to']: n['from'] for n in d.get('query', {}).get('normalized', [])}
        for pg in d.get('query', {}).get('pages', []):
            t = pg.get('title')
            if pg.get('missing') or 'imageinfo' not in pg:
                out[norm.get(t, t)] = {'title': t, 'missing': True}
                continue
            ii = pg['imageinfo'][0]
            em = {k: v.get('value') for k, v in (ii.get('extmetadata') or {}).items()}
            ok, cls, note = classify(em.get('License'), em.get('LicenseShortName'))
            rec = {
                'title': t, 'source_page': ii.get('descriptionurl'), 'original_url': ii.get('url'), 'thumb_url': ii.get('thumburl'),
                'width': ii.get('width'), 'height': ii.get('height'), 'mime': ii.get('mime'), 'bytes': ii.get('size'), 'sha1': ii.get('sha1'),
                'uploader': ii.get('user'), 'author': strip_html(em.get('Artist')), 'credit': strip_html(em.get('Credit')),
                'attribution': strip_html(em.get('Attribution')), 'date': plain_date(strip_html(em.get('DateTimeOriginal'))),
                'description': strip_html(em.get('ImageDescription'))[:400], 'licence_stated': strip_html(em.get('LicenseShortName')),
                'licence_code': em.get('License'), 'licence_url': em.get('LicenseUrl') or '', 'usage_terms': strip_html(em.get('UsageTerms')),
                'restrictions': em.get('Restrictions') or '', 'categories': em.get('Categories') or '',
                'accepted': ok, 'licence': cls, 'refusal': note,
            }
            out[norm.get(t, t)] = rec
            out[t] = rec
    return out


def main(argv=None):
    if argv is None:
        argv = sys.argv[1:]
    if '--self-test' in argv:
        return self_test()
    ap = argparse.ArgumentParser(description='Fetch photographs from Wikimedia Commons with their credits.')
    ap.add_argument('list')
    ap.add_argument('out')
    ap.add_argument('--width', type=int, default=3840, help='the scaled copy to take when the original is over --max-mb')
    ap.add_argument('--max-mb', type=float, default=40.0, help='largest original fetched as it is')
    ap.add_argument('--total-mb', type=float, default=400.0)
    ap.add_argument('--preview', action='store_true', help='small previews only (500 px), for a first look')
    ap.add_argument('--cache', default=os.environ.get('COMMONS_CACHE'), help='a directory where API answers are kept')
    a = ap.parse_args(argv)
    width = 500 if a.preview else min(STD_WIDTHS, key=lambda w: abs(w - a.width))
    here = os.path.dirname(os.path.abspath(__file__))
    out = os.path.abspath(a.out)
    repo = os.path.dirname(os.path.dirname(os.path.dirname(here)))      # this file sits three directories down
    if (out + os.sep).startswith(repo + os.sep):
        raise SystemExit('OUT_DIR must be outside the repository: downloads are untrusted data and are never committed as they come')
    os.makedirs(os.path.join(out, 'records'), exist_ok=True)

    wanted = []
    for line in open(a.list, encoding='utf-8'):
        line = line.rstrip('\n')
        if not line.strip() or line.startswith('#'):
            continue
        parts = line.split('\t')
        t = parts[0].strip()
        wanted.append((t if t.startswith('File:') else 'File:' + t, parts[1].strip() if len(parts) > 1 else ''))

    take_lock()
    info = imageinfo([t for t, _ in wanted], width, a.cache)
    manifest, rejected, total = [], [], 0
    for t, slot in wanted:
        r = info.get(t) or info.get(t.replace('_', ' '))
        if not r or r.get('missing'):
            rejected.append({'title': t, 'reason': 'not found on Commons'})
            continue
        if not r['accepted']:
            rejected.append({'title': t, 'reason': r['refusal'], 'licence_stated': r['licence_stated'], 'source_page': r['source_page']})
            continue
        if not (r.get('mime') or '').startswith('image/'):
            rejected.append({'title': t, 'reason': 'not an image: %s' % r.get('mime')})
            continue
        too_big = (r.get('bytes') or 0) > a.max_mb * 1e6
        raster = r['mime'] in ('image/jpeg', 'image/png', 'image/webp')
        scaled = a.preview or too_big or not raster          # a TIFF or an SVG is taken as Wikimedia's rendering
        if scaled and (r['width'] or 0) <= width and raster:
            scaled = False                                   # never ask for a copy larger than the original
        url = r['thumb_url'] if scaled and r.get('thumb_url') else r['original_url']
        ext = os.path.splitext(urllib.parse.urlparse(url).path)[1].lower() or '.jpg'
        if ext not in ('.jpg', '.jpeg', '.png', '.webp'):
            rejected.append({'title': t, 'reason': 'no raster copy offered (%s)' % ext})
            continue
        name = slug(t) + ext
        path = os.path.join(out, name)
        if not os.path.exists(path):
            try:
                data = get(url)
            except Exception as e:  # noqa: BLE001
                rejected.append({'title': t, 'reason': 'download failed: %s' % e})
                continue
            if total + len(data) > a.total_mb * 1e6:
                rejected.append({'title': t, 'reason': 'the size cap for this run was reached'})
                continue
            with open(path, 'wb') as f:
                f.write(data)
        size = os.path.getsize(path)
        total += size
        with open(path, 'rb') as f:
            sha = hashlib.sha256(f.read()).hexdigest()
        changed = ("Scaled from %dx%d to %d px wide by Wikimedia's thumbnailer." % (r['width'], r['height'], width)) if scaled else ''
        cats = [c for c in (r.get('categories') or '').split('|') if c]
        basis = [c for c in cats if re.match(r'^(PD|CC-PD|Public domain)\b', c) and 'missing SDC' not in c]
        warn = ''
        if r['licence'] == 'public domain':
            if basis and all(re.match(r'^PD[ -]US', c) for c in basis):
                warn = 'The public-domain basis is a United States status only (%s); the status in Canada is not established by it.' % ', '.join(basis)
            elif not basis:
                warn = 'Public domain is claimed but the record does not give the basis: read the source page.'
        licence_url = r['licence_url'] or URLS.get(r['licence'], '')
        credit = {
            'title': re.sub(r'^File:', '', r['title']),
            'author': r['author'] or r['credit'] or '(not stated at the source)',
            'source': r['source_page'],
            'licence': r['licence'],
            'licence_name': r['licence_stated'] or r['licence'],
            'licence_url': licence_url,
            'date': r['date'] or None,
            'how': 'archival',
            'tool': 'tools/art/commons_import.py',
            'changes': changed,
        }
        if r['attribution']:
            credit['attribution_asked_by_author'] = r['attribution']
        if warn:
            credit['warning'] = warn
        if basis:
            credit['public_domain_basis'] = basis
        with open(os.path.join(out, 'records', slug(t) + '.json'), 'w', encoding='utf-8') as f:
            json.dump(credit, f, indent=2, ensure_ascii=False)
            f.write('\n')
        manifest.append(dict(credit, local_file=name, slot=slot, year=year_of(r['date']), original_px=[r['width'], r['height']], bytes=size,
                             sha256=sha, retrieved_from=url.split('?')[0], description_at_source=r['description'],
                             restrictions_flagged_at_source=r['restrictions'], usage_terms=r['usage_terms'], uploader=r['uploader']))
        print('ok   %-56s %-14s %s%s' % (name[:56], (r['licence_stated'] or '')[:14], (r['date'] or '')[:20], '  [check: ' + warn[:50] + ']' if warn else ''))

    with open(os.path.join(out, 'manifest.json'), 'w', encoding='utf-8') as f:
        json.dump({'tool': 'tools/art/commons_import.py', 'width': width, 'files': manifest}, f, indent=1, ensure_ascii=False)
    with open(os.path.join(out, 'rejected.json'), 'w', encoding='utf-8') as f:
        json.dump(rejected, f, indent=1, ensure_ascii=False)
    for r in rejected:
        print('SKIP %-56s %s' % (r['title'][:56], r['reason']))
    print('\n%d fetched, %d refused, %.1f MB in %s' % (len(manifest), len(rejected), total / 1e6, out))
    return 0


if __name__ == '__main__':
    sys.exit(main())
