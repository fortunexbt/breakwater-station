import { chromium, webkit } from '@playwright/test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const isWebkit = process.argv.includes('--webkit')
const id = isWebkit ? 'webkit' : 'chrome'
const browser = isWebkit
  ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  : await chromium.launch({ channel: 'chrome' })
const dest = process.env.SCREENSHOTS
if (dest) mkdirSync(dest, { recursive: true })
const page = await browser.newPage({ viewport: { width: 1512, height: 982 } })
const issues = []
page.on('pageerror', (e) => {
  issues.push(String(e))
  console.error(e)
})
page.on('console', (m) => {
  if (m.type() === 'error') {
    issues.push(m.text())
    console.error(m.text().slice(0, 320))
  }
})
page.on('request', (r) => {
  if (r.url().startsWith('http')) issues.push(r.url())
})
const photo = async (n) => {
  if (dest) await page.screenshot({ path: resolve(dest, `${id}-${n}.jpg`), quality: 95 })
}
try {
  await page.goto(pathToFileURL(resolve(process.env.RELEASE || 'dist/Half Life 3.html')).href)
  await page.locator('#load').waitFor({ state: 'hidden', timeout: 90000 })
  assert.equal(await page.evaluate(() => typeof window.lab), 'undefined')
  await photo('menu')
  await page.getByText('New game', { exact: true }).click()
  await page.waitForTimeout(500)
  await photo('dock')
  await page.keyboard.press('e')
  await page.waitForFunction(() => document.querySelector('#action').textContent.includes('Drop'))
  await page.keyboard.down('w')
  await page.waitForTimeout(900)
  await page.keyboard.up('w')
  await photo('held')
  await page.keyboard.press('p')
  await page.getByText('Resume', { exact: true }).waitFor({ timeout: 3000 })
  await page.setViewportSize({ width: 1024, height: 640 })
  await page.getByRole('button', { name: 'Controls', exact: true }).click()
  await photo('manual')
  await page.locator('#manual .back').click()
  await page.getByText('Resume', { exact: true }).click()
  await page.locator('#hud').waitFor()
  await page.keyboard.press('f')
  await page.waitForFunction(() => !document.querySelector('#action').textContent.includes('Drop'))
  assert.deepEqual(issues, [])
  console.log(
    id,
    'offline release launched, acquired and threw cell, paused, opened controls, resized and resumed.',
  )
} finally {
  await page.close()
  await browser.close()
}
