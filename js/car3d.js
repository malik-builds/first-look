// The 3D car. Everything is built from code: a lofted body shell, a cabin, wheels, and the real parts
// a beginner gets asked to look at. createCar(host) returns {focus, reset, onPick, setPaint, setXray, ...}.
// Axes: +x is the front of the car, +y is up, -z is the driver's side (US). Units are metres.
/* global THREE */

const lerp = (a, b, t) => a + (b - a) * t
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const smooth = t => t * t * (3 - 2 * t)
const ease = t => 1 - Math.pow(1 - t, 3.2)

// Piecewise smooth curve through [x, value] points.
const curve = pts => x => {
  if (x <= pts[0][0]) return pts[0][1]
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i][0]) {
      const p0 = pts[Math.max(0, i - 2)], p1 = pts[i - 1], p2 = pts[i], p3 = pts[Math.min(pts.length - 1, i + 1)]
      const h = p2[0] - p1[0], t = (x - p1[0]) / h
      const m1 = p2[0] === p0[0] ? 0 : (p2[1] - p0[1]) / (p2[0] - p0[0]) * h
      const m2 = p3[0] === p1[0] ? 0 : (p3[1] - p1[1]) / (p3[0] - p1[0]) * h
      const t2 = t * t, t3 = t2 * t
      return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2
    }
  }
  return pts[pts.length - 1][1]
}

export const WHEEL_X = { front: 1.4, rear: -1.36 }
const WHEEL_R = 0.335, ARCH_R = 0.378, TRACK = 0.77
const HOOD = { from: 0.93, to: 2.02, edge: 0.8 }

// ---- body surface: top line, bottom line, half width along the car
const topY = curve([[-2.3, 0.66], [-2.27, 0.82], [-2.18, 0.955], [-1.9, 1.0], [-1.4, 1.01], [-0.6, 0.965], [0.3, 0.955], [0.93, 0.965], [1.4, 0.915], [1.85, 0.825], [2.1, 0.735], [2.24, 0.62], [2.3, 0.5]])
const botY = curve([[-2.3, 0.44], [-2.2, 0.31], [-1.9, 0.25], [0, 0.215], [1.9, 0.23], [2.2, 0.27], [2.3, 0.36]])
const halfW = curve([[-2.3, 0.62], [-2.24, 0.74], [-2.05, 0.83], [-1.6, 0.885], [-0.5, 0.9], [0.8, 0.9], [1.5, 0.885], [1.95, 0.82], [2.16, 0.72], [2.3, 0.53]])
const archY = x => Math.max(...[WHEEL_X.front, WHEEL_X.rear].map(w => {
  const d = Math.abs(x - w)
  return d < ARCH_R ? WHEEL_R + Math.sqrt(ARCH_R * ARCH_R - d * d) : 0
}))
// s: 0..1 lower side (bottom edge to widest line), 1..2 upper corner and top to the centre line
const bodyPoint = (x, s) => {
  const top = topY(x), bot = Math.max(botY(x), archY(x)), w = halfW(x)
  const mid = lerp(botY(x), top, 0.62)
  if (s <= 1) {
    const y = lerp(bot, Math.max(mid, bot + 0.02), s), k = clamp((mid - y) / Math.max(0.01, mid - botY(x)))
    const crease = 0.012 * Math.exp(-Math.pow((y - mid + 0.03) / 0.035, 2))
    return [x, y, w * (1 - 0.055 * k * k) + crease]
  }
  const a = (s - 1) * Math.PI / 2, n = 2 / 5.2
  const m2 = Math.max(mid, bot + 0.02)
  return [x, m2 + (top - m2) * Math.pow(Math.sin(a), n) + 0.022 * Math.pow(Math.sin(a), 6), w * Math.pow(Math.cos(a), n)]
}
// ---- cabin surface
const roofY = curve([[-1.62, 0.99], [-1.35, 1.12], [-1.0, 1.3], [-0.7, 1.39], [-0.3, 1.425], [0.05, 1.405], [0.28, 1.345], [0.6, 1.17], [0.98, 0.955]])
const cabW = curve([[-1.62, 0.7], [-1.2, 0.77], [-0.4, 0.8], [0.4, 0.79], [0.98, 0.72]])
const cabinPoint = (x, a) => {
  const base = topY(x) - 0.03, h = Math.max(0.001, roofY(x) - base), n = 2 / 3.6
  const lean = 1 - 0.2 * clamp(h / 0.46) * Math.sin(a)
  return [x, base + h * Math.pow(Math.sin(a), n), cabW(x) * lean * Math.pow(Math.cos(a), n)]
}

// Build a mesh per material from a grid of surface points, mirrored to both sides.
const surface = (xs, us, point, pick) => {
  const nX = xs.length, nU = us.length, pos = [], idx = {}
  for (const side of [1, -1]) for (const x of xs) for (const u of us) { const [a, b, c] = point(x, u); pos.push(a, b, c * side) }
  for (const s of [0, 1]) for (let i = 0; i < nX - 1; i++) for (let j = 0; j < nU - 1; j++) {
    const name = pick((xs[i] + xs[i + 1]) / 2, (us[j] + us[j + 1]) / 2, s ? -1 : 1)
    if (!name) continue
    const o = s * nX * nU, A = o + i * nU + j, B = A + 1, C = A + nU, D = C + 1
    ;(idx[name] ??= []).push(...(s ? [A, B, C, B, D, C] : [A, C, B, B, C, D]))
  }
  const base = new THREE.BufferGeometry()
  base.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  base.setIndex(Object.values(idx).flat())
  base.computeVertexNormals()
  // weld normals on the centre line so the two halves read as one panel
  const nrm = base.attributes.normal
  for (let i = 0; i < nX; i++) {
    const a = i * nU + nU - 1, b = a + nX * nU
    const v = new THREE.Vector3(nrm.getX(a) + nrm.getX(b), nrm.getY(a) + nrm.getY(b), 0).normalize()
    nrm.setXYZ(a, v.x, v.y, 0); nrm.setXYZ(b, v.x, v.y, 0)
  }
  return Object.fromEntries(Object.entries(idx).map(([k, list]) => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', base.attributes.position); g.setAttribute('normal', nrm); g.setIndex(list)
    return [k, g]
  }))
}
const steps = (a, b, d) => Array.from({ length: Math.round((b - a) / d) + 1 }, (_, i, ) => a + (b - a) * i / Math.round((b - a) / d))

