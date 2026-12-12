import { selectTier, effective, choice, budget } from '../src/quality.ts'
import assert from 'node:assert/strict'
const base = {
  renderer: '',
  cpu: 8,
  ram: 8,
  mac: false,
  mobile: false,
  saveData: false,
  hdr: true,
  maxTexture: 16384,
  samples: 4,
}
const check = (patch, want) => assert.equal(selectTier({ ...base, ...patch }), want, JSON.stringify(patch))
check({ renderer: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M4, Unspecified Version)', mac: true }, 'max')
check({ renderer: 'Apple GPU', mac: true, ram: 0 }, 'max')
check({ renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Ti, D3D11)' }, 'max')
check({ renderer: 'AMD Radeon RX 7900 XTX' }, 'max')
check({ renderer: 'Apple GPU', mac: true, mobile: true, ram: 0 }, 'standard')
check({ renderer: 'Adreno (TM) 750', mobile: true }, 'max')
check({ renderer: 'Intel Iris Xe' }, 'standard')
check({ renderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))' }, 'lite')
check({ renderer: 'Mali-G52', mobile: true, ram: 3 }, 'lite')
check({ renderer: 'Apple M2 Max', mac: true, saveData: true }, 'lite')
check({ renderer: 'GeForce RTX 4090', hdr: false }, 'lite')
check({ maxTexture: 2048 }, 'lite')
assert.equal(effective({ ...base, hdr: false }, 'max'), 'lite')
assert.equal(effective({ ...base, ram: 2 }, 'standard'), 'standard')
assert.equal(choice(1.01), 'max')
assert.equal(choice(1), 'auto')
assert.equal(choice('bogus'), 'auto')
assert.ok(budget({ ...base, mobile: true }, 'standard').pixels < budget(base, 'standard').pixels)
assert.ok(budget(base, 'max').shadow > budget(base, 'standard').shadow)
console.log(
  'Graphics selection, privacy-masked renderer, capability limits, mobile budgets and legacy settings passed.',
)
