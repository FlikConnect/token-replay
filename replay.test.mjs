import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import demo from './demo.json' with { type: 'json' }
import rates from './rates.json' with { type: 'json' }
import { replay, report } from './replay.mjs'

const run = (catalog, cached = 800000) => replay(catalog, 'example-chat', 1000000, 100000, cached)

test('both formats show the same switch without double-counting hits', () => {
  for (const source of [demo, rates]) {
    const result = run(source)
    assert.deepEqual(result.offers.map(o => [o.cold, o.warm]), [[2.4, 0.88], [1.4, 1.24]])
    assert.ok(Math.abs(result.crossover - 1 / 1.7) < 1e-10)
    assert.equal(run(source, 0).offers[0].cold, 1.4)
    assert.match(report('example-chat', result), /58.8%/)
  }
})

test('missing cache price stays unknown, explicit zero is valid', () => {
  const source = structuredClone(rates)
  delete source.rates[0].cached
  source.rates[1].cached = 0
  assert.deepEqual(run(source).offers.map(o => o.warm), [0.8, null])
  assert.equal(run(source).crossover, null)
  assert.equal(run(source, 0).offers[0].warm, 1.4)
})

test('exclude free, invalid, unit-priced and unsafe offers', () => {
  const source = structuredClone(demo)
  const peers = source.data[0].peers
  for (const extra of [{type:'image'}, {freeTier:{}}, {unitBillingModels:{}},
    {serviceId:'unsafe\x1b[2J'}, {inputUsdPerMillion:-1}, {outputUsdPerMillion:null},
    {inputUsdPerMillion:0,outputUsdPerMillion:0}]) peers.push({...peers[0], ...extra})
  assert.equal(run(source).skipped, 7)
  assert.equal(run(source).offers.length, 2)
})

test('reject inconsistent counts and wrong models', () => {
  for (const cached of [-1, 1000001, 0.01, '1e3', '9007199254740992']) assert.throws(() => run(demo, cached))
  assert.throws(() => replay(demo, 'another', 1, 2, 0))
  assert.throws(() => replay(demo, 'example-chat', 0, 0, 0))
})

test('read stdin offline and avoid echoing malformed input', () => {
  const cli = input => spawnSync(process.execPath, ['replay.mjs','-','example-chat','10','1','8'],
    {cwd: import.meta.dirname, input, encoding:'utf8'})
  assert.equal(cli(JSON.stringify(demo)).status, 0)
  const bad = cli('private material')
  assert.equal(bad.status, 1)
  assert.doesNotMatch(bad.stderr, /private material/)
})
