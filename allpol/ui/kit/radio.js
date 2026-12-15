// The open-line show (art/news/broadcast.js radioCard): the caller the listener reads is the one on air, so the lamp
// of that line is lit on the set and beside the call. Focus, a click or the pointer moves the air; nothing loops.
function onAir(card, i) {
  card.querySelectorAll('.ap-lamp').forEach((l) => l.classList.toggle('is-lit', Number(l.dataset.line ?? l.closest('[data-line]')?.dataset.line) === i));
  card.querySelectorAll('.ap-radio-calls > li').forEach((li) => {
    const on = Number(li.dataset.line) === i;
    if (on) li.setAttribute('aria-current', 'true'); else li.removeAttribute('aria-current');
    const air = li.querySelector('.ap-caller-air');
    if (air) air.textContent = on ? 'On air' : '';
  });
}
export function mountRadios(root) {
  for (const card of root.querySelectorAll('[data-radio]')) {
    if (card.dataset.ready) continue;
    card.dataset.ready = '1';
    const pick = (e) => { const li = e.target.closest('.ap-radio-calls > li'); if (li && card.contains(li)) onAir(card, Number(li.dataset.line)); };
    card.addEventListener('focusin', pick);
    card.addEventListener('click', pick);
    card.addEventListener('pointerover', pick);
  }
}
