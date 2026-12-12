import { V, type Vec } from './art'

// Only the suit follows the recorded path. Machines, gates and loose cells keep advancing.
type Suit = { p: Vec; v: Vec; hp: number; charge: number; ground: boolean }
export function history(suit: Suit) {
  const step = 1 / 40,
    count = 161
  const path = Array.from({ length: count }, () => ({ p: V(), hp: 0, charge: 0, ground: false }))
  let head = 0,
    length = 0,
    acc = 0,
    remaining = 0,
    duration = 0,
    cooling = 0
  const at = (framesBack: number) => path[(head - 1 - framesBack + 2 * count) % count]
  function clear() {
    head = length = remaining = duration = cooling = acc = 0
  }
  function record(dt: number) {
    cooling = Math.max(0, cooling - dt)
    acc += dt
    if (acc < step) return
    acc -= step
    const p = path[head]
    p.p.copy(suit.p)
    p.hp = suit.hp
    p.charge = suit.charge
    p.ground = suit.ground
    head = (head + 1) % count
    length = Math.min(length + 1, count)
  }
  function begin() {
    if (remaining || cooling) return false
    let i = length - 1
    while (i > 0 && !at(i).ground) i--
    if (i < 20) return false
    remaining = duration = (i * step) / 5
    return true
  }
  function update(dt: number) {
    remaining = Math.max(0, remaining - dt)
    const frame = ((duration - remaining) * 5) / step
    const i = Math.round((duration * 5) / step)
    const floor = Math.min(i, Math.floor(frame))
    const a = at(floor),
      b = at(Math.min(i, floor + 1))
    suit.p.copy(a.p).lerp(b.p, frame - floor)
    suit.v.set(0, 0, 0)
    suit.hp = Math.max(suit.hp, a.hp)
    suit.charge = Math.max(suit.charge, a.charge)
    suit.ground = a.ground
    if (!remaining) {
      clear()
      cooling = 10
      return 0
    }
    return Math.sin((Math.PI * remaining) / duration)
  }
  return {
    get active() {
      return remaining > 0
    },
    get wait() {
      return Math.ceil(cooling)
    },
    clear,
    begin,
    update,
    record,
  }
}
