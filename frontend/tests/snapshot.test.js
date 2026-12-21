import { describe, expect, it } from 'vitest'
import { DataError, collectDropped } from '../src/lib/aggregate.js'
import { buildSnapshot, customChange, detailTable, dayBreakdown, dayChange, periodChanges, sinceYesterday } from '../src/lib/snapshot.js'
import { cleanSince } from '../src/lib/snapshotSince.js'
import { historyCleanTable, portfolioCleanTable } from './fixtures/index.js'

// Fixture portfolio : 303 000 d'actifs, 162 000 de dettes (prêt maison 150 000 dans real estate, prêt auto 12 000 dans
// depreciating), patrimoine net 141 000. En net, depreciating (8 000 - 12 000) est négatif : il est écarté des parts.
// Fixture history (actifs / net) : 30/11/2025 240 000 / 65 000, 31/12/2025 250 000 / 80 000, 31/10/2026 290 000 / 125 000.
// previous_day de portfolio : 13/11/2026, 300 000 d'actifs, 160 000 de dettes.

describe('buildSnapshot en brut', () => {
  const snapshot = buildSnapshot(portfolioCleanTable(), historyCleanTable(), '2000-01-01', 'gross')

  it('prend la date des positions la plus récente, et non la date de secours', () => {
    expect(snapshot.asOf).toBe('2026-11-14')
  })

  it('compte les actifs seuls, et donne aussi le net', () => {
    expect(snapshot.mode).toBe('gross')
    expect(snapshot.total).toBe(303000)
    expect(snapshot.gross).toBe(303000)
    expect(snapshot.liabilities).toBe(-162000)
    expect(snapshot.net).toBe(141000)
  })

  it('range les types du plus gros au plus petit, avec leur part', () => {
    expect(snapshot.legend.map((item) => item.name)).toEqual([
      'Real estate',
      'Public equity',
      'Fiat',
      'Depreciating',
      'Commodity',
      'Crypto',
    ])
    const shares = Object.fromEntries(snapshot.parts.map((part) => [part.name, part.share]))
    expect(shares['Real estate']).toBeCloseTo(200000 / 303000)
    expect(snapshot.parts.reduce((sum, part) => sum + part.share, 0)).toBeCloseTo(1)
  })

  it('vue Tableau : toutes les positions, type par type, avec leur part du total', () => {
    const table = detailTable(snapshot)
    expect(table.columns).toEqual(['Type d’actif', 'Sous-type', 'Position', 'Montant', 'Part du total'])
    expect(table.numeric).toEqual([false, false, false, true, true])
    // Types du plus gros au plus petit, comme la liste à côté de l'anneau
    const types = [...new Set(table.rows.map((row) => row[0]))]
    expect(types).toEqual(snapshot.legend.map((item) => item.name))
    // Une ligne « Total du type » par type, puis ses positions : chaque montant compté une fois
    const plain = (text) => Number(text.replace(/[^\d,-]/g, '').replace(',', '.'))
    const totals = table.rows.filter((row) => row[2] === 'Total du type')
    expect(totals).toHaveLength(snapshot.legend.length)
    expect(totals.reduce((sum, row) => sum + plain(row[3]), 0)).toBe(snapshot.total)
    const positions = table.rows.filter((row) => row[2] !== 'Total du type')
    expect(positions.reduce((sum, row) => sum + plain(row[3]), 0)).toBe(snapshot.total)
  })

  it('calcule les variations sur l’année, le mois et 24 h à partir des actifs', () => {
    expect(snapshot.changes.year).toEqual({ fraction: (303000 - 250000) / 250000, amount: 303000 - 250000, since: '2025-12-31' })
    expect(snapshot.changes.month).toEqual({ fraction: (303000 - 290000) / 290000, amount: 303000 - 290000, since: '2026-10-31' })
    expect(snapshot.changes.day).toEqual({ fraction: (303000 - 300000) / 300000, amount: 303000 - 300000, since: '2026-11-13' })
  })
})

