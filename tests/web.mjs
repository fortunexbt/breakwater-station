import { chromium, webkit, firefox, devices } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const site = process.env.SITE || 'http://127.0.0.1:4173/'
const dest = process.env.SCREENSHOTS
if (dest) mkdirSync(dest, { recursive: true })
const variant = process.argv[2] || 'desktop'
const phone = variant === 'iphone' || variant === 'android' || variant === 'small'
const tablet = variant === 'tablet'
const touch = phone || tablet
const apple = variant === 'iphone' || variant === 'tablet' || variant === 'webkit'
const device =
  devices[{ iphone: 'iPhone 13', android: 'Pixel 5', tablet: 'iPad (gen 7)', small: 'iPhone SE' }[variant]]
if (touch) assert.ok(device, 'Phone preset not found')
const browser = apple
  ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH, timeout: 120000 })
  : variant === 'firefox'
    ? await firefox.launch({ executablePath: process.env.FIREFOX_PATH, timeout: 120000 })
    : await chromium.launch({ channel: 'chrome', timeout: 120000 })
try {
  const viewport = device?.viewport || { width: 1512, height: 945 }
  const context = await browser.newContext({ ...device, viewport, bypassCSP: false })
  const page = await context.newPage()
  const errors = [],
    requested = []
  page.setDefaultTimeout(75000)
  page.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('Sound unavailable:')) {
      errors.push(m.text().slice(0, 800))
      console.log(m.text().slice(0, 800))
    }
  })
  page.on('pageerror', (e) => {
    errors.push(String(e))
    console.log(e.message)
  })
  page.on('request', (req) => {
    if (!req.url().startsWith('http')) return
    const url = new URL(req.url())
    requested.push(url.pathname)
    if (url.origin !== new URL(site).origin) errors.push(`Cross-origin request ${url.origin}`)
  })
  page.on('response', (resp) => {
    if (resp.status() >= 400) errors.push(`${resp.url()} ${resp.status()}`)
  })
  const capture = async (name, checkScene = false) => {
    if (!dest && !checkScene) return
    const frame = await page.screenshot({
      type: 'jpeg',
      quality: 94,
      scale: 'css',
      path: dest ? resolve(dest, `${variant}-${name}.jpg`) : undefined,
    })
    if (checkScene) {
      const { width, height } = await sharp(frame).metadata()
      const region = {
        left: Math.round(width * 0.22),
        top: Math.round(height * 0.32),
        width: Math.round(width * 0.54),
        height: Math.round(height * 0.25),
      }
      const pixels = await sharp(frame).extract(region).raw().toBuffer()
      const sum = pixels.reduce((a, b) => a + b, 0) / pixels.length
      const contrast = Math.sqrt(pixels.reduce((a, b) => a + (b - sum) ** 2, 0) / pixels.length)
      assert.ok(sum > 12 && sum < 240 && contrast > 9, `A blank scene was rendered ${name}`)
    }
  }
  const click = async (locator) => (touch ? locator.tap() : locator.click())
  const nav = async (name) => click(page.locator('#choices').getByRole('button', { name, exact: true }))
  const button = (action) => page.locator(`#touchControls [data-action="${action}"]`)
  const hint = (label) =>
    page.waitForFunction((value) => document.getElementById('action').dataset.hint === value, label)
  const pause = async () => {
    if (touch) await click(button('pause'))
    else await page.keyboard.press('p')
    await page.locator('#menu[data-mode="pause"]').waitFor()
  }
  const checkBounds = async () => {
    const bad = await page.evaluate(() => {
      const ids = [
        '#title',
        '#menu nav',
        '#share',
        '#mission',
        '#radio',
        '#suit',
        '#action',
        '#touchStick',
        '#touchControls button',
      ]
      const boxes = Array.from(document.querySelectorAll(ids.join(',')))
        .filter((el) => el.getClientRects().length)
        .map((el) => [el.id || el.dataset.action || el.tagName, el.getBoundingClientRect()])
      const issues = []
      for (const [a, rect] of boxes) {
        if (
          rect.left < -0.5 ||
          rect.right > innerWidth + 0.5 ||
          rect.top < -0.5 ||
          rect.bottom > innerHeight + 0.5
        )
          issues.push(`${a} offscreen`)
        for (const [b, r] of boxes) {
          if (a >= b) continue
          if (
            Math.min(rect.right, r.right) - Math.max(rect.left, r.left) > 1 &&
            Math.min(rect.bottom, r.bottom) - Math.max(rect.top, r.top) > 1
          )
            issues.push(`${a} overlaps ${b}`)
        }
      }
      return issues
    })
    assert.deepEqual(bad, [], `${variant} geometry ${JSON.stringify(bad)}`)
  }
  console.log(variant, site, viewport)
  const response = await page.goto(site, { waitUntil: 'domcontentloaded', timeout: 120000 })
  assert.equal(response.status(), 200)
  const html = await response.text()
  const maps = JSON.parse(html.match(/id="maps" type="application\/json">([^<]+)<\/script>/)[1])
  const sounds = JSON.parse(html.match(/id="sounds" type="application\/json">([^<]+)<\/script>/)[1])
  await page.waitForFunction(
    () => document.querySelector('#load')?.hidden || !document.querySelector('#retry')?.hidden,
    undefined,
    { timeout: 150000 },
  )
  assert.deepEqual(errors, [])
  assert.ok(
    await page.locator('#load').evaluate((el) => el.hidden),
    await page.locator('#loadtext').textContent(),
  )
  assert.equal(await page.evaluate(() => typeof window.lab), 'undefined')
  assert.equal(await page.title(), 'Half Life 3')
  await page.locator('#home').waitFor()
  const tier = await page.locator('html').getAttribute('data-quality')
  const received = requested
    .filter((n) => /\/(wall|iron|blue|grate|floor)[cnr]\.[^.]+\.(webp|jpg)$/.test(n))
    .sort()
  assert.deepEqual(
    received,
    Object.values(maps)
      .map((entry) => entry[tier])
      .sort(),
  )
  const soundtrack = Object.values(sounds).sort()
  assert.equal(soundtrack.length, 48)
  assert.deepEqual(requested.filter((path) => path.endsWith('.mp3')).sort(), soundtrack)
  console.log(variant, 'auto', tier, 'loaded the selected 15 textures and 48 sounds')
  await checkBounds()
  await capture('home', true)
  if (touch) assert.ok(await page.locator('html.touch').count())
  await nav('Settings')
  await page.locator('#settings').waitFor()
  await capture('settings')
  assert.equal(await page.locator('#quality').inputValue(), 'auto')
  await click(page.locator('#openMixer'))
  await page.locator('#mixer').waitFor()
  await capture('mixer')
  const preview = page.locator('#sample')
  const pressed = () => preview.getAttribute('aria-pressed')
  await click(preview)
  assert.equal(await pressed(), 'true')
  const night = page.locator('#night')
  await click(night)
  assert.ok(await night.isChecked())
  for (const name of ['master', 'effects', 'ambient', 'music', 'voice']) {
    const fader = page.locator(`#${name}`)
    const initial = await fader.inputValue()
    await fader.fill('0.45')
    assert.equal(
      await page.evaluate((key) => JSON.parse(localStorage.getItem('bw.settings'))[key], name),
      0.45,
    )
    await fader.fill(initial)
  }
  await click(page.locator('#mixer .back'))
  assert.equal(await pressed(), 'false')
  await click(page.locator('#openMixer'))
  await click(preview)
  assert.equal(await pressed(), 'true')
  await click(preview)
  assert.equal(await pressed(), 'false')
  assert.ok(await night.isChecked())
  await click(night)
  assert.equal(await night.isChecked(), false)
  await click(page.locator('#mixer .back'))
  console.log(variant, 'mixer controls, Night mode and saved mix passed')
  if (variant === 'desktop') {
    const quality = page.locator('#quality')
    for (const selected of ['lite', 'standard', 'max', 'auto']) {
      await quality.selectOption(selected)
      await page.locator('#quality:not([aria-busy])').waitFor()
      assert.equal(
        await page.locator('html').getAttribute('data-quality'),
        selected === 'auto' ? tier : selected,
      )
      assert.ok(!(await page.locator('#qualityNote').textContent()).includes('could not load'))
      assert.deepEqual(errors, [])
      await click(page.locator('#settings .back'))
      await capture(selected, true)
      await nav('Settings')
    }
    console.log('Live Performance → High → MAX → Auto, with complete textures')
  }
  await click(page.locator('#settings .back'))
  await nav('Controls')
  await page.locator(touch ? '.touchGuide' : '.keyboardGuide').waitFor()
  await capture('controls')
  await click(page.locator('#manual .back'))
  await nav('New game')
  await page.locator('#hud').waitFor()
  await hint('Pull power cell')
  await capture('dock', true)
  await checkBounds()
  if (touch) await click(button('use'))
  else await page.keyboard.press('e')
  await hint('Drop')
  await capture('held', true)
  if (touch) {
    await click(button('focus'))
    assert.equal(await button('focus').getAttribute('aria-pressed'), 'true')
    await click(button('focus'))
    await click(button('pulse'))
  } else await page.keyboard.press('f')
  await page.waitForFunction(() => document.querySelector('#action').dataset.hint !== 'Drop')
  await pause()
  await capture('pause')
  await checkBounds()
  if (touch) {
    await page.setViewportSize({ width: viewport.height, height: viewport.width })
    await page.waitForFunction(() => innerWidth > innerHeight)
    await checkBounds()
    await nav('Restart checkpoint')
    await hint('Pull power cell')
    await capture('landscape', true)
    await checkBounds()
    await click(button('use'))
    await hint('Drop')
    await click(button('pulse'))
    await page.waitForFunction(() => document.querySelector('#action').dataset.hint !== 'Drop')
    await click(button('surge'))
    await button('surge').and(page.locator('.charging')).waitFor()
    if (!apple) {
      const cdp = await context.newCDPSession(page)
      const [w, h] = await page.evaluate(() => [innerWidth, innerHeight])
      const move = (type, points) =>
        cdp.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: points.map(([x, y], id) => ({ x, y, id })),
        })
      await move('touchStart', [
        [w * 0.18, h * 0.62],
        [w * 0.68, h * 0.35],
      ])
      await move('touchMove', [
        [w * 0.18, h * 0.38],
        [w * 0.6, h * 0.45],
      ])
      await page.locator('#touchStick.tracking.running').waitFor()
      await capture('multitouch')
      await move('touchEnd', [])
      await page.locator('#touchStick.tracking').waitFor({ state: 'hidden' })
    }
    await pause()
  }
  await nav('Resume')
  await page.locator('#hud').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    variant,
    'menus, controls, cell pickup, throw, pause and resume passed',
    touch ? 'with touch, rotation and surge' : 'with keyboard',
  )
} finally {
  await browser.close()
}
