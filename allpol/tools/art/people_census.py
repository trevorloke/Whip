#!/usr/bin/env python3
"""The census of real people's photographs. Standard library only. It records facts; it fetches no photograph.

usage: with-commons-lock python3 -I tools/art/people_census.py OUT_DIR [--count 120] [--start 0] [--only id,id]
                         [--offline] [--no-search] [--items DIR] [--previews] [--review FILE] [--list]
       python3 tools/art/people_census.py --self-test

OUT_DIR    a directory OUTSIDE the repository (the build uses /home/user/realism-work/people-layer). It receives
           census.json (one entry a person), apicache/ (every answer, so a stopped run carries on where it was) and,
           with --previews, previews/ (Wikimedia's own 500 px copies, for a person to look at; never committed).
--count    how many people, in order of prominence (below). --start skips that many first. --only takes ids.
--offline  no request is made: the census is rebuilt from apicache/ alone (what is missing reads "not asked").
--no-search  leave the text search out (step 3, second half). It is most of the waiting: the search service often
           answers "too busy". Everyone left that way is marked as not asked in full, and a later run fills it in.
--items    also write a credit record, and no image, for every person whose best photograph is under an accepted
           licence as stated and is tied to the person by Wikipedia, Wikidata, or the person's own Commons category
           together with the file's title:
           DIR/<npc id>.json (the build passes assets/people/items).
--review   a JSON file of what a person saw in the previews, {"npc_x": {"shows": "one person", "kind": "photograph",
           "note": "..."}}; it is copied into the entries.
--list     print the chosen people and stop.

Who is asked about. Every real person in the game has an npc_ id and the title of a Wikipedia article ("wiki") in
data/npcs-core.json or data/npcs-mps.json. Prominence, in this order: the core cast by tier (S, A, B: the ministry,
the party leaders, the House officers, the premiers, the Governor General, the Speaker); then members with an office
in 1979 (parliamentary secretaries); then members who later held a ministry, a chair or a vice-regal office, longest
serving first (the front benches of 1979 and of the years the game runs into); then the rest, longest serving first.

What is asked, per person (seven seconds between requests, one client at a time, a generic User-Agent, no name of
ours and no contact address):
  1. English Wikipedia, fifty titles a request: the article's Wikidata item and its lead picture.
  2. Wikidata, fifty items a request: the picture (P18), the Commons category (P373 or the Commons link), the date
     of death (P570, kept beside the game's own date as a second reading).
  3. Wikimedia Commons: the files of the person's category and of up to three of its sub-categories; a text search
     for the name in quotation marks. Each answer carries the file's own record: licence, author, date, size.
  4. Commons again, fifty files a request: the page text of the three leading files of each person, for the licence
     template, the source's own permission statement, a personality-rights notice and "extracted from" marks.
The categories and page texts of everyone are asked for before the first search, so a run that is stopped, and then
rebuilt with --offline, says as much as it can. "asked_in_full" in an entry is false when any of its steps failed.

What is decided here, and what is not. A licence is read from the file's own record and is accepted only when it is
public domain, CC0, CC BY or CC BY-SA as stated. Nothing about copyright is judged from memory: a basis that rests
on Canadian Crown copyright, a Canadian or United States term, a government's or an archive's terms is recorded in
the source's own words and marked "basis to be checked". Wire-service photographs and very small files are listed
and left out of "best". Whether a picture shows one person is guessed from titles and marks and said to be a guess;
--review records what a person saw. "none found" means none by these methods.
"""
import argparse
import importlib.util
import json
import os
import re
import sys
import time
import unicodedata
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
ALLPOL = os.path.dirname(os.path.dirname(HERE))


def _importer():
    spec = importlib.util.spec_from_file_location('commons_import', os.path.join(HERE, 'commons_import.py'))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


CI = _importer()
COMMONS = 'https://commons.wikimedia.org/w/api.php'
WIKIPEDIA = 'https://en.wikipedia.org/w/api.php'
WIKIDATA = 'https://www.wikidata.org/w/api.php'
ACCEPTED = ['public domain', 'CC0', 'CC BY', 'CC BY-SA']
MIN_SHORT_SIDE = 512          # a file prints at 512 across and is never enlarged: a shorter side under this is "very small", left out of "best"
PERIOD = (1968, 1985)         # the years a picture of the period falls in
TO_CHECK = 'basis to be checked'
AS_STATED = 'as stated'

NOT_A_PORTRAIT = re.compile(
    r'signature|autograph|\bgrave|tomb|headstone|gravestone|cemetery|plaque|statue|\bbust\b|monument|memorial|coat of arms|\barms of\b|'
    r'\bmap\b|logo|\bflag\b|election|results|diagram|chart|letter\b|document|book cover|\bcover\b|building|school|airport|'
    r'street|avenue|\bpark\b|bridge|\bstamp\b|\bcoin\b|medal|painting|caricature|cartoon|drawing|sketch|engraving|poster|'
    r'\bcent(re|er)\b|\bstation\b|ambigram|escutcheon|funeral|parkway|highway|\bstar for\b|\bjury\b|\bsign\b|house of|residence|birthplace|library|hospital|\.pdf|\.svg|\.ogg|\.webm|\.djvu|\.tif{1,2}$', re.I)
WIRE = re.compile(r'\b(UPI|United Press International|Associated Press|AP ?Wirephoto|AP Photo|Wirephoto|Bettmann|Reuters|Canadian Press|CP Photo|wire ?photo)\b', re.I)
ARCHIVE = re.compile(r'archives?\b|archief|biblioth[eè]que|library and|library of|national film board|office national du film|museum|mus[ée]e|anefo|flickr commons|fonds', re.I)
GOVERNMENT = re.compile(r'government of|gouvernement|province of|crown|office of the|department of|minist(ry|ère)|house of commons|parliament|senate of|state department|white house|u\.s\. |united states|executive office', re.I)
SEVERAL = re.compile(r'\band\b|\bwith\b|\bet\b|\bavec\b|\bmeet|cabinet|conference|group|delegat|premiers|ministers|family|\bcouple\b|'
                     r'summit|leaders|\bvisit|receiv|greet|shak(es|ing)|ontvangt|bezoek|re[cç]oit|rencontre|\bmet\b|\ben\b', re.I)