describe('buildSnapshot en net', () => {
  const [snapshot, dropped] = collectDropped(() => buildSnapshot(portfolioCleanTable(), historyCleanTable(), '2000-01-01', 'net'))

  it('retire chaque dette de son type et écarte les types négatifs, qui sont relevés', () => {
    expect(snapshot.mode).toBe('net')
    expect(snapshot.total).toBe(145000) // somme des types positifs
    expect(snapshot.net).toBe(141000) // vrai patrimoine net, depreciating négatif compris
    expect(snapshot.legend.map((item) => item.name)).not.toContain('Depreciating')
    expect(dropped).toEqual(['depreciating'])
  })

  it('vue Tableau en net : le prêt est une position négative de son type', () => {
    const table = detailTable(snapshot)
    const realEstate = table.rows.filter((row) => row[0] === 'Real estate')
    expect(realEstate.some((row) => row[3].includes('−') || row[3].includes('-'))).toBe(true)
  })

  it('calcule les variations à partir du patrimoine net', () => {
    expect(snapshot.changes.year).toEqual({ fraction: (141000 - 80000) / 80000, amount: 141000 - 80000, since: '2025-12-31' })
    expect(snapshot.changes.month).toEqual({ fraction: (141000 - 125000) / 125000, amount: 141000 - 125000, since: '2026-10-31' })
    expect(snapshot.changes.day).toEqual({ fraction: (141000 - 140000) / 140000, amount: 141000 - 140000, since: '2026-11-13' })
  })
})

describe('buildSnapshot sans history', () => {
  it('laisse les variations de l’année et du mois vides, et garde celle sur 24 h', () => {
    const snapshot = buildSnapshot(portfolioCleanTable(), null, '2000-01-01', 'gross')
    expect(snapshot.changes.year).toBeNull()
    expect(snapshot.changes.month).toBeNull()
    expect(snapshot.changes.day).not.toBeNull()
  })

  it('sans previous_day, la variation sur 24 h est vide aussi', () => {
    const portfolio = portfolioCleanTable()
    portfolio.previous_day = null
    expect(buildSnapshot(portfolio, null).changes).toEqual({ year: null, month: null, day: null, dayDetail: null, custom: null })
  })
})

describe('buildSnapshot : tables inutilisables', () => {
  it('prend la date de secours si portfolio n’a pas de colonne Date', () => {
    const portfolio = portfolioCleanTable()
    portfolio.columns = portfolio.columns.filter((column) => column !== 'Date')
    expect(buildSnapshot(portfolio, null, '2026-01-15').asOf).toBe('2026-01-15')
  })

  it('renvoie un message si aucun montant n’est positif', () => {
    const portfolio = { ...portfolioCleanTable(), rows: [{ Asset: 'fiat', 'Assets Master Currency': 0 }] }
    expect(buildSnapshot(portfolio)).toEqual({ empty: 'Aucun montant supérieur à 0 dans la table portfolio.' })
  })

  it('lève une DataError si une colonne obligatoire manque', () => {
    const portfolio = { ...portfolioCleanTable(), columns: ['Date', 'Instrument'] }
    expect(() => buildSnapshot(portfolio)).toThrow(DataError)
  })
})

describe('periodChanges', () => {
  it('prend le premier relevé de la période quand aucun n’est antérieur', () => {
    const history = historyCleanTable()
    history.rows = history.rows.filter((row) => row.Date === '2026-10-31')
    const changes = periodChanges(history, '2026-11-14', 300000)
    expect(changes.year).toEqual({ fraction: 10000 / 290000, amount: 10000, since: '2026-10-31' })
  })

  it('ignore les relevés postérieurs à la date des positions', () => {
    const changes = periodChanges(historyCleanTable(), '2026-01-15', 260000)
    expect(changes.month).toEqual({ fraction: (260000 - 250000) / 250000, amount: 260000 - 250000, since: '2025-12-31' })
  })

  // Un objectif de fin d'année, daté comme le relevé du 31/12, faussait la variation de l'année (-40,6 % au lieu de
  // +21,2 % ici) : il était additionné au relevé.
  it('ne compte pas les objectifs de history comme des relevés', () => {
    const history = historyCleanTable()
    history.rows.push({ Date: '2025-12-31', Asset: '', Instrument: '', 'Assets Master Currency': 260000, 'Liabilities Master Currency': null })
    const changes = periodChanges(history, '2026-11-14', 303000)
    expect(changes.year).toEqual({ fraction: (303000 - 250000) / 250000, amount: 303000 - 250000, since: '2025-12-31' })
  })

  it('renvoie des variations vides sans historique exploitable', () => {
    expect(periodChanges({ columns: ['Autre'], rows: [] }, '2026-11-14', 1)).toEqual({ year: null, month: null })
    expect(periodChanges(historyCleanTable(), '', 1)).toEqual({ year: null, month: null })
  })
})