const PAINTS = { white: 0xf4f4f1, black: 0x17181b, silver: 0xa9adb3, gray: 0x55595f, blue: 0x1c4c9c, red: 0xa8161b, green: 0x24503c, tan: 0xb9a383 }
export const paintNames = Object.keys(PAINTS)

const materials = () => {
  const std = (color, roughness, metalness, more) => new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 1, ...more })
  return {
    paint: new THREE.MeshPhysicalMaterial({ color: PAINTS.white, roughness: 0.42, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.06, side: THREE.DoubleSide }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0d1216, roughness: 0.05, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.8, side: THREE.DoubleSide }),
    trim: std(0x121315, 0.55, 0.1, { side: THREE.DoubleSide }), lamp: std(0xffffff, 0.12, 0.1, { emissive: 0xeaf1ff, emissiveIntensity: 0.9, side: THREE.DoubleSide }),
    lens: std(0x2b3138, 0.08, 0.3, { side: THREE.DoubleSide }),
    tail: std(0xb30d12, 0.2, 0, { emissive: 0x8f0508, emissiveIntensity: 0.45, side: THREE.DoubleSide }),
    rubber: std(0x1a1b1c, 0.88, 0), alloy: std(0xc9ccd0, 0.28, 0.9), steel: std(0x9b9fa5, 0.38, 0.85), dark: std(0x222427, 0.75, 0.2),
    black: std(0x0f1011, 0.5, 0.05), cast: std(0x6c7075, 0.6, 0.6), red: std(0xc3161c, 0.4, 0.1), yellow: std(0xf2b600, 0.45, 0), blue: std(0x1f5fbf, 0.45, 0),
    milky: new THREE.MeshPhysicalMaterial({ color: 0xf3f1e6, roughness: 0.4, transparent: true, opacity: 0.55, depthWrite: false }),
    coolant: std(0xe8527f, 0.3, 0), amber: std(0xd9a441, 0.3, 0), seat: std(0x3a3d42, 0.9, 0), rust: std(0x7d6a5c, 0.7, 0.5)
  }
}

// ---- small shape helpers
const box = (w, h, d, r = 0.012) => {
  const s = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r
  s.absarc(x, y, r, 0, Math.PI / 2); s.absarc(-x, y, r, Math.PI / 2, Math.PI); s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5); s.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2)
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * r), bevelEnabled: true, bevelSize: r * 0.6, bevelThickness: r, bevelSegments: 2, curveSegments: 4 })
  g.translate(0, 0, -(d - 2 * r) / 2)
  return g
}
const cyl = (r, h, seg = 28, r2 = r) => new THREE.CylinderGeometry(r2, r, h, seg)
const pipe = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 48, r, 10)
const add = (parent, geo, mat, p = [0, 0, 0], rot = [0, 0, 0]) => {
  const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.rotation.set(...rot); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m
}

const buildWheel = (M, x, side) => {
  const g = new THREE.Group(), parts = {}
  const mk = n => { const q = new THREE.Group(); g.add(q); parts[n] = q; return q }
  const tyre = mk('tire'), rim = mk('rim'), brake = mk('pads'), lugs = mk('lugs')
  const pr = [[0.222, -0.1], [0.262, -0.112], [0.31, -0.108], [0.33, -0.085], [0.335, -0.05], [0.335, 0.05], [0.33, 0.085], [0.31, 0.108], [0.262, 0.112], [0.222, 0.1]].map(([r, y]) => new THREE.Vector2(r, y))
  add(tyre, new THREE.LatheGeometry(pr, 56), M.rubber, [0, 0, 0], [Math.PI / 2, 0, 0])
  for (const z of [-0.045, 0, 0.045]) add(tyre, new THREE.TorusGeometry(0.3355, 0.003, 4, 56), M.black, [0, 0, z])
  add(rim, new THREE.CylinderGeometry(0.224, 0.224, 0.19, 48, 1, true), Object.assign(M.alloy.clone(), { side: THREE.DoubleSide }), [0, 0, 0], [Math.PI / 2, 0, 0])
  add(rim, new THREE.TorusGeometry(0.222, 0.009, 8, 56), M.alloy, [0, 0, 0.096])
  const sp = new THREE.Shape(); sp.moveTo(-0.03, 0.04); sp.lineTo(-0.017, 0.222); sp.lineTo(0.017, 0.222); sp.lineTo(0.03, 0.04)
  const spoke = new THREE.ExtrudeGeometry(sp, { depth: 0.018, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.005, bevelSegments: 2 })
  for (let i = 0; i < 10; i++) add(rim, spoke, M.alloy, [0, 0, 0.066], [0, 0, i * Math.PI / 5])
  add(rim, cyl(0.062, 0.03, 32), M.alloy, [0, 0, 0.078], [Math.PI / 2, 0, 0]); add(rim, cyl(0.026, 0.012, 24), M.trim, [0, 0, 0.098], [Math.PI / 2, 0, 0])
  for (let i = 0; i < 5; i++) add(lugs, cyl(0.0095, 0.02, 6), M.steel, [0.045 * Math.cos(i * 1.2566), 0.045 * Math.sin(i * 1.2566), 0.1], [Math.PI / 2, 0, 0])
  add(brake, cyl(0.165, 0.022, 48), M.steel, [0, 0, 0.012], [Math.PI / 2, 0, 0]); add(brake, cyl(0.085, 0.05, 32), M.cast, [0, 0, 0.02], [Math.PI / 2, 0, 0])
  const cal = new THREE.Shape(); cal.absarc(0, 0, 0.182, -0.5, 0.5); cal.absarc(0, 0, 0.1, 0.5, -0.5, true)
  add(brake, new THREE.ExtrudeGeometry(cal, { depth: 0.066, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 2 }), M.cast, [0, 0, -0.02], [0, 0, x > 0 ? Math.PI : 0])
  g.position.set(x, WHEEL_R, TRACK * side); if (side < 0) g.rotation.y = Math.PI
  return { g, parts }
}

