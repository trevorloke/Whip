// The juice kit (ARCH §9.8): badges, stamps and seals, meters (relationship, bar, thermometer, dial, the
// QP heckle meter), the desk diary, conversation chrome (phone, note, letter, telex, menu card, scrum),
// message slips and milestone toasts. Pure string builders; motion lives in anim.js and art.css.
// Visual juice never moves a number: everything here draws values the engine already computed.
import { esc, n, hash, clamp, PARTY, uid } from './util.js';
import { iconPaths, icon } from './icons.js';
import { face } from './faces.js';

const TIER = {
  bronze: { a: '#e0a36a', b: '#8a5424', rim: '#5d3714', label: 'Bronze' },
  silver: { a: '#eef0f2', b: '#8d949c', rim: '#575d64', label: 'Silver' },
  gold: { a: '#f9de86', b: '#b98a1d', rim: '#6f520c', label: 'Gold' },
};

/**
 * badge(milestone {id, title, text, icon, tier, hidden}, { size=72, earned=true }) -> svg
 * A round brass medallion with a ribbon. Unearned badges are drawn as a dim embossed blank (hidden ones show "?").
 */
export function badge(m, opts = {}) {
  const ms = m || {};
  const px = typeof opts.size === 'number' ? opts.size : { xs: 32, sm: 48, md: 72, lg: 112 }[opts.size] || 72;
  const earned = opts.earned !== false;
  const t = TIER[ms.tier] || TIER.bronze;
  const gid = uid('bd') + hash(String(ms.id) + (ms.tier || '') + earned).toString(36);
  const label = earned ? `${ms.title || 'Milestone'} (${t.label})${ms.text ? ': ' + ms.text : ''}` : (ms.hidden ? 'A hidden milestone, not yet earned' : `${ms.title || 'Milestone'}: not yet earned`);
  const face1 = earned ? `url(#${gid})` : '#3a404c';
  const ink = earned ? t.rim : '#59606d';
  const glyph = earned || !ms.hidden ? iconPaths(ms.icon, earned ? t.rim : '#59606d') : `<path d="M-6 -7 A6.5 6.5 0 1 1 2.5 -1 C0 0.5 0 2 0 4.5 M0 9.5 V11" fill="none" stroke="#E3E5EA" stroke-width="3.2" stroke-linecap="round"/>`;
  const ribbonCol = earned ? ({ bronze: '#7b2d26', silver: '#22406e', gold: '#7a1f2b' }[ms.tier] || '#7b2d26') : '#2a2f38';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 116" width="${px}" height="${n(px * 1.16)}" class="ap-badge ap-badge--${esc(ms.tier || 'bronze')}${earned ? ' is-earned' : ' is-locked'}" role="img" aria-label="${esc(label)}"><title>${esc(label)}</title>`
    + `<defs><radialGradient id="${gid}" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="${t.a}"/><stop offset="1" stop-color="${t.b}"/></radialGradient></defs>`
    + `<path d="M-22 30 L-30 64 L-20 58 L-12 66 L-6 34 Z M22 30 L30 64 L20 58 L12 66 L6 34 Z" fill="${ribbonCol}" stroke="#00000055" stroke-width="1"/>`
    + `<circle r="44" fill="${ink}"/><circle r="41" fill="${face1}"/>`
    + `<circle r="34" fill="none" stroke="${ink}" stroke-width="1.4" stroke-dasharray="2 2.6" opacity="0.7"/>`
    + `<g transform="scale(1.25)">${glyph}</g>`
    + (earned ? `<path d="M-30 -18 A36 36 0 0 1 -6 -36" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity="0.35"/>` : '')
    + `</svg>`;
}

/** A shelf of badges with titles (the Career milestone shelf). */
export function badgeShelf(list, opts = {}) {
  return `<ul class="ap-shelf">${(list || []).map((m) => {
    const earned = m.earned !== false && (opts.earnedIds ? opts.earnedIds.includes(m.id) : true);
    return `<li class="ap-shelf-item${earned ? '' : ' is-locked'}">${badge(m, { size: opts.size || 64, earned })}<b>${esc(earned || !m.hidden ? m.title : '???')}</b>${earned && m.week ? `<i>Week ${esc(m.week)}</i>` : ''}</li>`;
  }).join('')}</ul>`;
}

