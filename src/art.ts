import type { Tier } from './quality'
import { yieldToUI } from './loading'
import { $, required } from './dom'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export type Vec = T.Vector3
export const pi = Math.PI
export const clamp = T.MathUtils.clamp
export const group = (parent: T.Object3D, x = 0, y = 0, z = 0) => {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
export const cyan = 0x5cffff,
  amber = 0xff722f,
  red = 0xff3316,
  white = 0xffedc2,
  steel = 0x344653,
  dark = 0x14202c,
  bone = 0xbcc0b4,
  ochre = 0xc65120
const surfaces = new Map<string, T.Material>()
const geometry = new Map<string, T.BufferGeometry>()
function geom(key: string, build: () => T.BufferGeometry) {
  if (!geometry.has(key)) geometry.set(key, build())
  return required(geometry.get(key))
}
export function paint(color: number, emission = 0) {
  const key = `${color}~${emission}`
  if (!surfaces.has(key))
    surfaces.set(
      key,
      emission
        ? new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(emission) })
        : new T.MeshStandardMaterial({ color, roughness: 0.58, metalness: 0.28 }),
    )
  return required(surfaces.get(key))
}
export const lit = (color = cyan, power = 4) => paint(color, power)
type Mat = number | T.Material
function mesh(g: T.Object3D, geo: T.BufferGeometry, x: number, y: number, z: number, mat: Mat) {
  const m = new T.Mesh(geo, typeof mat === 'number' ? paint(mat) : mat)
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = m.material instanceof T.MeshStandardMaterial
  g.add(m)
  return m
}
export function box(
  g: T.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  mat: Mat,
) {
  const key = `b${[w, h, d].join()}`
  const geo = geom(key, () => {
    const min = Math.min(w, h, d)
    const bevel = min >= 0.087 && Math.max(w, h, d) < 5 && w * h * d > 0.006
    const b = bevel
      ? new RoundedBoxGeometry(w, h, d, 1, Math.min(0.035, min * 0.108))
      : new T.BoxGeometry(w, h, d)
    const uv = b.attributes.uv
    const pair = uv.count / 3
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, uv.getX(i) * (i < pair ? d : w), uv.getY(i) * (i >= pair && i < 2 * pair ? d : h))
    return bevel ? mergeVertices(b, 0.00001) : b
  })
  return mesh(g, geo, x, y, z, mat)
}
export function cyl(
  g: T.Object3D,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  mat: Mat,
  axis = 'y',
  s = 16,
  r2 = r,
) {
  if (r >= 0.2 && s === 16) s = 32
  const geo = geom(`c${[r, h, s, r2].join()}`, () => {
    const a = new T.CylinderGeometry(r, r2, h, s)
    const uv = a.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      const cap = i >= 2 * (s + 1)
      uv.setXY(i, uv.getX(i) * r * (cap ? 2 : 6.28), uv.getY(i) * (cap ? r * 2 : h))
    }
    return a
  })
  const m = mesh(g, geo, x, y, z, mat)
  if (axis === 'x') m.rotation.z = pi / 2
  if (axis === 'z') m.rotation.x = pi / 2
  return m
}
export function rod(g: T.Object3D, a: Vec, b: Vec, r: number, mat: Mat, n = 8) {
  const p = a.clone().lerp(b, 0.5)
  const m = cyl(g, p.x, p.y, p.z, r, a.distanceTo(b), mat, 'y', n)
  m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize())
  return m
}
export const hoop = (
  g: T.Object3D,
  x: number,
  y: number,
  z: number,
  r: number,
  t: number,
  mat: Mat,
  n = 48,
) =>
  mesh(
    g,
    geom(`h${[r, t, n].join()}`, () => new T.TorusGeometry(r, t, 8, n)),
    x,
    y,
    z,
    mat,
  )
export const sphere = (g: T.Object3D, x: number, y: number, z: number, r: number, mat: Mat) =>
  mesh(
    g,
    geom(`s${r}`, () => new T.SphereGeometry(r, 20, 12)),
    x,
    y,
    z,
    mat,
  )
