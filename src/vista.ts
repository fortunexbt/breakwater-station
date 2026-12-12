import * as THREE from 'three'
import type { Tier } from './quality'

export const sun = new THREE.Vector3(0.592, 0.345, -1).normalize()
const tau = Math.PI * 2

const tiers = {
  lite: { detail: 0, wind: 256, columns: 96, rows: 120, coast: 0.56, spray: 1060, debris: 190 },
  standard: { detail: 1, wind: 512, columns: 184, rows: 212, coast: 1, spray: 2900, debris: 510 },
  max: { detail: 2, wind: 512, columns: 272, rows: 336, coast: 1.65, spray: 4200, debris: 690 },
}

function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// The two fields tile across the sky. Their derivatives supply the small ripples.
function windMap(size: number) {
  const mask = size - 1
  const gradient = 700 * (size / 512) ** 0.75
  const rng = seeded(80217)
  const data = new Uint8Array(size * size * 4)
  const field = new Float32Array(size * size)
  const ease = (t: number) => t * t * (3 - 2 * t)
  const byte = (v: number) => Math.min(255, Math.max(0, Math.round(v)))
  for (let channel = 0; channel < 2; channel++) {
    field.fill(0)
    for (let cells = 8, amp = 1; cells <= 256; cells *= 2, amp *= 0.59) {
      const lattice = Float32Array.from({ length: cells * cells }, () => rng() - 0.5)
      const scale = cells / size
      for (let y = 0; y < size; y++) {
        const j = (y * scale) | 0
        const a = j * cells,
          b = ((j + 1) % cells) * cells
        const fy = ease(y * scale - j)
        for (let x = 0; x < size; x++) {
          const i = (x * scale) | 0,
            k = (i + 1) % cells
          const fx = ease(x * scale - i)
          const u = lattice[a + i] * (1 - fx) + lattice[a + k] * fx
          const v = lattice[b + i] * (1 - fx) + lattice[b + k] * fx
          field[y * size + x] += (u + fy * (v - u)) * amp
        }
      }
    }
    for (let i = 0; i < field.length; i++) data[i * 4 + channel] = byte(128 + field[i] * 172)
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x
      const dx = field[y * size + ((x + 1) & mask)] - field[y * size + ((x - 1) & mask)]
      const dy = field[((y + 1) & mask) * size + x] - field[((y - 1) & mask) * size + x]
      data[4 * i + 2] = byte(128 + dx * gradient)
      data[4 * i + 3] = byte(128 + dy * gradient)
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

const common = /* glsl */ `
  uniform float t, release;
  uniform int detailLevel;
  uniform vec3 sun;
  uniform sampler2D wind;

  vec2 cloudPlane(vec2 xz) {
    return vec2(xz.x*.095+xz.y*.037,xz.y*.155);
  }

  vec3 horizon(vec3 d) {
    float intensity = pow(max(0., dot(d, sun)), 7.);
    return mix(vec3(.64,.36,.25), vec3(2.85,.88,.255), intensity);
  }
  vec3 graded(vec3 c) {
    vec3 dawn = vec3(.32,.18,.12)*c.r + vec3(.16,.58,.45)*c.g + vec3(.22,.29,.80)*c.b;
    return mix(c, dawn + vec3(.006,.019,.041), release);
  }
`
const output = /* glsl */ `
  gl_FragColor = vec4(graded(color), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`
const skyFragment = /* glsl */ `
  ${common}
  varying vec3 direction;

  // Integrate a low, wind-sheared cloud bank from its dark underside to the sunlit top.
  vec3 cloudBank(vec3 sky, vec3 d, vec3 fire, float h) {
    vec2 stepSun = cloudPlane(sun.xz/sun.y);
    vec2 view = d.xz/(h+.114);
    vec2 base = cloudPlane(cameraPosition.xz/580. + view*(.81-cameraPosition.y/580.));
    base.x -= .0019*t;
    vec2 rise = cloudPlane(view)*.155;
    float transmission = 1.;
    vec3 inscatter = vec3(0.);
    float blur = 1.65*(1.-smoothstep(.0,.32,h));
    for (int i=0; i<7; ++i) {
      float z = (float(i)+.5)/7.;
      vec2 p = base + rise*z;
      vec2 eddy = textureLod(wind,p*3.1+vec2(.0028*t,-.045*z),blur+.32).rg-.5;
      vec2 uv = p+.047*eddy+.012*z;
      vec2 field = textureLod(wind,uv,blur).rg;
      float fill = dot(field,vec2(.77,.23)) + dot(eddy,vec2(.23,.095)) + .14*(.5-abs(2.*z-1.));
      float density = smoothstep(.49,.706,fill);
      float opacity = 1.-exp2(-density*.36/(h+.19));
      float shadow = textureLod(wind,uv+stepSun*(.024+.115*(1.-z)),blur+1.48).r;
      float light = exp(-5.8*max(0.,shadow-.32)*(1.23-.67*z));
      float silver = (1.-density)*(.45+.55*field.g);
      vec3 scatter = vec3(.023,.037,.061)+vec3(.039,.042,.044)*z;
      scatter += fire*(.039+light*(.082+.22*z+.71*silver));
      inscatter += scatter*(opacity*transmission);
      transmission *= 1.-opacity;
    }
    return mix(sky,sky*transmission+inscatter,.79*smoothstep(.05,.23,h));
  }

  // A pair of braided strands rooted on the limb, stretched sideways by the outflow.
  float prominence(vec2 pos, vec2 radial, vec2 span, float drift, float aa) {
    vec2 q = vec2(dot(pos,vec2(radial.y,-radial.x)),dot(pos,radial)-.97);
    q.x += q.y*(drift+.063*sin(t*.71+drift*4.));
    q /= span;
    vec2 grain = textureLod(wind,q*.081+vec2(drift,.017*t),.8).rg-.5;
    float curve = length(q)+.19*grain.x+.08*grain.y;
    float braid = .054*sin(q.x*8.+t*.88+drift*9.);
    float strand = min(abs(curve-1.+braid),abs(curve-.86-braid));
    float width = .034+aa/span.y;
    float core = (1.-smoothstep(.0,width,strand))*.044/width;
    return (.23*exp(-strand*7.)+core)*(.85+grain.y)*smoothstep(.06,.48,q.y);
  }

  vec3 atmosphere(vec3 d) {
    float h = max(.0,d.y);
    float forwardSun = max(0., dot(d, sun));
    float glow = pow(forwardSun,12.);
    vec3 clear = mix(vec3(.009,.032,.058), vec3(.245,.438,.52), exp(-5.15*h));
    clear += vec3(.65,.15,.032) * glow;
    float dusk = exp(-24.*abs(h-.157));
    clear += vec3(.089,.043,.075)*dusk*(1.-glow);
    clear = mix(clear, horizon(d), exp(-6.3*h));

    // Project the wind onto two sloping cloud decks. Backlit edges face the eclipse.
    vec2 p = cloudPlane(d.xz/(h+.108));
    p.x -= .0019*t;
    vec2 billow = texture2D(wind,p*.74).rg - .5;
    vec2 q = p + .066*billow;
    vec2 noise = texture2D(wind,q).rg;
    vec2 small = texture2D(wind,q*3.23 + vec2(.003*t,0.)).rg;
    vec3 gray = mix(vec3(.012,.029,.054),vec3(.086,.054,.064),glow);
    vec3 fire = vec3(1.,.485,.213)*(.27+glow*1.86);
    if (detailLevel==0) {
      float density = .71*noise.r+.29*small.r;
      float cloud = smoothstep(.32,.615,density)*smoothstep(.0,.14,h);
      vec2 light = normalize(cloudPlane(sun.xz/(sun.y+.108)-d.xz/(h+.108))+.00001);
      float shade = texture2D(wind,q+.022*light).r;
      float edge = clamp((noise.r-shade)*2.34+.3*(small.g-.5),0.,1.);
      vec3 body = gray+fire*(.057+edge*.65+.26*(1.-cloud));
      return mix(clear,mix(body,horizon(d),exp(-10.*h)),cloud);
    }
    vec2 curls = texture2D(wind,q*9.7 + .106*small + vec2(.007,-.002)*t).rg;
    float density = .66*noise.r + .22*small.r + .12*curls.r;

    // Approximate the optical depth between a billow and the light at two scales.
    vec2 light = sun.xz / (sun.y+.108) - d.xz/(h+.108);
    light = normalize(cloudPlane(light) + .00001);
    float behind = texture2D(wind,q+.012*light).r;
    float depth = texture2D(wind,q+.051*light).r;
    float transmission = exp(-3.9*max(0.,behind*.64+depth*.36-.32));
    float edge = clamp((noise.r-behind)*3.1 + (small.g-.5)*.24 + (curls.y-.5)*.22,0.,1.);
    float cloud = smoothstep(.32,.615,density)*smoothstep(.0,.14,h);
    gray += vec3(.035,.045,.064)*(1.-transmission)*smoothstep(.04,.31,h);
    float rim = (1.-smoothstep(.40,.69,density))*transmission;
    vec3 body = gray + fire*(.037+edge*(.35+.76*transmission)+.344*rim);
    body += vec3(.32,.10,.045)*glow*pow(max(0.,1.-abs(density-.477)*6.),3.)*transmission;
    float haze = exp(-10.*h);
    body = mix(body,horizon(d),haze);
    vec2 cirrus = texture2D(wind,vec2(p.x*.92+.002*t,p.y*2.7)+.031*small).rg;
    vec2 filament = texture2D(wind,vec2(p.x*1.21+.0016*t,p.y*5.49)+.064*cirrus+.027*billow).rg;
    float ice = smoothstep(.49,.81,cirrus.x*.52+cirrus.y*.29+.19*filament.y);
    float veilLight = smoothstep(.43,.75,filament.x*.71+.29*cirrus.y);
    clear += (fire+vec3(.084,.114,.149))*(.37+.28*veilLight)*ice*smoothstep(.0,.14,h);
    vec3 sky = mix(clear,body,cloud);
    sky += (fire+.082)*veilLight*.105*rim*cloud;
    if (detailLevel==2 && h>.05) sky = cloudBank(sky,d,fire,h);

    // Low sea mist has a separate drift and catches the horizon light.
    vec2 scud = texture2D(wind,vec2(p.x*.41-.006*t,p.y*.78)+.024*cirrus).rg;
    float veil = smoothstep(.52,.77,.71*scud.x+.29*curls.y)*smoothstep(.008,.065,h)*(1.-smoothstep(.09,.26,h));
    sky = mix(sky,gray+fire*(.12+.32*scud.y),veil*.56);
    return sky;
  }
  void main() {
    vec3 d = normalize(direction);
    float alignment = dot(d,sun);
    vec3 air = atmosphere(d);
    vec3 color = air;
    if (alignment > .76) {
      vec3 east = normalize(cross(sun,vec3(0.,1.,0.)));
      vec2 pos = vec2(dot(d,east),dot(d,cross(east,sun))) / (.136*alignment);
      float r = length(pos);
      float a = atan(pos.y,pos.x)/6.2831853;
      float outer = max(.0,r-1.);
      float inv = 1./max(r,.001);
      float phase = t*.009;
      vec2 spins = vec2(a + .065*inv + phase, .16*r-.006*t);
      vec2 swirl = texture2D(wind,spins*vec2(4.,1.)).rg;
      float plasma = texture2D(wind,spins*vec2(9.,1.8)+swirl*.04).r;
      float ray = texture2D(wind,vec2(a*16.-phase,r*.08)).g;
      float bright = .45 + .62*swirl.g + .55*plasma;
      float base = abs(r-1.);
      float aa = max(.002, fwidth(r)*.55);
      vec3 dark = vec3(.003,.004,.006) + vec3(.039,.008,.001)*pow(min(r,1.),5.);
      dark += air*.013*smoothstep(.22,1.,r)*(1.-smoothstep(-.83,.07,pos.y));
      vec3 ember = vec3(1.,.103,.011);
      vec3 flare = vec3(1.,.31,.048);
      float peak = exp(-length(pos-vec2(-.867,-.50))*6.);
      float arc = exp(-length(pos-vec2(.65,.76))*5.);
      float surface = exp(-outer*max(1.7, 9.-7.*swirl.x));
      vec3 halo = ember * (surface*(.12+plasma*plasma*3.7) +
        pow(ray,3.)*1.93*exp(-outer*2.8));
      halo += flare * (.25+1.6*peak+.57*arc) * exp(-outer*3.2);
      // Twisted field lines and bright prominences just outside the photosphere.
      if (detailLevel>0) {
        vec2 filament = texture2D(wind,vec2(a*7.+phase+.48*outer,.35*r-.023*t)+.18*swirl).rg;
        float plume = pow(filament.x,3.)*pow(swirl.x+.24,2.);
        float loops = abs(filament.y-.46+outer*.53);
        float strand = 1.-smoothstep(.0,.048+fwidth(loops),loops);
        float falloff = exp(-outer*3.7);
        halo += ember*falloff*(plume*2.9+strand*plasma*.87);
      }
      if (detailLevel==2) {
        vec2 flux = textureLod(wind,vec2(a*3.+phase+.016*outer,outer*.042-.004*t),.9).rg;
        float streamer = pow(flux.r,3.)*(.25+flux.g+ray*ray);
        halo *= .68+.56*flux.g;
        halo += vec3(1.,.53,.214)*streamer*1.53*exp(-outer*1.26);
        if (r>.96 && r<1.46) {
          float loops = prominence(pos,vec2(-.931,.365),vec2(.18,.26),.55,aa)
                      + prominence(pos,vec2(.943,-.333),vec2(.124,.179),-.38,aa)
                      + prominence(pos,vec2(.215,.977),vec2(.108,.158),.21,aa);
          halo += vec3(2.84,.71,.12)*loops;
        }
      }
      halo += vec3(1.,.65,.27)*pow(ray,5.)*exp(-outer*1.52)*(.74+arc);
      color = mix(dark,color+halo,smoothstep(1.-aa,1.+aa,r));
      color += ember * (1.1 + 1.8 * plasma)*exp(-base*34.);
      float rim = 1.-smoothstep(.006-aa,.012+aa,base+.008*(plasma-.5));
      color += flare * (rim*bright*6. + 2.4*exp(-base*95.));
      color += vec3(1.,.76,.46) * (peak*12. + arc*3.3) * exp(-base*28.);
      float bead = .88 + .12*sin(t*1.92);
      color += flare*.32*bead*exp(-abs(pos.y+.50)*95.-abs(pos.x+.867)*3.3);
      color += vec3(1.,.83,.56)*9.*bead*exp(-length(pos-vec2(-.867,-.50))*26.);
      float wave = r - smoothstep(.0,.62,release)*6.;
      color += vec3(3.,1.35,.8) * exp(-abs(wave)*6.) * smoothstep(.0,.06,release);
      color += vec3(2.,1.7,1.4)*smoothstep(.04,.31,release)*(1.-smoothstep(.33,.86,release));
      color = mix(color,air+vec3(.4,.26,.1)*exp(-r*r),smoothstep(.36,.88,release));
      color = mix(air,color,smoothstep(.76,.815,alignment));
    }
    ${output}
  }
`

// Wave mesh and windborne spray follow the same curved, lifting front.
const breaker = /* glsl */ `
  uniform float t, release;
  uniform sampler2D wind;
  const vec2 axis = vec2(.5094,-.8605);
  const vec2 crosswind = vec2(.8605,.5094);
  const vec2 origin = vec2(0.,-73.);
  float front(float s) {
    return 108.-127.*release+.0018*s*s+1.4*sin(.235*s+t*.85)+.5*sin(.84*s-t*1.25);
  }
  float crestHeight(float s) {
    vec2 sea = textureLod(wind,vec2(s*.023-t*.012,t*.037),.55).rg;
    return (18.+sin(s*.35+t*1.28)*1.3+3.*(sea.x-.5)+1.4*(sea.y-.5))*smoothstep(.18,.56,release);
  }
`
const seaVertex = /* glsl */ `
  ${breaker}
  uniform int detailLevel;
  varying vec3 point, slope;
  varying vec3 surf;
  vec3 dx, dz;
  vec2 swellCoord;

  // Deep-water dispersion. The Jacobian of the horizontal displacement
  // gives the compression at the crest, where air becomes entrained.
  void swell(vec2 k, float amp, float travel) {
    float w = length(k);
    float phase = dot(k,swellCoord) + t*travel*sqrt(9.81*w);
    vec2 kdir = k / w;
    vec2 cs = amp*vec2(cos(phase),sin(phase));
    point += vec3(kdir.x*cs.x,cs.y,kdir.y*cs.x);
    vec3 derivative = vec3(-kdir.x*cs.y,cs.x,-kdir.y*cs.y);
    dx += derivative*k.x;
    dz += derivative*k.y;
  }
  void main() {
    point = position;
    // A slowly drifting current refracts the swell into uneven wave trains.
    swellCoord = position.xz;
    if (detailLevel>0) {
      vec2 current = textureLod(wind,position.xz*.0029+vec2(.0013,-.0017)*t,2.).rg-.5;
      swellCoord += current*3.27;
    }
    dx = vec3(1.,0.,0.);
    dz = vec3(0.,0.,1.);
    swell(vec2(.24,-.58),.31,1.);
    swell(vec2(.63,-.12),.125,-1.);
    swell(vec2(-.16,-.21),.385,1.);
    if (detailLevel>0) {
      swell(vec2(-.33,.75),.109,-1.);
      swell(vec2(.73,-1.23),.071,1.);
    }
    if (detailLevel==2) {
      swell(vec2(1.48,-1.23),.039,1.);
      swell(vec2(.72,1.98),.029,-1.);
      swell(vec2(-2.41,.2),.019,-1.);
    }
    slope = cross(dz,dx);
    surf = vec3(1.-slope.y,0.,0.);
    if(release>.18) {
      vec2 p = point.xz-origin;
      float s = dot(p,crosswind);
      float u = dot(p,axis)-front(s);
      float invWidth = mix(.119,.059,smoothstep(-3.,4.,u));
      float shape = exp(-u*u*invWidth*invWidth);
      float lift = shape*crestHeight(s);
      float curl = smoothstep(.3,.66,release)*shape*shape*shape;
      point.y += lift;
      point.xz -= axis*3.1*curl;
      surf.yz = vec2(lift,s);
      float rise = -2.*lift*u*invWidth*invWidth;
      slope.xz -= axis*rise;
      slope.y += 18.6*u*curl*invWidth*invWidth;
    }
    gl_Position = projectionMatrix * viewMatrix * vec4(point,1.);
  }
`

const seaFragment = /* glsl */ `
  ${common}
  varying vec3 point, slope, surf;
  void main() {
    vec3 eye = cameraPosition - point;
    float dist = length(eye);
    vec3 v = eye / dist;
    vec2 uv = point.xz * vec2(.024,.039);
    vec4 ripple = texture2D(wind,uv + vec2(.008,-.020)*t)-.5;
    vec4 chop = texture2D(wind,uv.yx*2.42 + vec2(.019,.011)*t)-.5;
    vec2 wake = vec2(.5);
    vec2 streak = .5+ripple.rg;
    vec4 crossChop = vec4(0.);
    if (detailLevel>0) {
      wake = texture2D(wind,uv*.22 + vec2(.0,.004)*t).rg;
      streak = texture2D(wind,vec2(.045*point.x+.012*point.z,.009*point.z)-vec2(.005,.011)*t+.019*wake).rg;
      crossChop = texture2D(wind,point.xz*mat2(.008,-.018,.012,.007)+.013*t+.045*streak)-.5;
    }
    float gust = smoothstep(.21,.76,streak.x*.69+streak.y*.31);
    vec3 n = normalize(slope);
    vec2 capillary = .53*ripple.ba+.35*chop.ab+.38*crossChop.ba;
    vec4 sprayNoise = vec4(0.);
    if (detailLevel==2) {
      sprayNoise = texture2D(wind,uv*vec2(4.3,1.97)+.041*ripple.rg+vec2(-.014,.051)*t)-.5;
      capillary += sprayNoise.ba*.18*gust;
    }
    n.xz += capillary*(.76+.55*wake.x+.57*gust) + .17*crossChop.rg;
    n = normalize(n);
    vec3 ref = reflect(-v,n);
    float f = .021+.979*pow(1.-clamp(dot(n,v),0.,1.),5.);
    float shine = max(0.,dot(ref,sun));
    float grazing = max(0.,dot(normalize(-v.xz+.00001), normalize(sun.xz)));
    vec3 deep = vec3(.004,.018,.031);
    vec3 crest = vec3(.015,.107,.136);
    float height = point.y+5.-surf.y;
    vec3 sea = mix(deep,crest,clamp(.19+height*.81+wake.y*.44,0.,1.));
    vec3 sky = mix(vec3(.021,.062,.097),horizon(ref)*.6,exp(-abs(ref.y)*6.8));
    float shelter = smoothstep(.14,.84,wake.r+crossChop.r*.35);
    sky *= .74+.48*shelter;
    vec3 footprint = fwidth(ref);
    float rough = clamp(dot(footprint,footprint)*4.8+.28*gust,0.,1.);
    float glitter = mix(5.8,1.9,rough)*pow(shine,mix(860.,218.,rough));
    float glint = 2.67*pow(shine,164.)+.35*pow(shine,24.);
    if (detailLevel==2) {
      // Convolve the reflected eclipse with the pixel's footprint on the moving surface.
      float angle = sqrt(max(0.,2.-2.*shine));
      float width = .023+.109*rough;
      float offset = (angle-.135)/width;
      float ring = (.16/width)*exp2(-offset*offset);
      glitter = mix(glitter,ring,(1.-.39*rough)*(1.-release));
      glint *= mix(.37+.63*smoothstep(.04,.152,angle),1.,release);
      vec2 reflected = point.xz/580.+ref.xz*((.88-point.y/580.)/(max(.0,ref.y)+.114));
      vec2 cloud = textureLod(wind,cloudPlane(reflected)-vec2(.0019*t,.0),1.4+3.1*rough).rg;
      float cover = smoothstep(.39,.73,dot(cloud,vec2(.77,.23)));
      float skyWeight = smoothstep(.0,.25,ref.y);
      sky *= 1.-.32*cover*skyWeight;
      sky += vec3(.32,.132,.068)*pow(shine,8.)*(1.-cover)*skyWeight;
    }
    vec3 color = mix(sea,sky,clamp(f*.86+.068,0.,1.));
    color += vec3(1.,.47,.157)*(glitter+glint)*(.56+.72*shelter);
    color += vec3(.46,.13,.04)*pow(grazing,26.)*(.13+.48*f);
    color += vec3(.013,.076,.067)*max(0.,height)*shelter*(1.-f);

    float compression = surf.x + .22*height + .15*ripple.x + .14*chop.y;
    float bubbles = smoothstep(-.18,.36,ripple.g+chop.r*.67+chop.a*.58+crossChop.y*.31);
    float whitecap = smoothstep(.31,.59,compression+crossChop.x*.24)*(.11+.89*bubbles);
    float lace = smoothstep(.56,.79,streak.x+.24*ripple.y+.16*chop.g);
    vec3 foam = mix(vec3(.28,.44,.47),vec3(1.1,.69,.38),pow(grazing,4.));
    if (detailLevel==2) {
      float peak = smoothstep(.19,.62,compression+crossChop.x*.24);
      float cell = abs(sprayNoise.g+.34*ripple.r+.28*chop.g);
      float filigree = 1.-smoothstep(.006,.062+fwidth(cell)*.3,cell);
      whitecap *= .71+.56*smoothstep(-.19,.25,sprayNoise.r+chop.r);
      whitecap += .39*peak*filigree;
      float thin = smoothstep(.04,.53,height)*smoothstep(.08,.47,surf.x);
      color += vec3(.012,.158,.146)*thin*(1.-f)*(.45+.8*grazing);
    }
    color += foam*(whitecap + lace*.112*wake.x);

    if (release>.18 && surf.y>.01) {
      // Along-front coordinates stay attached as the wave folds over itself.
      vec2 sheet = vec2(surf.z*.052,point.y*.019-t*.075);
      vec4 eddy = texture2D(wind,sheet+.045*ripple.xy);
      vec4 spume = texture2D(wind,sheet*vec2(4.6,3.8)+.064*eddy.rg+vec2(.0,.23*t));
      float froth = dot(eddy.rg,vec2(.59,.41)) + .4*(spume.r-.5) + .09*chop.x;
      float film = smoothstep(13.,18.4,surf.y+6.9*(froth-.5));
      float trails = smoothstep(.53,.73,froth)*smoothstep(3.,14.,surf.y);
      vec3 scatter = mix(vec3(.006,.047,.058),vec3(.039,.44,.43),smoothstep(4.,17.,surf.y+eddy.g));
      float facets = .67+.6*eddy.g+.42*spume.b;
      color = mix(color,scatter*facets+sky*.09,.8*smoothstep(.2,5.,surf.y));
      color += vec3(.92,1.08,1.09)*facets*(film*.85+trails*(.12+.32*spume.g));
      color += vec3(.26,.65,.63)*smoothstep(.54,.87,eddy.r)*smoothstep(.0,9.,surf.y)*.13;
      if (detailLevel==2) {
        vec2 sprayUV = sheet*vec2(11.7,1.97)+.22*eddy.rg+.044*spume.rg;
        vec2 threads = texture2D(wind,sprayUV+vec2(.0,.36*t)).rg;
        float streaks = smoothstep(.51,.78,.61*threads.x+.39*threads.y);
        color += vec3(.41,.69,.69)*streaks*smoothstep(5.,16.,surf.y)*(.24+.87*trails);
      }
    }
    float shade = (1.-smoothstep(6.,17.,abs(point.x+2.))) * (1.-smoothstep(47.,66.,abs(point.z+34.)));
    color *= (1.-.77*shade*(1.-smoothstep(.0,5.,surf.y)));
    color = mix(color,horizon(-v)*.84,1.-exp(-.000018*dist*dist));
    ${output}
  }
`

function sprayMaterial(uniforms: Record<string, THREE.IUniform>) {
  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      ${breaker}
      attribute vec4 spray;
      varying vec4 mist;
      varying vec2 coord;
      void main() {
        float plume = step(.87,spray.w);
        float age = fract(t*(.72+spray.w*.41)+spray.x);
        float life = age*(.77+.52*spray.z);
        float lateral = (spray.y-.5)*122.;
        float height = crestHeight(lateral);
        float push = life*(1.+spray.w*5.) +.85*spray.x;
        vec2 p = origin+crosswind*(lateral+life*(1.+2.*spray.x))+axis*(front(lateral)-2.65-push);
        float y = height-5.22 + life*(1.9+spray.z*6.4-4.905*life);
        vec4 eye = viewMatrix*vec4(p.x,y,p.y,1.);
        float size = mix(.046+.102*spray.x,2.4+age*3.2,plume);
        eye.xy += position.xy*vec2(size,size*(1.65-.79*plume));
        float visible = smoothstep(.31,.53,release)*smoothstep(.6,4.,-eye.z);
        float fade = smoothstep(.0,.15,age)*(1.-smoothstep(.46,1.,age));
        coord = uv;
        mist = vec4(spray.xy,plume,fade*visible);
        gl_Position = projectionMatrix*eye;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D wind;
      varying vec4 mist;
      varying vec2 coord;
      void main() {
        vec2 q = coord*2.-1.;
        float fog = texture2D(wind,mist.xy+coord*.23).r;
        float falloff = max(0.,1.-dot(q,q));
        float alpha = mix(.84,.24*fog*fog,mist.z)*mist.w*falloff;
        gl_FragColor = vec4(vec3(.94,1.32,1.5)*(.72+.6*fog),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
}

function breakers(material: THREE.ShaderMaterial, count: number) {
  const rng = seeded(75)
  const geo = new THREE.PlaneGeometry(1, 1)
  const random = Float32Array.from({ length: count * 4 }, () => rng())
  geo.setAttribute('spray', new THREE.InstancedBufferAttribute(random, 4))
  const spray = new THREE.InstancedMesh(geo, material, count)
  spray.frustumCulled = false
  spray.visible = false
  spray.name = 'Spindrift'
  return spray
}

function seaGeometry(columns: number, rows: number) {
  const mesh = new THREE.PlaneGeometry(2, 2, columns, rows)
  const p = mesh.attributes.position
  const spread = (x: number, inner: number) => inner * x + (435 - inner) * x ** 9
  for (let i = 0; i < p.count; i++) p.setXYZ(i, spread(p.getX(i), 58), -5, spread(p.getY(i), 121) - 35)
  return mesh
}

// A periodic height field keeps the gullies continuous around the headlands.
// Sampling higher up the same tilted strata produces a rounded shoulder at the crest.
function coastGeometry(resolution: number) {
  const rng = seeded(1337)
  const erosion = seeded(811)
  const points: number[] = []
  const indices: number[] = []
  const ridge = (cells: number, random = rng) => {
    const field = Float32Array.from({ length: cells }, () => random() * 2 - 1)
    return (u: number) => {
      const t = (u + 2) * cells
      const i = Math.floor(t)
      const x = t - i
      const k = x * x * (3 - 2 * x)
      return field[i % cells] * (1 - k) + field[(i + 1) % cells] * k
    }
  }
  for (const [layer, radius] of [127, 203, 310].entries()) {
    const [range, slope, fold, gully, seam, scree] = [7, 15, 33, 72, 152, 306].map((n) => ridge(n))
    const crags = resolution > 1 ? ridge(563, erosion) : undefined
    const n = Math.round([1350, 1120, 950][layer] * resolution)
    const rows = Math.max(4, Math.round([10, 8, 6][layer] * resolution))
    for (let i = 0; i <= n; i++) {
      const u = i / n
      const a = u * tau
      const delta = Math.acos(Math.min(1, Math.cos(a - 0.438)))
      const pass = THREE.MathUtils.smoothstep(delta, 0.214 - layer * 0.016, 0.56 + layer * 0.026)
      const headland = 0.5 + 0.5 * Math.cos(5 * a + layer * 1.77 + fold(u) * 0.23)
      const shoreline = radius * (1 + 0.066 * slope(u) + 0.027 * fold(u) + 0.009 * gully(u))
      for (let j = 0; j < rows; j++) {
        const f = j / (rows - 1)
        const v = u + (1 - f) * (0.008 * range(u) - 0.003 * fold(u))
        const land = 0.31 + 0.59 * headland + 0.26 * range(v) + 0.16 * slope(v) + layer * 0.121
        const rock = crags ? crags(v) * 0.017 + seam(v) * 0.024 : 0
        const runoff = 0.112 * fold(v) + 0.045 * gully(v) + 0.022 * seam(v) + 0.009 * scree(v) + rock
        const h = Math.max(0, land + runoff) * (0.076 + 0.043 * layer) * pass
        const shelf = Math.sin(f * 1.94)
        const height = radius * h * shelf - 5.8 - 3.2 * (1 - shelf)
        const ledge = h * (0.93 + 0.18 * slope(v)) * (1 - f) ** 1.35
        const ravine = 0.014 * gully(v) + 0.006 * seam(v) + 0.0016 * scree(v) + rock * 0.17
        const r = shoreline + radius * (0.077 * f - ledge + ravine * shelf)
        points.push(Math.sin(a) * r, height, -36 - Math.cos(a) * r)
        if (j && i) {
          const k = points.length / 3 - 1
          indices.push(k - 1, k - rows - 1, k, k, k - rows - 1, k - rows)
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

const coastFragment = /* glsl */ `
  ${common}
  varying vec3 point, ridge;
  void main() {
    vec3 ray = point-cameraPosition;
    float dist = length(ray);
    vec3 d = ray/dist;
    vec3 n = normalize(ridge);
    if(dot(n,d)>0.) n = -n;
    float forwardLight = pow(max(.0,dot(d,sun)),6.);
    vec3 haze = mix(vec3(.33,.338,.37),horizon(d),.33+.67*forwardLight);
    vec4 stone = texture2D(wind,(point.xz+point.y*vec2(.26,.13))*.038);
    vec2 bed = vec2(.009*(point.x-point.z)+.004*point.y,.052*point.y+.081*stone.g);
    vec4 strata = detailLevel==0 ? stone : texture2D(wind,bed);
    float seam = smoothstep(.29,.72,strata.r+.18*(stone.y-.5));
    float detail = 1.-smoothstep(100.,310.,dist);
    n = normalize(n + vec3(stone.b-.5,strata.a-.5,stone.a-.5)*(.19+.55*detail));
    float face = max(.0,dot(n,sun));
    float slope = smoothstep(.1,.85,n.y);
    vec3 shale = mix(vec3(.008,.015,.022),vec3(.034,.051,.056),slope);
    vec3 color = shale + vec3(.24,.114,.057)*face*(.39+.61*face);
    color *= .48 + stone.r*.32 + stone.g*.47 + seam*.19;
    color += vec3(.076,.056,.034)*seam*slope*face;
    float atSea = max(0.,point.y+5.);
    float scattering = 1.-exp(-dist*.0041);
    float back = exp(-.026*atSea);
    color = mix(color,haze,scattering*scattering*(.66+.23*back));
    vec2 drift = detailLevel==0 ? stone.rg : texture2D(wind,point.xz*.008+vec2(-.0038,.0016)*t).rg;
    float mist = exp(-max(0.,atSea-3.*drift.y)*.129);
    float veil = smoothstep(.18,.84,drift.x*.71+drift.y*.29);
    color = mix(color,haze,mist*(.075+.27*veil));
    float wash = 1.-smoothstep(.0,1.58,atSea+.72*stone.x-.42*sin(t*1.82+drift.x*8.));
    color += vec3(.25,.29,.27)*wash*stone.y*detail;
    if (detailLevel==2) {
      vec2 gullies = texture2D(wind,vec2(bed.x*5.7+.054*stone.y,point.y*.012)+.028*strata.rg).rg;
      float cleft = smoothstep(.36,.74,gullies.x*.62+gullies.y*.38);
      float ledge = smoothstep(.12,.7,n.y+.29*strata.y-.19*gullies.x);
      color *= 1.-.33*cleft*(1.-ledge)*(.38+.62*detail);
      color += vec3(.102,.063,.029)*ledge*face*seam*(.48+.52*stone.y);
      color += vec3(.39,.46,.48)*wash*drift.g*detail*cleft;
    }
    ${output}
  }
`

function debrisMaterial(uniforms: Record<string, THREE.IUniform>) {
  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 particle;
      uniform float t, release;
      uniform vec3 sun;
      varying vec4 tint;
      void main() {
        vec4 s = particle;
        float h = fract(s.x + t*(.013+.011*s.z) + release*.41);
        float a = s.y*6.283185 + h*4. + t*.12;
        float depth = 179.+s.z*93.;
        float radius = (.031 + .091*sqrt(h) + .052*sin(h*5.)) * (.13+s.z*s.z);
        vec3 axis = normalize(vec3(sun.x,0.,sun.z));
        vec3 right = vec3(-axis.z,0.,axis.x);
        vec3 path = axis;
        float sway = -.074*cos(h*6.92) - .021*sin(h*7.7) + .018;
        path += right * (cos(a)*radius+sway);
        path.y = mix(-.038,.295,h)+sin(a)*.39*radius;
        float fade = smoothstep(.0,.21,h)*(1.-smoothstep(.44,.9,h));
        float sz = (.117+pow(s.w,8.)*.89)*fade;
        float angle = a*2.7+t*(.16+.42*s.x);
        mat2 spin = mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
        vec3 rock = position*vec3(.68+.32*s.y,.91+.19*s.z,.68);
        rock *= 1.+.21*sin(dot(position,vec3(3.9,5.6,1.43))+s.w*52.);
        rock.xy = spin * rock.xy;
        rock.xz = spin * rock.xz;
        vec3 n = normal;
        n.xy = spin*n.xy;
        n.xz = spin*n.xz;
        float key = max(0.,dot(n,sun));
        vec3 silicate = vec3(.055,.042,.034)+vec3(.39,.17,.061)*key;
        vec3 haze = mix(vec3(.25,.13,.068),vec3(.82,.358,.122),s.z);
        vec3 stone = mix(silicate,haze,.28+.28*s.z);
        if(s.w<.14) stone = vec3(2.8,1.52,.62);
        tint = vec4(stone,(.89-.38*s.z)*fade);
        sz *= 1.-smoothstep(.06,.68,release);
        vec3 anchor = mix(cameraPosition,vec3(0.,1.4,-35.),.096);
        vec3 world = anchor + (path+release*right*cos(a)*.74)*depth + rock*sz;
        gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec4 tint;
      void main(){
        gl_FragColor = tint;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
}

function updraft(material: THREE.ShaderMaterial, count: number) {
  const random = seeded(9109)
  const geo = new THREE.IcosahedronGeometry(1, 0)
  const seeds = Float32Array.from({ length: count * 4 }, () => random())
  geo.setAttribute('particle', new THREE.InstancedBufferAttribute(seeds, 4))
  const debris = new THREE.InstancedMesh(geo, material, count)
  debris.frustumCulled = false
  debris.name = 'Updraft'
  return debris
}

// Low, wind-driven banks sit between the rigs and the coast. Opaque geometry occludes them.
function seaMist(uniforms: Record<string, THREE.IUniform>) {
  const count = 54
  const rng = seeded(1748)
  const geo = new THREE.PlaneGeometry(1, 1)
  const banks = Float32Array.from({ length: count * 4 }, () => rng())
  geo.setAttribute('bank', new THREE.InstancedBufferAttribute(banks, 4))
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 bank;
      uniform float t, release;
      uniform vec3 sun;
      varying vec4 veil;
      varying vec3 tint;
      void main() {
        float age = fract(bank.x+t*(.011+.008*bank.z));
        float angle = (float(gl_InstanceID)+bank.y)*${tau / count};
        vec2 center = vec2(0.,-35.) + vec2(cos(angle),sin(angle))*(78.+63.*bank.z);
        center += vec2(.86,.51)*(age-.5)*53.;
        vec3 base = vec3(center.x,-6.2,center.y);
        vec3 ray = base-cameraPosition;
        float dist = length(ray);
        float forwardLight = pow(max(.0,dot(ray/dist,sun)),8.);
        tint = mix(vec3(.29,.335,.384),vec3(1.47,.69,.32),forwardLight);
        float fade = smoothstep(.0,.21,age)*(1.-smoothstep(.72,1.,age));
        fade *= smoothstep(25.,58.,dist)*(1.-smoothstep(.25,.68,release));
        veil = vec4(uv,bank.w,fade);
        vec4 eye = viewMatrix*vec4(base,1.);
        eye.x += position.x*(33.+45.*bank.w);
        eye.y += uv.y*(6.+8.*bank.y);
        gl_Position = projectionMatrix*eye;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float t;
      uniform sampler2D wind;
      varying vec4 veil;
      varying vec3 tint;
      void main() {
        vec2 p = veil.xy*vec2(.51,.21)+veil.z;
        vec2 billow = texture2D(wind,p-vec2(.004,.002)*t).rg;
        vec2 curl = texture2D(wind,p*3.1+.08*billow-vec2(.018,.004)*t).rg;
        float fog = dot(billow,vec2(.57,.21)) + .22*curl.x;
        float edge = 1.-smoothstep(.19,.5,abs(veil.x-.5));
        float profile = smoothstep(.0,.22,veil.y)*(1.-smoothstep(.21,.98,veil.y+.38*(.5-fog)));
        float alpha = .26*edge*profile*veil.w*smoothstep(.22,.80,fog);
        gl_FragColor = vec4(tint*(.85+.29*curl.y),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const mist = new THREE.InstancedMesh(geo, material, count)
  mist.frustumCulled = false
  mist.renderOrder = -1
  mist.name = 'Sea fog'
  return mist
}

export function createVista(scene: THREE.Scene, tier: Tier = 'standard') {
  const budget = tiers[tier]
  const uniforms = {
    t: { value: 0 },
    release: { value: 0 },
    detailLevel: { value: budget.detail },
    wind: { value: windMap(budget.wind) },
    sun: { value: sun },
  }
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(3, 36, 22),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z = gl_Position.w;
      }
    `,
      fragmentShader: skyFragment,
    }),
  )
  dome.frustumCulled = false
  dome.renderOrder = 100
  dome.name = 'Black sun'
  const water = new THREE.Mesh(
    seaGeometry(budget.columns, budget.rows),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: seaVertex,
      fragmentShader: seaFragment,
      side: THREE.DoubleSide,
    }),
  )
  water.renderOrder = 20
  water.name = 'Shelf sea'
  const coast = new THREE.Mesh(
    coastGeometry(budget.coast),
    new THREE.ShaderMaterial({
      uniforms,
      fragmentShader: coastFragment,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
      varying vec3 point, ridge;
      void main() {
        point = position;
        ridge = normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(point,1.);
      }
    `,
    }),
  )
  coast.renderOrder = 21
  coast.name = 'Escarpment'
  scene.add(dome, water, coast)
  const sprayShader = sprayMaterial(uniforms)
  const debrisShader = debrisMaterial(uniforms)
  function particles(quality: Tier) {
    const active = tiers[quality]
    const spray = breakers(sprayShader, active.spray)
    const debris = updraft(debrisShader, active.debris)
    const mist = quality === 'max' ? seaMist(uniforms) : undefined
    scene.add(spray, debris)
    if (mist) scene.add(mist)
    return { spray, debris, mist }
  }
  let current = tier
  let effects = particles(current)
  function releaseParticles() {
    // Three keeps the instance matrices separately from the geometry's custom seed buffers.
    for (const mesh of [effects.spray, effects.debris, effects.mist]) {
      if (!mesh) continue
      mesh.removeFromParent()
      mesh.dispose()
      mesh.geometry.dispose()
    }
    effects.mist?.material.dispose()
  }
  function visibility() {
    const release = uniforms.release.value
    effects.debris.visible = release < 0.68
    effects.spray.visible = release > 0.3
    if (effects.mist) effects.mist.visible = release < 0.68
  }
  function changeTier(quality: Tier) {
    if (current === quality) return
    const next = tiers[quality]
    if (tiers[current].wind !== next.wind) {
      uniforms.wind.value.dispose()
      uniforms.wind.value = windMap(next.wind)
    }
    water.geometry.dispose()
    water.geometry = seaGeometry(next.columns, next.rows)
    coast.geometry.dispose()
    coast.geometry = coastGeometry(next.coast)
    releaseParticles()
    effects = particles(quality)
    uniforms.detailLevel.value = next.detail
    current = quality
    visibility()
  }
  return {
    changeTier,
    update(timeSeconds: number, _camera: THREE.Camera, release: number, quality: Tier = current) {
      uniforms.t.value = timeSeconds
      uniforms.release.value = THREE.MathUtils.clamp(release, 0, 1)
      if (quality === current) visibility()
      else changeTier(quality)
    },
    dispose() {
      releaseParticles()
      sprayShader.dispose()
      debrisShader.dispose()
      for (const mesh of [dome, water, coast]) {
        mesh.removeFromParent()
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
      uniforms.wind.value.dispose()
    },
  }
}