CROPPED = re.compile(r'\bcrop(ped)?\b|\bdetail\b|\brecadr', re.I)


# ---------------------------------------------------------------- the people, in order of prominence
def _read(rel):
    with open(os.path.join(ALLPOL, rel), encoding='utf-8') as f:
        return json.load(f)


LATER_OFFICE = re.compile(r'Minister|Secretary of State|Speaker|Governor General|Lieutenant Governor|Premier|Leader|President of the Treasury Board|House Leader', re.I)


def people():
    """Every real person with an npc_ id and a Wikipedia title, most prominent first: [{id, name, wiki, why, ...}]."""
    core, mps, src = _read('data/npcs-core.json'), _read('data/npcs-mps.json'), _read('data/people-1979.json')
    dates = src.get('people', {})
    later = {m.get('personId'): m.get('laterRoles') or [] for m in src.get('mps', [])}
    out, seen = [], set()

    def add(p, group, why, order):
        if p['id'] in seen or not p.get('real') or not p.get('wiki') or not p['id'].startswith('npc_'):
            return
        seen.add(p['id'])
        d = dates.get(p.get('sourceId') or '', {})
        offices = [r.get('office') for r in p.get('roles', []) if r.get('office')] or list(p.get('roles1979') or [])
        out.append({
            'id': p['id'], 'name': p['name'], 'wiki': p['wiki'], 'why': why, '_key': (group, order, p['id']),
            'office': '; '.join(str(o) for o in offices[:3]), 'party': p.get('party'),
            'born': d.get('born') or p.get('bornDate'), 'died': d.get('died') or p.get('deathDate') or p.get('died'),
            'living': d.get('living') if isinstance(d.get('living'), bool) else None,
        })

    for p in core:
        t = p.get('tier') or 'B'
        add(p, 'SAB'.index(t) if t in 'SAB' else 3, 'core cast, tier ' + t, 0)
    for p in mps:
        fe = p.get('firstElected') or 9999
        if p.get('roles1979'):
            add(p, 4, 'an office in 1979', fe)
        elif any(LATER_OFFICE.search(r) for r in later.get(p.get('sourceId'), [])):
            add(p, 5, 'a later ministry, chair or vice-regal office', fe)
        else:
            add(p, 6, 'member of the House', fe)
    out.sort(key=lambda x: x['_key'])
    for i, p in enumerate(out):
        p['rank'] = i + 1
        del p['_key']
    return out


# ---------------------------------------------------------------- asking, with every answer kept
class Asker:
    def __init__(self, out_dir, offline=False):
        self.cache = os.path.join(out_dir, 'apicache')
        self.offline = offline
        self.asked = 0
        os.makedirs(self.cache, exist_ok=True)

    def api(self, base, params):
        """The answer as a dict, from the cache when it is there. {'_failed': reason} when it could not be had."""
        import hashlib
        p = dict(params)
        p.setdefault('format', 'json')
        p.setdefault('formatversion', '2')
        url = base + '?' + urllib.parse.urlencode(sorted(p.items()))
        cf = os.path.join(self.cache, hashlib.sha1(url.encode()).hexdigest() + '.json')
        if os.path.exists(cf):
            with open(cf, encoding='utf-8') as f:
                return json.load(f)
        if self.offline:
            return {'_failed': 'not asked'}
        d = None
        for attempt in (1, 2):
            try:
                self.asked += 1
                d = json.loads(CI.get(url, timeout=90, retries=6).decode('utf-8'))
            except Exception as e:  # noqa: BLE001  (refused or dropped: recorded, and asked again by the next run)
                return {'_failed': 'no answer: %s' % str(e)[:80]}
            if 'error' not in d:
                break
            sys.stderr.write('  [the server says %s]\n' % d['error'].get('code'))
            if attempt == 1:
                time.sleep(20)
        if 'error' in d:
            return {'_failed': 'the server says %s' % d['error'].get('code')}
        with open(cf, 'w', encoding='utf-8') as f:
            json.dump(d, f)
        return d


II = {
    'prop': 'imageinfo', 'iiprop': 'url|size|mime|extmetadata|sha1|user', 'iiextmetadatafilter': CI.FILTER,
    'iiextmetadatalanguage': 'en', 'iiurlwidth': '500',
}


def fold(s):
    s = unicodedata.normalize('NFKD', s or '')
    return re.sub(r'[^a-z0-9]+', ' ', ''.join(c for c in s if not unicodedata.combining(c)).lower()).strip()


def plain_name(p):
    return re.sub(r'\s*\([^)]*\)\s*$', '', p['name']).strip()


def facts(pg):
    """One file's own record, from an API page with imageinfo; None for a page that is not a file with a record."""
    if pg.get('missing') or 'imageinfo' not in pg:
        return None
    ii = pg['imageinfo'][0]
    em = {k: v.get('value') for k, v in (ii.get('extmetadata') or {}).items()}
    ok, cls, note = CI.classify(em.get('License'), em.get('LicenseShortName'))
    date = CI.strip_html(em.get('DateTimeOriginal')) or ''
    return {
        'title': pg.get('title'), 'source_page': ii.get('descriptionurl'), 'preview_url': ii.get('thumburl'),
        'width': ii.get('width'), 'height': ii.get('height'), 'mime': ii.get('mime'), 'bytes': ii.get('size'),
        'uploader': ii.get('user'), 'author': CI.strip_html(em.get('Artist'))[:200], 'credit': CI.strip_html(em.get('Credit'))[:300],
        'date_stated': date[:80], 'year': CI.year_of(date), 'description': CI.strip_html(em.get('ImageDescription'))[:300],
        'licence_stated': CI.strip_html(em.get('LicenseShortName')), 'licence_code': em.get('License') or '',
        'licence_url': em.get('LicenseUrl') or '', 'usage_terms': CI.strip_html(em.get('UsageTerms')),
        'restrictions': em.get('Restrictions') or '', 'categories': em.get('Categories') or '',
        'accepted': bool(ok), 'licence': cls, 'refusal': note,
    }


