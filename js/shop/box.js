// A locked box two phones can share. The key is random, travels after the # in a link (browsers never send that part
// to a server), and both the box's public name and the lock are worked out from it. So the mailbox in the middle
// can pass messages along without being able to read one.
import { to64, from64 } from './code.js'

const KEY_BYTES = 16, IV_BYTES = 12, utf8 = s => new TextEncoder().encode(s)
export const newKey = () => to64(crypto.getRandomValues(new Uint8Array(KEY_BYTES)))
export const isKey = s => typeof s === 'string' && /^[\w-]{22}$/.test(s)

export const openBox = async key => {
  const root = await crypto.subtle.importKey('raw', from64(key), 'HKDF', false, ['deriveBits', 'deriveKey'])
  const made = info => ({ name: 'HKDF', hash: 'SHA-256', salt: utf8('first-look'), info: utf8(info) })
  const [name, lock] = await Promise.all([crypto.subtle.deriveBits(made('name'), root, KEY_BYTES * 8), crypto.subtle.deriveKey(made('lock'), root, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])])
  const id = to64(new Uint8Array(name)), how = iv => ({ name: 'AES-GCM', iv, additionalData: utf8(id) })
  return {
    id,
    async lock(value) {
      const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES)), sealed = new Uint8Array(await crypto.subtle.encrypt(how(iv), lock, utf8(JSON.stringify(value)))), all = new Uint8Array(IV_BYTES + sealed.length)
      all.set(iv); all.set(sealed, IV_BYTES); return to64(all)
    },
    // Anything changed on the way, or locked with another key, comes back as nothing.
    async unlock(text) {
      try { const all = from64(text); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt(how(all.slice(0, IV_BYTES)), lock, all.slice(IV_BYTES)))) } catch { return null }
    }
  }
}
