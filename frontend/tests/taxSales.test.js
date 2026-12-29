import { describe, expect, it } from 'vitest'
import { assetRegime, findSales, findWindows, readPositions } from '../src/lib/taxes/sales.js'

// Données inventées. Une ligne : [date, type, instrument, enveloppe, quantité, valeur, montant investi]
const columns = ['Date', 'Asset', 'Instrument', 'Envelope', 'Quantity', 'Assets Master Currency', 'Invested']
const table = (rows) => ({ columns, rows: rows.map((row) => Object.fromEntries(columns.map((name, i) => [name, row[i] ?? '']))) })
const stock = (date, quantity, price, invested = '', name = 'Fictive', envelope = 'CTO') => [date, 'public equity', name, envelope, quantity, quantity * price, invested]
const coin = (date, quantity, price, invested = '', name = 'Bitcoin') => [date, 'crypto', name, '', quantity, quantity * price, invested]
const rest = (date) => stock(date, 1, 100, 100, 'Autre')

/** Ventes, avec la même fourchette de prix pour toutes les périodes, ou une par ligne. */
function sales(rows, bounds = null, options = {}) {
  const positions = readPositions(table(rows), options)
  const windows = findWindows(positions)
  const ranges = new Map(bounds ? windows.map((item) => [item.id, typeof bounds === 'function' ? bounds(item) : bounds]).filter(([, range]) => range) : [])
  return { list: findSales(positions, ranges), windows, positions }
}

