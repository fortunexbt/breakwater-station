import assert from 'node:assert/strict'
import { globSync, writeFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'

const files = globSync('assets/audio/*/*.mp3')
  .map((file) => basename(file, '.mp3'))
  .sort()
const destination = process.env.MIX_WAV || 'dist/mix.wav'
const rate = 44100
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 600 } })
  /** @type {string[]} */
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => {
    if (message.type() === 'error' || message.text().includes('Sound unavailable:'))
      errors.push(message.text())
  })
  await page.goto(pathToFileURL(resolve('dist/test.html')).href, { timeout: 150000 })
  const lab = await page.waitForFunction(() => Reflect.get(window, 'lab'), undefined, { timeout: 150000 })
  await page.getByRole('button', { name: 'New game', exact: true }).click()
  await lab.evaluate((game) => game.manual(true))
  const audible = () =>
    page.waitForFunction(
      ({ audio }) =>
        audio.ctx?.state === 'running' && audio.settings.sound && audio.mix?.output.gain.value > 0.1,
      lab,
    )
  await audible()
  await page.keyboard.press('m')
  await page.waitForFunction(
    ({ audio }) => !audio.settings.sound && audio.mix.output.gain.value < 0.0001,
    lab,
  )
  await page.keyboard.press('m')
  await audible()

  await page.keyboard.press('p')
  await page.waitForFunction(({ audio }) => audio.ctx.state === 'suspended', lab)
  const pausedTime = await lab.evaluate(({ audio }) => audio.ctx.currentTime)
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.locator('#openMixer').click()
  await page.locator('#sample').click()
  const sample = await page.waitForFunction(({ audio }) => audio.sample, lab)
  await page.waitForFunction(
    (mix) =>
      mix.ctx.state === 'running' &&
      mix.beds.get('surf')?.level.gain.value > 0.01 &&
      mix.beds.get('horizon')?.level.gain.value > 0.01 &&
      mix.radio?.source.buffer.duration > 1,
    sample,
  )
  await page.locator('#effects').fill('0.4')
  await page.locator('#night').check()
  await page.waitForFunction(
    (mix) => Math.abs(mix.buses.effects.gain.value - 0.4) < 0.001 && mix.glue.threshold.value === -24,
    sample,
  )
  await page.locator('#effects').fill('1')
  await page.locator('#night').uncheck()
  await page.locator('#mixer .back').click()
  await page.waitForFunction((mix) => mix.ctx.state === 'closed', sample)
  assert.equal(await lab.evaluate(({ audio }) => audio.ctx.currentTime), pausedTime)
  assert.equal(await lab.evaluate(({ audio }) => !!audio.sample), false)
  await page.locator('#settings .back').click()
  await page.getByRole('button', { name: 'Resume', exact: true }).click()
  await audible()
  console.log('Live sample responded to effects and Night mode, released audio and preserved paused time')

  const decoded = await lab.evaluate(({ audio }) => {
    audio.pause()
    for (const [name, buffer] of audio.bank) {
      for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
        const data = buffer.getChannelData(channel)
        let energy = 0
        for (const sample of data) energy += sample * sample
        if (!Number.isFinite(energy) || !(energy / data.length > 1e-10))
          throw Error(`Invalid audio in ${name}, channel ${channel}`)
      }
    }
    for (const name of ['surf', 'wind', 'plant', 'strain', 'field', 'horizon', 'pressure']) {
      const bed = audio.mix.beds.get(name)
      if (!bed?.source.loop || bed.source.buffer.numberOfChannels !== 2)
        throw Error(`Missing stereo loop: ${name}`)
    }
    return [...audio.bank.keys()].sort()
  })
  assert.deepEqual(decoded, files)
  assert.deepEqual(errors, [])

  const result = await lab.evaluate(async ({ audio }, rate) => {
    const { settings, bank } = audio
    const listener = { x: 0, z: 13 }
    /**
     * @param {number} seconds
     * @param {(mix: typeof audio.mix, ms: number) => void} tick
     */
    async function render(seconds, tick) {
      const ctx = new OfflineAudioContext(2, seconds * rate, rate)
      const mix = new audio.mix.constructor(ctx, bank)
      mix.start(true)
      mix.configure(settings)
      // Queue all stops before the renderer can run past the next update.
      const stops = []
      for (let ms = 80; ms < seconds * 1000; ms += 80) stops.push({ ms, stop: ctx.suspend(ms / 1000) })
      tick(mix, 0)
      const done = ctx.startRendering()
      for (const { ms, stop } of stops) {
        await stop
        tick(mix, ms)
        await ctx.resume()
      }
      return done
    }
    const original = Math.random
    let seed = 83
    Math.random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    try {
      /** @type {[number, string, number?, number?][]} */
      const cues = [
        [1280, 'deck'],
        [2480, 'step'],
        [2960, 'step'],
        [3440, 'step'],
        [3920, 'step'],
        [4880, 'grab'],
        [5680, 'step'],
        [6160, 'step'],
        [6640, 'throw'],
        [7040, 'clank', 4, -3],
        [8160, 'surge'],
        [8400, 'collapse', -5, -6],
        [10240, 'step'],
        [10640, 'step'],
        [11040, 'step'],
        [11440, 'step'],
        [12800, 'pulse'],
        [12880, 'spark', -3, -6],
        [13040, 'pulse'],
        [13120, 'spark', 1, -6],
        [13280, 'pulse'],
        [13360, 'spark', 4, -6],
        [13520, 'glass', 3, -4],
        [15120, 'rewind'],
        [16960, 'step'],
        [17360, 'step'],
        [18240, 'rig', -13, -16],
      ]
      /** @param {number} n */
      const ramp = (n) => Math.min(1, Math.max(0, n))
      const mixdown = await render(24, (mix, ms) => {
        const indoor = ramp((ms - 9600) / 1520) * ramp((17600 - ms) / 1360)
        const danger = ramp((ms - 10640) / 1360) * ramp((18000 - ms) / 2400)
        const held = ms >= 4880 && ms < 6640
        mix.update(ms / 1000, indoor, danger, held, listener, 0.18 * Math.sin(ms / 1200), 0)
        while (cues[0]?.[0] === ms) {
          const [, name, x, z] = cues[0]
          cues.shift()
          if (name === 'deck') {
            mix.transmission(name)
            if (!mix.radio || mix.radio.source.buffer !== bank.get(name))
              throw Error('Deck transmission missing')
          } else {
            const before = mix.voices.size
            mix.play(name, 0, x === undefined || z === undefined ? undefined : { x, z: listener.z + z })
            if (mix.voices.size <= before) throw Error(`No source for ${name} at ${ms}ms`)
          }
        }
        if (ms >= 22400) mix.configure({ ...settings, master: settings.master * ramp((23840 - ms) / 1440) })
      })
      if (cues.length) throw Error(`Unscheduled cues: ${cues}`)

      // Isolate positional effects and play another one after muting the whole mix.
      const probe = await render(2.4, (mix, ms) => {
        if (!ms) mix.configure({ ...settings, music: 0, ambient: 0 })
        mix.update(ms / 1000, 0, 0, false, listener, 0, 0)
        if (ms === 320 || ms === 1120) mix.play('clank', 0, { x: ms < 1000 ? -5 : 5, z: listener.z })
        if (ms === 1760) mix.configure({ ...settings, sound: false })
        if (ms === 2000) mix.play('pulse')
      })
      /** @param {AudioBuffer} buffer */
      const encode = (buffer) => [0, 1].map((i) => new Uint8Array(buffer.getChannelData(i).buffer).toBase64())
      return { mixdown: encode(mixdown), probe: encode(probe) }
    } finally {
      Math.random = original
    }
  }, rate)
  assert.deepEqual(errors, [])
  /** @param {string[]} encoded */
  const channels = (encoded) =>
    encoded.map((data) => {
      const bytes = Buffer.from(data, 'base64')
      return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4)
    })
  const [left, right] = channels(result.mixdown)
  const [a, b] = channels(result.probe)
  /**
   * @param {Float32Array} data
   * @param {number} from
   * @param {number} to
   */
  function rms(data, from, to) {
    const samples = data.subarray(Math.round(from * rate), Math.round(to * rate))
    let energy = 0
    for (const sample of samples) energy += sample * sample
    return Math.sqrt(energy / samples.length)
  }
  assert(rms(a, 0.32, 0.72) > 2 * rms(b, 0.32, 0.72), 'Missing left pan')
  assert(rms(b, 1.12, 1.52) > 2 * rms(a, 1.12, 1.52), 'Missing right pan')
  for (const side of [a, b]) assert(rms(side, 2, 2.4) < 1e-6, 'Sound leaked through mute')
  for (const side of [left, right]) {
    assert.equal(side.length, rate * 24)
    for (let t = 0; t < 23; t++) assert(rms(side, t, t + 1) > 0.001, `Quiet or invalid mix at ${t}s`)
  }

  const wav = Buffer.alloc(44 + left.length * 4)
  wav.write('RIFF')
  wav.writeUInt32LE(wav.length - 8, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(2, 22)
  wav.writeUInt32LE(rate, 24)
  wav.writeUInt32LE(rate * 4, 28)
  wav.writeUInt16LE(4, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(wav.length - 44, 40)
  let peak = 0,
    energy = 0,
    difference = 0
  for (let i = 0; i < left.length; i++) {
    const l = left[i],
      r = right[i]
    peak = Math.max(peak, Math.abs(l), Math.abs(r))
    if (!(peak < 1)) throw Error(`Clipped or invalid mix at ${i / rate}s`)
    energy += l * l + r * r
    difference += (l - r) ** 2
    wav.writeInt16LE(Math.round(l * 32767), 44 + i * 4)
    wav.writeInt16LE(Math.round(r * 32767), 46 + i * 4)
  }
  /** @param {number} n */
  const db = (n) => (20 * Math.log10(n)).toFixed(2)
  assert(peak < 0.98, `Insufficient headroom: ${db(peak)} dBFS`)
  assert(difference > 0.001 * energy, 'Mono mixdown')
  const level = Math.sqrt(energy / (2 * left.length))
  assert(level > 0.01, `Quiet overall mix: ${db(level)} dBFS RMS`)
  writeFileSync(destination, wav)
  console.log(
    `${files.length} sounds, 24s stereo, ${db(peak)} dBFS sample peak, ${db(level)} dBFS RMS. Wrote ${destination}`,
  )
} finally {
  await browser.close()
}
