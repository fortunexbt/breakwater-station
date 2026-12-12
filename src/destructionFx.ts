import * as T from 'three'
import { sun } from './vista'

type Kind = 'concrete' | 'metal' | 'glass'

// Periodic density and its two slope components, sampled at different scales as a puff rolls.
function powderMap() {
  const size = 128
  const field = new Float32Array(size * size)
  const pixels = new Uint8Array(size * size * 4)
  const smooth = (x: number) => x * x * (3 - 2 * x)
  const byte = (x: number) => Math.round(T.MathUtils.clamp(128 + x, 0, 255))
  for (let cells = 4, amp = 1; cells <= 64; cells *= 2, amp *= 0.57) {
    const grid = Float32Array.from({ length: cells * cells }, () => Math.random() - 0.5)
    for (let y = 0; y < size; y++) {
      const row = (y * cells) / size
      const a = Math.floor(row) * cells
      const b = (a + cells) % grid.length
      const v = smooth(row % 1)
      for (let x = 0; x < size; x++) {
        const col = (x * cells) / size
        const i = Math.floor(col)
        const j = (i + 1) % cells
        const u = smooth(col % 1)
        const lo = grid[a + i] * (1 - u) + grid[a + j] * u
        const hi = grid[b + i] * (1 - u) + grid[b + j] * u
        field[y * size + x] += (lo + (hi - lo) * v) * amp
      }
    }
  }
  for (let i = 0; i < field.length; i++) {
    const x = i % size
    const base = i - x
    const dx = field[base + ((x + 1) % size)] - field[base + ((x + size - 1) % size)]
    const dy = field[(i + size) % field.length] - field[(i - size + field.length) % field.length]
    pixels[i * 4] = byte(field[i] * 178)
    pixels[i * 4 + 1] = byte(dx * 470)
    pixels[i * 4 + 2] = byte(dy * 470)
    pixels[i * 4 + 3] = 255
  }
  const map = new T.DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

const launch = /* glsl */ `
  uniform float clock;
  uniform vec3 sun;
  attribute vec4 originTime, impulseLife, params;
  void main() {
    float age = clock-originTime.w;
    if (age<0. || age>=impulseLife.w) {
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    float progress=age/impulseLife.w;
    vec3 origin=originTime.xyz;
    vec3 velocity=impulseLife.xyz;
    float size=params.x;
    float seed=params.y;
    float kind=params.z;
    float mode=params.w;
`

const dustVertex = /* glsl */ `
  varying vec2 corner;
  varying vec4 roll;
  varying vec3 light;
  varying vec3 tint;
  ${launch}
    float low = step(.5,mode);
    float drag = mix(2.94,2.1,low);
    float flight = (1.-exp(-drag*age))/drag;
    vec3 p = origin + velocity*flight;
    float rotation = seed*6.283185 + age*(.8+seed);
    p.xz += vec2(-.26,.092)*age + vec2(cos(rotation),sin(rotation))*.16*age;
    p.y += age*mix(.24-.18*seed,.038,low)-.108*age*age*(1.-low);
    p.y = max(min(origin.y,.025),p.y);
    float radius = size*(.22+.62*(1.-exp(-4.3*age))+.62*progress);
    vec4 eye = viewMatrix*vec4(p,1.);
    float nearFade = smoothstep(.16+radius*.16,.82+radius*.71,-eye.z);
    if (nearFade<=.001) {
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    float fade = smoothstep(0.,.052,age)*(1.-smoothstep(.15,1.,progress));
    float opacity = kind<.5 ? .47 : (kind<1.5 ? .34 : .22);
    corner = position.xy*2.;
    eye.xy += corner*radius*vec2(1.,mix(1.,.51,low));
    roll = vec4(rotation,seed,progress,opacity*nearFade*fade);
    light = mat3(viewMatrix)*sun;
    tint = kind<.5 ? vec3(.38,.31,.245) : (kind<1.5 ? vec3(.119,.135,.15) : vec3(.28,.44,.49));
    tint += vec3(1.,.34,.075)*exp(-9.*age)*(kind==1. ? 2.8 : .24);
    gl_Position=projectionMatrix*eye;
  }
`

const dustFragment = /* glsl */ `
  uniform sampler2D powder;
  varying vec2 corner;
  varying vec4 roll;
  varying vec3 light;
  varying vec3 tint;
  void main() {
    float radial = dot(corner,corner);
    if(radial>1.) discard;
    vec2 spin = vec2(cos(roll.x),sin(roll.x));
    mat2 turn = mat2(spin.x,spin.y,-spin.y,spin.x);
    vec2 p = turn*corner*.288 + vec2(roll.y,roll.z*.23);
    vec3 billow = texture2D(powder,p).rgb-.5;
    vec3 grit = texture2D(powder,p*3.47+billow.yz*.097+roll.z*vec2(.17,-.48)).rgb-.5;
    float depth = 1.-radial+billow.r*.93+grit.r*.46;
    float density = smoothstep(.05,.94,depth)*smoothstep(.0,.32,1.-radial);
    vec3 normal = normalize(vec3(corner-(billow.yz+.43*grit.yz)*turn,sqrt(max(.05,depth))));
    float key = max(dot(normal,light),0.);
    float scatter = .74*pow(max(0.,-light.z),3.)*(.44+radial);
    vec3 color = tint*(vec3(.39,.5,.61) + vec3(1.28,.97,.65)*(key+scatter));
    color += vec3(.096,.081,.066)*(1.-density);
    gl_FragColor = vec4(color,roll.w*density*(.67+.55*grit.x));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const chipVertex = /* glsl */ `
  varying vec4 tone;
  ${launch}
    // Analytic flight with one damped deck bounce. The streak follows the new velocity.
    float initial = max(.0,origin.y);
    float hit = (velocity.y+sqrt(velocity.y*velocity.y+19.62*initial))/9.81;
    float first = min(hit,age);
    float settling = 1.;
    vec3 p = origin+velocity*first;
    p.y -= 4.905*first*first;
    velocity.y -= 9.81*first;
    if (age>hit) {
      float after = age-hit;
      velocity *= vec3(.54,-.34,.54);
      float rebound = 2.*velocity.y/9.81;
      settling = 1.-smoothstep(rebound,rebound+.17,after);
      after = min(after,rebound);
      p += after*velocity;
      p.y -= 4.905*after*after;
      velocity.y -= 9.81*after;
    }
    float angle = seed*43. + age*(6.+seed*21.);
    vec2 spin = vec2(cos(angle),sin(angle));
    mat2 turn = mat2(spin.x,spin.y,-spin.y,spin.x);
    vec3 n = normal;
    vec3 chip = position*size*vec3(.66,1.39,.35);
    vec3 color;
    float opacity = settling*(1.-smoothstep(.61,1.,progress));
    if(mode>.5) {
      float heat = 1.-smoothstep(.02,.91,progress);
      vec3 along = normalize(velocity+vec3(.001));
      vec3 side = normalize(cross(along,vec3(.01,1.,.01)));
      chip = (side*position.x+cross(side,along)*position.z)*size;
      chip += along*(position.y-1.)*min(.21,length(velocity)*.016);
      color = mix(vec3(1.21,.096,.008),vec3(8.7,2.46,.31),heat);
      color *= .66+.34*position.y;
    } else {
      chip.xy=turn*chip.xy;
      chip.yz=turn*chip.yz;
      n.xy=turn*n.xy;
      n.yz=turn*n.yz;
      vec3 view = normalize(cameraPosition-p);
      float key = max(dot(n,sun),0.);
      float glint = pow(max(dot(reflect(-sun,n),view),0.),18.);
      vec3 base = kind<.5 ? vec3(.32,.276,.23) : (kind<1.5 ? vec3(.066,.084,.093) : vec3(.26,.64,.76));
      color = base*(vec3(.24,.31,.38)+vec3(1.4,.86,.54)*key)*(.73+.52*seed);
      color += vec3(1.,.86,.66)*glint*(kind<.5 ? .18 : 5.);
      if(kind>1.5) opacity *= .56+.44*key;
    }
    vec4 eye = viewMatrix*vec4(p+chip,1.);
    tone = vec4(color,opacity*smoothstep(.15,.55,-eye.z));
    gl_Position = projectionMatrix*eye;
  }