def pages(d):
    return (d.get('query') or {}).get('pages') or []


# ---------------------------------------------------------------- the three steps of asking
def ask_wikipedia(ask, plist):
    """{npc id: {wikidata, lead}} from the articles, fifty a request."""
    out = {}
    for i in range(0, len(plist), 50):
        chunk = plist[i:i + 50]
        d = ask.api(WIKIPEDIA, {'action': 'query', 'titles': '|'.join(p['wiki'] for p in chunk), 'prop': 'pageprops|pageimages',
                                'ppprop': 'wikibase_item', 'piprop': 'name', 'pilicense': 'any', 'pilimit': '50', 'redirects': '1'})
        if d.get('_failed'):
            for p in chunk:
                out[p['id']] = {'failed': d['_failed']}
            continue
        q = d.get('query') or {}
        back = {}
        for n in (q.get('normalized') or []) + (q.get('redirects') or []):
            back[n['to']] = back.get(n['from'], n['from'])
        by_title = {}
        for pg in q.get('pages') or []:
            by_title[back.get(pg.get('title'), pg.get('title'))] = pg
            by_title.setdefault(pg.get('title'), pg)
        for p in chunk:
            pg = by_title.get(p['wiki'])
            if not pg or pg.get('missing'):
                out[p['id']] = {'failed': 'no article of that title'}
                continue
            out[p['id']] = {'wikidata': (pg.get('pageprops') or {}).get('wikibase_item'), 'lead': pg.get('pageimage')}
    return out


def ask_wikidata(ask, qids):
    """{Q id: {images, category, died}}, fifty a request."""
    out = {}
    qids = sorted(set(q for q in qids if q))
    for i in range(0, len(qids), 50):
        chunk = qids[i:i + 50]
        d = ask.api(WIKIDATA, {'action': 'wbgetentities', 'ids': '|'.join(chunk), 'props': 'claims|sitelinks', 'sitefilter': 'commonswiki'})
        if d.get('_failed'):
            for q in chunk:
                out[q] = {'failed': d['_failed']}
            continue
        for q, e in (d.get('entities') or {}).items():
            c = e.get('claims') or {}

            def vals(prop):
                return [x['mainsnak']['datavalue']['value'] for x in c.get(prop, []) if (x.get('mainsnak') or {}).get('datavalue')]
            cat = (vals('P373') or [None])[0]
            link = ((e.get('sitelinks') or {}).get('commonswiki') or {}).get('title') or ''
            if not cat and link.startswith('Category:'):
                cat = link[len('Category:'):]
            died = [v.get('time', '')[1:11] for v in vals('P570') if isinstance(v, dict)]
            out[q] = {'images': [v for v in vals('P18') if isinstance(v, str)], 'category': cat, 'died': died[0] if died else None}
    return out


def sub_rank(title):
    t = title.lower()
    if NOT_A_PORTRAIT.search(t):
        return -1
    y = CI.year_of(t)
    if y and 1960 <= y <= 1990:
        return 3
    return 2 if re.search(r'portrait|photograph', t) else 1


def ask_named(ask, titles):
    """The records of the pictures Wikipedia and Wikidata name, forty a request: {folded name: facts or 'failed'}."""
    out = {}
    titles = sorted(set('File:' + t.replace('_', ' ') for t in titles))
    for i in range(0, len(titles), 40):
        chunk = titles[i:i + 40]
        d = ask.api(COMMONS, dict(II, action='query', titles='|'.join(chunk)))
        if d.get('_failed'):
            for t in chunk:
                out[fold(t[len('File:'):])] = 'failed'
            continue
        norm = {n['to']: n['from'] for n in (d.get('query') or {}).get('normalized') or []}
        for pg in pages(d):
            f = facts(pg)
            if f:
                out[fold(norm.get(f['title'], f['title'])[len('File:'):])] = f
                out[fold(f['title'][len('File:'):])] = f
    return out


def ask_commons(ask, p, category, named, named_facts, search=True):
    """Every file found for one person: ({title: facts}, {title: [how it was found]}, what was searched).
    search=False leaves the text search out: it is the slow part (the search service refuses this address often)."""
    found, how, searched = {}, {}, {}

    def take(d, label):
        n = 0
        for pg in pages(d):
            f = facts(pg)
            if f:
                found.setdefault(f['title'], f)
                how.setdefault(f['title'], [])
                if label not in how[f['title']]:
                    how[f['title']].append(label)
                n += 1
        return n

    if named:
        n = 0
        for t, label in named.items():
            f = named_facts.get(fold(t))
            if f == 'failed':
                searched['named pictures'] = 'failed: could not be asked'
            elif f:
                found.setdefault(f['title'], f)
                how.setdefault(f['title'], []).append(label)
                n += 1
        searched.setdefault('named pictures', '%d of %d are on Commons' % (n, len(named)))

    if category:
        subs, cont, n, calls = [], None, 0, 0
        while calls < 3:
            q = dict(II, action='query', generator='categorymembers', gcmtitle='Category:' + category, gcmtype='file|subcat', gcmlimit='50')
            if cont:
                q.update(cont)
            d = ask.api(COMMONS, q)
            calls += 1
            if d.get('_failed'):
                searched['category'] = 'failed: ' + d['_failed']
                break
            n += take(d, 'the Commons category of the person')
            subs += [pg['title'] for pg in pages(d) if pg.get('ns') == 14]
            cont = {k: v for k, v in (d.get('continue') or {}).items() if k != 'continue'} or None
            if not cont or 'gcmcontinue' not in cont:
                cont = None
                break
        searched.setdefault('category', 'Category:%s: %d files%s' % (category, n, ', and more not read' if cont else ''))
        chosen = sorted([s for s in subs if sub_rank(s) > 0], key=lambda s: (-sub_rank(s), s))[:3]
        for s in chosen:
            d = ask.api(COMMONS, dict(II, action='query', generator='categorymembers', gcmtitle=s, gcmtype='file', gcmlimit='50'))
            searched.setdefault('sub-categories', []).append('%s: %s' % (s, ('failed: ' + d['_failed']) if d.get('_failed') else '%d files' % take(d, 'a sub-category of the person\'s Commons category')))
        if len(subs) > len(chosen):
            searched['sub-categories not read'] = sorted(set(subs) - set(chosen))[:12]
    else:
        searched['category'] = 'none linked from Wikidata'

    if not search:
        searched['search'] = 'failed: not asked'
        return found, how, searched
    name = plain_name(p)
    d = ask.api(COMMONS, dict(II, action='query', generator='search', gsrsearch='"%s" filetype:bitmap' % name, gsrnamespace='6', gsrlimit='40'))
    if d.get('_failed'):
        searched['search'] = 'failed: ' + d['_failed']
    else:
        want, n, other = fold(name), 0, 0
        for pg in pages(d):
            f = facts(pg)
            if not f:
                continue
            in_title, in_text = want in fold(f['title']), want in fold(f['description'])
            if not (in_title or in_text):
                other += 1
                continue
            found.setdefault(f['title'], f)
            how.setdefault(f['title'], []).append('a search for the name (the name is in the %s)' % ('title' if in_title else 'description only'))
            n += 1
        searched['search'] = '"%s": %d files that carry the name%s' % (name, n, ', %d that do not' % other if other else '')
    return found, how, searched


