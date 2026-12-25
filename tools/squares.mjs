// Joins the shop list's map squares into bigger ones: size 5 means 5 degrees by 5 degrees. Used for the claude.ai copy.
// A place is [name, tags, dy, dx, phone, street, city number, site], where dy and dx count ten-thousandths of a degree from the square's corner.
const STEP = 1e4

export const mergeSquares = (index, read, size) => {
  const groups = Object.keys(index.tiles).reduce((all, id) => {
    const [lat, lon] = id.split('_').map(Number), a = Math.floor(lat / size) * size, b = Math.floor(lon / size) * size, name = `${a}_${b}`
    return all.set(name, [...(all.get(name) || []), { id, up: (lat - a) * STEP, over: (lon - b) * STEP }])
  }, new Map())
  const join = parts => {
    const loaded = parts.map(p => ({ ...p, ...read(p.id) })), c = [...new Set(loaded.flatMap(p => p.c))], at = new Map(c.map((city, i) => [city, i]))
    return { c, s: loaded.flatMap(p => p.s.map(([name, tags, dy, dx, phone, street, city, ...rest]) => [name, tags, dy + p.up, dx + p.over, phone, street, at.get(p.c[city]), ...rest])) }
  }
  const squares = new Map([...groups].map(([name, parts]) => [name, join(parts)]))
  return { index: { ...index, size, tiles: Object.fromEntries([...squares].map(([name, sq]) => [name, sq.s.length])) }, squares }
}
