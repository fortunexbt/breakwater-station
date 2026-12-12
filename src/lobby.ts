import { $, canvas } from './dom'
import { choice, type Choice } from './quality'
import { sharing } from './share'
import type { Save } from './game'
import { Soundscape } from './audio'
import { yieldToUI } from './loading'

type Session = {
  play: (data?: Save, queued?: boolean) => void
  restart: () => Save
  reset: () => void
  configure: () => void
  graphics: () => Promise<void>
}
function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(`bw.${key}`) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}
function save(key: string, value: unknown) {
  try {
    localStorage.setItem(`bw.${key}`, JSON.stringify(value))
  } catch {
    /* Some private windows restrict local storage. */
  }
}
function createLobby() {
  const defaults = {
    sens: 1,
    quality: 'auto' as Choice,
    motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    sound: true,
    master: 0.95,
    effects: 1,
    ambient: 0.95,
    music: 0.85,
    voice: 1,
    night: false,
  }
  const settings = { ...defaults, ...read('settings', defaults) }
  settings.quality = choice(settings.quality)
  if (!Number.isFinite(settings.sens)) settings.sens = 1
  const audio = new Soundscape()
  const sample = $('sample') as HTMLButtonElement
  let stopSample: (() => void) | undefined
  const progress = $('progress') as HTMLProgressElement
  const quality = $('quality') as HTMLSelectElement
  const menu = $('menu'),
    choices = $('choices'),
    loader = $('load')
  const first: Save = { section: 0, logs: 0 }
  let saved = read<Save | null>('save', null)
  if (saved && (!Number.isInteger(saved.section) || saved.section < 0 || saved.section > 3)) saved = null
  let current = 'home',
    busy = true,
    failed = false
  function sampleState() {
    sample.disabled = !settings.sound || !audio.available
    sample.setAttribute('aria-pressed', String(!!stopSample))
    sample.textContent = !settings.sound
      ? 'Sound off'
      : !audio.available
        ? busy
          ? 'Preparing sound'
          : 'Sound unavailable'
        : stopSample
          ? 'Stop sample'
          : 'Play sample'
  }
  sample.onclick = () => {
    if (stopSample) return stopSample()
    stopSample = audio.playSample(() => {
      stopSample = undefined
      sampleState()
    })
    sampleState()
    if (!stopSample) sample.textContent = 'Sound unavailable'
  }
  window.addEventListener('blur', () => stopSample?.())
  window.addEventListener('pagehide', () => stopSample?.())
  let session: Session | undefined
  let queued: { button: HTMLButtonElement; name: string; data?: Save } | undefined
  function cancel() {
    if (!queued) return
    queued.button.textContent = queued.name
    queued.button.removeAttribute('aria-pressed')
    delete loader.dataset.queued
    queued = undefined
  }
  function stage(message: string, fraction: number) {
    if (failed) return
    $('loadtext').textContent = message
    progress.value = fraction
    $('percent').textContent = `${Math.floor(fraction * 100)}%`
    if (quality.hasAttribute('aria-busy')) $('qualityNote').textContent = `${message}…`
  }
  function problem(error: unknown) {
    if (failed) return
    failed = true
    busy = true
    cancel()
    console.error(error)
    stopSample?.()
    audio.pause()
    menu.hidden = true
    $('hud').hidden = true
    loader.classList.add('error')
    loader.hidden = false
    $('progress').hidden = true
    $('percent').hidden = true
    $('loadtext').textContent = /context lost/i.test(String(error))
      ? 'Graphics interrupted. Reconnect in Performance mode to continue from your checkpoint.'
      : /WebGL|context/i.test(String(error))
        ? 'Unable to start graphics. Open in a browser with WebGL 2 and hardware acceleration enabled.'
        : 'Unable to load the station. Check your connection and try again.'
    $('retry').hidden = false
    $('retry').onclick = () => location.reload()
  }
  function panel(name = 'home') {
    stopSample?.()
    cancel()
    current = name
    for (const el of document.querySelectorAll<HTMLElement>('#menu > section, #home')) {
      el.hidden = el.id !== name
      if (!el.hidden) el.scrollTop = 0
    }
    menu.dataset.panel = name
  }
  function add(name: string, action?: (b: HTMLButtonElement) => void) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = name
    button.onclick = () => action?.(button)
    button.onfocus = () => {
      for (const child of choices.children) child.classList.toggle('active', child === button)
    }
    if (!choices.firstElementChild) button.classList.add('active')
    choices.append(button)
    return button
  }
  function start(name: string, data?: Save) {
    add(name, (button) => {
      if (!busy && session) {
        session.play(data)
        return
      }
      if (queued?.button === button) {
        cancel()
        return
      }
      cancel()
      if (settings.sound) audio.prime()
      queued = { button, name, data }
      button.textContent = 'Cancel start'
      button.setAttribute('aria-pressed', 'true')
      loader.dataset.queued = 'true'
    })
  }
  function drain() {
    if (!queued || !session || busy || document.hidden) return
    const { data } = queued
    cancel()
    session.play(data, true)
  }
  function show(mode: 'intro' | 'pause' | 'end', outcome = 0, logs = 0) {
    if (failed) return
    menu.dataset.mode = mode
    menu.hidden = false
    $('hud').hidden = true
    panel()
    $('caption').hidden = mode !== 'end'
    choices.replaceChildren()
    const title = $('title')
    function mainMenu() {
      session?.reset()
      show('intro')
    }
    if (mode === 'end') {
      title.textContent = outcome === 1 ? 'HIGH WATER' : '83 SECONDS'
      const coda =
        logs === 7 ? ' On the buoy channel, twelve voices answer.' : ' The buoy channel stays quiet.'
      $('caption').textContent =
        (outcome === 1
          ? 'The clocks agree for the first time in forty years. A wall of water folds over Breakwater. Mara counts the seconds until she hears the launch.'
          : 'The tide climbs back into the sky. You wake on the landing deck. A new line is scratched into the rail. “This time, try the buoy.”') +
        coda
      start('Replay the array', session?.restart())
      start('New game', first)
      add('Main menu', mainMenu)
      return
    }
    if (mode === 'pause') {
      title.textContent = 'PAUSED'
      start('Resume')
      start('Restart checkpoint', session?.restart())
    } else {
      title.innerHTML = 'HALF LIFE <b>3</b>'
      if (saved) start('Continue', saved)
      start('New game', first)
    }
    add('Controls', () => panel('manual'))
    add('Settings', () => panel('settings'))
    if (mode === 'intro') add('Credits', () => panel('credits'))
    else add('Main menu', mainMenu)
  }
  const faders = ['master', 'effects', 'ambient', 'music', 'voice'] as const
  function configure() {
    audio.configure(settings)
    sampleState()
    session?.configure()
    for (const name of ['motion', 'sound', 'night'] as const)
      ($(name) as HTMLInputElement).checked = settings[name]
    for (const name of ['sens', 'quality', ...faders] as const)
      ($(name) as HTMLInputElement).value = String(settings[name])
    save('settings', settings)
  }
  for (const name of ['motion', 'sound', 'night'] as const) {
    $(name).onchange = (e) => {
      settings[name] = (e.target as HTMLInputElement).checked
      configure()
    }
  }
  for (const name of ['sens', ...faders] as const)
    $(name).oninput = (e) => {
      settings[name] = Number((e.target as HTMLInputElement).value)
      configure()
    }
  quality.onchange = () => {
    settings.quality = choice(quality.value)
    configure()
    if (!busy && session) session.graphics().catch(problem)
  }
  $('fullscreen').hidden = !document.fullscreenEnabled
  $('full').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      $('full').textContent = 'Unavailable'
    }
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>('.back'))
    b.onclick = () => panel(current === 'mixer' ? 'settings' : 'home')
  $('openMixer').onclick = () => panel('mixer')
  $('licenseButton').onclick = () => panel('licenses')
  window.addEventListener('keydown', (e) => {
    if (menu.hidden || e.metaKey || e.ctrlKey || e.altKey) return
    const k = e.code
    if (k === 'Escape' && !e.repeat) {
      e.preventDefault()
      if (current !== 'home') panel(current === 'mixer' ? 'settings' : 'home')
      else if (queued) cancel()
      else if (menu.dataset.mode === 'pause') (choices.firstElementChild as HTMLButtonElement)?.click()
      return
    }
    if (current !== 'home' || (k === 'Enter' && $('shareArea').contains(document.activeElement))) return
    if (['ArrowDown', 'ArrowUp', 'Enter'].includes(k)) {
      e.preventDefault()
      const buttons = Array.from(choices.querySelectorAll('button'))
      const i = buttons.findIndex((b) => b.classList.contains('active'))
      if (k === 'Enter' && !e.repeat) buttons[i]?.click()
      else if (k !== 'Enter')
        buttons[(i + buttons.length + (k === 'ArrowDown' ? 1 : -1)) % buttons.length]?.focus()
    }
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopSample?.()
    else drain()
  })
  document.documentElement.classList.toggle('touch', matchMedia('(pointer:coarse)').matches)
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    save('settings', { ...settings, quality: 'lite' })
    problem(new Error('WebGL context lost'))
  })
  canvas.addEventListener('webglcontextrestored', () => location.reload())
  sharing()
  configure()
  show('intro')
  stage('Receiving signal', 0.02)
  return {
    settings,
    audio,
    stage,
    show,
    quality,
    configure,
    problem,
    first,
    get busy() {
      return busy
    },
    get failed() {
      return failed
    },
    get saved() {
      return saved
    },
    updateSave(data: Save) {
      saved = data
      save('save', data)
    },
    attach(runtime: Session) {
      session = runtime
      configure()
    },
    begin() {
      busy = true
      loader.hidden = false
      quality.setAttribute('aria-busy', 'true')
      stage('Preparing graphics', 0.02)
    },
    reveal() {
      if (failed) return
      busy = false
      sampleState()
      quality.removeAttribute('aria-busy')
      loader.hidden = true
      const plate = document.getElementById('plate')
      if (plate) {
        plate.classList.add('ready')
        window.setTimeout(() => plate.remove(), 650)
      }
      drain()
    },
  }
}
export type Lobby = ReturnType<typeof createLobby>
const lobby = createLobby()
async function initialize() {
  await yieldToUI()
  const { boot } = await import('./main')
  await boot(lobby)
}
initialize().catch(lobby.problem)
