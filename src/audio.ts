import { $, required } from './dom'
import { yieldToUI } from './loading'

type Point = { x: number; z: number }
type Bus = 'ambient' | 'music' | 'effects' | 'voice'
type Settings = {
  sound: boolean
  master: number
  ambient: number
  music: number
  effects: number
  voice: number
  night: boolean
}
type Loop = 'surf' | 'wind' | 'plant' | 'strain' | 'field' | 'horizon' | 'pressure'
type Playing = {
  source: AudioBufferSourceNode
  level: GainNode
  balance: StereoPannerNode
  filter: BiquadFilterNode
  position?: Point
  start: number
}
const db = (n: number) => 10 ** (n / 20)
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(x, b))
const repeatGap: Record<string, number> = {
  spark: 0.052,
  break: 0.105,
  glass: 0.115,
  collapse: 0.16,
  clank: 0.09,
  radio: 0.12,
  snap: 0.07,
  alarm: 0.13,
  land: 0.14,
  rig: 0.22,
}
const trim: Record<string, number> = {
  step: -4.5,
  inside: -6,
  jump: -8,
  land: -6,
  clank: -10,
  glass: -11,
  collapse: -4,
  rig: -5,
  break: -6,
  door: -7,
  lift: -6,
  snap: -11,
  pulse: -7,
  surge: -3,
  grab: -7,
  throw: -6,
  spark: -9,
  rewind: -6,
  radio: -17,
  hurt: -6,
  alarm: -14,
  checkpoint: -17,
  death: -5,
  finish: -1,
}
const variations: Record<string, number> = { step: 4, inside: 3, clank: 2, pulse: 3, spark: 2 }
const exactRate = new Set(['door', 'lift', 'rig', 'finish'])
const loops: Loop[] = ['surf', 'wind', 'plant', 'strain', 'field', 'horizon', 'pressure']
const falloff = (distance: number, range: number) => 1 / Math.sqrt(1 + (distance / range) ** 2)

async function bytes(url: string) {
  if (url.startsWith('data:')) {
    const input = atob(url.slice(url.indexOf(',') + 1))
    const buffer = new Uint8Array(input.length)
    for (let i = 0; i < buffer.length; i++) buffer[i] = input.charCodeAt(i)
    return buffer.buffer
  }
  const response = await fetch(url, { cache: 'force-cache' })
  if (!response.ok) throw new Error('Station sound unavailable')
  return response.arrayBuffer()
}

