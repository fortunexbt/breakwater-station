import { canvas } from './dom'
import * as T from 'three'
import { pacing } from './pacing'
import { sun } from './vista'
import { identify, budget, type Tier } from './quality'
import { yieldToUI } from './loading'

const vertexShader = `
varying vec2 v;
void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`

// Reuse the bloom pyramid's alpha channels for half-res contact shadows and quarter-res sun shafts.
const blur = `
uniform sampler2D img,depth;
uniform vec2 px,sunUV;
uniform float area,light;
uniform int level,quality;
varying vec2 v;
vec3 tap(vec2 p){
 vec3 c = texture2D(img,clamp(p,.5*px,vec2(area)-.5*px)).rgb;
 return level==0?min(vec3(9.),max(c-0.8,0.)):c;
}
float distanceAt(vec2 uv){
 float z=texture2D(depth,uv).r;
 return .045/(1.-z*(1.-.045/600.));
}
float occlusion(vec2 uv,vec2 p,float d,float r){
 vec2 edge=min(uv,vec2(area)-uv)-px*.5;
 if(any(lessThan(edge,abs(p))))return 0.;
 float a=distanceAt(uv+p),b=distanceAt(uv-p);
 float delta=max(d-a,d-b);
 return smoothstep(.01+r*.05,.03+r*.24,delta)*(1.-smoothstep(.2,.8,delta))*smoothstep(.02,.18,2.*d-a-b);
}
void main(){
 vec2 uv=v*area;
 vec2 p=px*.93;
 vec3 c=(tap(uv+p)+tap(uv-p)+tap(uv+vec2(-p.x,p.y))+tap(uv+vec2(p.x,-p.y)))*.25;
 float a=0.;
 float seed=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 if(level==0){
   float d=distanceAt(uv);
   if(d>.14&&d<26.){
    vec2 k=vec2(px.x/px.y,1.)*area;
    int samples=quality==2?9:quality==1?5:3;
    for(int i=0;i<9;i++){
      if(i>=samples)break;
      float t=float(i)*2.39996+seed*.72;
      float r=(float(i)+1.)*.265/float(samples);
      a+=occlusion(uv,vec2(cos(t),sin(t))*k*min(r/d,.052),d,r);
    }
    a*=.75/float(samples);
   }
 }else if(level==1&&light>0.){
   vec2 path=sunUV-v;
   float len=length(path*vec2(px.y/px.x,1.));
   if(len<1.42){
    int samples=quality==2?28:quality==1?16:8;
    for(int i=0;i<28;i++){
      if(i>=samples)break;
      vec2 z=v+path*(float(i)+seed)*(.832/float(samples));
      vec2 margin=min(z,1.-z);
      float visible=step(.0,min(margin.x,margin.y));
      a+=step(.99998,texture2D(depth,z*area).r)*visible;
    }
    a*=light/float(samples)*exp(-len*2.35)*smoothstep(.112,.22,len);
   }
 }else if(level==2){
   vec2 w=vec2(px.x*3.,0.);
   c=.64*c+.18*(tap(uv-w)+tap(uv+w));
   if(quality==2){
     // Spread only the luminous cores of the lamps and eclipse along the lens axis.
     vec3 streak=vec3(0.);
     for(int i=1;i<=5;i++){
       vec2 offset=w*(float(i)*float(i)*.29+.79);
       streak+=max(tap(uv-offset)-.34,0.)+max(tap(uv+offset)-.34,0.);
     }
     c+=streak*vec3(.055,.058,.068);
   }
 }
 gl_FragColor=vec4(c,a);
}`

