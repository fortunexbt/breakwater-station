import R from '@dimforge/rapier3d-compat'
import * as T from 'three'
import { V, group, box, cyl, lit, hoop, shade, batch, steel, bone, ochre, dark, white, type Vec } from './art'
import { floorAt } from './motion'
import type { station } from './station'
import type { mechanisms } from './mechanisms'
import type { Soundscape } from './audio'

export const initDynamics = () => R.init()
export const physicsStep = 1 / 120
const zero = V(),
  identity = new T.Quaternion()
type Cell = ReturnType<typeof mechanisms>['cells'][number]
type Item = Pick<Cell, 'root' | 'origin' | 'shadow' | 'v' | 'locked'>
function tornHousing() {
  const profile = new T.Shape()
  const outline = [
    [-0.094, -0.093],
    [-0.074, -0.134],
    [0.038, -0.135],
    [0.102, -0.072],
    [0.092, 0.047],
    [0.039, 0.094],
    [0.024, 0.071],
    [-0.018, 0.142],
    [-0.032, 0.094],
    [-0.08, 0.125],
    [-0.064, 0.05],
    [-0.103, 0.024],
  ]
  for (const [i, [x, y]] of outline.entries()) {
    if (i === 0) profile.moveTo(x, y)
    else profile.lineTo(x, y)
  }
  profile.closePath()
  const hole = new T.Path()
  hole.absarc(-0.041, -0.076, 0.021, 0, Math.PI * 2, true)
  profile.holes.push(hole)
  const shell = new T.ExtrudeGeometry(profile, {
    depth: 0.012,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 1,
    curveSegments: 5,
  })
  const vertices = shell.attributes.position
  const pixels = new T.Float32BufferAttribute(new Float32Array(vertices.count * 3), 3)
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      z = vertices.getY(i),
      thickness = vertices.getZ(i)
    const bent = thickness - 0.025 + 2.35 * x * x + 0.14 * z + (x > 0.042 ? 0.36 * (x - 0.042) : 0)
    vertices.setXYZ(i, x, bent, -z)
    const edge = thickness >= 0 && thickness <= 0.012
    const stripe = z < -0.097 || Math.abs(x - 0.072) < 0.009
    const value = edge ? 2.45 : stripe ? 1.7 : thickness < 0 ? 0.42 : 0.95
    pixels.setXYZ(i, value, value * 0.98, value * 0.94)
  }
  shell.setAttribute('color', pixels)
  shell.computeVertexNormals()
  return shell
}
const cargo = (scene: T.Scene, x: number, z: number, drum: boolean): Item => {
  const root = group(scene)
  if (drum) {
    cyl(root, 0, 0, 0, 0.343, 0.76, ochre, 'y', 24)
    for (const s of [-1, 1]) {
      cyl(root, 0, 0.333 * s, 0, 0.355, 0.109, bone, 'y', 24)
      cyl(root, 0, 0.398 * s, 0, 0.371, 0.038, dark, 'y', 24)
      cyl(root, 0, 0.424 * s, 0, 0.278, 0.033, steel, 'y', 24)
      cyl(root, 0, 0.17 * s, 0, 0.352, 0.04, dark, 'y', 24)
      cyl(root, 0.137, 0.451 * s, 0, 0.062, 0.032, ochre)
    }
    for (const a of [0, Math.PI]) {
      const k = group(root)
      k.rotation.y = a
      box(k, 0, 0, 0.344, 0.154, 0.158, 0.012, dark).rotation.z = Math.PI / 4
      box(k, 0, 0, 0.354, 0.068, 0.07, 0.012, lit(white, 1.3)).rotation.z = Math.PI / 4
    }
  } else {
    box(root, 0, 0, 0, 0.731, 0.45, 0.588, steel)
    for (const a of [-1, 1]) {
      box(root, 0, 0.201 * a, 0, 0.77, 0.081, 0.63, dark)
      for (const b of [-1, 1]) {
        box(root, 0.287 * a, 0, 0.298 * b, 0.082, 0.47, 0.045, ochre)
        box(root, 0.287 * a, 0.232 * b, 0, 0.082, 0.029, 0.63, ochre)
      }
      box(root, 0, 0, 0.304 * a, 0.354, 0.208, 0.023, bone)
      box(root, 0, 0, 0.319 * a, 0.3, 0.121, 0.016, dark)
      for (let j = 0; j < 3; j++)
        box(root, (j - 1) * 0.067, 0, 0.333 * a, 0.036, 0.088, 0.012, lit(white, 1.2)).rotation.z = -0.42
      const grab = hoop(root, 0.366 * a, 0, 0, 0.11, 0.022, ochre, 8)
      grab.rotation.y = Math.PI / 2
    }
  }
  batch(root)
  root.traverse((o) => {
    o.castShadow = false
  })
  return {
    origin: V(x, drum ? 0.456 : 0.251, z),
    root,
    v: V(),
    locked: false,
    shadow: shade(scene, x, 0, z, 1.7),
  }
}

