import * as T from 'three'
import { V, amber, batch, box, cyl, dark, group, halo, lit, pi, steel, type Surfaces } from './art'

const step = pi / 20
const point = (i: number, r = 7.5, z = -76) => V(-Math.sin(step * i) * r, 3.35 + Math.cos(step * i) * r, z)

export function createRupture(scene: T.Scene, m: Surfaces) {
  const root = group(scene),
    intact = group(root),
    broken = group(root)
  const hot = lit(amber, 4)
  const joints = [
    [-9, -8],
    [-7, -5],
    [-4, -2],
    [-1, 1],
    [2, 4],
    [5, 7],
    [8, 9],
    [10, 30],
  ]
  const debris: {
    p: T.Vector3
    v: T.Vector3
    birth: number
    duration: number
    width: number
    streak: number
    tint: T.Color
  }[] = []
  let seed = 814
  function random() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  function shower(p: T.Vector3, birth: number, water = false) {
    for (let i = 0; i < (water ? 52 : 58); i++) {
      const a = 2 * pi * random()
      const speed = (0.25 + random()) * (water ? 3.5 : 6.5)
      const v = V(
        Math.cos(a) * speed,
        water ? 5 + random() * 9 : random() * 11 - 5,
        Math.sin(a) * speed - (water ? 0 : 3.3),
      )
      const tint = water
        ? new T.Color(0.75, 1.08, 1.26)
        : i % 6 === 0
          ? new T.Color(0.28, 2.1, 2.7)
          : new T.Color(5.1, 1.08 + random() * 1.75, 0.28)
      debris.push({
        p,
        v,
        birth: birth + random() * 0.15,
        duration: water ? (2 * v.y) / 9.81 : 0.28 + 0.84 * random(),
        width: water ? 0.063 + random() * 0.115 : 0.017 + 0.049 * random(),
        streak: 0.086 + random() * 0.39,
        tint,
      })
    }
  }
  const pieces = joints.map(([first, last]) => {
    const mid = (first + last) / 2,
      origin = point(mid)
    const pivot = group(broken, origin.x, origin.y, origin.z)
    const frame = group(pivot, -origin.x, 3.35 - origin.y, 0)
    // The seams meet between the ribs. Each girder keeps all three concentric rails.
    const span = (last - first + 1) * step
    for (const radius of [6.8, 7.5, 7.94]) {
      const arc = new T.Mesh(new T.TorusGeometry(radius, 0.2, 8, Math.ceil((span * 48) / pi), span), m.iron)
      arc.rotation.z = pi / 2 + (first - 0.5) * step
      frame.add(arc)
      for (const edge of [first - 0.5, last + 0.5]) {
        const end = group(frame)
        end.rotation.z = step * edge
        cyl(end, 0, radius, 0, 0.2, 0.012, steel, 'x', 8)
      }
    }
    for (let i = first; i <= last; i++) {
      const k = group(frame)
      k.rotation.z = i * step
      box(k, 0, 7.5, 0, 0.57, 1.95, 1.37, m.blue)
      box(k, 0, 6.6, 0.04, 0.47, 0.12, 1.08, hot)
      box(k, 0, 7.42, 0.71, 0.12, 1.56, 0.04, m.orange)
      if (Math.cos(i * step) < -0.405) continue
      box(k, 0, 7.567, 0.761, 0.717, 0.343, 0.193, steel)
      cyl(k, 0, 7.567, 0.892, 0.126, 0.099, 0x889da0, 'z', 6)
      cyl(k, 0, 7.567, 0.949, 0.065, 0.037, dark, 'z', 6)
      if (i % 4 === 0) {
        box(k, 0, 8.46, 0.01, 0.79, 0.118, 1.48, m.orange)
        for (const s of [-1, 1]) box(k, s * 0.254, 8.59, 0, 0.162, 0.237, 0.961, steel)
      }
    }
    intact.add(pivot.clone())
    batch(pivot)
    const lamps = new T.MeshBasicMaterial({ color: new T.Color(amber).multiplyScalar(4) })
    for (const mesh of pivot.children) {
      if (mesh instanceof T.Mesh && mesh.material instanceof T.MeshBasicMaterial) mesh.material = lamps
    }
    const stationary = first === 10
    const release = 0.13 + Math.abs(mid) * 0.127 + (mid < 0 ? 0.069 : 0)
    // A rearward impulse clears the parapet before gravity takes the low sections down.
    const velocity = V(-mid * 0.56, 2.4 + random() * 1.24, -10.65 - random() * 3.05)
    const axis = V(-0.96, 0.14 + random() * 0.86, mid * 0.17 - 0.23).normalize()
    const spin = 1.48 + random() * 1.65
    const landing = (velocity.y + Math.sqrt(velocity.y ** 2 + 19.62 * (origin.y + 5))) / 9.81
    if (!stationary) {
      const seam = point(mid > 0 ? first - 0.5 : mid < 0 ? last + 0.5 : 0, 7.45, -75.06)
      shower(seam, release - 0.047)
      const splash = origin.clone().addScaledVector(velocity, landing)
      splash.y = -4.85
      shower(splash, release + landing, true)
    }
    return { pivot, origin, stationary, release, lamps, velocity, axis, spin, landing }
  })
  batch(intact)
  const flares = [-1, 1].map((s) => ({ s, flare: halo(broken, 0, 0, 0, 4.4, 0xff9637, 0.92) }))
  const shards = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial(), debris.length)
  shards.frustumCulled = false
  shards.instanceMatrix.setUsage(T.DynamicDrawUsage)
  shards.count = 0
  broken.add(shards)
  root.traverse((o) => {
    o.castShadow = false
  })
  const matrix = new T.Object3D(),
    dir = V(),
    forward = V(0, 0, 1),
    color = new T.Color()
  let elapsed = -1
  function reset() {
    intact.visible = true
    broken.visible = false
    elapsed = -1
  }
  function trigger() {
    if (elapsed >= 0) return
    intact.visible = false
    broken.visible = true
    elapsed = 0
    update(0)
  }
  function update(dt: number) {
    if (elapsed < 0 || elapsed > 7.5) return
    elapsed += dt
    for (const part of pieces) {
      const { pivot, origin, release, stationary, velocity, axis, spin, landing, lamps } = part
      const t = elapsed - (stationary ? 1.26 : release)
      lamps.color.setHex(amber).multiplyScalar(t < 0 ? 4 : 0.055 + 4 * Math.exp(-3.85 * t))
      if (t > -0.17 && t < 0.14) lamps.color.addScalar(3.2 * Math.exp(-160 * t * t))
      if (stationary) continue
      pivot.visible = t < landing + 1
      if (!pivot.visible) continue
      const flight = Math.min(landing, Math.max(0, t))
      const drag = (1 - Math.exp(-4 * Math.max(0, t - landing))) * 0.25
      pivot.position.copy(origin).addScaledVector(velocity, flight + drag)
      pivot.position.y -= 4.905 * flight * (flight + 2 * drag)
      pivot.quaternion.setFromAxisAngle(axis, spin * (flight + drag))
    }
    for (const { s, flare } of flares) {
      const progress = (elapsed - (s < 0 ? 0.069 : 0)) / 0.127
      flare.visible = progress >= 0 && progress < 10
      if (!flare.visible) continue
      const a = progress * s * step
      flare.position.set(-Math.sin(a) * 7.4, 3.35 + Math.cos(a) * 7.4, -74.99)
      flare.material.opacity = Math.min(1, (10 - progress) * 0.62) * (0.76 + 0.18 * Math.cos(45 * elapsed))
    }
    let count = 0
    for (const spark of debris) {
      const t = elapsed - spark.birth
      if (t < 0 || t >= spark.duration) continue
      const size = spark.width * (1 - (t / spark.duration) ** 2)
      matrix.position.copy(spark.p).addScaledVector(spark.v, t)
      matrix.position.y -= 4.905 * t * t
      if (matrix.position.y < 0.11 && matrix.position.z > -81) continue
      dir.copy(spark.v)
      dir.y -= 9.81 * t
      matrix.quaternion.setFromUnitVectors(forward, dir.normalize())
      matrix.scale.set(size, size, spark.streak * (1 - t / spark.duration) + size)
      matrix.updateMatrix()
      shards.setMatrixAt(count, matrix.matrix)
      shards.setColorAt(count++, color.copy(spark.tint).multiplyScalar(1 - (0.64 * t) / spark.duration))
    }
    shards.count = count
    shards.instanceMatrix.needsUpdate = true
    if (shards.instanceColor) shards.instanceColor.needsUpdate = true
  }
  reset()
  return { trigger, update, reset }
}