# ---------------------------------------------------------------- reading a file's page text
def page_marks(text):
    """The marks on a file page that bear on its licence basis and on cropping: templates and the stated fields."""
    names = [re.sub(r'\s+', ' ', m.strip()) for m in re.findall(r'\{\{\s*([^|{}\n<]+)', text or '')]
    keep = []
    for n in names:
        low = n.lower()
        if re.match(r'(pd|cc|cc0|attribution|gfdl|ogl|lac|banq|anefo|nationaal archief|flickr|personality|extracted|image extracted|crop|cropped|retouched|derived|derivative|licen[cs]e|self|own|permission|otrs|vrt|no known|copyright|bild-pd|licensereview|flickrreview|trimming|remove border|custom license)', low) and n not in keep:
            keep.append(n[:60])

    def field(name):
        m = re.search(r'\|[ \t]*' + name + r'[ \t]*=[ \t]*(.*?)(?=\n[ \t]*\||\n[ \t]*\}\})', text or '', re.I | re.S)
        if not m:
            return ''
        v = re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]', r'\1', m.group(1))
        v = re.sub(r'\[(https?://\S+)\s*([^\]]*)\]', r'\2 (\1)', v)
        return re.sub(r'\s+', ' ', CI.strip_html(v)).strip()[:400]
    parent = None
    m = re.search(r'\{\{\s*(?:extracted from|derived from|cropped from|crop of)\s*\|\s*(?:1\s*=\s*)?(?:File:)?([^|}\n]+)', text or '', re.I)
    if m:
        parent = m.group(1).strip()
    else:
        m = re.search(r'\|[ \t]*source[ \t]*=[^\n]*?\[\[:?(?:File|Image):([^|\]]+)', text or '', re.I)
        if m:
            parent = m.group(1).strip()
    return {'templates': keep, 'source_stated': field('source'), 'permission_stated': field('permission'), 'author_stated': field('author'),
            'personality_rights_notice': any(n.lower().startswith('personality') for n in names), 'extracted_from': parent}


def ask_pages(ask, titles):
    """{title: marks}. What was read is kept by title in pagemarks.json, so a different set of people asks only for the new."""
    kept_path = os.path.join(ask.cache, 'pagemarks.json')
    kept = {}
    if os.path.exists(kept_path):
        with open(kept_path, encoding='utf-8') as f:
            kept = json.load(f)
    out = {t: kept[t] for t in set(titles) if t in kept}
    titles = sorted(set(titles) - set(out))
    for i in range(0, len(titles), 50):
        d = ask.api(COMMONS, {'action': 'query', 'prop': 'revisions', 'rvprop': 'content', 'rvslots': 'main', 'titles': '|'.join(titles[i:i + 50])})
        if d.get('_failed'):
            continue
        for pg in pages(d):
            try:
                out[pg['title']] = page_marks(pg['revisions'][0]['slots']['main']['content'])
            except (KeyError, IndexError):
                pass
    if set(out) - set(kept):
        write_json(kept_path, {**kept, **out})
    return out


# ---------------------------------------------------------------- judging what was found (and saying what is a guess)
def basis(f, marks):
    """The licence basis in the source's own words, its kind, and whether it is to be checked. Nothing is judged from memory."""
    t = ' '.join(marks.get('templates') or []).lower()
    words = ' '.join([f.get('author') or '', f.get('credit') or '', marks.get('source_stated') or '', marks.get('permission_stated') or '', marks.get('author_stated') or ''])
    stated = {'licence': f.get('licence_stated'), 'usage_terms': f.get('usage_terms'), 'templates': marks.get('templates') or [],
              'permission': marks.get('permission_stated') or '', 'source': marks.get('source_stated') or '', 'credit': f.get('credit') or ''}
    kind, check = 'a licence granted by the named author', AS_STATED
    if not marks:
        kind, check = 'the page text was not read', TO_CHECK
    elif 'crown' in t or re.search(r'crown copyright', words, re.I):
        kind, check = 'Canadian Crown copyright', TO_CHECK
    elif 'pd-canada' in t or 'pd-ca' in t:
        kind, check = 'the Canadian term of protection', TO_CHECK
    elif re.search(r'pd-us(?!gov)|pd-1996|pd-urw|pd-pre1978', t):
        kind, check = 'status in the United States only', TO_CHECK
    elif 'pd-usgov' in t or re.search(r'pd-us(a|n|af|army|dod|state|whitehouse|congress|marines|navy|nara)', t):
        kind, check = 'a work of the United States government', TO_CHECK
    elif ARCHIVE.search(words) or re.search(r'\blac\b|banq|anefo|nationaal archief|flickr-no known|no known', t):
        kind, check = "an archive's or a collection's terms", TO_CHECK
    elif GOVERNMENT.search(words) or 'ogl' in t:
        kind, check = "a government body's terms", TO_CHECK
    elif f.get('licence') == 'public domain':
        kind, check = ('a release by the author' if re.search(r'pd-(self|user|author|release)', t) else 'public domain, reason as the page gives it'), (AS_STATED if re.search(r'pd-(self|user)', t) else TO_CHECK)
    elif f.get('licence') == 'CC0':
        kind = 'a CC0 dedication'
    if check == AS_STATED and re.search(r'flickr', t + ' ' + words, re.I):
        kind = 'a licence at the source (Flickr), as reviewed on Commons'
    return {'kind': kind, 'check': check, 'stated': stated}