describe('dayChange', () => {
  it('compare au total gardé la veille, brut ou net', () => {
    const previous = { date: '2026-11-13', assets: 1000, liabilities: -400 }
    expect(dayChange(previous, 'gross', 1100)).toEqual({ fraction: 0.1, amount: 100, since: '2026-11-13' })
    expect(dayChange(previous, 'net', 660)).toEqual({ fraction: 0.1, amount: 60, since: '2026-11-13' })
  })

  it('renvoie null sans relevé ou avec une base nulle ou négative', () => {
    expect(dayChange(null, 'gross', 1)).toBeNull()
    expect(dayChange({ date: 'x', assets: 100, liabilities: -200 }, 'net', 1)).toBeNull()
  })
})

describe('customChange : variation depuis une date choisie', () => {
  it('part du dernier relevé de ce jour-là ou d’avant', () => {
    expect(customChange(historyCleanTable(), '2026-11-14', 303000, '2025-12-31')).toEqual({ fraction: (303000 - 250000) / 250000, amount: 53000, since: '2025-12-31' })
    expect(customChange(historyCleanTable(), '2026-11-14', 303000, '2026-06-15')).toEqual({ fraction: (303000 - 250000) / 250000, amount: 53000, since: '2025-12-31' })
  })

  it('prend le premier relevé d’après si la date précède tout l’historique', () => {
    expect(customChange(historyCleanTable(), '2026-11-14', 300000, '2020-01-01')?.since).toBe('2025-11-30')
  })

  it('renvoie null sans date, avec une date pas antérieure aux positions, ou sans historique', () => {
    expect(customChange(historyCleanTable(), '2026-11-14', 1, '')).toBeNull()
    expect(customChange(historyCleanTable(), '2026-11-14', 1, '2026-11-14')).toBeNull()
    expect(customChange({ columns: ['Autre'], rows: [] }, '2026-11-14', 1, '2026-01-01')).toBeNull()
  })

  it('suit le bouton Brut / Net dans buildSnapshot', () => {
    const gross = buildSnapshot(portfolioCleanTable(), historyCleanTable(), '2000-01-01', 'gross', '2026-10-31')
    expect(gross.changes.custom).toEqual({ fraction: (303000 - 290000) / 290000, amount: 13000, since: '2026-10-31' })
    const net = buildSnapshot(portfolioCleanTable(), historyCleanTable(), '2000-01-01', 'net', '2026-10-31')
    expect(net.changes.custom).toEqual({ fraction: (141000 - 125000) / 125000, amount: 16000, since: '2026-10-31' })
    expect(buildSnapshot(portfolioCleanTable(), historyCleanTable()).changes.custom).toBeNull()
  })
})

describe('cleanSince : date gardée pour « Depuis une date »', () => {
  it('garde une vraie date, vide pour aucune, null sinon', () => {
    expect(cleanSince('2026-03-01')).toBe('2026-03-01')
    expect(cleanSince(null)).toBe('')
    expect(cleanSince('')).toBe('')
    for (const raw of ['2026-02-30', '01/03/2026', '1800-01-01', 20260301]) expect(cleanSince(raw)).toBeNull()
  })
})

describe('dayBreakdown : détail du 24 h', () => {
  const COLUMNS = ['Date', 'Asset', 'Instrument', 'Envelope', 'Quantity', 'Assets Master Currency']
  const portfolio = {
    columns: COLUMNS,
    rows: [
      { Date: '2026-12-18', Asset: 'public equity', Instrument: 'Apple', Envelope: 'CTO', Quantity: 10, 'Assets Master Currency': 2100 },
      { Date: '2026-12-18', Asset: 'public equity', Instrument: 'Apple', Envelope: 'CTO', Quantity: 5, 'Assets Master Currency': 1050 },
      { Date: '2026-12-18', Asset: 'crypto', Instrument: 'Bitcoin', Envelope: '', Quantity: 0.1, 'Assets Master Currency': 9000 },
      { Date: '2026-12-18', Asset: 'fiat', Instrument: 'Compte courant', Envelope: '', Quantity: 1, 'Assets Master Currency': 4000 },
      { Date: '2026-12-18', Asset: 'public equity', Instrument: 'Tesla', Envelope: 'CTO', Quantity: 2, 'Assets Master Currency': 800 },
    ],
  }
  // La veille : Apple 200, Bitcoin 92 000, compte courant 6 000 (écarté : pas de cours), Tesla pas encore détenu
  const previous = { date: '2026-12-17', assets: 0, liabilities: 0, prices: { 'apple|cto|': 200, 'bitcoin||': 92000, 'compte courant||': 6000 } }

  it('sépare la part des prix des placements cotés et le reste', () => {
    const detail = dayBreakdown(portfolio, previous, { amount: -1500 })
    // Apple : 15 × (210 − 200) = +150 ; Bitcoin : 0,1 × (90 000 − 92 000) = −200
    expect(detail.prices).toBeCloseTo(-50, 6)
    expect(detail.rest).toBeCloseTo(-1450, 6)
    expect(detail.lines).toBe(2)
  })

  it('renvoie null sans 24 h ou sans prix de la veille', () => {
    expect(dayBreakdown(portfolio, previous, null)).toBeNull()
    expect(dayBreakdown(portfolio, { ...previous, prices: {} }, { amount: 1 })).toBeNull()
    expect(dayBreakdown(portfolio, { ...previous, prices: { 'tesla|pea|': 1 } }, { amount: 1 })).toBeNull()
  })
})

