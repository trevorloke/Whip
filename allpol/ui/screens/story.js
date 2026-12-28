// The life on the Career page (owner, 7 Dec: the biography is written from the selections and the player can change
// it): the biography with its editor, the timeline, the record's effects explained in plain words ("Why Brandon
// listens to you"), the people who came with the record, and "Add to your story": an office held and only now
// told, a date or a place put right, or a question the quick start left open.
import { S, g, st, W, art, esc, toast } from '../core.js';
import { playerAsChoices } from '../../engine/backstory.js';
import { homeBase } from '../bridge.js';
import { OFFICES, OFFICE_GROUPS } from '../../engine/rules/offices.js';
import { newEntry, checkRecord, applyFix, normalizeEntry, titleOf } from '../../engine/record.js';
import { TEMPERS, FLAWS, tradeCards, wantCards } from '../../engine/life.js';
import { BIO_MAX } from '../../engine/biography.js';
import { entryView, setBlank } from '../kit/officeform.js';

const SV0 = () => ({ edit: false, blank: null, draft: null, amend: null, adding: false, q: null, trade: null, temper: [], flaw: null, note: null, tab: 'life' });
const sv = SV0();
/** Back to nothing open, nothing drafted (a new or loaded character). */
export function resetStory() { Object.assign(sv, SV0()); }
const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
/** The player's choices with the draft office beside the record (so the same checks and suggestions apply). */
function withDraft() {
  const p = st().player;
  const c = playerAsChoices(p);
  c.life = { ...(c.life || {}), born: p.born };
  c.record = [...(p.record || []).filter((e) => e.id !== sv.amend), ...(sv.draft ? [sv.draft] : [])];
  return c;
}
/** Checks for the draft only; a fix may move the office, never the player's birth (that is settled). */
function draftCheck(c) {
  const chk = checkRecord(W(), c);
  return { issues: chk.issues.filter((i) => i.entry === sv.draft?.id).map((i) => ({ ...i, fixes: i.fixes.filter((f) => !f.set.born && f.entry === sv.draft.id) })) };
}