def group_guess(f, marks):
    """Whether the file is a crop, and of what. A guess from titles and marks: only a person looking can say."""
    title = re.sub(r'^File:|\.[A-Za-z]+$', '', f['title'])
    parent = (marks or {}).get('extracted_from')
    cropped = bool(parent) or bool(CROPPED.search(title))
    bare = CROPPED.sub('', title)
    several = bool(SEVERAL.search(bare)) or bool(parent and SEVERAL.search(parent))
    if cropped and several:
        g = 'a crop of a picture of several people (by its title or source)'
    elif cropped:
        g = 'a crop; what it was cut from is not stated as a group'
    elif several:
        g = 'not marked as a crop; the title names more than one person or an occasion'
    else:
        g = 'no sign of a crop or a group'
    return {'guess': g, 'cropped': cropped, 'several_named': several, 'cut_from': parent}


PLAIN_WORDS = set('portrait photograph photo cropped crop edited retouched headshot official prime minister premier speaker senator governor general '
                  'the hon honourable honorable right mp m p mla pc of canada canadian politician in at by and circa c ca jpg'.split())


def title_names(title, p):
    """Does the file title name this person? The first name and the surname, or the surname with nothing but plain words
    and numbers. A file in someone's category is often of a building, a spouse or a colleague."""
    bare = re.sub(r'^File:|\.[A-Za-z]+$', '', title)
    ways = [fold(bare).split(), fold(re.sub(r'(?<=[a-z])(?=[A-Z])', ' ', bare)).split()]      # "Flora MacDonald", "JoeClark"
    for n in {plain_name(p), re.sub(r'\s*\([^)]*\)\s*$', '', p['wiki']).strip()}:
        parts = [w for w in fold(n).split() if w not in ('sr', 'jr')]
        for words in ways:
            if len(parts) < 2 or parts[-1] not in words:
                continue
            if parts[0] in words or all(w in PLAIN_WORDS or w == parts[-1] or re.search(r'\d', w) for w in words):
                return True
    return False


def identity(how, named_in_title=True):
    labels = ' | '.join(how)
    if 'Wikipedia' in labels or 'Wikidata' in labels:
        return 'named as this person by Wikipedia or Wikidata'
    if 'category' in labels and named_in_title:
        return "in the person's Commons category, and named in the file title"
    if 'category' in labels:
        return "in the person's Commons category, but the file title does not name them: to be confirmed by a person"
    if 'title' in labels:
        return 'name match only (the name is in the file title): to be confirmed by a person'
    return 'name match only (the name is in the description): to be confirmed by a person'


def left_out(f):
    """Why a file cannot be "best", or None."""
    words = ' '.join([f.get('author') or '', f.get('credit') or '', f.get('description') or ''])
    if not re.match(r'image/(jpeg|png|gif|webp|tiff)$', f.get('mime') or ''):
        return 'not a photograph file (%s)' % f.get('mime')
    if NOT_A_PORTRAIT.search(f['title']):
        return 'not a portrait by its title'
    if not f.get('accepted'):
        return 'licence not accepted: %s' % (f.get('refusal') or f.get('licence_stated') or 'none stated')
    if WIRE.search(words):
        return 'a wire-service photograph (left out by decision)'
    if min(f.get('width') or 0, f.get('height') or 0) < MIN_SHORT_SIDE:
        return 'very small (%sx%s)' % (f.get('width'), f.get('height'))
    return None


def score(f, how, died_year, p):
    ident = identity(how, title_names(f['title'], p))
    s = 40 if ident.startswith('named') else 30 if ident.endswith('in the file title') else 10 if ident.startswith('in the') else 8 if 'title' in ident else 0
    y = f.get('year')
    if y and died_year and y > died_year:
        y = None          # a date after the person's death is the date of a scan or an upload
    if y and PERIOD[0] <= y <= PERIOD[1]:
        s += 20 - abs(y - 1979)
    elif y and 1950 <= y <= 1995:
        s += 8
    elif y:
        s += 2
    s += min(min(f.get('width') or 0, f.get('height') or 0), 1500) / 250.0
    title = re.sub(r'^File:|\.[A-Za-z]+$', '', f['title'])
    if SEVERAL.search(CROPPED.sub('', title)) and not CROPPED.search(title):
        s -= 15
    elif title.count(',') >= 2 and not CROPPED.search(title):
        s -= 15           # a list of names
    return round(s, 2)


def brief(f, how, marks, died_year, p):
    y = f.get('year')
    note = None
    if y and died_year and y > died_year:
        note = 'the stated date is after the person died: it is the date of a scan or an upload, not of the photograph'
    return {
        'title': f['title'], 'source_page': f['source_page'], 'author': f['author'] or 'not stated', 'credit': f['credit'],
        'date_stated': f['date_stated'] or 'not stated', 'year': None if note else y, **({'date_note': note} if note else {}),
        'in_period': bool(y and not note and PERIOD[0] <= y <= PERIOD[1]),
        'licence_stated': f['licence_stated'], 'licence': f['licence'], 'licence_url': f['licence_url'], 'usage_terms': f['usage_terms'],
        'size': '%sx%s' % (f['width'], f['height']), 'width': f['width'], 'height': f['height'], 'mime': f['mime'],
        'found_by': how, 'identity': identity(how, title_names(f['title'], p)), 'group': group_guess(f, marks), 'basis': basis(f, marks),
        'personality_rights_notice': bool((marks or {}).get('personality_rights_notice')) or 'personality' in (f.get('restrictions') or '').lower(),
        'preview_url': f.get('preview_url'),
    }


def year_of_death(p):
    m = re.match(r'(\d{4})', str(p.get('died') or ''))
    return int(m.group(1)) if m else None


