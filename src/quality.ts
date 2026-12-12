export type Tier = 'lite' | 'standard' | 'max'
export type Choice = Tier | 'auto'
export interface Capability {
  renderer: string
  cpu: number
  ram: number
  mobile: boolean
  mac: boolean
  saveData: boolean
  hdr: boolean
  maxTexture: number
  samples: number
}
export const tierName = { max: 'MAX', standard: 'High', lite: 'Performance' }
export function selectTier(hw: Capability): Tier {
  if (
    !hw.hdr ||
    hw.maxTexture < 4096 ||
    hw.saveData ||
    (hw.ram > 0 && hw.ram <= 3) ||
    /swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render/i.test(hw.renderer)
  )
    return 'lite'
  const apple =
    /Apple M[1-9]/i.test(hw.renderer) ||
    (hw.mac && !hw.mobile && /Apple GPU/i.test(hw.renderer) && hw.cpu >= 8)
  const discrete =
    /GeForce (?:RTX|GTX (?:10[78]|16[67]))|RTX [A-Z]?\d{4}|Radeon (?:RX |Pro )?(?:[5-9]\d{3}|VII)|Intel\(R\) Arc.*[AB][5-9]\d{2}/i.test(
      hw.renderer,
    )
  const mobileFast =
    /Adreno[^0-9]*(?:7[4-9]\d|8\d{2})|Apple A(?:1[7-9]|2[0-9])|Immortalis|Xclipse 9[45]/i.test(hw.renderer)
  if (hw.mobile && !apple) {
    if (hw.cpu <= 4 || (hw.ram > 0 && hw.ram <= 4)) return 'lite'
    if (mobileFast && hw.samples >= 4 && hw.maxTexture >= 8192 && (hw.ram === 0 || hw.ram >= 8)) return 'max'
    return 'standard'
  }
  if (hw.samples >= 4 && hw.maxTexture >= 8192 && (apple || discrete)) return 'max'
  return hw.cpu < 4 ? 'lite' : 'standard'
}
export function identify(gl: WebGL2RenderingContext): Capability {
  const hint = navigator as Navigator & {
    deviceMemory?: number
    connection?: { saveData?: boolean }
    userAgentData?: { mobile: boolean }
  }
  const coarse = matchMedia('(pointer:coarse)').matches
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const appleTablet = /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1
  const mobile =
    !!hint.userAgentData?.mobile ||
    appleTablet ||
    /iPad|iPhone|iPod|Android|Mobile/i.test(navigator.userAgent) ||
    (coarse && Math.min(screen.width, screen.height) < 600)
  const hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))
  return {
    renderer: debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : '',
    cpu: navigator.hardwareConcurrency || 4,
    ram: hint.deviceMemory ?? 0,
    saveData: !!hint.connection?.saveData,
    mobile,
    mac: /Macintosh/.test(navigator.userAgent),
    hdr,
    maxTexture: Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)),
    samples: gl.getParameter(gl.MAX_SAMPLES),
  }
}
export function choice(value: unknown): Choice {
  if (value === 'max' || value === 1.01) return 'max'
  if (value === 'lite' || value === 0.6) return 'lite'
  if (value === 'standard' || value === 0.8) return 'standard'
  return 'auto'
}
export function effective(hw: Capability, preference: Choice): Tier {
  if (!hw.hdr || hw.maxTexture < 4096) return 'lite'
  return preference === 'auto' ? selectTier(hw) : preference
}
// Leave space for decoded textures, geometry and physics on shared-memory devices.
export function budget(hw: Capability, tier: Tier) {
  const small = hw.mobile || Boolean(hw.ram && hw.ram < 5)
  const pixels = (
    small
      ? { max: 2025000, standard: 1130000, lite: 570000 }
      : { max: 5350000, standard: 2660000, lite: 1080000 }
  )[tier]
  const shadow = Math.min(
    hw.maxTexture,
    (small ? { max: 2560, standard: 1536, lite: 1024 } : { max: 4096, standard: 3072, lite: 1536 })[tier],
  )
  const cap = small ? { max: 2.4, standard: 1.75, lite: 1.25 }[tier] : 2.15
  return { pixels, shadow, cap }
}
