import type * as T from 'three'
import { V, clamp, type Vec } from './art'

const hit = V()
export function range(ray: T.Ray, boxes: T.Box3[]) {
  let d = 62
  for (const b of boxes) {
    if (ray.intersectBox(b, hit)) d = Math.min(d, hit.distanceTo(ray.origin))
  }
  return d
}
export function floorAt(pos: Vec, floors: T.Box3[], r = 0.16) {
  return floors.some(
    (b) => pos.x > b.min.x - r && pos.x < b.max.x + r && pos.z > b.min.z - r && pos.z < b.max.z + r,
  )
}
export function step(
  pos: Vec,
  vel: Vec,
  dt: number,
  r: number,
  height: number,
  boxes: T.Box3[],
  floors: T.Box3[],
  bounce = 0,
) {
  const wasUp = pos.y >= -0.025
  for (const a of ['x', 'z'] as const) {
    const b = a === 'x' ? 'z' : 'x'
    pos[a] += vel[a] * dt
    for (const box of boxes) {
      if (pos.y > box.max.y - 0.001 || pos.y + height < box.min.y) continue
      if (
        pos[a] + r <= box.min[a] ||
        pos[a] - r >= box.max[a] ||
        pos[b] + r <= box.min[b] ||
        pos[b] - r >= box.max[b]
      )
        continue
      const dir = pos[a] < (box.max[a] + box.min[a]) * 0.5 ? -1 : 1
      pos[a] = (dir < 0 ? box.min[a] : box.max[a]) + dir * r
      if (dir * vel[a] < 0) vel[a] *= -bounce
    }
  }
  const old = pos.y
  pos.y += vel.y * dt
  let ground = false
  if (wasUp && pos.y <= 0 && floorAt(pos, floors, r * 0.68)) {
    ground = true
    pos.y = 0
  }
  for (const b of boxes) {
    if (pos.x + r <= b.min.x || pos.x - r >= b.max.x || pos.z + r <= b.min.z || pos.z - r >= b.max.z) continue
    if (old >= b.max.y - 0.001 && pos.y <= b.max.y) {
      pos.y = b.max.y
      ground = true
    } else if (old + height <= b.min.y && pos.y + height > b.min.y) {
      pos.y = b.min.y - height
      vel.y = Math.min(0, vel.y)
    }
  }
  if (ground) vel.y = Math.abs(vel.y) > 1.7 ? -vel.y * bounce : 0
  return ground
}
export function aim(ray: T.Ray, center: Vec, r: number, limit: number) {
  const delta = center.clone().sub(ray.origin),
    d = delta.dot(ray.direction)
  return d > 0 && d <= limit && delta.lengthSq() - d * d <= r * r ? d : Infinity
}
export function look(camera: T.Camera, yaw: number, pitch: number, roll = 0) {
  camera.rotation.set(clamp(pitch, -1.47, 1.47), yaw, roll, 'YXZ')
}
