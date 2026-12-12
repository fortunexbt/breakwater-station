import * as T from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { batch, box, cyl, group, halo, hoop, line, lit, paint, pi, rod, sphere, V } from './art'

const armor = 0x26323b,
  steel = 0x69716c,
  rubber = 0x0c141b,
  rust = 0xbc461b
const red = lit(0xff3914, 2.6),
  hot = lit(0xff912e, 6)
const shell = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.38 })
const energy = new T.MeshBasicMaterial({ vertexColors: true })

// Bake the different metal and lamp colours into two vertex streams per rigid assembly.
function pack(part: T.Group) {
  const opaque: T.BufferGeometry[] = [],
    lights: T.BufferGeometry[] = []
  part.updateWorldMatrix(true, true)
  const inverse = part.matrixWorld.clone().invert()
  part.traverse((child) => {
    if (!(child instanceof T.Mesh)) return
    const geo = child.geometry.clone()
    geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, child.matrixWorld))
    const color = child.material.color
    const rgb = new T.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3)
    for (let i = 0; i < rgb.count; i++) rgb.setXYZ(i, color.r, color.g, color.b)
    geo.setAttribute('color', rgb)
    const stack = child.material instanceof T.MeshBasicMaterial ? lights : opaque
    stack.push(geo)
  })
  part.clear()
  if (opaque.length) part.add(new T.Mesh(mergeGeometries(opaque), shell))
  if (lights.length) part.add(new T.Mesh(mergeGeometries(lights), energy))
}

const nickel = 0xa2adae
const blueSteel = 0x455b67
const amberPaint = 0xce6728
const putty = 0xb9ad92

function shellPart(part: T.Group) {
  batch(part)
  for (const child of [...part.children]) {
    if (child instanceof T.Group) child.removeFromParent()
    else child.castShadow = false
  }
}

// A laminated hydrofoil with a swept leading edge and recessed heat exchanger.
function paddle() {
  const part = new T.Group()
  const outline = new T.Shape()
  outline.moveTo(0.015, 0.102)
  outline.lineTo(0.136, 0.301)
  outline.lineTo(0.239, 0.365)
  outline.lineTo(0.303, 0.346)
  outline.lineTo(0.275, 0.13)
  outline.lineTo(0.22, -0.216)
  outline.lineTo(0.171, -0.305)
  outline.lineTo(0.102, -0.289)
  outline.lineTo(0.05, -0.139)
  outline.closePath()
  const blank = new T.ExtrudeGeometry(outline, {
    depth: 0.128,
    bevelSegments: 2,
    bevelSize: 0.014,
    bevelThickness: 0.014,
  }).translate(0, 0, -0.127)
  part.add(new T.Mesh(mergeVertices(blank), paint(blueSteel)))
  cyl(part, 0.037, 0, 0, 0.107, 0.224, rubber, 'x', 16)
  cyl(part, 0.062, 0, 0, 0.111, 0.037, nickel, 'x', 16)
  const pod = group(part, 0.163, 0.008, 0.041).rotateZ(-0.174)
  box(pod, 0, 0, 0, 0.204, 0.389, 0.197, armor)
  box(pod, 0, 0.028, 0.091, 0.163, 0.245, 0.031, rubber)
  for (let i = 0; i < 5; i++) {
    box(pod, 0, 0.112 - 0.043 * i, 0.113, 0.137, 0.017, 0.041, i === 0 ? nickel : steel).rotateX(0.58)
  }
  box(pod, 0, 0.184, 0, 0.213, 0.054, 0.2, amberPaint)
  cyl(pod, 0, -0.201, 0, 0.097, 0.073, rubber, 'y', 12, 0.079)
  cyl(pod, 0, -0.234, 0, 0.092, 0.024, steel, 'y', 12)
  cyl(pod, 0, -0.25, 0, 0.081, 0.026, armor, 'y', 12, 0.094)
  for (const side of [-1, 1]) {
    cyl(pod, 0.067 * side, -0.137, 0.104, 0.015, 0.018, nickel, 'z', 6)
  }
  box(part, 0.217, 0.259, 0.022, 0.136, 0.037, 0.013, putty).rotateZ(0.17)
  rod(part, V(0.008, -0.085, 0.063), V(0.103, -0.204, 0.017), 0.023, steel)
  shellPart(part)
  return part
}

