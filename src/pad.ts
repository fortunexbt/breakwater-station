import type { game } from './game'

const A = 1 << 0,
  B = 1 << 1,
  X = 1 << 2,
  Y = 1 << 3,
  LB = 1 << 4,
  RB = 1 << 5,
  LT = 1 << 6,
  RT = 1 << 7,
  start = 1 << 9,
  L3 = 1 << 10,
  up = 1 << 12,
  down = 1 << 13,
  left = 1 << 14,
  right = 1 << 15

function buttons(pad: Gamepad, last: number) {
  let bits = 0
  for (let i = 0; i < 16; i++) {
    const b = pad.buttons[i]
    const trigger = i === 6 || i === 7
    if (b && (b.pressed || (trigger && b.value > (last & (1 << i) ? 0.18 : 0.28)))) bits |= 1 << i
  }
  return bits
}

function stick(axes: readonly number[], index: number) {
  const x = axes[index] || 0,
    y = axes[index + 1] || 0,
    length = Math.hypot(x, y)
  if (length <= 0.17) return { x: 0, y: 0, size: 0 }
  const size = (Math.min(1, length) - 0.17) / 0.83
  return { x: (x * size) / length, y: (y * size) / length, size }
}

function sample(pad: Gamepad, last: number) {
  const held = buttons(pad, last),
    move = stick(pad.axes, 0),
    aim = stick(pad.axes, 2)
  return { pad, held, move, aim, used: !!(held || move.size || aim.size) }
}

function connected() {
  try {
    return navigator.getGamepads?.() ?? []
  } catch {
    // Embedded pages may have gamepad access disabled.
    return []
  }
}

function adjust(control: HTMLElement, dir: number) {
  if (control instanceof HTMLSelectElement) {
    const count = control.options.length
    control.selectedIndex = (control.selectedIndex + dir + count) % count
  } else if (control instanceof HTMLInputElement && control.type === 'range') {
    control.stepUp(dir)
  } else {
    const checked = dir > 0
    if (control instanceof HTMLInputElement && control.checked !== checked) control.click()
    return
  }
  control.dispatchEvent(new Event('input', { bubbles: true }))
  control.dispatchEvent(new Event('change', { bubbles: true }))
}