describe('détail des parts de l’anneau (infobulle)', () => {
  it('donne chaque sous-type avec son sous-total, puis ses positions et leur enveloppe', () => {
    const { details } = buildSnapshot(portfolioCleanTable(), null, '2000-01-01', 'gross')
    expect(details['Public equity'].groups).toEqual([
      { label: 'ETF', amount: 60000, positions: [{ label: 'MSCI World (PEA)', amount: 60000 }] },
      { label: 'Stock', amount: 15000, positions: [{ label: 'Apple (CTO)', amount: 15000 }] },
    ])
  })

  it('en net, montre la dette retirée du type', () => {
    const { details } = buildSnapshot(portfolioCleanTable(), null, '2000-01-01', 'net')
    expect(details['Real estate'].groups.map((group) => [group.label, group.amount])).toEqual([['House', 200000], ['Loan', -150000]])
  })

  it('détaille toutes les positions, sans limite', () => {
    const portfolio = portfolioCleanTable()
    const model = portfolio.rows.find((row) => row.Instrument === 'Apple')
    for (let i = 0; i < 40; i += 1) portfolio.rows.push({ ...model, Instrument: `Action ${i}`, 'Assets Master Currency': 100 + i })
    const { details } = buildSnapshot(portfolio, null, '2000-01-01', 'gross')
    const shown = details['Public equity'].groups.reduce((sum, group) => sum + group.positions.length, 0)
    expect(shown).toBe(42)
  })
})

describe('sinceYesterday : libellé de la variation sur un jour', () => {
  it('« Depuis hier » si le relevé gardé est celui de la veille des positions', () => {
    expect(sinceYesterday({ since: '2026-12-17' }, '2026-12-18')).toBe(true)
    expect(sinceYesterday({ since: '2026-12-31' }, '2027-01-01')).toBe(true)
  })

  it('sinon, après une synchronisation sautée', () => {
    expect(sinceYesterday({ since: '2026-12-15' }, '2026-12-18')).toBe(false)
    expect(sinceYesterday(null, '2026-12-18')).toBe(false)
  })
})

