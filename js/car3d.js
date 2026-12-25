// The 3D scene: a student's first car at dusk in an empty lot, hazards blinking.
// createCar(host) loads the car and resolves to {focus, reset, onPick, setPaint, setXray, openHood, ...}.
// Axes: +x is the front of the car, +y is up, -z is the driver's side (US). Units are metres.
import * as T from '../vendor/three.js'

const lerp = (a, b, t) => a + (b - a) * t
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const smooth = t => t * t * (3 - 2 * t)
const RAD = Math.PI / 180
const CORNERS = { fl: 0, fr: 1, rl: 2, rr: 3 }, ON_WHEEL = ['tire', 'lugs', 'pads'] // same order as the wheels in the model
const HOOD_OPEN = 0.98, HOT = new T.Color(0xffa416), AMBER = new T.Color(1, 0.30, 0.012)
export const PAINTS = { white: 0xe9e6dc, black: 0x15171a, silver: 0x9fa6ad, gray: 0x4a4f55, blue: 0x1d4f8c, red: 0x9c1d1f, green: 0x1f5a4a, tan: 0xb39a72 }
export const paintNames = Object.keys(PAINTS)

// Where the camera goes for each part. az/el in degrees (0 = from the front, 90 = passenger side), d = distance.
// mode: hood = open the hood, xray = glass body, under = glass body and the other parts fade too, wheel = fade the rim
const V = (az, el, d, mode = 'none') => ({ az, el, d, mode })
export const VIEW = {
  battery: V(28, 44, 1.45, 'hood'), engine: V(14, 48, 1.75, 'hood'), oilcap: V(24, 44, 1.05, 'hood'), dipstick: V(-6, 34, 1.05, 'hood'), coolant: V(-34, 48, 1.25, 'hood'), brakefluid: V(-22, 50, 1.05, 'hood'), washer: V(36, 48, 1.15, 'hood'), airfilter: V(-14, 48, 1.3, 'hood'), fusebox: V(26, 54, 1.2, 'hood'),
  radiator: V(30, 14, 2.1, 'xray'), fan: V(24, 12, 1.7, 'under'), belt: V(-58, 12, 1.6, 'under'), alternator: V(-46, 16, 1.5, 'under'), starter: V(58, 10, 1.9, 'under'), hood: V(32, 20, 4.4, 'hood'),
  exhaust: V(130, 12, 3.6, 'under'), catalytic: V(112, 14, 2.4, 'under'), fueltank: V(128, 14, 2.6, 'under'), gascap: V(118, 10, 1.7), transmission: V(58, 12, 1.9, 'under'), cvjoint: V(40, 10, 1.9, 'under'), suspension: V(46, 12, 2.0, 'under'), steering: V(26, 20, 2.0, 'under'),
  dashboard: V(180, 13, 0.92, 'cabin'), steeringwheel: V(180, 34, 0.56, 'cabin'), startbutton: V(178, 16, 0.48, 'cabin'), brakepedal: V(150, 27, 0.8, 'foot'), shifter: V(176, 44, 0.66, 'cabin'), parkingbrake: V(182, 68, 0.62, 'cabin'), obd: V(186, 8, 0.6, 'cabin'), cabinfilter: V(158, 24, 1.3, 'under'), trunk: V(152, 26, 3.4, 'trunk'),
  tire: V(62, 7, 1.9), lugs: V(76, 4, 1.0), pads: V(72, 6, 1.3, 'wheel')
}
const SPOT = { dashboard: [0.72, 0.8, -0.12], suspension: [1.36, 0.42, 0.53], cvjoint: [1.37, 0.3, 0.45], exhaust: [-1.1, 0.32, 0.25], catalytic: [-0.08, 0.26, 0.26], engine: [1.55, 0.66, 0], hood: [0.9, 0.75, 0], trunk: [-1.7, 0.7, 0], steering: [1.17, 0.36, 0.1] }

