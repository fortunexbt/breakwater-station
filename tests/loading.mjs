import assert from 'node:assert/strict'
import { chromium, devices } from '@playwright/test'

const site = process.env.SITE || 'http://127.0.0.1:4173/'
const enginePath = /\/r\/engine\.[^/?]+\.js(?:\?.*)?$/
const wallPath = /\/r\/walln\.[^/?]+\.jpg(?:\?.*)?$/
const browser = await chromium.launch({ channel: 'chrome', timeout: 120000 })
try {
  const page = await browser.newPage({ ...devices['Pixel 5'], hasTouch: true })
  page.setDefaultTimeout(75000)
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const menu = page.locator('#menu'),
    hud = page.locator('#hud'),
    loader = page.locator('#load')
  const choice = (name) => page.locator('#choices').getByRole('button', { name, exact: true })
  const touch = (name) => page.locator(`#touchControls [data-action="${name}"]`).tap()
  const hint = (name) =>
    page.waitForFunction((value) => document.querySelector('#action').dataset.hint === value, name)

  async function block(pattern) {
    const gate = Promise.withResolvers()
    let intercepted = false
    await page.route(pattern, async (route) => {
      intercepted = true
      await gate.promise
      await route.continue()
    })
    return {
      release: gate.resolve,
      wait: () => (intercepted ? undefined : page.waitForRequest(pattern)),
    }
  }

  async function run(start) {
    const first = start === 'New game'
    const engine = await block(enginePath)
    const wall = await block(wallPath)
    try {
      const options = { waitUntil: 'commit', timeout: 120000 }
      const [, response] = await Promise.all([
        engine.wait(),
        first ? page.goto(site, options) : page.reload(options),
      ])
      assert.equal(response.status(), 200)
      await menu.waitFor()
      await choice(start).waitFor()
      assert.deepEqual(errors, [])
      if (first) {
        await choice('Controls').tap()
        await page.locator('#manual .touchGuide').waitFor()
        await page.locator('#manual .back').tap()
        await choice(start).tap()
        await choice('Cancel start').tap()
        await choice(start).waitFor()
        assert.equal(await choice('Cancel start').count(), 0)
      }
      await choice(start).tap()
      await choice('Cancel start').waitFor()
      assert(await hud.isHidden())
      assert(await menu.isVisible())

      const engineLoaded = page.waitForResponse(enginePath)
      const wallRequested = wall.wait()
      engine.release()
      const [script] = await Promise.all([engineLoaded, wallRequested])
      assert(script.ok(), script.url())
      await loader.waitFor()
      assert(await hud.isHidden(), 'Gameplay started before the wall texture arrived')
      assert.deepEqual(errors, [])
      wall.release()
      await page.waitForFunction(
        () => document.querySelector('#load').hidden || !document.querySelector('#retry').hidden,
        undefined,
        { timeout: 150000 },
      )
      assert.deepEqual(errors, [])
      assert(await loader.evaluate((el) => el.hidden), await page.locator('#loadtext').textContent())
      await hud.waitFor()
      await hint('Pull power cell')
      await touch('use')
      await hint('Drop')
      await touch('pause')
      await page.locator('#menu[data-mode="pause"]').waitFor()
      await choice('Resume').waitFor()
      assert.deepEqual(errors, [])
      console.log('Chrome, emulated Pixel 5:', start, 'queued during loading, then pickup and pause passed')
    } finally {
      engine.release()
      wall.release()
      await page.unrouteAll({ behavior: 'wait' })
    }
  }

  await run('New game')
  await run('Continue')
} finally {
  await browser.close()
}
