import * as T from 'three'
import { initDynamics } from './physics'
import { materials } from './art'
import type { Lobby } from './lobby'
import { yieldToUI } from './loading'
import { game, type Save } from './game'
import { createRenderer } from './render'
import { createVista } from './vista'
import { createInductor } from './inductor'
import { dress } from './dressing'
import { launch } from './effects'
import { look } from './motion'
import { createTouch } from './touch'
import { createPad } from './pad'
import { budget, choice, effective, selectTier, tierName } from './quality'

import { $, canvas } from './dom'
declare const __TEST__: boolean
export async function boot(lobby: Lobby) {
  const { audio, settings, stage, quality, first, configure, updateSave } = lobby
  const r = createRenderer()
  const resolveTier = () => effective(r.hw, settings.quality)
  let tier = resolveTier()
  const auto = selectTier(r.hw)
  quality.options[0].textContent = `Auto · ${tierName[auto]}`
  for (const opt of quality.options) {
    const value = choice(opt.value)
    opt.disabled = value !== 'auto' && value !== effective(r.hw, value)
  }
  stage('Receiving station data', 0.09)
  const fontReady = Promise.allSettled(
    ['700 64px f0', '500 16px f1', '500 16px f2'].map((f) => document.fonts.load(f)),
  )
  let textures = 0,
    sounds = 0
  function report() {
    stage(textures < 1 ? 'Receiving station data' : 'Preparing sound', 0.09 + textures * 0.17 + sounds * 0.12)
  }
  const [m] = await Promise.all([
    materials(tier, (f) => {
      textures = f
      report()
    }),
    audio.prepare(r.hw.mobile, (f) => {
      sounds = f
      report()
    }),
    fontReady,
    initDynamics(),
  ])
  stage('Restoring the coast', 0.4)
  await yieldToUI()
  const scene = new T.Scene(),
    sky = new T.Scene(),
    camera = new T.PerspectiveCamera(68, innerWidth / Math.max(1, innerHeight), 0.045, 600)
  const vista = createVista(sky, tier)
  stage('Building equipment', 0.43)
  await yieldToUI()
  const tool = createInductor(),
    boat = launch(scene)
  scene.add(sky)
  stage('Baking reflections', 0.45)
  await yieldToUI()
  r.probe(scene, sky, tier)
  stage('Raising the station', 0.49)
  await yieldToUI()
  let mode: 'intro' | 'playing' | 'pause' | 'end' = 'intro',
    clock = 0,
    stamp = 0,
    locked = false
  const sim = game(scene, camera, m, audio, updateSave, finish)
  stage('Connecting machinery', 0.57)
  await yieldToUI()
  const assembly = dress(scene, m)
  const { s } = sim
  const touch = createTouch(sim, pause, () => settings.sens)
  const pad = createPad(sim, pause, () => settings.sens)
  const details = {
    max: 'Fine spray, sea mist, eclipse plasma, deep reflections and the sharpest shadows.',
    standard: 'Dynamic water, deck reflections and detailed shadows.',
    lite: 'Lighter textures, simpler water and reduced effects.',
  }
  function resize() {
    camera.aspect = Math.max(1, innerWidth) / Math.max(1, innerHeight)
    camera.updateProjectionMatrix()
    sim.stationData.setShadowSize(budget(r.hw, tier).shadow)
    r.resize(tier, settings.quality === 'auto')
  }
  function note(message = '') {
    document.documentElement.dataset.quality = tier
    $('qualityNote').textContent =
      message || (settings.quality === 'auto' ? 'Adaptive resolution. ' : '') + details[tier]
  }
  let resizeFrame = 0
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeFrame)
    resizeFrame = requestAnimationFrame(() => {
      if (!lobby.busy) resize()
    })
  })
  let lastSize = ''
  function size() {
    return [innerWidth, innerHeight, devicePixelRatio].join('x')
  }
  async function prepare(initial: boolean): Promise<void> {
    if (!initial && tier === resolveTier()) {
      note()
      resize()
      return
    }
    if (!initial) lobby.begin()
    let complete = true
    do {
      const next = resolveTier()
      if (tier !== next) {
        tier = next
        complete = await m.switchTextures(tier, (f) => stage('Loading textures', 0.05 + f * 0.42))
        if (lobby.failed) return
        if (tier !== resolveTier()) {
          lastSize = ''
          continue
        }
        vista.update(clock, camera, 0, tier)
        r.probe(scene, sky, tier)
      }
      lastSize = size()
      resize()
      tool.update(0, 0, 0, 0, false, 1, camera.aspect)
      const start = initial ? 0.61 : 0.5
      await r.warm(scene, camera, tool, (label, x) => stage(label, start + (0.98 - start) * x))
      if (lobby.failed) return
    } while (tier !== resolveTier() || lastSize !== size())
    if (lobby.failed) return
    draw(0.016)
    await r.settle()
    if (tier !== resolveTier() || lastSize !== size()) return prepare(true)
    lobby.reveal()
    note(complete ? '' : 'Some textures could not load. The previous textures are still available.')
  }
  function menu() {
    touch.setPlaying(false)
    pad.clear()
    if (document.pointerLockElement) document.exitPointerLock()
    if (mode !== 'playing') lobby.show(mode, s.ending, s.logs)
  }
  function mainMenu() {
    mode = 'intro'
    sim.reset(first)
    audio.pause()
  }
  function pointer() {
    try {
      if (!canvas.requestPointerLock) {
        sim.notice('Drag to look   /   F to pulse', 4)
        return
      }
      const req = canvas.requestPointerLock()
      req?.catch(() => sim.notice('Drag to look   /   F to pulse', 4))
    } catch {
      sim.notice('Drag to look   /   F to pulse', 4)
    }
  }
  function play(data?: Save, queued = false) {
    audio.start(!!data)
    if (data) {
      sim.reset(data)
      updateSave(data)
    }
    mode = 'playing'
    $('hud').hidden = false
    $('menu').hidden = true
    sim.clear()
    touch.setPlaying(true)
    if (!touch.active && !pad.active) {
      if (queued) sim.notice('Click to capture the mouse', 4)
      else pointer()
    }
    stamp = performance.now()
  }
  function pause() {
    if (mode !== 'playing' || s.ending) return
    mode = 'pause'
    sim.clear()
    audio.pause()
    menu()
  }
  function finish() {
    mode = 'end'
    menu()
  }
  document.addEventListener('pointerlockchange', () => {
    const was = locked
    locked = document.pointerLockElement === canvas
    if (was && !locked && mode === 'playing' && !touch.active && !pad.active) pause()
  })
  document.addEventListener('pointerlockerror', () => sim.notice('Drag to look   /   F to pulse', 4))
  window.addEventListener('blur', pause)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
    else stamp = performance.now()
  })
  window.addEventListener('pagehide', pause)
  window.addEventListener('contextmenu', (e) => e.preventDefault())
  window.addEventListener('mousemove', (e) => {
    if (mode === 'playing' && !touch.active && !pad.active && (locked || e.buttons & 1)) {
      const a = 0.00204 * settings.sens
      sim.turn(e.movementX * a, e.movementY * a)
    }
  })
  canvas.addEventListener('mousedown', (e) => {
    if (mode !== 'playing' || touch.active || pad.active) return
    if (e.button === 0 && !locked) pointer()
    if (e.button === 0 && locked) sim.fire(true)
    if (e.button === 2) sim.use()
  })
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0 && !touch.active && !pad.active) sim.fire(false)
  })
  window.addEventListener('keyup', (e) => sim.keys.delete(e.code))
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const k = e.code
    if (e.defaultPrevented || mode !== 'playing') return
    e.preventDefault()
    sim.keys.add(k)
    if (e.repeat || s.ending) return
    if (k === 'Escape' || k === 'KeyP') pause()
    if (k === 'Space') sim.jump()
    if (k === 'KeyE') sim.use()
    if (k === 'KeyF') sim.tap()
    if (k === 'F3' || k === 'KeyV') {
      showStats = !showStats
      stats.hidden = !showStats
      frames = 0
      windowStart = performance.now()
    }
    if (k === 'KeyR') sim.recall()
    if (k === 'KeyT') sim.rewind()
    if (k === 'KeyG') sim.surge()
    if (k === 'KeyM') {
      settings.sound = !settings.sound
      configure()
      sim.notice(settings.sound ? 'Sound on' : 'Muted')
    }
  })
  let frames = 0,
    windowStart = 0,
    showStats = false
  const stats = $('stats')
  function draw(dt: number) {
    clock += dt
    const intro = mode === 'intro',
      live = mode === 'playing'
    if (intro) {
      const drift = settings.motion ? Math.sin(clock * 0.13) : 0
      camera.fov = 57
      camera.updateProjectionMatrix()
      const yaw =
        -0.075 - Math.max(0, 1.58 - camera.aspect) * 0.255 - Math.max(0, 1.18 - camera.aspect) * 0.155
      camera.position.set(4.44 + drift * 0.41, 2.26, 14.4)
      look(camera, yaw + drift * 0.016, 0.068)
    }
    if (live) {
      sim.tick(dt)
      touch.update()
    }
    const showTool = (live || mode === 'pause') && !s.ending
    $('hud').hidden = !live || !showTool
    if (showTool)
      tool.update(
        s.time,
        live ? dt : 0,
        settings.motion ? s.walk : 0,
        s.kick,
        s.held >= 0,
        s.charge,
        camera.aspect,
        s.indoor,
        s.yaw,
      )
    const t = intro ? clock : s.time
    const release = s.ending === 1 ? s.release : 0
    const worldTime = s.ending === 2 ? t - 13 * s.release * s.release : t
    assembly(worldTime)
    boat(worldTime, release, s.logs === 7)
    vista.update(worldTime, camera, release, tier)
    sim.stationData.environment(camera.position, intro ? 0 : s.indoor, t)
    r.draw(
      scene,
      camera,
      t,
      s.trauma,
      s.indoor,
      s.echo * (settings.motion ? 1 : 0.3),
      dt,
      mode !== 'pause',
      showTool ? tool : undefined,
    )
    if (showStats && live) {
      frames++
      const now = performance.now()
      if (now - windowStart > 500) {
        const gpu = r.gpuMean()
        stats.textContent = [
          `${Math.round((1000 * frames) / (now - windowStart))} FPS`,
          tierName[tier],
          r.resolution().join(' × '),
          gpu > 0 ? `${gpu.toFixed(1)} ms GPU` : '',
          `${r.calls()} draws`,
        ]
          .filter(Boolean)
          .join('   /   ')
        windowStart = now
        frames = 0
      }
    }
  }
  let manual = false,
    lastPoll = performance.now()
  function frame(t: number) {
    if (!manual && !document.hidden)
      pad.update(T.MathUtils.clamp((t - lastPoll) / 1000, 0, 0.08), mode === 'playing')
    lastPoll = t
    if (mode === 'pause' && t - stamp < 80) {
      requestAnimationFrame(frame)
      return
    }
    const dt = Math.max(0.001, Math.min(0.08, (t - stamp) / 1000))
    stamp = t
    if (!manual && !document.hidden && !lobby.busy) draw(dt)
    requestAnimationFrame(frame)
  }
  lobby.attach({
    play,
    reset: mainMenu,
    restart: sim.snapshot,
    graphics: () => prepare(false),
    configure: () => sim.setMotion(settings.motion),
  })
  sim.reset(first)
  note()
  await prepare(true)
  if (lobby.failed) return
  if (__TEST__)
    Object.assign(window, {
      lab: {
        audio,
        sim,
        gpu: r.gpu,
        resolution: r.resolution,
        calls: r.calls,
        camera,
        draw,
        play,
        pause,
        manual: (value: boolean) => {
          manual = value
        },
        get mode() {
          return mode
        },
      },
    })
  requestAnimationFrame(frame)
}
