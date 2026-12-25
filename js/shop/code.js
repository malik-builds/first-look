// Turns small objects into short link text and back. Nothing here trusts what comes in.
const MAX_CODE = 12000
export const to64 = bytes => btoa(Array.from(bytes, b => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
export const from64 = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))

export const squeeze = async value => to64(new Uint8Array(await new Response(new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()))
// Stops reading as soon as it gets too big, so a tiny link can't unpack into something that fills the memory.
export const unsqueeze = async (code, limit) => {
  if (typeof code !== 'string' || !/^[\w-]+$/.test(code) || code.length > MAX_CODE) return null
  try {
    const reader = new Blob([from64(code)]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; let size = 0
    for (;;) {
      const { done, value } = await reader.read(); if (done) break
      size += value.length; if (size > limit) { await reader.cancel().catch(() => {}); return null }
      parts.push(value)
    }
    return JSON.parse(await new Blob(parts).text())
  } catch { return null }
}
