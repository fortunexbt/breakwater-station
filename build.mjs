import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import {
  readFileSync as read,
  writeFileSync as write,
  readdirSync,
  mkdirSync,
  existsSync,
  unlinkSync,
} from 'node:fs'
const isTest = process.argv.includes('--test')
const hosted = process.argv.includes('--web')
if (hosted && isTest) throw Error('The public site cannot contain the test harness.')
const bundler = {
  bundle: true,
  write: false,
  minify: !isTest,
  legalComments: 'none',
  target: ['es2020', 'safari15.4'],
  define: { __TEST__: String(isTest) },
}
const root = 'dist/site/public'
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 16)
const keep = new Set()
function publish(label, ext, data) {
  const file = `${label}.${digest(data)}.${ext}`
  keep.add(file)
  const dest = `${root}/r/${file}`
  if (!existsSync(dest)) write(dest, data)
  return `/r/${file}`
}
mkdirSync('dist', { recursive: true })
if (hosted) mkdirSync(`${root}/r`, { recursive: true })
const fonts = [
  ['barlow-condensed', 700],
  ['ibm-plex-mono', 500],
  ['barlow', 500],
]
const fontCss = fonts
  .map(([family, w], i) => {
    const font = read(`node_modules/@fontsource/${family}/files/${family}-latin-${w}-normal.woff2`)
    const url = hosted ? publish(family, 'woff2', font) : `data:font/woff2;base64,${font.toString('base64')}`
    return `@font-face{font-family:f${i};src:url('${url}') format('woff2');font-weight:100 900;font-display:swap}`
  })
  .join('')
const maps = {}
const names = readdirSync('assets')
  .filter((n) => /^(blue|wall|floor|grate|iron)[cnr]\.jpg$/.test(n))
  .sort()
if (names.length !== 15) throw Error('Missing PBR texture')
if (hosted) {
  const { default: sharp } = await import('sharp')
  const pack = 'dist/packed'
  mkdirSync(pack, { recursive: true })
  for (const file of names) {
    const name = file.split('.')[0],
      type = name.slice(-1),
      src = read(`assets/${file}`)
    const { width } = await sharp(src).metadata()
    maps[name] = {}
    for (const [tier, size] of [
      ['lite', 512],
      ['standard', 1024],
      ['max', 2048],
    ]) {
      const limit = Math.min(size, width)
      const key = `${pack}/${digest(src)}-${limit}-${type}-v1`
      const ext = type === 'n' ? 'jpg' : 'webp'
      if (!existsSync(key)) {
        const pipeline = sharp(src).resize({ width: limit, withoutEnlargement: true })
        if (type === 'n') pipeline.jpeg({ quality: limit === 512 ? 82 : 91, chromaSubsampling: '4:4:4' })
        else if (type === 'r') pipeline.extractChannel(1).webp({ quality: 83 })
        else pipeline.webp({ quality: limit === 512 ? 79 : 88, effort: 4, smartSubsample: true })
        write(key, await pipeline.toBuffer())
      }
      maps[name][tier] = publish(name, ext, read(key))
    }
  }
  for (const tier of ['lite', 'standard', 'max']) {
    const size = Object.values(maps).reduce((sum, urls) => sum + read(root + urls[tier]).length, 0)
    console.log(tier, 'textures', (size / 1048576).toFixed(2), 'MiB')
  }
} else {
  for (const file of names)
    maps[file.split('.')[0]] = `data:image/jpeg;base64,${read(`assets/${file}`).toString('base64')}`
}
const expectedSounds = {
  ambience: 'plant strain surf wind',
  foley:
    'break clank1 clank2 collapse door glass inside1 inside2 inside3 jump land lift rig snap step1 step2 step3 step4',
  induction: 'alarm field grab hurt pulse1 pulse2 pulse3 radio rewind spark1 spark2 surge throw',
  radio: 'array breach bridge choice clear deck hall log1 log2 log3',
  score: 'horizon pressure release',
}
const sounds = {}
const notices = []
let soundSize = 0
for (const [folder, listed] of Object.entries(expectedSounds)) {
  const dir = `assets/audio/${folder}`
  notices.push(read(`${dir}/CREDITS.md`, 'utf8'))
  for (const name of listed.split(' ')) {
    const bytes = read(`${dir}/${name}.mp3`)
    if (bytes.length < 1024 || sounds[name]) throw Error(`Invalid or duplicated sound ${name}`)
    sounds[name] = hosted ? publish(name, 'mp3', bytes) : `data:audio/mpeg;base64,${bytes.toString('base64')}`
    soundSize += bytes.length
  }
}
console.log(Object.keys(sounds).length, 'sounds', (soundSize / 1048576).toFixed(2), 'MiB')
const licenses = ['three', '@dimforge/rapier3d-compat', ...fonts.map((f) => `@fontsource/${f[0]}`)]
  .map((name) => `${name}\n${read(`node_modules/${name}/LICENSE`, 'utf8')}`)
  .concat(notices)
  .join('\n\n')
