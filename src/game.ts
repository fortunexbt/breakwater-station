import * as T from 'three'
import { V, clamp, lit, cyan, amber, white, type Vec, type Surfaces } from './art'
import { $, required } from './dom'
import { damageSystem, type Ruins } from './damage'
import { createRupture } from './rupture'
import { createFlux } from './flux'
import { link } from './effects'
import { history } from './rewind'
import { aim, look, range, step } from './motion'
import { createPhysics, physicsStep } from './physics'
import { station } from './station'
import { mechanisms } from './mechanisms'
import type { Soundscape } from './audio'

const sectors = ['Landfall', 'Turbine hall', 'North span', 'The array']
const intros = [
  'The tide’s stopped again. Get that blue cell to the door.',
  'If you get hit, rewind. Your suit rolls back four seconds.',
  'Get close to the edge. Pull the cell across the gap.',
  'Break the satellites first. Then hit the centre.',
]
const logs = [
  'Test 83. For one minute, twenty-three seconds, the sea rose into the sky. Then the minute started over.',
  'The launch just called in. Same twelve survivors. Same broken radio. I’ve answered them forty times.',
  'RETURN lets the wave hit. REPEAT gives the launch another chance. This time I left them a message in the buoy.',
]

const text = (el: Element, t: string) => {
  if (el.textContent !== t) el.textContent = t
}
export type Save = { section: number; logs: number; ruins?: Ruins }
export function game(
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  m: Surfaces,
  sound: Soundscape,
  save: (s: Save) => void,
  complete: (outcome: number) => void,
) {
  const stationData = station(scene, m)
  const { solid, floors, gates, flash, span, bridge } = stationData
  const rig = mechanisms(scene)
  const { cells, foes, nodes, switches, choices, terminals, bullets, shield, burst } = rig
  const flux = createFlux(scene)
  const muzzle = V()
  const dynamics = createPhysics(scene, stationData, cells, sound)
  const { items } = dynamics
  const damage = damageSystem(scene, stationData, dynamics, m, sound)
  const array = createRupture(scene, m)
  let ruins: Ruins | undefined,
    breached = false
  const contactLock = new Float32Array(items.length)
  const destination = V(),
    lateral = V(),
    zeroVelocity = V()
  let remainder = 0
  const boss = foes[5]
  const links = nodes.map(() => link(scene))
  const player = {
    p: V(),
    v: V(),
    yaw: 0,
    pitch: 0,
    hp: 100,
    ground: true,
    held: -1,
    charge: 1,
    walk: 0,
    kick: 0,
    trauma: 0,
    section: 0,
    logs: 0,
    time: 0,
    ending: 0,
    release: 0,
    indoor: 0,
    focus: 0,
    echo: 0,
  }
  for (const moving of [
    ...cells.map((c) => c.root),
    ...nodes.map((n) => n.root),
    ...gates.map((g) => g.k),
    bridge,
  ]) {
    moving.traverse((part) => {
      part.castShadow = false
    })
  }
  const reel = history(player)
  const s = player,
    keys = new Set<string>()
  const ray = new T.Ray(),
    move = V(),
    impact = V()
  const { p, v } = s
  let cooldown = 0,
    stagger = 0,
    hit = 0,
    heal = 0,
    foot = 0,
    stride = 0,
    noticeTime = 0,
    radioTime = 0,
    sync = 0,
    elapsed = 0,
    death = 0,
    air = 0
  let recoil = 0,
    attack = false,
    queuedJump = 0,
    gate2 = false,
    bridgeProgress = 0
  let motion = true
  const ui = {
    radio: $('radio'),
    msg: $('notice'),
    action: $('action'),
    info: $('corner'),
    marker: $('marker'),
    hp: $('hp'),
    meter: $('meter').firstElementChild as HTMLElement,
    boss: $('boss'),
    bar: required($('boss').querySelector('i')),
    zone: $('zone'),
    task: $('task'),
    reticle: $('reticle'),
  }
  function notice(t: string, d = 2.2) {
    noticeTime = d
    text(ui.msg, t)
  }
  function radio(id: string, t: string, name = 'MARA', d = 6.3) {
    radioTime = d
    text(required(ui.radio.firstElementChild), name)
    text(required(ui.radio.lastElementChild), t)
    sound.transmission(id)
  }
  function snapshot() {
    return { section: s.section, logs: s.logs, ruins }
  }
  function checkpoint(i: number, initial = false) {
    reel.clear()
    s.echo = 0
    s.section = i
    elapsed = 0
    s.hp = 100
    s.charge = 1
    if (!initial) {
      ruins = damage.snapshot()
      save(snapshot())
      notice('Checkpoint saved')
      sound.play('checkpoint')
    }
    radio(['deck', 'hall', 'bridge', 'array'][i], intros[i])
    for (const f of foes)
      if (f.section < i) {
        f.health = 0
        f.root.visible = false
      }
    for (const b of bullets) {
      b.life = 0
      b.root.visible = false
    }
    text(ui.zone, `0${i + 1}   /   ${sectors[i]}`)
  }
  function door(i: number, y: number) {
    const gate = gates[i]
    gate.k.position.y = y
    gate.block.min.y = y
    gate.block.max.y = y + 4
    gate.lamp.material = lit(y > 0.1 ? cyan : amber)
  }
  function extend(spanProgress: number) {
    bridgeProgress = spanProgress
    bridge.position.z = -32 - 6 * bridgeProgress
    bridge.position.y = spanProgress < 0.99 ? -0.034 : 0
    span.min.z = bridge.position.z - 3.05
    span.max.z = bridge.position.z + 3.05
  }
  function breaker(i: number, on: boolean) {
    switches[i].on = on
    switches[i].lamp.material = lit(on ? cyan : amber, 4)
    switches[i].glow.material.color.set(on ? cyan : amber)
  }
  function reset(load: Save) {
    const i = load.section
    Object.assign(s, {
      yaw: 0,
      pitch: -0.062,
      held: -1,
      walk: 0,
      kick: 0,
      trauma: 0,
      time: 0,
      logs: load.logs,
      ground: true,
      ending: 0,
      release: 0,
      indoor: i === 1 ? 1 : 0,
      focus: 0,
    })
    s.p.set(0, 0, [13, -6.8, -28.5, -55.4][i])
    s.v.set(0, 0, 0)
    death =
      cooldown =
      stagger =
      hit =
      heal =
      foot =
      stride =
      noticeTime =
      radioTime =
      sync =
      air =
      queuedJump =
      recoil =
        0
    clear()
    gate2 = i > 1
    for (let n = 0; n < 2; n++) {
      door(n, i > n ? 4 : 0)
      breaker(n, gate2)
      cells[n].locked = i > n * 2
    }
    extend(i > 2 ? 1 : 0)
    remainder = 0
    ruins = load.ruins
    damage.reset(ruins)
    breached = damage.breached
    array.reset()
    rig.particles(1)
    flash.intensity = 0
    contactLock.fill(0)
    dynamics.reset(s.p)
    dynamics.present()
    for (const [j, t] of terminals.entries())
      t.light.material = s.logs & (1 << j) ? lit(amber) : lit(white, 3)
    for (const [j, f] of foes.entries()) {
      f.health = j === 5 ? 14 : 3
      f.delay = 1.7 + (j % 3) * 1.1
      f.root.position.copy(f.home)
      f.root.visible = true
    }
    for (const n of nodes) {
      n.hp = 3
      n.root.visible = true
    }
    checkpoint(i, true)
    flux.reset()
    $('fade').style.opacity = '0'
    camera.fov = 68
    camera.updateProjectionMatrix()
    scramble(0)
    aimCamera(0)
    mechanics(0)
    display()
  }
  let stickX = 0,
    stickForward = 0,
    stickFast = false
  function moveStick(x: number, forward: number, sprint: boolean) {
    stickX = x
    stickForward = forward
    stickFast = sprint
  }
  function clear() {
    keys.clear()
    moveStick(0, 0, false)
    attack = false
    queuedJump = 0
  }
  function turn(dx: number, dy: number) {
    if (s.ending || death) return
    s.yaw -= dx * (1 - 0.5 * s.focus)
    s.pitch = clamp(s.pitch - dy * (1 - 0.5 * s.focus), -1.42, 1.42)
  }
  function aimCamera(dt: number) {
    const wobble = motion ? Math.sin(stride * 2) * s.walk * 0.031 : 0
    camera.position.copy(p)
    camera.position.y += 1.64 + wobble
    const shake = motion ? s.trauma * 0.033 : 0
    look(
      camera,
      s.yaw + Math.sin(s.time * 84) * shake,
      s.pitch + (motion ? recoil * 0.027 : 0),
      Math.sin(s.time * 71) * shake,
    )
    s.focus = T.MathUtils.damp(s.focus, keys.has('KeyQ') ? 1 : 0, 14, dt)
    const fov =
      68 +
      15 * clamp((1.15 - camera.aspect) / 0.67, 0, 1) -
      s.focus * 28 +
      (motion ? Math.max(0, s.walk - 0.72) * 13 : 0)
    if (Math.abs(camera.fov - fov) > 0.025) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
    ray.origin.copy(camera.position)
    camera.getWorldDirection(ray.direction)
  }
  function walk(dt: number) {
    const key = (a: string) => +keys.has(a)
    turn((key('ArrowRight') - key('ArrowLeft')) * dt * 1.95, (key('ArrowDown') - key('ArrowUp')) * dt * 1.36)
    const fast = stickFast || keys.has('ShiftLeft') || keys.has('ShiftRight')
    move
      .set(key('KeyD') - key('KeyA') + stickX, 0, key('KeyS') - key('KeyW') - stickForward)
      .clampLength(0, 1)
    move.applyAxisAngle(V(0, 1, 0), s.yaw).multiplyScalar((fast ? 7.25 : 4.54) * (1 - 0.5 * s.focus))
    const a = 1 - Math.exp(-dt * (s.ground ? 17 : 4))
    v.x += (move.x - v.x) * a
    v.z += (move.z - v.z) * a
    if (s.ground) air = 0
    else air += dt
    if (queuedJump > 0 && air < 0.065) {
      v.y = 6.45
      s.ground = false
      air = 1
      queuedJump = 0
      sound.play('jump')
    }
    queuedJump -= dt
    v.y -= 18.5 * dt
    const prev = v.y
    s.ground = step(p, v, dt, 0.32, 1.8, solid, floors)
    if (s.ground && prev < -4.5) sound.play('land')
    const dist = Math.hypot(v.x, v.z) * dt
    s.walk = T.MathUtils.damp(s.walk, s.ground ? Math.min(1, dist / dt / 7) : 0, 11, dt)
    if (s.ground) {
      foot += dist
      stride += dist * 1.9
    }
    if (foot > 1.82) {
      sound.play('step')
      foot = 0
    }
    if (p.y < -4.7) hurt(200)
    if (s.section === 0 && p.z < -6.25) {
      if (!cells[0].locked) {
        cells[0].locked = true
        dynamics.restore(0)
        if (s.held === 0) s.held = -1
      }
      checkpoint(1)
    }
    if (s.section === 1 && p.z < -28.15) checkpoint(2)
    if (s.section === 2 && p.z < -54.7) checkpoint(3)
    const inside = T.MathUtils.smoothstep(-p.z, 4.4, 8) * (1 - T.MathUtils.smoothstep(-p.z, 24, 28.5))
    s.indoor = T.MathUtils.damp(s.indoor, inside, 5, dt)
  }
  function target() {
    if (s.held !== -1) return { kind: 'held', i: s.held, label: 'Drop' }
    const limit = range(ray, solid)
    for (const [i, t] of terminals.entries()) {
      if (aim(ray, t.pos, 0.78, Math.min(limit, 3.8)) < Infinity)
        return { kind: 'log', i, label: `Read station log  0${i + 1}` }
    }
    if (boss.health <= 0 && s.section === 3) {
      for (const [i, c] of choices.entries())
        if (aim(ray, c.pos, 1.25, Math.min(limit + 0.7, 3.7)) < Infinity)
          return {
            kind: 'end',
            i,
            label: i === 0 ? 'Return to real time' : 'Repeat the last 83 seconds',
          }
    }
    for (const [i, c] of cells.entries()) {
      if (c.locked || s.section !== i * 2) continue
      const d = aim(ray, c.root.position, 0.91, Math.min(limit + 0.2, 11))
      if (d < Infinity || c.root.position.distanceTo(ray.origin) < 2.05)
        return { kind: 'cell', i, label: 'Pull power cell' }
    }
    for (let i = cells.length; i < items.length; i++) {
      if (aim(ray, items[i].root.position, 0.52, Math.min(limit + 0.1, 10)) < Infinity)
        return { kind: 'cell', i, label: 'Pull cargo' }
    }
  }
  function use() {
    if (death || s.ending || reel.active) return
    aimCamera(0)
    const t = target()
    if (!t) {
      notice('No link   /   Aim at a cell or terminal', 1.45)
      return
    }
    switch (t.kind) {
      case 'held':
        s.held = -1
        sound.play('throw')
        break
      case 'cell':
        s.held = t.i
        sound.play('grab')
        break
      case 'log':
        s.logs |= 1 << t.i
        terminals[t.i].light.material = lit(amber)
        save(snapshot())
        radio(`log${t.i + 1}`, logs[t.i], `LOG 0${t.i + 1}`, 9)
        break
      case 'end':
        s.ending = t.i + 1
        clear()
        sound.play('finish')
        radioTime = 0
        camera.getWorldDirection(impact)
        break
    }
  }
  function rewind() {
    if (death || s.ending || reel.active) return
    if (!reel.begin()) {
      notice(reel.wait ? 'Rewind charging' : 'Recording suit history', 1)
      return
    }
    if (s.held !== -1) {
      s.held = -1
    }
    flux.reset()
    attack = false
    queuedJump = 0
    stagger = 1.35
    notice('Rewinding suit', 0.8)
    sound.play('rewind')
  }
  function recall() {
    const cellIndex = s.section === 0 ? 0 : 1
    if ((s.section !== 0 && s.section !== 2) || cells[cellIndex].locked) return
    s.held = -1
    dynamics.restore(cellIndex)
    notice('Cell recalled')
    sound.play('grab')
  }
  function mechanics(dt: number) {
    if (s.held !== -1) {
      ray.at(Math.max(1.05, Math.min(range(ray, solid) - 0.56, 2.7)), destination)
      destination.addScaledVector(lateral.setFromMatrixColumn(camera.matrixWorld, 0), -0.54)
      destination.y = Math.max(0.56, destination.y - 0.28)
      if (items[s.held].root.position.distanceToSquared(p) > 196) {
        s.held = -1
        notice('Magnetic link lost')
      }
    }
    damage.contact(s.held, dt)
    if (!breached && damage.breached) {
      breached = true
      if (s.section === 0 && !cells[0].locked)
        radio('breach', 'That works too. Through the wall, before the machines wake up.', 'MARA', 4)
    }
    dynamics.advance(p, s.held, destination, dt, reel.active)
    for (const [i, c] of cells.entries()) {
      const pos = c.root.position
      c.ring.visible = c.glow.visible = !c.locked
      c.ring.position.y = 1 + 0.09 * Math.sin(s.time * 3)
      c.ring.rotation.z = s.time
      if (c.locked) continue
      if (pos.y < -3) {
        if (s.held === i) s.held = -1
        dynamics.restore(i)
        notice('Cell recovered')
      }
      if (pos.distanceTo(c.socket) < 1.76 && s.section === i * 2) {
        c.locked = true
        if (s.held === i) s.held = -1
        dynamics.restore(i)
        sound.at('snap', c.socket)
        sound.at(i ? 'lift' : 'door', c.socket)
        burst(pos, 42)
        flux.shock(pos, 1.35, false)
        notice(i ? 'Span extending' : 'Airlock open')
      }
    }
    for (let i = 0; i < 2; i++) {
      if ((i === 0 ? cells[0].locked : gate2) && gates[i].k.position.y < 4)
        door(i, Math.min(4, gates[i].k.position.y + 2.55 * dt))
    }
    if (cells[1].locked && bridgeProgress < 1) extend(Math.min(1, bridgeProgress + dt * 0.42))
    if (sync > 0 && !gate2) {
      sync -= dt
      if (sync <= 0) {
        breaker(0, false)
        breaker(1, false)
        notice('Breakers reset')
      }
    }
    for (const c of choices) c.lamp.visible = c.glow.visible = boss.health <= 0
  }
  function hurt(amount: number) {
    if (death || s.ending || (stagger > 0 && amount < 100)) return
    s.hp = Math.max(0, s.hp - amount)
    s.trauma = 1
    heal = 4
    stagger = 0.5
    sound.play('hurt')
    if (s.hp > 0 && s.hp < 55 && !reel.wait) notice('Rewind to recover health', 2)
    if (!s.hp) {
      death = 1.25
      clear()
      sound.play('death')
      notice('Signal lost   /   Restoring checkpoint', 1.2)
    }
  }
  const alive = () => foes.filter((f) => f.section === s.section && f.health > 0)
  const shielded = () => nodes.some((n) => n.hp > 0)
  function strike(f: typeof boss, amount: number) {
    if (f === boss && shielded()) {
      notice('Shield active   /   Pulse the orbiting nodes', 1.3)
      sound.at('spark', f.root.position)
      return
    }
    f.health -= amount
    hit = 0.14
    burst(f.root.position, 12)
    if (f.health > 0) {
      sound.at('spark', f.root.position)
      return
    }
    f.root.visible = false
    sound.at('break', f.root.position)
    burst(f.root.position, 55, 1.34)
    flux.shock(f.root.position, f === boss ? 4 : 1.75, true)
    dynamics.scatter(f.root.position, f === boss ? 2.45 : 1)
    if (f === boss) {
      array.trigger()
      s.trauma = 0.76
      damage.topple(3)
      damage.wave(f.root.position, 7.3)
      for (const b of bullets) {
        b.life = 0
        b.root.visible = false
      }
      radio(
        'choice',
        'Two switches. RETURN ends the loop and the wave comes down. REPEAT buys the launch another 83 seconds.',
        'MARA',
        9,
      )
      s.hp = 100
    } else if (!alive().length && s.section === 1)
      radio('clear', 'Both breakers are live now. Hit the two orange discs before they reset.')
  }
  function hitNode(node: (typeof nodes)[number], amount: number) {
    node.hp = Math.max(0, node.hp - amount)
    hit = 0.14
    sound.at(node.hp ? 'spark' : 'break', node.root.position)
    if (!node.hp) {
      burst(node.root.position, 38)
      dynamics.scatter(node.root.position, 0.7)
      flux.shock(node.root.position, 1.48, true)
      node.root.visible = false
      if (!shielded()) notice('Core exposed')
    }
  }
  function surge() {
    if (s.ending || reel.active || death) return
    if (s.charge < 0.99) {
      notice('Surge needs a full charge', 1.8)
      return
    }
    aimCamera(0)
    s.held = -1
    attack = false
    let d = range(ray, [...solid, ...floors])
    for (const f of alive()) d = Math.min(d, aim(ray, f.root.position, f === boss ? 1.68 : 0.93, d))
    for (const c of items) if (!c.locked) d = Math.min(d, aim(ray, c.root.position, 0.43, d))
    if (s.section === 3) for (const n of nodes) if (n.hp) d = Math.min(d, aim(ray, n.root.position, 0.95, d))
    const center = ray.at(damage.strike(ray, d, true) ?? Math.min(23, d), V())
    damage.wave(center, 5.25)
    for (const f of alive()) if (f.root.position.distanceTo(center) < 5) strike(f, 3)
    if (s.section === 3)
      for (const n of nodes) if (n.hp && n.root.position.distanceTo(center) < 3.15) hitNode(n, 3)
    for (const b of bullets)
      if (b.life > 0 && b.root.position.distanceToSquared(center) < 28) {
        b.life = 0
        b.root.visible = false
      }
    s.charge = 0
    cooldown = 0.48
    recoil = s.kick = 1
    impact.copy(center)
    burst(center, 64, 1.42)
    flux.shock(center, 3.8, false)
    sound.play('surge')
    notice('Surge released', 0.95)
  }
  function tap() {
    if (cooldown <= 0 && !death && !s.ending && !reel.active) {
      aimCamera(0)
      pulse()
    }
  }
  function pulse() {
    if (s.held !== -1) {
      const item = items[s.held]
      const path = ray.at(12, V()).sub(item.root.position).normalize()
      dynamics.fling(s.held, path, v)
      s.held = -1
      sound.play('throw')
      cooldown = 0.36
      s.kick = 1
      return
    }
    if (s.charge < 0.14 || cooldown > 0 || reel.active) return
    s.charge = Math.max(0, s.charge - 0.14)
    cooldown = 0.195
    s.kick = recoil = 1
    sound.play('pulse')
    let dist = range(ray, [...solid, ...floors])
    let resolve: (() => void) | undefined
    const match = (center: Vec, r: number, fn: () => void) => {
      const d = aim(ray, center, r, dist)
      if (d < dist) {
        dist = d
        resolve = fn
      }
    }
    if (s.section === 1 && !gate2)
      for (const [i, br] of switches.entries())
        match(br.pos, 0.98, () => {
          if (alive().length) {
            notice('Clear the hall first')
            return
          }
          breaker(i, true)
          sync = 9
          sound.at('snap', br.pos)
          hit = 0.13
          if (switches.every((b) => b.on)) {
            gate2 = true
            sync = 0
            sound.play('door')
            notice('North span unlocked')
          }
        })
    for (const f of alive()) match(f.root.position, f === boss ? 1.68 : 0.93, () => strike(f, 1))
    if (s.section === 3)
      for (const node of nodes) if (node.hp) match(node.root.position, 0.95, () => hitNode(node, 1))
    for (const b of bullets)
      if (b.life > 0)
        match(b.root.position, 0.32, () => {
          b.life = 0
          b.root.visible = false
          sound.play('spark')
        })
    for (let i = 0; i < items.length; i++) {
      if (!items[i].locked) match(items[i].root.position, 0.42, () => dynamics.push(i, ray.direction))
    }
    if (resolve) resolve()
    else {
      const destroyed = damage.strike(ray, dist)
      if (destroyed !== undefined) {
        dist = destroyed
        hit = 0.11
      }
    }
    ray.at(dist, impact)
    if (dist < 60) {
      burst(impact, 7, 0.6)
      flux.shock(impact, 0.36, false)
    }
  }
  function shoot(source: Vec, speed: number, angle = 0) {
    const b = bullets.find((o) => o.life <= 0)
    if (!b) return
    b.life = 5
    b.root.visible = true
    b.root.position.copy(source)
    b.v
      .copy(ray.origin)
      .sub(source)
      .normalize()
      .applyAxisAngle(V(0, 1, 0), angle)
      .multiplyScalar(speed)
  }
  function scramble(dt: number) {
    for (const [i, f] of foes.entries()) {
      f.root.visible =
        f.health > 0 &&
        (f.section === 1 ? gates[0].k.position.y > 0 || damage.breached : gates[1].k.position.y > 0)
      if (!f.root.visible) continue
      const t = s.time * 0.91 + i * 4.2,
        k = f.root.position,
        isBoss = f === boss
      k.x = f.home.x + Math.sin(t) * (isBoss ? 1.66 : 1.26)
      k.y = f.home.y + Math.cos(1.42 * t) * 0.46
      k.z = f.home.z + Math.sin(t * 1.54) * (isBoss ? 0.94 : 1.82)
      const active = s.section === f.section && Math.abs(k.z - p.z) < 60
      f.root.lookAt(p.x, p.y + 1.36, p.z)
      if (active) {
        f.delay -= dt
        for (const [idx, c] of items.entries()) {
          if (
            !c.locked &&
            s.held !== idx &&
            s.time >= contactLock[idx] &&
            c.v.lengthSq() > 36 &&
            c.root.position.distanceToSquared(k) < (isBoss ? 3.5 : 1.28)
          ) {
            contactLock[idx] = s.time + 0.36
            strike(f, 4)
            dynamics.fling(idx, c.root.position.clone().sub(k).normalize().multiplyScalar(0.35), zeroVelocity)
            break
          }
        }
        if (f.health <= 0) continue
        if (f.delay <= 0) {
          const count = isBoss ? 2 : 0
          for (let j = -count; j <= count; j++) shoot(k, isBoss ? 10 : 7.7, j * 0.161)
          f.delay = isBoss ? (shielded() ? 2.45 : 1.75) : 3.25 + 0.4 * i
          sound.at('alarm', k)
        }
      }
      f.animate(s.time + i, active ? clamp(1 - f.delay, 0, 1) : 0)
    }
    shield.visible = boss.root.visible && shielded()
    shield.position.copy(boss.root.position)
    shield.rotation.y = s.time * 0.68
    for (const [i, n] of nodes.entries()) {
      n.root.visible = boss.root.visible && n.hp > 0
      if (!n.root.visible) {
        links[i](boss.root.position, n.root.position, false, 0)
        continue
      }
      const a = s.time * 0.47 + 2.0944 * i
      n.root.position
        .copy(boss.root.position)
        .add(V(Math.cos(a) * 3.94, Math.sin(a) * 2.65, 1.35 + Math.sin(a * 2)))
      n.root.rotation.z = a * 1.9
      links[i](boss.root.position, n.root.position, n.hp > 0, s.time + i)
    }
    for (const b of bullets) {
      if (b.life <= 0) continue
      const bp = b.root.position
      b.life -= dt
      bp.addScaledVector(b.v, dt)
      if (Math.hypot(bp.x - p.x, bp.z - p.z) < 0.57 && bp.y > p.y - 0.1 && bp.y < p.y + 1.93) {
        hurt(s.section === 3 ? 19 : 15)
        b.life = 0
      } else if (bp.y < 0 || solid.some((w) => w.containsPoint(bp))) {
        b.life = 0
        damage.strike(new T.Ray(bp.clone().addScaledVector(b.v, -0.025), b.v.clone().normalize()), 0.31)
      }
      if (b.life <= 0) {
        b.root.visible = false
        burst(bp, 8, 0.6)
      }
    }
  }
  function display() {
    const status = target(),
      enemies = alive()
    ui.radio.hidden = radioTime <= 0
    ui.msg.hidden = noticeTime <= 0
    text($('timer'), reel.wait ? `${reel.wait}s` : 'REWIND')
    $('surge').style.opacity = s.charge >= 0.99 ? '1' : '.38'
    text(ui.hp, Math.ceil(s.hp).toString())
    ui.meter.style.width = `${s.hp}%`
    ui.meter.style.background = s.hp > 32 ? 'var(--ice)' : 'var(--fire)'
    const label = status?.label ?? ''
    const input = document.documentElement.classList.contains('touch')
      ? 'touch'
      : document.documentElement.classList.contains('pad')
        ? 'pad'
        : 'keys'
    if (ui.action.dataset.hint !== label || ui.action.dataset.input !== input) {
      ui.action.dataset.input = input
      text($('surgeKey'), input === 'pad' ? 'RB' : 'G')
      text($('rewindKey'), input === 'pad' ? 'LB' : 'T')
      ui.action.dataset.hint = label
      ui.action.replaceChildren()
      const hint = (code: string, action: string) => {
        const key = document.createElement('kbd')
        key.textContent = code
        ui.action.append(key, document.createTextNode(action))
      }
      if (input === 'touch') {
        ui.action.textContent = status?.kind === 'held' ? 'Drop or throw' : label
      } else {
        if (label) hint(input === 'pad' ? 'X' : 'E', label)
        if (status?.kind === 'held') hint(input === 'pad' ? 'RT' : 'F', 'Throw')
      }
    }
    text(ui.info, s.logs ? `LOGS  ${[1, 2, 4].filter((i) => s.logs & i).length} / 3` : '')
    ui.reticle.classList.toggle('hit', hit > 0)
    ui.boss.hidden = s.section !== 3 || boss.health <= 0
    ui.bar.style.width = `${((Math.max(0, boss.health) + nodes.reduce((n, x) => n + x.hp, 0)) / 23) * 100}%`
    let task = '',
      dest: Vec | undefined
    if (s.section === 0 || s.section === 2) {
      const i = s.section / 2,
        c = cells[i]
      if (s.section === 0 && damage.breached && !c.locked) {
        task = 'Enter through the breach'
        dest = V(-3.8, 1.3, -5.7)
      } else if (!c.locked) {
        task =
          s.held === i
            ? 'Carry the cell to the socket'
            : i
              ? 'Pull the cell across the gap'
              : 'Pick up the power cell'
        dest = s.held === i ? c.socket : c.root.position
        if (s.held < 0 && elapsed > 16)
          task +=
            input === 'touch' ? '  ·  Tap Recall' : input === 'pad' ? '  ·  Y to recall' : '  ·  R to recall'
      } else {
        task = i
          ? bridgeProgress < 1
            ? 'Wait for the bridge'
            : 'Cross to the array'
          : 'Enter the turbine hall'
        dest = V(0, 1.25, i ? -55 : -7)
      }
    } else if (s.section === 1) {
      if (enemies.length) {
        task = `Disable the drones  ·  ${enemies.length} left`
        dest = enemies[0].root.position
      } else if (!gate2) {
        task = sync > 0 ? `Pulse the next breaker  ·  ${sync.toFixed(1)} s` : 'Pulse both breakers within 9 s'
        dest = switches.find((b) => !b.on)?.pos
      } else {
        task = 'Reach the north span'
        dest = V(0, 1, -29)
      }
    } else {
      if (shielded()) {
        task = 'Break the three orbiting nodes'
        dest = nodes.find((n) => n.hp > 0)?.root.position
      } else if (boss.health > 0) {
        task = 'Pulse the exposed core'
        dest = boss.root.position
      } else {
        task = 'Choose RETURN or REPEAT'
        dest = V(0, 1.7, -75)
      }
    }
    text(ui.task, task)
    ui.marker.hidden = !dest || !!s.ending || (enemies.length > 0 && s.section !== 2)
    if (dest) {
      const proj = dest
        .clone()
        .add(V(0, 0.55, 0))
        .project(camera)
      const d = p.distanceTo(dest)
      const behind = proj.z > 1
      const x = behind ? (proj.x > 0 ? -0.92 : 0.92) : clamp(proj.x, -0.92, 0.92)
      ui.marker.style.left = `${50 + x * 50}%`
      ui.marker.style.top = `${50 - (behind ? 0 : clamp(proj.y, -0.75, 0.65)) * 50}%`
      text(required(ui.marker.lastElementChild), `${Math.round(d)} m`)
      if (
        !behind &&
        (d < 2.1 || status?.kind === 'cell' || (Math.abs(proj.x) < 0.12 && Math.abs(proj.y) < 0.13))
      )
        ui.marker.hidden = true
    }
  }
  function advance(dt: number) {
    s.time += dt
    elapsed += dt
    if (s.ending) {
      if (s.release >= 1) return
      s.release = Math.min(1, s.release + dt / 5)
      if (s.ending === 1) {
        for (const [j, threshold] of [0.55, 0.39, 0.2, 0.08].entries())
          if (s.release >= threshold) damage.topple(j)
      }
      const t = T.MathUtils.smootherstep(s.release, 0, 0.68)
      const goal = V(0.592, 0.345, -1).normalize()
      const dir = impact.clone().lerp(goal, t)
      camera.lookAt(camera.position.clone().add(dir))
      camera.position.y = 1.64 + 2.9 * t
      $('fade').style.opacity = String(T.MathUtils.smoothstep(s.release, 0.76, 1))
      if (s.release >= 1) {
        $('fade').style.opacity = '0'
        complete(s.ending)
      }
      return
    }
    if (death > 0) {
      death -= dt
      camera.rotation.z -= dt * 0.66
      if (death <= 0) reset(snapshot())
      return
    }
    cooldown -= dt
    stagger -= dt
    heal -= dt
    hit -= dt
    radioTime -= dt
    noticeTime -= dt
    if (heal < 0) s.hp = Math.min(100, s.hp + dt * 6.4)
    s.trauma = Math.max(0, s.trauma - dt * 1.45)
    recoil *= Math.exp(-dt * 14)
    s.kick *= Math.exp(-dt * 12)
    if (cooldown < 0) s.charge = Math.min(1, s.charge + dt * 0.55)
    if (reel.active) {
      s.echo = reel.update(dt)
      s.trauma = 0
      s.walk = 0
      aimCamera(dt)
      mechanics(dt)
      scramble(dt)
      rig.particles(dt)
      return
    }
    walk(dt)
    reel.record(dt)
    aimCamera(dt)
    mechanics(dt)
    scramble(dt)
    if ((attack || keys.has('KeyF')) && cooldown <= 0) pulse()
    rig.particles(dt)
    muzzle.set(0.2, -0.38, 0.86).unproject(camera)
    flash.position.copy(muzzle)
    flash.intensity = 8 * recoil + (s.held !== -1 ? 2 : 0)
  }
  function tick(dt: number) {
    remainder += Math.min(0.1, dt)
    while (remainder + 1e-8 >= physicsStep) {
      remainder -= physicsStep
      advance(physicsStep)
    }
    dynamics.present()
    damage.update(s.time, dt)
    array.update(dt)
    const holding = s.held !== -1
    flux.update(
      s.time,
      dt,
      muzzle,
      holding ? items[s.held].root.position : impact,
      recoil > 0.12 && !reel.active ? recoil : 0,
      holding,
    )
    display()
    sound.update(s.time, s.indoor, alive().length ? 1 : 0, s.held !== -1, p, s.yaw, s.focus)
  }
  return {
    s,
    reset,
    snapshot,
    tick,
    turn,
    moveStick,
    clear,
    keys,
    use,
    rewind,
    recall,
    notice,
    stationData,
    items,
    damage,
    surge,
    rig,
    jump() {
      queuedJump = 0.15
    },
    tap,
    fire(on: boolean) {
      attack = on
      if (on) tap()
    },
    setMotion(on: boolean) {
      motion = on
    },
  }
}