def judge(p, found, how, marks_by_title):
    dy = year_of_death(p)
    usable, out = [], []
    for t, f in found.items():
        why = left_out(f)
        if why:
            out.append({'title': t, 'reason': why, 'licence_stated': f.get('licence_stated'), 'size': '%sx%s' % (f.get('width'), f.get('height')), 'year': f.get('year'), 'source_page': f.get('source_page')})
        else:
            usable.append((score(f, how[t], dy, p), t))
    # whatever is tied to the person comes before whatever a person must still confirm
    usable.sort(key=lambda x: (identity(how[x[1]], title_names(x[1], p)).endswith('to be confirmed by a person'), -x[0], x[1]))
    return usable, out


def entry(p, wp, wd, found, how, searched, marks_by_title, review):
    living_basis = "the game's own record (data/people-1979.json, read from Wikipedia in December 2026)"
    if p['living'] is None and (wd or {}).get('died'):       # the game's record is silent and Wikidata gives a date
        p = dict(p, living=False, died=p.get('died') or wd['died'])
        living_basis = 'a date of death on Wikidata'
    dy = year_of_death(p)
    usable, out = judge(p, found, how, marks_by_title)
    briefs = [brief(found[t], how[t], marks_by_title.get(t) or {}, dy, p) for _, t in usable[:5]]
    confirmed = [b for b in briefs if not b['identity'].endswith('to be confirmed by a person')]
    best = confirmed[0] if confirmed else None
    own = [o for o in out if not identity(how[o['title']]).startswith('name match')]      # the person's, not a namesake's
    failed = [k for k, v in searched.items() if (isinstance(v, str) and v.startswith('failed')) or (isinstance(v, list) and any(': failed' in x for x in v))]
    if best:
        result = 'found'
    elif any(not b['identity'].startswith('name match only (the name is in the description)') for b in briefs):
        result = 'a candidate only: to be confirmed by a person'
    elif any('wire-service' in o['reason'] or 'very small' in o['reason'] for o in own):
        result = 'none usable: found only wire-service or very small files, which are left out'
    elif any(o['reason'].startswith('licence not accepted') for o in own):
        result = 'none found under an accepted licence'
    else:
        result = 'none found'
    if result.startswith('none') and briefs:
        result += ' (the name is in the description of other pictures)'
    if failed and not best:
        result += ' (incomplete: %s could not be asked)' % ', '.join(failed)
    by_lic = {}
    for _, t in usable:
        by_lic[found[t]['licence']] = by_lic.get(found[t]['licence'], 0) + 1
    e = {
        'id': p['id'], 'name': p['name'], 'wiki': p['wiki'], 'rank': p['rank'], 'why': p['why'], 'office': p['office'], 'party': p.get('party'),
        'living': p['living'], 'born': p.get('born'), 'died': p.get('died'),
        'living_basis': living_basis,
        'wikidata': wp.get('wikidata'), 'wikidata_date_of_death': (wd or {}).get('died'),
        'commons_category': (wd or {}).get('category'), 'searched': searched,
        'counts': {'files_seen': len(found), 'usable_as_stated': len(usable), 'usable_by_licence': by_lic,
                   'usable_in_period': sum(1 for _, t in usable if found[t].get('year') and PERIOD[0] <= found[t]['year'] <= PERIOD[1] and not (dy and found[t]['year'] > dy)),
                   'left_out': len(out)},
        'result': result, 'asked_in_full': not failed, 'best': best,
        'alternates': [b for b in briefs if b is not best][:4],
        'left_out': sorted(out, key=lambda o: o['title'])[:12],
    }
    if p['living'] is None:
        e['living_note'] = "the game's record gives no date of death and no statement: to be checked"
    if review.get(p['id']):
        e['seen'] = review[p['id']]
    return e


# ---------------------------------------------------------------- the credit record (no image) for the repository
def item_record(e, today):
    """The record assets/people/items/<npc id>.json: the credit of the best photograph, in the form of every other
    record (tools/credits/lib.mjs). It names the files the importer would write; none of them is in the repository."""
    b = e['best']
    if not b or b['licence'] not in ACCEPTED:
        return None
    rec = {
        'id': e['id'], 'kind': 'person', 'person': e['name'], 'how': 'archival',
        'title': re.sub(r'^File:', '', b['title']),
        'author': b['author'], 'source': b['source_page'], 'date': b['date_stated'],
        'licence': b['licence'], 'licence_name': b['licence_stated'], 'licence_url': b['licence_url'],
        'licence_of_our_file': b['licence_stated'],
        'changes': 'None yet: no file of this photograph is in the repository. If it is ever placed: cut to 4:5 about the head, made monochrome with one tone curve, resized; no retouching.',
        'files': ['%s-512.avif' % e['id'], '%s-256.avif' % e['id']],
        'placed': False,
        'size_of_source': b['size'], 'year': b['year'], 'in_period': b['in_period'],
        'living': e['living'], 'identity': b['identity'],
        'group': b['group']['guess'], 'cut_from': b['group']['cut_from'],
        'basis': b['basis']['kind'], 'basis_check': b['basis']['check'], 'basis_stated': b['basis']['stated'],
        'personality_rights_notice': b['personality_rights_notice'],
        'census': today,
    }
    if e.get('seen'):
        rec['seen'] = e['seen']
    return rec


def write_json(path, value):
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(value, f, ensure_ascii=False, indent=2)
        f.write('\n')
    os.replace(tmp, path)