// A see-through body that catches light on its edges, like glass. One dial per group: 0 is solid, 1 is glass.
const glassy = (mat, dial, depth, hot) => {
  mat.userData.dial = dial
  mat.onBeforeCompile = s => {
    s.uniforms.uGlass = dial; s.uniforms.uDepth = depth; s.uniforms.uHot = hot
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uGlass; uniform float uDepth; uniform float uHot;\nvoid main() {').replace('#include <opaque_fragment>', `#include <opaque_fragment>
      { float f = pow(1. - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0., 1.), 2.3);
        vec4 g = vec4(mix(vec3(.05,.13,.20), vec3(.50,.80,1.), f) * (.55 + f), (.010 + f * .30) * uDepth);
        float lum = dot(gl_FragColor.rgb, vec3(.3,.6,.1)); // a warm glow that keeps the detail underneath
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.,.50,.055) * (.16 + lum * 1.7 + f * .9), uHot * .82);
        gl_FragColor = mix(gl_FragColor, g, uGlass); }`)
  }
  mat.customProgramCacheKey = () => 'glassy'
  return mat
}

const image = (url, srgb = true) => new T.TextureLoader().loadAsync(url).then(t => { if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t })
const glowTexture = () => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [s, a] of [[0, 1], [0.12, 0.62], [0.32, 0.22], [0.62, 0.06], [1, 0]]) g.addColorStop(s, `rgba(255,255,255,${a})`)
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t
}
// The car came with someone else's number plate. Paint our own over that corner of the picture.
const plate = map => {
  const im = map.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0)
  const w = im.width / 6, h = im.height / 12; x.save(); x.translate(5 * w, 6 * h + h); x.scale(1, -1)
  x.fillStyle = '#e9e7df'; x.fillRect(2, 2, w - 4, h - 4); x.fillStyle = '#17181a'; x.fillRect(3, 3, w - 6, h * 0.2); x.fillStyle = '#ffd21f'; x.font = `800 ${h * 0.15}px Arial`; x.textAlign = 'center'; x.fillText('NEW DRIVER', w / 2, h * 0.17)
  x.fillStyle = '#1b2f6b'; x.font = `900 ${h * 0.5}px "Arial Narrow",Arial`; x.fillText('1ST CAR', w / 2, h * 0.76, w * 0.86); x.restore()
  const t = new T.CanvasTexture(c); t.flipY = map.flipY; t.colorSpace = T.SRGBColorSpace; t.wrapS = map.wrapS; t.wrapT = map.wrapT; t.anisotropy = 8; return t
}

// Some school laptops and locked-down browsers have no graphics chip to use, so the processor has to draw every dot.
const SOFTWARE = /swiftshader|llvmpipe|softpipe|basic render|software/i, SLOW_MS = 180, STUCK = { frames: 3, ms: 1200 } // that many slow frames in a row, adding up to that long
const drawsInSoftware = () => {
  const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return false
  const more = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); gl.getExtension('WEBGL_lose_context')?.loseContext(); return SOFTWARE.test(name)
}

export const createCar = async host => {
  let renderer; const soft = drawsInSoftware()
  try { renderer = new T.WebGLRenderer({ antialias: !soft, powerPreference: 'high-performance' }) } catch { return null }
  const small = matchMedia('(max-width:900px)').matches, plain = small || soft; let calm = soft || matchMedia('(prefers-reduced-motion:reduce)').matches // calm: drawn when something changes, not all the time
  const loader = new T.GLTFLoader(); loader.setMeshoptDecoder(T.MeshoptDecoder)
  const [gltf, sky, blob] = await Promise.all([loader.loadAsync('assets/car.glb'), image(small ? 'assets/lot-small.webp' : 'assets/lot.webp'), image('assets/shadow.webp')])

  let ratio = soft ? 0.6 : Math.min(devicePixelRatio || 1, small ? 1.75 : 1.6)
  renderer.setPixelRatio(ratio); renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.06
  const cv = renderer.domElement; cv.setAttribute('aria-hidden', 'true')
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, 0.05, 90)

  // ---- the place: a real photo of an empty lot, turned to dusk, with the ground laid flat under the car
  const uSky = { uExp: { value: 1 }, uMood: { value: new T.Color(0, 0, 0) }, uSpin: { value: 0 } }
  const lot = new T.GroundedSkybox(sky, 1.7, 13.5, 128); lot.position.y = 1.7; lot.rotation.y = 3.3; lot.renderOrder = -10; lot.material.fog = false
  lot.material.onBeforeCompile = s => {
    Object.assign(s.uniforms, uSky)
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vP;\nvoid main() {\nvP = position;')
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 vP; uniform float uExp; uniform vec3 uMood;\nvoid main() {').replace('#include <map_fragment>', `
      { vec3 d = normalize(vP); float up = d.y; float soft_ = smoothstep(-.17,-.06,up) * 2.1; // the background falls out of focus
        vec3 c = texture2D(map, vMapUv, soft_).rgb;
        float open_ = smoothstep(.16,.62, dot(c, vec3(.3,.5,.2))); // open sky, not the trees in front of it
        c = pow(c, vec3(1.32)) * vec3(.150,.205,.345);
        float sky = smoothstep(.0,.05,up);
        c *= mix(1., mix(1.25,.34, smoothstep(.0,.62,up)), sky);
        float glow = exp(-max(up,0.) * 7.5) * sky * pow(max(dot(normalize(d.xz), normalize(vec2(.985,-.19))), 0.), 2.2);
        glow *= mix(.10, 1., open_);
        c += vec3(1.,.36,.13) * glow * .62 + vec3(.55,.20,.32) * exp(-max(up,0.) * 4.) * sky * .07 * mix(.3, 1., open_);
        float r = length(vP.xz); float flat_ = 1. - smoothstep(-1.70,-1.3,vP.y);
        c *= mix(1., mix(1.25,.30, smoothstep(1.5,17.,r)), flat_);
        c += uMood * (.10 * exp(-r * .16) * flat_ + .05 * exp(-abs(up) * 9.) * sky);
        diffuseColor.rgb = c * uExp; }`)
  }
  scene.add(lot)
  // light for the car: the same sky, plus a warm strip of sunset, a street light and two soft panels so the paint has something to reflect
  {
    const room = new T.Scene(), pm = new T.PMREMGenerator(renderer), dome = new T.Mesh(new T.SphereGeometry(30, 48, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: `varying vec3 d; void main(){ float u = d.y; vec3 c = mix(vec3(.30,.40,.66), vec3(.055,.09,.21), smoothstep(0.,.75,u));
      c += vec3(1.7,.62,.22) * exp(-abs(u - .03) * 11.) * pow(max(dot(normalize(d.xz), normalize(vec2(.55,-.84))),0.), 1.6);
      c = mix(vec3(.030,.034,.045), c, smoothstep(-.03,.02,u)); gl_FragColor = vec4(c,1.); }` }))
    room.add(dome)
    const panel = (w, h, p, r, g, b) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(r, g, b), side: T.DoubleSide })); m.position.set(...p); m.lookAt(0, 0.6, 0); room.add(m) }
    panel(11, 1.5, [1, 8, 5], 2.5, 2.8, 3.4); panel(1.1, 6, [9, 4, 7], 3.4, 3.6, 4.2); panel(2.2, 2.2, [-9, 6, -6], 7, 4.3, 2); panel(9, 0.7, [0, 3.2, -10], 2.2, 2.4, 3)
    scene.environment = pm.fromScene(room, 0.012).texture; scene.environmentIntensity = 0.9; pm.dispose()
  }
  const rim = new T.DirectionalLight(0xffb07a, 0.9); rim.position.set(5, 2.2, -7); scene.add(rim)
  const moon = new T.DirectionalLight(0xa9c4ff, 0.75); moon.position.set(3, 7, 5); scene.add(moon)
  const lampLight = new T.PointLight(0xfff0d6, 0, 4.5, 1.6); scene.add(lampLight) // the inspection lamp

  const flat = (w, h, mat, y, order) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), mat); m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = order; scene.add(m); return m }
  // rain earlier: the ground mirrors the car in patches
  let wet = null
  if (!plain) {
    wet = new T.Reflector(new T.PlaneGeometry(26, 26), { textureWidth: 960, textureHeight: 600, multisample: 0, clipBias: 0.002, shader: {
      name: 'wet', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main(){ vUv = textureMatrix * vec4(position,1.); vW = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `uniform sampler2D tDiffuse; varying vec4 vUv; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){ vec2 p = vW.xz; float pud = smoothstep(.44,.66, n(p*.55+3.7)*.62 + n(p*1.35)*.28 + n(p*3.4)*.10);
          vec3 e = normalize(cameraPosition - vW); float fr = pow(1. - max(e.y,0.), 3.2);
          vec2 uv = vUv.xy / vUv.w; float gr = 1. - pud; vec2 j = (vec2(n(p*38.), n(p*38.+9.)) - .5) * mix(.004,.030,gr);
          vec3 c = vec3(0.); for(int i=-2;i<=2;i++) c += texture2D(tDiffuse, uv + j + vec2(0., float(i) * mix(.002,.013,gr))).rgb * .2;
          float a = mix(.10,.72,pud) * (.10 + .90*fr) * (1. - smoothstep(6.,12.5,length(p)));
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` } })
    wet.material.transparent = true; wet.material.depthWrite = false; wet.rotation.x = -Math.PI / 2; wet.position.y = 0.003; wet.renderOrder = -8; scene.add(wet)
  }
  const shadowMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { m: { value: blob } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: 'uniform sampler2D m; varying vec2 u; void main(){ float a = 1. - texture2D(m,u).r; gl_FragColor = vec4(.004,.006,.012, clamp(a*1.12,0.,.95)); }' })
  flat(6.4, 3.6, shadowMat, 0.006, -6)

  // ---- the car
  const root = gltf.scene, car = new T.Group(); car.add(root); scene.add(car)
  const G = {}; root.traverse(o => { if (o.name) G[o.name] = o })
  const dials = {}, groups = {}, paints = [], parts = {}
  const own = (id, node, kind) => { // each group gets its own copies of its materials, so it can fade or glow alone
    const dial = dials[id] = { value: 0 }, depth = { value: kind === 'inside' ? 0.3 : kind === 'part' ? 0.55 : 1 }, inner = { value: 0.22 }, hot = { value: 0 }, mats = [], meshes = []
    node.traverse(o => {
      if (!o.isMesh) return
      const list = [o.material].flat().map(m => {
        const n = m.name || ''; let c
        if (n === 'Bodycolor') { c = new T.MeshPhysicalMaterial({ color: PAINTS.white, roughness: 0.36, metalness: 0.12, clearcoat: 1, clearcoatRoughness: 0.045, side: T.DoubleSide }); paints.push(c) }
        else if (n.startsWith('UCB_GLASS')) c = new T.MeshPhysicalMaterial({ color: 0x0b1114, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.52, side: T.DoubleSide, envMapIntensity: 1.5 })
        else { c = m.clone(); if (n.startsWith('Numberplates')) c.map = plate(c.map); if (/RIMSTOCK/.test(n)) { c.envMapIntensity = 1.1 } if (/INTERIOR/.test(n)) c.envMapIntensity = 0.75 }
        glassy(c, dial, n === 'UCB_BOTTOM' && kind === 'shell' ? inner : depth, hot); c.userData.base = { t: c.transparent, dw: c.depthWrite, e: c.emissive?.clone(), i: c.emissiveIntensity ?? 0 }; mats.push(c); return c
      })
      o.material = list.length > 1 ? list : list[0]; meshes.push(o); if (kind === 'glass') o.renderOrder = 6
    })
    groups[id] = { node, mats, dial, kind, hot, meshes }
  }
  for (const id of ['shell', 'hood', 'trunklid', 'baybits']) own(id, G[id], 'shell')
  own('glass', G.glass, 'glass'); own('interior', G.interior, 'inside')
  const LAMPS = ['lamp_head', 'lamp_park', 'lamp_turnF', 'lamp_turnR', 'lamp_brake', 'lamp_stop']; LAMPS.forEach(id => G[id] && own(id, G[id], 'shell'))
  for (const [k, o] of Object.entries(G)) if (k.startsWith('p_') && !k.includes('_mesh')) { const id = k.slice(2); own(id, o, 'part'); parts[id] = [id]; o.userData.part = id }
  const WH = ['FL', 'FR', 'RL', 'RR'], wheels = WH.map(t => G['wheel_' + t])
  for (const k of ['tire', 'rim', 'lugs', 'pads']) { parts[k] = WH.map(t => { const id = `${k}_${t}`; own(id, G[id], k === 'rim' ? 'rim' : 'part'); G[id].userData.part = k === 'rim' ? 'tire' : k; return id }) }
  parts.hood = ['hood']; parts.trunk = ['trunk', 'trunklid']; G.hood.userData.part = 'hood'
  const steer = a => { wheels[0].rotation.y = wheels[1].rotation.y = a }

  // ---- lamps: hazards, tail lights, and the glow they throw on the wet ground
  const dot = glowTexture(), add = (c, o = 1) => ({ map: dot, color: c, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false })
  const halo = (p, s, c) => { const m = new T.Sprite(new T.SpriteMaterial(add(c, 0))); m.position.set(...p); m.scale.setScalar(s); m.renderOrder = 9; car.add(m); return m }
  const pool = (x, z, s, c) => { const m = flat(s, s, new T.MeshBasicMaterial(add(c, 0)), 0.009, -5); m.position.x = x; m.position.z = z; return m }
  const blink = [halo([2.16, 0.42, -0.74], 0.62, AMBER), halo([2.16, 0.42, 0.74], 0.62, AMBER), halo([-2.12, 0.66, -0.66], 0.6, AMBER), halo([-2.12, 0.66, 0.66], 0.6, AMBER)]
  const pools = [pool(2.75, -1.0, 4.4, AMBER), pool(2.75, 1.0, 4.4, AMBER), pool(-2.8, -0.9, 4, AMBER), pool(-2.8, 0.9, 4, AMBER)]
  const tail = [halo([-2.14, 0.66, -0.5], 0.42, new T.Color(1, 0.05, 0.02)), halo([-2.14, 0.66, 0.5], 0.42, new T.Color(1, 0.05, 0.02))]
  const heads = [halo([2.09, 0.66, -0.6], 0.5, new T.Color(1, 0.86, 0.62)), halo([2.09, 0.66, 0.6], 0.5, new T.Color(1, 0.86, 0.62))]
  const beam = pool(4.6, 0, 6.6, new T.Color(1, 0.84, 0.6)); beam.scale.set(1.15, 0.72, 1)
  const amberLight = [[2.35, 0.36, -1.15], [2.35, 0.36, 1.15], [-2.7, 0.6, 0]].map(p => { const l = new T.PointLight(0xff7a10, 0, 2.6, 1.8); l.position.set(...p); return l }); scene.add(...amberLight)
  const lit = (id, c, k) => groups[id]?.mats.forEach(m => { m.emissive?.copy(c); m.emissiveIntensity = k })
  const WARM = new T.Color(1, 0.82, 0.55), REDL = new T.Color(1, 0.06, 0.03)
  const lamps = (h, power) => {
    for (const id of ['lamp_park', 'lamp_turnF', 'lamp_turnR']) lit(id, AMBER, (0.10 + h * 1.9) * power)
    blink.forEach(s => { s.material.opacity = h * 0.85 * power }); pools.forEach((p, i) => { p.material.opacity = h * (i < 2 ? 0.34 : 0.26) * power }); amberLight.forEach(l => { l.intensity = h * 0.9 * power })
    lit('lamp_head', WARM, 0.5 * power); heads.forEach(s => { s.material.opacity = 0.42 * power }); beam.material.opacity = 0.17 * power
    lit('lamp_brake', REDL, 0.75 * power); lit('lamp_stop', REDL, 0.3 * power); tail.forEach(s => { s.material.opacity = 0.42 * power })
  }

  // ---- finishing: a little bloom on the lamps
  let composer = null
  if (!plain) {
    composer = new T.EffectComposer(renderer, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 }))
    composer.addPass(new T.RenderPass(scene, cam)); composer.addPass(new T.UnrealBloomPass(new T.Vector2(256, 256), 0.36, 0.5, 1.0)); composer.addPass(new T.OutputPass())
  }

  // ---- camera and state
  const TURNED = -0.26 // front wheels a little turned, the way people park
  const HOME = () => ({ az: 33, el: 6.5, d: 6.0, t: new T.Vector3(0.05, 0.62, 0), wheel: TURNED })
  const ZERO = { hood: 0, trunk: 0, shell: 0, cabin: 0, inn: 0, rim: 0, dim: 0 }
  const state = { ...HOME(), ...ZERO }
  let foot = false, lampK = 1, from = null, to = null, t0 = 0, dur = 1, active = null, onPick = null, seen = true, raf = 0, w = 0, h = 0, userXray = false, hoodWanted = false, last = 0, pulse0 = 0, mood = 0, moodNow = 0, idleT = 0, held = false, inset = { top: 64, right: 0, bottom: 0, left: 0 }, still = 3, power = 1, corner = null
  const label = document.createElement('div'); label.className = 'pin'; label.hidden = true; host.prepend(cv); host.append(label)
  const center = new T.Vector3(), tmp = new T.Vector3()
  const box = new T.Box3()
  const spotOf = id => SPOT[id] ? new T.Vector3(...SPOT[id]) : ON_WHEEL.includes(id) ? wheels[corner ?? 1].getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 0, (id === 'pads' ? 0.04 : 0.1) * (corner === 0 || corner === 2 ? -1 : 1))) : box.setFromObject(groups[id].node).getCenter(new T.Vector3())

  const topOf = id => { // where the label's stem should touch: the top edge of the part
    if (['hood', 'trunk', 'dashboard'].includes(id)) return spotOf(id)
    if (ON_WHEEL.includes(id)) return spotOf(id).add(new T.Vector3(0, id === 'tire' ? 0.27 : id === 'pads' ? 0.15 : 0.07, 0))
    box.setFromObject(groups[id].node); const c = SPOT[id] ? spotOf(id) : box.getCenter(new T.Vector3()); return new T.Vector3(c.x, SPOT[id] ? c.y + 0.05 : box.max.y, c.z)
  }
  let anchor = new T.Vector3()
  // moving parts, so a check shows what to do
  const turnAbout = (o, p, axis, a) => { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.rotation[axis] = a; tmp.set(...p).applyEuler(o.rotation); o.position.set(p[0] - tmp.x, p[1] - tmp.y, p[2] - tmp.z) }
  const press = t => { const k = (t % 2.6) / 2.6; return k < 0.18 ? smooth(k / 0.18) : k < 0.62 ? 1 : k < 0.8 ? 1 - smooth((k - 0.62) / 0.18) : 0 }
  const MOVES = {
    fan: t => turnAbout(G.p_fan, [1.89, 0.53, 0], 'x', t * 7), brakepedal: t => turnAbout(G.p_brakepedal, [0.93, 0.52, -0.33], 'z', -0.34 * press(t)),
    steeringwheel: t => { steer(Math.sin(t * 1.5) * 0.42) }, steering: t => { steer(Math.sin(t * 1.5) * 0.42); G.p_steering.position.z = Math.sin(t * 1.5) * 0.045 },
    suspension: t => { const y = Math.abs(Math.sin(t * 2.4)) * 0.045; for (const g of ['shell', 'hood', 'glass', 'interior', 'trunklid', 'baybits', ...LAMPS]) if (G[g]) G[g].position.y = rest[g] - y },
    dipstick: t => { G.p_dipstick.position.y = 0.2 * press(t + 0.3) }, oilcap: t => turnAbout(G.p_oilcap, [1.6, 0.81, 0.135], 'y', press(t) * 1.6)
  }
  const rest = Object.fromEntries(['shell', 'hood', 'glass', 'interior', 'trunklid', 'baybits', ...LAMPS].filter(g => G[g]).map(g => [g, G[g].position.y]))
  const settle = id => { if (['steeringwheel', 'steering'].includes(id)) { steer(state.wheel); G.p_steering.position.z = 0 } if (id === 'suspension') for (const g in rest) G[g].position.y = rest[g]; if (['fan', 'brakepedal', 'dipstick', 'oilcap'].includes(id)) { G['p_' + id].position.set(0, 0, 0); G['p_' + id].rotation.set(0, 0, 0) } }

  const setDial = (id, v) => {
    const g = groups[id]; if (!g || g.dial.value === v) return; g.dial.value = v; g.node.visible = v < 0.995 || g.kind !== 'inside' || !g.gone
    for (const m of g.mats) { const b = m.userData.base, tr = b.t || g.up || v > 0.004; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true } m.depthWrite = v < 0.35 && b.dw }
  }
  const PARTS = Object.keys(groups).filter(k => groups[k].kind === 'part')
  // the part being looked at is drawn last, so the glass in front never hides it
  const glow = (id, k) => (parts[id] || []).forEach((g, i) => { groups[g].hot.value = corner !== null && ON_WHEEL.includes(id) && i !== corner ? 0 : k })
  // the same view from another corner: mirror it for the driver's side, turn it around for the back
  const seenFrom = az => corner === null ? az : (corner % 2 ? 1 : -1) * (corner > 1 ? 180 - az : az)
  const lift = (id, on) => (parts[id] || []).forEach(g => { const q = groups[g]; q.up = on; q.meshes.forEach(m => { m.renderOrder = on ? 20 : 0 }); q.mats.forEach(m => { const t = on || m.userData.base.t; if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true } m.depthWrite = on || m.userData.base.dw }) })
  const apply = () => {
    const a = state.az * RAD, e = state.el * RAD
    cam.position.set(state.t.x + state.d * Math.cos(e) * Math.cos(a), Math.max(0.09, state.t.y + state.d * Math.sin(e)), state.t.z + state.d * Math.cos(e) * Math.sin(a)); cam.lookAt(state.t)
    if (!['steeringwheel', 'steering'].includes(active)) steer(state.wheel)
    G.hood.rotation.z = state.hood * HOOD_OPEN; G.trunklid.rotation.z = -state.trunk * 0.85
    const sh = state.shell; setDial('shell', sh); setDial('hood', Math.max(sh, 0)); setDial('trunklid', sh); setDial('baybits', Math.max(sh * 0.85, state.inn)); LAMPS.forEach(l => setDial(l, sh)); setDial('glass', Math.max(sh, state.cabin * 0.75)); setDial('interior', Math.max(state.inn, sh * 0.8))
    const mine = new Set(parts[active] || [])
    if (G.p_startbutton) G.p_startbutton.visible = !foot
    for (const id of PARTS) setDial(id, mine.has(id) ? 0 : foot && id === 'steeringwheel' ? 0.93 * state.cabin : /_(FL|FR|RL|RR)$/.test(id) ? state.inn * 0.9 : state.inn)
    for (const t of WH) setDial(`rim_${t}`, mine.has(`tire_${t}`) ? 0 : Math.max(state.rim, state.inn * 0.9))
    uSky.uExp.value = 1 - 0.62 * state.dim; scene.environmentIntensity = 0.9 - 0.42 * state.dim; rim.intensity = 0.9 - 0.5 * state.dim; moon.intensity = 0.75 - 0.35 * state.dim
    power = 1 - 0.72 * state.dim; lampLight.intensity = state.dim * 2.4 * lampK
    if (state.dim > 0.01) { tmp.copy(cam.position).sub(state.t).normalize(); lampLight.position.copy(state.t).addScaledVector(tmp, Math.min(0.75, state.d * 0.55)); lampLight.position.y += 0.35 }
    if (wet) wet.visible = state.dim < 0.98 && cam.position.y > 0.1
  }
  const frameUp = () => { // keep the car in the clear part of the screen, beside or above the panel
    const cw = Math.max(80, w - inset.right - inset.left), ch = Math.max(80, h - inset.bottom)
    cam.aspect = w / h; cam.setViewOffset(w, h, (w - cw) / 2 - inset.left, (h - ch) / 2 - (inset.top - 64) / 2, w, h); cam.updateProjectionMatrix(); return { cw, ch }
  }
  const room = d => { const { cw, ch } = { cw: Math.max(80, w - inset.right - inset.left), ch: Math.max(80, h - inset.bottom) }; return d * Math.max(h / ch * 0.92, (1.62 / (cw / h)) * 1, 1) }
  const go = (next, ms = 1500) => {
    from = { ...state, t: state.t.clone() }; to = { ...state, ...next }; to.az = from.az + ((((to.az - from.az) % 360) + 540) % 360 - 180)
    t0 = performance.now(); dur = calm ? 1 : ms; idleT = 0; still = 3; kick()
  }
  const goHome = ms => go({ ...HOME(), d: room(HOME().d), ...ZERO, shell: userXray ? 1 : 0, inn: 0, hood: hoodWanted ? 1 : 0 }, ms)

  const api = {
    ids: Object.keys(VIEW),
    focus(id, name, at) { // at: which wheel (fl, fr, rl, rr), for parts that come in fours
      if (!parts[id] || !VIEW[id]) return api.reset()
      if (active) glow(active, 0)
      if (active && active !== id) { lift(active, false); settle(active) }
      corner = ON_WHEEL.includes(id) ? CORNERS[at] ?? null : null; active = id; pulse0 = performance.now(); anchor = topOf(id); lift(id, !['hood', 'trunk'].includes(id))
      const v = VIEW[id], m = v.mode === 'foot' ? 'cabin' : v.mode, k = clamp(room(1), 1, m === 'cabin' ? 1.25 : 1.7); foot = v.mode === 'foot'
      go({ az: seenFrom(v.az), el: v.el, d: v.d * k, t: spotOf(id), hood: m === 'hood' ? 1 : 0, trunk: m === 'trunk' ? 1 : 0, shell: m === 'xray' || m === 'under' || (userXray && !['hood', 'cabin'].includes(m)) ? 1 : 0, cabin: m === 'cabin' ? 1 : 0, inn: m === 'under' ? 1 : 0, rim: m === 'wheel' ? 1 : 0, wheel: id === 'pads' ? 0 : TURNED, dim: ['hood', 'trunk'].includes(id) ? 0.3 : m === 'under' || m === 'xray' ? 1 : m === 'cabin' ? 0.55 : m === 'hood' ? 0.7 : 0.5 }); lampK = m === 'under' || m === 'xray' ? 1 : m === 'cabin' ? 1.15 : m === 'hood' ? 0.7 : ['hood', 'trunk'].includes(id) ? 0 : 0.28
      const b = document.createElement('b'); b.textContent = name || id; label.replaceChildren(b); label.hidden = false; kick()
    },
    reset() { if (active) { glow(active, 0); lift(active, false); settle(active) } active = null; corner = null; foot = false; label.hidden = true; goHome(1300) },
    intro() { if (calm) return goHome(1); Object.assign(state, { az: 63, el: 2.2, d: 2.1, t: new T.Vector3(1.75, 0.5, 0.35), ...ZERO, dim: 0.25 }); go({ ...HOME(), d: room(HOME().d), ...ZERO }, 4600); to.slow = true },
    setXray(on) { userXray = on; const m = active && VIEW[active].mode; go({ shell: on || ['xray', 'under'].includes(m) ? 1 : 0 }, 700) },
    openHood(on) { hoodWanted = on; go({ hood: on ? 1 : 0 }, 900) }, isHoodOpen: () => (to || state).hood > 0.5,
    setPaint(n) { paints.forEach(m => m.color.set(PAINTS[n] ?? PAINTS.white)); still = 3; kick() },
    setMood(n) { mood = n; kick() }, // 0 calm, 1 careful, 2 stop
    setInset(next) { inset = { ...inset, ...next }; if (!w) return; frameUp(); if (!active) goHome(700); else api.focus(active, label.textContent, Object.keys(CORNERS)[corner]) },
    onPick(fn) { onPick = fn }, turn(deg) { go({ az: state.az + deg }, 500) }, zoom(k) { go({ d: clamp(state.d * k, 0.45, 10.5) }, 350) },
    stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, ratio }), still() { to && Object.assign(state, to); to = null; if (active) glow(active, 0.8); apply(); lamps(0.8, power); draw() }, state, view: VIEW
  }

  const MOOD = [new T.Color(0, 0, 0), new T.Color(0.9, 0.55, 0.05), new T.Color(1.6, 0.07, 0.03)]
  const draw = () => composer ? composer.render() : renderer.render(scene, cam)
  // A slow car must never hold up the words. Stop the constant motion and the extra shine, and keep the car.
  const lighten = () => { calm = true; dur = 1; if (wet) { scene.remove(wet); wet = null } composer?.dispose(); composer = null; ratio = Math.min(ratio, 0.75); renderer.setPixelRatio(ratio); fit() }
  let slow = 0, stuck = { frames: 0, ms: 0 }, chained = false
  const frame = now => {
    raf = 0; if (!seen || document.hidden || !w) return
    const dt = Math.min(60, now - last)
    if (chained && !calm) { const took = now - last; stuck = took > SLOW_MS ? { frames: stuck.frames + 1, ms: stuck.ms + took } : { frames: 0, ms: 0 }; if (stuck.frames >= STUCK.frames && stuck.ms >= STUCK.ms) lighten() }
    chained = false
    const busy = to || held || Math.abs(mood - moodNow) > 0.01
    if (!busy && still <= 0 && dt < 30) { chained = true; return kick() } // when nothing big is moving, 30 frames a second is plenty
    last = now
    if (to) {
      const k = clamp((now - t0) / dur), q = to.slow ? 1 - Math.pow(1 - k, 3) : k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
      for (const f of ['az', 'el', 'd', 'hood', 'trunk', 'shell', 'cabin', 'inn', 'rim', 'dim', 'wheel']) state[f] = lerp(from[f], to[f], q)
      state.t = from.t.clone().lerp(to.t, q); if (k >= 1) { to = null; still = 2 }
      if (!small || k > 0.2) { slow = dt > 34 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 14 && ratio > 1) { ratio = Math.max(1, ratio - 0.3); slow = 0; renderer.setPixelRatio(ratio); composer?.setPixelRatio(ratio); fit() } }
    } else if (!held && !calm && !active) { idleT += dt; state.az += Math.sin(idleT / 5200) * 0.012 }
    const s = now / 1000, beat = s * 1.35 % 1, hz = calm ? 0.8 : smooth(clamp(beat < 0.5 ? beat / 0.07 : 1 - (beat - 0.5) / 0.13))
    moodNow = calm ? mood : lerp(moodNow, mood, 0.06); uSky.uMood.value.copy(MOOD[Math.floor(moodNow)]).lerp(MOOD[Math.min(2, Math.ceil(moodNow))], moodNow % 1)
    apply(); lamps(hz, power)
    if (active) { const t = (now - pulse0) / 1000; glow(active, (['hood', 'trunk', 'tire', 'engine'].includes(active) ? 0.55 : 1) * (calm ? 0.7 : (0.62 + 0.3 * Math.sin(t * 3.2)) * clamp((t - 0.4) / 0.6))); if (!calm && t > 1.2) MOVES[active]?.(t - 1.2) }
    draw(); still--
    if (active) { center.copy(anchor).project(cam); label.style.transform = `translate(${clamp((center.x + 1) / 2 * w, 80, w - 80)}px,${clamp((1 - center.y) / 2 * h, inset.top + 70, h - 20)}px)` }
    if (!calm || busy || still > 0) { chained = true; kick() }
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame) }
  const fit = () => { const r = host.getBoundingClientRect(); if (!r.width || !r.height) return; w = r.width; h = r.height; renderer.setSize(w, h, false); composer?.setSize(w, h); frameUp(); still = 3; kick() }

  // ---- drag to spin, pinch or scroll to zoom, tap to pick
  const pts = new Map(); let moved = 0, gap = 0
  cv.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; held = true; if (to) { Object.assign(state, { hood: to.hood, trunk: to.trunk, shell: to.shell, cabin: to.cabin, inn: to.inn, rim: to.rim, dim: to.dim, wheel: to.wheel }); to = null } try { cv.setPointerCapture(e.pointerId) } catch { /* pointer already gone */ } })
  cv.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy)
    if (pts.size === 2) { const [a, b] = [...pts.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) state.d = clamp(state.d * gap / g, 0.45, 10.5); gap = g } else { state.az += dx * 0.32; if (e.pointerType === 'mouse') state.el = clamp(state.el + dy * 0.22, 1, 78) }
    still = 3; kick()
  })
  cv.addEventListener('wheel', e => { if (!e.ctrlKey && Math.abs(e.deltaY) < 2) return; e.preventDefault(); to = null; state.d = clamp(state.d * Math.exp(e.deltaY * 0.0012), 0.45, 10.5); still = 3; kick() }, { passive: false })
  const up = e => {
    const tap = pts.size === 1 && moved < 8 && e.type === 'pointerup'; pts.delete(e.pointerId); gap = 0; held = pts.size > 0
    if (!tap || !onPick) return
    const r = cv.getBoundingClientRect(), ray = new T.Raycaster(); ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam)
    const ghost = state.shell > 0.5
    for (const x of ray.intersectObjects(root.children, true)) {
      let o = x.object, inShell = false; while (o && !o.userData.part) { if (['shell', 'glass', 'trunklid', 'interior'].includes(o.name)) inShell = true; o = o.parent }
      if (o?.userData.part && !(ghost && o === G.hood)) return onPick(o.userData.part)
      if (inShell && !ghost) { const q = x.point; return onPick(q.x < -1.45 ? 'trunk' : q.y > 0.95 ? 'dashboard' : null) }
    }
  }
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up)

  steer(TURNED); fit(); Object.assign(state, { d: room(HOME().d) }); apply(); lamps(0.6, 1); draw()
  new ResizeObserver(() => { const before = room(1); fit(); const k = room(1) / before; if (!active) state.d *= k; if (to) { from.d *= k; to.d *= k } apply(); draw() }).observe(host)
  new IntersectionObserver(([x]) => { seen = x.isIntersecting; if (seen) { still = 2; kick() } }).observe(host)
  document.addEventListener('visibilitychange', () => { still = 2; kick() })
  cv.addEventListener('webglcontextrestored', () => { still = 3; kick() })
  return api
}
