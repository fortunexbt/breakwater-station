import * as T from 'three'
import {
  V,
  pi,
  group,
  box,
  cyl,
  hoop,
  lit,
  sign,
  shade,
  halo,
  batch,
  cyan,
  amber,
  white,
  dark,
  bone,
  steel,
  ochre,
  ink,
  paint,
  red,
  sphere,
  type Vec,
} from './art'
import { drone, conductor } from './machines'

const enamel = 0xd4c9ad
const slate = 0x30414d
const gasket = 0x101921
const nickel = 0x93a4a8
const alloy = 0x5d6e74
const oxide = 0xc65321
const brass = 0xb97940

function turned(parent: T.Group, color: number, profile: [number, number][]) {
  const shape = profile.map(([radius, height]) => new T.Vector2(radius, height))
  const geo = new T.LatheGeometry(shape, 48)
  const uv = geo.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    const p = shape[i % shape.length]
    uv.setXY(i, uv.getX(i) * 2 * pi * p.x, p.y)
  }
  parent.add(new T.Mesh(geo, paint(color)))
}

function screw(parent: T.Group, x: number, y: number, z: number, radius: number) {
  cyl(parent, x, y, z, radius * 1.34, 0.006, gasket, 'z', 12)
  cyl(parent, x, y, z + 0.004, radius, 0.008, nickel, 'z', 8)
  cyl(parent, x, y, z + 0.008, radius * 0.54, 0.002, gasket, 'z', 6)
}

// The two painted bands share a wrap, with the printed legend centered between the tie rods.
function cellBands(root: T.Group, serial: number) {
  const map = ink(2048, 208, (c) => {
    c.fillStyle = '#e3d6b7'
    c.fillRect(0, 0, 2048, 104)
    c.fillStyle = '#ad491a'
    c.fillRect(0, 104, 2048, 104)
    for (let i = 0; i < 4; i++) {
      const x = 512 * i
      c.fillStyle = '#25313a'
      c.font = '700 88px f0, sans-serif'
      c.textAlign = 'center'
      c.fillText('CELL', x + 203, 82, 166)
      c.fillStyle = '#ae411a'
      c.fillText(`0${serial}`, x + 343, 82, 85)
      c.fillStyle = '#1c262e'
      c.fillRect(x + 99, 121, 314, 69)
      c.font = '700 40px f0, sans-serif'
      c.fillStyle = '#eedebc'
      c.fillText('TIDE   /   480 V', x + 256, 169, 262)
      c.fillStyle = '#25313a'
      for (const k of [0, 1, 2]) {
        c.fillRect(x + 32 + k * 15, 20, 7, 64)
        c.fillRect(x + 443 + k * 15, 20, 7, 64)
      }
    }
    let seed = 7246
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (let i = 0; i < 8700; i++) {
      const edge = (i % 3) * 104
      const y = i % 2 ? edge + (random() - 0.5) * 24 : random() * 208
      c.fillStyle = random() < 0.72 ? '#120e0a57' : '#eee8d785'
      c.fillRect(random() * 2048, y, 1 + random() ** 6 * 15, 0.65 + random() ** 3 * 2)
    }
    for (const y of [0, 104]) {
      const gradient = c.createLinearGradient(0, y, 0, y + 104)
      gradient.addColorStop(0, '#15171bd9')
      gradient.addColorStop(0.13, '#231f1500')
      gradient.addColorStop(0.87, '#231f1500')
      gradient.addColorStop(1, '#15171bd9')
      c.fillStyle = gradient
      c.fillRect(0, y, 2048, 104)
    }
  })
  const band = new T.MeshStandardMaterial({
    map,
    roughness: 0.47,
    metalness: 0.22,
    emissive: 0xffffff,
    emissiveMap: map,
    emissiveIntensity: 0.09,
  })
  for (const s of [-1, 1]) {
    const geo = new T.CylinderGeometry(0.405, 0.405, 0.104, 48, 1, true)
    const uv = geo.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 0.5 + (s > 0 ? 0.5 : 0))
    const label = new T.Mesh(geo, band)
    label.position.y = s * 0.316
    label.rotation.y = -pi / 4
    root.add(label)
  }
}