/**
 * milestoneToast(milestone) -> html: "Milestone reached" card with the badge (CLIENT slides it in with anim.slideIn).
 */
export function milestoneToast(m) {
  return `<div class="ap-toast ap-toast--milestone" role="status">${badge(m, { size: 54 })}<div><span class="ap-toast-kicker">Milestone · ${esc((TIER[m.tier] || TIER.bronze).label)}</span><b>${esc(m.title || '')}</b><span>${esc(m.text || '')}</span></div></div>`;
}

// -- stamps
// stamp inks dark enough to read through the rubber's broken texture on any paper (style bible 7)
const STAMP_TONE = { red: '#5E0D0A', blue: '#1D3F8F', black: '#1B1A17', green: '#17522D', violet: '#4B2577' };
export const STAMP_WORDS = { FILED: 'red', SENT: 'blue', PASSED: 'green', CARRIED: 'green', DEFEATED: 'red', NEGATIVED: 'red', SECRET: 'red', CONFIDENTIAL: 'red', CONFIRMED: 'green', DENIED: 'black', RUMOUR: 'violet', RECEIVED: 'blue', APPROVED: 'green', HELD: 'black', LEAKED: 'red', 'ON THE RECORD': 'blue', 'OFF THE RECORD': 'black', 'ORDER!': 'red' };

/**
 * stamp(text, { tone: 'red'|'blue'|'black'|'green'|'violet', angle?, kind: 'rubber'|'seal'|'embossed', sub?, size }) -> svg
 * Rubber stamps get an uneven, worn ink edge (seeded from the text so it never changes).
 */
export function stamp(text, opts = {}) {
  const word = String(text || 'FILED').toUpperCase();
  const toneKey = opts.tone || STAMP_WORDS[word] || 'red';
  const col = STAMP_TONE[toneKey] || toneKey;
  const kind = opts.kind || 'rubber';
  const angle = opts.angle !== undefined ? opts.angle : ((hash(word) % 15) - 9);
  const id = uid('st') + hash(word + kind + toneKey).toString(36);
  const sub = opts.sub ? String(opts.sub).toUpperCase() : '';
  if (kind === 'seal' || kind === 'embossed') {
    const px = opts.size || 96;
    const emb = kind === 'embossed';
    const fill = emb ? '#e8dfc8' : col;
    const ink = emb ? '#5C4F33' : '#fff';
    let teeth = '';
    for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2; teeth += `${i ? 'L' : 'M'}${n(Math.cos(a) * 47)} ${n(Math.sin(a) * 47)} L${n(Math.cos(a + 0.098) * 42)} ${n(Math.sin(a + 0.098) * 42)} `; }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100" width="${px}" height="${px}" class="ap-stamp ap-stamp--${kind}" role="img" aria-label="${esc(word + (sub ? ' ' + sub : ''))}" style="transform:rotate(${angle}deg)">`
      + `<path d="${teeth}Z" fill="${fill}"${emb ? ' stroke="#cbbd99" stroke-width="1"' : ''}/>`
      + `<circle r="36" fill="none" stroke="${ink}" stroke-width="1.6"/><circle r="31" fill="none" stroke="${ink}" stroke-width="0.8"/>`
      + `<text y="${sub ? -2 : 5}" text-anchor="middle" font-family="Archivo, 'Arial Narrow', sans-serif" font-stretch="75%" font-weight="700" font-size="${word.length > 8 ? 11 : 14}" letter-spacing="1" fill="${ink}">${esc(word)}</text>`
      + (sub ? `<text y="13" text-anchor="middle" font-family="Archivo, 'Arial Narrow', sans-serif" font-stretch="75%" font-size="7.5" letter-spacing="1.2" fill="${ink}">${esc(sub)}</text>` : '')
      + `</svg>`;
  }
  const w = Math.max(90, word.length * 17 + 30), h = sub ? 62 : 48;
  const px = opts.size ? opts.size : w;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${n(px)}" height="${n((px * h) / w)}" class="ap-stamp ap-stamp--rubber" role="img" aria-label="${esc(word + (sub ? ' ' + sub : ''))}" style="transform:rotate(${angle}deg)">`
    + `<defs><filter id="${id}" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="${hash(word) % 97}" result="t"/><feColorMatrix in="t" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.5 1.6" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter></defs>`
    + `<g filter="url(#${id})" fill="none" stroke="${col}"><rect x="3" y="3" width="${w - 6}" height="${h - 6}" rx="5" stroke-width="3.4"/><rect x="8" y="8" width="${w - 16}" height="${h - 16}" rx="3" stroke-width="1.2"/>`
    + `<text x="${w / 2}" y="${sub ? 32 : 33}" text-anchor="middle" font-family="Archivo, 'Arial Narrow', sans-serif" font-stretch="75%" font-weight="700" font-size="25" letter-spacing="3" fill="${col}" stroke="none">${esc(word)}</text>`
    + (sub ? `<text x="${w / 2}" y="49" text-anchor="middle" font-family="'Courier Prime', monospace" font-size="10" letter-spacing="1" fill="${col}" stroke="none">${esc(sub)}</text>` : '')
    + `</g></svg>`;
}

