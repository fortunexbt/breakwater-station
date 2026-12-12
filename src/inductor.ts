import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

type Part = THREE.Object3D
type Finish = THREE.Material
type Point = [number, number, number]
const { PI, sin, cos } = Math

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context unavailable')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return { ctx, texture }
}

function saltWear() {
  const { ctx, texture } = surface(512, 512)
  let seed = 1208
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const paint = ctx.createImageData(512, 512)
  for (let i = 0; i < paint.data.length; i += 4) {
    const x = (i >> 2) % 512
    const y = i >> 11
    const edge = Math.min(x, y, 511 - x, 511 - y)
    const v = 252 - 21 * random() - 34 * Math.exp(-edge * 0.06)
    paint.data[i] = v
    paint.data[i + 1] = v
    paint.data[i + 2] = v
    paint.data[i + 3] = 255
  }
  ctx.putImageData(paint, 0, 0)
  for (let i = 0; i < 1800; ++i) {
    const along = random() * 512
    const across = i % 3 ? 512 * random() : random() ** 3 * 40
    const x = i % 2 ? along : across
    const y = i % 2 ? across : along
    ctx.strokeStyle = random() < 0.25 ? '#1b2022a0' : '#43362f46'
    ctx.lineWidth = 0.4 + random() ** 3 * 3
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + 25 * random() ** 5, y + 9 * random() ** 4)
    ctx.stroke()
  }
  return texture
}

function cluster(parent: Part, x = 0, y = 0, z = 0) {
  const group = new THREE.Group()
  group.position.set(x, y, z)
  parent.add(group)
  return group
}

function piece(parent: Part, geo: THREE.BufferGeometry, mat: Finish, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

function block(
  parent: Part,
  mat: Finish,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  bevel = 0,
) {
  const geom = bevel
    ? new RoundedBoxGeometry(w, h, d, bevel > 8 ? 3 : 1, bevel)
    : new THREE.BoxGeometry(w, h, d)
  return piece(parent, geom, mat, x, y, z)
}

function drum(parent: Part, mat: Finish, z: number, r: number, d: number, x = 0, y = 0, edges = 48) {
  return piece(parent, new THREE.CylinderGeometry(r, r, d, edges).rotateX(PI / 2), mat, x, y, z)
}

function band(parent: Part, mat: Finish, z: number, r: number, width: number, start = 0, arc = PI * 2) {
  const geometry = new THREE.TorusGeometry(r, width, 8, Math.max(6, Math.ceil(8 * arc)), arc)
  return piece(parent, geometry, mat, 0, 0, z).rotateZ(start)
}

function hose(parent: Part, mat: Finish, radius: number, points: Point[]) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
  piece(parent, new THREE.TubeGeometry(curve, points.length * 5, radius, 10), mat, 0, 0, 0)
  return curve
}

// A complete rigid assembly costs one draw per finish, regardless of fastener count.
function bake(group: THREE.Group) {
  const buckets = new Map<Finish, THREE.BufferGeometry[]>()
  group.updateWorldMatrix(true, true)
  const inverse = group.matrixWorld.clone().invert()
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return
    const bucket = buckets.get(object.material) ?? []
    // Keep the native indices on solids and only weld the expanded rounded boxes.
    const geometry = object.geometry.index ? object.geometry : mergeVertices(object.geometry)
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, object.matrixWorld))
    bucket.push(geometry)
    buckets.set(object.material, bucket)
  })
  group.clear()
  for (const [material, geometries] of buckets) {
    group.add(new THREE.Mesh(mergeGeometries(geometries), material))
  }
}

function instrument() {
  const { ctx, texture } = surface(384, 240)
  const bg = ctx.createLinearGradient(0, 0, 180, 240)
  bg.addColorStop(0, '#1b3f42')
  bg.addColorStop(0.7, '#07171c')
  let last = -1
  let locked = false
  function rows(top: number, bottom: number, draw: () => void) {
    ctx.fillStyle = bg
    ctx.fillRect(0, top, 384, bottom - top)
    draw()
    ctx.fillStyle = '#07171c21'
    for (let y = top; y < bottom; y += 4) ctx.fillRect(0, y, 384, 1)
  }
  function refresh(charge: number, held: boolean) {
    const value = Math.round(100 * THREE.MathUtils.clamp(charge, 0, 1))
    if (value === last && locked === held) return
    const colour = value < 25 ? '#ffae55' : '#6affee'
    const colourChanged = last < 0 || value < 25 !== last < 25
    const segments = Math.round(value * 0.16)
    if (colourChanged || held !== locked) {
      rows(0, 52, () => {
        ctx.fillStyle = colour
        ctx.font = 'bold 32px monospace'
        ctx.fillText(held ? 'LINKED' : 'CHARGE', 22, 43)
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = held || i === 2 ? colour : '#295358'
          ctx.fillRect(298 + i * 23, 24, 16, 16)
        }
      })
    }
    if (value !== last) {
      rows(52, 184, () => {
        ctx.fillStyle = '#d4fff6'
        ctx.textAlign = 'right'
        ctx.font = 'bold 151px monospace'
        ctx.fillText(String(value).padStart(2, '0'), 298, 173)
        ctx.textAlign = 'left'
        ctx.font = 'bold 65px monospace'
        ctx.fillStyle = colour
        ctx.fillText('%', 308, 171)
      })
    }
    if (colourChanged || segments !== Math.round(last * 0.16)) {
      rows(184, 240, () => {
        for (let i = 0; i < 16; ++i) {
          ctx.fillStyle = i < segments ? colour : '#24474c'
          ctx.fillRect(20 + i * 21.7, 192, 17, 26)
        }
      })
    }
    last = value
    locked = held
    texture.needsUpdate = true
  }
  return { display: new THREE.MeshBasicMaterial({ map: texture }), refresh }
}