describe('ventes repérées dans history', () => {
  it('prix d’achat connu : gain entre le plus bas et le plus haut du mois', () => {
    const { list, windows } = sales([stock('2026-01-31', 30, 100, 1800), stock('2026-02-28', 20, 100, 1200)], { low: 90, high: 110 })
    expect(windows).toEqual([{ id: '1|fictive|cto|', key: 'fictive|cto|', from: '2026-01-31', to: '2026-02-28' }])
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ name: 'Fictive', month: '2026-02', quantity: 10, regime: 'securities', exactCost: true, flags: [] })
    expect(list[0].gain).toEqual({ low: 300, high: 500 }) // achat à 60 €
    expect(list[0].proceeds).toEqual({ low: 900, high: 1100 })
  })

  it('prix d’achat encadré par le mois de l’achat : l’exemple 250 à 500 €', () => {
    const { list } = sales(
      [rest('2025-12-31'), stock('2026-01-31', 10, 62), rest('2026-01-31'), rest('2026-02-28')],
      (item) => (item.id.startsWith('1|') ? { low: 60, high: 65 } : { low: 90, high: 110 }),
    )
    expect(list).toHaveLength(1) // ligne soldée
    // Le relevé de janvier (62 €) est trop loin de 90 à 110 : ces cours ne sont pas ceux de la ligne
    expect(list[0].flags).toContain('approx')
    const close = sales(
      [rest('2025-12-31'), stock('2026-01-31', 10, 62), rest('2026-01-31'), stock('2026-02-28', 10, 100), rest('2026-02-28'), rest('2026-03-31')],
      (item) => (item.id.startsWith('1|') ? { low: 60, high: 65 } : { low: 90, high: 110 }),
    ).list
    expect(close[0].gain).toEqual({ low: 250, high: 500 })
    expect(close[0].exactCost).toBe(false)
  })

  it('le montant investi d’un relevé suivant sert s’il n’y a pas eu d’achat entre les deux', () => {
    const { list } = sales([stock('2026-01-31', 30, 100), stock('2026-02-28', 20, 100, 1200)], { low: 90, high: 110 })
    expect(list[0]).toMatchObject({ exactCost: true, gain: { low: 300, high: 500 } })
  })

  it('achat d’avant le premier relevé : gain inconnu', () => {
    expect(sales([stock('2026-01-31', 30, 100), stock('2026-02-28', 20, 100)], { low: 90, high: 110 }).list[0].gain).toBeNull()
  })

  it('sans cours du mois : les prix des deux relevés, signalés', () => {
    const { list } = sales([stock('2026-01-31', 30, 100, 1800), stock('2026-02-28', 20, 120, 1200)])
    expect(list[0]).toMatchObject({ flags: ['approx'], proceeds: { low: 1000, high: 1200 } })
  })

  it('division de titres : ni vente ni achat ; prix d’achat divisé', () => {
    const rows = [stock('2026-01-31', 10, 100, 600), stock('2026-02-28', 100, 10, 600)]
    expect(sales(rows).list).toEqual([])
    const { list } = sales([...rows, stock('2026-03-31', 50, 10)], { low: 9, high: 11 })
    expect(list[0].gain).toEqual({ low: 150, high: 250 })
  })

  it('PEA, assurance vie, liquidités, métaux : pas de vente imposable', () => {
    const lines = (date, quantity) => [
      stock(date, quantity, 100, 600, 'A', 'PEA'),
      stock(date, quantity, 100, 600, 'B', 'Assurance vie'),
      [date, 'fiat', 'Livret', '', quantity, 100, 100],
      [date, 'commodity', 'Pièces', '', quantity, 100, 100],
    ]
    expect(sales([...lines('2026-01-31', 10), ...lines('2026-02-28', 5)]).list).toEqual([])
    expect(assetRegime('commodity', 'ETC', 'Or physique ETC')).toBe('securities')
  })

  it('transfert vers un autre compte, échange de cryptos et ligne oubliée sont signalés', () => {
    const moved = sales([stock('2026-01-31', 10, 100, 600), stock('2026-02-28', 10, 100, 600, 'Fictive', 'PEA')]).list
    expect(moved[0].flags).toContain('transfer')
    const swapped = sales([coin('2026-01-31', 1, 1000, 500), coin('2026-02-28', 0.5, 1000, 250), coin('2026-02-28', 5, 100, 500, 'Ether')]).list
    expect(swapped[0].flags).toContain('swap')
    const back = sales([stock('2026-01-31', 10, 100, 600), rest('2026-01-31'), rest('2026-02-28'), stock('2026-03-31', 10, 100, 600), rest('2026-03-31')]).list
    expect(back[0].flags).toContain('back')
  })

  it('relevé de décembre manquant : la vente peut dater de l’année d’avant', () => {
    const flags = (start) => sales([stock(start, 30, 100, 1800), stock('2026-02-28', 20, 100, 1200)], { low: 90, high: 110 }).list[0].flags
    expect(flags('2025-12-31')).toEqual([])
    expect(flags('2025-10-31')).toEqual(['gap'])
  })

  it('crypto : le coût de tout le portefeuille, au prorata de la vente', () => {
    // 2 BTC à 1 000 € et 10 ETH à 100 € : portefeuille de 3 000 €, payé 1 500 €. Vente de 1 BTC : 1 000 − 1 500 × 1 000 / 3 000
    const { list, windows } = sales(
      [coin('2026-01-31', 2, 1000, 500), coin('2026-01-31', 10, 100, 1000, 'Ether'), coin('2026-02-28', 1, 1000, 250), coin('2026-02-28', 10, 100, 1000, 'Ether')],
      (item) => (item.key.startsWith('ether') ? { low: 100, high: 100 } : { low: 1000, high: 1000 }),
    )
    expect(windows).toHaveLength(2) // l'autre crypto aussi
    expect(list[0].gain.low).toBeCloseTo(500, 6)
    expect(list[0].gain.high).toBeCloseTo(500, 6)
  })

  it('ligne sans quantité : dite, pas devinée', () => {
    const { positions } = sales([stock('2026-01-31', '', 100), ['2026-02-28', 'public equity', 'Fonds', 'CTO', '', 500, '']])
    expect(positions.unmeasured).toEqual(['Fonds'])
  })
})
