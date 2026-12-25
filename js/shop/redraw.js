// Redrawing replaces the buttons. This finds the same one again, so a keyboard or a screen reader keeps its place,
// and words someone is halfway through typing survive an answer landing.
const placeOf = el => el.id ? `#${CSS.escape(el.id)}` : el.dataset.pad ? `[data-pad="${CSS.escape(el.dataset.pad)}"]${['k', 'v'].filter(k => el.dataset[k] != null).map(k => `[data-${k}="${CSS.escape(el.dataset[k])}"]`).join('')}` : null

export const toAnswers = root => root.querySelector('.answers')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' })

export const redrawInto = (root, html) => {
  const el = document.activeElement, inside = el !== root && root.contains(el), place = inside ? placeOf(el) : null, top = root.scrollTop
  const typed = [...root.querySelectorAll('input[id]')].filter(i => i.value).map(i => [i.id, i.value])
  root.innerHTML = html; root.scrollTop = top
  for (const [id, value] of typed) { const input = document.getElementById(id); if (input) input.value = value }
  if (inside) (place && root.querySelector(place) || root).focus({ preventScroll: true })
}