`

const chipFragment = /* glsl */ `
  varying vec4 tone;
  void main() {
    gl_FragColor = tone;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function createRubbleFX(scene: T.Scene) {
  const clock = { value: 0 }
  const uniforms = { clock, sun: { value: sun }, powder: { value: powderMap() } }

  function pool(
    name: string,
    count: number,
    shape: T.BufferGeometry,
    vertexShader: string,
    fragmentShader: string,
  ) {
    const geometry = new T.InstancedBufferGeometry()
    geometry.setIndex(shape.index)
    for (const [key, attr] of Object.entries(shape.attributes)) geometry.setAttribute(key, attr)
    geometry.instanceCount = count
    function stream(name: string) {
      const attr = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage)
      geometry.setAttribute(name, attr)
      return attr
    }
    const start = stream('originTime')
    const impulse = stream('impulseLife')
    const params = stream('params')
    const material = new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
    })
    const mesh = new T.Mesh(geometry, material)
    mesh.name = name
    mesh.visible = false
    mesh.frustumCulled = false
    mesh.renderOrder = name === 'Powder' ? 30 : 31
    scene.add(mesh)
    let next = 0
    let until = 0
    return {
      add(
        x: number,
        y: number,
        z: number,
        delay: number,
        vx: number,
        vy: number,
        vz: number,
        life: number,
        size: number,
        kind: number,
        mode: number,
      ) {
        const time = clock.value + delay
        start.setXYZW(next, x, y, z, time)
        impulse.setXYZW(next, vx, vy, vz, life)
        params.setXYZW(next, size, Math.random(), kind, mode)
        until = Math.max(until, time + life)
        next = (next + 1) % count
      },
      flush() {
        start.needsUpdate = impulse.needsUpdate = params.needsUpdate = true
        mesh.visible = true
      },
      update() {
        mesh.visible = clock.value < until
      },
      reset() {
        until = next = 0
        impulse.array.fill(0)
        impulse.needsUpdate = true
        mesh.visible = false
      },
    }
  }

  const dust = pool('Powder', 168, new T.PlaneGeometry(1, 1), dustVertex, dustFragment)
  const chips = pool('Splinters', 768, new T.OctahedronGeometry(1), chipVertex, chipFragment)

  function burst(pos: T.Vector3, radius: number, kind: Kind) {
    const rand = Math.random
    const scale = T.MathUtils.clamp(radius, 0.34, 2.8)
    const type = kind === 'concrete' ? 0 : kind === 'metal' ? 1 : 2
    const clouds = Math.ceil((type === 0 ? 16 : type === 1 ? 7 : 4) * Math.sqrt(scale))
    const splinters = Math.ceil((type === 0 ? 50 : type === 1 ? 72 : 40) * Math.sqrt(scale))
    const phase = rand() * 6.283185
    for (let i = 0; i < clouds; i++) {
      const angle = phase + 2.399963 * i
      const x = Math.cos(angle)
      const z = Math.sin(angle)
      const low = i % 3 === 0
      const distance = rand() * scale * 0.43
      const speed = scale * (low ? 3.3 + rand() * 1.8 : 0.5 + rand() * 2.7)
      const rise = low ? 0.18 + rand() * 0.26 : rand() * 2.26 - 0.47
      const y = low ? 0.09 : Math.max(0.06, pos.y + (rand() - 0.46) * 0.69 * scale)
      const fall = low ? Math.sqrt(Math.max(0, pos.y - 0.68 * scale) / 4.905) : 0
      const extent = (0.42 + rand() * 0.55) * scale * (type === 0 ? 1 : 0.68)
      const life = type === 0 ? 2.1 + rand() * 1.79 : 1.15 + rand() * 1.61
      dust.add(
        pos.x + x * distance,
        y,
        pos.z + z * distance,
        fall + rand() * 0.12,
        x * speed,
        rise,
        z * speed,
        life,
        extent,
        type,
        low ? 1 : 0,
      )
    }
    for (let i = 0; i < splinters; i++) {
      const a = phase + rand() * 6.283185
      const spark = type === 1 && rand() < 0.73
      const speed = (spark ? 4.8 + rand() * 7.1 : 0.67 + rand() * 4.4) * Math.sqrt(scale)
      const offset = scale * 0.47 * rand()
      const x = Math.cos(a)
      const z = Math.sin(a)
      const y = Math.max(0.052, pos.y + (rand() - 0.43) * scale)
      const size = spark ? 0.009 + 0.007 * rand() : 0.013 + 0.039 * rand() * rand()
      const life = spark ? 0.27 + rand() * 0.78 : 0.56 + rand() * 1.31
      const vy = (rand() - 0.22) * 6.6
      const delay = rand() * 0.065
      chips.add(
        pos.x + x * offset,
        y,
        pos.z + z * offset,
        delay,
        speed * x,
        vy,
        speed * z,
        life,
        size,
        type,
        spark ? 1 : 0,
      )
      // Shed fine powder along the initial parabolic flight of a few faster chips.
      if (type === 0 && i < 8 && speed > 2.3) {
        for (let j = 1; j <= 4; j++) {
          const age = j * 0.064
          const height = y + age * (vy - 4.905 * age)
          if (height < 0.025) break
          const reach = offset + speed * age
          dust.add(
            pos.x + reach * x,
            height,
            pos.z + reach * z,
            delay + age,
            0.19 * speed * x,
            0.13 * (vy - 9.81 * age),
            0.19 * speed * z,
            0.64 + rand() * 0.68,
            scale * (0.255 - j * 0.029),
            type,
            0,
          )
        }
      }
    }
    dust.flush()
    chips.flush()
  }
  return {
    burst,
    update(dt: number) {
      clock.value += Math.max(0, dt)
      dust.update()
      chips.update()
    },
    reset() {
      clock.value = 0
      dust.reset()
      chips.reset()
    },
  }
}
