import { chromium } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
execFileSync(process.execPath, ['build.mjs', '--test'], { stdio: 'inherit' })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
page.setDefaultTimeout(90000)
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('request', (r) => {
  if (r.url().startsWith('http')) errors.push(r.url())
})
try {
  await page.goto(pathToFileURL(resolve('dist/test.html')).href)
  await page.waitForFunction(
    () => window.lab || document.querySelector('#loadtext').textContent.includes('Unable'),
  )
  assert.deepEqual(errors, [])
  const click = (name) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).click()
  await click('Controls')
  await click('Back')
  await click('Settings')
  await page.locator('#sound').uncheck()
  await click('Back')
  await click('Credits')
  await click('View licenses')
  await click('Back')
  await page.evaluate(() => {
    document.querySelector('canvas').requestPointerLock = () => Promise.reject(new Error('not available'))
  })
  await click('New game')
  await page.keyboard.press('e')
  assert.equal(await page.evaluate(() => window.lab.sim.s.held), 0)
  await page.mouse.move(640, 400)
  await page.mouse.down()
  await page.mouse.move(780, 450, { steps: 4 })
  await page.mouse.up()
  assert.equal(await page.evaluate(() => window.lab.sim.s.held), 0)
  assert.ok(await page.evaluate(() => Math.abs(window.lab.sim.s.yaw) > 0.05))
  await page.keyboard.press('f')
  assert.equal(await page.evaluate(() => window.lab.sim.s.held), -1)
  console.log('Pointer lock denied. E acquired the cell, drag kept it and F threw it.')
  await page.evaluate(() => {
    delete document.querySelector('canvas').requestPointerLock
  })

  await page.keyboard.down('w')
  await page.waitForFunction(() => window.lab.sim.s.p.z < 12)
  await page.keyboard.up('w')
  await page.keyboard.press('p')
  await page.waitForFunction(() => window.lab.mode === 'pause')
  await click('Restart checkpoint')
  await page.waitForFunction(() => window.lab.mode === 'playing')
  await page.evaluate(() => window.lab.manual(true))
  const playthrough = await page.evaluate(() => {
    const { sim: g, draw } = window.lab
    const { s, rig, stationData } = g
    const log = []
    function check(condition, label) {
      if (!condition)
        throw Error(
          `${label} ${JSON.stringify({ p: s.p, held: s.held, health: s.hp, task: document.querySelector('#task').textContent, section: s.section, logs: s.logs, time: s.time })}`,
        )
      log.push(label)
    }
    function wait(seconds) {
      for (let i = 0; i < Math.round(seconds * 60); i++) g.tick(1 / 60)
    }
    function point({ x, y, z }) {
      const dx = x - s.p.x,
        dz = z - s.p.z
      const yaw = Math.atan2(-dx, -dz),
        pitch = Math.atan2(y - s.p.y - 1.64, Math.hypot(dx, dz))
      g.turn(s.yaw - yaw, s.pitch - pitch)
    }
    function walk(x, z) {
      const d = Math.hypot(x - s.p.x, z - s.p.z)
      point({ x, y: 1.64, z })
      g.keys.add('KeyW')
      wait(d / 4.54)
      g.keys.delete('KeyW')
      wait(0.28)
      if (Math.hypot(x - s.p.x, z - s.p.z) > 0.24)
        throw Error(`walk to ${[x, z]}, got ${JSON.stringify(s.p)}`)
    }
    function interact(pos) {
      point(pos)
      g.use()
      wait(0.12)
    }
    function fire(pos) {
      point(pos)
      g.fire(true)
      g.fire(false)
      wait(0.21)
    }
    function clear() {
      const list = rig.foes.filter((o) => o.section === s.section)
      for (let i = 0; i < 70 && list.some((f) => f.health > 0); i++) {
        const f = list.find((o) => o.health > 0)
        fire(f.root.position)
      }
      check(
        list.every((f) => f.health <= 0),
        `defeat section ${s.section}`,
      )
    }
    function finalFight(choice) {
      for (let i = 0; i < 70 && rig.nodes.some((n) => n.hp); i++)
        fire(rig.nodes.find((n) => n.hp).root.position)
      check(
        rig.nodes.every((n) => !n.hp),
        'bring down shield',
      )
      clear()
      wait(0.8)
      draw(0.016)
      const dest = rig.choices[choice].pos
      walk(dest.x, -73.25)
      interact(dest)
      check(s.ending === choice + 1, `select ending ${choice}`)
      for (let i = 0; i < 60 && window.lab.mode === 'playing'; i++) g.tick(0.1)
      check(window.lab.mode === 'end', `reach credits ${choice}`)
    }
    const breaks = stationData.breakables
    const front = breaks.find(
      (b) => b.kind === 'metal' && b.block.containsPoint({ x: -5.93, y: 0.7, z: 6.53 }),
    )
    const crate = { x: -5.93, y: 0.7, z: 6.53 }
    g.reset({ section: 0, logs: 0 })
    fire(crate)
    check(front.root.visible, 'first impact damages the crate')
    fire(crate)
    check(
      !front.root.visible && !stationData.solid.includes(front.block),
      'fracture cargo and clear collision',
    )
    draw(0.016)
    wait(1.5)
    point({ x: -3.8, y: 2, z: -5 })
    g.surge()
    wait(0.2)
    draw(0.016)
    check(g.damage.breached, 'surge breaches the concrete panel')
    wait(0.6)
    // Walking only checks the intact wall collider. Check the visible debris at player height too.
    const panel = breaks.find((b) => b.breach)
    const rubble = panel.root.parent.children.filter((o) => o.material?.[0] === panel.surface)
    const passage = panel.block.clone()
    passage.min.x += 1
    passage.max.x -= 1
    passage.min.y = 1.2
    passage.max.y = 1.8
    const bounds = panel.block.clone()
    check(
      rubble.length > 0 && rubble.every((o) => !bounds.setFromObject(o).intersectsBox(passage)),
      'concrete fragments clear the passage',
    )
    walk(-3.8, -7.1)
    check(s.section === 1, 'enter hall through destroyed wall')
    g.reset(g.snapshot())
    check(g.damage.breached && !front.root.visible, 'checkpoint preserves the destroyed passage')
    const drone = rig.foes[0]
    point(drone.root.position)
    g.surge()
    check(drone.health <= 0, 'surge hits the targeted drone')
    g.reset({ section: 0, logs: 0 })
    check(
      front.root.visible && stationData.solid.includes(front.block) && !g.damage.breached,
      'rebuild cargo and wall on restart',
    )
    interact(g.items[2].root.position)
    point({ x: -5.93, y: 0.88, z: 6.53 })
    wait(0.7)
    g.tap()
    wait(0.58)
    check(!front.root.visible, 'thrown drum crushes a crate')
    g.reset({ section: 0, logs: 0 })
    fire({ x: 34, y: 1.43, z: -35 })
    check(g.damage.falling[1], 'sever offshore crane')
    wait(1.6)
    draw(0.016)
    g.reset({ section: 1, logs: 0 })
    check(!g.damage.falling[1], 'restore offshore crane')
    fire({ x: -9.1, y: 3.55, z: -6 })
    check(
      breaks.some((b) => b.kind === 'glass' && !b.root.visible),
      'shatter hall glass',
    )
    draw(0.016)
    g.reset({ section: 0, logs: 0 })
    wait(1)
    walk(-1, 8)
    g.rewind()
    wait(1)
    check(Math.abs(s.p.z - 13) < 0.03, 'personal rewind returns to start')
    g.jump()
    wait(0.28)
    check(s.p.y > 0.9, 'jump')
    wait(0.5)
    interact(rig.cells[0].root.position)
    check(s.held === 0, 'grab')
    point({ x: -6, y: 1, z: 13 })
    wait(0.45)
    g.fire(true)
    g.fire(false)
    wait(0.55)
    g.recall()
    check(
      s.held === -1 && rig.cells[0].root.position.distanceTo(rig.cells[0].origin) < 0.02,
      'throw and recall',
    )
    const cargo = g.items[2]
    interact(cargo.root.position)
    check(s.held === 2, 'link to a loose drum')
    wait(0.55)
    point({ x: -6, y: 1, z: 12 })
    g.tap()
    wait(0.1)
    check(s.held === -1 && cargo.v.length() > 5, 'throw physical cargo')
    wait(0.4)
    walk(-3.9, 3)
    interact(rig.terminals[0].pos)
    check(s.logs === 1, 'first log')
    walk(0, 7)
    interact(rig.cells[0].root.position)
    check(s.held === 0, 'pull again')
    walk(2.62, -1.69)
    wait(2)
    check(stationData.gates[0].k.position.y >= 3.9, 'socket opens door')
    walk(0, -3.3)
    walk(0, -7.12)
    check(s.section === 1, 'enter hall')
    wait(3.1)
    check(s.hp < 100, 'drone can hit player')
    const before = s.hp
    g.rewind()
    wait(0.9)
    check(s.hp > before, 'rewind restores suit')
    clear()
    walk(2.5, -10.9)
    interact(rig.terminals[1].pos)
    check(s.logs === 3, 'second log')
    walk(0, -17.5)
    wait(2)
    fire(rig.switches[0].pos)
    check(rig.switches[0].on, 'breaker energized')
    wait(9.2)
    check(!rig.switches[0].on, 'breaker timeout')
    for (const sw of rig.switches) fire(sw.pos)
    wait(1.7)
    check(stationData.gates[1].k.position.y >= 3.9, 'synchronized breakers')
    walk(0, -29)
    check(s.section === 2, 'reach bridge')
    g.keys.add('KeyW')
    wait(2.4)
    g.clear()
    wait(2)
    check(s.p.z === -28.5 && s.section === 2, 'fall respawn')
    clear()
    walk(0, -33.5)
    interact(rig.cells[1].root.position)
    check(s.held === 1, 'grab over water')
    wait(1.4)
    point(rig.cells[1].socket)
    wait(3.2)
    check(rig.cells[1].locked && stationData.span.min.z < -41, 'extend bridge')
    walk(0, -43.1)
    walk(-2.2, -44)
    interact(rig.terminals[2].pos)
    check(s.logs === 7, 'third log')
    walk(0, -47)
    walk(0, -55.65)
    check(s.section === 3, 'enter array')
    draw(1 / 60)
    finalFight(0)
    window.lab.play(g.snapshot())
    finalFight(1)
    return log
  })
  console.log(playthrough.join(' · '))
  await page.reload()
  await page.waitForFunction(
    () => window.lab || document.querySelector('#loadtext').textContent.includes('Unable'),
  )
  assert.deepEqual(errors, [])
  await click('Continue')
  assert.equal(await page.evaluate(() => window.lab.sim.s.section), 3)
  assert.equal(await page.evaluate(() => window.lab.sim.s.logs), 7)
  assert.equal(await page.locator('#sound').isChecked(), false)
  assert.deepEqual(errors, [])
  console.log('Checkpoint, logs and settings survived reload. No external requests or runtime errors.')
} finally {
  await page.close()
  await browser.close()
}
