import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const help = `Token Replay · offline text inference cost comparison
  node replay.mjs --demo
  node replay.mjs <catalog.json or -> <model> <total-input> <output> <cached-input>
  node replay.mjs rates.json <model> <total-input> <output> <cached-input>
Cached input is part of total input. Use - to read a catalog from stdin.`

function count(value) {
  if (!/^[0-9]+$/.test(value) || !Number.isSafeInteger(Number(value))) {
    throw new Error('Use nonnegative whole token counts.')
  }
  return Number(value)
}

const rate = n => Number.isFinite(n) && n >= 0
const identifier = s => typeof s === 'string' && /^[a-zA-Z0-9._:/+-]{1,160}$/.test(s)

function priceRows(catalog, model) {
  if (Array.isArray(catalog?.rates) && catalog.model === model && !catalog.data) {
    return catalog.rates.map(row => {
      if (!identifier(row?.name)) throw new Error('Expected a simple provider name.')
      return { label: row.name, base: row.input, out: row.output, cache: row.cached }
    })
  }
  if (!Array.isArray(catalog?.data)) throw new Error('Check the catalog format and model ID.')
  const entries = catalog.data.filter(m => m?.id === model && m.type === 'text')
  if (entries.length !== 1 || !Array.isArray(entries[0].peers)) {
    throw new Error('Expected one exact text model match. Check the catalog ID.')
  }
  return entries[0].peers.map(p => {
    if (p?.type !== 'text' || p.unitBillingModels || p.freeTier ||
        typeof p.peerId !== 'string' || !/^(?:0x)?[a-f0-9]{40}$/i.test(p.peerId) ||
        !identifier(p.serviceId)) return {}
    return { label: p.peerId + '@' + p.serviceId, base: p.inputUsdPerMillion,
      out: p.outputUsdPerMillion, cache: p.cachedInputUsdPerMillion }
  })
}

export function replay(catalog, model, total, output, cached) {
  const [input, generated, hits] = [total, output, cached].map(count)
  if (hits > input) throw new Error('Cached input cannot exceed total input.')
  if (!input && !generated) throw new Error('Supply at least one token.')
  if (!identifier(model)) throw new Error('Expected a model ID.')
  const rows = priceRows(catalog, model)
  const offers = []
  for (const { label, base, out, cache } of rows) {
    if (!rate(base) || !rate(out) || !(base || out) || (cache != null && !rate(cache))) continue
    const cold = (input * base + generated * out) / 1e6
    const warm = hits && cache == null ? null :
      ((input - hits) * base + hits * (cache ?? base) + generated * out) / 1e6
    if (!Number.isFinite(cold) || (warm !== null && !Number.isFinite(warm))) continue
    offers.push({ label, cold, warm,
      slope: cache == null ? null : input * (cache - base) / 1e6 })
  }
  if (!offers.length) throw new Error('No comparable paid text offers in this snapshot.')
  offers.sort((a, b) => (a.warm ?? Infinity) - (b.warm ?? Infinity) || a.cold - b.cold)
  let crossover = null
  if (offers.length === 2 && offers.every(o => Number.isFinite(o.slope))) {
    const [a, b] = offers
    const fraction = (b.cold - a.cold) / (a.slope - b.slope)
    if (fraction > 0 && fraction < 1) crossover = fraction
  }
  return { input, generated, hits, offers, crossover, skipped: rows.length - offers.length }
}

const money = n => n === null ? 'unknown' : n > 0 && n < 0.000001 ? '<$0.000001' : '$' + n.toFixed(6)
const pct = n => (n * 100).toFixed(1) + '%'

export function report(model, { input, generated, hits, offers, crossover, skipped }) {
  const lines = [
    model + '  /  ' + input + ' input, ' + generated + ' output, ' + hits + ' cached',
    '',
    'No cache      Your mix      Seller and service'
  ]
  for (const o of offers) {
    lines.push(money(o.cold).padEnd(14) + money(o.warm).padEnd(14) + o.label)
  }
  if (crossover !== null) lines.push('', 'The lower-cost seller switches at ' + pct(crossover) + ' cached input.')
  if (offers.some(o => o.warm === null)) lines.push('Unknown means the seller supplied no cached rate.')
  if (skipped) lines.push('Skipped free, non-token or invalid offers: ' + skipped)
  lines.push('USD estimates only. Check current prices, eligibility and cache behavior before routing.')
  return lines.join('\n')
}

function main(args) {
  if (!args.length || args[0] === '--help') return console.log(help)
  const demo = args.length === 1 && args[0] === '--demo'
  if (!demo && args.length !== 5) throw new Error(help)
  const [file, model, ...counts] = demo
    ? [new URL('demo.json', import.meta.url), 'example-chat', '1000000', '100000', '800000']
    : args
  let catalog
  try {
    catalog = JSON.parse(readFileSync(file === '-' ? 0 : file, 'utf8'))
  } catch {
    throw new Error('Could not read a JSON catalog. Check the file or stdin.')
  }
  if (demo) console.log('DEMO · Fictional prices and sellers')
  console.log(report(model, replay(catalog, model, ...counts)))
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { main(process.argv.slice(2)) }
  catch (error) { console.error(error.message); process.exitCode = 1 }
}
