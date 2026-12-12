import * as T from 'three'
import {
  V,
  batch,
  bone,
  box,
  cyl,
  dark,
  group,
  hoop,
  ink,
  line,
  lit,
  ochre,
  pi,
  rod,
  shade,
  paint,
  steel,
  type Surfaces,
  white,
} from './art'

const ivory = '#e5e0c3',
  graphite = '#172831',
  safety = '#ef9d39'

function graphics() {
  let seed = 193
  function rand() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const map = ink(1024, 1024, (c) => {
    function tile(n: number, draw: () => void) {
      c.save()
      c.translate((n % 4) * 256, Math.floor(n / 4) * 256)
      c.beginPath()
      c.rect(3, 3, 250, 250)
      c.clip()
      c.textBaseline = 'middle'
      c.textAlign = 'center'
      draw()
      c.globalCompositeOperation = 'destination-out'
      c.fillStyle = '#000'
      for (let j = 0; j < 620; j++)
        c.fillRect(rand() * 256, rand() * 256, 1 + rand() * rand() * 11, rand() * 3)
      c.restore()
    }
    const label = (title: string, y: number, size: number, color = ivory) => {
      c.font = `700 ${size}px f0,sans-serif`
      c.fillStyle = color
      c.fillText(title, 128, y, 228)
    }
    const disk = (r: number, color: string) => {
      c.fillStyle = color
      c.beginPath()
      c.arc(128, 128, r, 0, 2 * pi)
      c.fill()
    }
    tile(0, () => {
      disk(122, ivory)
      c.save()
      c.translate(128, 128)
      for (let i = -20; i <= 20; i++) {
        c.save()
        c.rotate(i * 0.115)
        c.fillStyle = i > 13 ? '#c33014' : graphite
        c.fillRect(-2, -106, 4, i % 5 === 0 ? 25 : 12)
        c.restore()
      }
      c.rotate(0.64)
      c.fillStyle = '#c33014'
      c.fillRect(-3, -96, 6, 123)
      c.restore()
      disk(11, graphite)
      label('BAR', 185, 25, graphite)
      label('0', 206, 24, graphite)
    })
    tile(1, () => {
      c.fillStyle = graphite
      c.fillRect(0, 0, 256, 256)
      c.fillStyle = safety
      for (let i = -1; i < 6; i++) {
        const x = i * 56
        c.beginPath()
        c.moveTo(x, 0)
        c.lineTo(x + 26, 0)
        c.lineTo(x - 3, 256)
        c.lineTo(x - 29, 256)
        c.fill()
      }
    })
    tile(2, () => {
      c.fillStyle = ivory
      c.fillRect(0, 0, 256, 256)
      c.fillStyle = '#b9431a'
      c.fillRect(0, 0, 256, 76)
      label('DANGER', 40, 55)
      label('HIGH', 123, 70, graphite)
      label('VOLTAGE', 196, 72, graphite)
    })
    tile(3, () => {
      c.fillStyle = graphite
      c.fillRect(0, 0, 256, 256)
      label('BW   /   83', 60, 71)
      label('PHASE TEST', 134, 36, safety)
      c.fillStyle = ivory
      for (let x = 14; x < 240; x += 4 + rand() * 5) c.fillRect(x, 175, rand() * 4 + 1, 58)
    })
    for (let i = 0; i < 6; i++)
      tile(4 + i, () => {
        if (i === 2) {
          c.fillStyle = '#a2391d'
          c.fillRect(0, 0, 256, 256)
          label('T–03', 90, 127)
          label('OFFLINE', 199, 59)
        } else {
          label(`T–0${i + 1}`, 108, 170)
          label('PRESSURE FEED', 217, 36, safety)
        }
      })
    tile(10, () => {
      for (let i = 0; i < 4; i++) {
        c.fillStyle = i % 2 ? safety : ivory
        c.fillRect(6 + i * 70, 25, 30, 205)
      }
    })
    tile(11, () => {
      c.fillStyle = ivory
      c.fillRect(6, 6, 244, 10)
      label('KEEP  CLEAR', 125, 145)
      c.fillRect(6, 240, 244, 10)
    })
    tile(12, () => {
      label('03', 100, 197)
      label('NORTH  SPAN', 221, 42, safety)
    })
    tile(13, () => {
      for (let i = 0; i < 3; i++) {
        c.beginPath()
        c.moveTo(20, 86 * i + 41)
        c.lineTo(128, 86 * i + 7)
        c.lineTo(236, 86 * i + 41)
        c.strokeStyle = ivory
        c.lineWidth = 15
        c.stroke()
      }
    })
    tile(14, () => {
      label('MUSTER', 87, 113)
      label('12  PERSONS', 187, 57)
      c.fillStyle = ivory
      c.fillRect(14, 144, 228, 7)
    })
    tile(15, () => {
      c.fillStyle = '#7d3219'
      for (let j = 0; j < 180; j++) {
        const x = rand() * 256
        c.fillRect(x, 0, rand() * 7, rand() ** 5 * 234 + 5)
      }
    })
  })
  const paint = new T.MeshStandardMaterial({ map, roughness: 0.72, metalness: 0.1, alphaTest: 0.47 })
  return function stamp(
    g: T.Object3D,
    n: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    floor = false,
  ) {
    const geo = new T.PlaneGeometry(w, h)
    const uv = geo.attributes.uv
    for (let j = 0; j < 4; j++)
      uv.setXY(
        j,
        ((n % 4) + 0.02 + 0.96 * uv.getX(j)) / 4,
        (3 - Math.floor(n / 4) + 0.02 + 0.96 * uv.getY(j)) / 4,
      )
    const face = new T.Mesh(geo, paint)
    face.position.set(x, y, z)
    if (floor) face.rotation.x = -pi / 2
    g.add(face)
    return face
  }
}