export function storyPanels() {
  const s = st(), p = s.player;
  let v;
  try { v = g().backstory(); } catch { return p.bio ? `<div class="ui-panel"><h2>Biography</h2><p>${esc(p.bio)}</p></div>` : ''; }
  const paras = v.paras.length ? v.paras : [{ key: 'x', text: v.bio }];
  const bio = sv.edit
    ? `<label class="ui-field"><span>Your biography</span><textarea class="k-lines ui-bio-edit" rows="14" maxlength="${BIO_MAX}" data-story-bio>${esc(v.bio)}</textarea></label><div class="ui-tray-acts"><button type="button" class="ui-btn ui-btn--gold" data-action="story-save">Save</button><button type="button" class="ui-btn" data-action="story-edit">Cancel</button>${v.paras.some((x) => x.mine) ? '<button type="button" class="ui-btn" data-action="story-rewrite">Rewrite it all from my answers</button>' : ''}</div><p class="ui-help">Separate paragraphs with a blank line. What you change is yours: later additions to your story never write over it.</p>`
    : `${v.pending.map((x) => `<div class="ui-bio-pending"><p><b>Your story changed.</b> This paragraph was yours; here is how it would read now.</p><div class="ui-bio-diff"><div><h5>Yours</h5><p>${esc(x.mine || '(you removed this paragraph)')}</p></div><div><h5>From your story</h5><p>${esc(x.update)}</p></div></div><button type="button" class="ui-btn ui-btn--small ui-btn--gold" data-action="story-update" data-key="${esc(x.key)}">Update this paragraph</button> <button type="button" class="ui-btn ui-btn--small" data-action="story-keep" data-key="${esc(x.key)}">Keep mine</button></div>`).join('')}
    ${sv.tab === 'paper' ? `<div class="ui-life-paper"><div class="ui-life-text ui-hpaper"><div class="ui-hpaper-mast">${esc(v.paper.masthead)}</div><h3>${esc(v.paper.headline)}</h3>${v.paper.paras.map((x) => `<p>${esc(x)}</p>`).join('')}</div></div>`
    : sv.tab === 'kit' ? `<p>${esc(v.kit)}</p><p class="ui-help">Under your posts: ${esc(v.sig)}</p>` : paras.map((x) => `<p>${esc(x.text)}</p>`).join('')}
    <div class="ui-tray-acts">${sv.tab === 'life' ? '<button type="button" class="ui-btn ui-btn--small" data-action="story-edit">Edit your biography</button>' : ''}${[['life', 'Life story'], ['paper', 'The paper back home'], ['kit', 'Press kit']].filter(([k]) => k !== sv.tab).map(([k, l]) => `<button type="button" class="ui-btn ui-btn--small" data-action="story-view" data-tab="${k}">${l}</button>`).join('')}</div>`;
  const tl = `<ol class="ui-timeline" aria-label="Your life, and the country's">${v.timeline.map((t) => `<li class="ui-tl ui-tl--${t.kind}"><time>${t.year}${t.to && t.to !== t.year ? `–${t.still ? '' : String(t.to).slice(2)}` : ''}</time><span>${esc(t.label)}</span></li>`).join('')}</ol>`;
  const why = v.explain.length ? `<div class="ui-panel"><h2>What your past is worth</h2><div class="ui-why">${v.explain.map((x) => `<article><h3>${esc(x.title)}</h3>${x.lines.map((l) => `<p>${esc(l)}</p>`).join('')}</article>`).join('')}
    ${v.present ? `<article><h3>The office you hold</h3><p>${esc(v.present.words)}</p></article>` : ''}
    ${v.people.length ? `<article><h3>Who came with you</h3>${v.people.map((x) => `<p><a href="#person/${esc(x.id)}">${esc(S.game ? (W().npcs[x.id]?.name || s.generated[x.id]?.name || 'Someone') : '')}</a>: ${esc(x.line)}</p>`).join('')}</article>` : ''}</div></div>` : '';
  return `<div class="ui-panel ui-story-panel" id="ui-story"><h2>Your story</h2><div class="ui-story"><div class="ui-story-bio">${bio}</div><div>${tl}</div></div></div>${why}${addPanel(v)}`;
}