export function line(g: T.Object3D, pts: Vec[], r: number, mat: Mat) {
  return mesh(g, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 20, r, 7, false), 0, 0, 0, mat)
}
export function ink(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(required(canvas.getContext('2d')))
  const t = new T.CanvasTexture(canvas)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
export const fade = ink(128, 128, (c) => {
  const gr = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [p, a] of [
    [0, 1],
    [0.12, 0.66],
    [0.4, 0.21],
    [1, 0],
  ])
    gr.addColorStop(p, `rgba(255,255,255,${a})`)
  c.fillStyle = gr
  c.fillRect(0, 0, 128, 128)
})
export function halo(g: T.Object3D, x: number, y: number, z: number, r: number, color = cyan, alpha = 0.55) {
  const sp = new T.Sprite(
    new T.SpriteMaterial({
      map: fade,
      transparent: true,
      opacity: alpha,
      color,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )
  g.add(sp)
  sp.position.set(x, y, z)
  sp.scale.set(r, r, 1)
  return sp
}
const sm = new T.MeshBasicMaterial({
  map: fade,
  transparent: true,
  color: 0x000000,
  opacity: 0.95,
  depthWrite: false,
})
export function shade(g: T.Object3D, x: number, y: number, z: number, w: number, d = w) {
  const f = mesh(
    g,
    geom('flat', () => new T.PlaneGeometry(1, 1)),
    x,
    y + 0.016,
    z,
    sm,
  )
  f.scale.set(w, d, 1)
  f.rotation.x = -pi / 2
  return f
}
const signs = new Map<string, T.Material>()
export function sign(
  g: T.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  text: string,
  color = '#e7e1c8',
  bg = '',
  ry = 0,
) {
  const id = [text, color, bg, w / h].join()
  if (!signs.has(id)) {
    const width = Math.round(clamp((256 * w) / h, 128, 1536))
    const map = ink(width, 256, (c) => {
      if (bg) {
        c.fillStyle = bg
        c.fillRect(0, 0, width, 256)
      }
      c.fillStyle = color
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = '700 230px f0, sans-serif'
      c.fillText(text, width / 2, 115, width * 0.95)
      c.globalCompositeOperation = 'destination-out'
      for (let i = 0; i < 1300; i++) {
        c.fillStyle = 'rgba(0,0,0,.24)'
        c.fillRect(Math.random() * width, Math.random() * 256, Math.random() * 6, Math.random() * 3)
      }
    })
    signs.set(id, new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, color: 0xe2e1da }))
  }
  const f = mesh(
    g,
    geom('flat', () => new T.PlaneGeometry(1, 1)),
    x,
    y,
    z,
    required(signs.get(id)),
  )
  f.rotation.y = ry
  f.scale.set(w, h, 1)
  return f
}
const paintedMetal = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.31 })
const machined = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.63 })
const polymer = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.04 })
const paintedLight = new T.MeshBasicMaterial({ vertexColors: true })
export function batch(g: T.Group) {
  const paints = new Set(surfaces.values())
  const buckets = new Map<T.Material, T.BufferGeometry[]>()
  g.updateWorldMatrix(true, true)
  const inverse = g.matrixWorld.clone().invert()
  const remove: T.Object3D[] = []
  g.traverse((o) => {
    if (!(o instanceof T.Mesh) || o.material.transparent) return
    let mat: T.Material = o.material
    const geo = o.geometry.clone()
    geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, o.matrixWorld))
    if (
      paints.has(mat) &&
      (mat instanceof T.MeshStandardMaterial || mat instanceof T.MeshBasicMaterial) &&
      !mat.map
    ) {
      // Linear floats retain the overbright colours that drive bloom.
      const rgb = new T.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3)
      const color = mat.color
      for (let i = 0; i < rgb.count; i++) rgb.setXYZ(i, color.r, color.g, color.b)
      geo.setAttribute('color', rgb)
      mat =
        mat instanceof T.MeshBasicMaterial
          ? paintedLight
          : color.getHex() === dark
            ? polymer
            : color.getHex() === steel
              ? machined
              : paintedMetal
    }
    if (!buckets.has(mat)) buckets.set(mat, [])
    required(buckets.get(mat)).push(geo)
    remove.push(o)
  })
  for (const o of remove) o.removeFromParent()
  for (const [mat, geos] of buckets) mesh(g, mergeGeometries(geos), 0, 0, 0, mat)
}
export async function materials(initial: Tier, progress: (fraction: number) => void) {
  const maps: Record<string, string | Record<Tier, string>> = JSON.parse(required($('maps').textContent))
  $('maps').remove()
  const textures: Record<string, T.Texture> = {}
  const loaded: Record<string, string> = {}
  const loader = new T.ImageLoader()
  let generation = 0
  async function switchTextures(tier: Tier, report?: (fraction: number) => void) {
    const current = ++generation
    const entries = Object.entries(maps)
    const anisotropy = { max: 8, standard: 4, lite: 2 }[tier]
    let completed = 0,
      reduced = false
    let cursor = 0
    async function worker() {
      while (cursor < entries.length) {
        const [name, src] = entries[cursor++]
        const paths =
          typeof src === 'string'
            ? [src]
            : Array.from(new Set([src[tier], ...(tier === 'max' ? [src.standard] : []), src.lite]))
        let image: HTMLImageElement | undefined
        let path = paths[0]
        for (const url of paths) {
          if (generation !== current) return
          path = url
          if (loaded[name] === path) break
          try {
            image = await loader.loadAsync(url)
            break
          } catch {
            reduced = true
          }
        }
        if (generation !== current) return
        if (!image && !textures[name]) throw new Error(`Station texture unavailable: ${name}`)
        const t = textures[name] ?? new T.Texture()
        if (name.endsWith('c')) t.colorSpace = T.SRGBColorSpace
        t.wrapS = t.wrapT = T.RepeatWrapping
        t.repeat.setScalar(
          ({ wall: 0.19, iron: 0.45, blue: 0.32, grate: 0.55, floor: 0.22 } as Record<string, number>)[
            name.slice(0, -1)
          ],
        )
        if (image) {
          t.image = image
          loaded[name] = path
        }
        if (image || t.anisotropy !== anisotropy) {
          t.anisotropy = anisotropy
          t.needsUpdate = true
        }
        textures[name] = t
        report?.(++completed / entries.length)
        await yieldToUI()
      }
    }
    await Promise.all(Array.from({ length: tier === 'max' ? 5 : 3 }, worker))
    return !reduced
  }
  await switchTextures(initial, progress)
  for (const [surface, strength] of [
    [paintedMetal, 0.38],
    [machined, 0.49],
    [polymer, 0.18],
  ] as const) {
    surface.normalMap = textures.ironn
    surface.normalScale.setScalar(strength)
    if (surface !== polymer) surface.roughnessMap = textures.ironr
    surface.map = textures.ironc
    surface.color.setScalar(2.12)
  }
  function p(name: string, tint: number, metalness: number, roughness: number, n = 0.7) {
    const arm = textures[`${name}r`]
    return new T.MeshStandardMaterial({
      map: textures[`${name}c`],
      normalMap: textures[`${name}n`],
      color: new T.Color(tint).multiplyScalar(1.65),
      roughness,
      metalness,
      roughnessMap: arm,
      normalScale: new T.Vector2(n, n),
    })
  }
  return {
    switchTextures,
    wall: p('wall', 0xc3d1d6, 0.05, 1),
    deck: p('floor', 0x91abb8, 0.15, 0.54, 0.62),
    iron: p('iron', 0x99aebe, 0.38, 0.72),
    blue: p('blue', 0x627e88, 0.36, 0.78),
    orange: p('blue', 0xff751f, 0.23, 0.9),
    white: p('wall', 0xfff9df, 0.17, 0.85),
    grate: p('grate', 0x92bbc6, 0.42, 0.86),
  }
}
export type Surfaces = Awaited<ReturnType<typeof materials>>
