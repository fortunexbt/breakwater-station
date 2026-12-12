import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  p.on('pageerror', console.error)
  p.on('console', (m) => {
    if (m.type() !== 'log') console.log(m.text().slice(0, 600))
  })
  await p.goto(pathToFileURL(resolve('dist/test.html')).href)
  await p.waitForFunction(() => window.lab, null, { timeout: 90000 })
  const folder = process.env.SCREENSHOTS || resolve('dist/screenshots')
  mkdirSync(folder, { recursive: true })
  const snap = async (name) => {
    await p.evaluate(() => {
      const lab = window.lab
      lab.manual(true)
      for (let n = 0; n < 6; n++) lab.draw(1 / 120)
    })
    await p.screenshot({ path: resolve(folder, `${name}.jpg`), quality: 95 })
  }
  await snap('menu')
  await p.getByText('New game', { exact: true }).click()
  await p.evaluate(() => {
    window.lab.manual(true)
    window.lab.draw(0.016)
  })
  await snap('start')
  await p.evaluate(() => {
    const { sim: g, draw } = window.lab
    g.use()
    for (let i = 0; i < 38; i++) g.tick(1 / 60)
    draw(0.016)
  })
  await snap('held')
  await p.evaluate(() => {
    const { sim: g, draw } = window.lab
    g.reset({ section: 0, logs: 0 })
    g.s.p.set(-3.8, 0, 1.8)
    g.s.pitch = 0.03
    g.surge()
    for (let i = 0; i < 18; i++) g.tick(1 / 60)
    draw(0.016)
  })
  await snap('breach')
  await p.evaluate(() => {
    const { sim: g, draw } = window.lab
    g.reset({ section: 0, logs: 0 })
    g.s.yaw = -0.615
    g.s.pitch = 0.02
    g.damage.topple(1)
    for (let i = 0; i < 99; i++) g.tick(1 / 60)
    draw(0.016)
  })
  await snap('collapse')
  for (let i = 1; i <= 3; i++) {
    await p.evaluate((i) => {
      const { sim: g, draw } = window.lab
      g.reset({ section: i, logs: 0 })
      for (let j = 0; j < 39; j++) g.tick(1 / 60)
      draw(0.016)
    }, i)
    await snap(`area${i}`)
    if (i === 1) {
      await p.evaluate(() => {
        const { sim: g, draw } = window.lab
        const { x, y, z } = g.rig.foes[0].root.position
        g.s.yaw = Math.atan2(-x, -z + g.s.p.z)
        g.s.pitch = Math.atan2(y - 1.64, Math.hypot(x, z - g.s.p.z))
        g.tap()
        draw(0.027)
      })
      await snap('arc')
    }
  }
  await p.evaluate(() => {
    const { sim: g, draw, manual } = window.lab
    manual(true)
    g.s.pitch = 0.14
    const f = g.rig.foes[5]
    f.health = 1
    for (const n of g.rig.nodes) n.hp = 0
    const { x, y, z } = f.root.position
    g.s.yaw = Math.atan2(-x, -z + g.s.p.z)
    g.s.pitch = Math.atan2(y - 1.64, Math.hypot(x, z - g.s.p.z))
    g.tap()
    for (let i = 0; i < 57; i++) g.tick(1 / 60)
    draw(0.016)
  })
  await snap('rupture')
  await p.evaluate(() => {
    const { sim: g, draw } = window.lab
    g.s.p.set(-3, 0, -73.25)
    g.s.yaw = 0
    for (const node of g.rig.nodes) {
      node.hp = 0
      node.root.visible = false
    }
    g.rig.foes[5].health = 0
    g.rig.foes[5].root.visible = false
    g.s.pitch = -0.12
    draw(1 / 60)
    g.use()
    for (let i = 0; i < 35; i++) g.tick(0.1)
    draw(0.016)
  })
  await snap('tide')
  console.log(
    await p.evaluate(() => [window.lab.mode, window.lab.sim.s.time, document.pointerLockElement?.tagName]),
  )
} finally {
  await browser.close()
}
