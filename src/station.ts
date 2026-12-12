import { vents } from './effects'
import * as T from 'three'
import {
  V,
  fade,
  pi,
  group,
  box,
  cyl,
  hoop,
  rod,
  line,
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
  red,
  type Surfaces,
  type Vec,
} from './art'
export const bounds = (x: number, y: number, z: number, w: number, h: number, d: number) =>
  new T.Box3(V(x - w / 2, y - h / 2, z - d / 2), V(x + w / 2, y + h / 2, z + d / 2))
export type Breakable = {
  root: T.Group
  block: T.Box3
  kind: 'concrete' | 'glass' | 'metal'
  surface: T.Material
  strength: number
  breach?: boolean
}
export function station(scene: T.Scene, m: Surfaces) {
  const rigs: T.Group[] = []
  const breakables: Breakable[] = []
  function destructible(
    root: T.Group,
    block: T.Box3,
    kind: Breakable['kind'],
    surface: T.Material,
    strength: number,
    breach = false,
  ) {
    batch(root)
    root.traverse((o) => {
      o.castShadow = kind !== 'glass' && o instanceof T.Mesh && !o.material.transparent
    })
    solid.push(block)
    breakables.push({ root, block, kind, surface, strength, breach })
  }
  const solid: T.Box3[] = [],
    floors: T.Box3[] = []
  let g = group(scene)
  function next() {
    batch(g)
    g = group(scene)
  }
  const coll = (...p: Parameters<typeof bounds>) => solid.push(bounds(...p))
  function deck(x: number, z: number, w: number, d: number, mat: T.Material = m.deck) {
    floors.push(bounds(x, -0.45, z, w, 0.9, d))
    box(g, x, -0.45, z, w, 0.9, d, mat)
    for (const s of [-1, 1]) {
      const edge = x + s * (w / 2 - 0.16)
      box(g, edge, -0.25, z, 0.35, 0.55, d, m.iron)
      box(g, edge - s * 0.4, 0.008, z, 0.09, 0.014, d, ochre)
      for (let i = 1; i < d; i += 4) {
        const zz = z + d / 2 - i
        cyl(g, edge, -3.6, zz, 0.38, 6, m.blue)
        rod(g, V(edge, -2.6, zz), V(edge, -0.6, zz - 2.7), 0.16, m.orange)
      }
    }
  }
  function rail(x1: number, z1: number, x2: number, z2: number) {
    const length = Math.hypot(x1 - x2, z1 - z2),
      n = Math.ceil(length / 2.5)
    coll((x1 + x2) / 2, 0.65, (z1 + z2) / 2, Math.abs(x1 - x2) + 0.16, 1.3, Math.abs(z1 - z2) + 0.16)
    for (let i = 0; i <= n; i++) {
      const x = x1 + ((x2 - x1) * i) / n,
        z = z1 + ((z2 - z1) * i) / n
      cyl(g, x, 0.55, z, 0.046, 1.1, m.iron, 'y', 8)
      box(g, x, 0.1, z, 0.16, 0.2, 0.16, steel)
      if (i % 3 === 0) cyl(g, x, 1.1, z, 0.066, 0.055, lit(white, 2), 'y', 8)
    }
    for (const y of [0.22, 0.61, 1.08])
      rod(g, V(x1, y, z1), V(x2, y, z2), y === 1.08 ? 0.052 : 0.029, y === 1.08 ? ochre : steel)
  }
  function stripe(x: number, z: number, l: number) {
    box(g, x, 0.009, z, l, 0.014, 0.38, dark)
    for (let i = 0.2; i < l - 0.1; i += 0.42)
      box(g, x + i - l / 2, 0.021, z, 0.21, 0.012, 0.39, 0xf5a234).rotation.y = 0.52
  }
  function crate(x: number, z: number, w = 1.6, h = 1.36, y = 0, c = m.blue) {
    const k = group(scene, x, y, z)
    box(k, 0, h / 2, 0, w, h, 1.39, c)
    for (const s of [-1, 1]) {
      for (const a of [-1, 1]) box(k, s * (w / 2 - 0.11), h / 2, a * 0.7, 0.135, h, 0.12, steel)
      box(k, 0, h / 2 + s * (h * 0.5 - 0.12), 0, w + 0.03, 0.11, 1.45, m.iron)
    }
    for (let xx = -w * 0.5 + 0.35; xx < w * 0.5 - 0.25; xx += 0.25)
      box(k, xx, h / 2, 0.703, 0.082, h - 0.42, 0.05, c)
    for (const side of [-1, 1]) {
      for (let j = 0; j < 4; j++)
        box(k, side * (w / 2 + 0.011), h * 0.5, -0.51 + 0.34 * j, 0.035, h - 0.34, 0.165, m.iron)
      for (const a of [-1, 1]) {
        for (const y of [0.12, h - 0.12]) {
          box(k, side * (w / 2 - 0.117), y, a * 0.71, 0.23, 0.22, 0.129, ochre)
          cyl(k, side * (w / 2 - 0.117), y, a * 0.78, 0.049, 0.016, dark, 'z', 6)
        }
      }
      for (let j = 0; j < 3; j++)
        box(k, side * (w / 2 - 0.11), h - 0.34 - j * 0.091, 0.771, 0.138, 0.047, 0.009, 0xecc07d)
    }
    box(k, w * 0.19, h * 0.66, 0.74, 0.43, 0.27, 0.026, bone)
    sign(k, w * 0.19, h * 0.66, 0.759, 0.359, 0.129, `BW / ${Math.round(Math.abs(z * 10))}`, '#202d31')
    box(k, -w * 0.22, 0.32, 0.753, 0.27, 0.27, 0.02, ochre).rotation.z = pi / 4
    box(k, -w * 0.22, 0.32, 0.766, 0.144, 0.144, 0.017, dark).rotation.z = pi / 4
    shade(k, 0, 0, 0, w * 2.35, 3.8)
    destructible(k, bounds(x, y + h / 2, z, w, h, 1.42), 'metal', c, 2)
  }
  function lamp(x: number, z: number, dir = 1, h = 3.8) {
    cyl(g, x, h / 2, z, 0.066, h, m.iron)
    cyl(g, x, 0.52, z, 0.15, 1, m.orange)
    rod(g, V(x, h - 0.76, z), V(x + dir * 0.6, h, z), 0.07, steel)
    box(g, x + dir * 0.51, h, z, 1.35, 0.17, 0.22, dark)
    box(g, x + dir * 0.54, h - 0.1, z, 1.15, 0.048, 0.2, lit(white, 4))
    for (let i = 0; i < 3; i++) cyl(g, x, 0.87 - i * 0.14, z, 0.156, 0.06, bone, 'y', 10)
    halo(g, x + dir * 0.56, h - 0.18, z, 2.4, 0xffac60, 0.42)
    coll(x, 0.8, z, 0.29, 1.6, 0.29)
  }
  function conduit(x: number, y: number, z1: number, z2: number, r: number, c = m.blue) {
    cyl(g, x, y, (z1 + z2) / 2, r, Math.abs(z2 - z1), c, 'z')
    for (let i = Math.min(z1, z2); i < Math.max(z1, z2); i += 2.9) {
      cyl(g, x, y, i, r * 1.14, 0.135, steel, 'z')
      cyl(g, x, y, i + 0.1, r * 1.09, 0.05, ochre, 'z')
    }
  }
  function mast(x: number, z: number, h: number, wide = 1) {
    const post = (s: number, t: number, y: number) =>
      V(x + s * wide * (1 - (0.82 * y) / h), y, z + t * wide * (1 - (0.82 * y) / h))
    for (const s of [-1, 1])
      for (const t of [-1, 1]) {
        rod(g, post(s, t, 0), post(s, t, h), 0.085, steel)
        for (let y = 0; y < h - 1; y += 2.25) {
          rod(g, post(s, t, y), post(-s, t, y + 2.25), 0.036, steel)
          rod(g, post(s, t, y), post(s, -t, y + 2.25), 0.036, m.orange)
          if (t === 1) rod(g, post(s, t, y), post(s, -t, y), 0.05, dark)
        }
      }
    cyl(g, x, h + 0.95, z, 0.052, 3, dark)
    cyl(g, x, h + 2.5, z, 0.106, 0.23, lit(red, 9))
    halo(g, x, h + 2.6, z, 2, red)
    for (let i = 0; i < 3; i++) box(g, x + 0.42, h - 1 - i * 1.6, z, 1.22, 0.16, 0.25, steel)
  }
  function crane(x: number, z: number, angle: number, h: number) {
    const k = group(g, x, 0, z)
    k.rotation.y = angle
    cyl(k, 0, 1.55, 0, 1.55, 5, m.blue)
    cyl(k, 0, 3.9, 0, 1.85, 0.75, m.orange)
    box(k, 0, 5, 0, 2.3, 2.2, 2.2, m.orange)
    box(k, 1.5, 5, 0.3, 1.85, 1.8, 1.85, m.white)
    box(k, 1.52, 5.25, 0.36, 1.88, 0.82, 1.82, dark)
    for (const s of [-1, 1]) {
      rod(k, V(-1, 5, s * 0.8), V(-1, h, s * 0.56), 0.15, m.orange)
      rod(k, V(-3, 4.7, s * 0.8), V(-1, h, s * 0.56), 0.13, m.orange)
      rod(k, V(-1, h, s * 0.56), V(12, h + 2.6, s * 0.6), 0.033, dark)
      for (const l of [0, 1]) rod(k, V(0, 5 + l, s * 0.6), V(12, h + 1.6 + l, s * 0.6), 0.11, m.orange)
      for (let i = 0; i < 12; i++) {
        const a = 5 + ((h - 3.4) * i) / 12
        rod(k, V(i, a + (i % 2), s * 0.6), V(i + 1, a + (h - 3.4) / 12 + 1 - (i % 2), s * 0.6), 0.062, ochre)
        if (s === 1) rod(k, V(i, a, s * 0.6), V(i, a, -s * 0.6), 0.06, steel)
      }
      rod(k, V(11.9, h + 1.7, s * 0.45), V(11.9, 4.5, s * 0.07), 0.026, dark)
    }
    box(k, -2.5, 5, 0, 2.6, 1.86, 2.6, m.iron)
    box(k, 11.9, 4.45, 0, 0.39, 0.69, 0.34, ochre)
    hoop(k, 11.9, 3.87, 0, 0.26, 0.07, steel)
    cyl(k, -1, h + 0.25, 0, 0.09, 0.36, lit(red, 6))
    halo(k, -1, h + 0.35, 0, 1.4, red)
  }
  function hatch(z: number, label: string, front: boolean) {
    const slab = front ? group(scene) : g
    for (const s of [-1, 1]) {
      if (front && s === -1) {
        box(g, -7.45, 3, z, 3.7, 6, 0.64, m.wall)
        box(g, -3.8, 5, z, 3.6, 2, 0.64, m.wall)
        coll(-7.45, 3, z, 3.7, 6, 0.88)
        coll(-3.8, 5, z, 3.6, 2, 0.88)
        coll(-5.6, 2, z, 0.33, 4, 1.12)
        coll(-2.12, 2, z, 0.33, 4, 1.12)
        box(slab, -3.8, 2, z, 3.6, 4, 0.64, m.wall)
        for (const [parent, x, w] of [
          [g, -7.45, 3.7],
          [slab, -3.8, 3.6],
        ] as const) {
          box(parent, x, 0.58, z, w, 1.18, 0.73, m.blue)
          box(parent, x, 1.23, z, w, 0.14, 0.75, m.orange)
        }
      } else {
        box(g, s * 5.65, 3, z, 7.3, 6, 0.64, m.wall)
        coll(s * 5.65, 3, z, 7.3, 6, 0.88)
        box(g, s * 5.65, 0.58, z, 7.3, 1.18, 0.73, m.blue)
        box(g, s * 5.65, 1.23, z, 7.3, 0.14, 0.75, m.orange)
      }
      for (const x of [2.12, 5.6, 8.85]) {
        box(g, s * x, 3, z, 0.29, 6.1, 1.12, m.iron)
        box(g, s * x, 1.1, z, 0.33, 2.2, 1.16, m.orange)
      }
      box(g, s * 1.96, 2, z, 0.28, 4, 1, m.blue)
      box(g, s * 1.92, 2, z + 0.54, 0.062, 3.42, 0.07, lit(white, 2.7))
    }
    box(g, 0, 5, z, 4.17, 2.1, 1, m.blue)
    box(g, 0, 3.86, z, 4.7, 0.32, 1.28, m.iron)
    box(g, 0, 3.68, z + 0.34, 3.55, 0.09, 0.65, lit(white, 5))
    sign(g, 0, 4.75, z + 0.57, 3.65, 0.72, label, '#ffe9c3')
    for (let j = 0; j < 4; j++)
      box(slab, -4.2 + j * 0.25, 1.85, z + 0.345, 0.12, 0.43, 0.028, ochre).rotation.z = -0.42
    sign(slab, -3.85, 2.89, z + 0.345, 2.6, 1.73, front ? '01' : '02')
    if (front) {
      for (const s of [-1, 1]) {
        const x = -3.85 + s * 1.35
        line(
          slab,
          [
            V(x, 3.97, z + 0.331),
            V(x - 0.24 * s, 3.64, z + 0.331),
            V(x - 0.11 * s, 3.45, z + 0.331),
            V(x - 0.47 * s, 3.09, z + 0.331),
          ],
          0.022,
          dark,
        )
      }
      destructible(slab, bounds(-3.86, 2, z, 3.15, 4, 0.72), 'concrete', m.wall, 3, true)
    }
    sign(g, 6.97, 2.55, z + 0.35, 2.24, 0.42, front ? 'BREAKWATER' : 'SPAN   03')
    if (!front) for (let y = 4.4; y < 5.7; y += 0.17) box(g, 6.88, y, z + 0.38, 2.34, 0.118, 0.19, m.iron)
    for (let i = 0; i < 3; i++) cyl(g, -6.25 + i * 0.27, 3, z + 0.53, 0.109, 6, m.blue)
    line(
      g,
      [V(-8.9, 6, z + 0.74), V(-5.4, 4.4, z + 0.88), V(-3.7, 4.14, z + 0.86), V(-1, 5.88, z + 0.6)],
      0.048,
      dark,
    )
    stripe(0, z + 1, 4.4)
    const k = group(scene, 0, 0, z)
    box(k, 0, 1.94, 0, 3.87, 3.88, 0.32, m.blue)
    for (let i = 0; i < 10; i++) box(k, 0, 0.22 + i * 0.38, 0.166, 3.83, 0.068, 0.07, m.iron)
    for (const s of [-1, 1]) {
      box(k, s * 1.51, 1.88, 0.2, 0.19, 3.72, 0.08, m.orange)
      box(k, s * 0.76, 1.96, 0.21, 1.08, 0.24, 0.065, steel).rotation.z = s * 0.36
    }
    box(k, 0, 0.12, 0, 3.82, 0.24, 0.43, steel)
    batch(k)
    const block = bounds(0, 2, z, 4, 4, 0.65)
    solid.push(block)
    const lamp = box(g, 0, 3.9, z + 0.66, 2, 0.084, 0.04, lit(amber))
    halo(g, 0, 3.48, z + 0.55, 2.5, 0xffab4c, 0.26)
    // Keep the indicator independent of static geometry.
    scene.attach(lamp)
    return { k, block, lamp }
  }
  deck(0, 5.5, 18, 21)
  rail(-8.84, -5, -8.84, 15.85)
  rail(8.84, -5, 8.84, 15.85)
  rail(-8.8, 15.8, 8.8, 15.8)
  for (const s of [-1, 1]) {
    for (let z = 15; z > -5; z -= 3.5) {
      box(g, s * 2.15, 0.005, z, 0.14, 0.01, 1.9, 0xecc07d)
      box(g, s * 4.48, 0.01, z - 1.08, 0.66, 0.017, 3.45, m.grate)
    }
    box(g, s * 4.08, 0.01, 5.5, 0.07, 0.019, 20.8, steel)
    for (let j = 0; j < 3; j++) lamp(s * 8.46, 13 - j * 7.7, -s)
    for (let i = 0; i < 5; i++) box(g, s * 5.6, 0.006, 13 - i * 4, 5.1, 0.01, 0.024, steel)
  }
  for (let i = 0; i < 3; i++)
    for (const s of [-1, 1])
      box(g, s * 0.39, 0.013, 8.6 - i * 0.54, 0.94, 0.018, 0.17, bone).rotation.y = -s * 0.48
  crate(-6.48, 5, 3.25, 2.28, 0, m.orange)
  crate(-6.48, 5, 3.25, 2.1, 2.28)
  crate(-5.93, 6.53)
  crate(-7, 10, 2.4, 1.53)
  crate(6.6, -1.7, 3.3, 2, 0, m.orange)
  crate(6.7, 0.02)
  for (let i = 0; i < 3; i++)
    line(
      g,
      [
        V(-7, 0.06, 4),
        V(-4, 0.042, 4 + i * 0.12),
        V(-3, 0.045, 2 + i * 0.14),
        V(-4, 0.046, -1 + i * 0.25),
        V(-5, 0.14, -4),
      ],
      0.041,
      i === 0 ? ochre : dark,
    )
  deck(-12, 1, 6, 8, m.blue)
  crane(-12, 1, 0.72, 11.3)
  mast(-6.4, -9, 21, 1.5)
  const dock = g
  for (let i = 0; i < 4; i++) {
    g = group(scene)
    rigs.push(g)
    const z = -18 - i * 17,
      x = i % 2 ? 34 : -32
    cyl(g, x, -2.85, z, 2.15, 8.48, m.wall)
    box(g, x, 1.4, z, 10, 0.63, 10, m.iron)
    cyl(g, x, -4.73, z, 2.51, 1.63, m.iron)
    for (const s of [-1, 1])
      for (const a of [-1, 1]) {
        const X = x + 4.4 * s,
          Z = z + 4.4 * a
        cyl(g, X, -3, Z, 0.37, 8.6, m.iron)
        cyl(g, X, -4.6, Z, 0.48, 1.4, m.orange)
        rod(g, V(X, 1.14, Z), V(x - 4.4 * s, -4.8, Z), 0.16, m.blue)
        rod(g, V(X, 1.14, Z), V(X, -4.8, z - 4.4 * a), 0.16, m.blue)
        if (s === 1) rod(g, V(X, 2.85, Z), V(x - 4.4 * s, 2.85, Z), 0.045, ochre)
        if (a === 1) rod(g, V(X, 2.85, Z), V(X, 2.85, z - 4.4 * a), 0.045, ochre)
        cyl(g, X, 2.2, Z, 0.08, 1.4, steel)
        cyl(g, X, 2.97, Z, 0.12, 0.19, lit(amber, 4))
      }
    for (let i = 0; i < 8; i++) box(g, x, 1.71, z - 4.7 + 1.3 * i, 10.15, 0.22, 0.21, steel)
    if (i === 1 || i === 2) crane(x, z, i === 1 ? -0.3 : -0.41, 13)
    else mast(x, z, i === 3 ? 9 : 22, 1.9)
    for (let j = 0; j < 3; j++) cyl(g, x + 2.8, 2.76 + j * 2, z + 2, 1.2, 2.1, m.orange)
  }
  g = dock
  const gates = [hatch(-5, 'TURBINE HALL', true)]
  next()
  const glass = new T.MeshStandardMaterial({
    color: 0x76b7bf,
    metalness: 0.65,
    roughness: 0.13,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    envMapIntensity: 1.55,
  })
  // Turbine gallery
  deck(0, -16, 18.3, 22, m.iron)
  for (let i = 0; i < 11; i++) {
    box(g, 0, 0.007, -6 - i * 2, 4.28, 0.014, 1.96, m.grate)
    for (const s of [-1, 1]) box(g, s * 2.2, 0.015, -6 - i * 2, 0.085, 0.023, 1.88, ochre)
  }
  box(g, 0, 6.17, -16, 18.6, 0.48, 22.7, m.blue)
  for (const s of [-1, 1]) {
    coll(s * 9.1, 1.1, -16, 0.6, 2.2, 22)
    coll(s * 9.1, 5.53, -16, 0.6, 1.1, 22)
    for (let i = 0; i < 11; i++) {
      const z = -6 - i * 2
      const panel = group(scene)
      box(panel, s * 9.1, 3.592, z, 0.087, 2.782, 1.88, glass)
      destructible(panel, bounds(s * 9.1, 3.592, z, 0.09, 2.782, 1.88), 'glass', glass, 1)
    }
    box(g, s * 9.1, 1.1, -16, 0.61, 2.2, 22, m.wall)
    box(g, s * 9.1, 5.53, -16, 0.61, 1.1, 22, m.blue)
    for (let j = 0; j < 12; j++) box(g, s * 9.05, 3.65, -5 - j * 2, 0.55, 2.9, 0.156, m.iron)
    box(g, s * 9.08, 3.72, -16, 0.58, 0.084, 22, steel)
    for (let j = 0; j < 3; j++) conduit(s * (3 + j * 0.56), 5.41, -5, -27, 0.22, j === 0 ? m.orange : m.blue)
    for (let j = 0; j < 3; j++) {
      const z = -10 - 5 * j
      cyl(g, s * 5.98, 2.7, z, 1.39, 5.42, m.blue, 'y', 32)
      coll(s * 5.98, 2.6, z, 2.77, 5.2, 2.77)
      for (const y of [0.37, 1.12, 3.92, 4.62, 5.39]) {
        cyl(g, s * 5.98, y, z, 1.62, 0.33, m.iron, 'y', 32)
        cyl(g, s * 5.98, y + 0.21, z, 1.52, 0.083, y > 2 ? steel : ochre, 'y', 32)
      }
      for (let a = 0; a < 12; a++)
        cyl(
          g,
          s * 5.98 + Math.sin((a * pi) / 6) * 1.44,
          2.5,
          z + Math.cos((a * pi) / 6) * 1.44,
          0.076,
          2.73,
          m.orange,
        )
      shade(g, s * 5.98, 0, z, 6)
    }
  }
  for (let i = 0; i < 6; i++) {
    const z = -6 - i * 4
    box(g, 0, 5.78, z, 18, 0.44, 0.47, m.iron)
    box(g, 0, 5.46, z, 3.68, 0.22, 0.89, steel)
    box(g, 0, 5.33, z, 3.3, 0.07, 0.4, i === 2 ? dark : lit(0xc3ebee, 1.5))
    if (i !== 2) halo(g, 0, 5.24, z, 3.8, 0x84cdff, 0.09)
    line(g, [V(-5, 5.5, z), V(-2.2, 4.62, z + 0.55), V(1.3, 5.4, z), V(6, 5.47, z)], 0.045, dark)
  }
  crate(-2.86, -14)
  crate(2.98, -19, 1.46, 1.12, 0, m.orange)
  gates.push(hatch(-27, 'NORTH SPAN', false))
  next()
  deck(0, -31, 10, 8)
  deck(0, -47.5, 10, 13)
  for (const s of [-1, 1]) {
    rail(s * 4.86, -27, s * 4.86, -35)
    rail(s * 4.86, -41, s * 4.86, -54)
    lamp(s * 4.64, -34, -s)
    lamp(s * 4.64, -43, -s)
    for (let i = 0; i < 3; i++)
      conduit(s * (5.6 + 0.54 * i), -0.7, -27, -54, 0.25, i === 1 ? m.orange : m.iron)
    for (const z of [-32, -46, -52]) {
      box(g, s * 4.75, 3.4, z, 0.45, 6.8, 0.53, m.orange)
      coll(s * 4.75, 3, z, 0.51, 6, 0.53)
      rod(g, V(s * 4.7, 4.3, z), V(s * 2.4, 6.6, z), 0.17, steel)
      if (z === -32)
        line(
          g,
          [V(s * 4.66, 6.51, -32), V(s * 5, 4.5, -39), V(s * 4.66, 6.51, -46), V(s * 4.66, 6.51, -52)],
          0.047,
          dark,
        )
      if (s === 1) box(g, 0, 6.63, z, 9.5, 0.4, 0.52, m.iron)
    }
  }
  stripe(0, -34.7, 8.75)
  stripe(0, -41.3, 8.75)
  crate(-3.28, -47)
  crate(3.42, -50, 1.9, 1.48)
  const bridge = group(scene, 0, 0, -32)
  box(bridge, 0, -0.32, 0, 5.25, 0.61, 6.1, m.grate)
  for (const s of [-1, 1]) {
    box(bridge, s * 2.56, -0.11, 0, 0.34, 0.22, 6.1, m.orange)
    for (let i = 0; i < 8; i++) box(bridge, s * 2.55, 0.008, -2.7 + i * 0.75, 0.14, 0.02, 0.4, lit(cyan, 3))
  }
  batch(bridge)
  const span = bounds(0, -0.33, -32, 5.35, 0.66, 6.1)
  floors.push(span)
  next()
  deck(0, -67.5, 26, 27, m.deck)
  for (const s of [-1, 1]) {
    for (const [x, z] of [
      [3.5, s < 0 ? -63.3 : -62],
      [5.75, -71.7],
    ]) {
      const barricade = group(scene, s * x, 0, z)
      box(barricade, 0, 0.68, 0, 2.36, 1.36, 0.42, m.wall)
      box(barricade, 0, 1.15, 0, 2.37, 0.19, 0.44, m.orange)
      for (let j = 0; j < 6; j++)
        box(barricade, (j - 2.5) * 0.37, 1.15, 0.23, 0.162, 0.18, 0.028, dark).rotation.z = -0.49
      shade(barricade, 0, 0, 0, 3.38, 1.82)
      destructible(barricade, bounds(s * x, 0.68, z, 2.36, 1.36, 0.42), 'concrete', m.wall, 2)
    }
  }
  for (const s of [-1, 1]) {
    rail(s * 12.82, -54, s * 12.82, -80.8)
    rail(s * 5, -54, s * 12.8, -54)
    mast(s * 11, -77, s === 1 ? 6 : 14)
    for (let j = 0; j < 4; j++) {
      const z = -57 - j * 6.6
      lamp(s * 12.3, z, -s)
      box(g, s * 8.62, 0.017, z, 0.09, 0.035, 6.55, ochre)
      cyl(g, s * 10, 0.89, z, 1.14, 1.78, m.blue)
      cyl(g, s * 10, 1.86, z, 1.25, 0.28, m.iron)
      coll(s * 10, 1, z, 2.34, 2, 2.34)
      shade(g, s * 10, 0, z, 5)
    }
    if (s > 0) crate(6.76, -63.17, 3.4, 2.38, 0, m.blue)
    else crate(-6.48, -60.72, 2.1, 1.28, 0, m.orange)
    crate(s * 7.98, s > 0 ? -68 : -66.6, 2, s > 0 ? 1.9 : 2.32)
    for (let i = 0; i < 4; i++)
      line(
        g,
        [
          V(s * (10 + i * 0.2), 0.12, -80),
          V(s * 8, 0.07, -73 - i * 0.13),
          V(s * 5, 0.07, -72 + i * 0.2),
          V(s * 2, 0.09, -69),
        ],
        0.073,
        i === 0 ? ochre : dark,
      )
  }
  rail(-12.8, -80.82, 12.8, -80.82)
  for (const r of [2, 3.9, 6.3, 6.55]) {
    hoop(g, 0, 0.02, -69, r, 0.058, r === 3.9 ? lit(amber, 2.4) : steel, 96).rotation.x = pi / 2
  }
  for (let i = 0; i < 36; i++) {
    const a = (i * pi) / 18
    box(g, Math.sin(a) * 6.94, 0.014, -69 + Math.cos(a) * 6.94, 0.17, 0.034, 0.51, bone).rotation.y = a
  }
  for (const s of [-1, 1]) {
    box(g, s * 7, 1.68, -76, 2.2, 3.4, 2, m.iron)
    coll(s * 7, 2, -76, 2.5, 5, 2)
    box(g, s * 3, 0.66, -75, 1.89, 1.32, 1.13, m.blue)
    coll(s * 3, 0.7, -75, 1.95, 1.4, 1.2)
    sign(g, s * 3, 1, -74.414, 1.61, 0.41, s < 0 ? 'RETURN' : 'REPEAT')
  }
  next()
  const vapor = vents(scene)
  const fog = new T.FogExp2(0xd9a992, 0.017)
  scene.fog = fog
  const sky = new T.HemisphereLight(0xbde5ff, 0xa18a80, 1.5)
  const sun = new T.DirectionalLight(0xffc28a, 3.15)
  sun.position.set(26, 24, -89.5)
  sun.target.position.set(0, 0, -32.5)
  sun.castShadow = true
  sun.shadow.mapSize.set(3072, 2560)
  Object.assign(sun.shadow.camera, { left: -35, right: 35, top: 32, bottom: -23, near: 0.5, far: 138 })
  sun.shadow.normalBias = 0.035
  sun.shadow.bias = -0.0002
  const lights = [0, 1, 2, 3, 4].map(() => new T.PointLight(cyan, 0, 10, 1.65))
  scene.add(sky, sun, sun.target, ...lights)
  const motes = new Float32Array(1500 * 3)
  for (let i = 0; i < motes.length; ) {
    motes[i++] = Math.random() * 34 - 17
    motes[i++] = Math.random() * 13
    motes[i++] = Math.random() * 110 - 88
  }
  const dust = new T.BufferGeometry()
  dust.setAttribute('position', new T.BufferAttribute(motes, 3))
  const flecks = new T.Points(
    dust,
    new T.PointsMaterial({
      map: fade,
      color: 0xffd5a5,
      size: 0.033,
      transparent: true,
      opacity: 0.66,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )
  scene.add(flecks)
  const hallFog = new T.Color(0x244556)
  let shadowRevision = 0
  function environment(pos: Vec, indoor: number, time: number) {
    // Re-bake on a change in the intact shell, not while individual chips are settling.
    let revision = 0
    for (const piece of breakables)
      if (piece.kind !== 'glass') revision = revision * 2 + Number(piece.root.visible)
    if (revision !== shadowRevision) {
      scene.userData.shadowChanged = true
      shadowRevision = revision
    }
    vapor(time)
    scene.environmentIntensity = 0.26 - indoor * 0.2
    sky.intensity = 1.43 - indoor * 0.95
    fog.density = 0.0126 + indoor * 0.012
    fog.color.set(0xd2a283).lerp(hallFog, indoor)
    flecks.position.set(Math.sin(time * 0.25) * 3, Math.cos(time * 0.33), Math.sin(time * 0.22) * 3)
    lights[0].position.copy(pos)
    lights[0].intensity = 1.5 + indoor * 2.25
    lights[0].color.set(0xb8deff)
    for (const [j, l] of lights.slice(1, 4).entries()) {
      l.position.set(j === 1 ? -3 : 2, 3.53, -9 - j * 7)
      l.color.set(j === 1 ? 0xff793e : 0x87ceeb)
      l.intensity = indoor * (39 + Math.sin(time * 5) * 1.65)
    }
  }
  function setShadowSize(width: number) {
    const map = sun.shadow
    if (map.mapSize.x === width) return
    map.map?.dispose()
    map.map = null
    map.mapSize.set(width, Math.round((width * 5) / 6))
    scene.userData.shadowChanged = true
  }
  return {
    setShadowSize,
    gates,
    solid,
    floors,
    span,
    bridge,
    environment,
    flash: lights[4],
    breakables,
    rigs,
  }
}