def summary(entries):
    c = {'people': len(entries), 'found': 0, 'candidate_only': 0, 'none': 0, 'incomplete': 0, 'asked_in_full': 0,
         'best_by_licence': {}, 'best_by_date': {'1968 to 1985': 0, 'before 1968': 0, 'after 1985': 0, 'not stated': 0},
         'best_basis_to_be_checked': 0, 'best_share_alike': 0, 'best_crop_of_several': 0, 'best_any_crop': 0, 'best_personality_notice': 0,
         'living': {'living': 0, 'dead': 0, 'not known': 0}, 'found_living': 0, 'found_dead': 0}
    for e in entries:
        lv = 'living' if e['living'] is True else 'dead' if e['living'] is False else 'not known'
        c['living'][lv] += 1
        if 'incomplete' in e['result']:
            c['incomplete'] += 1
        c['asked_in_full'] += bool(e.get('asked_in_full'))
        b = e.get('best')
        if not b:
            c['candidate_only' if e['result'].startswith('a candidate') else 'none'] += 1
            continue
        c['found'] += 1
        c['found_living' if e['living'] is True else 'found_dead'] += 1
        c['best_by_licence'][b['licence']] = c['best_by_licence'].get(b['licence'], 0) + 1
        y = b.get('year')
        c['best_by_date']['not stated' if not y else '1968 to 1985' if PERIOD[0] <= y <= PERIOD[1] else 'before 1968' if y < PERIOD[0] else 'after 1985'] += 1
        c['best_basis_to_be_checked'] += b['basis']['check'] == TO_CHECK
        c['best_share_alike'] += b['licence'] == 'CC BY-SA'
        c['best_crop_of_several'] += b['group']['cropped'] and b['group']['several_named']
        c['best_any_crop'] += b['group']['cropped']
        c['best_personality_notice'] += b['personality_rights_notice']
    return c


def fetch_previews(ask, entries, out_dir):
    """Wikimedia's own 500 px copy of each best (or name-only) picture, for a person to look at. Outside the repository."""
    d = os.path.join(out_dir, 'previews')
    os.makedirs(d, exist_ok=True)
    n = 0
    for e in entries:
        b = e.get('best') or (e['alternates'][0] if e.get('alternates') else None)
        if not b or not b.get('preview_url'):
            continue
        ext = '.png' if b['preview_url'].lower().endswith('.png') else '.jpg'
        dest = os.path.join(d, e['id'] + ext)
        if os.path.exists(dest) or ask.offline:
            continue
        try:
            data = CI.get(b['preview_url'], timeout=120, retries=4)
        except Exception as ex:  # noqa: BLE001
            sys.stderr.write('  preview of %s not fetched: %s\n' % (e['id'], str(ex)[:80]))
            continue
        with open(dest, 'wb') as f:
            f.write(data)
        n += 1
    return n


def self_test():
    bad = 0

    def check(ok, what):
        nonlocal bad
        if not ok:
            bad += 1
            print('FAIL ' + what)
    ps = people()
    check(len(ps) > 300 and len({p['id'] for p in ps}) == len(ps), 'every real person once')
    check(all(p['id'].startswith('npc_') and p['wiki'] for p in ps), 'npc ids with articles')
    check(ps[0]['why'].endswith('tier S') and [p['rank'] for p in ps[:3]] == [1, 2, 3], 'the core cast first')
    f = {'title': 'File:A Person 1979 (cropped).jpg', 'mime': 'image/jpeg', 'accepted': True, 'licence': 'public domain', 'licence_stated': 'Public domain',
         'width': 900, 'height': 1200, 'author': 'Someone', 'credit': 'Library and Archives Canada', 'description': '', 'year': 1979, 'usage_terms': 'Public domain', 'restrictions': ''}
    check(left_out(f) is None, 'a plain portrait is kept')
    check('wire-service' in left_out(dict(f, credit='UPI photo')), 'a wire photograph is left out')
    check('very small' in left_out(dict(f, width=436, height=581)), 'a very small file is left out')
    check(left_out(dict(f, accepted=False, refusal='x')).startswith('licence not accepted'), 'an unaccepted licence is left out')
    check('not a portrait' in left_out(dict(f, title='File:A Person signature.jpg')), 'a signature is not a portrait')
    m = page_marks('{{Information\n|source=[[:File:A Person and Another at a conference.jpg]]\n|permission=Crown copyright expired\n|author=X\n}}\n{{PD-Canada-Crown}}{{Personality rights}}{{Extracted from|A Person and Another at a conference.jpg}}')
    check(m['personality_rights_notice'] and m['extracted_from'].startswith('A Person and Another'), 'page marks are read')
    b = basis(f, m)
    check(b['kind'] == 'Canadian Crown copyright' and b['check'] == TO_CHECK, 'a Crown basis is to be checked')
    check(basis(dict(f, credit='Own work', licence='CC BY-SA'), page_marks('{{self|cc-by-sa-4.0}}'))['check'] == AS_STATED, "an author's own licence is as stated")
    check(basis(f, page_marks('{{PD-US-1978-89}}'))['kind'] == 'status in the United States only', 'a United States basis is named')
    check(group_guess(f, m)['guess'].startswith('a crop of a picture of several'), 'a crop of a group is guessed from its source')
    check(identity(['the Commons category of the person']).endswith('in the file title'), 'identity by category')
    who = {'name': 'René Lévesque', 'wiki': 'René Lévesque'}
    check(title_names('File:Rene Levesque 1977.jpg', who) and title_names('File:Lévesque portrait 1977 (cropped).jpg', who) and title_names('File:ReneLevesque.jpg', who), 'a title that names the person')
    check(not title_names('File:Corinne Coté-Lévesque - 1980.jpg', who) and not title_names('File:Mulroney 1983.jpg', who), "a relative's or a colleague's picture is not the person's")
    check(identity(['the Commons category of the person'], False).endswith('to be confirmed by a person'), 'the category alone is not enough')
    check('not a portrait' in left_out(dict(f, title='File:Peter Example Centre 1.jpg')), 'a building named for a person is not a portrait')
    check(identity(['a search for the name (the name is in the title)']).startswith('name match only'), 'identity by name only')
    check(fold('René Lévesque') == 'rene levesque', 'names are compared without accents')
    check(title_names('File:1994-03-23 Flora MacDonald-001.jpg', {'name': 'Flora MacDonald', 'wiki': 'Flora MacDonald (politician)'}), 'a name with a capital inside it')
    f = dict(f, title='File:%s 1979 (cropped).jpg' % plain_name(ps[0]))
    e = entry(dict(ps[0]), {'wikidata': 'Q1'}, {'category': 'X', 'died': None}, {f['title']: dict(f, source_page='https://commons.wikimedia.org/wiki/File:A', date_stated='1979', licence_url='', preview_url='')},
              {f['title']: ['the Commons category of the person']}, {'category': 'ok'}, {f['title']: m}, {})
    r = item_record(e, '2026-12-28')
    check(e['result'] == 'found' and r and r['basis_check'] == TO_CHECK and r['placed'] is False and r['id'] == ps[0]['id'], 'an entry gives a record')
    check(all(not re.search(r'\.(jpe?g|png|webp)$', x) for x in r['files']), 'a record names no source image')
    print('self-test: %d wrong' % bad)
    return 1 if bad else 0