function makeDrone() {
  const chassis = new T.Group()
  const gimbal = new T.Group()
  sphere(chassis, 0, 0.006, -0.088, 0.339, armor).scale.set(1.05, 0.99, 1.14)
  cyl(chassis, 0, 0.012, -0.286, 0.286, 0.205, rubber, 'z', 20, 0.21)
  cyl(chassis, 0, 0.012, -0.303, 0.266, 0.033, amberPaint, 'z', 20)
  box(chassis, 0, 0.243, -0.008, 0.462, 0.22, 0.41, blueSteel)
  box(chassis, -0.012, 0.316, 0.041, 0.427, 0.094, 0.37, putty)
  box(chassis, -0.012, 0.287, 0.232, 0.423, 0.053, 0.038, rubber)
  for (let i = 0; i < 6; i++) {
    box(chassis, -0.156 + i * 0.046, 0.32, 0.232, 0.025, 0.05, 0.014, armor).rotateZ(-0.29)
  }
  cyl(chassis, -0.143, 0.375, -0.034, 0.052, 0.051, rubber, 'y', 8)
  rod(chassis, V(-0.143, 0.38, -0.034), V(-0.193, 0.562, -0.123), 0.012, nickel)
  cyl(chassis, -0.193, 0.568, -0.123, 0.019, 0.046, amberPaint, 'y', 8)

  for (const s of [-1, 1]) {
    const x = s * 0.289
    cyl(chassis, x, 0, 0.115, 0.134, 0.098, blueSteel, 'x', 16)
    cyl(chassis, x, 0, 0.211, 0.062, 0.079, steel, 'z', 12)
    cyl(chassis, x, 0, 0.253, 0.047, 0.022, rubber, 'z', 12)
    cyl(chassis, x, 0, 0.267, 0.027, 0.021, nickel, 'z', 6)
    line(
      chassis,
      [
        V(x, 0.052, 0.19),
        V(0.261 * s, 0.174, 0.28),
        V(0.182 * s, 0.241, 0.347),
        V(0.076 * s, 0.262, 0.346),
        V(0.041 * s, 0.276, 0.225),
      ],
      0.017,
      steel,
    )
    line(
      chassis,
      [
        V(x, -0.062, 0.207),
        V(0.258 * s, -0.149, 0.322),
        V(0.188 * s, -0.211, 0.351),
        V(0.107 * s, -0.276, 0.285),
        V(0.122 * s, -0.283, 0.097),
      ],
      0.016,
      nickel,
    )
    line(
      chassis,
      [
        V(0.178 * s, 0.257, -0.12),
        V(0.321 * s, 0.244, -0.107),
        V(0.42 * s, 0.17, -0.108),
        V(0.397 * s, 0.01, -0.109),
      ],
      0.019,
      s > 0 ? rubber : rust,
    )
  }

  // The rangefinder and the armored cable loop sit on opposite sides of the keel.
  const finder = group(chassis, -0.166, -0.259, 0.051).rotateZ(-0.23)
  box(finder, 0, 0, 0, 0.186, 0.207, 0.291, blueSteel)
  cyl(finder, 0, -0.013, 0.165, 0.081, 0.089, rubber, 'z', 14)
  cyl(finder, 0, -0.013, 0.214, 0.068, 0.026, amberPaint, 'z', 14)
  cyl(finder, 0, -0.013, 0.232, 0.051, 0.018, armor, 'z', 14)
  cyl(finder, 0, -0.013, 0.243, 0.029, 0.011, red, 'z', 12)
  line(
    chassis,
    [V(-0.026, -0.275, -0.116), V(-0.002, -0.414, 0.015), V(0.137, -0.401, 0.054), V(0.244, -0.22, -0.018)],
    0.024,
    amberPaint,
  )
  box(chassis, 0.121, -0.277, 0.026, 0.117, 0.134, 0.22, steel).rotateZ(0.52)

  sphere(gimbal, 0, 0, 0, 0.265, rubber)
  cyl(gimbal, 0, 0, 0.132, 0.204, 0.124, blueSteel, 'z', 32, 0.25)
  cyl(gimbal, 0, 0, 0.184, 0.21, 0.037, nickel, 'z', 32)
  cyl(gimbal, 0, 0, 0.222, 0.197, 0.066, armor, 'z', 32)
  cyl(gimbal, 0, 0, 0.248, 0.176, 0.036, rubber, 'z', 32)
  hoop(gimbal, 0, 0, 0.257, 0.182, 0.009, amberPaint, 32)
  hoop(gimbal, 0, 0, 0.27, 0.149, 0.009, red, 32)
  for (let i = 0; i < 10; i++) {
    const clip = group(gimbal).rotateZ((i * pi) / 5)
    box(clip, 0, 0.2, 0.224, 0.027, 0.018, 0.042, steel)
  }
  shellPart(chassis)
  shellPart(gimbal)
  const glass = new T.SphereGeometry(0.14, 32, 10, 0, pi * 2, 0, pi / 2)
  glass.rotateX(pi / 2)
  return { chassis, gimbal, wing: paddle(), glass }
}