const combine = `
varying vec2 v;
uniform sampler2D img,b1,b2,b3,b4,zBuffer,previous;
uniform mat4 reproject,inverseViewProjection,viewProjection;
uniform vec3 eye;
uniform sampler2D damp;
uniform float retention;
uniform int quality;
vec3 low,high;
uniform vec2 px;
uniform float time,trauma,glow,indoors,echo,area;
float luma(vec3 x){return dot(x,vec3(.21,.72,.07));}
vec3 resolve(vec2 uv){
 vec3 m=texture2D(img,uv).rgb;
 vec3 a=texture2D(img,uv+vec2(px.x,0.)).rgb;
 vec3 b=texture2D(img,uv-vec2(px.x,0.)).rgb;
 vec3 c=texture2D(img,uv+vec2(0.,px.y)).rgb;
 vec3 d=texture2D(img,uv-vec2(0.,px.y)).rgb;
 vec3 lo=min(min(a,b),min(c,d)),hi=max(max(a,b),max(c,d));
 float delta=luma(hi-lo)/(.05+luma(hi));
 vec3 mean=.25*(a+b+c+d);
 low=min(m,lo);high=max(m,hi);
 vec3 sharp=m+(m-mean)*.19;
 return mix(clamp(sharp,low,high),mix(m,mean,.21),smoothstep(.4,.86,delta));
}
// A wet film on the deck reflects only geometry that the reflected ray actually reaches.
vec3 film(vec3 color,vec2 coord,float z){
 if(quality==0||z<.93||z>.9983||area<.69)return color;
 vec4 hit=inverseViewProjection*vec4(coord*2.-1.,z*2.-1.,1.);
 vec3 p=hit.xyz/hit.w;
 if(abs(p.y-.015)>.058||eye.y<.3)return color;
 vec4 poolNoise=texture2D(damp,p.xz*.074);
 float breakup=texture2D(damp,p.xz*.319).r;
 float wet=smoothstep(.382,.555,poolNoise.r*.81+breakup*.19);
 if(wet<.04)return color;
 vec3 d=reflect(normalize(p-eye),normalize(vec3((poolNoise.g-.5)*.042,1.,(poolNoise.b-.5)*.053)));
 vec4 origin=viewProjection*vec4(p,1.);
 vec4 stepClip=viewProjection*vec4(d,0.);
 float fresnel=.09+.46*pow(max(0.,1.-d.y),3.);
 vec3 base=color*(1.-wet*.145);
 float last=.02,offset=.17+.66*breakup;
 for(int i=1;i<=23;i++){
   if(quality!=2&&i>13)break;
   float t=(float(i)-.6*offset);
   t=.075+t*t*(quality==2?.037:.116);
   vec4 ray=origin+stepClip*t;
   if(ray.w<.1)break;
   vec2 uv=ray.xy/ray.w*.5+.5;
   vec2 edge=min(uv,1.-uv);
   if(min(edge.x,edge.y)<.003)break;
   float sampleZ=texture2D(zBuffer,uv*area).r;
   float sceneD=.045/(1.-sampleZ*(1.-.045/600.));
   if(sceneD<ray.w-.04){
     if(sampleZ<.3)break;
     float contact=clamp(t-(ray.w-sceneD)/max(.2,stepClip.w),last,t);
     if(quality==2){
       float lo=last,hi=t;
       for(int j=0;j<3;j++){
         float mid=(lo+hi)*.5;
         vec4 trial=origin+stepClip*mid;
         float trialZ=texture2D(zBuffer,(trial.xy/trial.w*.5+.5)*area).r;
         if(.045/(1.-trialZ*(1.-.045/600.))<trial.w)hi=mid;
         else lo=mid;
       }
       contact=hi;
     }
     vec4 refined=origin+stepClip*contact;
     vec2 reflected=refined.xy/refined.w*.5+.5;
     float checkZ=texture2D(zBuffer,reflected*area).r;
     float error=abs(refined.w-.045/(1.-checkZ*(1.-.045/600.)));
     if(checkZ<.3||error>1.3+.16*t)break;
     float weight=wet*fresnel*smoothstep(.0,.075,min(edge.x,edge.y))*(1.-smoothstep(8.,20.,t));
     vec2 xy=reflected*area;
     vec2 blurAxis=px*vec2(.42,.85+min(t*.21,3.8));
     vec3 direct=texture2D(img,xy).rgb*.42+.29*(texture2D(img,xy+blurAxis).rgb+texture2D(img,xy-blurAxis).rgb);
     vec3 light=min(direct,vec3(3.2))+.54*texture2D(b1,reflected*area).rgb;
     return mix(base,light*vec3(.86,.95,1.),weight);
   }
   last=t;
 }
 return base;
}
void main(){
 vec2 q=v-.5,uv=clamp(v*area,px,vec2(area)-px);
 vec4 one=texture2D(b1,uv),two=texture2D(b2,uv);
 float z=texture2D(zBuffer,uv).r;
 vec3 c=film(resolve(uv),v,z)*(1.-one.a);
 vec3 l=one.rgb*.14+two.rgb*.23+texture2D(b3,uv).rgb*.28+texture2D(b4,uv).rgb*.4;
 c+=l*glow+two.a*vec3(.195,.08,.026);
 if(echo>0.){
   vec3 trails=vec3(0.);
   for(int i=1;i<=7;i++){
    float s=float(i)*echo*.019;
    trails+=texture2D(img,uv-q*s*area).rgb;
   }
   vec3 tint=vec3(.08,.72,1.12);
   c=mix(c,(c+trails*.32)*tint,echo*.56);
   c+=echo*tint*dot(q,q)*(.72+.38*sin(v.y*540.+time*44.));
 }
 c*=1.+indoors*.14;
 c*=1.065-.83*dot(q,q);
 // A shallow shoulder keeps highlights warm while separating cool shadows.
 c=clamp((c*(1.71*c+.103))/(c*(1.68*c+.81)+.216),0.,1.);
 c=pow(c,vec3(1./2.2));
 c=c*vec3(1.015,1.008,.985)+vec3(.001,.009,.017);
 c+=vec3(.75,-.12,-.08)*trauma*dot(q,q)*2.6;
 float depth=.045/(1.-z*(1.-.045/600.));
 bool foreground=z<.3;
 float key=foreground?0.:.16+.059*log2(1.+depth);
 vec4 back=reproject*vec4(v*2.-1.,z*2.-1.,1.);
 vec2 at=foreground?v:back.xy*(.5/max(back.w,.00001))+.5;
 vec4 old=texture2D(previous,at);
 float expected=foreground?0.:.16+.059*log2(1.+max(0.,depth*back.w));
 float valid=1.-smoothstep(.005,.021,abs(old.a-expected));
 vec2 border=min(at,1.-at);
 float confidence=retention*valid*step(.001,min(border.x,border.y));
 // Limit old radiance to current local contrast, reducing ghosts behind moving machinery.
 vec3 spread=min(vec3(.25),.008+.39*(high-low)/(.13+high));
 vec3 history=clamp(old.rgb,c-spread,c+spread);
 float motion=length((at-v)/px);
 float blend=foreground?.52:mix(.82,.55,smoothstep(1.,23.,motion));
 blend*=1.-.48*smoothstep(.15,.55,length(c-old.rgb));
 gl_FragColor=vec4(mix(c,history,confidence*blend),key);
}`

