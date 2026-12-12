import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'

const site = process.env.SITE || 'http://127.0.0.1:4173/'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const errors = []
  page.on('pageerror', (error) => {
    errors.push(String(error))
    console.error(error)
  })
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.location().url.endsWith('/favicon.ico')) {
      errors.push(message.text())
      console.error(message.text().slice(0, 320))
    }
  })

  // Only the Gamepad API is simulated. Advance each button edge when the game polls it.
  await page.addInitScript(() => {
    const device = {
      id: 'Simulated standard controller',
      index: 0,
      mapping: 'standard',
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    }
    const queue = []
    window.simulatedPad = {
      tap(index) {
        queue.push([index, true], [index, false])
      },
      get idle() {
        return queue.length === 0
      },
      disconnect() {
        device.connected = false
      },
    }
    Object.defineProperty(navigator, 'getGamepads', {
      value() {
        if (!device.connected) return [null]
        if (queue.length) {
          const [index, pressed] = queue.shift()
          device.buttons[index] = { pressed, value: Number(pressed) }
        }
        return [device]
      },
    })
  })

  const buttons = { A: 0, B: 1, X: 2, RT: 7, Start: 9, Up: 12, Down: 13, Right: 15 }
  async function tap(name) {
    await page.evaluate((index) => window.simulatedPad.tap(index), buttons[name])
    await page.waitForFunction(() => window.simulatedPad.idle)
  }
  async function choose(label) {
    const choices = page.locator('#choices button')
    const names = await choices.allTextContents()
    const active = await page.locator('#choices button.active').textContent()
    assert(names.includes(label) && names.includes(active), JSON.stringify({ label, names, active }))
    const distance = names.indexOf(label) - names.indexOf(active)
    for (let i = 0; i < Math.abs(distance); i++) await tap(distance > 0 ? 'Down' : 'Up')
    await page.locator('#choices button.active:focus').filter({ hasText: label }).waitFor()
    await tap('A')
  }
  const visible = (selector) => page.locator(selector).waitFor({ state: 'visible' })
  const hint = (input, label) => visible(`#action[data-input="${input}"][data-hint="${label}"]`)

  console.log('Chrome smoke test with simulated standard gamepad', site)
  await page.goto(site, { timeout: 90000 })
  await page.waitForFunction(
    () =>
      document.querySelector('#load')?.hidden ||
      document.querySelector('#loadtext')?.textContent.includes('Unable'),
    undefined,
    { timeout: 90000 },
  )
  assert.deepEqual(errors, [])
  await visible('#home')
  assert.equal(await page.locator('html.pad').count(), 0, 'idle controller took over')
  await choose('Settings')
  await visible('html.pad #settings #sens:focus')
  const original = Number(await page.locator('#sens').inputValue())
  await tap('Right')
  await page.waitForFunction((before) => document.querySelector('#sens').valueAsNumber > before, original)
  await tap('B')
  await visible('#home')
  await choose('New game')
  await visible('#hud')
  await hint('pad', 'Pull power cell')
  assert.deepEqual(await page.locator('#action kbd').allTextContents(), ['X'])
  await tap('X')
  await hint('pad', 'Drop')
  assert.deepEqual(await page.locator('#action kbd').allTextContents(), ['X', 'RT'])
  await tap('RT')
  await page.waitForFunction(() => document.querySelector('#action').dataset.hint !== 'Drop')
  await tap('Start')
  await visible('html.pad #menu[data-mode="pause"]')
  await tap('Start')
  await visible('html.pad #hud')

  await page.keyboard.press('r')
  await hint('keys', 'Pull power cell')
  assert.deepEqual(await page.locator('#action kbd').allTextContents(), ['E'])
  await page.keyboard.press('e')
  await hint('keys', 'Drop')
  await tap('X')
  await visible('html.pad #hud')
  await page.waitForFunction(() => document.querySelector('#action').dataset.hint !== 'Drop')
  await page.evaluate(() => window.simulatedPad.disconnect())
  await visible('html:not(.pad) #menu[data-mode="pause"]')
  await page.keyboard.press('Enter')
  await visible('html:not(.pad) #hud')
  await page.waitForFunction(() => document.querySelector('#action').dataset.input === 'keys')
  assert.deepEqual(errors, [])
  console.log('Simulated gamepad passed settings, pickup, throw, pause, keyboard handoff and disconnect.')
} finally {
  await browser.close()
}
