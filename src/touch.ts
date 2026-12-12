import { $, required } from './dom'
import type { game } from './game'

const icons = {
  pulse: 'M2 12h5l3-7 4 14 3-7h5M5 7a8.6 8.6 0 0 1 13-1M19 17a8.6 8.6 0 0 1-13 1',
  use: 'M7.5 12V5a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-7 7c-3 0-5-2-6.5-4l-3.5-6a1.7 1.7 0 0 1 2.8-1.6l2.2 2.5Z',
  jump: 'M4 20h16M6 9l6-6 6 6M6 16l6-6 6 6',
  focus: 'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M16 12a4 4 0 1 0-8 0 4 4 0 0 0 8 0Z',
  surge: 'M14 2 4.5 14h6L9 22l10.5-12h-7Z',
  rewind: 'M12 5 3 12l9 7ZM21 5l-9 7 9 7Z',
  recall: 'M3 4v5h5M3 9a9.3 9.3 0 0 1 18 2M8 13l6-3 6 3v6l-6 3-6-3ZM8 13l6 3 6-3m-6 3v6',
  pause: 'M8 5v14M16 5v14',
}
type Action = keyof typeof icons
type Finger = { action: Action | 'move' | 'look'; x: number; y: number }

export function createTouch(sim: ReturnType<typeof game>, pause: () => void, sensitivity: () => number) {
  const root = document.documentElement.classList
  const controls = document.createElement('div')
  controls.id = 'touchControls'
  controls.hidden = true
  controls.setAttribute('role', 'group')
  controls.setAttribute('aria-label', 'Touch controls')
  controls.innerHTML = `
    <div id="touchMove"><div id="touchStick" aria-hidden="true">
      <svg viewBox="0 0 100 100"><path d="M43 14l7-6 7 6M43 21l7-6 7 6M43 87l7 6 7-6M13 43l-6 7 6 7M87 43l6 7-6 7"/></svg>
      <i></i>
    </div></div>
    <div id="touchLook"></div>`
  $('hud').append(controls)
  const stick = $('touchStick'),
    knob = required(stick.querySelector('i')),
    timer = $('timer'),
    hint = $('action')
  const buttons = {} as Record<Action, HTMLButtonElement>
  for (const action of Object.keys(icons) as Action[]) {
    const b = document.createElement('button')
    b.type = 'button'
    b.dataset.action = action
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[action]}"/></svg><span>${action}</span>`
    // Assistive technologies can activate a button without a pointer.
    b.onclick = (event) => {
      if (event.detail === 0 && playing && active) {
        press(action)
        if (action === 'pulse') sim.fire(false)
      }
    }
    buttons[action] = b
    controls.append(b)
  }
  buttons.focus.setAttribute('aria-pressed', 'false')
  buttons.pause.setAttribute('aria-label', 'Pause')
  const fingers = new Map<number, Finger>()
  let playing = false,
    active = false,
    focused = false,
    running = false,
    radius = 0,
    charge = -1

  function focus(on: boolean) {
    focused = on
    if (on) sim.keys.add('KeyQ')
    else sim.keys.delete('KeyQ')
    buttons.focus.setAttribute('aria-pressed', String(on))
  }
  function press(action: Action) {
    if (action === 'pulse') sim.fire(true)
    else if (action === 'focus') focus(!focused)
    else if (action === 'pause') pause()
    else sim[action]()
  }
  function release(id: number) {
    const finger = fingers.get(id)
    if (!finger) return
    fingers.delete(id)
    if (controls.hasPointerCapture(id)) controls.releasePointerCapture(id)
    const { action } = finger
    if (action === 'move') {
      sim.moveStick(0, 0, false)
      running = false
      stick.classList.remove('tracking', 'running')
      knob.style.transform = ''
    } else if (action !== 'look') {
      buttons[action].classList.remove('held')
      if (action === 'pulse') sim.fire(false)
    }
  }
  function clear() {
    for (const id of fingers.keys()) release(id)
    if (focused) focus(false)
  }
  function activate(on: boolean) {
    if (active === on) return
    active = on
    root.toggle('touch', on)
    if (!on) clear()
    else update()
  }
  function down(e: PointerEvent) {
    if (e.pointerType === 'mouse') {
      activate(false)
      return
    }
    if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return
    activate(true)
    if (!playing || sim.s.ending || !sim.s.hp) return
    e.preventDefault()
    const button = e.target instanceof Element && e.target.closest<HTMLButtonElement>('#touchControls button')
    const action = button
      ? (button.dataset.action as Action)
      : e.clientX < innerWidth * 0.45
        ? 'move'
        : 'look'
    for (const f of fingers.values()) if (f.action === action) return
    fingers.set(e.pointerId, { action, x: e.clientX, y: e.clientY })
    try {
      controls.setPointerCapture(e.pointerId)
    } catch {
      // Some WebKit versions end a contact before capture. Document listeners still handle its release.
    }
    if (action === 'move') {
      radius = stick.offsetWidth / 2
      stick.style.setProperty('--origin-x', `${e.clientX}px`)
      stick.style.setProperty('--origin-y', `${e.clientY}px`)
      stick.classList.add('tracking')
    } else if (action !== 'look') {
      buttons[action].classList.add('held')
      press(action)
    }
  }
  function move(e: PointerEvent) {
    const f = fingers.get(e.pointerId)
    if (!f) return
    const dx = e.clientX - f.x,
      dy = e.clientY - f.y
    if (f.action === 'move') {
      const length = Math.hypot(dx, dy),
        reach = length / radius,
        x = dx / (length || 1),
        y = dy / (length || 1)
      // A radial dead zone preserves diagonal speed. Hysteresis keeps sprint steady near the rim.
      running = reach >= (running ? 0.89 : 1.06)
      const strength = Math.min(1, Math.max(0, (reach - 0.09) / 0.62))
      sim.moveStick(x * strength, -y * strength, running)
      const distance = radius * Math.min(reach, 0.7 + 0.18 * Math.min(1, reach - 0.7))
      knob.style.transform = `translate3d(${x * distance}px,${y * distance}px,0)`
      stick.classList.toggle('running', running)
    } else if (f.action === 'look' || f.action === 'pulse') {
      const angle = (2.4 * sensitivity()) / Math.max(340, Math.min(630, innerWidth, innerHeight))
      sim.turn(dx * angle, dy * angle)
      f.x = e.clientX
      f.y = e.clientY
    }
  }
  function label(key: Action, value: string) {
    const span = required(buttons[key].lastElementChild)
    if (span.textContent !== value) span.textContent = value
  }
  function update() {
    if (!active || !playing) return
    const { s } = sim
    if (!s.hp || s.ending) {
      clear()
      return
    }
    if (focused && !sim.keys.has('KeyQ')) focus(false)
    const target = hint.dataset.hint ?? ''
    label('pulse', s.held >= 0 ? 'Throw' : 'Pulse')
    label(
      'use',
      s.held >= 0 ? 'Drop' : target.startsWith('Pull') ? 'Pull' : target.startsWith('Read') ? 'Read' : 'Use',
    )
    buttons.use.classList.toggle('ready', !!target)
    const hidden = (s.section !== 0 && s.section !== 2) || sim.items[s.section / 2].locked
    if (buttons.recall.hidden !== hidden) buttons.recall.hidden = hidden
    const wait = timer.textContent || 'REWIND'
    label('rewind', wait)
    buttons.rewind.classList.toggle('charging', wait !== 'REWIND')
    const level = Math.min(100, Math.floor((s.charge * 100) / 0.99))
    if (charge !== level) {
      charge = level
      buttons.surge.classList.toggle('charging', level < 100)
      buttons.surge.style.setProperty('--charge', `${level}%`)
    }
  }

  document.addEventListener('pointerdown', down, true)
  document.addEventListener('pointermove', move, true)
  document.addEventListener('pointerup', (e) => release(e.pointerId), true)
  document.addEventListener('pointercancel', (e) => release(e.pointerId), true)
  controls.addEventListener('lostpointercapture', (e) => {
    if (e.target === controls) release(e.pointerId)
  })
  window.addEventListener('padactive', () => activate(false))
  window.addEventListener('blur', clear)
  window.addEventListener('pagehide', clear)
  window.addEventListener('resize', clear)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clear()
  })
  activate(matchMedia('(pointer: coarse)').matches)
  return {
    update,
    clear,
    get active() {
      return active
    },
    setPlaying(on: boolean) {
      playing = on
      controls.hidden = !on
      if (on) update()
      else clear()
    },
  }
}