function dielectric() {
  const glow = ink(512, 256, (c) => {
    c.fillStyle = '#06343e'
    c.fillRect(0, 0, 512, 256)
    for (let i = 0; i < 6; i++) {
      const y = 2 + i * 42
      const g = c.createLinearGradient(0, y, 0, y + 42)
      g.addColorStop(0, '#092f42')
      g.addColorStop(0.16, '#158c9d')
      g.addColorStop(0.37, '#8ffff2')
      g.addColorStop(0.54, '#38dce0')
      g.addColorStop(0.86, '#198f9b')
      g.addColorStop(1, '#06293b')
      c.fillStyle = g
      c.fillRect(0, y, 512, 42)
    }
    for (let i = 0; i < 64; i++) {
      c.fillStyle = i % 4 ? '#26363832' : '#0c182b6b'
      c.fillRect(i * 8, 0, i % 4 ? 1 : 2, 256)
    }
  })
  return new T.MeshStandardMaterial({
    color: 0x153a42,
    roughness: 0.21,
    metalness: 0.25,
    emissive: 0xc2fff9,
    emissiveMap: glow,
    emissiveIntensity: 2.85,
  })
}

function powerCell(root: T.Group, glass: T.Material, serial: number) {
  root.add(new T.Mesh(new T.CylinderGeometry(0.273, 0.273, 0.442, 48, 1, true), glass))
  for (let i = -2; i <= 2; i++) {
    cyl(root, 0, i * 0.0725, 0, 0.279, 0.008, alloy, 'y', 40)
  }
  for (const s of [-1, 1]) {
    const end = group(root)
    if (s < 0) end.rotation.x = pi
    turned(end, slate, [
      [0.267, 0.19],
      [0.287, 0.2],
      [0.301, 0.218],
      [0.361, 0.218],
      [0.371, 0.237],
      [0.387, 0.243],
      [0.403, 0.26],
      [0.403, 0.372],
      [0.393, 0.388],
      [0.35, 0.402],
      [0.324, 0.413],
      [0.257, 0.413],
      [0.247, 0.399],
    ])
    cyl(end, 0, 0.207, 0, 0.305, 0.015, brass, 'y', 40)
    cyl(end, 0, 0.239, 0, 0.378, 0.011, lit(cyan, 1.77), 'y', 48)
    cyl(end, 0, 0.258, 0, 0.411, 0.014, nickel, 'y', 48)
    cyl(end, 0, 0.376, 0, 0.413, 0.019, gasket, 'y', 48)
    cyl(end, 0, 0.389, 0, 0.393, 0.007, alloy, 'y', 48)
    cyl(end, 0, 0.411, 0, 0.259, 0.018, gasket, 'y', 40)
    cyl(end, 0, 0.421, 0, 0.226, 0.014, lit(cyan, 2.18), 'y', 40)
    cyl(end, 0, 0.432, 0, 0.202, 0.018, brass, 'y', 40, 0.207)
    cyl(end, 0, 0.445, 0, 0.164, 0.014, gasket, 'y', 32)
    cyl(end, 0, 0.451, 0, 0.121, 0.014, alloy, 'y', 12)
    for (let i = 0; i < 8; i++) {
      const lug = group(end).rotateY((i * pi) / 4)
      cyl(lug, 0, 0.416, 0.291, 0.022, 0.013, gasket, 'y', 10)
      cyl(lug, 0, 0.426, 0.291, 0.015, 0.011, nickel, 'y', 6)
    }
  }
  cellBands(root, serial)
  for (let i = 0; i < 4; i++) {
    const rail = group(root).rotateY(((i + 0.5) * pi) / 2)
    box(rail, 0, 0, 0.354, 0.064, 0.507, 0.074, gasket)
    box(rail, 0, 0, 0.393, 0.046, 0.356, 0.02, alloy)
    box(rail, 0, 0, 0.406, 0.019, 0.219, 0.009, slate)
    for (const x of [-0.047, 0.047]) {
      cyl(rail, x, 0, 0.345, 0.014, 0.471, nickel, 'y', 10)
    }
    for (const s of [-1, 1]) {
      box(rail, 0, 0.204 * s, 0.369, 0.113, 0.122, 0.081, oxide)
      box(rail, 0, 0.316 * s, 0.403, 0.066, 0.115, 0.022, slate)
      screw(rail, 0, 0.309 * s, 0.415, 0.021)
      screw(rail, 0, 0.201 * s, 0.41, 0.016)
    }
  }
  batch(root)
  halo(root, 0, 0, 0, 2.2, cyan, 0.29)
}

