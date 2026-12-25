// Keeps one busy caller from using up what everyone shares.
const MAX_NAMES = 20000

// hit(name) counts one more, or as many as you say, and tells you whether that was too many.
export const createLimit = ({ max, per, now = Date.now }) => {
  const seen = new Map()
  const makeRoom = t => { for (const [k, v] of seen) if (t - v.since >= per) seen.delete(k); if (seen.size >= MAX_NAMES) seen.clear() } // starting over is cheaper than checking a full list on every call
  return {
    hit(name, by = 1) {
      const t = now(), was = seen.get(name), next = was && t - was.since < per ? { since: was.since, n: was.n + by } : { since: t, n: by }
      if (seen.size >= MAX_NAMES) makeRoom(t)
      seen.set(name, next); return next.n > max
    }
  }
}

// One home gets billions of IPv6 addresses that share the first half, so the first half is the caller.
export const callerOf = ip => {
  const s = String(ip || 'unknown'); if (!s.includes(':') || s.includes('.')) return s
  const [head, tail = ''] = s.split('::'), left = head.split(':').filter(Boolean), right = tail.split(':').filter(Boolean), gap = s.includes('::') ? Array(Math.max(0, 8 - left.length - right.length)).fill('0') : []
  return [...left, ...gap, ...right].slice(0, 4).join(':')
}
