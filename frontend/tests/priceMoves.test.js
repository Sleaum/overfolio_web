import { describe, expect, it } from 'vitest'
import { bigDrops, MOVE_LIMITS, priceGroups, priceIndex, unusualMoves } from '../src/lib/priceMoves.js'

// Table fictive : un relevé par mois en 2026 (prix par part), puis les positions du 20 décembre
const COLUMNS = ['Date', 'Asset', 'Sub Asset', 'Instrument', 'Envelope', 'Quantity', 'Assets Master Currency']
const row = (Date, Asset, sub, Instrument, Quantity, price) => ({ Date, Asset, 'Sub Asset': sub, Instrument, Envelope: 'CTO', Quantity, 'Assets Master Currency': Quantity * price })
const month = (m) => `2026-${String(m).padStart(2, '0')}-20`
const history = (lines, now) => ({
  columns: COLUMNS,
  rows: [
    ...lines.flatMap(({ prices, quantity, ...line }) => prices.map((price, i) => price && row(month(12 - prices.length + i), line.asset, line.sub, line.name, quantity, price)).filter(Boolean)),
    ...lines.map((line, i) => row('2027-01-01', line.asset, line.sub, line.name, now[i].quantity ?? line.quantity, now[i].price)),
  ],
  projection: { date: '2027-01-01', source_date: '2026-12-20', rows: lines.length },
})
const steady = [100, 103, 100, 103, 100, 103, 100, 103, 100] // ±3 % par mois
const stock = (prices = steady) => ({ asset: 'public equity', sub: 'Stock', name: 'Alpha', quantity: 100, prices })

describe('unusualMoves', () => {
  it('compare 30 jours aux variations habituelles du même sous-type', () => {
    const [move] = unusualMoves(priceGroups(history([stock()], [{ price: 88 }])))
    expect(move).toMatchObject({ label: 'Stock', days: 30, since: '2026-11-20' })
    expect(move.change).toBeCloseTo(-0.12, 10)
    expect(move.usual).toBeCloseTo(0.03, 3)
    expect(move.ratio).toBeGreaterThan(3.9)
    expect(move.gain).toBeCloseTo(-1200)
  })

  it('le même mouvement sur un sous-type qui bouge beaucoup n’est pas inhabituel', () => {
    const wild = { asset: 'crypto', sub: 'Bitcoin', name: 'Bitcoin', quantity: 1, prices: [100, 112, 100, 112, 100, 112, 100, 112, 100] }
    expect(unusualMoves(priceGroups(history([wild], [{ price: 88 }])))).toEqual([])
  })

  it('achat, division de titres, effet trop petit ou moins de 6 mois connus : rien', () => {
    expect(unusualMoves(priceGroups(history([stock()], [{ price: 101, quantity: 900 }])))).toEqual([])
    expect(unusualMoves(priceGroups(history([stock()], [{ price: 10, quantity: 1000 }])))).toEqual([])
    expect(unusualMoves(priceGroups(history([stock()], [{ price: 88 }])), 1500)).toEqual([])
    expect(unusualMoves(priceGroups(history([stock([100, 103, 100, 103, 100])], [{ price: 88 }])))).toEqual([])
  })

  it('jamais sur un départ estimé : le jour connu le plus proche de 30 jours, entre 15 et 45', () => {
    const table = history([stock()], [{ price: 88 }])
    table.rows = table.rows.filter((item) => item.Date !== '2026-11-20') // dernier relevé : 61 jours
    expect(unusualMoves(priceGroups(table))).toEqual([])
    // Un prix gardé 26 jours plus tôt suffit
    table.price_days = { keys: ['alpha|cto|'], days: [{ date: '2026-11-24', prices: [100] }] }
    table.rows.push(row('2026-11-05', 'public equity', 'Stock', 'Alpha', 100, 100))
    expect(unusualMoves(priceGroups(table))[0]).toMatchObject({ days: 26 })
  })

  it('un relevé par mois suffit, quel que soit le jour du mois : la fenêtre n’a pas de trou', () => {
    const { min, max } = MOVE_LIMITS.window
    for (let day = 1; day <= 31; day++) expect([day - 1, day - 1 + 31].some((days) => days >= min && days <= max)).toBe(true)
  })
})

const PERIOD = { from: '2026-01-01', to: '2026-12-31' }

describe('bigDrops', () => {
  it('20 % sous le plus haut de la période, sous-type d’abord', () => {
    const [drop, ...others] = bigDrops(priceGroups(history([stock([100, 110, 125, 120, 110, 105, 104, 102, 100])], [{ price: 96 }])), 0, PERIOD)
    expect(drop).toMatchObject({ label: 'Stock', high: '2026-05-20' })
    expect(drop.change).toBeCloseTo(96 / 125 - 1)
    expect(others).toEqual([])
    expect(bigDrops(priceGroups(history([stock([100, 110, 125, 120, 110, 105, 104, 102, 100])], [{ price: 101 }])), 0, PERIOD)).toEqual([])
  })

  it('une ligne en baisse dans un sous-type qui tient : la ligne est nommée', () => {
    const down = { asset: 'public equity', sub: 'Stock', name: 'Bravo', quantity: 10, prices: [100, 100, 100, 100, 100, 100, 90, 80, 75] }
    const drops = bigDrops(priceGroups(history([stock(), down], [{ price: 103 }, { price: 70 }])), 0, PERIOD)
    expect(drops.map((drop) => drop.label)).toEqual(['Bravo'])
  })
})

describe('priceIndex', () => {
  it('une ligne achetée en cours de route ne crée pas de saut', () => {
    const points = priceIndex([
      { quantity: 10, series: [['2026-10-01', 10], ['2026-11-01', 11], ['2026-12-01', 11]] },
      { quantity: 100, series: [['2026-11-01', 50], ['2026-12-01', 55]] },
    ])
    expect(points.map((point) => Number(point.level.toFixed(4)))).toEqual([1, 1.1, Number(((1.1 * (110 + 5500)) / (110 + 5000)).toFixed(4))])
  })

  it('trou de plus de 45 jours : l’indice repart de là', () => {
    expect(priceIndex([{ quantity: 1, series: [['2026-01-01', 10], ['2026-09-01', 20], ['2026-10-01', 22]] }])).toEqual([
      { iso: '2026-09-01', level: 1 },
      { iso: '2026-10-01', level: 1.1 },
    ])
  })
})