function chargingSocket(base: T.Group) {
  turned(base, slate, [
    [0.847, 0],
    [0.877, 0.025],
    [0.877, 0.087],
    [0.85, 0.104],
    [0.842, 0.275],
    [0.825, 0.31],
    [0.751, 0.342],
    [0.747, 0.413],
    [0.706, 0.458],
    [0.54, 0.462],
    [0.505, 0.474],
    [0.47, 0.487],
  ])
  cyl(base, 0, 0.121, 0, 0.864, 0.024, alloy, 'y', 48)
  cyl(base, 0, 0.157, 0, 0.857, 0.036, oxide, 'y', 48)
  cyl(base, 0, 0.308, 0, 0.843, 0.019, nickel, 'y', 48)
  cyl(base, 0, 0.383, 0, 0.756, 0.065, oxide, 'y', 48)
  cyl(base, 0, 0.473, 0, 0.512, 0.048, gasket, 'y', 40)
  cyl(base, 0, 0.501, 0, 0.452, 0.02, brass, 'y', 40)
  cyl(base, 0, 0.513, 0, 0.393, 0.021, slate, 'y', 40)
  cyl(base, 0, 0.523, 0, 0.276, 0.014, lit(cyan, 1.66), 'y', 32)
  cyl(base, 0, 0.53, 0, 0.231, 0.012, gasket, 'y', 32)
  for (let i = 0; i < 6; i++) {
    const jaw = group(base).rotateY((i * pi) / 3)
    const pad = group(jaw, 0, 0.503, 0.722).rotateX(-0.2)
    box(pad, 0, 0, 0, 0.255, 0.574, 0.214, gasket)
    box(pad, 0, -0.024, 0.087, 0.208, 0.413, 0.058, alloy)
    box(pad, 0, 0.061, 0.117, 0.144, 0.265, 0.037, slate)
    box(pad, 0, 0.228, 0, 0.271, 0.127, 0.247, enamel)
    box(pad, 0, 0.281, -0.018, 0.213, 0.067, 0.188, oxide)
    box(pad, 0, 0.317, -0.036, 0.151, 0.02, 0.1, gasket)
    for (let j = -1; j <= 1; j++) {
      box(pad, 0, 0.047 + j * 0.065, 0.141, 0.096, 0.046, 0.016, lit(cyan, 2.56))
    }
    for (const s of [-1, 1]) {
      cyl(pad, s * 0.1, 0.031, 0.105, 0.017, 0.29, nickel, 'y', 8)
      screw(pad, s * 0.081, 0.227, 0.126, 0.021)
    }
    const contact = group(jaw).rotateY(pi / 6)
    cyl(contact, 0, 0.465, 0.623, 0.047, 0.017, gasket, 'y', 12)
    cyl(contact, 0, 0.477, 0.623, 0.034, 0.022, brass, 'y', 6)
    box(contact, 0, 0.228, 0.84, 0.196, 0.065, 0.019, gasket)
    box(contact, 0, 0.228, 0.854, 0.145, 0.026, 0.014, lit(cyan, 1.74))
  }
  shade(base, 0, 0, 0, 3.8)
  batch(base)
  const ring = hoop(base, 0, 1.05, 0, 0.59, 0.015, lit(cyan, 2.48), 96)
  const geo = ring.geometry.clone()
  const indices = geo.getIndex()
  if (indices) {
    const arc = []
    for (let i = 0; i < indices.count; i += 6) {
      if ((i / 6) % 16 < 13) arc.push(...indices.array.subarray(i, i + 6))
    }
    geo.setIndex(arc)
  }
  ring.geometry = geo
  ring.rotation.x = pi / 2
  return ring
}