export function dress(scene: T.Scene, m: Surfaces) {
  const stamp = graphics()
  const shell = group(scene),
    trim = group(scene)
  const beacon = new T.MeshBasicMaterial({ color: 0xff4716 })
  const rubber = 0x121c21,
    zinc = 0x889da0,
    brass = 0xa77840
  const sides = [-1, 1]
  function plate(g: T.Object3D, x: number, y: number, z: number, w: number, h: number) {
    box(g, x, y, z, w, h, 0.11, m.iron)
    for (const a of sides)
      for (const b of sides)
        cyl(g, x + a * (w * 0.5 - 0.064), y + b * (h * 0.5 - 0.064), z + 0.069, 0.034, 0.033, zinc, 'z', 6)
  }
  function dial(g: T.Object3D, x: number, y: number, z: number, r: number) {
    cyl(g, x, y, z, r, 0.14, dark, 'z', 20)
    cyl(g, x, y, z + 0.08, r * 0.97, 0.06, brass, 'z', 20)
    cyl(g, x, y, z + 0.115, r * 0.9, 0.02, rubber, 'z', 20)
    stamp(g, 0, x, y, z + 0.129, r * 1.78, r * 1.78)
  }
  function caution(g: T.Object3D, x: number, y: number, z: number) {
    cyl(g, x, y, z, 0.135, 0.13, dark, 'y', 10)
    cyl(g, x, y + 0.17, z, 0.09, 0.235, beacon, 'y', 10)
    cyl(g, x, y + 0.29, z, 0.106, 0.037, steel, 'y', 10)
    for (const a of sides) box(g, x + a * 0.094, y + 0.17, z, 0.02, 0.22, 0.022, dark)
  }
  function lifering(x: number, z: number) {
    const g = group(trim, x, 0.74, z)
    g.rotation.y = (-Math.sign(x) * pi) / 2
    box(g, 0, 0, 0, 0.15, 0.9, 0.13, steel)
    hoop(g, 0, 0, 0.12, 0.343, 0.085, 0xe7501c, 32)
    hoop(g, 0, 0, 0.12, 0.46, 0.014, bone, 32)
    for (let i = 0; i < 4; i++) {
      const k = group(g)
      k.rotation.z = ((i + 0.5) * pi) / 2
      cyl(k, 0, 0.339, 0.12, 0.091, 0.156, bone, 'x', 9)
      box(k, 0, 0.42, 0.12, 0.045, 0.089, 0.033, bone)
    }
  }
  lifering(8.84, 8.35)
  lifering(-8.84, -1.2)
  lifering(4.86, -48.42)
  lifering(-12.82, -60.45)
  // Windward parapet and rain flashing. Leave the existing fan grilles and hatch travel clear.
  for (const z of [-5, -27]) {
    const face = group(shell, 0, 0, z),
      detail = group(trim, 0, 0, z)
    box(face, 0, 6.12, 0, 18.86, 0.24, 1.42, m.iron)
    box(face, 0, 6.235, 0.71, 18.92, 0.08, 0.13, m.orange)
    box(face, 0, 5.94, 0.595, 18.6, 0.075, 0.19, dark)
    for (const s of sides) {
      for (const x of [2.12, 5.6, 8.85]) {
        plate(detail, x * s, 5.62, 0.601, 0.45, 0.53)
        plate(detail, x * s, 0.26, 0.615, 0.39, 0.5)
        for (const y of [0.98, 1.16, 2.18, 3.98, 4.16]) cyl(detail, x * s, y, 0.6, 0.046, 0.054, zinc, 'z', 6)
        box(detail, x * s, 2.27, 0.553, 0.32, 0.067, 0.095, bone)
      }
      box(face, s * 3.925, 5.52, 0.368, 3.1, 0.095, 0.105, m.iron)
      box(face, s * 3.925, 0.125, 0.4, 3.25, 0.25, 0.19, dark)
      stamp(detail, 15, s * 3.925, 5.03, 0.327, 2.99, 0.91)
      stamp(detail, 15, s * 7.25, 1.85, 0.327, 2.74, 0.94)
      box(face, s * 1.703, 5.46, 0.555, 0.38, 0.32, 0.29, steel).rotation.z = pi / 4
      for (const y of [0.6, 2.98]) {
        box(detail, s * 2.08, y, 0.617, 0.238, 0.32, 0.108, steel)
        cyl(detail, s * 2.08, y, 0.69, 0.077, 0.049, dark, 'z', 8)
        cyl(detail, s * 2.08, y, 0.721, 0.038, 0.025, zinc, 'z', 6)
      }
      const bracket = group(face, s * 2.45, 3.88, 0.5)
      box(bracket, 0, 0, 0, 0.44, 0.53, 0.42, m.iron)
      stamp(detail, 10, s * 2.45, 3.88, 0.716, 0.34, 0.275)
      box(face, s * 1.83, 4.81, 0.53, 0.065, 1.32, 0.1, steel)
      box(face, s * 3.89, 5.67, 0.614, 2.48, 0.16, 0.28, steel)
      box(face, s * 3.89, 5.59, 0.713, 2.21, 0.035, 0.16, lit(white, 1.75))
    }
    for (const y of [4.23, 5.32]) box(face, 0, y, 0.536, 3.71, 0.054, 0.084, steel)
    stamp(detail, 1, 0, 5.71, 0.513, 2.08, 0.157)
    for (const s of sides) {
      for (let i = 0; i <= 6; i++) {
        const x = s * (2.08 + i * 1.12)
        cyl(face, x, 6.79, -0.425, 0.034, 1.16, steel, 'y', 7)
      }
      for (const y of [6.68, 7.27])
        rod(face, V(s * 2.08, y, -0.425), V(s * 8.8, y, -0.425), 0.035, y > 7 ? ochre : steel)
      caution(detail, s * 8.83, 6.29, 0.34)
    }
  }
  const bank = group(trim, 0, 0, -5)
  for (const x of [4.57, 4.84, 5.11]) {
    const radius = x === 4.57 ? 0.085 : 0.103
    cyl(bank, x, 2.91, 0.488, radius, 5.82, x === 4.57 ? brass : m.blue, 'y', 12)
    for (const y of [0.49, 1.44, 4.44, 5.52]) cyl(bank, x, y, 0.488, radius * 1.34, 0.097, steel, 'y', 10)
  }
  for (const y of [0.52, 1.45, 4.42, 5.52]) {
    box(bank, 4.86, y, 0.628, 1.03, 0.08, 0.07, zinc)
    box(bank, -5.985, y, 0.657, 0.89, 0.08, 0.07, zinc)
  }
  plate(bank, 3.34, 2.67, 0.433, 1.23, 1.77)
  box(bank, 3.34, 2.64, 0.52, 1.04, 1.51, 0.1, m.blue)
  stamp(bank, 2, 3.34, 2.66, 0.58, 0.64, 0.59)
  stamp(bank, 3, 3.34, 2.116, 0.58, 0.59, 0.22)
  for (let i = 0; i < 4; i++) box(bank, 3.34, 3.125 + i * 0.06, 0.583, 0.68, 0.028, 0.052, steel)
  for (const s of sides) {
    line(
      bank,
      [
        V(3.34 + 0.31 * s, 1.92, 0.515),
        V(3.34 + 0.31 * s, 0.77, 0.518),
        V(3.34 + 0.4 * s, 0.166, 0.66),
        V(3.15 + 0.375 * s, 0.063, 1.52),
      ],
      0.052,
      rubber,
    )
    for (let i = 0; i < 2; i++) box(bank, 3.34 + 0.31 * s, 1.72 - 0.11 * i, 0.52, 0.133, 0.065, 0.132, brass)
  }
  for (const s of sides) {
    for (let j = 0; j < 6; j++) {
      const z = 13.92 - j * 3.5
      box(trim, s * 4.48, 0.027, z, 0.704, 0.019, 0.067, steel)
      for (const x of [4.19, 4.77]) cyl(trim, s * x, 0.038, z, 0.025, 0.02, zinc, 'y', 6)
    }
    for (const x of [2.67, 3.69])
      for (let i = 0; i < 4; i++) box(trim, s * x, 0.01, 12.88 - i * 4, 0.018, 0.009, 3.98, steel)
    const marking = stamp(trim, 11, s * 3.18, 0.018, 8.46, 2.8, 0.46, true)
    marking.rotation.set(-pi / 2, (-s * pi) / 2, 0, 'YXZ')
    for (const z of [11.03, 5.84]) stamp(trim, 1, s * 3.18, 0.018, z, 1.04, 0.26, true)
  }
  stamp(trim, 14, 6.35, 0.016, 9.43, 2.24, 1.4, true)
  for (const x of [5.1, 7.58]) box(trim, x, 0.016, 9.43, 0.07, 0.011, 1.65, bone)
  // The maintenance gallery is carried by the casings, clear of the glass wall.
  const walk = group(shell, 4.14, 3.54, -17.23)
  box(walk, 0, 0, 0, 0.81, 0.115, 9.28, m.grate)
  for (const s of sides) {
    box(walk, s * 0.38, -0.085, 0, 0.077, 0.216, 9.38, m.iron)
    box(walk, s * 0.38, -0.179, 0, 0.131, 0.044, 9.38, steel)
    box(walk, 0, 0.037, s * 4.64, 0.86, 0.297, 0.11, m.orange)
  }
  for (const y of [0.21, 0.6, 1.055])
    rod(walk, V(-0.38, y, 4.61), V(-0.38, y, -4.61), y === 1.055 ? 0.043 : 0.028, y === 0.6 ? steel : ochre)
  for (let i = 0; i < 7; i++) {
    const z = 4.61 - i * (9.22 / 6)
    cyl(walk, -0.38, 0.54, z, 0.036, 1.087, steel, 'y', 8)
    box(walk, -0.38, 0.114, z, 0.11, 0.27, 0.12, steel)
    if (i === 0 || i === 6) {
      cyl(walk, 0.38, 0.54, z, 0.034, 1.087, steel, 'y', 8)
      for (const y of [0.6, 1.055]) rod(walk, V(-0.38, y, z), V(0.38, y, z), 0.039, ochre)
    }
  }
  for (const z of [-15, -20]) {
    const anchor = group(shell, 4.14, 3.54, z)
    box(anchor, 0.14, -0.22, 0, 1.27, 0.14, 0.196, m.iron)
    rod(anchor, V(-0.33, -0.25, 0), V(0.65, -1.03, 0), 0.069, m.orange)
    box(anchor, -0.12, -0.334, 0, 0.252, 0.117, 1.26, dark)
    box(anchor, -0.12, -0.405, 0, 0.223, 0.037, 1.083, lit(white, 2.1))
    for (const side of sides) box(anchor, -0.12, -0.389, 0.446 * side, 0.276, 0.108, 0.043, steel)
  }
  for (const z of [-13, -17.7, -21.7]) {
    cyl(shell, 3.76, 5.25, z, 0.025, 1.42, zinc, 'y', 8)
    cyl(shell, 3.76, 4.654, z, 0.052, 0.25, brass, 'y', 8)
  }
  for (const delta of [0, 0.084])
    line(
      trim,
      [V(3.84, 3.34, -15), V(3.811, 2.78 + delta, -16.24), V(4.01, 2.64 + delta, -17.45), V(4.17, 3.36, -20)],
      0.037,
      rubber,
    )
  function damagedBay(g: T.Group) {
    box(g, 0, 2.56, 1.53, 1.32, 2.12, 0.172, m.iron)
    box(g, 0, 2.56, 1.628, 1.165, 1.89, 0.044, rubber)
    for (const a of sides) {
      box(g, a * 0.599, 2.56, 1.69, 0.062, 1.92, 0.133, steel)
      box(g, 0, 2.57 + a * 0.94, 1.71, 1.24, 0.088, 0.141, m.orange)
    }
    for (let i = 0; i < 5; i++) {
      const x = -0.407 + 0.205 * i
      box(g, x, 2.72, 1.691, 0.135, 1.03, 0.128, i === 3 ? m.iron : steel)
      for (const y of [2.28, 3.153]) cyl(g, x, y, 1.786, 0.056, 0.073, brass, 'z', 6)
      const length = i === 1 ? 1.52 : i === 3 ? 0.89 : 0.18
      line(
        g,
        [
          V(x, 3.153, 1.812),
          V(x + 0.07, 2.945, 1.924),
          V(x - 0.071, 2.537 - length * 0.27, 1.875),
          V(x - 0.121, 2.28 - length * 0.67, 1.84),
        ],
        0.034,
        i === 1 || i === 4 ? ochre : rubber,
      )
    }
    box(g, 0, 3.336, 1.737, 0.98, 0.054, 0.053, lit(0xff9a50, 2.2))
    stamp(g, 1, 0, 1.626, 1.793, 1.21, 0.104)
    const door = group(g, -0.633, 2.618, 1.694)
    door.rotation.order = 'YXZ'
    door.rotation.y = -0.497
    door.rotation.z = 0.205
    plate(door, -0.486, 0, 0, 0.998, 1.768)
    box(door, -0.486, 0, 0.069, 0.841, 1.629, 0.061, m.blue)
    stamp(door, 6, -0.486, 0.324, 0.104, 0.699, 0.626)
    stamp(door, 15, -0.486, -0.207, 0.105, 0.76, 0.477)
    for (let i = 0; i < 4; i++) box(door, -0.486, -0.44 - 0.075 * i, 0.118, 0.612, 0.033, 0.071, dark)
    for (const y of [1.907, 3.287]) cyl(g, -0.651, y, 1.704, 0.063, 0.205, zinc, 'y', 9)
    line(
      g,
      [V(0.36, 1.76, 1.66), V(0.29, 1.31, 1.85), V(-0.103, 0.76, 1.82), V(-0.317, 0.37, 1.524)],
      0.058,
      rubber,
    )
    line(
      g,
      [V(-0.112, 1.75, 1.695), V(-0.213, 1.17, 1.791), V(-0.384, 0.89, 1.78), V(-0.477, 0.71, 1.595)],
      0.035,
      brass,
    )
    const shield = group(g, 0, 4.362, 1.67)
    shield.rotation.z = -0.137
    box(shield, 0, 0, 0, 1.634, 0.529, 0.122, m.iron)
    stamp(shield, 1, 0, 0, 0.068, 1.558, 0.262)
    for (const a of sides) {
      box(shield, a * 0.69, 0, -0.166, 0.12, 0.441, 0.346, steel)
      cyl(shield, a * 0.69, 0.193, 0.068, 0.046, 0.039, zinc, 'z', 6)
    }
    line(
      g,
      [
        V(0.142, 5.424, 1.421),
        V(0.538, 4.918, 1.704),
        V(0.726, 4.389, 1.865),
        V(0.513, 3.911, 1.932),
        V(0.239, 3.506, 1.746),
      ],
      0.064,
      rubber,
    )
    shade(g, 0, 0, 1.75, 2.34, 1.267)
  }
  for (const s of sides) {
    for (let i = 0; i < 3; i++) {
      const z = -10 - 5 * i,
        x = 5.98 * s
      const g = group(trim, x, 0, z)
      g.rotation.y = (-s * pi) / 4
      if (s < 0 && i === 1) damagedBay(g)
      else {
        plate(g, 0, 2.584, 1.456, 0.98, 1.908)
        box(g, 0, 2.59, 1.54, 0.797, 1.674, 0.08, m.blue)
        stamp(g, 4 + 2 * i + (s > 0 ? 1 : 0), 0, 3.081, 1.587, 0.74, 0.507)
        dial(g, 0, 2.49, 1.626, 0.276)
        for (let j = 0; j < 6; j++) box(g, 0, 1.874 + j * 0.045, 1.596, 0.579, 0.026, 0.057, dark)
        for (const a of sides) {
          cyl(g, a * 0.54, 2.583, 1.39, 0.051, 2.42, brass, 'y', 9)
          for (const y of [1.71, 2.44, 3.43]) cyl(g, a * 0.54, y, 1.39, 0.075, 0.099, steel, 'y', 8)
        }
      }
      for (let j = 0; j < 14; j++) {
        const k = group(g)
        k.rotation.y = (2 * pi * j) / 14
        for (const y of [1.12, 3.92]) {
          box(k, 0, y, 1.614, 0.147, 0.297, 0.096, steel)
          cyl(k, 0, y, 1.68, 0.057, 0.058, zinc, 'z', 6)
        }
      }
      for (const a of sides) {
        const x1 = s * (5.98 + a * 0.127)
        line(
          trim,
          [
            V(x1, 0.65, z + 1.41),
            V(x1, 0.16, z + 1.757),
            V(s * (5.68 + a * 0.157), 0.061, z + 2 + a * 0.074),
            V(s * 4.29, 0.064, z + 2 + a * 0.074),
          ],
          0.055,
          a === 1 ? rubber : m.iron,
        )
      }
      stamp(trim, 1, s * 3.42, 0.022, z + 2, 1.22, 0.224, true)
    }
    for (let i = 0; i < 5; i++) {
      const z = -8 - i * 4
      box(trim, s * 2.206, 5.79, z, 0.094, 0.27, 3.92, steel)
      box(trim, s * 2.206, 5.67, z, 0.274, 0.087, 3.92, m.iron)
      for (let j = 0; j < 4; j++) box(trim, s * 2.206, 5.612, z - 1.6 + j * 0.999, 0.156, 0.041, 0.217, ochre)
    }
    for (let i = 0; i < 6; i++) {
      const z = -6 - i * 4
      box(shell, s * 3.565, 5.09, z, 1.92, 0.104, 0.23, m.iron)
      for (const x of [2.667, 4.469]) box(shell, s * x, 5.35, z, 0.084, 0.551, 0.23, steel)
      for (let j = 0; j < 3; j++) box(trim, s * (1.109 + 0.116 * j), 5.304, z, 0.031, 0.067, 0.51, steel)
    }
    for (let j = 0; j < 11; j++) {
      const z = -6 - j * 2
      box(trim, s * 1.94, 0.018, z, 0.097, 0.011, 1.92, steel)
      for (const a of sides) cyl(trim, s * 1.94, 0.03, z + a * 0.837, 0.044, 0.019, zinc, 'y', 6)
    }
    for (const a of sides)
      line(
        trim,
        [
          V(s * (3.86 + a * 0.25), 2.64, -26.34),
          V(s * (3.86 + a * 0.25), 1.2, -26.45),
          V(s * (3.86 + a * 0.25), 0.315, -26.436),
          V(s * 2.13, 0.37 + a * 0.12, -26.394),
        ],
        0.062,
        rubber,
      )
  }
  for (const z of [-8, -16, -24]) stamp(trim, 13, 0, 0.022, z, 1.05, 1.41, true)
  // Lift bearings stay beside the retracting span, outside its travel.
  for (const s of sides) {
    for (const z of [-32, -46, -52]) {
      const k = group(shell, s * 4.75, 0, z)
      for (const y of [0.23, 4.24, 6.51]) {
        plate(k, 0, y, 0.307, 0.566, 0.478)
        box(k, 0, y, 0, 0.51, 0.388, 0.57, m.iron)
      }
      for (const y of [1.01, 1.22, 1.43]) box(k, 0, y, 0, 0.475, 0.095, 0.553, bone)
      cyl(k, 0, 4.24, 0.412, 0.154, 0.09, steel, 'z', 8)
      cyl(k, 0, 4.24, 0.477, 0.076, 0.065, brass, 'z', 6)
      cyl(k, -0.89 * s, 6.64, 0.282, 0.112, 0.127, zinc, 'z', 8)
      box(k, -1.47 * s, 6.638, 0.284, 1.774, 0.305, 0.083, m.blue)
      stamp(k, 1, -1.47 * s, 6.638, 0.333, 1.65, 0.219)
      box(k, -0.096 * s, 6.848, 0, 0.718, 0.119, 0.62, m.iron)
      caution(trim, s * 4.75, 6.94, z)
      for (const a of sides) rod(k, V(0, 4.36, 0.233 * a), V(-2.218 * s, 6.575, 0.233 * a), 0.046, zinc)
    }
    for (const z of [-35, -41]) {
      const end = z === -35 ? -1 : 1
      const k = group(shell, s * 3.767, -0.46, z)
      box(k, 0, 0, 0.064 * end, 2.13, 0.934, 0.208, m.iron)
      box(k, 0, 0, 0.19 * end, 1.723, 0.737, 0.136, dark)
      cyl(k, 0, 0, 0.255 * end, 0.305, 0.208, steel, 'z', 14)
      cyl(k, 0, 0, 0.372 * end, 0.226, 0.069, ochre, 'z', 14)
      cyl(k, 0, 0, 0.422 * end, 0.152, 0.073, m.iron, 'z', 8)
      for (const a of sides) box(k, a * 0.69, 0, 0.245 * end, 0.142, 0.842, 0.121, m.orange)
      box(k, 0, -0.55, 0, 2.308, 0.179, 0.31, steel)
      line(
        k,
        [
          V(s * 0.697, -0.33, 0.16 * end),
          V(s * 0.69, -1.494, 0.24 * end),
          V(1.37 * s, -2.047, 0.2 * end),
          V(1.84 * s, -0.2, 0),
        ],
        0.076,
        rubber,
      )
    }
    for (const z of [-30, -44, -49, -53]) {
      box(trim, s * 5.746, -1.013, z, 2.438, 0.176, 0.243, steel)
      rod(trim, V(5.036 * s, -2.315, z), V(6.822 * s, -1.063, z), 0.086, m.iron)
      box(trim, s * 5.036, -1.65, z, 0.24, 1.638, 0.24, m.iron)
    }
    for (const z of [-42.8, -45.45, -48.1, -50.75, -53.4]) {
      box(trim, s * 2.7, 0.015, z, 0.073, 0.018, 2.55, ochre)
      box(trim, s * 3.5, 0.015, z, 0.692, 0.018, 0.062, steel)
    }
  }
  stamp(trim, 12, 0.06, 0.018, -31.97, 1.83, 1.72, true)
  stamp(trim, 11, 0, 0.018, -33.95, 2.59, 0.528, true)
  stamp(trim, 13, 0, 0.018, -51.25, 1.27, 1.774, true)
  // The forward bearings have buckled. Both ends are anchored to fixed tank lids.
  const rack = group(shell, -10.245, 4.35, -66.9)
  rack.rotation.x = 0.215
  const support = (x: number, z: number) =>
    V(x - 10.245, 4.35 - Math.sin(0.215) * z, -66.9 + Math.cos(0.215) * z)
  for (const a of sides) {
    const zz = -66.9 + 3.3 * a
    for (const x of [-0.54, 0.56]) {
      const foot = V(-10 + x, 2.1, zz)
      const end = support(x + 0.245, a * 3.377)
      cyl(shell, foot.x, 2.224, zz, 0.217, 0.34, m.iron, 'y', 12)
      if (a > 0) {
        const kink = foot.clone().lerp(end, 0.58)
        kink.x -= 0.33
        rod(shell, foot, kink, 0.134, m.orange)
        rod(shell, kink, end, 0.134, m.orange)
        cyl(shell, kink.x, kink.y, kink.z, 0.162, 0.183, steel, 'z', 8)
      } else rod(shell, foot, end, 0.149, m.orange)
      rod(shell, foot, support(x + 0.245, a * 1.286), 0.063, steel)
    }
    const edge = 1.17 * a
    box(rack, edge, -0.153, 0, 0.148, 0.36, 7.92, m.iron)
    box(rack, edge, -0.322, 0, 0.237, 0.066, 7.94, steel)
    for (const y of [0.51, 1.053]) {
      rod(rack, V(edge, y, -3.87), V(edge, y, 0.36), 0.047, y > 0.7 ? ochre : zinc)
      rod(rack, V(edge, y, 0.36), V(edge - 0.175, y - 0.209, 1.98), 0.047, y > 0.7 ? ochre : zinc)
      rod(
        rack,
        V(edge - 0.175, y - 0.209, 1.98),
        V(edge - 0.477, y - 0.512, 3.226),
        0.047,
        y > 0.7 ? ochre : zinc,
      )
    }
    for (const zz of [-3.87, -1.85, 0.36]) cyl(rack, edge, 0.49, zz, 0.048, 1.166, steel, 'y', 9)
    rod(rack, V(edge, 0, 1.98), V(edge - 0.175, 0.844, 1.98), 0.052, m.orange)
    for (const z of [-3.3, -1.52, 0, 1.85, 3.3]) box(rack, edge, -0.169, z, 0.211, 0.328, 0.165, ochre)
  }
  box(rack, 0, 0, 0, 2.39, 0.14, 7.89, m.grate)
  for (const z of [-3.86, 3.86]) {
    box(rack, 0, -0.116, z, 2.561, 0.357, 0.199, m.blue)
    stamp(rack, 1, 0, -0.117, z + 0.106, 2.43, 0.169)
  }
  const cabinet = group(rack, -0.21, 0.074, -2.36)
  box(cabinet, 0, 0.68, 0, 1.43, 1.36, 2.064, m.blue)
  box(cabinet, 0, 1.38, 0, 1.58, 0.116, 2.17, m.iron)
  for (let i = 0; i < 8; i++)
    box(cabinet, 0, 0.263 + 0.127 * i, 1.048, 1.13, 0.072, 0.118, steel).rotation.x = 0.38
  for (const s of sides) box(cabinet, 0.687 * s, 0.688, 1.041, 0.081, 1.232, 0.119, m.orange)
  const whip = group(cabinet, -0.191, 1.4, -0.468)
  whip.rotation.z = -0.257
  cyl(whip, 0, 1.361, 0, 0.068, 2.76, steel)
  for (const y of [1.71, 2.19, 2.551]) box(whip, 0.165, y, 0, 1.499, 0.085, 0.136, m.iron)
  caution(whip, 0, 2.825, 0)
  for (let i = 0; i < 3; i++)
    line(
      rack,
      [
        V(1.09, -0.216, -3.52),
        V(1.258, 0.106, -2.095),
        V(1.173, -0.916 - i * 0.145, -0.232),
        V(1.183, -1.104 - i * 0.193, 1.136),
        V(1.072, -0.191, 3.042),
      ],
      0.056,
      i === 1 ? ochre : rubber,
    )
  shade(scene, -10.282, 0, -66.674, 4.991, 11.704)
  // Recessed inspection covers stop before the movable barricades.
  function hatch(x: number, z: number, w: number, d: number, grille = false) {
    box(trim, x, 0.006, z, w, 0.012, d, rubber)
    box(trim, x, 0.013, z, w - 0.058, 0.013, d - 0.063, steel)
    box(trim, x, 0.019, z, w - 0.147, 0.01, d - 0.163, grille ? m.grate : m.iron)
    for (const a of sides)
      for (const b of sides) {
        const px = x + a * (w * 0.5 - 0.158),
          pz = z + b * (d * 0.5 - 0.164)
        cyl(trim, px, 0.026, pz, 0.055, 0.012, dark, 'y', 8)
        cyl(trim, px, 0.035, pz, 0.029, 0.012, zinc, 'y', 6)
      }
    for (const px of [x - 0.177, x + 0.177])
      box(trim, px, 0.026, z + d * 0.5 - 0.226, 0.246, 0.01, 0.056, dark)
  }
  hatch(-0.24, -60.674, 3.083, 1.918)
  hatch(0.278, -58.72, 2.024, 1.847, true)
  hatch(2.289, -59.364, 1.84, 3.138)
  hatch(-1.826, -58.72, 1.962, 1.847)
  hatch(-4.769, -56.144, 1.633, 3.49, true)
  hatch(6.068, -58.231, 2.31, 2.82)
  stamp(trim, 11, -0.167, 0.032, -60.786, 1.56, 0.357, true)
  stamp(trim, 10, 2.792, 0.032, -58.449, 0.29, 0.573, true)
  stamp(trim, 3, -4.814, 0.033, -55.563, 0.483, 0.248, true)
  for (let i = 0; i < 3; i++) {
    const shift = i * 0.141
    const points = [
      V(-9.718, 0.188, -57.04 + shift),
      V(-8.193, 0.064, -58.174 + shift),
      V(-6.109, 0.064, -58.617 + shift),
      V(-4.476, 0.063, -60.075 + shift),
      V(-2.893, 0.072, -60.287 + shift),
      V(-1.684 + shift, 0.088, -60.169 + shift),
      V(-1.354 + shift, 0.078, -61.241),
      V(-1.36 + shift, 0.051, -62.663),
    ]
    const sheath = line(trim, points, 0.057, i === 1 ? m.orange : rubber)
    const contact = sheath.clone()
    contact.material = paint(0x111b20)
    contact.scale.y = 0.112
    contact.position.y = 0.024
    trim.add(contact)
  }
  for (const x of [-1.219, -6.454]) {
    const z = x < -2 ? -58.449 : -61.479
    box(trim, x, 0.102, z, x < -2 ? 0.139 : 0.598, 0.061, x < -2 ? 0.644 : 0.114, steel)
  }
  shade(scene, -4.275, 0.017, -60.062, 3.48, 1.678)
  shade(scene, -1.286, 0.021, -61.241, 1.651, 2.038)
  // Armoured leads from the contact ring run in twin beds up each foundation.
  for (const s of sides) {
    const mount = group(shell, s * 7, 0, -76)
    for (const y of [0.21, 3.23]) box(mount, 0, y, 0, 2.384, 0.334, 2.19, m.blue)
    plate(mount, 0, 1.756, 1.042, 1.946, 2.54)
    for (let i = 0; i < 8; i++)
      box(mount, 0, 0.816 + i * 0.148, 1.164, 1.592, 0.081, 0.176, steel).rotation.x = 0.32
    stamp(mount, 2, 0, 2.485, 1.108, 0.514, 0.547)
    for (const a of sides) {
      const offset = s * a * 0.23
      const x = s * 7 + offset
      line(
        trim,
        [
          V(x, 0.087, -72.07),
          V(x, 0.112, -74.087),
          V(x + 0.487 * s * a, 0.399, -74.511),
          V(x + 0.487 * s * a, 0.921, -74.712),
          V(x + 0.487 * s * a, 2.463, -74.754),
          V(x + 0.487 * s * a, 3.124, -75.37),
        ],
        0.085,
        a < 0 ? m.orange : rubber,
      )
      for (const y of [1.062, 2.139, 2.756])
        cyl(trim, x + 0.487 * s * a, y, -74.754, 0.123, 0.114, zinc, 'y', 8)
      box(mount, 0.782 * a, 0.29, 1.281, 0.306, 0.553, 0.552, m.blue)
    }
    for (let j = 0; j < 4; j++) {
      const z = -57 - j * 6.6,
        tank = group(trim, s * 10, 0, z)
      for (const y of [0.218, 1.48]) cyl(tank, 0, y, 0, 1.174, 0.095, steel, 'y', 18)
      cyl(tank, 0, 2.022, 0, 0.888, 0.11, steel, 'y', 16)
      cyl(tank, 0, 2.106, 0, 0.66, 0.085, dark, 'y', 16)
      for (let i = 0; i < 9; i++) {
        const a = (i * pi * 2) / 9
        cyl(tank, Math.sin(a) * 1.051, 2.054, Math.cos(a) * 1.051, 0.059, 0.11, zinc, 'y', 6)
      }
      tank.rotation.y = -s * pi * 0.333
      plate(tank, 0, 0.92, 1.142, 0.782, 0.758)
      stamp(tank, 3, 0, 0.92, 1.201, 0.637, 0.447)
      for (const a of sides) cyl(tank, 0.692 * a, 0.964, 0.92, 0.058, 1.538, m.orange, 'y', 8)
    }
    if (s < 0)
      for (let i = 0; i < 4; i++) {
        const x = 5.32 + i * 0.68
        box(trim, s * x, 0.016, -58.56, 0.092, 0.012, 3.187, bone).rotation.y = -s * 0.69
      }
  }
  for (let i = 0; i < 24; i++) {
    const g = group(trim, 0, 0, -69)
    g.rotation.y = (i * pi) / 12
    box(g, 0, 0.018, 5.27, 1.09, 0.029, 1.874, m.iron)
    box(g, 0, 0.036, 5.25, 0.84, 0.019, 1.676, m.grate)
    for (const z of [4.52, 5.978])
      for (const x of [-0.47, 0.47]) cyl(g, x, 0.044, z, 0.043, 0.039, zinc, 'y', 6)
    if (i % 3 === 0) stamp(g, 10, 0, 0.054, 5.184, 0.813, 0.226, true)
  }
  batch(shell)
  batch(trim)
  // The small fittings and stencil quads receive shadows but don't populate the sun map.
  trim.traverse((o) => {
    o.castShadow = false
  })
  return (time: number) => {
    const phase = time % 2.2
    const blink = Math.exp(-150 * (phase - 0.27) ** 2) + Math.exp(-150 * (phase - 0.59) ** 2)
    beacon.color.setHex(0xff511e).multiplyScalar(0.5 + blink * 6)
  }
}