export function createPhysics(
  scene: T.Scene,
  stationData: ReturnType<typeof station>,
  cells: Cell[],
  sound: Soundscape,
) {
  const w = new R.World(V(0, -9.81, 0))
  w.timestep = physicsStep
  const { solid, floors, gates, span } = stationData
  const fixed = new Map<T.Box3, R.Collider>()
  const movable = new Map<T.Box3, R.RigidBody>()
  for (const b of [...solid, ...floors]) {
    const size = b.getSize(V()).multiplyScalar(0.5)
    const center = b.getCenter(V())
    const collider = R.ColliderDesc.cuboid(size.x, size.y, size.z).setFriction(0.7).setRestitution(0.16)
    if (gates.some((g) => g.block === b) || b === span) {
      const rb = w.createRigidBody(
        R.RigidBodyDesc.kinematicPositionBased().setTranslation(center.x, center.y, center.z),
      )
      movable.set(b, rb)
      w.createCollider(collider, rb)
    } else fixed.set(b, w.createCollider(collider.setTranslation(center.x, center.y, center.z)))
  }
  const pilot = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased())
  w.createCollider(R.ColliderDesc.capsule(0.54, 0.31).setFriction(0.38), pilot)
  const props = [
    [-3.23, 6.14],
    [4.66, 3.8],
    [-1.95, -9.6],
    [2.7, -8.7],
    [-2.8, -18.54],
    [2.84, -22.6],
    [-2.6, -29.3],
    [2.8, -43.1],
    [-3.2, -57],
    [3.25, -57.7],
    [4, -64],
    [-6.3, -70.2],
  ]
  const items: Item[] = [...cells, ...props.map(([x, z], i) => cargo(scene, x, z, i % 2 === 0))]
  const bodies = items.map((_, i) => {
    const rb = w.createRigidBody(
      R.RigidBodyDesc.dynamic().setCcdEnabled(true).setLinearDamping(0.11).setAngularDamping(0.55),
    )
    const collider =
      i < 2
        ? R.ColliderDesc.roundCylinder(0.4, 0.37, 0.045)
        : i % 2 === 0
          ? R.ColliderDesc.roundCylinder(0.406, 0.323, 0.044)
          : R.ColliderDesc.roundCuboid(0.35, 0.219, 0.291, 0.024)
    w.createCollider(
      collider
        .setMass(i < 2 ? 4 : 6.5)
        .setRestitution(0.34)
        .setFriction(0.72),
      rb,
    )
    return rb
  })
  const fragments = new T.InstancedMesh(
    tornHousing(),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.53 }),
    56,
  )
  fragments.frustumCulled = false
  fragments.count = 0
  fragments.instanceMatrix.setUsage(T.DynamicDrawUsage)
  fragments.setColorAt(0, new T.Color())
  scene.add(fragments)
  const shards = Array.from({ length: 56 }, (_, index) => {
    const size = V(
      0.44 + ((index * 17) % 11) * 0.067,
      0.76 + (index % 4) * 0.11,
      0.57 + ((index * 7) % 13) * 0.043,
    )
    const paint = new T.Color([0x718187, 0x904120, 0x45565f, 0x29323a, 0xc0ad8e][index % 5])
    const body = w.createRigidBody(R.RigidBodyDesc.dynamic().setEnabled(false).setAngularDamping(0.23))
    w.createCollider(
      R.ColliderDesc.cuboid(0.09 * size.x, 0.031 * size.y, 0.12 * size.z)
        .setMass(0.42)
        .setRestitution(0.51),
      body,
    )
    return { body, life: 0, size, paint }
  })
  const scratch = V(),
    pivot = new T.Object3D(),
    axis = V(0, 1, 0),
    spin = V(),
    goal = V(),
    force = V()
  let shardIndex = 0,
    clunk = 0
  function scatter(p: Vec, power = 1) {
    for (let i = 0; i < Math.round(9 * power); i++) {
      const shard = shards[shardIndex++ % shards.length]
      shard.life = 6 + Math.random() * 4
      const b = shard.body
      b.setEnabled(true)
      scratch.randomDirection().multiplyScalar(0.53 * power)
      b.setTranslation(force.copy(p).add(scratch), true)
      scratch.multiplyScalar(5 + Math.random() * 6)
      scratch.y += 2
      b.setLinvel(scratch, true)
      b.setAngvel(spin.randomDirection().multiplyScalar(5 + Math.random() * 19), true)
    }
  }
  function restore(i: number) {
    const c = items[i],
      b = bodies[i]
    c.v.set(0, 0, 0)
    c.root.position.copy(c.locked ? cells[i].socket : c.origin)
    c.root.quaternion.identity()
    b.setEnabled(!c.locked)
    b.setTranslation(c.root.position, true)
    b.setRotation(identity, true)
    b.setAngvel(zero, true)
    b.setLinvel(zero, true)
  }
  function reset(p: Vec) {
    pilot.setTranslation(scratch.copy(p).addScaledVector(axis, 0.87), true)
    for (const [b, r] of movable) r.setTranslation(b.getCenter(scratch), true)
    for (let i = 0; i < items.length; i++) restore(i)
    for (const s of shards) {
      s.body.setEnabled(false)
      s.life = 0
    }
    fragments.count = 0
  }
  function fling(i: number, dir: Vec, playerV: Vec) {
    const b = bodies[i]
    items[i].v.copy(dir).multiplyScalar(22).addScaledVector(playerV, 0.4).addScaledVector(axis, 1.65)
    b.setLinvel(items[i].v, true)
    b.setAngvel(spin.crossVectors(dir, axis).multiplyScalar(7).addScaledVector(axis, 3), true)
  }
  function push(i: number, dir: Vec) {
    bodies[i].applyImpulse(force.copy(dir).multiplyScalar(54).addScaledVector(axis, 18), true)
    bodies[i].applyTorqueImpulse(spin.crossVectors(axis, dir).multiplyScalar(2), true)
  }
  function advance(p: Vec, held: number, dest: Vec, dt: number, unreal: boolean) {
    if (dt <= 0) return
    clunk -= dt
    if (pilot.isEnabled() === unreal) pilot.setEnabled(!unreal)
    const next = scratch.copy(p).addScaledVector(axis, 0.87)
    if (unreal) pilot.setTranslation(next, false)
    pilot.setNextKinematicTranslation(next)
    for (const [bounds, rb] of movable) rb.setNextKinematicTranslation(bounds.getCenter(scratch))
    if (held >= 0) {
      const item = items[held],
        body = bodies[held]
      // A damped magnetic spring preserves momentum while collision constraints remain authoritative.
      goal.copy(dest).sub(item.root.position).multiplyScalar(12).clampLength(0, 18)
      const v = body.linvel()
      force
        .set(v.x, v.y, v.z)
        .lerp(goal, 1 - Math.exp(-dt * 26))
        .addScaledVector(axis, 9.81 * dt)
      body.setLinvel(force, true)
      const upright = scratch.copy(axis).applyQuaternion(item.root.quaternion)
      spin.crossVectors(upright, axis).multiplyScalar(6).addScaledVector(axis, 1.4)
      const a = body.angvel()
      body.setAngvel(scratch.set(a.x, a.y, a.z).lerp(spin, 1 - Math.exp(-dt * 13)), true)
    }
    w.step()
    for (let i = 0; i < items.length; i++) {
      const c = items[i],
        b = bodies[i]
      if (c.locked || b.isSleeping()) continue
      const t = b.translation(),
        q = b.rotation(),
        v = b.linvel()
      c.root.position.set(t.x, t.y, t.z)
      c.root.quaternion.set(q.x, q.y, q.z, q.w)
      if (
        clunk <= 0 &&
        held !== i &&
        c.v.lengthSq() > 12 &&
        c.v.distanceToSquared(scratch.set(v.x, v.y, v.z)) > 12 &&
        c.root.position.distanceToSquared(p) < 180
      ) {
        sound.at('clank', t, Math.min(1.3, 0.46 + c.v.length() * 0.065))
        clunk = 0.13
      }
      c.v.set(v.x, v.y, v.z)
      if (i >= 2 && t.y < -6) restore(i)
    }
    for (const s of shards)
      if (s.life > 0) {
        s.life -= dt
        if (s.life <= 0) s.body.setEnabled(false)
      }
  }
  function present() {
    let count = 0
    for (const s of shards)
      if (s.life > 0) {
        const q = s.body.rotation(),
          t = s.body.translation()
        pivot.position.set(t.x, t.y, t.z)
        pivot.quaternion.set(q.x, q.y, q.z, q.w)
        pivot.scale.copy(s.size).multiplyScalar(Math.min(1, s.life * 2))
        fragments.setColorAt(count, s.paint)
        pivot.updateMatrix()
        fragments.setMatrixAt(count++, pivot.matrix)
      }
    fragments.count = count
    if (count) {
      fragments.instanceMatrix.needsUpdate = true
      if (fragments.instanceColor) fragments.instanceColor.needsUpdate = true
    }
    for (const c of items) {
      const pos = c.root.position
      c.shadow.visible = !c.locked && floorAt(pos, floors)
      c.shadow.position.set(pos.x, 0.03, pos.z)
      c.shadow.scale.setScalar(1.95 / Math.max(1, pos.y))
    }
  }
  return {
    world: w,
    fixed,
    items,
    itemColliders: bodies.map((b) => b.collider(0)),
    advance,
    restore,
    reset,
    fling,
    push,
    present,
    scatter,
  }
}
