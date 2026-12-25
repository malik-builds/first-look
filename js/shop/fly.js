// Something you send should be seen leaving. The paper lifts off one side and lands on the other.
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches
const EASE = 'cubic-bezier(.5,.05,.2,1)', PAPER_MS = 900, SLIP_MS = 620
const middle = r => [r.left + r.width / 2, r.top + r.height / 2]
const carry = (el, from, to, scale, ms) => {
  const [x0, y0] = middle(from), [x1, y1] = middle(to); document.body.append(el)
  const move = el.animate([
    { transform: 'none', opacity: 1 }, { transform: `translate(${(x1 - x0) * 0.5}px,${(y1 - y0) * 0.5 - 60}px) rotate(${x1 > x0 ? 3 : -3}deg) scale(${(1 + scale) / 2})`, opacity: 1, offset: 0.5 },
    { transform: `translate(${x1 - x0}px,${y1 - y0}px) scale(${scale})`, opacity: 0.96 }], { duration: ms, easing: EASE, fill: 'forwards' })
  return move.finished.catch(() => {}).then(() => el.remove())
}
export const flyPaper = (paper, target) => {
  if (calm() || !paper || !target) return Promise.resolve()
  const from = paper.getBoundingClientRect(), to = target.getBoundingClientRect(); if (!from.width || !to.width) return Promise.resolve()
  const el = paper.cloneNode(true); el.removeAttribute('aria-label'); el.setAttribute('aria-hidden', 'true'); el.classList.add('flying'); Object.assign(el.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px` })
  return carry(el, from, to, Math.min(1, to.width / from.width), PAPER_MS)
}
export const flySlip = (text, start, target) => {
  if (calm() || !start || !target) return Promise.resolve()
  const from = start.getBoundingClientRect(), to = target.getBoundingClientRect(); if (!from.width || !to.width) return Promise.resolve()
  const el = Object.assign(document.createElement('div'), { className: 'slip', textContent: text }); el.setAttribute('aria-hidden', 'true'); Object.assign(el.style, { left: `${from.left}px`, top: `${from.top}px` })
  return carry(el, from, { ...to.toJSON(), top: to.top + Math.min(120, to.height / 3), height: 0 }, 0.94, SLIP_MS)
}