// Six early wall and gantry reflections followed by a short, dark diffuse tail.
function impulse(ctx: BaseAudioContext) {
  const n = Math.floor(ctx.sampleRate * 1.52)
  const buffer = ctx.createBuffer(2, n, ctx.sampleRate)
  let seed = 9364
  for (let side = 0; side < 2; side++) {
    const channel = buffer.getChannelData(side)
    let low = 0
    for (let i = 0; i < n; i++) {
      const t = i / ctx.sampleRate
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      low += 0.35 * (seed / 2147483648 - 1 - low)
      channel[i] = low * 0.073 * Math.exp(-t * 5.25) * clamp((t - 0.034) * 40)
    }
    for (const [seconds, level] of [
      [0.017, 0.32],
      [0.028, -0.23],
      [0.046, 0.23],
      [0.059, -0.11],
      [0.081, 0.105],
      [0.124, -0.07],
    ]) {
      channel[Math.floor(ctx.sampleRate * (seconds + (side ? Math.sin(seconds * 134) * 0.004 : 0)))] += level
    }
  }
  return buffer
}
const target = (param: AudioParam, value: number, time: number, fade = 0.045) => {
  param.setTargetAtTime(value, time, fade)
}
class Mix {
  readonly output: GainNode
  private readonly buses: Record<Bus, GainNode>
  private readonly glue: DynamicsCompressorNode
  private readonly room: GainNode
  private readonly location: GainNode
  private readonly color: BiquadFilterNode
  private readonly beds = new Map<Loop, Playing>()
  private readonly voices = new Set<Playing>()
  private readonly last = new Map<string, number>()
  private readonly variant = new Map<string, number>()
  private radio?: Playing
  private nextUpdate = 0
  private side = 1
  private indoors = 0
  private duckUntil = 0
  private talkingUntil = 0
  private underwater = 0
  private ending = false
  private x = 0
  private z = 13
  private yaw = 0
  private active = false
  constructor(
    readonly ctx: AudioContext,
    private bank: Map<string, AudioBuffer>,
  ) {
    const bus = (to: AudioNode) => {
      const node = ctx.createGain()
      node.connect(to)
      return node
    }
    this.output = bus(ctx.destination)
    this.output.gain.value = 0
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -3
    limiter.ratio.value = 20
    limiter.knee.value = 0
    limiter.attack.value = 0.001
    limiter.release.value = 0.082
    limiter.connect(this.output)
    this.glue = ctx.createDynamicsCompressor()
    this.glue.knee.value = 9
    this.glue.connect(limiter)
    const highpass = ctx.createBiquadFilter()
    highpass.type = 'highpass'
    highpass.frequency.value = 29
    highpass.Q.value = 0.7
    highpass.connect(this.glue)
    this.color = ctx.createBiquadFilter()
    this.color.frequency.value = Math.min(19600, ctx.sampleRate * 0.46)
    this.color.Q.value = 0.54
    this.color.connect(highpass)
    this.location = bus(this.color)
    this.buses = {
      ambient: bus(this.location),
      music: bus(this.color),
      effects: bus(this.location),
      voice: bus(highpass),
    }
    const hall = ctx.createConvolver()
    hall.normalize = false
    hall.buffer = impulse(ctx)
    const wall = ctx.createBiquadFilter()
    wall.frequency.value = 5100
    wall.Q.value = 0.5
    hall.connect(wall)
    wall.connect(this.buses.effects)
    this.room = bus(hall)
    this.room.gain.value = 0.066
  }
  configure(o: Settings) {
    const t = this.ctx.currentTime
    this.glue.threshold.value = o.night ? -24 : -13
    this.glue.ratio.value = o.night ? 4.4 : 2.1
    this.glue.attack.value = o.night ? 0.004 : 0.021
    this.glue.release.value = o.night ? 0.18 : 0.275
    target(this.buses.ambient.gain, clamp(o.ambient), t)
    target(this.buses.effects.gain, clamp(o.effects), t)
    target(this.buses.music.gain, clamp(o.music), t)
    target(this.buses.voice.gain, clamp(o.voice), t)
    target(this.output.gain, this.active && o.sound ? clamp(o.master) * 0.91 : 0, t, 0.016)
  }
  private source(
    name: string,
    bus: Bus,
    start: number,
    level: number,
    pan: number,
    rate: number,
    loop = false,
  ) {
    const buffer = this.bank.get(name)
    if (!buffer) return
    const { ctx } = this
    const source = ctx.createBufferSource(),
      gain = ctx.createGain(),
      balance = ctx.createStereoPanner(),
      filter = ctx.createBiquadFilter()
    source.buffer = buffer
    source.playbackRate.value = rate
    source.loop = loop
    if (loop && name === 'pressure' && buffer.duration >= 41.5) source.loopEnd = 41.5
    if (loop && name === 'horizon' && buffer.duration >= 83) source.loopEnd = 83
    gain.gain.value = level
    balance.pan.value = clamp(pan, -1, 1)
    filter.frequency.value = Math.min(19400, ctx.sampleRate * 0.46)
    filter.Q.value = 0.56
    source.connect(filter).connect(gain).connect(balance)
    balance.connect(this.buses[bus])
    if (bus === 'effects' && name !== 'field') balance.connect(this.room)
    const item: Playing = { source, level: gain, balance, filter, start }
    if (!loop) this.voices.add(item)
    source.onended = () => {
      this.voices.delete(item)
      source.disconnect()
      filter.disconnect()
      gain.disconnect()
      balance.disconnect()
    }
    source.start(start)
    return item
  }
  start(reset: boolean) {
    this.active = true
    const now = this.ctx.currentTime
    if (reset) {
      this.ending = false
      this.duckUntil = this.underwater = this.talkingUntil = 0
      this.radio = undefined
      for (const voice of this.voices) this.fade(voice, now)
      for (const [name, bed] of this.beds) {
        if (name === 'horizon' || name === 'pressure') {
          this.fade(bed, now)
          this.beds.delete(name)
        }
      }
      this.last.clear()
    }
    for (const name of loops) {
      if (this.beds.has(name)) continue
      const bus =
        name === 'field' ? 'effects' : name === 'horizon' || name === 'pressure' ? 'music' : 'ambient'
      const bed = this.source(name, bus, now + 0.03, 0, 0, 1, true)
      if (bed) this.beds.set(name, bed)
    }
    this.nextUpdate = 0
  }
  pause() {
    this.active = false
    target(this.output.gain, 0, this.ctx.currentTime, 0.012)
  }
  private fade(item: Playing, now: number) {
    item.level.gain.cancelScheduledValues(now)
    target(item.level.gain, 0, now, 0.013)
    item.source.stop(now + 0.08)
  }
  private pan(point: Point) {
    const dx = point.x - this.x,
      dz = point.z - this.z
    return (
      0.94 *
      clamp((dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw)) / Math.max(1.7, Math.hypot(dx, dz)), -1, 1)
    )
  }
  update(time: number, indoor: number, danger: number, held: boolean, p: Point, yaw: number, focus: number) {
    this.x = p.x
    this.z = p.z
    this.yaw = yaw
    this.indoors = indoor
    const t = this.ctx.currentTime
    if (!this.active || t < this.nextUpdate) return
    this.nextUpdate = t + 0.035
    const inside = indoor,
      outside = 1 - inside
    const talk = t < this.talkingUntil
    const impact = t < this.duckUntil
    const ambience = (talk ? 0.63 : 1) * (impact ? 0.68 : 1) * (1 - focus * 0.18)
    const score = (talk ? 0.49 : 1) * (impact ? 0.57 : 1) * (this.ending ? 0 : 1)
    const water = clamp((Math.abs(p.x) - 1) / 5)
    const swell = Math.sin(time * 0.28 + 0.85)
    const seaSide = clamp((p.x + 0.85) / 6, -1, 1) * Math.cos(yaw)
    const layer = (name: Loop, gain: number, pan: number, cutoff: number, fade = 0.32) => {
      const v = this.beds.get(name)
      if (!v) return
      target(v.level.gain, gain, t, fade)
      target(v.balance.pan, pan, t, 0.16)
      target(v.filter.frequency, cutoff, t, 0.14)
    }
    layer(
      'surf',
      (0.098 + outside * (0.48 + water * 0.165 + swell * 0.058)) * ambience,
      seaSide * 0.49,
      1230 + outside * 13300,
    )
    layer(
      'wind',
      (0.048 + outside * (0.31 - 0.04 * swell)) * ambience,
      -0.13 * Math.cos(yaw + time * 0.085),
      690 + outside * 12400,
    )
    layer('plant', (0.055 + inside * 0.54) * ambience, 0.1 * Math.sin(yaw + 0.24), 1090 + inside * 14600)
    layer('strain', (0.11 + outside * 0.14) * ambience, -0.41 * Math.cos(yaw), 2380 + outside * 7700)
    layer('field', held ? 0.105 : 0, 0.14, 5200, held ? 0.087 : 0.052)
    layer(
      'horizon',
      (0.71 - 0.32 * danger + (talk ? 0 : 0.1 * outside)) * score,
      0,
      16400,
      talk ? 0.08 : 0.58,
    )
    layer('pressure', 0.57 * danger * score, 0, 14300, talk ? 0.08 : danger ? 0.58 : 1.55)
    target(this.room.gain, 0.068 + inside * 0.205, t, 0.2)
    target(this.location.gain, talk ? 0.69 : 1, t, talk ? 0.042 : 0.19)
    target(this.color.frequency, t < this.underwater ? 1100 : 18200 - focus * 7100, t, 0.075)
    for (const item of this.voices)
      if (item.position) target(item.balance.pan, this.pan(item.position), t, 0.046)
  }
  transmission(name: string) {
    const t = this.ctx.currentTime
    if (this.radio) this.fade(this.radio, t)
    this.play('radio')
    if (!this.bank.has(name)) return
    const voice = this.source(name, 'voice', t + 0.13, 0.93, 0, 1)
    if (!voice) return
    this.radio = voice
    this.talkingUntil = t + 0.18 + (voice.source.buffer?.duration ?? 0)
  }
  play(cue: string, pan = 0, place?: Point, amount = 1) {
    if (!this.active) return
    const t = this.ctx.currentTime
    if (t - (this.last.get(cue) ?? -2) < (repeatGap[cue] ?? 0.028)) return
    this.last.set(cue, t)
    if (cue === 'step') {
      this.side *= -1
      pan = this.side * 0.138
      if (this.indoors > 0.49) cue = 'inside'
    }
    let file = cue
    if (cue === 'finish') {
      this.ending = true
      file = 'release'
      for (const name of ['horizon', 'pressure', 'field'] as const) {
        const bed = this.beds.get(name)
        if (bed) target(bed.level.gain, 0, t, 0.42)
      }
    }
    if (cue === 'death') {
      file = 'hurt'
      this.underwater = t + 1.02
    }
    if (cue === 'checkpoint') file = 'snap'
    const count = variations[cue]
    if (count) {
      const last = this.variant.get(cue) ?? 0
      const variant = last
        ? 1 + ((last + Math.floor(Math.random() * (count - 1))) % count)
        : 1 + Math.floor(Math.random() * count)
      this.variant.set(cue, variant)
      file += variant
    }
    if (cue === 'surge' || cue === 'rig' || cue === 'collapse' || cue === 'hurt') this.duckUntil = t + 0.52
    if (cue === 'rewind') this.underwater = t + 0.45
    if (this.voices.size >= 30) {
      const victim = Array.from(this.voices).find((v) => v !== this.radio && v.start < t - 0.1)
      if (victim) {
        this.fade(victim, t)
        this.voices.delete(victim)
      }
    }
    const distance = place ? Math.hypot(place.x - this.x, place.z - this.z) : 0
    const heavy = cue === 'rig' || cue === 'collapse'
    const spread = heavy ? 32 : cue === 'door' || cue === 'lift' ? 17 : 11
    const rate = exactRate.has(cue)
      ? 1
      : cue === 'death'
        ? 0.68
        : cue === 'checkpoint'
          ? 0.84
          : 0.947 + Math.random() * 0.104
    const level = db(trim[cue] ?? -9) * amount * falloff(distance, spread)
    const sound = this.source(
      file,
      cue === 'finish' ? 'music' : 'effects',
      t + Math.min(0.11, distance / 343),
      level,
      place ? this.pan(place) : pan,
      rate,
    )
    if (sound && place) {
      sound.position = { x: place.x, z: place.z }
      sound.filter.frequency.value = 3100 + 14600 * Math.exp(-distance / 24)
    }
  }
}

