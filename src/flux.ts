import * as T from 'three'

// One indexed strip per filament. The extra three strips wrap the cell in world space.
const turns = 7
const steps = 96
const capacity = 12

function strips(geometry: T.BufferGeometry, count: number, divisions: number) {
  const vertices: number[] = []
  const indices: number[] = []
  for (let layer = 0; layer < count; layer++) {
    for (let i = 0; i <= divisions; i++) {
      const n = vertices.length / 3
      const u = i / divisions
      vertices.push(u, -1, layer, u, 1, layer)
      if (i < divisions) indices.push(n, n + 2, n + 1, n + 1, n + 2, n + 3)
    }
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
}

function fieldMesh(scene: T.Scene, geometry: T.BufferGeometry, shader: T.ShaderMaterialParameters) {
  const material = new T.ShaderMaterial({
    ...shader,
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    forceSinglePass: true,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.visible = false
  scene.add(mesh)
  return mesh
}

const ribbonVertex = `
uniform vec3 emitter, target;
uniform float time, power, link;
varying vec3 tint;
varying vec3 profile;
const float tau = 6.2831853;
vec4 hash4(vec2 p) {
  vec4 a = fract((p.x+vec4(0.,1.,0.,1.))*.1031+(p.y+vec4(0.,0.,1.,1.))*.11369);
  a *= a+19.19;
  return fract((a+2.17)*a);
}
// Analytic perpendicular gradient of a smooth random potential.
vec2 curl(vec2 p) {
  vec2 f = fract(p);
  vec2 k = f*f*(3.-2.*f);
  vec4 a = hash4(floor(p));
  vec2 d = 6.*f*(1.-f)*vec2(mix(a.y-a.x,a.w-a.z,k.y),mix(a.z-a.x,a.w-a.y,k.x));
  return vec2(d.y,-d.x);
}
vec2 perpendicular(vec2 v) {
  return vec2(-v.y,v.x)/max(.0001,length(v));
}
void main() {
  float u = position.x, edge = position.y, id = position.z;
  vec3 start = (viewMatrix*vec4(emitter,1.)).xyz;
  vec3 end = (viewMatrix*vec4(target,1.)).xyz;
  vec3 eye;
  float weight, pin;
  if (id < ${turns}.) {
    // Interpolate inverse depth to keep near-camera curls resolved even on a long pulse.
    float nearD = max(.08,-start.z), farD = max(.08,-end.z);
    float depth = 1./mix(1./nearD,1./farD,u);
    vec2 a = start.xy/nearD, b = end.xy/farD;
    vec2 axis = b-a;
    vec2 normal = perpendicular(axis + vec2(.0002,.0001));
    vec2 along = vec2(normal.y,-normal.x);
    float scale = clamp(length(axis)*2.9,.36,1.14);
    float window = max(0.,sin(u*3.14159265));
    float sweep = time * mix(2.2,1.,link);
    float strand = id*2.39996;
    float phase = u*10.4 - sweep*5.7 + strand;
    vec2 roll = curl(vec2(u*3.9-sweep*.95,sweep*.7+id*.027));
    vec2 fine = curl(vec2(u*13.+id,-sweep*2.7));
    float arc = sin(phase+.85*roll.x+.24*fine.y);
    float sheath = id < .5 ? 0. : (.033+.008*id)*mix(1.32,1.,link);
    float spiral = sheath*sqrt(window)*(1.-.52*link);
    vec2 bend = window*(roll*.012+fine*.0035+vec2(.018*sin(5.*u+sweep*2.5),0.));
    float wave = arc*spiral + bend.x;
    float drift = cos(phase)*spiral*.23 + bend.y*.36;
    float hot = pow(max(0.,cos(13.1*u-sweep*8.6+strand)),10.);
    float surge = smoothstep(.3,1.,power)*(1.-link);
    float radius = id < .5 ? .021 : .0075;
    radius *= (.74+.26*window+.36*hot)*(.87+surge*.82);
    vec2 projected = mix(a,b,u) + scale*(normal*(wave+edge*radius)+along*drift);
    eye = vec3(projected*depth,-depth);
    float core = id < .5 ? 1. : 0.;
    float gate = .16+.84*smoothstep(-.8,.53,cos(u*7.7+strand-sweep*3.1)+fine.y*.51);
    float current = mix(gate*(.44+hot*.98),.97+.39*hot,core);
    weight = current*(.68+surge*.73)*power*smoothstep(.02,.13,-end.z);
    weight*=1.-.89*link*step(2.5,id);
    weight *= smoothstep(.0,.032,u)*(1.-smoothstep(.97,1.,u));
    pin = mix(.13,.21,core)+.035*hot;
    tint = mix(vec3(.026,.54,1.42),vec3(.11,1.47,1.17),.5+.5*arc);
    if (id > 3.5) {
      float spark = pow(.5+.5*cos(u*63.-sweep*22.+strand),7.);
      weight *= .12+.36*hot+spark*2.5;
      pin += .15*spark;
    }
    if (id > 5.5) {
      tint = vec3(1.65,.43,.065);
      weight *= .13+.67*hot;
    }
  } else {
    float ring = id - ${turns}.;
    float dir = ring < .5 ? -1. : 1.;
    float a = u*tau + dir*time*2.1 + ring*2.;
    float slope = sin(time*1.25+ring*3.)*.52 + ring*.53;
    vec3 right = vec3(cos(slope),sin(slope),0.);
    vec3 forward = vec3(.38*sin(slope),-.38*cos(slope),.925);
    vec3 p = right*cos(a)+forward*sin(a);
    vec3 tangent = forward*cos(a)-right*sin(a);
    float rad = .565+.026*ring+.018*sin(a*5.+time*4.)+.022*cos(3.*a-ring+time*2.);
    eye = end+mat3(viewMatrix)*p*rad;
    vec3 t = mat3(viewMatrix)*tangent;
    vec2 side = perpendicular(t.xy*(-eye.z)+eye.xy*t.z);
    eye.xy += side*edge*max(.014,-eye.z*.0029);
    float glint = pow(.5+.5*cos(u*tau*2.-time*2.4),22.);
    weight = (.11+.57*glint)*smoothstep(.0,.1,u)*(1.-smoothstep(.54,.91,u));
    weight *= 1.+.42*sin(a*7.+time*2.6);
    pin = .17+.09*glint;
    tint = vec3(.04,1.28,1.42);
  }
  profile = vec3(edge,weight,pin);
  gl_Position = projectionMatrix*vec4(eye,1.);
}`

const ribbonFragment = `
varying vec3 tint;
varying vec3 profile;
void main() {
  float d = abs(profile.x);
  float aa = clamp(fwidth(profile.x)*.65,.018,.38);
  float core = 1.-smoothstep(0.,profile.z+aa,d);
  float haze = max(0.,1.-d);
  vec3 color = tint*(core*3.9+haze*haze*.75)+vec3(.88,.9,1.)*core*core*1.54;
  gl_FragColor = vec4(color*profile.y,1.);
}`

// A burst is one instance containing a pressure front and a fan of ballistic sparks.
const burstVertex = `
attribute vec4 originSize;
attribute vec3 progress;
varying vec2 local;
varying vec4 phase;
varying vec3 spark;
vec3 hash(float p) {
  vec3 a = fract(vec3(p)*vec3(.1031,.11369,.13787));
  a += dot(a,a.yzx+19.19);
  return fract((a.xxy+a.yzz)*a.zyx);
}
void main() {
  vec3 center = (viewMatrix*vec4(originSize.xyz,1.)).xyz;
  float size = min(originSize.w,max(.05,-center.z*.88));
  float age = progress.x, hot = progress.y, seed = progress.z;
  float id = position.z;
  vec2 quad = vec2(position.x*2.-1.,position.y);
  local = quad;
  phase = vec4(age,hot,seed,id);
  spark = vec3(0.);
  if (id < .5) {
    // Move the front a little toward the viewer so it can clear the struck surface.
    center.z += size*.11;
    center.xy += quad * size*(.26+.89*sqrt(age))*step(age,.77);
  } else {
    vec3 roll = hash(id+seed);
    vec3 ran = hash(id*2.31+seed);
    float t = clamp((age-.05*roll.x)/(.43+.58*ran.x),0.,1.);
    float angle = 6.2831853*roll.y;
    float z = 2.*roll.z-1.;
    vec3 dir = vec3(vec2(cos(angle),sin(angle))*sqrt(max(.0,1.-z*z)),z);
    dir *= .43+ran.y*1.1;
    dir.y += .14;
    vec3 fall = vec3(0.,.45*hot+.13,0.);
    vec3 p = dir*(t*(2.-t))-fall*t*t;
    vec3 velocity = mat3(viewMatrix)*(dir*(2.-2.*t)-fall*(2.*t));
    center += mat3(viewMatrix)*p*size;
    vec2 tangent = velocity.xy*(-center.z)+center.xy*velocity.z;
    tangent /= max(.001,length(tangent));
    float width = max((.004+.005*ran.z)*size,-center.z*.00165);
    float trail = size*(.016+.108*ran.z)*(1.-t)+width;
    center.xy += (tangent*trail*quad.x+vec2(-tangent.y,tangent.x)*width*quad.y)*step(t,.999);
    float fade = smoothstep(.0,.04,t)*(1.-smoothstep(.37,1.,t));
    fade *= smoothstep(.04,.44,-center.z);
    vec3 cold = mix(vec3(.1,2.1,3.8),vec3(.32,4.2,2.32),roll.y);
    vec3 fire = mix(vec3(5.2,.37,.018),vec3(6.,2.52,.23),ran.x);
    spark = mix(cold,fire,hot)*fade*(.46+.72*roll.x);
  }
  gl_Position = projectionMatrix*vec4(center,1.);
}`

const burstFragment = `
uniform sampler2D clouds;
varying vec2 local;
varying vec4 phase;
varying vec3 spark;
void main() {
  if (phase.w > .5) {
    float head = max(0.,1.-abs(local.y));
    float taper = smoothstep(-1.,.62,local.x)*(1.-smoothstep(.6,1.,local.x));
    gl_FragColor = vec4(spark*head*head*taper,1.);
    return;
  }
  float d = length(local);
  if (d>=1.) discard;
  float t = phase.x;
  vec2 q = local*(.029+.034*t)+vec2(phase.z*.147,-t*.032);
  vec2 warp = texture2D(clouds,q).rg-.5;
  float f = texture2D(clouds,q*2.43+warp*.016).r;
  float grain = texture2D(clouds,q*6.35+warp*.023).g;
  float smoke = .39*warp.x+.33*f+.28*grain;
  float edge = d + (smoke-.3)*(.18+.21*t);
  float swell = smoothstep(0.,.65,sqrt(t));
  float ring = abs(edge-(.16+.63*swell));
  float band = abs(d-(.21+.68*swell));
  float shock = exp(-band*116.)*(.44+f)*1.76;
  shock += exp(-ring*38.)*(.19+grain*.64);
  float burn = max(0.,1.-t*1.61);
  float cloud = max(0.,1.-max(.0,edge)*1.23);
  float plume = cloud*cloud*burn*(.18+smoke*2.6);
  float flare = exp(-d*5.)*burn*burn*6.;
  float streak = exp(-abs(local.y)*81.)*max(0.,1.-abs(local.x))*burn*burn*1.75;
  float fade = (1.-smoothstep(.07,.77,t))*(1.-smoothstep(.89,1.,d));
  vec3 hue = mix(vec3(.028,1.13,1.69),vec3(2.73,.39,.043),phase.y);
  vec3 glow = hue*(shock*fade+plume+flare+streak);
  glow += mix(vec3(.34,1.,1.),vec3(1.,.74,.34),phase.y)*flare*flare*.29;
  gl_FragColor = vec4(glow,1.);
}`

function cloudTexture() {
  const pixels = new Uint8Array(128 * 128 * 2)
  let seed = 817
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    pixels[i] = seed >>> 24
  }
  const noise = new T.DataTexture(pixels, 128, 128, T.RGFormat)
  noise.magFilter = noise.minFilter = T.LinearFilter
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  noise.needsUpdate = true
  return noise
}

export function createFlux(scene: T.Scene) {
  const ribbons = new T.BufferGeometry()
  strips(ribbons, turns + 3, steps)
  const uniforms = {
    emitter: { value: new T.Vector3() },
    target: { value: new T.Vector3() },
    time: { value: 0 },
    link: { value: 0 },
    power: { value: 0 },
  }
  const field = fieldMesh(scene, ribbons, {
    uniforms,
    vertexShader: ribbonVertex,
    fragmentShader: ribbonFragment,
  })
  const bursts = new T.InstancedBufferGeometry()
  strips(bursts, 57, 1)
  const origin = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(
    T.DynamicDrawUsage,
  )
  const progress = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(
    T.DynamicDrawUsage,
  )
  bursts.setAttribute('originSize', origin)
  bursts.setAttribute('progress', progress)
  bursts.instanceCount = 0
  const waves = fieldMesh(scene, bursts, {
    uniforms: { clouds: { value: cloudTexture() } },
    vertexShader: burstVertex,
    fragmentShader: burstFragment,
  })

  const pool = Array.from({ length: capacity }, () => ({
    center: new T.Vector3(),
    size: 0,
    hot: false,
    life: 0,
    age: 1,
    seed: 0,
  }))
  let cursor = 0
  function shock(p: T.Vector3, size: number, hot: boolean) {
    const event = pool[cursor++ % capacity]
    event.center.copy(p)
    event.size = size
    event.hot = hot
    event.life = (hot ? 0.58 : 0.21) + 0.23 * Math.sqrt(size)
    event.age = 0
    event.seed = (cursor * 17.73) % 97
  }

  function update(
    time: number,
    dt: number,
    from: T.Vector3,
    to: T.Vector3,
    energy: number,
    holding: boolean,
  ) {
    field.visible = holding || energy > 0
    if (field.visible) {
      uniforms.emitter.value.copy(from)
      uniforms.target.value.copy(to)
      uniforms.time.value = time
      uniforms.link.value = holding ? 1 : 0
      uniforms.power.value = holding ? 1 : Math.sqrt(energy)
      ribbons.setDrawRange(0, (turns + (holding ? 1 : 0)) * steps * 6)
    }
    let count = 0
    for (const event of pool) {
      if (event.age >= 1) continue
      const p = event.center
      origin.setXYZW(count, p.x, p.y, p.z, event.size)
      progress.setXYZ(count, event.age, event.hot ? 1 : 0, event.seed)
      event.age += dt / event.life
      count++
    }
    waves.visible = count > 0
    bursts.instanceCount = count
    if (count) {
      origin.needsUpdate = true
      progress.needsUpdate = true
    }
  }
  function reset() {
    field.visible = waves.visible = false
    bursts.instanceCount = 0
    for (const event of pool) event.age = 1
  }
  return { update, shock, reset }
}