export function createInductor() {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(48, 1, 20, 3200)
  const mount = cluster(scene)
  const body = cluster(mount)
  const rotor = cluster(mount, 0, 0, -343)
  const yoke = cluster(mount)
  const meter = instrument()
  const wear = saltWear()
  const finish = (color: number, metalness: number, roughness: number) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness, map: wear })
  const enamel = finish(0xd2c6af, 0.22, 0.46)
  const orange = finish(0xff6319, 0.22, 0.37)
  const dark = finish(0x303d43, 0.47, 0.42)
  const rubber = finish(0x151b20, 0.05, 0.77)
  const nickel = finish(0x99a6a6, 0.65, 0.29)
  const copper = finish(0xd67b3a, 0.56, 0.31)
  const lamp = new THREE.MeshBasicMaterial({ color: 0x7afff4 })
  const ion = new THREE.MeshBasicMaterial({ color: 0x27e2d9 })

  function bolt(parent: Part, x: number, y: number, z: number, size = 5) {
    drum(parent, rubber, z, size * 1.32, 1.6, x, y, 12)
    drum(parent, nickel, z + 1, size, 2.4, x, y, 6)
    drum(parent, dark, z + 2.3, size * 0.51, 0.6, x, y, 6)
  }

  // Split ceramic shells wrap a ribbed pressure vessel.
  drum(body, rubber, 37, 132, 382)
  block(body, dark, 0, -28, 122, 282, 255, 430, 50)
  block(body, enamel, 0, -12, 105, 290, 252, 300, 41)
  block(body, orange, 0, -12, 238, 294, 254, 44, 15)
  block(body, dark, 0, -13, 283, 298, 260, 42, 16)
  block(body, enamel, 0, -15, 412, 310, 263, 211, 36)
  block(body, rubber, 0, -15, 505, 322, 267, 55, 20)
  for (let i = 0; i < 8; ++i) {
    const z = 325 + i * 20
    block(body, rubber, 60, 117, z, 84, 5, 12, 2)
    block(body, nickel, 60, 119, z + 5, 80, 3, 2)
  }
  block(body, dark, -148, -12, 119, 8, 151, 174, 4)
  block(body, rubber, -153, -8, 119, 4, 130, 152, 2)
  for (let i = 0; i < 7; i++) {
    block(body, nickel, -157, -6, 60 + 19 * i, 9, 118, 7, 3).rotateX(-0.15)
  }
  for (const side of [-1, 1]) {
    block(body, dark, 106 * side, 94, 153, 30, 43, 361, 10)
    block(body, nickel, 106 * side, 116, 138, 12, 8, 276, 3)
    block(body, orange, 107 * side, 109, 87, 35, 29, 42, 7)
    bolt(body, 107 * side, 110, 108)
  }
  drum(body, dark, -66, 144, 48)
  drum(body, nickel, -93, 141, 12)
  drum(body, rubber, -114, 132, 32)
  drum(body, orange, -134, 139, 18)
  drum(body, nickel, -147, 131, 7)
  drum(body, dark, -219, 92, 152)
  for (let i = 0; i < 9; i++) {
    const z = -161 - 14 * i
    band(body, copper, z, 96, 5.2)
    if (i % 3 === 1) band(body, ion, z - 7, 98, 3.5)
  }
  for (let i = 0; i < 12; i++) {
    const rib = cluster(body).rotateZ((i * PI) / 6)
    block(rib, dark, 0, 109, -218, 14, 14, 142, 3)
    block(rib, nickel, 0, 117, -219, 7, 3, 115)
    block(rib, dark, 0, 135, -88, 30, 19, 62, 5)
    block(rib, nickel, 0, 145, -87, 13, 4, 37)
    bolt(rib, 0, 136, -56)
  }

  // The field cage rotates independently of the stationary support arms.
  drum(rotor, dark, 0, 88, 119)
  for (const end of [-1, 1]) {
    drum(rotor, nickel, end * 47, 114, 11)
    drum(rotor, rubber, end * 37, 121, 12)
    band(rotor, lamp, end * 29, 120, 6)
    band(rotor, dark, end * 21, 119, 4)
  }
  drum(rotor, ion, 0, 118, 41)
  band(rotor, lamp, 0, 117, 5)
  for (let i = 0; i < 18; ++i) {
    const vane = cluster(rotor).rotateZ((i * PI) / 9)
    block(vane, dark, 0, 122, 0, 10, 11, 76, 3).rotateY(0.17)
    block(vane, nickel, 0, 128, 0, 5, 3, 35).rotateY(0.17)
    block(vane, i % 3 ? dark : orange, 0, 104, 57, 25, 22, 18, 4)
  }
  drum(yoke, dark, -421, 130, 34)
  band(yoke, nickel, -407, 132, 6)
  band(yoke, lamp, -397, 131, 4)
  band(yoke, orange, -446, 130, 11)
  for (let i = 0; i < 4; i++) {
    const bracket = cluster(yoke).rotateZ((i * PI) / 2 + 0.51)
    block(bracket, rubber, 0, 142, -386, 79, 45, 154, 13)
    block(bracket, enamel, 0, 151, -398, 77, 41, 118, 12)
    block(bracket, orange, 0, 152, -450, 78, 42, 25, 7)
    block(bracket, dark, 0, 173, -396, 53, 6, 46, 3)
    for (let j = 0; j < 3; j++) block(bracket, nickel, 0, 177, -408 + j * 12, 35, 3, 5)
    block(bracket, dark, 0, 144, -231, 43, 31, 203, 8)
    block(bracket, nickel, 0, 157, -227, 26, 9, 185, 4)
    block(bracket, rubber, 0, 161, -235, 13, 4, 121, 2)
    block(bracket, lamp, 0, 164, -267, 7, 3, 45)
    block(bracket, enamel, 0, 147, -159, 57, 38, 77, 10)
    bolt(bracket, -17, 148, -120)
    bolt(bracket, 17, 148, -120)
  }

  // Braided return lines leave the coupler and disappear behind the side plate.
  hose(body, rubber, 15, [
    [-104, 41, -128],
    [-164, 47, -111],
    [-200, 19, -25],
    [-209, -14, 78],
    [-180, -79, 204],
    [-131, -92, 262],
  ])
  const feed = hose(body, orange, 8.5, [
    [-124, 72, -110],
    [-165, 86, -77],
    [-189, 70, 18],
    [-195, 40, 100],
    [-178, 21, 207],
    [-147, 4, 234],
  ])
  for (const t of [0.09, 0.41, 0.83]) {
    const sleeve = cluster(body)
    sleeve.position.copy(feed.getPointAt(t))
    sleeve.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), feed.getTangentAt(t))
    drum(sleeve, rubber, 0, 11, 24, 0, 0, 12)
    drum(sleeve, nickel, 0, 11.6, 12, 0, 0, 12)
    drum(sleeve, dark, 0, 12, 3, 0, 0, 12)
  }
  hose(body, rubber, 10, [
    [93, 85, -103],
    [143, 133, -28],
    [154, 141, 110],
    [140, 123, 241],
    [108, 91, 318],
  ])
  for (const x of [-1, 1]) {
    const connector = cluster(body, x * 140, 6, 232).rotateY((x * PI) / 2)
    drum(connector, dark, 0, 28, 24, 0, 0, 8)
    drum(connector, nickel, 17, 21, 14, 0, 0, 8)
    drum(connector, rubber, 26, 16, 12)
  }

  // Incline the physical display toward the operator.
  const panel = cluster(body, -70, 149, 252)
  panel.scale.setScalar(0.82)
  panel.rotation.set(-0.48, -0.65, 0.045, 'YXZ')
  block(panel, rubber, 0, 0, -29, 182, 146, 78, 21)
  block(panel, orange, 0, 0, -2, 183, 142, 37, 15)
  block(panel, dark, 0, 0, 10, 176, 135, 32, 14)
  block(panel, nickel, 0, 0, 26, 147, 96, 5, 2)
  block(panel, rubber, 0, 0, 29, 144, 93, 5, 2)
  piece(panel, new THREE.PlaneGeometry(137, 85), meter.display, 0, 0, 32)
  for (const x of [-1, 1]) for (const y of [-1, 1]) bolt(panel, x * 74, y * 52, 26, 4.5)

  const label = surface(512, 256)
  const paint = label.ctx
  paint.fillStyle = '#222b2c'
  paint.font = '1000 124px Arial, sans-serif'
  paint.fillText('TIDE', 5, 110)
  paint.fillStyle = '#bf4a1a'
  paint.fillText('07', 335, 110)
  paint.fillStyle = '#222b2c'
  paint.fillRect(10, 131, 470, 9)
  paint.font = 'bold 40px monospace'
  paint.fillText('SALVAGE  //  MK.II', 10, 195)
  for (let i = 0; i < 40; ++i) paint.fillRect(12 + i * 11.6, 207, ((i * 13) % 9) + 1, 28)
  const print = new THREE.MeshStandardMaterial({ map: label.texture, alphaTest: 0.36, roughness: 0.7 })
  const badge = cluster(body, -52, 117.1, 396)
  badge.rotation.set(-PI / 2, 0, 0)
  piece(badge, new THREE.PlaneGeometry(109, 125), print, 0, 0, 0)

  bake(body)
  bake(rotor)
  bake(yoke)

  const glow = surface(128, 128)
  const bloom = glow.ctx.createRadialGradient(64, 64, 1, 64, 64, 64)
  bloom.addColorStop(0, '#80fffec0')
  bloom.addColorStop(0.32, '#26ffeb4b')
  bloom.addColorStop(1, '#05dbdf00')
  glow.ctx.fillStyle = bloom
  glow.ctx.fillRect(0, 0, 128, 128)
  const flare = new THREE.SpriteMaterial({
    map: glow.texture,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  for (const angle of [1.71, 2.06, 2.98]) {
    const halo = new THREE.Sprite(flare)
    halo.position.set(132 * cos(angle), 132 * sin(angle), -344)
    halo.scale.setScalar(155)
    mount.add(halo)
  }

  const field = new THREE.PointLight(0x14fff0, 14000, 340, 2)
  field.position.set(-95, 116, -312)
  mount.add(field)
  const key = new THREE.DirectionalLight(0xfff3da, 1.85)
  key.position.set(-5, 8, 3)
  const rim = new THREE.DirectionalLight(0xa6ecff, 1.65)
  rim.position.set(2, 3, -6)
  const ambient = new THREE.HemisphereLight(0xdce9ff, 0x846543, 0.98)
  const day = new THREE.Color(0xffdfbd),
    cold = new THREE.Color(0x9bdcff)
  const back = new THREE.Color(0xffb565),
    overhead = new THREE.Color(0xa6eaff)
  scene.add(key, rim, ambient)

  let stride = 0
  let motion = 0
  let link = 0
  function update(
    time: number,
    dt: number,
    walk: number,
    kick: number,
    held: boolean,
    charge: number,
    aspect: number,
    indoor = 0,
    yaw = 0,
  ) {
    key.color.copy(day).lerp(cold, indoor)
    key.intensity = 1.38 - 0.63 * indoor
    ambient.intensity = 1.09 - 0.55 * indoor
    rim.color.copy(back).lerp(overhead, indoor)
    rim.intensity = 3.35 - 1.42 * indoor
    rim.position.set(6 * Math.sin(0.53 + yaw), 2.6 + indoor * 4, -6 * Math.cos(0.53 + yaw))
    scene.environmentIntensity = 0.22 - 0.15 * indoor
    const response = 1 - Math.exp(-10 * dt)
    motion += (walk - motion) * response
    link += (+held - link) * response
    stride += dt * (5.9 + 2.1 * motion)
    const frame = Math.max(1, 1.53 / aspect)
    if (aspect !== camera.aspect) {
      camera.aspect = aspect
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(0.445 * frame))
      camera.updateProjectionMatrix()
    }
    const sway = motion * sin(stride)
    mount.position.set(
      380 + 16 * sway + 2 * cos(time * 1.3) + 110 * (Math.max(1.53, aspect) - 1.778),
      -354 - 337 * (frame - 1) + 2.8 * sin(time * 1.8) - 10 * motion * cos(2 * stride) + kick * 8 + 5 * link,
      -1130 + kick * 52 - link * 16,
    )
    mount.rotation.set(0.082 + 0.011 * sway + kick * 0.049, 0.17 + 0.014 * sway, -0.066 - sway * 0.018, 'YXZ')
    rotor.rotation.z += dt * (0.32 + link * 2.5 + kick * 9)
    yoke.position.z = -link * 30 + kick * 36
    const intensity = 0.72 + link * 0.6 + kick * 1.5 + 0.09 * sin(time * 2.8)
    ion.color.setRGB(0.032 * intensity, 0.95 * intensity, 0.88 * intensity)
    field.intensity = 14000 * intensity
    flare.opacity = Math.min(1, 0.64 * intensity)
    meter.refresh(charge, held)
  }
  update(0, 0, 0, 0, false, 1, 16 / 9)
  return { scene, camera, update }
}