// -- meters
const REGARD = ['Enemy', 'Cold', 'Neutral', 'Warm', 'Ally'];
const REGARD_COL = ['#b3262d', '#d0703a', '#9aa3b2', '#6fae5a', '#2f8f4a'];

/**
 * meter(value01, { kind: 'regard5'|'bar'|'thermo'|'dial'|'ribbon', label, band?, range?: [lo, hi] (band5 indices), tone? }) -> html
 * regard5 never shows a number: five segments, an uncertain range lights both ends and hatches the middle.
 */
export function meter(value, opts = {}) {
  const kind = opts.kind || 'bar';
  const label = opts.label || '';
  if (kind === 'regard5') {
    const b = clamp(Math.round(opts.band !== undefined ? opts.band : Number(value) * 4), 0, 4);
    const range = opts.range && opts.range[0] !== opts.range[1] ? [Math.min(...opts.range), Math.max(...opts.range)] : null;
    const segs = REGARD.map((r, i) => {
      const lit = range ? (i === range[0] || i === range[1]) : i === b;
      const hatch = range && i > range[0] && i < range[1];
      return `<span class="ap-rseg${lit ? ' is-lit' : ''}${hatch ? ' is-hatch' : ''}" style="--c:${REGARD_COL[i]}" title="${r}"></span>`;
    }).join('');
    const text = range ? `${REGARD[range[0]]} to ${REGARD[range[1]]} (unsure)` : REGARD[b];
    return `<div class="ap-meter ap-meter--regard" role="meter" aria-valuemin="0" aria-valuemax="4" aria-valuenow="${range ? '' : b}" aria-valuetext="${esc((label ? label + ': ' : '') + text)}">${label ? `<span class="ap-meter-label">${esc(label)}</span>` : ''}<span class="ap-rsegs">${segs}</span><span class="ap-meter-text">${esc(text)}</span></div>`;
  }
  const v = clamp(Number(value) || 0, 0, 1);
  const pct = Math.round(v * 100);
  const aria = `role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-valuetext="${esc((label ? label + ': ' : '') + (opts.valueText || pct + '%'))}"`;
  if (kind === 'thermo') {
    const h = 80, fill = h * v;
    const col = opts.tone || (v > 0.66 ? '#c8202f' : v > 0.33 ? '#e3b54a' : '#4f86c6');
    return `<div class="ap-meter ap-meter--thermo" ${aria}><svg viewBox="0 0 30 110" width="30" height="110" aria-hidden="true"><rect x="10" y="6" width="10" height="${h + 6}" rx="5" fill="#f4efe2" stroke="#3a3328"/><rect x="12" y="${n(10 + h - fill)}" width="6" height="${n(fill + 4)}" fill="${col}"/><circle cx="15" cy="96" r="9" fill="${col}" stroke="#3a3328"/>${[0, 0.25, 0.5, 0.75, 1].map((t) => `<path d="M21 ${n(10 + h - h * t)} h4" stroke="#3a3328"/>`).join('')}</svg>${label ? `<span class="ap-meter-label">${esc(label)}</span>` : ''}</div>`;
  }
  if (kind === 'dial') return dial(v, { ...opts, aria });
  if (kind === 'ribbon') {
    // typewriter-ribbon gauge: two-tone ribbon, black/red
    return `<div class="ap-meter ap-meter--ribbon" ${aria}>${label ? `<span class="ap-meter-label">${esc(label)}</span>` : ''}<span class="ap-ribbon"><i style="width:${pct}%"></i></span>${opts.showValue ? `<span class="ap-meter-text">${esc(opts.valueText || pct)}</span>` : ''}</div>`;
  }
  // The one meter: label, an outlined 10px track with an ink fill, a tick where it stood last turn, the value at the
  // right in tabular figures, and the change as a triangle with a signed number (direction is never colour alone).
  const d = opts.delta == null ? null : Math.round(Number(opts.delta) * 10) / 10;
  const dir = d == null || !Number.isFinite(d) ? '' : d > 0 ? 'up' : d < 0 ? 'down' : 'level';
  const shown = opts.valueText != null ? String(opts.valueText) : String(pct);
  const change = dir ? (dir === 'level' ? '<span class="pr-meter-delta is-level">– no change</span>' : `<span class="pr-meter-delta is-${dir}">${dir === 'up' ? '▲ +' : '▼ −'}${Math.abs(d)}</span>`) : '';
  const tick = opts.last == null || !Number.isFinite(Number(opts.last)) ? '' : `<u class="pr-meter-tick" style="left:${Math.round(clamp(Number(opts.last), 0, 1) * 100)}%"></u>`;
  const count = opts.countFrom != null && opts.valueText == null ? ` data-countup data-from="${Math.round(Number(opts.countFrom) || 0)}" data-to="${pct}"` : '';
  // a party's meter (the popular vote) fills in the party's mark colour, keyed to the ground (style bible 3, Party)
  const fillCss = opts.party ? `;background:var(--party-${esc(String(opts.party))}-mark, var(--p-ink))` : '';
  const said = `${label ? label + ': ' : ''}${shown}${dir === 'up' ? `, up ${Math.abs(d)}` : dir === 'down' ? `, down ${Math.abs(d)}` : dir === 'level' ? ', no change' : ''}`;
  return `<div class="ap-meter ap-meter--bar${opts.band ? ` is-${esc(opts.band)}` : ''}${opts.party ? ' is-party' : ''}"${opts.party ? ` data-party="${esc(String(opts.party))}"` : ''} role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-valuetext="${esc(said)}">${label ? `<span class="ap-meter-label">${esc(label)}</span>` : ''}${opts.showValue === false ? '' : `<span class="ap-meter-text"${count}>${esc(shown)}</span>`}${change}<span class="ap-bar"><i style="width:${pct}%${fillCss}"></i>${tick}</span></div>`;
}

