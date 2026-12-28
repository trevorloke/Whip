#!/usr/bin/env python3
"""Writes design/realism/listen-effects.html from the records: every effect with its player, what it is, whether it is
a recording or was made here, and three answers for the owner. Run it after build.py."""
import os, json, html, re
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.normpath(os.path.join(here, '..', '..', '..'))
R = {}
for f in sorted(os.listdir(os.path.join(root, 'assets/audio/items'))):
    r = json.load(open(os.path.join(root, 'assets/audio/items', f), encoding='utf-8'))
    if r['kind'] == 'sfx': R[r['id']] = r
GROUPS = [
    ('The sounds of people', 'All recordings. Please listen for one thing above all: can you make out any words? If you can, say so and it goes.', 'applause-hall crowd-cheer crowd-groan murmur-approve murmur-shame desk-thump room-chamber room-hall footsteps-corridor'),
    ('Paper and pencil', 'Heard under your hand all day, so they must never tire you.', 'key-press paper-slide paper-settle page-turn pencil-tick pencil-rub rubber-stamp denied newspaper-thump'),
    ('The machines', '', 'telephone-ring handset-lift handset-down typewriter-key typewriter-return teletype-loop teletype-bells tv-switch-on tv-switch-off room-tube top-of-the-hour room-newsroom'),
    ('The House, the oath and the count', 'The bells ring until the first member is counted, and then stop at once.', 'division-bell-loop count-tick flap-board pen-scratch camera-shutters bell-toll'),
    ('Out of doors', '', 'room-hill-outdoor room-north'),
    ('The office', 'The room itself, played very low under everything else.', 'room-office-day room-office-night bed-clock bed-radiator bed-street rain-on-glass lamp-switch file-drawer hired-handshake-chair'),
]
new = [r for r in R.values() if not (r.get('heard') or {}).get('by')]
if new:
    HONEST = (f'{len(new)} of these are new, and nobody has listened to them yet. ' if len(new) < len(R) else 'Nobody has listened to these yet. ') + 'They were checked by measurement only. In the game each new one plays more quietly than here until you have said yes to it.'
    LEVEL = 'Here they are at the level they will have once you approve them. Set your own volume first with the applause, then leave it alone.'
else:
    HONEST = 'You have listened to every one of these and kept them all.'
    LEVEL = 'In the game they play at the level that you hear on this page. If one of them bothers you there, say which.'
listed = [i for g in GROUPS for i in g[2].split()]
assert sorted(listed) == sorted(R), set(listed) ^ set(R)
style = '<style>\n' + open(os.path.join(here, 'page.css'), encoding='utf-8').read() + '</style>'
e = html.escape
MADE = {'recorded': 'A real recording.', 'synthesised': 'Made by computer.', 'recorded and synthesised': 'A real recording with a part made by computer.'}
out = []
for title, lead, ids in GROUPS:
    out.append(f'  <section class="style" data-style="{e(title)}"><h2>{e(title)}</h2>' + (f'<p>{e(lead)}</p>' if lead else ''))
    for i in ids.split():
        r = R[i]; n = len(r['files'])
        out.append(f'    <article class="piece" data-id="{i}" data-title="{e(r["title"])}"><h3>{e(r["title"])}</h3><p>Heard when: {e(r["moment"])}.</p><p class="how">{MADE[r["made_by"]]} {e(r["what"])}</p>'
                   + ''.join(f'<audio controls preload="none" src="../../assets/audio/{f}" aria-label="{e(r["title"])}{f", take {k + 1} of {n}" if n > 1 else ""}"></audio>' for k, f in enumerate(r['files']))
                   + f'<fieldset class="choices"><legend class="vh">{e(r["title"])}</legend>' + ''.join(f'<label class="choice"><input type="radio" name="{i}" value="{v}"><span>{v}</span></label>' for v in ('Keep', 'Change', 'Leave out')) + '</fieldset></article>')
    out.append('  </section>')
src = {}
for r in R.values():
    for p in ([r] if r['made_by'] == 'recorded' else []) + r.get('includes', []): src.setdefault((p['author'], p['licence_name'], p.get('licence_url')), set()).add((p['source'], p.get('source_title') or p.get('title')))
cred = ''.join(f'<p>{e(a)}. {f"<a href={chr(34)}{u}{chr(34)}>{l}</a>" if u else l}. ' + ', '.join(f'<a href="{s}">{e(t)}</a>' for s, t in sorted(v)) + '.</p>' for (a, l, u), v in sorted(src.items(), key=str))
page = f'''<!doctype html>
<html lang="en-CA">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>AllPol: the sound effects to hear</title>
{style}
</head>
<body>
<main>
  <h1>The sound effects to hear</h1>
  <p class="lede">{len(R)} sounds: the desk, the machines, the crowds and the rooms.</p>
  <p class="honest">{HONEST}</p>
  <p>{LEVEL}</p>
{chr(10).join(out)}
  <section class="style"><h2>Your answers</h2>
    <div class="piece"><label class="q" for="note">Anything else? Which one is wrong, and how?</label><textarea id="note"></textarea></div>
    <label class="small" for="out">Copy this and paste it into our conversation.</label><textarea id="out" readonly></textarea>
    <div class="row"><button type="button" id="copy">Copy my answers</button><span class="typed status" id="copied" role="status"></span></div>
  </section>
  <section class="style credits"><h2>Where the recordings come from</h2>{cred}</section>
</main>
<script>
(() => {{
  const players = [...document.querySelectorAll('audio')];
  for (const a of players) a.addEventListener('play', () => {{ for (const b of players) if (b !== a) b.pause(); }});
  const out = document.getElementById('out'), note = document.getElementById('note'), say = document.getElementById('copied');
  function write() {{
    let t = 'AllPol sound effects\\n';
    for (const s of document.querySelectorAll('section[data-style]')) {{
      const lines = [...s.querySelectorAll('article')].map((p) => {{ const r = p.querySelector('input:checked'); return r ? '  ' + p.dataset.title + ' (' + p.dataset.id + '): ' + r.value : ''; }}).filter(Boolean);
      t += '\\n' + s.dataset.style + '\\n' + (lines.length ? lines.join('\\n') : '  (no answer)') + '\\n';
    }}
    if (note.value.trim()) t += '\\nNote: ' + note.value.trim() + '\\n';
    out.value = t;
  }}
  document.addEventListener('input', write); write();
  document.getElementById('copy').addEventListener('click', async () => {{
    write();
    try {{ await navigator.clipboard.writeText(out.value); say.textContent = 'Copied.'; }}
    catch (err) {{ out.focus(); out.select(); let ok = false; try {{ ok = document.execCommand('copy'); }} catch (e2) {{ ok = false; }} say.textContent = ok ? 'Copied.' : 'Selected above: copy it by hand.'; }}
  }});
}})();
</script>
</body>
</html>
'''
open(os.path.join(root, 'design/realism/listen-effects.html'), 'w', encoding='utf-8').write(page); print(f'wrote design/realism/listen-effects.html: {len(R)} effects')