function optic() {
  return new T.ShaderMaterial({
    uniforms: { focus: { value: 0 } },
    vertexShader: `
      varying vec3 eye, outward;
      varying vec2 uvLens;
      void main() {
        vec4 p = modelViewMatrix*vec4(position,1.);
        uvLens = position.xy/.14;
        outward = normalMatrix*normal;
        eye = -p.xyz;
        gl_Position = projectionMatrix*p;
      }`,
    fragmentShader: `
      uniform float focus;
      varying vec3 eye, outward;
      varying vec2 uvLens;
      void main() {
        vec3 n=normalize(outward), v=normalize(eye);
        float edge=pow(clamp(1.-dot(n,v),0.,1.),2.);
        vec2 p=uvLens+v.xy*.15;
        float r=length(p);
        float blades=.64+.36*cos(atan(p.y,p.x)*23.+r*7.);
        float iris=exp(-19.*abs(r-.64+focus*.13));
        float pupil=1.-smoothstep(.16,.42+focus*.17,r);
        vec3 color=vec3(.11,.009,.006)+vec3(1.62,.092,.008)*(iris*(.56+.6*blades)+.27);
        color+=vec3(3.35,.61,.038)*pupil*(.91+.45*focus);
        color+=vec3(1.92,.24,.036)*exp(-6.*abs(r-.45));
        vec3 ref=reflect(-v,n);
        float strip=exp(-45.*abs(ref.y-.59))*smoothstep(-.11,.48,-ref.x);
        float shine=pow(max(0.,dot(ref,normalize(vec3(-.41,.56,.67)))),54.);
        color+=vec3(.64,.83,1.)*(strip*.74+shine*2.7+.51*edge);
        gl_FragColor=vec4(color,1.);
      }`,
  })
}

let parts: ReturnType<typeof makeDrone> | undefined

export function drone(parent: T.Object3D) {
  const root = group(parent)
  parts ??= makeDrone()
  const chassis = parts.chassis.clone()
  const gimbal = parts.gimbal.clone()
  gimbal.position.set(0, 0, 0.121)
  const lens = new T.Mesh(parts.glass, optic())
  lens.position.z = 0.271
  lens.scale.z = 0.65
  gimbal.add(lens)
  const left = parts.wing.clone()
  const right = parts.wing.clone()
  left.scale.x = -1
  left.position.set(-0.301, 0.017, -0.046)
  right.position.set(0.301, 0.017, -0.046)
  chassis.add(gimbal, left, right)
  root.add(chassis)
  const eye = halo(gimbal, 0, 0, 0.377, 1.23, 0xff3514, 0.18)
  function animate(time: number, firing: number) {
    const bank = Math.sin(time * 2.7)
    const lift = Math.sin(time * 5.2)
    const aim = 1 - firing
    chassis.rotation.set(0.087 * lift - 0.067 * firing, 0.146 * bank, -0.132 * bank)
    gimbal.rotation.set(
      aim * 0.19 * Math.sin(time * 3.7),
      aim * 0.28 * Math.sin(time * 2.42) - 0.146 * bank,
      0,
    )
    left.rotation.set(-0.19 + 0.23 * lift, -0.24 + 0.11 * bank, 0.08 + 0.16 * lift + 0.26 * firing)
    right.rotation.set(-0.19 - 0.19 * lift, 0.24 + 0.11 * bank, -0.08 + 0.13 * lift - 0.26 * firing)
    lens.material.uniforms.focus.value = firing
    eye.material.opacity = 0.16 + 0.036 * Math.sin(6.7 * time) + firing * 0.43
    eye.scale.setScalar(1.13 + firing * 1.1)
  }
  return { root, animate }
}