function dial(v, opts) {
  const zones = opts.zones || ['Low', 'Mid', 'High'];
  const a = -120 + 240 * v;
  const zoneArcs = zones.map((z, i) => {
    const a0 = -120 + (240 * i) / zones.length, a1 = -120 + (240 * (i + 1)) / zones.length;
    const p = (ang, r) => [Math.sin((ang * Math.PI) / 180) * r, -Math.cos((ang * Math.PI) / 180) * r];
    const [x0, y0] = p(a0, 40), [x1, y1] = p(a1, 40);
    const [lx, ly] = p((a0 + a1) / 2, 28);
    const col = (opts.zoneColors || ['#6fae5a', '#e3b54a', '#d0703a', '#b3262d'])[i] || '#9aa3b2';
    return `<path d="M${n(x0)} ${n(y0)} A40 40 0 0 1 ${n(x1)} ${n(y1)}" fill="none" stroke="${col}" stroke-width="7"/><text x="${n(lx)}" y="${n(ly + 2)}" text-anchor="middle" font-size="6.4" font-family="Archivo, 'Arial Narrow', sans-serif" font-stretch="75%" fill="#3a3328">${esc(z)}</text>`;
  }).join('');
  return `<div class="ap-meter ap-meter--dial" ${opts.aria}><svg viewBox="-50 -50 100 70" width="${opts.width || 150}" height="${n((opts.width || 150) * 0.7)}" aria-hidden="true"><circle r="48" fill="#f2e6c4" stroke="#8a6a1c" stroke-width="3"/><circle r="44" fill="none" stroke="#c9a54a" stroke-width="0.8"/>${zoneArcs}<g class="ap-needle" style="--a:${n(a)}deg" transform="rotate(${n(a)})"><path d="M-1.6 4 L0 -38 L1.6 4 Z" fill="#26231f"/></g><circle r="4.5" fill="#8a6a1c"/></svg>${opts.label ? `<span class="ap-meter-label">${esc(opts.label)}</span>` : ''}</div>`;
}