const plugins = []
if (hosted) {
  const engine = await build({ ...bundler, entryPoints: ['src/main.ts'], format: 'esm' })
  const path = publish('engine', 'js', engine.outputFiles[0].contents)
  plugins.push({
    name: 'defer-engine',
    setup(b) {
      b.onResolve({ filter: /^\.\/main$/ }, () => ({ path, external: true }))
    },
  })
}
const entry = await build({ ...bundler, entryPoints: ['src/lobby.ts'], format: 'iife', plugins })
const script = `<script>${entry.outputFiles[0].text.replaceAll('</script>', '<\\/script>')}</script>`
async function poster(name) {
  const { default: sharp } = await import('sharp')
  const src = read(`assets/${name}.jpg`)
  const key = `dist/packed/${digest(src)}.webp`
  mkdirSync('dist/packed', { recursive: true })
  if (!existsSync(key)) write(key, await sharp(src).webp({ quality: 83, effort: 4 }).toBuffer())
  const bytes = read(key)
  return hosted ? publish(name, 'webp', bytes) : `data:image/webp;base64,${bytes.toString('base64')}`
}
const wide = await poster('sea'),
  narrow = await poster('tide')
const page = read('src/index.html', 'utf8')
  .replace('__WIDE__', () => wide)
  .replace('__NARROW__', () => narrow)
  .replace('/*STYLES*/', () => fontCss + read('src/ui.css', 'utf8') + read('src/touch.css', 'utf8'))
  .replace('<script>/*BUNDLE*/</script>', () => script)
  .replace('"__SOUNDS__"', () => JSON.stringify(sounds))
  .replace('"__MAPS__"', () => JSON.stringify(maps))
  .replace('<!--LICENSES-->', () => licenses.replaceAll('&', '&amp;').replaceAll('<', '&lt;'))
  .replace('<!--SOCIAL-->', () => {
    if (!hosted) return ''
    const origin = new URL(process.env.SITE_URL || 'https://breakwater-station.vercel.app/').origin
    const revision = process.env.VERCEL_GIT_COMMIT_SHA
    const stamp = /^[a-f0-9]{40}$/.test(revision) ? `<meta name="revision" content="${revision}">\n` : ''
    return `${stamp}<meta property="og:type" content="website">
<meta property="og:title" content="Half Life 3">
<meta property="og:description" content="The ocean has stopped. Can you cross Breakwater Station before the tide returns? Play in your browser.">
<meta property="og:url" content="${origin}/">
<meta property="og:image" content="${origin}/share.jpg">
<meta property="og:image:width" content="1680">
<meta property="og:image:height" content="882">
<meta property="og:image:alt" content="Breakwater Station at sunset under a solar eclipse">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="${origin}/">`
  })
if (hosted) {
  if (page.includes('/*BUNDLE*/') || page.includes('"__MAPS__"') || !page.includes('/r/engine.'))
    throw Error('Missing public assets')
}
const dest = hosted ? `${root}/index.html` : isTest ? 'dist/test.html' : 'dist/Half Life 3.html'
write(dest, page)
if (hosted) {
  write(`${root}/share.jpg`, read('assets/share.jpg'))
  // The CLI uploads only the assembled public directory. A Git build can run from the source root.
  const config = JSON.parse(read('vercel.json', 'utf8'))
  write(
    'dist/site/vercel.json',
    JSON.stringify({ ...config, buildCommand: '', installCommand: '', outputDirectory: 'public' }, null, 2),
  )
  write('dist/site/.vercelignore', '.env*\n.git*\n')
  for (const n of readdirSync(`${root}/r`))
    if (!keep.has(n) && /^[\w-]+\.[0-9a-f]{16}\.(js|woff2|webp|jpg|mp3)$/.test(n))
      unlinkSync(`${root}/r/${n}`)
}
console.log(dest, `${(Buffer.byteLength(page) / 1048576).toFixed(2)} MiB`)