export const createCar = host => {
  if (typeof THREE === 'undefined') return null
  let renderer
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }) } catch { return null }
  const small = matchMedia('(max-width:700px)').matches, calm = matchMedia('(prefers-reduced-motion:reduce)').matches
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.75 : 2))
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92
  const cv = renderer.domElement; cv.setAttribute('aria-hidden', 'true'); host.prepend(cv)
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.05, 60), M = materials()

  // studio light: a dark room with a few softboxes, baked once into reflections
  {
    const room = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer)
    room.background = new THREE.Color(0x6d6a60)
    const panel = (w, h, p, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i, i), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); room.add(m) }
    panel(9, 3, [0, 7, 0], 5); panel(10, 1.4, [0, 3, 7], 3.4); panel(10, 1.4, [0, 3, -7], 3.4); panel(3, 3, [8, 3, 2], 2.4); panel(3, 3, [-8, 3, -2], 1.6)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ color: 0x6b5f40 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -1.5; room.add(floor)
    scene.environment = pm.fromScene(room, 0.03).texture; pm.dispose()
  }
  const sun = new THREE.DirectionalLight(0xfff6e6, 1.5); sun.position.set(2.4, 5.5, 3); sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 7; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 2.6, bottom: -2.6, near: 1, far: 12 }); scene.add(sun)

  // ground: soft cast shadow plus a dark contact patch, so the car sits on the floor
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: 0.2 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground)
  {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 14, 64, 64, 62)
    g.addColorStop(0, 'rgba(30,20,0,.85)'); g.addColorStop(0.55, 'rgba(30,20,0,.55)'); g.addColorStop(1, 'rgba(30,20,0,0)'); x.setTransform(2, 0, 0, 1, 0, 0); x.fillStyle = g; x.fillRect(0, 0, 128, 128)
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5.3, 2.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.004; m.renderOrder = -1; scene.add(m)
  }

  const car = new THREE.Group(); scene.add(car)
  const parts = {} // id -> group
  const P = id => { if (!parts[id]) { parts[id] = new THREE.Group(); parts[id].userData.part = id; car.add(parts[id]) } return parts[id] }
  const shell = new THREE.Group(), cabin = new THREE.Group(), hood = new THREE.Group(), inside = new THREE.Group(); car.add(shell, cabin, hood, inside)

  // ---- outer body
  {
    const xs = [...new Set([...steps(-2.3, -2.1, 0.02), ...steps(-2.1, -1.8, 0.05), ...steps(-1.78, -0.94, 0.02), ...steps(-0.9, 0.9, 0.09), HOOD.from, ...steps(0.98, 1.82, 0.02), ...steps(1.86, 2.0, 0.04), HOOD.to, ...steps(2.05, 2.3, 0.0125)].map(v => +v.toFixed(4)))].sort((a, b) => a - b)
    const us = [...steps(0, 1, 0.1), ...steps(1.03, 1.45, 0.035), ...steps(1.5, 1.95, 0.075), 2]
    const hoodAt = 1.3
    const g = surface(xs, us, bodyPoint, (x, s) => {
      if (x > HOOD.from && x < HOOD.to && s > hoodAt) return 'hood'
      if (x > 1.96 && x < 2.262 && s > 0.99 && s < 1.21) return s > 1.06 && s < 1.1 ? 'lamp' : 'lens'
      if (x > 2.262) return 'trim'
      if (x < -2.12 && s > 0.98 && s < 1.27) return 'tail'
      if (s < 0.12 && x > -2.2 && x < 2.2) return 'trim'
      return 'paint'
    })
    for (const k of ['paint', 'lamp', 'lens', 'tail', 'trim']) if (g[k]) add(shell, g[k], M[k])
    hood.position.set(HOOD.from, topY(HOOD.from), 0)
    add(hood, g.hood.clone().translate(-HOOD.from, -topY(HOOD.from), 0), M.paint)
    add(hood, g.hood.clone().translate(-HOOD.from, -topY(HOOD.from) - 0.018, 0).scale(0.97, 1, 0.95), Object.assign(M.dark.clone(), { side: THREE.DoubleSide, envMapIntensity: 0.35 }))
    // end caps
    for (const [x, mat] of [[2.3, M.trim], [-2.3, M.paint]]) {
      const pts = us.map(u => bodyPoint(x, u)), s = new THREE.Shape(); pts.forEach((p, i) => i ? s.lineTo(p[2], p[1]) : s.moveTo(p[2], p[1])); [...pts].reverse().forEach(p => s.lineTo(-p[2], p[1]))
      add(shell, new THREE.ShapeGeometry(s), Object.assign(mat.clone(), { side: THREE.DoubleSide }), [x, 0, 0], [0, x > 0 ? Math.PI / 2 : -Math.PI / 2, 0]).userData.cap = mat === M.paint
    }
    // seams, handles, mirrors, plates
    const seam = (x, a, b) => { for (const z of [1, -1]) add(shell, pipe(steps(0, 1, 0.1).map(t => { const q = bodyPoint(x + (a === 0.1 ? 0 : 0), lerp(a, b, t)); return [q[0], q[1], (q[2] + 0.001) * z] }), 0.0035), M.trim) }
    seam(0.84, 0.12, 1.2); seam(-0.22, 0.12, 1.2); seam(-0.93, 0.95, 1.2)
    { const q = steps(1.12, 2, 0.08).map(u => bodyPoint(-1.66, u)); for (const z of [1, -1]) add(shell, pipe(q.map(p => [p[0], p[1] + 0.001, p[2] * z]), 0.003), M.trim) }
    for (const z of [1, -1]) {
      for (const x of [0.03, -0.78]) { const q = bodyPoint(x, 1.05); add(shell, box(0.17, 0.028, 0.03, 0.01), M.paint, [x, q[1], (q[2] + 0.012) * z]) }
      add(shell, box(0.12, 0.1, 0.17, 0.03), M.paint, [0.62, 1.05, 0.93 * z]); add(shell, box(0.05, 0.03, 0.12, 0.01), M.trim, [0.64, 1.0, 0.84 * z])
    }
    add(shell, box(0.012, 0.11, 0.32, 0.005), M.lamp.clone(), [-2.312, 0.6, 0]).material.emissiveIntensity = 0
    add(shell, new THREE.TorusGeometry(0.045, 0.007, 8, 32), M.alloy, [2.306, 0.6, 0], [0, Math.PI / 2, 0])
    { // hood outline
      const at = (x, u, z) => { const q = bodyPoint(x, u); return [q[0], q[1] + 0.0015, q[2] * z] }
      for (const z of [1, -1]) add(shell, pipe(steps(HOOD.from, HOOD.to, 0.09).map(x => at(x, 1.3, z)), 0.003), M.trim)
      for (const x of [HOOD.from, HOOD.to]) add(shell, pipe([...steps(1.3, 2, 0.1).map(u => at(x, u, 1)), ...steps(1.3, 1.9, 0.1).reverse().map(u => at(x, u, -1))], 0.003), M.trim)
    }
    for (const y of [0.42, 0.47, 0.52]) add(shell, box(0.01, 0.006, 0.9, 0.002), M.steel, [2.303, y, 0])
    // inner arches and a dark floor so you can't see through the shell
    for (const x of Object.values(WHEEL_X)) for (const z of [1, -1]) add(shell, new THREE.CylinderGeometry(ARCH_R + 0.006, ARCH_R + 0.006, 0.36, 40, 1, true, Math.PI / 2, Math.PI), Object.assign(M.black.clone(), { side: THREE.DoubleSide }), [x, WHEEL_R, 0.665 * z], [Math.PI / 2, 0, 0]).castShadow = false
  }
  // ---- cabin: glass, pillars, roof
  {
    const xs = steps(-1.62, 0.98, 0.026), us = steps(0, 1, 0.05).map(t => t * Math.PI / 2)
    const g = surface(xs, us, cabinPoint, (x, a) => {
      const d = a * 180 / Math.PI
      if (x > 0.22) return d > 49.5 ? 'glass' : d > 36 ? 'paint' : x < 0.72 ? 'glass' : 'trim'
      if (x < -0.92) return d > 54 && x > -1.52 ? 'glass' : 'paint'
      if (d > 45) return 'paint'
      if (x > -0.27 && x < -0.17) return 'trim'
      return d > 40.5 ? 'trim' : 'glass'
    })
    for (const k of Object.keys(g)) { const m = add(cabin, g[k], M[k]); if (k === 'glass') m.renderOrder = 3 }
  }
  // ---- floor and engine bay tub
  add(inside, box(2.5, 0.03, 1.4, 0.01), M.dark, [-0.35, 0.31, 0]); add(inside, box(0.03, 0.55, 1.42, 0.01), M.dark, [0.9, 0.62, 0]); add(inside, box(1.1, 0.02, 1.0, 0.008), M.dark, [1.46, 0.25, 0]); add(inside, box(0.9, 0.02, 1.2, 0.008), M.dark, [-1.8, 0.4, 0])
  for (const z of [1, -1]) add(inside, box(1.05, 0.05, 0.05, 0.01), M.dark, [1.45, 0.5, 0.45 * z])

  // ---- under the hood
  {
    const b = P('battery'); add(b, box(0.25, 0.17, 0.17), M.black, [1.24, 0.71, -0.55]); add(b, box(0.255, 0.03, 0.175, 0.008), M.dark, [1.24, 0.8, -0.55])
    add(b, cyl(0.013, 0.03), M.steel, [1.16, 0.825, -0.5]); add(b, cyl(0.013, 0.03), M.steel, [1.32, 0.825, -0.5]); add(b, box(0.05, 0.028, 0.05, 0.008), M.red, [1.16, 0.838, -0.5]); add(b, box(0.05, 0.028, 0.05, 0.008), M.black, [1.32, 0.838, -0.5])
    add(b, pipe([[1.16, 0.84, -0.5], [1.1, 0.85, -0.42], [1.05, 0.76, -0.36], [1.1, 0.6, -0.3]], 0.011), M.red); add(b, pipe([[1.32, 0.84, -0.5], [1.4, 0.84, -0.46], [1.48, 0.72, -0.5], [1.5, 0.55, -0.5]], 0.011), M.black)
    const e = P('engine'); add(e, box(0.42, 0.3, 0.5, 0.03), M.cast, [1.42, 0.55, 0.02]); add(e, box(0.34, 0.075, 0.5, 0.025), M.dark, [1.42, 0.745, 0.02])
    for (let i = 0; i < 4; i++) add(e, box(0.05, 0.02, 0.085, 0.008), M.black, [1.42, 0.79, -0.15 + i * 0.115]); for (const x of [1.31, 1.53]) add(e, box(0.022, 0.018, 0.44, 0.006), M.alloy, [x, 0.787, 0.02])
    const oc = P('oilcap'); add(oc, cyl(0.03, 0.026), M.yellow, [1.36, 0.808, 0.235])
    const d = P('dipstick'); add(d, cyl(0.004, 0.32, 10), M.steel, [1.68, 0.67, -0.12], [0, 0, 0.06]); add(d, new THREE.TorusGeometry(0.024, 0.006, 10, 28), M.yellow, [1.67, 0.85, -0.12], [0, 0.5, 0])
    const c = P('coolant'); add(c, box(0.17, 0.085, 0.2, 0.02), M.coolant, [1.24, 0.7, 0.55]); add(c, box(0.18, 0.17, 0.21, 0.025), M.milky, [1.24, 0.735, 0.55]).castShadow = false; add(c, cyl(0.032, 0.032), M.black, [1.24, 0.838, 0.55])
    const bf = P('brakefluid'); add(bf, box(0.1, 0.045, 0.075, 0.012), M.amber, [0.99, 0.755, -0.42]); add(bf, box(0.11, 0.085, 0.085, 0.014), M.milky, [0.99, 0.775, -0.42]).castShadow = false; add(bf, cyl(0.027, 0.024), M.black, [0.99, 0.83, -0.42]); add(bf, cyl(0.03, 0.15), M.cast, [1.0, 0.71, -0.42], [0, 0, Math.PI / 2])
    const w = P('washer'); add(w, box(0.12, 0.12, 0.1, 0.018), M.milky, [1.72, 0.66, 0.55]).castShadow = false; add(w, cyl(0.03, 0.02), M.blue, [1.72, 0.735, 0.55])
    const af = P('airfilter'); add(af, box(0.24, 0.12, 0.2, 0.025), M.black, [1.62, 0.67, -0.5]); add(af, pipe([[1.6, 0.7, -0.4], [1.6, 0.76, -0.26], [1.5, 0.76, -0.2]], 0.034), M.dark)
    const fb = P('fusebox'); add(fb, box(0.16, 0.07, 0.12, 0.015), M.black, [1.02, 0.79, 0.52]); add(fb, box(0.13, 0.008, 0.09, 0.003), M.dark, [1.02, 0.829, 0.52])
    const r = P('radiator'); add(r, box(0.05, 0.36, 1.02, 0.012), M.cast, [2.02, 0.54, 0]); for (let i = 0; i < 26; i++) add(r, box(0.006, 0.33, 0.004, 0.0015), M.steel, [1.992, 0.54, -0.48 + i * 0.0384])
    add(r, pipe([[1.98, 0.7, 0.34], [1.86, 0.76, 0.34], [1.7, 0.73, 0.26], [1.6, 0.7, 0.18]], 0.021), M.black); add(r, pipe([[2.0, 0.71, 0.44], [1.8, 0.78, 0.52], [1.45, 0.8, 0.5], [1.32, 0.76, 0.52]], 0.008), M.black)
    const f = P('fan'); add(f, new THREE.TorusGeometry(0.155, 0.013, 10, 40), M.black, [1.925, 0.54, 0], [0, Math.PI / 2, 0]); add(f, cyl(0.045, 0.05), M.black, [1.925, 0.54, 0], [0, 0, Math.PI / 2])
    for (let i = 0; i < 7; i++) { const bl = add(f, box(0.012, 0.115, 0.055, 0.005), M.dark, [1.925, 0.54, 0]); bl.rotation.order = 'XYZ'; bl.rotation.x = i * 0.8976; bl.translateY(0.092); bl.rotateY(0.5) }
    const bt = P('belt'), pul = [[1.42, 0.45, 0.07], [1.55, 0.66, 0.045], [1.3, 0.66, 0.05]]
    pul.forEach(([x, y, q]) => add(bt, cyl(q, 0.03, 32), M.steel, [x, y, 0.315], [Math.PI / 2, 0, 0]))
    add(bt, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[1.35, 0.42], [1.42, 0.375], [1.495, 0.42], [1.6, 0.65], [1.55, 0.708], [1.3, 0.713], [1.247, 0.66]].map(p => new THREE.Vector3(p[0], p[1], 0.318)), true, 'catmullrom', 0.6), 70, 0.009, 6, true), M.black)
    const al = P('alternator'); add(al, cyl(0.062, 0.12), M.alloy, [1.55, 0.66, 0.23], [Math.PI / 2, 0, 0])
    const st = P('starter'); add(st, cyl(0.042, 0.17), M.steel, [1.2, 0.42, -0.14], [Math.PI / 2, 0, 0]); add(st, cyl(0.024, 0.11), M.black, [1.2, 0.485, -0.13], [Math.PI / 2, 0, 0])
  }
  // ---- underneath
  {
    const ex = P('exhaust'); add(ex, pipe([[1.2, 0.42, 0.1], [0.98, 0.27, 0.14], [0.6, 0.235, 0.16], [-0.3, 0.235, 0.16], [-1.0, 0.25, 0.2], [-1.45, 0.29, 0.36], [-1.75, 0.27, 0.4]], 0.026), M.steel); add(ex, box(0.42, 0.13, 0.26, 0.05), M.steel, [-1.86, 0.29, 0.34]); add(ex, pipe([[-2.05, 0.29, 0.42], [-2.2, 0.285, 0.44], [-2.34, 0.285, 0.44]], 0.03), M.alloy)
    const ct = P('catalytic'); const cg = add(ct, new THREE.SphereGeometry(0.085, 32, 20), M.rust, [0.42, 0.235, 0.16]); cg.scale.set(2, 0.8, 1.2)
    const tk = P('fueltank'); add(tk, box(0.55, 0.16, 0.85, 0.05), M.black, [-0.92, 0.35, -0.1]); add(tk, pipe([[-1.1, 0.4, -0.45], [-1.45, 0.62, -0.7], [-1.62, 0.78, -0.83]], 0.022), M.dark)
    const gc = P('gascap'); { const q = bodyPoint(-1.62, 1.08); add(gc, cyl(0.075, 0.008, 36), M.paint, [-1.62, q[1], -(q[2] + 0.001)], [Math.PI / 2, 0, 0]); add(gc, new THREE.TorusGeometry(0.076, 0.0035, 8, 40), M.trim, [-1.62, q[1], -(q[2] + 0.003)]) }
    const tr = P('transmission'); add(tr, cyl(0.17, 0.2, 32, 0.12), M.cast, [1.42, 0.5, -0.3], [-Math.PI / 2, 0, 0]); add(tr, box(0.3, 0.06, 0.24, 0.02), M.dark, [1.42, 0.33, -0.28])
    const cv2 = P('cvjoint'); for (const z of [1, -1]) { add(cv2, cyl(0.016, 0.42), M.steel, [1.4, 0.335, 0.42 * z], [Math.PI / 2, 0, 0]); add(cv2, cyl(0.045, 0.1, 24, 0.024), M.black, [1.4, 0.335, 0.62 * z], [z * -Math.PI / 2, 0, 0]) }
    const su = P('suspension'); for (const x of Object.values(WHEEL_X)) for (const z of [1, -1]) {
      const coil = []; for (let i = 0; i <= 90; i++) { const a = i / 90 * Math.PI * 11; coil.push([x + 0.052 * Math.cos(a), 0.5 + i / 90 * 0.25, 0.56 * z + 0.052 * Math.sin(a)]) }
      add(su, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil.map(p => new THREE.Vector3(...p))), 220, 0.0075, 6), M.steel); add(su, cyl(0.02, 0.48), M.black, [x, 0.55, 0.56 * z]); add(su, box(0.06, 0.03, 0.34, 0.01), M.cast, [x, 0.27, 0.45 * z])
    }
    const rk = P('steering'); add(rk, cyl(0.022, 1.0), M.steel, [1.12, 0.36, 0], [Math.PI / 2, 0, 0])
  }
  // ---- inside
  {
    const seat = (x, z, w) => { add(inside, box(0.48, 0.13, w, 0.045), M.seat, [x, 0.5, z]); add(inside, box(0.13, 0.56, w, 0.05), M.seat, [x - 0.25, 0.78, z], [0, 0, 0.2]); add(inside, box(0.09, 0.13, w * 0.5, 0.035), M.seat, [x - 0.34, 1.12, z], [0, 0, 0.2]) }
    seat(0.0, -0.37, 0.48); seat(0.0, 0.37, 0.48); seat(-0.85, 0, 1.2)
    const ds = P('dashboard'); add(ds, box(0.3, 0.19, 1.42, 0.05), M.black, [0.68, 0.84, 0]); add(ds, box(0.02, 0.075, 0.26, 0.01), M.lamp.clone(), [0.525, 0.9, -0.37]).material.emissive.set(0x2c4a60); add(ds, box(0.02, 0.1, 0.2, 0.01), M.trim, [0.525, 0.86, 0.02])
    const sw = P('steeringwheel'); add(sw, new THREE.TorusGeometry(0.165, 0.015, 12, 48), M.trim, [0.4, 0.87, -0.37], [0, Math.PI / 2 , 0]); add(sw, box(0.03, 0.05, 0.3, 0.012), M.trim, [0.41, 0.87, -0.37]); add(sw, cyl(0.02, 0.18), M.black, [0.49, 0.85, -0.37], [0, 0, Math.PI / 2])
    const sb = P('startbutton'); add(sb, cyl(0.02, 0.014), M.alloy, [0.522, 0.83, -0.16], [0, 0, Math.PI / 2]); add(sb, cyl(0.015, 0.018), M.red, [0.52, 0.83, -0.16], [0, 0, Math.PI / 2])
    const pd = P('brakepedal'); add(pd, box(0.018, 0.065, 0.12, 0.008), M.steel, [0.6, 0.47, -0.36], [0, 0, 0.5]); add(pd, cyl(0.009, 0.22, 10), M.steel, [0.655, 0.57, -0.36], [0, 0, -0.45])
    const sh = P('shifter'); add(sh, cyl(0.011, 0.14), M.steel, [0.24, 0.62, -0.02]); add(sh, new THREE.SphereGeometry(0.03, 20, 14), M.trim, [0.24, 0.7, -0.02]); add(sh, box(0.42, 0.13, 0.16, 0.03), M.black, [0.24, 0.5, -0.02])
    const pb = P('parkingbrake'); add(pb, box(0.25, 0.026, 0.032, 0.01), M.trim, [-0.02, 0.61, 0.0], [0, 0, 0.12])
    const ob = P('obd'); add(ob, box(0.024, 0.032, 0.062, 0.006), M.blue, [0.535, 0.7, -0.5])
    const cf = P('cabinfilter'); add(cf, box(0.045, 0.17, 0.24, 0.008), M.milky.clone(), [0.7, 0.68, 0.4]).material.opacity = 0.95; for (let i = 0; i < 9; i++) add(cf, box(0.05, 0.006, 0.23, 0.002), M.steel, [0.7, 0.605 + i * 0.019, 0.4])
    const tk = P('trunk'); add(tk, box(0.66, 0.02, 1.1, 0.008), M.dark, [-1.75, 0.6, 0])
  }
  const wheels = [[WHEEL_X.front, 1], [WHEEL_X.front, -1], [WHEEL_X.rear, 1], [WHEEL_X.rear, -1]].map(([x, z]) => buildWheel(M, x, z))
  for (const w of wheels) { car.add(w.g); for (const [k, g] of Object.entries(w.parts)) g.userData.part = k === 'rim' ? 'tire' : k }
  for (const id of ['tire', 'pads', 'lugs']) parts[id] = wheels[0].parts[id]
  hood.userData.part = 'hood'; parts.hood = hood

  // ---- where the camera goes for each part. az/el in degrees (0 = from the front), d = distance, look = x-ray mode
  const V = (az, el, d, mode) => ({ az, el, d, mode })
  const HOODV = V(28, 52, 2.0, 'hood'), UNDER = V(62, 14, 3.3, 'under'), IN = V(212, 28, 2.5, 'xray'), WH = V(66, 8, 1.9, 'none')
  const VIEW = {
    battery: V(-30, 48, 1.9, 'hood'), engine: HOODV, oilcap: V(35, 55, 1.6, 'hood'), dipstick: V(8, 42, 1.5, 'hood'), coolant: V(52, 40, 1.8, 'hoodx'), brakefluid: V(-44, 42, 1.6, 'hoodx'), washer: V(40, 45, 1.7, 'hood'), airfilter: V(-26, 48, 1.8, 'hood'), fusebox: V(48, 44, 1.7, 'hoodx'),
    radiator: V(28, 26, 2.5, 'xray'), fan: V(146, 34, 2.1, 'under'), belt: V(64, 24, 1.9, 'under'), alternator: V(64, 28, 1.9, 'under'), starter: V(-74, 18, 1.9, 'under'), hood: V(34, 24, 5.4, 'hood'),
    exhaust: UNDER, catalytic: V(60, 16, 2.4, 'under'), fueltank: V(-116, 14, 2.9, 'under'), gascap: V(-112, 14, 2.6, 'none'), transmission: V(-62, 16, 2.4, 'under'), cvjoint: V(50, 16, 2.1, 'under'), suspension: V(44, 18, 2.3, 'under'), steering: V(30, 24, 2.4, 'under'),
    dashboard: IN, steeringwheel: V(205, 26, 2.1, 'xray'), startbutton: V(196, 20, 1.6, 'under'), brakepedal: V(-124, 22, 1.9, 'under'), shifter: V(150, 38, 1.8, 'under'), parkingbrake: V(150, 40, 1.8, 'under'), obd: V(214, 12, 1.8, 'under'), cabinfilter: V(156, 24, 2.2, 'under'), trunk: V(150, 30, 4.4, 'xray'),
    tire: WH, lugs: V(74, 6, 1.25, 'none'), pads: V(62, 8, 1.35, 'wheel')
  }
  const HOME = () => ({ az: 38, el: 13, d: 6.3, t: new THREE.Vector3(0, 0.6, 0) })
  const state = { ...HOME(), hood: 0, xray: 0, rim: 0, hx: 0, inn: 0 }
  let from = null, to = null, t0 = 0, dur = 1, active = null, onPick = null, dirty = 3, pulseUntil = 0, userXray = false, seen = true, raf = 0, w = 0, h = 0, spin = calm ? 0 : 1
  const label = document.createElement('div'); label.className = 'pin'; label.hidden = true; host.append(label)

  // each part gets its own copy of its materials so it can glow alone
  const own = new Map(), HOT = new THREE.Color(0xd8200e)
  const glowMats = id => {
    if (own.has(id)) return own.get(id)
    const list = [], groups = ['tire', 'pads', 'lugs'].includes(id) ? wheels.map(x => x.parts[id]) : [parts[id]]
    groups.forEach(g => g.traverse(o => { if (o.isMesh) { o.material.userData = { e: o.material.emissive.clone(), i: o.material.emissiveIntensity, c: o.material.color.clone() }; list.push(o.material) } }))
    own.set(id, list); return list
  }
  const glow = (id, k) => glowMats(id).forEach(m => { const { e, i, c } = m.userData; m.emissive.copy(e).lerp(new THREE.Color(0xff2a12), k); m.emissiveIntensity = lerp(i, 1.05, k); m.color.copy(c).lerp(HOT, k * 0.8) })
  const see = (group, o, floor = 0.07) => group.traverse(m => {
    if (!m.isMesh) return
    const mat = m.material; m.userData.op ??= mat.opacity; m.userData.tr ??= mat.transparent
    if (!m.userData.solo) { m.material = mat.clone(); m.userData.solo = true; if (mat === M.paint || m.userData.cap) paintMats.push(m.material) }
    const x = m.material, tr = m.userData.tr || o > 0.01; if (x.transparent !== tr) { x.transparent = tr; x.needsUpdate = true } x.opacity = lerp(m.userData.op, Math.min(floor, m.userData.op), o); x.depthWrite = o < 0.5; m.castShadow = o < 0.5
  })
  const paintMats = [M.paint]
  ;[shell, cabin, hood, inside].forEach(g => see(g, 0))
  Object.values(parts).forEach(g => { if (g !== hood) see(g, 0) }); wheels.forEach(x => see(x.g, 0))
  const SPOT = { suspension: [1.4, 0.6, 0.56], cvjoint: [1.4, 0.34, 0.5], exhaust: [-0.7, 0.26, 0.2] }

  const apply = () => {
    const a = state.az * Math.PI / 180, e = state.el * Math.PI / 180
    cam.position.set(state.t.x + state.d * Math.cos(e) * Math.cos(a), Math.max(0.05, state.t.y + state.d * Math.sin(e)), state.t.z + state.d * Math.cos(e) * Math.sin(a)); cam.lookAt(state.t)
    hood.rotation.z = state.hood * 1.02
    see(shell, state.xray); see(hood, Math.max(state.xray, state.hx)); see(cabin, state.xray); see(inside, state.inn); 
    for (const [id, g] of Object.entries(parts)) if (g !== hood && !['tire', 'pads', 'lugs'].includes(id)) see(g, id === active ? 0 : state.inn, 0.16)
    wheels.forEach(x => { for (const [k, g] of Object.entries(x.parts)) see(g, k === 'rim' ? Math.max(state.rim, state.inn) : state.inn, k === 'rim' ? 0.1 : 0.2) })
  }
  const SHORT = 400
  const fit = () => { // pull back on tall narrow screens so the whole car stays in frame
    const r = host.getBoundingClientRect(); if (!r.width || !r.height) return
    w = r.width; h = r.height; renderer.setSize(w, h, false); cam.aspect = w / h
    if (h < SHORT) cam.setViewOffset(w, h, 0, 20, w, h); else cam.clearViewOffset() // phones: sit above the buttons
    cam.updateProjectionMatrix(); dirty = 3; kick()
  }
  const room = d => d * Math.max(1, 1.5 / Math.max(0.55, cam.aspect)) * (h && h < SHORT ? 1.22 : 1)
  const go = (next, ms = 1100) => {
    from = { ...state, t: state.t.clone() }; to = { ...state, ...next }
    to.az = from.az + ((((to.az - from.az) % 360) + 540) % 360 - 180); t0 = performance.now(); dur = calm ? 1 : ms; spin = 0; kick()
  }
  const centre = id => SPOT[id] ? new THREE.Vector3(...SPOT[id]) : new THREE.Box3().setFromObject(parts[id]).getCenter(new THREE.Vector3())

  const api = {
    ids: Object.keys(VIEW),
    focus(id, name) {
      if (!parts[id] || !VIEW[id]) return api.reset()
      if (active && active !== id) glow(active, 0)
      active = id
      const v = VIEW[id], c = id === 'hood' ? new THREE.Vector3(1.0, 0.8, 0) : centre(id), m = v.mode
      go({ az: v.az, el: v.el, d: room(v.d), t: c, hood: m === 'hood' || m === 'hoodx' ? 1 : 0, xray: m === 'xray' || m === 'under' || userXray ? 1 : 0, hx: m === 'hoodx' ? 1 : 0, inn: m === 'under' ? 1 : 0, rim: m === 'wheel' ? 1 : 0 })
      label.replaceChildren(Object.assign(document.createElement('b'), { textContent: name || id })); label.hidden = false; pulseUntil = performance.now() + (calm ? 0 : 5200); kick()
    },
    reset() { if (active) glow(active, 0); active = null; label.hidden = true; const q = HOME(); go({ ...q, d: room(q.d), hood: 0, xray: userXray ? 1 : 0, hx: 0, inn: 0, rim: 0 }) },
    setXray(on) { userXray = on; if (active) { const m = VIEW[active].mode; go({ xray: on || m === 'xray' || m === 'under' ? 1 : 0 }, 600) } else go({ xray: on ? 1 : 0 }, 600) },
    openHood(on) { go({ hood: on ? 1 : 0 }, 800) }, isHoodOpen: () => (to || state).hood > 0.5,
    setPaint(n) { paintMats.forEach(m => m.color.set(PAINTS[n] ?? PAINTS.white)); dirty = 2; kick() },
    onPick(fn) { onPick = fn }, turn(deg) { go({ az: state.az + deg }, 500) }, zoom(k) { go({ d: clamp(state.d * k, 0.9, 14) }, 350) },
    stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles }), render: () => { apply(); renderer.shadowMap.needsUpdate = true; renderer.render(scene, cam) }
  }

  const frame = now => {
    raf = 0; if (!seen || document.hidden || !w) return
    let more = false
    if (to) {
      const k = clamp((now - t0) / dur), q = ease(k)
      for (const f of ['az', 'el', 'd', 'hood', 'xray', 'hx', 'inn', 'rim']) state[f] = lerp(from[f], to[f], f === 'hood' ? smooth(k) : q)
      state.t = from.t.clone().lerp(to.t, q)
      if (from.hood !== to.hood || from.xray !== to.xray || k === 1) renderer.shadowMap.needsUpdate = true
      if (k >= 1) to = null; else more = true
      dirty = 2
    } else if (spin) { state.az += 0.12; dirty = 2; more = true; if (state.az > 398) spin = 0 }
    if (active) { const left = pulseUntil - now; glow(active, left > 0 ? 0.55 + 0.45 * Math.sin(now / 210) : 0.75); dirty = Math.max(dirty, 1); if (left > 0) more = true }
    if (dirty > 0) {
      dirty--; apply(); renderer.render(scene, cam)
      if (active) { const p = centre(active === 'hood' ? 'engine' : active).project(cam); label.style.transform = `translate(${clamp((p.x + 1) / 2 * w, 70, w - 70)}px,${clamp((1 - p.y) / 2 * h, 62, h - 20)}px)` }
      if (dirty > 0) more = true
    }
    if (more) kick()
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame) }

  // ---- drag to spin, pinch to zoom, tap to pick
  const pts = new Map(); let moved = 0, gap = 0
  cv.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; spin = 0; to = null; try { cv.setPointerCapture(e.pointerId) } catch { /* pointer already gone */ } })
  cv.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy)
    if (pts.size === 2) { const [a, b] = [...pts.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) state.d = clamp(state.d * gap / g, 0.9, 14); gap = g } else { state.az += dx * 0.4; if (e.pointerType === 'mouse') state.el = clamp(state.el + dy * 0.3, 2, 80) }
    dirty = 2; kick()
  })
  const up = e => {
    const tap = pts.size === 1 && moved < 8 && e.type === 'pointerup'; pts.delete(e.pointerId); gap = 0
    if (!tap || !onPick) return
    const r = cv.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam)
    const hits = ray.intersectObjects(car.children, true), ghost = state.xray > 0.5
    for (const x of hits) {
      let o = x.object, inShell = false; while (o && !o.userData.part) { if (o === shell || o === cabin) inShell = true; o = o.parent }
      if (o?.userData.part && !(ghost && o === hood)) return onPick(o.userData.part)
      if (inShell && !ghost) { const q = x.point; return onPick(q.x < -1.75 ? 'trunk' : q.y > 0.98 ? 'dashboard' : null) }
    }
  }
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up)
  // Keep the same framing when the window changes shape, even in the middle of a camera move.
  // Sizing wipes the canvas and frames stop while the page is in the background, so draw a still right here.
  const refit = () => {
    const first = !w, before = room(1); fit(); if (!w) return
    if (first) { state.d = room(HOME().d); renderer.shadowMap.needsUpdate = true } else {
      const k = room(1) / before; state.d *= k; if (to) { from = { ...from, d: from.d * k }; to = { ...to, d: to.d * k } }
    }
    apply(); renderer.render(scene, cam)
  }
  refit(); new ResizeObserver(refit).observe(host)
  new IntersectionObserver(([x]) => { seen = x.isIntersecting; if (seen) { dirty = 2; kick() } }).observe(host)
  document.addEventListener('visibilitychange', () => { dirty = 2; kick() })
  cv.addEventListener('webglcontextrestored', () => { renderer.shadowMap.needsUpdate = true; dirty = 3; kick() })
  return api
}
