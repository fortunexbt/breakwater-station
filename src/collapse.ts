import * as T from 'three'
import { V, batch, group, pi, type Vec } from './art'

const sea = -5
const gravity = 9.81

// One pool for all the rigs. Each impact uploads its initial conditions only once.
function plume(scene: T.Scene) {
  const capacity = 6144
  const attr = (n: number) =>
    new T.BufferAttribute(new Float32Array(n * capacity), n).setUsage(T.DynamicDrawUsage)
  const origin = attr(3),
    velocity = attr(3),
    data = attr(4)
  const geom = new T.BufferGeometry()
  geom.setAttribute('position', origin)
  geom.setAttribute('velocity', velocity)
  geom.setAttribute('life', data)
  const clock = { value: 0 },
    pixels = { value: 800 }
  const mat = new T.ShaderMaterial({
    uniforms: { clock, pixels },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec3 velocity;
      attribute vec4 life;
      uniform float clock,pixels;
      varying vec4 tint;
      varying float seed;
      void main(){
        float t=clock-life.x;
        gl_Position=vec4(2.,2.,2.,1.);
        gl_PointSize=1.;
        if(t<0. || t>=life.y) return;
        float u=t/life.y;
        float kind=life.w;
        float size=life.z;
        seed=fract(position.x*.653+velocity.y*6.341+life.x*7.7);
        vec3 p=position+velocity*t;
        if(kind<.5){
          p.x-=.21*t*t;
          p.y+=.08*t*t;
          size*=.4+u*1.6;
          vec3 ash=mix(vec3(.026,.034,.044),vec3(.29,.194,.137),seed);
          tint=vec4(mix(ash,vec3(3.9,.55,.031),exp(-t*5.)),.75*(1.-u));
        }else if(kind<1.5){
          size*=.55+sin(3.14159*u)*.8;
          tint=vec4(mix(vec3(8.,3.2,.53),vec3(2.4,.11,.015),u),1.-u*u);
        }else if(kind<2.5){
          p.y-=4.905*t*t;
          size*=1.-u*.75;
          tint=vec4(7.,1.4,.2,1.-u*u);
        }else if(kind<3.5){
          p.y-=4.905*t*t;
          size*=.73+u*.88;
          tint=vec4(mix(vec3(.47,.81,.95),vec3(1.7,1.31,1.02),seed),.82*(1.-u*u));
        }else{
          p.xz=position.xz+velocity.xz*sqrt(t+.02);
          p.y=-4.83+.18*sin(seed*22.+t*4.);
          size*=.7+u*1.6;
          tint=vec4(.68,.89,1.,.51*(1.-u));
        }
        if(p.y< -5.38)return;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(size*pixels*projectionMatrix[1][1]*.5/max(.1,-eye.z),1.,380.);
      }`,
    fragmentShader: `
      varying vec4 tint;
      varying float seed;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float r=dot(p,p);
        float turbulence=sin(p.x*11.+seed*25.)*sin(p.y*9.+seed*19.)*.11;
        float mask=1.-smoothstep(.05,1.,r+turbulence);
        gl_FragColor=vec4(tint.rgb*(.98-.17*p.y),mask*tint.a);
      }`,
  })
  const cloud = new T.Points(geom, mat)
  cloud.frustumCulled = false
  cloud.visible = false
  cloud.renderOrder = 2
  scene.add(cloud)
  let cursor = 0,
    count = 0,
    end = 0,
    dirty = false
  const rand = Math.random
  function emit(p: Vec, kind: number, n: number, force: number) {
    for (let i = 0; i < n; i++) {
      const a = rand() * 2 * pi,
        dx = Math.sin(a),
        dz = Math.cos(a)
      let spread = 0,
        speed = 0,
        up = 0,
        width = 0,
        life = 0,
        delay = 0
      if (kind === 0) {
        spread = rand() * 1.8
        speed = 0.15 + rand() * 0.65
        up = 1.28 + rand() * 1.5
        width = 2.2 + rand() * 3.5
        life = 4 + rand() * 4
        delay = rand() * 0.94
      } else if (kind === 1) {
        spread = rand() * 1.57
        speed = 1 + rand() * 3
        up = 1 + rand() * 6
        width = 1.8 + rand() * 3.1
        life = 0.3 + rand() * 0.57
        delay = rand() * 0.37
      } else if (kind === 2) {
        speed = 2 + rand() * 12
        up = rand() * 14 - 3
        width = 0.063 + rand() * 0.171
        life = 0.51 + rand() * 1.8
        delay = rand() * 0.23
      } else if (kind === 3) {
        spread = force * (0.31 + rand() * 1.56)
        speed = force * (1 + rand() * 5)
        up = (3 + rand() * 10) * force
        width = force * (i % 3 === 0 ? 0.12 + rand() * 0.24 : 0.65 + rand() * 1.44)
        life = (2 * up) / gravity + 0.27
        delay = rand() * 0.35
      } else {
        spread = force * 2
        speed = force * (4 + rand() * 2)
        width = force * (1 + rand() * 1.54)
        life = 3.1 + rand() * 2
        delay = rand() * 0.21
      }
      origin.setXYZ(cursor, p.x + dx * spread, p.y, p.z + dz * spread)
      velocity.setXYZ(cursor, dx * speed - (kind === 0 ? 1.12 : 0), up, dz * speed)
      data.setXYZW(cursor, clock.value + delay, life, width, kind)
      end = Math.max(end, clock.value + delay + life)
      cursor = (cursor + 1) % capacity
      count = Math.min(capacity, count + 1)
    }
    dirty = true
  }
  return {
    fire(p: Vec) {
      emit(p, 0, 32, 1)
      emit(p, 1, 24, 1)
      emit(p, 2, 86, 1)
    },
    splash(p: Vec, scale: number) {
      emit(p, 3, Math.round(84 * scale), scale)
      emit(p, 4, Math.round(54 * scale), scale)
    },
    update(dt: number) {
      clock.value += dt
      cloud.visible = clock.value < end
      if (!cloud.visible) {
        count = cursor = 0
        return
      }
      pixels.value = innerHeight
      if (!dirty) return
      geom.setDrawRange(0, count)
      origin.needsUpdate = velocity.needsUpdate = data.needsUpdate = true
      dirty = false
    },
    reset() {
      count = cursor = end = clock.value = 0
      cloud.visible = false
    },
  }
}

function partition(source: T.Group, index: number) {
  const x = index % 2 ? 34 : -32,
    z = -18 - 17 * index
  const sign = Math.sign(x)
  const intact = new T.Group()
  intact.add(...source.children)
  source.add(intact)
  source.updateWorldMatrix(true, true)
  const pieces = group(source)
  function body(center: Vec, delay: number, v: Vec, spin: Vec, impact: number, hinge?: Vec) {
    const node = group(pieces, center.x, center.y, center.z)
    const omega = spin.length()
    const axis = spin.normalize()
    return { node, center, delay, v, axis, omega, impact, hinge, wet: false }
  }
  const support = [-1, 1].map((s) =>
    body(
      V(x + s * 3, -2, z),
      s === sign ? 0 : 0.19,
      V(s * 2.35, 0.35, s * 0.57),
      V(0.23, s * 0.28, -s * 0.85),
      0.62,
    ),
  )
  const deck = body(V(x, 1.55, z), 0.22, V(-sign * 0.89, 0.41, -0.46), V(0.21, 0.143, -0.6 * sign), 1.18)
  const stringers = [0, 1, 6, 7].map((j) => {
    const outward = j < 4 ? -1 : 1
    return body(
      V(x, 1.71, z - 4.7 + 1.3 * j),
      0.09 + 0.042 * j,
      V(sign * (j % 2 ? 1.9 : -2.6), 1.2 + j * 0.44, outward * (2.6 + j * 0.31)),
      V(0.47 * j, outward * 0.65, j % 2 ? 0.98 : -0.82),
      0.49,
    )
  })
  const drums = [0, 1, 2].map((j) =>
    body(
      V(x + 2.8, 2.76 + j * 2, z + 2),
      0.067 * j,
      V(2 + j * 1.1, 1.57 + j, 3 - j * 2.64),
      V(1.5 - j * 0.6, -0.67, -1.37 - j * 0.32),
      0.58,
    ),
  )
  const crane = index === 1 || index === 2
  const angle = index === 1 ? -0.3 : -0.41
  const transform = (xx: number, y: number) => V(x + xx * Math.cos(angle), y, z - xx * Math.sin(angle))
  const upper = crane
    ? body(transform(5.1, 9.78), 0.17, V(1.25, 0, 0.2), V(0.23, 0.05, -0.91), 1.19, transform(0, 5))
    : body(
        V(x, index === 0 ? 11 : 4.5, z),
        0.19,
        V(-sign * 0.55, 0, 0.14),
        V(0.29, -0.13, sign * 0.91),
        1.04,
        V(x, 1.48, z),
      )
  const hook = body(transform(11.9, 9.25), 0.025, V(2.56, -0.63, 1.57), V(0.44, 0.07, -0.24), 0.4)
  const counterweight = body(transform(-2.5, 5), 0.09, V(-3.68, 1.3, -1.84), V(0.83, 0.71, 1.08), 0.71)
  const bodies = [deck, upper, hook, counterweight, ...drums, ...stringers, ...support]
  const leaves: T.Object3D[] = []
  intact.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Sprite) leaves.push(o)
  })
  // Classify in the crane's own frame, then preserve world transforms at the new pivots.
  for (const item of leaves) {
    const p = item.position
    let part = deck
    if (crane && item.parent !== intact) {
      if (p.x > 11.8) part = hook
      else if (p.x < -2 && p.y < 6) part = counterweight
      else if (p.y > 6 || p.x > 3) part = upper
    } else if (p.y < 0) part = support[p.x < x || (p.x === x && p.z < z) ? 0 : 1]
    else if (Math.abs(p.x - x - 2.8) < 0.01 && Math.abs(p.z - z - 2) < 0.01)
      part = drums[Math.round((p.y - 2.76) / 2)]
    else if (p.y === 1.71) part = stringers.find((section) => Math.abs(section.center.z - p.z) < 0.05) ?? deck
    else if (!crane && Math.abs(p.x - x) < 2.1 && Math.abs(p.z - z) < 2.1 && p.y > 1.8) part = upper
    const copy = item.clone()
    item.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale)
    part.node.attach(copy)
  }
  const active = bodies.filter((part) => part.node.children.length > 0)
  for (const part of active) batch(part.node)
  batch(intact)
  pieces.visible = false
  source.traverse((o) => {
    o.castShadow = false
  })
  source.updateWorldMatrix(true, true)
  const hitMeshes = intact.children.filter((item) => item instanceof T.Mesh)
  const bounds = new T.Box3()
  for (const mesh of hitMeshes) bounds.expandByObject(mesh)
  return {
    index,
    active,
    intact,
    pieces,
    hitMeshes,
    bounds,
    age: -1,
    origin: V(x + 2.8, 4.63, z + 2),
    base: V(x, 1.03, z),
  }
}

export function createCollapse(scene: T.Scene, rigs: T.Group[]) {
  const structures = rigs.map(partition)
  const fx = plume(scene)
  const cast = new T.Raycaster()
  function ray(beam: T.Ray, limit: number) {
    cast.ray.copy(beam)
    cast.far = limit
    let best: { index: number; distance: number } | undefined
    for (const rig of structures) {
      if (rig.age >= 0 || !beam.intersectsBox(rig.bounds)) continue
      const hit = cast.intersectObjects(rig.hitMeshes, false)[0]
      if (hit && hit.point.y > sea) {
        cast.far = hit.distance
        best = { index: rig.index, distance: hit.distance }
      }
    }
    return best
  }
  function breakRig(index: number) {
    const rig = structures[index]
    if (!rig || rig.age >= 0) return
    rig.age = 0
    rig.intact.visible = false
    rig.pieces.visible = true
    fx.fire(rig.origin)
  }
  const pos = V(),
    velocity = V(),
    arm = V(),
    tangent = V()
  function update(_time: number, dt: number) {
    for (const rig of structures) {
      if (rig.age < 0 || !rig.pieces.visible) continue
      if (rig.age < 0.33 && rig.age + dt >= 0.33) fx.fire(rig.base)
      rig.age += dt
      for (const part of rig.active) {
        const { node, axis, omega, center, hinge } = part
        let t = rig.age - part.delay
        if (t <= 0 || !node.visible) continue
        pos.copy(center)
        velocity.copy(part.v)
        let angle = 0
        if (hinge) {
          // The pin holds briefly, then fails. Preserve tangential velocity at release.
          const hold = 0.79,
            elapsed = Math.min(hold, t)
          angle = (0.5 * omega * elapsed * elapsed) / hold
          arm.subVectors(center, hinge).applyAxisAngle(axis, angle)
          pos.copy(hinge).add(arm)
          pos.y -= 1.68 * elapsed * elapsed
          tangent.crossVectors(axis, arm).multiplyScalar(omega)
          velocity.add(tangent)
          velocity.y -= 3.36 * elapsed
          t -= elapsed
        }
        const contact = (velocity.y + Math.sqrt(velocity.y ** 2 + 2 * gravity * (pos.y - sea))) / gravity
        const fall = Math.min(contact, t)
        pos.addScaledVector(velocity, fall)
        pos.y -= 0.5 * gravity * fall * fall
        angle += omega * fall
        if (t >= contact) {
          if (!part.wet) {
            fx.splash(pos, part.impact)
            part.wet = true
          }
          // Exponential drag damps impact speed and spin; flooded steel keeps sinking.
          const submerged = t - contact
          const drag = (1 - Math.exp(-2.2 * submerged)) / 2.2
          velocity.y -= gravity * fall
          pos.addScaledVector(velocity, drag)
          pos.y -= 2.17 * (submerged - drag)
          angle += omega * drag
        }
        node.position.copy(pos)
        node.quaternion.setFromAxisAngle(axis, angle)
        if (pos.y < sea - (hinge ? 14 : 7)) node.visible = false
      }
      if (rig.age > 11) rig.pieces.visible = false
    }
    fx.update(dt)
  }
  function reset(down: boolean[]) {
    for (const rig of structures) {
      rig.age = down[rig.index] ? 12 : -1
      rig.intact.visible = !down[rig.index]
      rig.pieces.visible = false
      for (const part of rig.active) {
        part.node.position.copy(part.center)
        part.node.quaternion.identity()
        part.node.visible = true
        part.wet = false
      }
    }
    fx.reset()
  }
  return { update, breakRig, reset, ray }
}
