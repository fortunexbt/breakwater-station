import * as T from 'three'
import { V, batch, box, cyl, group, hoop, pi, dark, steel, ochre, lit, white, type Vec } from './art'

export function vents(scene: T.Scene) {
  const metal = group(scene)
  const fans: T.Group[] = []
  const outlets: Vec[] = []
  for (const side of [-1, 1]) {
    const fan = group(scene, side * 7.36, 3.98, -4.41)
    fans.push(fan)
    const { x, y, z } = fan.position
    cyl(metal, x, y, z - 0.1, 1.02, 0.16, dark, 'z', 36)
    hoop(metal, x, y, z + 0.03, 0.97, 0.072, steel)
    hoop(metal, x, y, z + 0.08, 0.89, 0.018, ochre)
    for (let i = 0; i < 8; i++) {
      const k = group(fan)
      k.rotation.z = i * pi * 0.25
      box(k, 0, 0.49, 0.01, 0.256, 0.72, 0.035, 0x829092).rotation.y = 0.4
    }
    cyl(fan, 0, 0, 0.07, 0.217, 0.151, ochre, 'z')
    batch(fan)
    fan.traverse((o) => {
      o.castShadow = false
    })
    for (let i = -5; i <= 5; i++) {
      const xx = i * 0.16
      box(metal, x + xx, y, z + 0.16, 0.022, 2 * Math.sqrt(0.91 - xx * xx), 0.024, dark)
    }
    for (const z of [-8, -13, -18, -23]) {
      const x = side * 4.29
      cyl(metal, x, 0.165, z, 0.24, 0.33, dark)
      cyl(metal, x, 0.316, z, 0.29, 0.12, ochre)
      cyl(metal, x, 0.389, z, 0.209, 0.041, steel)
      outlets.push(V(x, 0.37, z))
    }
    for (const z of [2, -32, -48, -63]) {
      const x = side * (z === 2 ? 9.5 : z === -63 ? 13.5 : 5.2)
      cyl(metal, x, -0.76, z, 0.27, 2.4, steel)
      cyl(metal, x, 0.44, z, 0.32, 0.13, ochre)
      outlets.push(V(x, 0.5, z))
    }
  }
  batch(metal)
  const qty = outlets.length * 16
  const geo = new T.BufferGeometry()
  const positions = new Float32Array(qty * 3),
    phases = new Float32Array(qty)
  for (let i = 0; i < qty; i++) {
    outlets[i % outlets.length].toArray(positions, i * 3)
    phases[i] = Math.random()
  }
  geo.setAttribute('position', new T.BufferAttribute(positions, 3))
  geo.setAttribute('phase', new T.BufferAttribute(phases, 1))
  const uniforms = { t: { value: 0 }, scale: { value: 800 } }
  const plume = new T.Points(
    geo,
    new T.ShaderMaterial({
      uniforms,
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
      vertexShader: `
    uniform float t,scale;
    attribute float phase;
    varying float strength;
    void main(){
      float a=fract(phase+t*(.24+.19*phase));
      float gust=.5+.5*sin(position.z*1.72+t*1.75);
      vec3 p=position;
      p.y+=a*(1.9+1.15*gust);
      p.x+=a*(sin(phase*27.+a*4.)*.52-a*.86);
      p.z+=a*cos(phase*51.+a*2.)*.62;
      vec4 view=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*view;
      gl_PointSize=clamp(scale*(.31+1.49*a)/max(.2,-view.z),1.,350.);
      strength=(.01+.038*gust)*sin(a*3.141593)*(1.-smoothstep(12.,31.,-view.z))*smoothstep(.2,2.,-view.z);
    }`,
      fragmentShader: `
   varying float strength;
   void main(){
    vec2 p=gl_PointCoord*2.-1.;
    float w=max(0.,1.-dot(p,p));
    gl_FragColor=vec4(.55,.74,.87,w*w*strength);
   }`,
    }),
  )
  plume.frustumCulled = false
  scene.add(plume)
  return (time: number) => {
    fans[0].rotation.z = -time * 1.8
    fans[1].rotation.z = time * 0.91
    uniforms.t.value = time
    uniforms.scale.value = innerHeight
  }
}

export function link(scene: T.Scene) {
  const geo = new T.BufferGeometry(),
    n = 24
  const line = new T.Line(
    geo,
    new T.LineBasicMaterial({
      color: new T.Color(3.5, 0.4, 0.06),
      blending: T.AdditiveBlending,
      transparent: true,
      opacity: 0.77,
      depthWrite: false,
    }),
  )
  const p = new T.BufferAttribute(new Float32Array(3 * (n + 1)), 3)
  geo.setAttribute('position', p)
  line.frustumCulled = false
  scene.add(line)
  return (a: Vec, b: Vec, active: boolean, t: number) => {
    line.visible = active
    if (!active) return
    const tick = Math.floor(t * 23)
    for (let i = 0; i <= n; i++) {
      const f = i / n,
        m = Math.sin(f * pi) * 0.12
      const hash = i * 175.71 + tick * 56.1
      p.setXYZ(
        i,
        a.x + (b.x - a.x) * f + m * Math.sin(hash),
        a.y + (b.y - a.y) * f + m * Math.sin(hash * 3.1),
        a.z + (b.z - a.z) * f + m * Math.cos(hash * 4.4),
      )
    }
    p.needsUpdate = true
  }
}

export function launch(scene: T.Scene) {
  const hull = group(scene, 18, -5, -92)
  hull.rotation.y = -0.54
  box(hull, 0, 0.48, 0, 6.6, 1.26, 2.42, 0x984726)
  box(hull, 0, 1.12, 0, 6.83, 0.21, 2.65, dark)
  box(hull, -0.49, 1.83, 0, 3.75, 1.49, 2.06, 0xb6b8ae)
  box(hull, -0.49, 2.09, 0, 3.81, 0.65, 2.11, 0x152635)
  box(hull, -0.49, 2.64, 0, 3.96, 0.14, 2.28, steel)
  for (let i = 0; i < 4; i++) box(hull, i - 2, 2.16, 0, 0.09, 0.75, 2.16, steel)
  cyl(hull, -1, 3.64, 0, 0.047, 2.34, steel)
  cyl(hull, -1, 4.87, 0, 0.1, 0.23, lit(white, 6))
  batch(hull)
  return (t: number, release: number, heard: boolean) => {
    hull.position.x = 18 + Math.cos(t * 0.32) * 1.6 + release * (heard ? 36 : -2)
    hull.position.y = -4.97 + Math.sin(t * 1.85) * 0.31 + release * release * (heard ? 2 : 9)
    hull.rotation.z = 0.045 * Math.cos(t * 1.38) + release * (heard ? 0.11 : 1.04)
    hull.rotation.x = 0.095 * Math.sin(t * 1.71)
  }
}
