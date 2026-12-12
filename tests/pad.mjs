import assert from 'node:assert/strict'
import { createPad } from '../src/pad.ts'

const inputs = []
const sim = {
  s: { ending: 0 },
  keys: new Set(),
  moveStick(x, y, sprint) {
    sim.move = [x, y, sprint]
  },
  turn(x, y) {
    sim.yaw += x
    sim.pitch += y
  },
  yaw: 0,
  pitch: 0,
  fire: (value) => inputs.push(value ? 'start' : 'stop'),
  jump: () => inputs.push('jump'),
  use: () => inputs.push('use'),
  recall: () => inputs.push('recall'),
  surge: () => inputs.push('surge'),
  rewind: () => inputs.push('rewind'),
}
let playing = true,
  sensitivity = 1,
  pauses = 0,
  handoffs = 0

class Control extends EventTarget {
  constructor(action) {
    super()
    this.action = action
    this.classList = new Set()
    this.classList.contains = this.classList.has
  }
  click() {
    this.action?.()
  }
  focus() {
    document.activeElement = this
  }
  closest() {
    return null
  }
}
class Input extends Control {
  constructor(type) {
    super()
    this.type = type
    this.value = 0
    this.checked = false
  }
  stepUp(dir) {
    this.value += dir
  }
  click() {
    this.checked = !this.checked
  }
}
class Select extends Control {
  selectedIndex = 0
  options = [1, 2, 3]
}
const range = new Input('range'),
  select = new Select(),
  check = new Input('checkbox'),
  back = new Control(() => {
    page = home
  })
const changes = []
for (const el of [range, select]) el.addEventListener('input', () => changes.push(el))
function section(id, ...controls) {
  return {
    id,
    scrollTop: 0,
    querySelectorAll: () => controls,
    querySelector: (selector) => (selector === '.back' ? back : null),
  }
}
const manual = section('manual', back)
const settings = section('settings', range, select, check, back)
const resume = new Control(() => {
  playing = true
  pad.clear()
})
const home = section(
  'home',
  resume,
  new Control(() => {
    page = settings
  }),
  new Control(() => {
    page = manual
  }),
)
resume.classList.add('active')
let page = home
const menu = { dataset: { mode: 'pause' }, querySelector: () => page }
const classes = new Set()
classes.remove = classes.delete
Object.assign(globalThis, {
  HTMLElement: Control,
  HTMLInputElement: Input,
  HTMLSelectElement: Select,
  window: new EventTarget(),
  document: {
    documentElement: { classList: classes },
    hasFocus: () => true,
    getElementById: (id) => (id === 'menu' ? menu : null),
  },
})
window.addEventListener('padactive', () => handoffs++)
const pad = createPad(
  sim,
  () => {
    pauses++
    playing = false
    page = home
  },
  () => sensitivity,
)
const frame = (dt = 1 / 60) => pad.update(dt, playing)
const controller = {
  connected: true,
  mapping: 'standard',
  index: 1,
  axes: [0, 0, 0, 0],
  buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
}
function press(index, held = true) {
  controller.buttons[index].pressed = held
  frame()
}
function tap(index) {
  press(index)
  press(index, false)
}
function axes(...values) {
  controller.axes = values
  frame()
}
function close(value, expected) {
  assert(Math.abs(value - expected) < 1e-8, `${value} != ${expected}`)
}

frame()
navigator.getGamepads = () => {
  throw new Error('restricted')
}
frame()
const pads = [{ ...controller, index: 0, mapping: '', axes: [1, 1, 1, 1] }, controller]
navigator.getGamepads = () => pads
axes(0.11, 0.11, 0.08, -0.13)
assert.equal(pad.active, false)
assert.equal(sim.move, undefined)
assert.equal(sim.yaw, 0)
axes(0.12, -0.13, 0, 0)
assert(pad.active && classes.has('pad'))
assert(sim.move[0] > 0 && sim.move[0] < 0.02 && sim.move[1] > 0)
axes(1, -1, 0, 0)
close(sim.move[0], Math.SQRT1_2)
close(sim.move[1], Math.SQRT1_2)
tap(10)
assert(sim.move[2], 'sprint sticks after click')
axes(0, 0, 0, 0)
assert(!sim.move[2])
axes(0, -0.585, 0, 0)
close(sim.move[1], 0.5)
axes(0, 0, 0, -0.4)
assert(sim.pitch < 0)
assert.equal(sim.yaw, 0)