function addPanel(v) {
  const p = st().player;
  const QN = { before: p.position === 'media' ? 'What did you do before the Gallery?' : 'What did you do before politics?', like: 'What are you like?', want: 'What are you after?' };
  const open = v.open.length ? `<div class="ui-story-open"><h3>Still untold</h3><p class="ui-help">You started with these unanswered. Answer when you like; each counts exactly as it would have at the start.</p><div class="ui-pills">${v.open.map((k) => `<button type="button" class="ui-pill${sv.q === k ? ' is-on' : ''}" aria-pressed="${sv.q === k}" data-action="story-q" data-q="${k}">${esc(QN[k])}</button>`).join('')}</div>${sv.q && v.open.includes(sv.q) ? openQuestion(sv.q, p) : ''}</div>` : '';
  const c = sv.draft ? withDraft() : null;
  const office = sv.draft
    ? `${entryView(c, sv.draft, draftCheck(c), sv, { removable: false })}${sv.note ? `<p class="ui-fixnote">${esc(sv.note.text)} ${(sv.note.fixes || []).map((f, j) => `<button type="button" class="ui-btn ui-btn--small" data-action="story-note-fix" data-f="${j}">${esc(f.label)}</button>`).join(' ')}</p>` : ''}
      <div class="ui-tray-acts"><button type="button" class="ui-btn k-stamp" data-action="story-commit">${sv.amend ? 'Save the correction' : 'Add it to my story'}</button><button type="button" class="ui-btn" data-action="story-cancel">Cancel</button></div>`
    : sv.adding ? `<div class="ui-office-add">${Object.entries(OFFICE_GROUPS).map(([gk, gl]) => `<div class="ui-office-group"><h4>${esc(gl)}</h4><div class="ui-pills">${Object.entries(OFFICES).filter(([, d]) => d.group === gk).map(([k, d]) => `<button type="button" class="ui-btn ui-btn--small" data-action="story-kind" data-kind="${k}">${esc(d.label)}</button>`).join('')}</div></div>`).join('')}</div><button type="button" class="ui-btn" data-action="story-cancel">Cancel</button>`
    : `<div class="ui-tray-acts">${v.canAdd ? '<button type="button" class="ui-btn" data-action="story-add">Something I held, and never mentioned</button>' : '<span class="ui-dim">Your last addition is still being talked about. Another can follow in a few weeks.</span>'}</div>
      ${v.record.length ? `<ul class="ui-story-rec">${v.record.map((e) => `<li><b>${esc(e.text)}</b>, ${esc(e.span)}${e.late ? ' <span class="ui-chip">told later</span>' : ''} <button type="button" class="ui-btn ui-btn--small" data-action="story-amend" data-entry="${esc(e.id)}">Fix a date or a detail</button></li>`).join('')}</ul>` : ''}`;
  return `<div class="ui-panel"><h2>Add to your story</h2><p class="ui-help">Something that was always true and is only now told. It must have closed before 1979 and must not contradict what has already happened in the game. A late addition is news rather than history everyone grew up with, so it counts for half.</p>${open}${office}</div>`;
}
function openQuestion(k, p) {
  if (k === 'before') return `<div class="ui-lifecards">${tradeCards(p.life?.homeProv || homeBase(st(), W()).prov, p.gender).map((t) => `<button type="button" class="ui-card${sv.trade === t.id ? ' is-on' : ''}" data-action="story-pick" data-field="trade" data-value="${t.id}"><b>${esc(t.label)}</b><span>${esc(t.line)}</span></button>`).join('')}</div>${sv.trade ? '<button type="button" class="ui-btn ui-btn--gold" data-action="story-answer">That is what I did</button>' : ''}`;
  if (k === 'like') return `<p class="ui-help">Pick two.</p><div class="ui-lifecards">${Object.entries(TEMPERS).filter(([, t]) => !(t.not || []).includes(p.position)).map(([id, t]) => `<button type="button" class="ui-card${sv.temper.includes(id) ? ' is-on' : ''}" data-action="story-pick" data-field="temper" data-value="${id}"><b>${esc(t.label)}</b><span>${esc(t.catch)}</span></button>`).join('')}</div>
    <p class="ui-help">And the catch your friends would add (optional):</p><div class="ui-pills">${Object.entries(FLAWS).map(([id, f]) => `<button type="button" class="ui-pill${sv.flaw === id ? ' is-on' : ''}" data-action="story-pick" data-field="flaw" data-value="${id}">${esc(f.label)}</button>`).join('')}</div>${sv.temper.length ? '<button type="button" class="ui-btn ui-btn--gold" data-action="story-answer">That is what I am like</button>' : ''}`;
  return `<div class="ui-lifecards">${wantCards(p.position || 'mp', p.party).map((w) => `<button type="button" class="ui-card" data-action="story-want" data-value="${w.id}"><b>${esc(w.label)}</b><span>${esc(w.line)}</span></button>`).join('')}</div>`;
}