export function mechanisms(scene: T.Scene) {
  const glass = dielectric()
  function cell(x: number, z: number, tx: number, tz: number, serial: number) {
    const origin = V(x, 0.58, z),
      root = group(scene, x, 0.58, z)
    const base = group(scene, tx, 0, tz)
    powerCell(root, glass, serial)
    const ring = chargingSocket(base)
    const glow = halo(base, 0, 0.9, 0, 2.52, cyan, 0.28)
    return {
      root,
      origin,
      shadow: shade(scene, x, 0, z, 2),
      socket: V(tx, 0.99, tz),
      v: V(),
      ring,
      glow,
      locked: false,
    }
  }
  const cells = [cell(0.3, 6, 3.15, -3.15, 1), cell(1, -42.55, -3.3, -33.16, 2)]
  const switches = [-1, 1].map((s) => {
    const k = group(scene, s * 3.86, 2.55, -26.08)
    cyl(k, 0, 0, 0, 0.91, 0.36, dark, 'z', 8)
    cyl(k, 0, 0, 0.23, 0.72, 0.126, ochre, 'z', 8)
    hoop(k, 0, 0, 0.35, 0.59, 0.085, bone)
    batch(k)
    const lamp = cyl(k, 0, 0, 0.34, 0.51, 0.13, lit(amber, 4), 'z')
    const glow = halo(k, 0, 0, 0.54, 3.6, red, 0.61)
    return { lamp, glow, pos: k.position.clone().add(V(0, 0, 0.38)), on: false }
  })
  const terminals = [
    [-4.9, 1.54],
    [3.22, -11.6],
    [-3.4, -45.05],
  ].map(([x, z], i) => {
    const k = group(scene, x, 0, z)
    box(k, 0, 0.65, 0, 0.15, 1.3, 0.16, steel)
    box(k, 0, 0.08, 0, 0.69, 0.16, 0.53, dark)
    box(k, 0, 1.31, 0, 0.88, 0.59, 0.27, ochre)
    box(k, 0, 1.31, 0.15, 0.78, 0.49, 0.09, dark)
    sign(k, 0, 1.36, 0.205, 0.69, 0.21, `LOG  /  0${i + 1}`, '#97ebed')
    const light = box(k, 0, 1.2, 0.21, 0.6, 0.039, 0.02, lit(white, 3))
    scene.attach(light)
    batch(k)
    return { pos: V(x, 1.34, z), light }
  })
  const choices = [-1, 1].map((s) => {
    const k = group(scene, s * 3, 1.44, -75)
    box(k, 0, 0, 0, 1.54, 0.22, 0.85, dark)
    const lamp = box(k, 0, 0.146, 0, 1.4, 0.08, 0.71, lit(s === -1 ? cyan : amber, 3))
    const glow = halo(k, 0, 0.28, 0, 3, s === -1 ? cyan : amber, 0.5)
    return { pos: k.position, lamp, glow }
  })
  const foes = [
    [-2, 2.6, -12],
    [2, 2.3, -16],
    [0, 2.8, -22],
    [-2, 2.5, -39],
    [2, 3.6, -46],
    [0, 4.4, -69],
  ].map(([x, y, z], i) => {
    const rig = i === 5 ? conductor(scene) : drone(scene)
    rig.root.position.set(x, y, z)
    return { ...rig, home: V(x, y, z), health: 0, delay: 0, section: i < 3 ? 1 : i === 5 ? 3 : 2 }
  })
  const nodes = [0, 1, 2].map(() => {
    const root = group(scene)
    sphere(root, 0, 0, 0, 0.45, lit(amber, 4))
    for (const y of [-0.34, 0.34]) cyl(root, 0, y, 0, 0.42, 0.246, dark, 'y', 8)
    hoop(root, 0, 0, 0, 0.66, 0.073, bone, 8)
    halo(root, 0, 0, 0, 2.6, red, 0.7)
    batch(root)
    return { root, hp: 3 }
  })
  const rotation = { value: 0 }
  const shield = new T.Mesh(
    new T.SphereGeometry(2.1, 64, 36),
    new T.ShaderMaterial({
      uniforms: { rotation },
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `
        varying vec3 radial, eye, outward;
        void main() {
          vec4 view = modelViewMatrix * vec4(position, 1.);
          radial = normal;
          outward = normalMatrix * normal;
          eye = -view.xyz;
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: `
        uniform float rotation;
        varying vec3 radial, eye, outward;
        float ripple(vec3 p, vec3 origin, float age) {
          float d = length(p - normalize(origin));
          float delta = d - age * 1.26;
          float wake = exp(-24. * delta * delta) * sin(age * 3.14159);
          return wake * (.48 + .52*cos(59. * delta)) * (1.-smoothstep(.2, 1.24, d));
        }
        void main() {
          vec3 n = normalize(radial);
          float angle = clamp(dot(normalize(outward),normalize(eye)),0.,1.);
          float rim = 1. - angle;
          float t = rotation;
          vec3 source = vec3(sin(t*1.63), .48*cos(t*2.7), cos(t*1.63));
          float water = ripple(n, source, fract(t*.89));
          water += ripple(n, vec3(-source.z,-.5,source.x),fract(t*.74+.48));
          water += ripple(n, vec3(source.z,.65,-source.x),fract(t*.91+.23));
          float warp = sin(n.x*14.+t*2.7) * cos(n.y*17.-t*3.1) * sin(n.z*11.+t);
          float sheen = pow(rim,2.4) * (.41+.08*warp);
          float corona = pow(rim,9.) * (2.12+.32*warp);
          vec3 refraction = vec3(1.81,.34,.055) * (sheen+.019+.57*water);
          vec3 fringe = vec3(2.84,1.26,.39) * corona;
          gl_FragColor = vec4(refraction + fringe,1.);
        }`,
    }),
  )
  shield.onBeforeRender = () => {
    rotation.value = shield.rotation.y
  }
  scene.add(shield)
  const bullets = Array.from({ length: 28 }, () => {
    const root = group(scene)
    sphere(root, 0, 0, 0, 0.134, lit(0xff6a21, 7))
    halo(root, 0, 0, 0, 1.66, red, 1)
    root.visible = false
    return { root, v: V(), life: 0 }
  })
  const embers = new T.InstancedMesh(new T.OctahedronGeometry(1), lit(0xffa143, 8), 180)
  embers.count = 0
  embers.frustumCulled = false
  embers.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(embers)
  const sparks = Array.from({ length: 180 }, () => ({ p: V(), v: V(), life: 0 }))
  let e = 0
  function burst(p: Vec, n = 20, f = 1) {
    for (let i = 0; i < n; i++) {
      const s = sparks[e++ % sparks.length]
      s.p.copy(p)
      s.v.randomDirection().multiplyScalar((2 + Math.random() * 5) * f)
      s.v.y += 2
      s.life = 0.25 + Math.random() * 0.55
    }
  }
  const o = new T.Object3D(),
    forward = V(0, 0, 1),
    dir = V()
  function particles(dt: number) {
    let j = 0
    for (const s of sparks) {
      if (s.life <= 0) continue
      s.life -= dt
      if (s.life <= 0) continue
      s.v.y -= 12 * dt
      s.p.addScaledVector(s.v, dt)
      if (s.p.y < 0.03) {
        s.p.y = 0.03
        s.v.y *= -0.54
      }
      o.position.copy(s.p)
      o.quaternion.setFromUnitVectors(forward, dir.copy(s.v).normalize())
      const pulse = Math.min(1, s.life * 4.4)
      const width = (0.0048 + 0.0063 * pulse) * pulse
      o.scale.set(width, width, Math.min(0.147, 0.017 * s.v.length()) * pulse)
      o.updateMatrix()
      embers.setMatrixAt(j++, o.matrix)
    }
    embers.count = j
    if (j) {
      embers.instanceMatrix.clearUpdateRanges()
      embers.instanceMatrix.addUpdateRange(0, j * 16)
      embers.instanceMatrix.needsUpdate = true
    }
  }
  return { cells, terminals, choices, foes, nodes, shield, bullets, burst, particles, switches }
}