/** The QP heckle meter: a needle on a brass dial — Quiet · Murmurs · Uproar · Order! (0–100 from the engine). */
export function heckleMeter(value0to100, opts = {}) {
  const v = clamp((Number(value0to100) || 0) / 100, 0, 1);
  const zone = v < 0.25 ? 'Quiet' : v < 0.5 ? 'Murmurs' : v < 0.8 ? 'Uproar' : 'Order!';
  return meter(v, { kind: 'dial', label: opts.label || 'The House', zones: ['Quiet', 'Murmurs', 'Uproar', 'Order!'], valueText: zone, width: opts.width || 160 });
}

// -- diary
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/**
 * diary(days: DiaryDay[], { today, weekLabel, hoursLeft? }) -> html: a Hilroy-style desk diary week.
 * DiaryDay = {date, dow, entries: [{time?, label, kind: fixed|house|event|holiday|deadline|player, ref?}]}
 */
export function diary(days, opts = {}) {
  const list = days || [];
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = (d) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d.date || '');
    const isToday = opts.today && d.date === opts.today;
    return `<li class="ap-diary-day${isToday ? ' is-today' : ''}${(d.entries || []).some((e) => e.kind === 'holiday') ? ' is-holiday' : ''}"><div class="ap-diary-date"><b>${esc(d.dow || '')}</b><span>${m ? `${+m[3]} ${mon[+m[2] - 1]}` : esc(d.date || '')}</span></div><ul class="ap-diary-entries">${(d.entries || []).map((e) => `<li class="ap-dentry ap-dentry--${esc(e.kind || 'event')}"${e.ref ? ` data-ref="${esc(e.ref)}"` : ''}>${e.time ? `<time>${esc(e.time)}</time>` : ''}<span>${esc(e.label)}</span></li>`).join('')}</ul></li>`;
  };
  return `<section class="ap-diary" aria-label="${esc(opts.weekLabel || 'This week')}"><header class="ap-diary-head"><span>${esc(opts.weekLabel || 'This week')}</span>${opts.hoursLeft !== undefined ? `<span class="ap-diary-hours">${esc(opts.hoursLeft)} hours left</span>` : ''}</header><ol class="ap-diary-days">${list.map(day).join('')}</ol></section>`;
}
void DOW;

// -- conversation chrome
/**
 * channelChrome(channel, { who: Who, title, venue?, mode }) -> html header for a conversation thread.
 * channel: 'phone'|'note'|'letter'|'telex'|'dinner'|'lunch'|'drinks'|'scrum'|'meeting'|'caucus'|'chat'
 */
