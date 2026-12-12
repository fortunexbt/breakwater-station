import * as T from 'three'

type Point = T.Vector3
type Face = { points: Point[]; normal: Point; outside: boolean }
type Piece = { mesh: T.Mesh; vertices: Float32Array }

function boxFaces(h: Point): Face[] {
  const corners = Array.from(
    { length: 8 },
    (_, i) => new T.Vector3(i & 1 ? h.x : -h.x, i & 2 ? h.y : -h.y, i & 4 ? h.z : -h.z),
  )
  function face(x: number, y: number, z: number, ...ids: number[]): Face {
    return { points: ids.map((i) => corners[i]), normal: new T.Vector3(x, y, z), outside: true }
  }
  return [
    face(1, 0, 0, 1, 3, 7, 5),
    face(-1, 0, 0, 0, 4, 6, 2),
    face(0, 1, 0, 2, 6, 7, 3),
    face(0, -1, 0, 0, 1, 5, 4),
    face(0, 0, 1, 4, 5, 7, 6),
    face(0, 0, -1, 0, 2, 3, 1),
  ]
}

function sites(h: Point, impact: Point, count: number, pitch: number, depth: number) {
  let state = 7213
  for (const v of [h.x, h.y, h.z, impact.x, impact.y, impact.z]) {
    state = Math.imul(state ^ Math.round(v * 1000), 16777619)
  }
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const extent = h.clone().multiplyScalar(0.94)
  const hit = impact.clone().clamp(extent.clone().negate(), extent)
  hit.z *= 0.79
  const seeds = [hit]
  const candidate = new T.Vector3()
  // Best-candidate sampling keeps a tight cluster at the impact and spreads the other sites.
  for (let i = 1; i < count; i++) {
    const radius = i <= Math.floor(count * 0.32) ? pitch * 0.53 : Infinity
    function sample(center: number, limit: number) {
      const lo = Math.max(-limit, center - radius)
      return lo + random() * (Math.min(limit, center + radius) - lo)
    }
    const best = new T.Vector3()
    let score = -1
    for (let j = 0; j < 20; j++) {
      candidate.set(sample(hit.x, extent.x), sample(hit.y, extent.y), sample(hit.z, extent.z))
      let nearest = Infinity
      for (const p of seeds) {
        const x = candidate.x - p.x
        const y = candidate.y - p.y
        const z = candidate.z - p.z
        nearest = Math.min(nearest, x * x + y * y + z * z * depth)
      }
      const quality = nearest * (0.66 + 0.34 * random())
      if (quality > score) {
        score = quality
        best.copy(candidate)
      }
    }
    seeds.push(best)
  }
  return seeds
}

function basis(n: Point) {
  const u = Math.abs(n.y) < 0.9 ? new T.Vector3(n.z, 0, -n.x) : new T.Vector3(0, -n.z, n.y)
  u.normalize()
  return { u, v: new T.Vector3().crossVectors(n, u) }
}

// Clip each polygon to the half-space of the nearer site and wind the cut face outward.
function clip(faces: Face[], normal: Point, offset: number, epsilon: number) {
  if (!faces.some((f) => f.points.some((p) => normal.dot(p) > offset + epsilon))) return faces
  const next: Face[] = []
  const cut: Point[] = []
  function boundary(p: Point) {
    for (const q of cut) if (p.distanceToSquared(q) <= epsilon * epsilon) return q
    cut.push(p)
    return p
  }
  for (const face of faces) {
    const points: Point[] = []
    let a = face.points[face.points.length - 1]
    let da = normal.dot(a) - offset
    for (const b of face.points) {
      const db = normal.dot(b) - offset
      if ((da < -epsilon && db > epsilon) || (da > epsilon && db < -epsilon)) {
        points.push(boundary(a.clone().lerp(b, da / (da - db))))
      }
      if (Math.abs(db) <= epsilon) points.push(boundary(b))
      else if (db < 0) points.push(b)
      a = b
      da = db
    }
    if (points.length >= 3) next.push({ points, normal: face.normal, outside: face.outside })
  }
  if (cut.length >= 3) {
    const { u, v } = basis(normal)
    const center = new T.Vector3()
    for (const p of cut) center.add(p)
    center.divideScalar(cut.length)
    const x = center.dot(u)
    const y = center.dot(v)
    const angle = (p: Point) => Math.atan2(p.dot(v) - y, p.dot(u) - x)
    cut.sort((a, b) => angle(a) - angle(b))
    next.push({ points: cut, normal, outside: false })
  }
  return next
}

