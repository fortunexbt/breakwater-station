import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'

const site = new URL(process.env.SITE || 'https://breakwater-station.vercel.app/')
const expected = process.argv[2]
async function get(path) {
  const response = await fetch(new URL(path, site), { redirect: 'error', signal: AbortSignal.timeout(60000) })
  assert.equal(response.status, 200, path)
  return response
}

const index = await get('/')
const html = await index.text()
assert.match(html, /<title>Half Life 3<\/title>/)
const revision = html.match(/<meta name="revision" content="([a-f0-9]{40})">/)?.[1]
if (expected) assert.equal(revision, expected, 'The public page has a different Git revision')
const remote = site.hostname !== '127.0.0.1' && site.hostname !== 'localhost'
if (remote) assert.match(index.headers.get('cache-control') || '', /max-age=0\b/)
const paths = new Set(html.match(/\/r\/[\w-]+\.[0-9a-f]{16}\.(?:js|woff2|webp|jpg|mp3)/g))
const maps = JSON.parse(html.match(/id="maps" type="application\/json">([^<]+)<\/script>/)[1])
assert.equal(Object.keys(maps).length, 15)
for (const map of Object.values(maps)) {
  for (const tier of ['lite', 'standard', 'max']) assert.ok(paths.has(map[tier]), tier)
}
const files = [...paths]
assert.equal(files.filter((file) => file.endsWith('.mp3')).length, 48)
assert.equal(files.filter((file) => file.endsWith('.woff2')).length, 3)
assert.equal(files.filter((file) => file.startsWith('/r/engine.')).length, 1)
assert.match((await get('/share.jpg')).headers.get('content-type') || '', /^image\/jpeg/)
let cursor = 0
async function verify() {
  while (cursor < files.length) {
    const file = files[cursor++]
    const response = await get(file)
    if (remote) assert.match(response.headers.get('cache-control') || '', /immutable/, file)
    const bytes = new Uint8Array(await response.arrayBuffer())
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16)
    assert.equal(hash, file.split('.')[1], file)
  }
}
await Promise.all(Array.from({ length: 4 }, verify))
console.log(site.href, revision || 'unversioned build', files.length, 'asset hashes and share card verified')
