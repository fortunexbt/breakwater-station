import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { MeshStandardMaterial, Vector3 } from 'three'
import { fractureBox } from '../src/fracture.ts'

const surface = new MeshStandardMaterial()
const core = new MeshStandardMaterial()
const key = (v) => v.toArray().join()
const cases = [
  ['glass, corner', [3.2, 2.1, 0.035], [1.599, -1.049, 0.0175], 16],
  ['glass, rear corner', [2.8, 1.9, 0.025], [-1.4, 0.95, -0.0125], 14],
  ['concrete, corner', [4.8, 3.8, 0.86], [-2.399, -1.899, 0.43], 18],
  ['concrete, center', [3, 2, 1.2], [0, 0, -0.6], 12],
  ['cargo', [0.77, 0.483, 0.63], [0.34, -0.16, 0.315], 8],
  ['single piece', [1, 2, 0.5], [0, 0, 0.25], 1],
]

function checkMesh({ mesh, vertices }, size) {
  const { position, normal, uv } = mesh.geometry.attributes
  const indices = mesh.geometry.index.array
  assert(vertices instanceof Float32Array && vertices.length >= 12 && vertices.length % 3 === 0)
  for (const data of [vertices, position.array, normal.array, uv.array, mesh.position.toArray()]) {
    assert(data.every(Number.isFinite), 'nonfinite vertex data')
  }
  assert.equal(mesh.material[0], surface)
  assert.equal(mesh.material[1], core)
  const points = Array.from({ length: vertices.length / 3 }, (_, i) =>
    new Vector3().fromArray(vertices, 3 * i),
  )
  const ids = new Map(points.map((p, i) => [key(p), i]))
  assert.equal(ids.size, points.length, 'duplicate hull vertex')
  for (const p of points) {
    const world = p.clone().add(mesh.position)
    for (const axis of ['x', 'y', 'z']) assert(Math.abs(world[axis]) <= size[axis] / 2 + 1e-6)
  }

  // The render mesh splits vertices at face seams. Check closure using the shared hull positions.
  const edges = new Set()
  let volume = 0
  assert.equal(indices.length, 6 * (points.length - 2), 'incorrect Euler characteristic')
  for (let i = 0; i < indices.length; i += 3) {
    const corners = Array.from(indices.subarray(i, i + 3), (j) =>
      ids.get(key(new Vector3().fromBufferAttribute(position, j))),
    )
    for (const [j, id] of corners.entries()) {
      assert.notEqual(id, undefined, 'render vertex missing from hull')
      const edge = [id, corners[(j + 1) % 3]].join()
      assert(!edges.has(edge), 'duplicate directed edge')
      edges.add(edge)
    }
    const [a, b, c] = corners.map((j) => points[j])
    const cross = b.clone().sub(a).cross(c.clone().sub(a))
    const signed = cross.dot(a) / 6
    assert(signed > 0, 'degenerate or inward triangle')
    const n = new Vector3().fromBufferAttribute(normal, indices[i])
    assert(cross.normalize().dot(n) > 0.9999, 'wrong face normal')
    for (const p of points) assert(n.dot(p) <= n.dot(a) + 1e-6, 'nonconvex piece')
    volume += signed
  }
  for (const edge of edges) assert(edges.has(edge.split(',').reverse().join()), 'open hull edge')
  return volume
}

await R.init()
const box = new Vector3(1, 1, 1)
for (const count of [-3, 0, 0.9, Number.NaN, -Infinity, Infinity]) {
  assert.deepEqual(fractureBox(box, box, count, surface, core), [], `invalid count ${count}`)
}
const world = new R.World(new Vector3(0, -9.81, 0))
try {
  for (const [name, dimensions, hit, count] of cases) {
    const size = new Vector3(...dimensions)
    const impact = new Vector3(...hit)
    const split = () => fractureBox(size, impact, count, surface, core)
    const pieces = split()
    const repeat = split()
    assert.equal(pieces.length, count, name)
    let total = 0
    for (const [i, piece] of pieces.entries()) {
      assert.deepEqual(piece.vertices, repeat[i].vertices, name)
      assert.deepEqual(piece.mesh.position, repeat[i].mesh.position, name)
      const volume = checkMesh(piece, size)
      const desc = R.ColliderDesc.convexHull(piece.vertices)
      assert(desc, name)
      const body = world.createRigidBody(R.RigidBodyDesc.dynamic())
      const collider = world.createCollider(desc, body)
      assert(Math.abs(collider.mass() / volume - 1) < 0.001, name)
      assert(new Vector3().copy(body.localCom()).length() < 1e-5, name)
      total += volume
    }
    // The clipping planes include a narrow clearance between adjacent shards.
    const ratio = total / (size.x * size.y * size.z)
    assert(Math.abs(1 - ratio) < 0.0001, name)
    console.log(`${name}, ${count} closed convex hulls, ${(ratio * 100).toFixed(4)}% volume retained`)
  }
} finally {
  world.free()
}