// Sum tetrahedra about an interior point so the dynamics origin is the volume centroid.
function centroid(faces: Face[], site: Point) {
  const center = new T.Vector3()
  const ab = new T.Vector3()
  const ac = new T.Vector3()
  let total = 0
  for (const { points, normal } of faces) {
    const a = points[0]
    const height = normal.dot(a) - normal.dot(site)
    for (let i = 2; i < points.length; i++) {
      const b = points[i - 1]
      const c = points[i]
      const weight = ab.subVectors(b, a).cross(ac.subVectors(c, a)).dot(normal) * height
      center.addScaledVector(a, weight).addScaledVector(b, weight).addScaledVector(c, weight)
      total += weight
    }
  }
  return center.divideScalar(total).add(site).multiplyScalar(0.25)
}

function piece(faces: Face[], site: Point, half: Point, surface: T.Material, core: T.Material): Piece {
  const center = centroid(faces, site)
  const hull = new Set<Point>()
  const positions: number[] = []
  const normals: number[] = []
  const uv: number[] = []
  const indices: number[] = []
  let skin = 0
  for (const { points, normal: n, outside } of faces) {
    const start = positions.length / 3
    const plane = outside ? null : basis(n)
    for (const p of points) {
      hull.add(p)
      positions.push(p.x - center.x, p.y - center.y, p.z - center.z)
      normals.push(n.x, n.y, n.z)
      // Match the metre-scaled BoxGeometry mapping used for the intact panel.
      if (plane) uv.push(p.dot(plane.u), p.dot(plane.v))
      else if (n.x) uv.push(half.z - n.x * p.z, half.y + p.y)
      else if (n.y) uv.push(half.x + p.x, half.z - n.y * p.z)
      else uv.push(half.x + n.z * p.x, half.y + p.y)
    }
    for (let i = 2; i < points.length; i++) indices.push(start, start + i - 1, start + i)
    if (outside) skin = indices.length
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  if (skin) geometry.addGroup(0, skin, 0)
  if (indices.length > skin) geometry.addGroup(skin, indices.length - skin, 1)

  const mesh = new T.Mesh(geometry, [surface, core])
  mesh.position.copy(center)
  mesh.receiveShadow = true
  const vertices = new Float32Array(hull.size * 3)
  let i = 0
  for (const p of hull) {
    vertices[i++] = p.x - center.x
    vertices[i++] = p.y - center.y
    vertices[i++] = p.z - center.z
  }
  return { mesh, vertices }
}

export function fractureBox(
  size: T.Vector3,
  impact: T.Vector3,
  count: number,
  surface: T.Material,
  core: T.Material,
): Piece[] {
  count = Math.floor(count)
  if (!Number.isFinite(count) || count < 1 || Math.min(size.x, size.y, size.z) <= 0) return []
  const half = size.clone().multiplyScalar(0.5)
  const box = boxFaces(half)
  const area = (size.x * size.y) / count
  const pitch = Math.max(Math.sqrt(area), Math.cbrt(area * size.z))
  // Stretch the Voronoi metric through thin glass so the side faces still have a bevel.
  const depth = Math.max(1, (0.92 * pitch) / size.z)
  const seeds = sites(half, impact, count, pitch, depth)
  const epsilon = size.length() * 1e-10
  // Leave micron-scale clearance only on cut planes. Exterior surfaces stay in place.
  const clearance = Math.min(pitch * 0.000006, size.z * 0.00005)
  return seeds.map((site) => {
    let faces = box
    for (const neighbor of seeds) {
      if (neighbor === site) continue
      const normal = new T.Vector3().subVectors(neighbor, site)
      normal.z *= depth
      normal.normalize()
      const offset = (normal.dot(neighbor) + normal.dot(site)) * 0.5
      faces = clip(faces, normal, offset - clearance, epsilon)
    }
    return piece(faces, site, half, surface, core)
  })
}