def main(argv=None):
    ap = argparse.ArgumentParser(description='Census of open photographs of the real people in the game. Records only.')
    ap.add_argument('out', nargs='?')
    ap.add_argument('--count', type=int, default=120)
    ap.add_argument('--start', type=int, default=0)
    ap.add_argument('--only')
    ap.add_argument('--offline', action='store_true')
    ap.add_argument('--no-search', action='store_true')
    ap.add_argument('--items')
    ap.add_argument('--previews', action='store_true')
    ap.add_argument('--review')
    ap.add_argument('--list', action='store_true')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args(argv)
    if a.self_test:
        return self_test()
    everyone = people()
    plist = everyone[a.start:a.start + a.count]
    if a.only:
        want = set(a.only.split(','))
        plist = [p for p in everyone if p['id'] in want]
    if a.list:
        for p in plist:
            print('%3d  %-34s %-38s %s' % (p['rank'], p['id'], p['wiki'][:38], p['why']))
        return 0
    if not a.out:
        ap.error('give the output directory (outside the repository)')
    out_dir = os.path.abspath(a.out)
    if os.path.commonpath([out_dir, os.path.dirname(ALLPOL)]) == os.path.dirname(ALLPOL):
        ap.error('the census is kept outside the repository')
    os.makedirs(out_dir, exist_ok=True)
    review = {}
    if a.review and os.path.exists(a.review):
        with open(a.review, encoding='utf-8') as f:
            review = json.load(f)
    ask = Asker(out_dir, a.offline)
    census_path = os.path.join(out_dir, 'census.json')
    old = {}
    if os.path.exists(census_path):
        with open(census_path, encoding='utf-8') as f:
            old = {e['id']: e for e in json.load(f).get('people', [])}

    wp = ask_wikipedia(ask, plist)
    wd = ask_wikidata(ask, [wp[p['id']].get('wikidata') for p in plist])
    raw, names = {}, {}
    for p in plist:
        w = wp[p['id']]
        d = wd.get(w.get('wikidata')) or {}
        named = {}
        if w.get('lead'):
            named[w['lead']] = 'the lead picture of the Wikipedia article'
        for t in d.get('images') or []:
            named.setdefault(t.replace(' ', '_'), 'the picture on Wikidata')
        names[p['id']] = named
    named_facts = ask_named(ask, [t for n in names.values() for t in n])

    def leading(found, how, p):
        return [t for _, t in judge(p, found, how, {})[0][:3]]

    if not ask.offline:       # everyone's category and leading page texts first, so that a run stopped early says the most
        first = []
        for i, p in enumerate(plist):
            d = wd.get(wp[p['id']].get('wikidata')) or {}
            found, how, _ = ask_commons(ask, p, d.get('category'), names[p['id']], named_facts, search=False)
            first += leading(found, how, p)
            sys.stderr.write('categories %3d/%d %-30s %3d files  (%d requests so far)\n' % (i + 1, len(plist), p['id'], len(found), ask.asked))
        ask_pages(ask, first)
    for i, p in enumerate(plist):
        w = wp[p['id']]
        d = wd.get(w.get('wikidata')) or {}
        found, how, searched = ask_commons(ask, p, d.get('category'), names[p['id']], named_facts, search=not a.no_search)
        if w.get('failed'):
            searched['wikipedia'] = 'failed: ' + w['failed']
        if d.get('failed') or w.get('failed'):
            searched['wikidata'] = 'failed: ' + (d.get('failed') or 'no item known')
            searched.pop('category', None)      # whether there is a category is not known
        raw[p['id']] = (w, d, found, how, searched)
        sys.stderr.write('%3d/%d %-30s %3d files  (%d requests so far)\n' % (i + 1, len(plist), p['id'], len(found), ask.asked))

    lead_titles = []
    for p in plist:
        w, d, found, how, searched = raw[p['id']]
        lead_titles += leading(found, how, p)
    marks = ask_pages(ask, lead_titles)

    entries = []
    for p in plist:
        w, d, found, how, searched = raw[p['id']]
        entries.append(entry(p, w, d, found, how, searched, marks, review))
    done = {e['id'] for e in entries}
    merged = sorted(entries + [e for i, e in old.items() if i not in done], key=lambda e: e['rank'])
    today = time.strftime('%Y-%m-%d', time.gmtime())
    write_json(census_path, {
        'v': 1, 'made': today, 'tool': 'allpol/tools/art/people_census.py',
        'about': 'Open photographs of the real people in the game, as Wikimedia Commons records them. Records only. A licence is as the source states it; "basis to be checked" marks every basis that rests on Crown copyright, a term of protection, a government or an archive. "none found" means none by these methods.',
        'left_out_by_decision': 'wire-service photographs; files whose shorter side is under %d px' % MIN_SHORT_SIDE,
        'counts': summary(merged), 'people': merged,
    })
    print(json.dumps(summary(merged), indent=1))
    if a.items:
        os.makedirs(a.items, exist_ok=True)
        keep = set()
        for e in merged:
            rec = item_record(e, today)
            if rec:
                write_json(os.path.join(a.items, e['id'] + '.json'), rec)
                keep.add(e['id'] + '.json')
        for f in os.listdir(a.items):
            if f.endswith('.json') and f not in keep:
                os.remove(os.path.join(a.items, f))
        print('records written: %d (no image)' % len(keep))
    if a.previews:
        print('previews fetched: %d' % fetch_previews(ask, merged, out_dir))
    print('requests made: %d' % ask.asked)
    return 0


if __name__ == '__main__':
    sys.exit(main())