export function mount(root) {
  const again = () => { S.keepScroll = true; S.render(); };
  root.querySelectorAll('.ui-story-panel ~ .ui-panel input[data-action="blank-text"], .ui-career input[data-action="blank-text"]').forEach((i) => i.addEventListener('change', () => { const ed = i.closest('.ui-blank-ed'); if (ed && sv.draft && String(i.value).trim()) { setBlank(withDraft(), ed.dataset.entry, ed.dataset.blank, i.value, sv); sv.note = null; again(); } }));
}
export async function onAction(act, el) {
  if (!S.game || !['career', 'person'].includes(S.route?.name)) return false;
  const again = () => { S.keepScroll = true; S.render(); return true; };
  if (act === 'story-view') { sv.tab = el.dataset.tab; return again(); }
  if (act === 'story-edit') { sv.edit = !sv.edit; sv.tab = 'life'; return again(); }
  if (act === 'story-save') { const t = document.querySelector('[data-story-bio]'); if (t) { g().setBiography(t.value); await g().autosave?.(); toast('Your biography is saved.'); } sv.edit = false; return again(); }
  if (act === 'story-rewrite') { g().resolveBiography('all'); sv.edit = false; toast('Rewritten from your answers.'); return again(); }
  if (act === 'story-update' || act === 'story-keep') { g().resolveBiography(el.dataset.key, act === 'story-update'); return again(); }
  if (act === 'story-add') { sv.adding = true; sv.draft = null; sv.amend = null; sv.note = null; return again(); }
  if (act === 'story-cancel') { sv.adding = false; sv.draft = null; sv.amend = null; sv.blank = null; sv.note = null; return again(); }
  if (act === 'story-kind') {
    const e = newEntry(W(), withDraft(), el.dataset.kind);
    e.id = `late${st().week}_${(st().player.record || []).length + 1}`;
    if (e.to == null || e.to > 1978) { e.to = 1978; e.ended = 'retired'; if (e.from >= e.to) e.from = e.to - Math.min(4, OFFICES[e.kind].term); }
    sv.draft = normalizeEntry(withDraft(), e); sv.adding = false; sv.blank = null; sv.note = null;
    return again();
  }
  if (act === 'story-amend') { const e = (st().player.record || []).find((x) => x.id === el.dataset.entry); if (e) { sv.draft = JSON.parse(JSON.stringify(e)); sv.amend = e.id; sv.adding = false; sv.note = null; } return again(); }
  if (act === 'story-commit') {
    if (!sv.draft) return true;
    const r = sv.amend ? g().amendRecord(sv.amend, sv.draft) : g().addToRecord(sv.draft);
    if (!r.ok) { sv.note = { text: r.error, fixes: (r.fixes || []).filter((f) => !f.set?.born) }; return again(); }
    await g().autosave?.();
    toast(sv.amend ? 'Put right.' : `${esc(cap(titleOf(r.entry)))} is part of your story now. People will hear of it.`, { kind: 'milestone' });
    sv.draft = null; sv.amend = null; sv.note = null; sv.blank = null;
    return again();
  }
  if (act === 'story-note-fix') { const f = sv.note?.fixes?.[+el.dataset.f]; if (f && sv.draft) { const c = { record: [sv.draft], life: {} }; applyFix(c, { ...f, entry: sv.draft.id }); normalizeEntry(withDraft(), sv.draft); sv.note = null; } return again(); }
  if (act === 'story-q') { sv.q = sv.q === el.dataset.q ? null : el.dataset.q; sv.trade = null; sv.temper = []; sv.flaw = null; return again(); }
  if (act === 'story-pick') { const f = el.dataset.field, v = el.dataset.value; if (f === 'trade') sv.trade = sv.trade === v ? null : v; else if (f === 'flaw') sv.flaw = sv.flaw === v ? null : v; else if (sv.temper.includes(v)) sv.temper = sv.temper.filter((x) => x !== v); else sv.temper = [...sv.temper, v].slice(-2); return again(); }
  if (act === 'story-answer' || act === 'story-want') {
    const r = g().answerLater(act === 'story-want' ? { want: el.dataset.value } : sv.q === 'before' ? { trade: sv.trade } : { temper: sv.temper, flaw: sv.flaw });
    if (r.ok) { await g().autosave?.(); toast('Added to your story.', { kind: 'milestone' }); sv.q = null; } else toast(esc(r.error), { kind: 'warn' });
    return again();
  }
  // the office sentence's own blanks and fixes, while a draft is open here
  if (sv.draft && act === 'blank') { const on = sv.blank?.entry === el.dataset.entry && sv.blank?.blank === el.dataset.blank; sv.blank = on ? null : { entry: el.dataset.entry, blank: el.dataset.blank }; return again(); }
  if (sv.draft && act === 'set-blank') { const ed = el.closest('.ui-blank-ed'); if (ed) { setBlank(withDraft(), ed.dataset.entry, ed.dataset.blank, el.dataset.value, sv); sv.note = null; } return again(); }
  if (sv.draft && act === 'fix') { const c = withDraft(); const f = draftCheck(c).issues[+el.dataset.i]?.fixes[+el.dataset.f]; if (f) { applyFix(c, f); normalizeEntry(c, sv.draft); sv.note = null; } return again(); }
  void art;
  return false;
}
