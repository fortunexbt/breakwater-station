import { chromium, webkit } from '@playwright/test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { writeFileSync } from 'node:fs'
const isWebkit = process.argv.includes('--webkit')
const count = Number(process.env.FRAMES ?? 180)
const browser = isWebkit
  ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  : await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1512, height: 982 }, deviceScaleFactor: 2 })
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
try {
  await page.goto(pathToFileURL(resolve(process.env.BENCH || 'dist/test.html')).href)
  await page.waitForFunction(() => window.lab)
  await page.getByText('New game', { exact: true }).click()
  const config = await page.evaluate(() => {
    window.lab.manual(true)
    const c = document.querySelector('canvas'),
      gl = c.getContext('webgl2')
    const dbg = gl.getExtension('WEBGL_debug_renderer_info')
    return {
      renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unavailable',
      width: c.width,
      height: c.height,
      ratio: devicePixelRatio,
      timer: !!gl.getExtension('EXT_disjoint_timer_query_webgl2'),
    }
  })
  console.log(JSON.stringify(config))
  const results = []
  for (const stage of [0, 1, 2, 3]) {
    const result = await page.evaluate(
      async ({ stage, count }) => {
        const lab = window.lab,
          g = lab.sim
        const c = document.querySelector('canvas'),
          gl = c.getContext('webgl2')
        const raf = () => new Promise((r) => requestAnimationFrame(r))
        let prev = await raf(),
          fence = null
        const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
        const sampleTimer = ext && !lab.gpu
        const dt = [],
          cpu = [],
          queue = [],
          scale = [],
          gpu = [],
          pending = []
        for (let i = 0; i <= count; i++) {
          const t = await raf()
          if (fence) {
            const completed = gl.clientWaitSync(fence, 0, 0)
            queue.push(completed === gl.TIMEOUT_EXPIRED)
            gl.deleteSync(fence)
          }
          const start = performance.now()
          const delta = i === 0 ? 16.667 : t - prev
          if (i === 0) g.reset({ section: stage, logs: 0 })
          else dt.push(delta)
          const s = g.s
          s.yaw = Math.sin(i * 0.036) * 0.53
          s.pitch = Math.sin(i * 0.062) * 0.19
          if (i % 42 === 14) g.fire(true)
          if (i % 42 === 24) g.fire(false)
          if (i === 90) g.rewind()
          if (i === 52) g.jump()
          g.keys.delete('KeyA')
          g.keys.delete('KeyD')
          g.keys.add(i % 72 < 36 ? 'KeyA' : 'KeyD')
          if (stage === 0 || stage === 1) g.keys.add('KeyW')
          if (sampleTimer) {
            const q = gl.createQuery()
            gl.beginQuery(ext.TIME_ELAPSED_EXT, q)
            pending.push(q)
          }
          lab.draw(Math.max(0.001, Math.min(0.08, delta / 1000)))
          if (sampleTimer) {
            gl.endQuery(ext.TIME_ELAPSED_EXT)
            if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
              for (const q of pending) gl.deleteQuery(q)
              pending.length = 0
            }
            while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
              const q = pending.shift()
              gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6)
              gl.deleteQuery(q)
            }
          } else if (lab.gpu?.() > 0) gpu.push(lab.gpu())
          cpu.push(performance.now() - start)
          scale.push(lab.resolution?.() ?? [c.width, c.height])
          fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
          prev = t
        }
        if (fence) gl.deleteSync(fence)
        const sorted = [...dt].sort((a, b) => a - b)
        const frames = dt.length
        for (const q of pending) gl.deleteQuery(q)
        const gp = [...gpu].sort((a, b) => a - b)
        return {
          stage,
          frames,
          gpuMs: [0.5, 0.95, 0.99].map((q) => Math.round(gp[Math.floor(q * gp.length)] * 100) / 100),
          meanFPS: +((frames * 1000) / dt.reduce((a, b) => a + b, 0)).toFixed(2),
          p50: +sorted[Math.floor(frames * 0.5)].toFixed(2),
          p95: +sorted[Math.floor(frames * 0.95)].toFixed(2),
          p99: +sorted[Math.floor(frames * 0.99)].toFixed(2),
          max: +sorted.at(-1).toFixed(2),
          over17: dt.filter((x) => x > 17).length,
          missedVsync: dt.filter((x) => x >= 25).length,
          lateGPU: queue.filter(Boolean).length,
          submitP95: +[...cpu].sort((a, b) => a - b)[Math.floor(frames * 0.95)].toFixed(2),
          sizes: [...new Set(scale.map((x) => x.join('x')))],
          dt,
          cpu,
          queue,
        }
      },
      { stage, count },
    )
    const { dt, cpu, queue, ...brief } = result
    console.log(brief)
    results.push(result)
  }
  if (issues.length) throw Error(issues.join(','))
  if (process.env.REPORT) writeFileSync(process.env.REPORT, JSON.stringify({ config, results }, null, 2))
} finally {
  await page.close()
  await browser.close()
}
