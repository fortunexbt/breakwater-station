import { clamp } from './art'

// Change the occupied rectangle of preallocated targets, never their attachments mid-frame.
export function pacing(gl: WebGL2RenderingContext) {
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const pending: WebGLQuery[] = []
  const free: WebGLQuery[] = []
  let gpu = 0,
    average = 0,
    frames = 0,
    pressure = 0,
    recovery = 0,
    cooldown = 0
  const upper = 16
  let level = upper,
    adaptive = true,
    active: WebGLQuery | null = null
  function configure(auto: boolean) {
    adaptive = auto
    level = upper
    pressure = 0
    recovery = 0
    average = 0
    cooldown = 10
  }
  function sample() {
    gpu = 0
    if (!timer || pending.length === 0) return
    const head = pending[0]
    if (!gl.getQueryParameter(head, gl.QUERY_RESULT_AVAILABLE)) return
    if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
      for (const q of pending) gl.deleteQuery(q)
      pending.length = 0
      return
    }
    pending.shift()
    gpu = gl.getQueryParameter(head, gl.QUERY_RESULT) * 0.000001
    free.push(head)
    if (gpu > 0) average = average ? average * 0.82 + 0.18 * Math.min(22, gpu) : gpu
  }
  function begin(dt: number, monitor: boolean) {
    frames++
    sample()
    if (monitor && adaptive) {
      // A slow frame can also be the browser scheduling a callback late. Require a pattern.
      if (cooldown > 0) cooldown--
      else {
        const late = dt > 0.021 && dt < 0.1
        pressure = clamp(pressure + (late ? 6 : average > 12.2 ? 1 : -0.35), 0, 16)
        recovery = !late && average < 9.3 ? recovery + 1 : 0
        if (pressure >= 9 && level > 9) {
          level = Math.max(9, level - (average > 16 ? 2 : 1))
          pressure = recovery = 0
          cooldown = 35
        } else if (recovery > 110 && level < upper) {
          level++
          pressure = recovery = 0
          cooldown = 55
        }
      }
    }
    if (monitor && timer && pending.length < 4 && frames % 4 === 0) {
      active = free.pop() ?? gl.createQuery()
      if (active) gl.beginQuery(timer.TIME_ELAPSED_EXT, active)
    }
    return level
  }
  function end() {
    if (!active || !timer) return
    gl.endQuery(timer.TIME_ELAPSED_EXT)
    pending.push(active)
    active = null
  }
  return { configure, begin, end, gpu: () => gpu, average: () => average }
}