export function createPad(sim: ReturnType<typeof game>, pause: () => void, sensitivity: () => number) {
  let active = false,
    index = -1,
    last = 0,
    engaged = false,
    waitNeutral = false,
    waitCenter = false,
    moving = false,
    sprint = false,
    firing = false,
    focused = false,
    boost = 0,
    direction = 0,
    repeat = 0
  let panel: HTMLElement | null = null

  function clear() {
    if (moving) sim.moveStick(0, 0, false)
    if (firing) sim.fire(false)
    if (focused) sim.keys.delete('KeyQ')
    moving = firing = focused = sprint = false
    boost = repeat = direction = 0
    panel = null
  }

  function stop() {
    if (!active) return
    clear()
    active = false
    // A held stick must not take control back from the mouse, keys or touch.
    waitNeutral = engaged
    document.documentElement.classList.remove('pad')
  }
  window.addEventListener('blur', clear)
  window.addEventListener('keydown', stop, true)
  window.addEventListener('pointerdown', stop, true)
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.movementX || e.movementY) stop()
    },
    true,
  )

  function menu(dt: number, held: number, pressed: number, move: ReturnType<typeof stick>, scroll: number) {
    const menu = document.getElementById('menu')
    const page = menu?.querySelector<HTMLElement>('#home:not([hidden]), section:not([hidden])')
    if (!menu || !page) return
    let dir = held & (up | down | left | right)
    if (!move.size) waitCenter = false
    if (!dir && !waitCenter) {
      if (Math.abs(move.x) > Math.max(0.5, Math.abs(move.y))) dir = move.x > 0 ? right : left
      else if (Math.abs(move.y) > 0.5) dir = move.y > 0 ? down : up
    }
    const turn = dir !== direction
    direction = dir
    repeat -= dt
    const step = dir && (turn || repeat <= 0)
    if (step) repeat = turn ? 0.36 : 0.12
    if (scroll) (page.querySelector('pre') || page).scrollTop += scroll * dt * 550
    if (!step && !pressed && panel === page) return
    const controls = Array.from(
      page.querySelectorAll<HTMLElement>('button:enabled, input:enabled, select:enabled'),
    ).filter((el) => !el.closest('[hidden]'))
    if (!controls.length) return
    let i = document.activeElement instanceof HTMLElement ? controls.indexOf(document.activeElement) : -1
    if (i < 0)
      i = Math.max(
        0,
        controls.findIndex((el) => el.classList.contains('active')),
      )
    if (panel !== page) {
      panel = page
      controls[i].focus({ preventScroll: true })
    }
    if (pressed & (B | start)) {
      if (page.id !== 'home') page.querySelector<HTMLButtonElement>('.back')?.click()
      else if (menu.dataset.mode === 'pause') controls[0].click()
    } else if (pressed & A) {
      if (controls[i] instanceof HTMLSelectElement) adjust(controls[i], 1)
      else controls[i].click()
    } else if (step) {
      if (dir & (left | right)) adjust(controls[i], dir & right ? 1 : -1)
      else {
        const delta = dir & down ? 1 : -1
        if (controls.length === 1) (page.querySelector('pre') || page).scrollTop += delta * 80
        else controls[(i + delta + controls.length) % controls.length].focus()
      }
    }
  }

  function update(dt: number, playing: boolean) {
    if (!document.hasFocus()) return
    const pads = connected()
    if (index >= 0 && (!pads[index]?.connected || pads[index]?.mapping !== 'standard')) {
      const wasPlaying = active && playing && !sim.s.ending
      engaged = waitNeutral = false
      stop()
      last = 0
      index = -1
      if (wasPlaying) pause()
      return
    }
    let reading: ReturnType<typeof sample> | undefined
    for (const pad of pads) {
      if (!pad?.connected || pad.mapping !== 'standard') continue
      const current = pad.index === index
      const next = sample(pad, current ? last : 0)
      if (next.used || (current && !reading)) reading = next
      if (next.used && current) break
    }
    if (!reading) return
    const { pad, held, move, aim } = reading
    if (index !== pad.index) {
      clear()
      index = pad.index
      last = 0
    }
    const pressed = held & ~last
    last = held
    engaged = reading.used
    if (!engaged) waitNeutral = false
    if (!active) {
      if (!engaged || waitNeutral) return
      active = true
      document.documentElement.classList.add('pad')
      window.dispatchEvent(new Event('padactive'))
    }
    if (!playing || sim.s.ending) {
      if (moving || firing || focused) clear()
      if (!playing) menu(dt, held, pressed, move, aim.y)
      return
    }
    waitCenter = !!move.size
    if (pressed & start) {
      clear()
      pause()
      return
    }
    if (pressed & L3) sprint = true
    if (!move.size && !(held & L3)) sprint = false
    sim.moveStick(move.x, -move.y, sprint)
    moving = true

    // Accelerate only near the rim. Integrating the ramp keeps turn angles independent of frame rate.
    const rim = Math.max(0, (aim.size - 0.8) * 5)
    if (!rim) boost = 0
    if (aim.size) {
      const old = boost
      boost += (rim - boost) * (1 - Math.exp(-5 * dt))
      const extra = rim * dt - (boost - old) / 5
      const speed = (2.85 * dt + 1.65 * extra) * (0.18 + 0.82 * aim.size) * sensitivity()
      sim.turn(aim.x * speed, aim.y * speed * 0.72)
    }
    if (pressed & LT) focused = true
    if (focused && held & LT) sim.keys.add('KeyQ')
    else if (focused) {
      sim.keys.delete('KeyQ')
      focused = false
    }
    if (pressed & RT) {
      sim.fire(true)
      firing = true
    } else if (firing && !(held & RT)) {
      sim.fire(false)
      firing = false
    }
    if (pressed & A) sim.jump()
    if (pressed & X) sim.use()
    if (pressed & Y) sim.recall()
    if (pressed & LB) sim.rewind()
    if (pressed & RB) sim.surge()
  }
  return {
    update,
    clear,
    get active() {
      return active
    },
  }
}