function singularity() {
  return new T.ShaderMaterial({
    uniforms: { seconds: { value: 0 }, pulse: { value: 0 } },
    vertexShader: `
    varying vec3 p;
    varying float facing;
    void main() {
      p=position;
      vec4 view=modelViewMatrix*vec4(position,1.);
      facing=abs(dot(normalize(normalMatrix*normal),normalize(-view.xyz)));
      gl_Position=projectionMatrix*view;
    }`,
    fragmentShader: `
    varying vec3 p;
    varying float facing;
    uniform float seconds,pulse;
    void main() {
      vec3 q=p;
      for(int i=1;i<=4;i++) {
        float s=float(i);
        q+=sin(s*4.6*q.yzx+seconds*vec3(.75,-.53,.61)+s)/s*.25;
      }
      float vein=pow(.5+.5*cos(q.x*12.+q.y*8.-q.z*6.+seconds),5.);
      float edge=pow(1.-facing,2.);
      float pit=smoothstep(.934,.996,facing);
      float rim=exp(-abs(facing-.935)*65.);
      vec3 fluid=mix(vec3(.79,.038,.007),vec3(3.7,.45,.027),vein);
      vec3 flame=fluid*(1.-pit)+vec3(5.1,1.6,.18)*(edge+rim);
      gl_FragColor=vec4(flame*(1.+pulse*1.5)+vec3(.022,.002,.001),1.);
    }`,
  })
}

export function conductor(parent: T.Object3D) {
  const root = group(parent)
  const plasma = singularity()
  const heart = new T.Mesh(new T.SphereGeometry(0.99, 48, 32), plasma)
  root.add(heart)
  const cage = group(root),
    band = group(root),
    fragments = group(root)
  hoop(cage, 0, 0, 0, 1.19, 0.093, rubber)
  hoop(cage, 0, 0, 0.074, 1.18, 0.036, red)
  hoop(cage, 0, 0, -0.097, 1.14, 0.041, steel)
  for (let i = 0; i < 13; i++) {
    const section = group(cage).rotateZ((i * 2 * pi) / 13)
    const plate = group(section, 0, 1.29, 0.13 * Math.sin(i * 4))
    plate.rotation.set(0.21 * Math.sin(i * 13), 0.29 * Math.cos(i * 7), 0.2 * Math.sin(i * 2))
    const thickness = 0.31 + 0.14 * Math.sin(i * 5)
    box(plate, 0, 0, 0, 0.49, thickness, 0.54, armor)
    box(plate, 0, 0, 0.279, 0.39, thickness * 0.83, 0.082, rubber)
    box(plate, 0, 0, 0.33, 0.24, thickness * 0.18, 0.04, i % 3 ? red : hot)
    for (const s of [-1, 1]) {
      box(plate, 0.198 * s, 0, 0, 0.056, thickness + 0.04, 0.58, steel)
      cyl(plate, 0.196 * s, 0, 0.31, 0.029, 0.076, rubber, 'z', 6)
    }
    const shard = group(fragments).rotateZ((i * 2 * pi) / 13 + 0.23)
    shard.rotation.x = 0.64 * Math.cos(i * 7)
    box(shard, 0, 1.46, 0, 0.12, 0.3, 0.19, armor).rotateY(i * 2)
    box(shard, 0, 1.331, 0, 0.097, 0.051, 0.176, red)
    box(shard, 0.15, 1.52, 0.15, 0.072, 0.08, 0.113, steel).rotateZ(i * 5)
  }
  hoop(band, 0, 0, 0, 1.13, 0.059, armor)
  hoop(band, 0, 0, 0, 1.054, 0.024, hot)
  for (let i = 0; i < 20; i++) {
    const lug = group(band).rotateZ((pi * i) / 10)
    box(lug, 0, 1.132, 0, 0.24, 0.213, 0.277, i % 3 ? rubber : rust)
    box(lug, 0, 1.132, 0.15, 0.05, 0.13, 0.048, steel)
    box(lug, 0, 1.029, 0.078, 0.15, 0.027, 0.162, red)
  }
  pack(cage)
  pack(band)
  pack(fragments)
  const aura = halo(root, 0, 0, 0, 5.6, 0xff4408, 0.47)
  function animate(time: number, firing: number) {
    plasma.uniforms.seconds.value = time
    plasma.uniforms.pulse.value = firing
    heart.scale.setScalar(0.99 + Math.sin(time * 3.1) * 0.024 + firing * 0.063)
    cage.rotation.set(0.26 * Math.sin(time * 0.69), 0.25 * Math.cos(time * 0.95), time * 0.37)
    band.rotation.set(0.57 + 0.22 * Math.sin(time * 0.73), -0.21, -time * 0.82)
    fragments.rotation.set(0.19, 0.31, -time * 0.27)
    fragments.scale.setScalar(0.98 + Math.sin(time * 2.8) * 0.028 + 0.09 * firing)
    aura.material.opacity = 0.57 + firing * 0.32
  }
  return { root, animate }
}