const present = `
varying vec2 v;
uniform sampler2D resolved;
uniform vec2 px;
uniform float time;
void main(){
 vec3 c=texture2D(resolved,v).rgb;
 vec2 k=vec2(px.x,0.),j=vec2(0.,px.y);
 vec3 mean=.25*(texture2D(resolved,v+k).rgb+texture2D(resolved,v-k).rgb+
                 texture2D(resolved,v+j).rgb+texture2D(resolved,v-j).rgb);
 c+=clamp((c-mean)*.39,vec3(-.037),vec3(.037));
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy+fract(time)*113.,vec2(.06711056,.00583715))));
 gl_FragColor=vec4(c+(grain-.5)*.009,1.);
}`

function dampMap() {
  const w = 256,
    data = new Uint8Array(w * w * 4)
  let seed = 910
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const map = new Float32Array(w * w)
  const smooth = (x: number) => x * x * (3 - 2 * x)
  for (let n = 4; n <= 256; n *= 2) {
    const grid = Float32Array.from({ length: n * n }, random)
    const weight = (4 / n) ** 0.54 * 0.35
    for (let i = 0; i < map.length; i++) {
      const x = ((i % w) * n) / w,
        y = (Math.floor(i / w) * n) / w
      const a = x | 0,
        b = y | 0,
        c = (a + 1) % n,
        d = (b + 1) % n
      const u = smooth(x - a),
        v = smooth(y - b)
      map[i] +=
        weight *
        ((grid[b * n + a] * (1 - u) + grid[b * n + c] * u) * (1 - v) +
          (grid[d * n + a] * (1 - u) + grid[d * n + c] * u) * v)
    }
  }
  for (let i = 0; i < map.length; i++) {
    data[4 * i] = Math.min(255, map[i] * 255)
    data[4 * i + 1] = Math.min(255, map[(i * 3 + 3129) % map.length] * 255)
    data[4 * i + 2] = Math.min(255, map[(i * 4 + 9334) % map.length] * 255)
    data[4 * i + 3] = 255
  }
  const tex = new T.DataTexture(data, w, w)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = tex.minFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

export function createRenderer() {
  const renderer = new T.WebGLRenderer({
    canvas,
    powerPreference: 'high-performance',
    antialias: false,
    alpha: false,
  })
  const gl = renderer.getContext() as WebGL2RenderingContext
  const hw = identify(gl)
  const pace = pacing(gl)
  const type = hw.hdr ? T.HalfFloatType : T.UnsignedByteType
  renderer.info.autoReset = false
  renderer.autoClear = false
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  const world = new T.WebGLRenderTarget(1, 1, {
    type,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  const bs = Array.from({ length: 4 }, () => new T.WebGLRenderTarget(1, 1, { type, depthBuffer: false }))
  const pass = new T.Scene(),
    flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const area = { value: 1 }
  const quality = { value: 1 }
  const blurParams = {
    quality,
    img: { value: world.texture },
    px: { value: new T.Vector2() },
    level: { value: 0 },
    area,
    depth: { value: world.depthTexture },
    sunUV: { value: new T.Vector2() },
    light: { value: 0 },
  }
  const bmat = new T.ShaderMaterial({
    vertexShader,
    fragmentShader: blur,
    depthTest: false,
    depthWrite: false,
    uniforms: blurParams,
  })
  const history = [
    new T.WebGLRenderTarget(1, 1, { depthBuffer: false }),
    new T.WebGLRenderTarget(1, 1, { depthBuffer: false }),
  ]
  const lastVP = new T.Matrix4(),
    vp = new T.Matrix4(),
    inverse = new T.Matrix4()
  const jitter = [
    [0, -0.167],
    [-0.25, 0.167],
    [0.25, -0.389],
    [-0.375, -0.056],
    [0.125, 0.278],
    [-0.125, -0.278],
    [0.375, 0.056],
    [-0.438, 0.388],
  ]
  let ready = false,
    frame = 0,
    lastTime = -1
  const u = {
    quality,
    damp: { value: dampMap() },
    eye: { value: new T.Vector3() },
    inverseViewProjection: { value: inverse },
    viewProjection: { value: vp },
    previous: { value: history[1].texture },
    zBuffer: { value: world.depthTexture },
    reproject: { value: new T.Matrix4() },
    retention: { value: 0 },
    area,
    echo: { value: 0 },
    img: { value: world.texture },
    b1: { value: bs[0].texture },
    b2: { value: bs[1].texture },
    b3: { value: bs[2].texture },
    b4: { value: bs[3].texture },
    px: { value: new T.Vector2() },
    time: { value: 0 },
    trauma: { value: 0 },
    glow: { value: 0.295 },
    indoors: { value: 0 },
  }
  const cmat = new T.ShaderMaterial({
    vertexShader,
    fragmentShader: combine,
    depthTest: false,
    depthWrite: false,
    uniforms: u,
  })
  const output = { px: u.px, time: u.time, resolved: { value: history[0].texture } }
  const pmat = new T.ShaderMaterial({
    vertexShader,
    fragmentShader: present,
    depthTest: false,
    depthWrite: false,
    uniforms: output,
  })
  const sheet = new T.Mesh(new T.PlaneGeometry(2, 2), bmat)
  pass.add(sheet)
  const clip = new T.Vector3()
  function resize(tier: Tier, automatic: boolean) {
    const { cap, pixels } = budget(hw, tier)
    quality.value = tier === 'max' ? 2 : tier === 'standard' ? 1 : 0
    const r = Math.min(
      cap,
      devicePixelRatio || 1,
      hw.maxTexture / Math.max(1, innerWidth, innerHeight),
      Math.sqrt(pixels / Math.max(1, innerWidth * innerHeight)),
    )
    const w = Math.max(16, 16 * Math.round((innerWidth * r) / 16)),
      h = Math.max(16, 16 * Math.round((innerHeight * r) / 16))
    renderer.setSize(w, h, false)
    world.setSize(w, h)
    for (const image of history) image.setSize(w, h)
    ready = false
    u.px.value.set(1 / w, 1 / h)
    bs.forEach((b, i) => {
      b.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1)))
    })
    pace.configure(automatic)
  }
  function target(out: T.WebGLRenderTarget) {
    out.viewport.set(0, 0, Math.round(out.width * area.value), Math.round(out.height * area.value))
    renderer.setRenderTarget(out)
  }
  function draw(
    scene: T.Scene,
    camera: T.PerspectiveCamera,
    time: number,
    trauma: number,
    indoor: number,
    echo: number,
    dt: number,
    monitor: boolean,
    model?: { scene: T.Scene; camera: T.PerspectiveCamera },
    preview?: T.WebGLRenderTarget,
  ) {
    renderer.info.reset()
    if (scene.userData.shadowChanged) {
      renderer.shadowMap.needsUpdate = true
      scene.userData.shadowChanged = false
    }
    u.eye.value.copy(camera.position)
    area.value = preview ? 1 : pace.begin(dt, monitor) / 16
    camera.updateMatrixWorld()
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    u.reproject.value.multiplyMatrices(lastVP, inverse.copy(vp).invert())
    u.retention.value = !preview && ready && time >= lastTime && time - lastTime < 0.16 ? 1 : 0
    lastVP.copy(vp)
    lastTime = time
    const [jx, jy] = jitter[frame % jitter.length]
    const x = (2 * jx) / (world.width * area.value),
      y = (2 * jy) / (world.height * area.value)
    const ce = camera.projectionMatrix.elements
    ce[8] += x
    ce[9] += y
    target(world)
    renderer.clear()
    renderer.render(scene, camera)
    ce[8] -= x
    ce[9] -= y
    if (model) {
      // Reserve a near depth slice for the instrument. Share the HDR and temporal passes with the scene.
      const e = model.camera.projectionMatrix.elements,
        z = e[10],
        w = e[14]
      e[8] += x
      e[9] += y
      e[10] = 0.24 * z + 0.76
      e[14] = 0.24 * w
      renderer.render(model.scene, model.camera)
      e[8] -= x
      e[9] -= y
      e[10] = z
      e[14] = w
    }
    clip.copy(camera.position).addScaledVector(sun, 60).project(camera)
    blurParams.sunUV.value.set(0.5 + 0.5 * clip.x, 0.5 + 0.5 * clip.y)
    blurParams.light.value =
      clip.z > 1
        ? 0
        : (1 - T.MathUtils.smoothstep(Math.max(Math.abs(clip.x), Math.abs(clip.y)), 0.75, 1.4)) * (1 - indoor)
    let input = world
    sheet.material = bmat
    for (let i = 0; i < bs.length; i++) {
      const out = bs[i]
      blurParams.img.value = input.texture
      blurParams.level.value = i
      blurParams.px.value.set(1 / input.width, 1 / input.height)
      target(out)
      renderer.render(pass, flat)
      input = out
    }
    u.time.value = time
    u.trauma.value = trauma
    u.indoors.value = indoor
    u.echo.value = echo
    const write = history[frame % 2]
    u.previous.value = history[(frame + 1) % 2].texture
    sheet.material = cmat
    renderer.setRenderTarget(write)
    renderer.render(pass, flat)
    output.resolved.value = write.texture
    sheet.material = pmat
    renderer.setRenderTarget(preview ?? null)
    renderer.render(pass, flat)
    if (preview) renderer.setRenderTarget(null)
    frame++
    ready = !preview
    if (!preview) pace.end()
  }
  let reflection: T.WebGLRenderTarget | undefined
  function probe(scene: T.Scene, sky: T.Scene, tier: Tier) {
    if (!hw.hdr) return
    // Keep the environment bake independent of the station and its moving parts.
    const generator = new T.PMREMGenerator(renderer)
    const map = generator.fromScene(sky, 0, 0.1, 600, {
      size: tier === 'max' ? 256 : tier === 'standard' ? 128 : 64,
      position: new T.Vector3(2, 2, -33),
    })
    generator.dispose()
    reflection?.dispose()
    reflection = map
    scene.environment = map.texture
    scene.environmentIntensity = 0.27
  }
  async function settle() {
    const fence = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    gl.flush()
    try {
      // WebGL can only signal a new fence after control returns to the browser.
      for (;;) {
        await yieldToUI()
        if (gl.isContextLost()) throw new Error('Graphics context lost while preparing the station')
        if (!fence) return
        const status = gl.clientWaitSync(fence, 0, 0)
        if (status === gl.TIMEOUT_EXPIRED) continue
        if (status === gl.WAIT_FAILED) {
          gl.flush()
          await yieldToUI()
        }
        return
      }
    } finally {
      if (fence) gl.deleteSync(fence)
    }
  }
  function compile(root: T.Scene, view: T.Camera, surface: T.WebGLRenderTarget | null) {
    // Three chooses a program's output color space from the target at submission time.
    const previous = renderer.getRenderTarget()
    renderer.setRenderTarget(surface)
    try {
      return renderer.compileAsync(root, view)
    } finally {
      renderer.setRenderTarget(previous)
    }
  }
  async function warm(
    scene: T.Scene,
    camera: T.PerspectiveCamera,
    model: { scene: T.Scene; camera: T.PerspectiveCamera },
    report?: (label: string, fraction: number) => void,
  ) {
    function stage(label: string, fraction: number) {
      report?.(label, fraction)
      return yieldToUI()
    }
    await stage('Uploading station textures', 0)
    model.scene.environment = scene.environment
    model.scene.environmentIntensity = 0.15
    // Three's point-light array stays fixed. Skip BRDF work for lights outside the fragment's range.
    const lighting = T.ShaderChunk.lights_fragment_begin.replace(
      'RE_Direct( directLight',
      'if (directLight.visible) RE_Direct( directLight',
    )
    const materials = new Set<T.Material>()
    const textures = new Set<T.Texture>([u.damp.value])
    function collect(value: unknown) {
      if (value instanceof T.Texture && !value.isRenderTargetTexture && !(value instanceof T.DepthTexture))
        textures.add(value)
    }
    for (const root of [scene, model.scene]) {
      root.traverse((object) => {
        if (
          !(
            object instanceof T.Mesh ||
            object instanceof T.Sprite ||
            object instanceof T.Points ||
            object instanceof T.Line
          )
        )
          return
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          if (materials.has(material)) continue
          materials.add(material)
          if (root === scene && material instanceof T.MeshStandardMaterial) {
            material.onBeforeCompile = (shader) => {
              shader.fragmentShader = shader.fragmentShader.replace(
                '#include <lights_fragment_begin>',
                lighting,
              )
            }
          }
          for (const value of Object.values(material)) collect(value)
          if (material instanceof T.ShaderMaterial) {
            for (const uniform of Object.values(material.uniforms)) collect(uniform.value)
          }
        }
      })
    }
    // Use only the selected preset's decoded images. Give large maps their own upload slice.
    const limit = hw.mobile || quality.value === 0 ? 512 ** 2 : 1024 ** 2
    let pixels = 0,
      uploaded = 0
    for (const texture of textures) {
      const size = Math.max(256 ** 2, texture.width * texture.height)
      if (pixels && pixels + size > limit) {
        await stage('Uploading station textures', (0.34 * uploaded) / textures.size)
        pixels = 0
      }
      renderer.initTexture(texture)
      pixels += size
      uploaded++
    }
    const spawn = camera.clone(false)
    const scout = camera.clone(false)
    scout.rotation.set(0, 0, 0)
    const tool = { scene: model.scene, camera: model.camera.clone(false) }
    const preview = new T.WebGLRenderTarget(16, 16, { depthBuffer: false })
    try {
      await stage('Preparing lighting', 0.36)
      await compile(scene, spawn, world)
      await stage('Preparing the inductor', 0.5)
      await compile(tool.scene, tool.camera, world)
      await stage('Focusing optics', 0.55)
      for (const buffer of history) {
        renderer.initRenderTarget(buffer)
        await yieldToUI()
      }
      for (const buffer of bs) renderer.initRenderTarget(buffer)
      for (const [material, target] of [
        [bmat, bs[0]],
        [cmat, history[0]],
        [pmat, preview],
        [pmat, null],
      ] as const) {
        sheet.material = material
        await compile(pass, flat, target)
        await yieldToUI()
      }
      renderer.shadowMap.needsUpdate = true
      for (const [label, z, progress] of [
        ['Lighting the turbine hall', -7, 0.64],
        ['Lighting the north span', -29, 0.72],
        ['Lighting the array', -56, 0.8],
        ['Lighting the landing deck', null, 0.88],
      ] as const) {
        await stage(label, progress)
        if (z !== null) scout.position.set(0, 1.65, z)
        draw(scene, z === null ? spawn : scout, 0, 0, z === -7 ? 1 : 0, 0, 0, false, tool, preview)
      }
      await stage('Finishing graphics', 0.96)
      await settle()
    } finally {
      renderer.setRenderTarget(null)
      preview.dispose()
      ready = false
      lastTime = -1
      frame = 0
      lastVP.identity()
      u.retention.value = 0
    }
    report?.('Station ready', 1)
  }
  return {
    hw,
    draw,
    resize,
    probe,
    warm,
    settle,
    gpu: pace.gpu,
    gpuMean: pace.average,
    resolution: () => [world.viewport.z, world.viewport.w],
    calls: () => renderer.info.render.calls,
  }
}