export function channelChrome(channel, opts = {}) {
  const who = opts.who;
  const ch = channel || 'phone';
  const title = opts.title || '';
  const f = who ? face(who, { size: 'sm', mode: opts.mode, expression: opts.expression }) : '';
  const name = who ? `<b>${esc(who.name || '')}</b>${who.party && PARTY[who.party] ? ` <span class="ap-ptag ap-ptag--${esc(who.party)}">${esc(PARTY[who.party].tag)}</span>` : ''}${who.role ? `<i>${esc(who.role)}</i>` : ''}` : '';
  const cls = `ap-chrome ap-chrome--${esc(ch)}`;
  switch (ch) {
    case 'phone':
      return `<header class="${cls}"><svg class="ap-rotary" viewBox="-30 -30 60 60" width="54" height="54" aria-hidden="true"><circle r="28" fill="#1c1a17"/><circle r="25" fill="#2b2824"/>${Array.from({ length: 10 }, (_, i) => { const a = (-60 + i * 27) * Math.PI / 180; return `<circle cx="${n(Math.cos(a) * 17)}" cy="${n(Math.sin(a) * 17)}" r="4.2" fill="#ece6d8"/>`; }).join('')}<circle r="8" fill="#e3b54a"/></svg>${f}<div class="ap-chrome-who">${name}<span class="ap-chrome-sub">${esc(title || 'On the line')}</span></div></header>`;
    case 'note':
      return `<header class="${cls}"><div class="ap-note-fold" aria-hidden="true"></div>${f}<div class="ap-chrome-who"><span class="ap-chrome-sub">${esc(title || 'A note passed along the bench')}</span>${name}</div></header>`;
    case 'letter':
      return `<header class="${cls}"><div class="ap-letterhead"><svg viewBox="-20 -20 40 40" width="28" height="28" aria-hidden="true">${iconPaths('peace_tower', '#2b3a67')}</svg><div><b>HOUSE OF COMMONS</b><span>OTTAWA, CANADA K1A 0A6</span></div></div>${f}<div class="ap-chrome-who">${name}<span class="ap-chrome-sub">${esc(title)}</span></div></header>`;
    case 'telex':
      return `<header class="${cls}"><div class="ap-telex-band">TELEX ${esc(opts.ref || '0' + (hash(title) % 90000 + 10000))} · ${esc(String(title || 'MESSAGE').toUpperCase())}</div>${f}<div class="ap-chrome-who">${name}</div></header>`;
    case 'dinner': case 'lunch': case 'drinks':
      return `<header class="${cls}"><div class="ap-menucard"><span class="ap-menucard-venue">${esc(opts.venue || (ch === 'drinks' ? 'Château Laurier · the bar' : 'Parliamentary Restaurant'))}</span><span class="ap-menucard-sub">${esc(title || (ch === 'dinner' ? 'Dinner for two' : ch === 'lunch' ? 'Luncheon' : 'A quiet drink'))}</span></div>${f}<div class="ap-chrome-who">${name}</div></header>`;
    case 'scrum':
      return `<header class="${cls}"><div class="ap-mics" aria-hidden="true">${['#c8202f', '#1f4e9c', '#e3b54a', '#2e8b3d', '#ece6d8'].map((c, i) => `<i style="--c:${c};--r:${(i - 2) * 9}deg"></i>`).join('')}</div>${f}<div class="ap-chrome-who"><span class="ap-chrome-sub">${esc(title || 'Scrum · outside the Chamber')}</span>${name}</div></header>`;
    default:
      return `<header class="${cls}">${f}<div class="ap-chrome-who">${name}<span class="ap-chrome-sub">${esc(title)}</span></div></header>`;
  }
}

/**
 * envelope(slip { kind: 'slip'|'letter'|'invitation'|'memo'|'whip', from, to?, time?, text, urgent?, who? }) -> html
 * The pink "While You Were Out" slip, a letter, an invitation card, a memo or a whip notice.
 */
