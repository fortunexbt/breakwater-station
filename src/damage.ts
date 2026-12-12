import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { V, ink, type Vec, type Surfaces } from './art'
import type { station, Breakable } from './station'
import type { createPhysics } from './physics'
import type { Soundscape } from './audio'
import { createCollapse } from './collapse'
import { createRubbleFX } from './destructionFx'
import { fractureBox } from './fracture'

const crackMap = () =>
  ink(256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 61)
    g.addColorStop(0, 'rgba(6,7,9,1)')
    g.addColorStop(0.31, 'rgba(12,9,6,.83)')
    g.addColorStop(1, 'rgba(17,11,8,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 16; i++) {
      const t = i * 0.393 + Math.random() * 0.24
      let x = 128,
        y = 128
      for (let j = 0; j < 7; j++) {
        const a = t + Math.random() * 1.1 - 0.55
        const r = (Math.random() + 0.52) * 13
        const nx = x + r * Math.cos(a),
          ny = y + r * Math.sin(a)
        c.strokeStyle = 'rgba(10,9,5,.9)'
        c.lineWidth = (7 - j) * 0.76
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(nx, ny)
        c.stroke()
        x = nx
        y = ny
      }
    }
  })
export type Ruins = { broken: number[]; sunk: number[] }
export function damageSystem(
  scene: T.Scene,
  stationData: ReturnType<typeof station>,
  dynamics: ReturnType<typeof createPhysics>,
  m: Surfaces,
  sound: Soundscape,
) {
  const { solid, breakables, rigs } = stationData
  const collapse = createCollapse(scene, rigs)
  const fx = createRubbleFX(scene)
  const { world, fixed } = dynamics
  const integrity = new Map<Breakable, number>()
  const chunks: { mesh: T.Mesh; body: R.RigidBody }[] = []
  const marks: T.Mesh[] = []
  const scar = new T.MeshBasicMaterial({
    map: crackMap(),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  })
  const markGeo = new T.PlaneGeometry(1, 1)
  const core = new T.MeshStandardMaterial({ color: 0x867c6d, roughness: 0.96 })
  const glassEdge = new T.MeshStandardMaterial({ color: 0xb6ebed, metalness: 0.45, roughness: 0.15 })
  const support = breakables.find((b) => b.breach)
  const test = V(),
    direction = V(),
    velocity = V()
  const falling = rigs.map(() => false)
  const zero = V()
  function dispose(index: number) {
    const piece = chunks[index]
    world.removeRigidBody(piece.body)
    piece.mesh.removeFromParent()
    piece.mesh.geometry.dispose()
    chunks.splice(index, 1)
  }
  function snapshot(): Ruins {
    return {
      broken: breakables.flatMap((b, i) => (b.root.visible ? [] : [i])),
      sunk: falling.flatMap((flag, i) => (flag ? [i] : [])),
    }
  }
  function setIntact(b: Breakable, intact: boolean) {
    b.root.visible = intact
    const idx = solid.indexOf(b.block)
    if (intact && idx < 0) solid.push(b.block)
    if (!intact && idx >= 0) solid.splice(idx, 1)
    fixed.get(b.block)?.setEnabled(intact)
  }
  function reset(saved?: Ruins) {
    while (chunks.length) dispose(chunks.length - 1)
    for (const [index, b] of breakables.entries()) {
      setIntact(b, !saved?.broken.includes(index))
      integrity.set(b, b.strength)
    }
    for (const m of marks) m.removeFromParent()
    marks.length = 0
    falling.fill(false)
    for (const index of saved?.sunk ?? []) if (index >= 0 && index < falling.length) falling[index] = true
    fx.reset()
    collapse.reset(falling)
  }
  function destroy(b: Breakable, p: Vec, dir: Vec) {
    const { kind, block } = b
    setIntact(b, false)
    const center = block.getCenter(V()),
      extent = block.getSize(V())
    const local = p.clone().sub(center)
    const turn = kind === 'glass'
    const rotation = new T.Quaternion().setFromAxisAngle(V(0, 1, 0), turn ? Math.PI / 2 : 0)
    if (turn) {
      extent.set(extent.z, extent.y, extent.x)
      local.applyQuaternion(rotation.clone().invert())
    }
    const count = kind === 'glass' ? 11 : b.breach ? 18 : kind === 'concrete' ? 12 : 9
    const pieces = fractureBox(
      extent,
      local,
      count,
      b.surface,
      kind === 'metal' ? m.iron : kind === 'glass' ? glassEdge : core,
    )
    for (const { mesh, vertices } of pieces) {
      // The slab fits tightly between four fixed faces. Give its hulls clearance to rotate.
      if (b.breach) for (let i = 0; i < vertices.length; i++) vertices[i] *= 0.95
      const hull = R.ColliderDesc.convexHull(vertices)
      if (!hull) {
        mesh.geometry.dispose()
        continue
      }
      mesh.position.applyQuaternion(rotation).add(center)
      mesh.quaternion.copy(rotation)
      mesh.receiveShadow = true
      mesh.castShadow = false
      const point = mesh.position
      const delta = point.clone().sub(p)
      const speed = kind === 'glass' ? 5 : kind === 'metal' ? 4 : b.breach ? 2 : 2.9
      const power = speed / (0.55 + delta.length() * 0.68)
      velocity
        .copy(delta)
        .normalize()
        .multiplyScalar(power)
        .addScaledVector(dir, power * 0.85)
      velocity.y += power * 0.53
      // Move the entire slab through the frame before the radial scatter can wedge its edges.
      if (b.breach) velocity.z += dir.z > 0 ? 5 : -5
      const body = world.createRigidBody(
        R.RigidBodyDesc.dynamic()
          .setTranslation(point.x, point.y, point.z)
          .setRotation(rotation)
          .setLinvel(velocity.x, velocity.y, velocity.z)
          .setAngvel(
            V()
              .randomDirection()
              .multiplyScalar(power * 1.6),
          )
          .setAngularDamping(0.47)
          .setLinearDamping(0.17)
          .setCcdEnabled(turn),
      )
      world.createCollider(
        hull
          .setDensity(turn ? 31 : kind === 'metal' ? 18 : 66)
          .setFriction(0.78)
          .setRestitution(turn ? 0.41 : 0.23),
        body,
      )
      scene.add(mesh)
      chunks.push({ mesh, body })
    }
    // Keep the most recent rubble physical, even under a chain reaction.
    while (chunks.length > 90) dispose(0)
    fx.burst(p, b.breach ? 1.8 : kind === 'glass' ? 0.85 : 1.28, kind)
    sound.at(kind === 'glass' ? 'glass' : b.breach ? 'collapse' : 'break', p)
    for (const upper of breakables) {
      if (
        upper.root.visible &&
        upper.kind === 'metal' &&
        Math.abs(upper.block.min.y - block.max.y) < 0.06 &&
        upper.block.getCenter(test).setY(center.y).distanceToSquared(center) < 0.25
      )
        destroy(upper, upper.block.getCenter(V()), dir)
    }
  }
  function hit(b: Breakable, p: Vec, dir: Vec, power: number) {
    if (!b.root.visible) return
    const left = (integrity.get(b) ?? b.strength) - power
    integrity.set(b, left)
    if (left <= 0) {
      destroy(b, p, dir)
      return
    }
    const mark = new T.Mesh(markGeo, scar)
    const side = b.block.getCenter(V()),
      ext = b.block.getSize(V())
    const d = p.clone().sub(side).divide(ext)
    const n = V()
    if (Math.abs(d.z) >= Math.abs(d.x) && Math.abs(d.z) >= Math.abs(d.y)) n.z = Math.sign(d.z)
    else if (Math.abs(d.y) >= Math.abs(d.x)) n.y = Math.sign(d.y)
    else n.x = Math.sign(d.x)
    mark.position.copy(p).addScaledVector(n, 0.013)
    mark.quaternion.setFromUnitVectors(V(0, 0, 1), n)
    mark.rotateZ(Math.random() * 6.28)
    mark.scale.setScalar(b.breach ? 1.9 : 0.95)
    b.root.worldToLocal(mark.position)
    b.root.add(mark)
    marks.push(mark)
    fx.burst(p, 0.52, b.kind)
  }
  function topple(index: number) {
    if (falling[index]) return
    falling[index] = true
    collapse.breakRig(index)
    sound.at('rig', rigs[index].position)
  }
  function strike(ray: T.Ray, limit: number, surge = false) {
    const far = collapse.ray(ray, limit + 0.02)
    if (far) {
      topple(far.index)
      return far.distance
    }
    let best: Breakable | undefined
    let dist = limit + 0.025
    const here = V()
    for (const b of breakables) {
      if (!b.root.visible || !ray.intersectBox(b.block, test)) continue
      const d = test.distanceTo(ray.origin)
      if (d < dist) {
        best = b
        here.copy(test)
        dist = d
      }
    }
    if (best) {
      hit(best, here, ray.direction, surge ? 5 : 1)
      return dist
    }
  }
  function wave(pos: Vec, radius: number) {
    let count = 0
    for (const b of breakables) {
      if (!b.root.visible || b.block.distanceToPoint(pos) > radius) continue
      const p = b.block.clampPoint(pos, V())
      hit(b, p, b.block.getCenter(V()).sub(pos).normalize(), 4)
      if (++count >= 6) break
    }
    for (const [i, item] of dynamics.items.entries()) {
      if (item.locked || item.root.position.distanceToSquared(pos) > radius * radius) continue
      dynamics.push(i, direction.subVectors(item.root.position, pos).normalize())
    }
  }
  function contact(held: number, dt: number) {
    if (dt <= 0) return
    for (const [i, item] of dynamics.items.entries()) {
      if (item.locked || i === held || item.v.lengthSq() < 64) continue
      const reach = 0.65 + item.v.length() * dt
      let first = dt,
        target: Breakable | undefined
      // Sweep the actual spinning cargo shape over the upcoming physics step.
      for (const b of breakables) {
        if (!b.root.visible || b.block.distanceToPoint(item.root.position) > reach) continue
        const wall = fixed.get(b.block)
        if (!wall) continue
        const h = dynamics.itemColliders[i].castCollider(item.v, wall, zero, 0.003, first, false)
        if (!h || item.v.dot(h.normal2) > -5) continue
        first = h.time_of_impact
        target = b
      }
      if (target) {
        const near = target.block.clampPoint(
          test.copy(item.root.position).addScaledVector(item.v, first),
          V(),
        )
        hit(target, near, direction.copy(item.v).normalize(), 4)
      }
    }
  }
  function update(time: number, dt: number) {
    for (let i = chunks.length - 1; i >= 0; i--) {
      const { mesh, body } = chunks[i]
      if (body.isSleeping()) continue
      const p = body.translation(),
        r = body.rotation()
      if (p.y < -6) {
        dispose(i)
        continue
      }
      mesh.position.set(p.x, p.y, p.z)
      mesh.quaternion.set(r.x, r.y, r.z, r.w)
    }
    collapse.update(time, dt)
    fx.update(dt)
  }
  return {
    strike,
    reset,
    wave,
    contact,
    update,
    topple,
    snapshot,
    get breached() {
      return support?.root.visible === false
    },
    falling,
  }
}