describe('anneau par sous-type (Sub Asset)', () => {
  // Patrimoine fictif : deux sous-types d'actions, un sous-type « ETF » dans deux types, une maison et son prêt
  const table = {
    columns: ['Asset', 'Sub Asset', 'Instrument', 'Envelope', 'Assets Master Currency', 'Liabilities Master Currency'],
    rows: [
      { Asset: 'public equity', 'Sub Asset': 'Stock', Instrument: 'Action A', Envelope: 'PEA', 'Assets Master Currency': 600 },
      { Asset: 'public equity', 'Sub Asset': 'ETF', Instrument: 'ETF monde', Envelope: 'PEA', 'Assets Master Currency': 300 },
      { Asset: 'public equity', 'Sub Asset': 'ETF', Instrument: 'ETF monde', Envelope: 'PEA', 'Assets Master Currency': 100 },
      { Asset: 'commodity', 'Sub Asset': 'ETF', Instrument: 'ETF or', Envelope: 'CTO', 'Assets Master Currency': 200 },
      { Asset: 'real estate', 'Sub Asset': 'Residence', Instrument: 'Maison', Envelope: 'Maison', 'Assets Master Currency': 1000 },
      { Asset: 'real estate', 'Sub Asset': 'Loan', Instrument: 'Prêt maison', Envelope: 'Maison', 'Assets Master Currency': '', 'Liabilities Master Currency': -400 },
      { Asset: 'fiat', 'Sub Asset': '', Instrument: 'Livret', Envelope: '', 'Assets Master Currency': 50 },
    ],
  }
  const byName = (ring) => Object.fromEntries(ring.parts.map((part) => [part.name, part]))

  it('en brut : une part par sous-type, nuances de la couleur du type, homonymes précisés', () => {
    const model = buildSnapshot(table, null, '2026-12-21', 'gross')
    const ring = model.subRing
    const parts = byName(ring)
    expect(ring.total).toBe(model.total)
    expect(Object.keys(parts).sort()).toEqual(['ETF (Commodity)', 'ETF (Public equity)', 'Fiat', 'Residence', 'Stock'].sort())
    const equity = model.parts.find((part) => part.name === 'Public equity')
    expect(parts.Stock.color).toBe(equity.color) // le plus gros sous-type garde la couleur du type
    expect(parts['ETF (Public equity)'].color).not.toBe(equity.color)
    expect(parts['ETF (Public equity)'].value).toBe(400) // lignes identiques additionnées
    expect(parts.Stock.slot).toBeLessThan(parts['ETF (Public equity)'].slot) // la famille reste ensemble
    expect(parts.Stock.hint).toBe('Public equity')
    expect(parts.Fiat.hint).toBe('') // sous-type vide : le nom du type, sans précision
    expect(ring.details['ETF (Public equity)'].groups[0].positions).toEqual([{ label: 'ETF monde (PEA)', amount: 400 }])
    expect(ring.legend[0].name).toBe('Residence')
  })

  it('en net : le prêt est retiré du bien de sa même enveloppe, le total reste celui de l’anneau par type', () => {
    const [model, dropped] = collectDropped(() => buildSnapshot(table, null, '2026-12-21', 'net'))
    const parts = byName(model.subRing)
    expect(parts.Residence.value).toBe(600)
    expect(model.total).toBe(1850)
    expect(parts.Loan).toBeUndefined()
    expect(model.subRing.total).toBe(model.total)
    expect(model.subRing.details.Residence.groups[0].positions.map((p) => p.label)).toEqual(['Maison (Maison)', 'Prêt maison (Maison)'])
    expect(dropped).toEqual([]) // rien de plus signalé qu'avec l'anneau par type
  })

  it('la dette d’un bien le suit par le compte commun, même rangée sous un sous-type qui a aussi des actifs', () => {
    // Maison fictive : le bien, sa plus-value et deux prêts sous « euro », dans le même compte (Envelope) RP
    const house = {
      columns: table.columns,
      rows: [
        { Asset: 'real estate', 'Sub Asset': 'property', Instrument: 'rp maison', Envelope: 'RP', 'Assets Master Currency': 1000 },
        { Asset: 'real estate', 'Sub Asset': 'euro', Instrument: 'rp plus value', Envelope: 'RP', 'Assets Master Currency': 100 },
        { Asset: 'real estate', 'Sub Asset': 'euro', Instrument: 'rp pret 1', Envelope: 'RP', 'Liabilities Master Currency': -300 },
        { Asset: 'real estate', 'Sub Asset': 'euro', Instrument: 'rp pret 2', Envelope: 'RP', 'Liabilities Master Currency': -200 },
        { Asset: 'depreciating', 'Sub Asset': 'vehicule', Instrument: 'Voiture', Envelope: 'Auto', 'Assets Master Currency': 400 },
        { Asset: 'depreciating', 'Sub Asset': 'euro', Instrument: 'Crédit auto', Envelope: 'Auto', 'Liabilities Master Currency': -150 },
        { Asset: 'fiat', 'Sub Asset': 'euro', Instrument: 'Livret', Envelope: 'Banque', 'Assets Master Currency': 50 },
      ],
    }
    const net = byName(buildSnapshot(house, null, '2026-12-21', 'net').subRing)
    expect(net.property.value).toBe(600) // 1 000 + 100 - 300 - 200 : le net de la maison
    expect(net.vehicule.value).toBe(250)
    expect(net.euro.value).toBe(50) // le livret : un autre type, il reste à part
    expect(Object.keys(net).sort()).toEqual(['euro', 'property', 'vehicule'])
    // En brut, le même partage : la plus-value reste avec la maison
    const gross = byName(buildSnapshot(house, null, '2026-12-21', 'gross').subRing)
    expect(gross.property.value).toBe(1100)
    expect(Object.keys(gross).sort()).toEqual(['euro', 'property', 'vehicule'])
    const ring = buildSnapshot(house, null, '2026-12-21', 'net').subRing
    expect(ring.details.property.groups[0].positions.map((p) => p.label)).toEqual(['rp maison (RP)', 'rp plus value (RP)', 'rp pret 2 (RP)', 'rp pret 1 (RP)'])
  })

  it('sans colonne Sub Asset : pas de choix', () => {
    const columns = table.columns.filter((column) => column !== 'Sub Asset')
    expect(buildSnapshot({ columns, rows: table.rows }, null, '2026-12-21').subRing).toBeNull()
  })
})