export function envelope(slip, opts = {}) {
  const s = slip || {};
  const k = s.kind || 'slip';
  const who = s.who ? face(s.who, { size: 'xs', mode: opts.mode }) : '';
  if (k === 'slip') {
    const boxes = [['Telephoned', s.telephoned !== false], ['Please call', !!s.callBack], ['Came to see you', !!s.visited], ['Urgent', !!s.urgent]];
    return `<article class="ap-slip ap-slip--pink"><header><b>WHILE YOU WERE OUT</b>${s.time ? `<time>${esc(s.time)}</time>` : ''}</header><div class="ap-slip-row"><span>M</span><b class="ap-hand">${esc(s.from || '')}</b>${who}</div>${s.of ? `<div class="ap-slip-row"><span>of</span><b class="ap-hand">${esc(s.of)}</b></div>` : ''}<ul class="ap-slip-boxes">${boxes.map(([l, on]) => `<li class="${on ? 'is-on' : ''}"><i aria-hidden="true">${on ? '✔' : ''}</i>${esc(l)}</li>`).join('')}</ul><p class="ap-hand">${esc(s.text || '')}</p></article>`;
  }
  if (k === 'invitation') {
    return `<article class="ap-slip ap-slip--invite"><div class="ap-invite-crest" aria-hidden="true">${icon('peace_tower', { size: 26, color: '#8a6a1c' })}</div><p class="ap-invite-from">${esc(s.from || '')}</p><p class="ap-invite-req">requests the pleasure of your company</p><p class="ap-invite-what">${esc(s.text || '')}</p>${s.time ? `<p class="ap-invite-when">${esc(s.time)}</p>` : ''}<p class="ap-invite-rsvp">R.S.V.P.</p></article>`;
  }
  if (k === 'whip') {
    const lines = Math.max(1, Math.min(3, Number(s.lines) || 3));
    return `<article class="ap-slip ap-slip--whip"><header><b>WHIP NOTICE</b>${s.time ? `<time>${esc(s.time)}</time>` : ''}</header><p class="ap-whip-what">${esc(s.text || '')}</p><div class="ap-whip-lines" aria-label="${lines}-line whip">${Array.from({ length: lines }, () => '<i></i>').join('')}</div><p class="ap-whip-from">${esc(s.from || 'The Chief Government Whip')}</p></article>`;
  }
  if (k === 'memo') {
    return `<article class="ap-slip ap-slip--memo"><header><b>MEMORANDUM</b></header><dl><dt>TO</dt><dd>${esc(s.to || 'You')}</dd><dt>FROM</dt><dd>${esc(s.from || '')}</dd>${s.time ? `<dt>DATE</dt><dd>${esc(s.time)}</dd>` : ''}${s.subject ? `<dt>RE</dt><dd>${esc(s.subject)}</dd>` : ''}</dl><p>${esc(s.text || '')}</p></article>`;
  }
  return `<article class="ap-slip ap-slip--letter"><div class="ap-env-flap" aria-hidden="true"></div><p class="ap-env-to">${esc(s.to || '')}</p><div class="ap-env-stamp" aria-hidden="true">17¢</div><p class="ap-env-from">${esc(s.from || '')}${who}</p><p class="ap-hand">${esc(s.text || '')}</p></article>`;
}

/** A results box for a judged piece (GM grade + effects), used inside a GM post (FORUM-UX §2). */
export function resultBox(r, opts = {}) {
  const x = r || {};
  const grade = x.band || x.grade || '';
  const effects = x.preview || x.effects || [];
  return `<aside class="ap-result" aria-label="Result">${grade ? `<div class="ap-result-grade ap-grade--${esc(String(grade).toLowerCase())}"><span>${opts.gradeLabel || 'Grade'}</span><b>${esc(grade)}</b></div>` : ''}<ul class="ap-result-fx">${effects.map((e) => { const d = Number(e.delta) || 0; return `<li class="${d > 0 ? 'is-up' : d < 0 ? 'is-down' : ''}"><span>${esc(e.meter || e.label || '')}</span><b>${d > 0 ? '▲' : d < 0 ? '▼' : '•'} ${esc(e.text || (d > 0 ? '+' + d : d))}</b></li>`; }).join('')}</ul>${x.strongest ? `<p class="ap-result-note"><b>Best:</b> ${esc(x.strongest)}</p>` : ''}${x.weakest ? `<p class="ap-result-note"><b>Weakest:</b> ${esc(x.weakest)}</p>` : ''}${(x.advice || []).length ? `<div class="ap-result-note ap-result-advice"><b>Next time:</b><ol>${x.advice.map((t) => `<li>${esc(t)}</li>`).join('')}</ol></div>` : ''}${x.rewrite?.revised ? `<p class="ap-result-note ap-result-rewrite"><b>Try:</b> <s>${esc(x.rewrite.original || '')}</s> ${esc(x.rewrite.revised)}</p>` : ''}${x.stamp ? `<div class="ap-result-stamp">${stamp(x.stamp, { size: 120, tone: opts.stampTone || '#ff7b7b' })}</div>` : ''}</aside>`;
}