export class Soundscape {
  private bank = new Map<string, AudioBuffer>()
  private mix?: Mix
  private sample?: Mix
  private ctx?: AudioContext
  private settings?: Settings
  private active = false
  private pauseTimer = 0
  async prepare(mobile: boolean, report: (fraction: number) => void) {
    const element = $('sounds')
    const manifest: Record<string, string> = JSON.parse(required(element.textContent))
    element.remove()
    if (!window.AudioContext || !window.OfflineAudioContext) return
    let decoder: OfflineAudioContext
    try {
      decoder = new OfflineAudioContext(2, 1, mobile ? 32000 : 44100)
    } catch {
      console.warn('Sound unavailable: decoder')
      return
    }
    const list = Object.keys(manifest)
    let completed = 0,
      cursor = 0
    const worker = async () => {
      while (cursor < list.length) {
        const name = list[cursor++]
        let success = false
        for (let attempt = 0; attempt < 2 && !success; attempt++) {
          try {
            const data = await bytes(manifest[name])
            this.bank.set(name, await decoder.decodeAudioData(data))
            success = true
          } catch {
            if (attempt === 1) console.warn(`Sound unavailable: ${name}`)
            else await yieldToUI()
          }
        }
        delete manifest[name]
        report(++completed / list.length)
        if (mobile || completed % 3 === 0) await yieldToUI()
      }
    }
    await Promise.all(Array.from({ length: mobile ? 2 : 4 }, worker))
  }
  get available() {
    return this.bank.size > 0
  }
  playSample(done: () => void) {
    if (!this.settings?.sound || !this.available || this.sample) return
    // Keep a paused game frozen at the exact position in the score and radio dialogue.
    let ctx: AudioContext
    try {
      ctx = new AudioContext({ latencyHint: 'interactive' })
    } catch {
      return
    }
    const mix = new Mix(ctx, this.bank)
    this.sample = mix
    mix.start(true)
    mix.configure(this.settings)
    const start = ctx.currentTime
    const cues: [number, () => void][] = [
      [0.8, () => mix.transmission('deck')],
      [3.7, () => mix.play('step')],
      [4.1, () => mix.play('step')],
      [4.6, () => mix.play('grab')],
      [6, () => mix.play('throw')],
      [6.4, () => mix.play('clank', 0, { x: 4, z: -4 })],
      [7.6, () => mix.play('surge')],
      [7.8, () => mix.play('collapse', 0, { x: -3, z: -6 })],
      [10.5, () => mix.play('step')],
      [10.9, () => mix.play('step')],
      [11.4, () => mix.play('pulse')],
      [11.6, () => mix.play('glass', 0, { x: 3, z: -5 })],
      [13, () => mix.play('rewind')],
    ]
    const ear = { x: 0, z: 0 }
    let next = 0
    const stop = () => {
      if (this.sample !== mix) return
      this.sample = undefined
      clearInterval(timer)
      clearTimeout(limit)
      mix.pause()
      window.setTimeout(() => void ctx.close().catch(() => {}), 100)
      done()
    }
    const timer = window.setInterval(() => {
      const t = ctx.currentTime - start
      if (t >= 15) return stop()
      mix.update(t, clamp((t - 8.5) / 1.65), t > 10 ? 1 : 0, t >= 4.6 && t < 6, ear, 0, 0)
      while (next < cues.length && cues[next][0] <= t) cues[next++][1]()
    }, 40)
    const limit = window.setTimeout(stop, 17000)
    void ctx.resume().catch(stop)
    return stop
  }
  prime() {
    if (!window.AudioContext) return
    try {
      this.ctx ??= new AudioContext({ latencyHint: 'interactive' })
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {})
    } catch {
      /* The game also works when the browser denies audio. */
    }
  }
  start(reset = false) {
    this.active = true
    clearTimeout(this.pauseTimer)
    if (!this.settings?.sound) return
    this.prime()
    if (!this.ctx) return
    this.mix ??= new Mix(this.ctx, this.bank)
    this.mix.start(reset)
    this.mix.configure(this.settings)
  }
  pause() {
    this.active = false
    this.mix?.pause()
    clearTimeout(this.pauseTimer)
    this.pauseTimer = window.setTimeout(() => {
      if (!this.active && this.ctx?.state === 'running') void this.ctx.suspend().catch(() => {})
    }, 95)
  }
  configure(settings: Settings) {
    this.settings = settings
    if (this.active && settings.sound) this.start()
    this.mix?.configure(settings)
    this.sample?.configure(settings)
  }
  play(cue: string, pan = 0) {
    if (this.active && this.settings?.sound) this.mix?.play(cue, pan)
  }
  at(cue: string, place: Point, amount = 1) {
    if (this.active && this.settings?.sound) this.mix?.play(cue, 0, place, amount)
  }
  transmission(name: string) {
    if (this.active && this.settings?.sound) this.mix?.transmission(name)
  }
  update(time: number, indoor: number, danger: number, held: boolean, p: Point, yaw: number, focus: number) {
    if (this.active) this.mix?.update(time, indoor, danger, held, p, yaw, focus)
  }
}
