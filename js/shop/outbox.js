// Messages that haven't gone out yet. They stay in this browser until they do, so closing the page, picking another
// shop or losing the tab can't lose one. When a line is empty, nothing about it is left behind.
import { isKey } from './box.js'
import { readMessage } from './talk.js'

const KEPT = 8 * 864e5 // a mailbox forgets after a week, so nobody is listening for anything older
const isLine = now => ([key, line]) => isKey(key) && Array.isArray(line) && line.length > 0 && line.every(readMessage) && now - line.at(-1).at < KEPT
const browserShelf = () => { try { return globalThis.localStorage } catch { return null } } // with site data blocked, even looking at it is an error

// side: 'driver' or 'shop'. Both can be open in one browser, and each keeps its own.
// Changes go in one message at a time: two tabs can share a line, and neither may wipe out what the other one wrote.
export const createOutbox = (side, shelf = browserShelf()) => {
  const name = `first-look-outbox-${side}`; let held = null // held: used only when the browser won't save
  const read = () => {
    if (held) return held
    try { return Object.fromEntries(Object.entries(JSON.parse(shelf.getItem(name)) || {}).filter(isLine(Date.now()))) } catch { return {} }
  }
  const write = all => { try { if (Object.keys(all).length) shelf.setItem(name, JSON.stringify(all)); else shelf.removeItem(name); held = null } catch { held = all } }
  const put = (key, line) => { const { [key]: _was, ...rest } = read(); write(line.length ? { ...rest, [key]: line } : rest) }
  const get = key => read()[key] || [], add = (key, m) => put(key, [...get(key), m]), drop = (key, id) => put(key, get(key).filter(m => m.id !== id))
  return { get, add, drop, keys: () => Object.keys(read()), line: key => ({ all: () => get(key), add: m => add(key, m), drop: id => drop(key, id) }) }
}