function sweep(hz, x = 1) {
  axes(0, 0, 0, 0)
  sim.yaw = 0
  controller.axes[2] = x
  for (let i = 0; i < hz; i++) frame(1 / hz)
  return sim.yaw
}
const full = sweep(30)
close(sweep(144), full)
assert(full > 3 && full < 5)
assert(sweep(60, 0.585) < 0.3 * full)
sensitivity = 1.5
close(sweep(60), full * sensitivity)
axes(0, 0, 0, 0)
controller.axes[2] = 1
sim.yaw = 0
frame()
const first = sim.yaw
frame()
assert(sim.yaw > first * 2)
axes(0, 0, 0, 0)
for (const button of [0, 2, 3, 4, 5]) {
  press(button)
  frame()
  press(button, false)
}
assert.deepEqual(inputs.splice(0), ['jump', 'use', 'recall', 'rewind', 'surge'])
for (const value of [0.26, 0.32, 0.27, 0.33, 0.22, 0]) {
  controller.buttons[7].value = value
  frame()
}
assert.deepEqual(inputs.splice(0), ['start', 'stop'])
assert.equal(handoffs, 1)

axes(0, -1, 0, 0)
press(6)
press(7)
assert(sim.keys.has('KeyQ'))
tap(9)
assert(!playing && !sim.keys.has('KeyQ'))
assert.deepEqual(sim.move, [0, 0, false])
assert.equal(document.activeElement, resume)
frame(0.5)
assert.equal(document.activeElement, resume, 'walking must not change the pause selection')
tap(9)
assert(playing)
frame()
press(7, false)
press(6, false)
assert.deepEqual(inputs.splice(0), ['start', 'stop'], 'release triggers before rearming on resume')

press(7)
press(6)
window.dispatchEvent(new Event('keydown'))
assert(!pad.active && !classes.has('pad') && !sim.keys.has('KeyQ'))
frame()
assert(!pad.active)
assert.deepEqual(inputs.splice(0), ['start', 'stop'])
press(7, false)
press(6, false)
axes(0, 0, 0, 0)
tap(2)
assert(pad.active)
assert.deepEqual(inputs.splice(0), ['use'])
window.dispatchEvent(new Event('pointerdown'))
assert(!pad.active)
press(7)
press(6)
pads[1] = null
frame()
assert(!playing && !pad.active && !sim.keys.has('KeyQ'))
assert.equal(pauses, 2)
assert.deepEqual(inputs.splice(0), ['start', 'stop'])
press(6, false)
press(7, false)
pads[1] = controller
frame()
assert(!pad.active)

tap(13)
assert.equal(document.activeElement, home.querySelectorAll()[1])
tap(0)
assert.equal(page, settings)
assert.equal(document.activeElement, range)
tap(15)
assert.equal(range.value, 1)
press(14)
frame(0.2)
assert.equal(range.value, 0)
frame(0.2)
assert.equal(range.value, -1)
press(14, false)
axes(0, 1, 0, 0)
axes(0, 0, 0, 0)
assert.equal(document.activeElement, select)
tap(14)
assert.equal(select.selectedIndex, 2)
tap(0)
assert.equal(select.selectedIndex, 0)
assert.deepEqual(changes, [range, range, range, select, select])
tap(13)
tap(0)
assert(check.checked)
tap(14)
assert(!check.checked)
tap(1)
assert.equal(page, home)
tap(12)
tap(0)
assert.equal(page, manual)
axes(0, 0, 0, 1)
assert(manual.scrollTop > 0)
axes(0, 0, 0, 0)
tap(1)
assert.equal(page, home)
tap(1)
assert(playing)
press(7)
press(6)
window.dispatchEvent(new Event('blur'))
assert(!sim.keys.has('KeyQ'))
assert.deepEqual(inputs.splice(0), ['start', 'stop'])
press(7, false)
press(6, false)
assert.deepEqual(inputs, [])
window.dispatchEvent(Object.assign(new Event('pointermove'), { movementX: 0, movementY: 0 }))
assert(pad.active)
window.dispatchEvent(Object.assign(new Event('pointermove'), { movementX: 1, movementY: 0 }))
assert(!pad.active)
pads[1] = null
frame()
assert(playing, 'removing an idle gamepad must not interrupt another input device')
pads[1] = controller
pads[0] = { ...controller, index: 0, axes: [0, 0, 0, 0], buttons: [{ pressed: true }] }
frame()
assert.deepEqual(inputs.splice(0), ['jump'])
pads[0].buttons[0].pressed = false
tap(2)
assert.deepEqual(inputs.splice(0), ['use'], 'the second standard controller can take over from an idle one')
sim.s.ending = 1
tap(0)
tap(9)
assert(playing)
assert.equal(inputs.length, 0)
console.log('Gamepad movement, response, actions, handoff, disconnect and menu checks passed')
