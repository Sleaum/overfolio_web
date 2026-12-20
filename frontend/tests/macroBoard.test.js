import { describe, expect, it } from 'vitest'
import { cycleClockOption, zoneLinesOption, zoneLinesTable } from '../src/lib/charts/macroBoard.js'
import { bucketOf, equityExposure, gdpShares, populationIn } from '../src/lib/macroExposure.js'
import { CENTRAL_BANKS, DECISIONS, calendarOutdated, daysUntil, decisionsByMonth, nextDecisions, todayIso } from '../src/lib/macroCalendar.js'
import { averageOfLast, cyclePhase, cycleTrail, doublingYears, lastMove, marketStats, phaseChange, rebased, recessionSignals, shareBelow, vixMood, formatPoints, formatRate, latestPoint, periodLabel, SAHM_THRESHOLD, sahmPoints, shiftPeriod, since, spanStart, spreadPoints, valueAt, yearChange, ZONE_COLORS, ZONE_DASHES, ZONES, zoneOfCurrency } from '../src/lib/macroBoard.js'

// Espaces insécables des nombres et des pourcentages -> espaces simples
const plain = (text) => text.replace(/[\u00a0\u202f]/g, ' ')

// Valeurs fictives, en points de pourcentage
const TEN = [
  ['2025-10-01', 4.0],
  ['2026-09-01', 4.5],
  ['2026-10-01', 4.2],
]
const THREE = [
  ['2026-09-01', 4.8],
  ['2026-10-01', 4.0],
]

describe('rubrique Macro : calculs', () => {
  it('dernier point, valeur d’une période, décalage de mois', () => {
    expect(latestPoint(TEN)).toEqual(['2026-10-01', 4.2])
    expect(latestPoint([])).toBeNull()
    expect(valueAt(TEN, '2026-09-01')).toBe(4.5)
    expect(valueAt(TEN, '2026-08-01')).toBeNull()
    expect(shiftPeriod('2026-10-01', -12)).toBe('2025-10-01')
    expect(shiftPeriod('2026-01-01', -1)).toBe('2025-12-01')
    expect(shiftPeriod('2026-12-01', 1)).toBe('2027-01-01')
  })

  it('variation sur un an : null s’il manque la valeur d’il y a douze mois', () => {
    expect(yearChange(TEN)).toEqual({ period: '2026-10-01', value: 4.2, change: expect.closeTo(0.2, 10) })
    expect(yearChange(THREE)).toEqual({ period: '2026-10-01', value: 4.0, change: null })
    expect(yearChange([])).toBeNull()
  })

  it('écart entre deux séries : seulement les périodes communes', () => {
    const slope = spreadPoints(TEN, THREE)
    expect(slope.map(([period]) => period)).toEqual(['2026-09-01', '2026-10-01'])
    expect(slope[0][1]).toBeCloseTo(-0.3, 10)
    expect(slope[1][1]).toBeCloseTo(0.2, 10)
  })

  it('moyenne des dernières valeurs, zone d’une devise, années pour doubler les prix', () => {
    expect(averageOfLast(TEN, 2)).toBeCloseTo(4.35, 10)
    expect(averageOfLast(TEN, 4)).toBeNull()
    expect(zoneOfCurrency('EUR')).toBe('EA')
    expect(zoneOfCurrency('THB')).toBe('TH')
    expect(zoneOfCurrency('CHF')).toBe('EA')
    expect(doublingYears(2)).toBeCloseTo(35.0, 0)
    expect(doublingYears(0)).toBeNull()
    expect(doublingYears(-1)).toBeNull()
  })

  it('période affichée : début et filtre', () => {
    const today = new Date(2026, 11, 20)
    expect(spanStart('5y', today)).toBe('2021-12-01')
    expect(spanStart('10y', today)).toBe('2016-12-01')
    expect(spanStart('all', today)).toBe('')
    expect(since(TEN, '2026-01-01')).toHaveLength(2)
    expect(since(TEN, '')).toHaveLength(3)
  })

  it('écriture des taux, des écarts et des périodes', () => {
    expect(plain(formatRate(4.25))).toBe('4,25 %')
    expect(formatRate(null)).toBe('–')
    expect(plain(formatPoints(0.25))).toBe('+0,25 pt')
    expect(plain(formatPoints(-1.5))).toBe('\u22121,50 pt')
    expect(plain(formatPoints(0.001))).toBe('0,00 pt')
    expect(formatPoints(null)).toBe('–')
    expect(periodLabel('2026-07-01', 'Q')).toBe('T3 2026')
    expect(periodLabel('2026-01-01', 'A')).toBe('2026')
    expect(periodLabel('2026-10-01')).toMatch(/oct\.? 2026/)
  })

  it('chaque zone a sa couleur et son tracé, tous différents', () => {
    expect(new Set(ZONES.map((zone) => ZONE_COLORS[zone])).size).toBe(ZONES.length)
    expect(new Set(ZONES.map((zone) => JSON.stringify(ZONE_DASHES[zone]))).size).toBe(ZONES.length)
  })
})

describe('rubrique Macro : graphiques', () => {
  const lines = [
    { zone: 'FR', name: 'France', points: TEN },
    { zone: 'US', name: 'États-Unis', points: THREE },
  ]

  it('une courbe par zone sur toutes les périodes, trou laissé vide', () => {
    const option = zoneLinesOption(lines)
    expect(option.xAxis.data).toHaveLength(3)
    expect(option.series.map((serie) => serie.name)).toEqual(['France', 'États-Unis'])
    expect(option.series[1].data).toEqual([null, 4.8, 4.0])
    expect(option.series[0].lineStyle.color).toBe(ZONE_COLORS.FR)
    expect(option.series[0].markLine).toBeUndefined()
    expect(zoneLinesOption(lines, { zero: true }).series[0].markLine.data.map((mark) => mark.yAxis)).toEqual([0])
    const target = zoneLinesOption(lines, { reference: { value: 2, label: 'Cible' } }).series[0].markLine.data
    expect(target.map((mark) => [mark.yAxis, mark.label.formatter])).toEqual([[2, 'Cible']])
  })

  it('axe sous 0 quand une valeur est négative', () => {
    const option = zoneLinesOption([{ zone: 'US', name: 'US', points: [['2026-10-01', -1.4]] }])
    expect(option.yAxis.min).toBe(-2)
    expect(zoneLinesOption([{ zone: 'US', name: 'US', points: [['2026-10-01', 100.9]] }], { unit: 'index' }).yAxis.scale).toBe(true)
  })

  it('tableau : la période la plus récente en premier, « – » sans valeur', () => {
    const table = zoneLinesTable(lines, { periodTitle: 'Période' })
    expect(table.columns).toEqual(['Période', 'France', 'États-Unis'])
    expect(plain(table.rows[0][1])).toBe('4,20 %')
    expect(table.rows[2][2]).toBe('–')
    expect(table.numeric).toEqual([false, true, true])
    expect(plain(zoneLinesTable(lines, { periodTitle: 'Période', unit: 'points' }).rows[0][1])).toBe('+4,20 pt')
  })
})

describe('rubrique Macro : règle de Sahm', () => {
  // Chômage fictif : 4 % pendant 15 mois, puis 4,3, 4,6 et 4,9 %
  const months = Array.from({ length: 18 }, (_, i) => `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`)
  const unemployment = months.map((period, i) => [period, i < 15 ? 4 : 4 + 0.3 * (i - 14)])

  it('moyenne sur 3 mois moins la plus basse des 12 mois d’avant', () => {
    const sahm = sahmPoints(unemployment)
    expect(sahm[0][0]).toBe('2026-03-01') // 3 mois pour la première moyenne, puis 12 moyennes avant
    expect(sahm[0][1]).toBe(0)
    expect(sahm[1][1]).toBeCloseTo(0.1, 10) // avril : 4, 4 et 4,3 %
    const last = sahm[sahm.length - 1]
    expect(last[0]).toBe('2026-06-01')
    expect(last[1]).toBeCloseTo((4.3 + 4.6 + 4.9) / 3 - 4, 10)
    expect(last[1]).toBeGreaterThanOrEqual(SAHM_THRESHOLD)
  })

  it('un mois manquant coupe le calcul', () => {
    const gap = unemployment.filter(([period]) => period !== '2025-06-01')
    expect(sahmPoints(gap)).toEqual([])
    expect(sahmPoints([])).toEqual([])
  })
})

describe('rubrique Macro : cycle et baromètre', () => {
  const cli = (a, b) => [['2026-09-01', a], ['2026-10-01', b]]

  it('phase du cycle d’après l’indicateur avancé', () => {
    expect(cyclePhase(cli(100.5, 100.8)).phase).toBe('expansion')
    expect(cyclePhase(cli(100.8, 100.5)).phase).toBe('slowdown')
    expect(cyclePhase(cli(99.5, 99.2)).phase).toBe('contraction')
    expect(cyclePhase(cli(99.2, 99.5)).phase).toBe('recovery')
    expect(cyclePhase(cli(99.5, 99.5)).phase).toBe('recovery') // stable : compte comme une hausse
    expect(cyclePhase([['2026-10-01', 100]])).toBeNull()
  })

  it('baromètre : signaux allumés, inconnus, niveau', () => {
    const calm = recessionSignals({ cli: cli(100.5, 100.8), rate10: [['2026-10-01', 4]], rate3: [['2026-10-01', 3]], consumer: [['2026-10-01', 101]] })
    expect(calm.signals.map((signal) => signal.on)).toEqual([false, null, false, false])
    expect([calm.count, calm.known, calm.level]).toEqual([0, 3, 'calm'])
    const alert = recessionSignals({ cli: cli(99.5, 99.2), rate10: [['2026-10-01', 3]], rate3: [['2026-10-01', 4]], consumer: [['2026-10-01', 97]] })
    expect([alert.count, alert.level]).toEqual([3, 'alert'])
    expect(recessionSignals({ consumer: [['2026-10-01', 97]] }).level).toBe('watch')
  })
})

describe('rubrique Macro : vue d’ensemble', () => {
  const cli = [['2026-07-01', 100.2], ['2026-08-01', 100.4], ['2026-09-01', 100.3], ['2026-10-01', 99.9]]

  it('traînée de l’horloge : écart à 100 et variation sur un mois', () => {
    const trail = cycleTrail(cli, 2)
    expect(trail.map(([, , period]) => period)).toEqual(['2026-09-01', '2026-10-01'])
    expect(trail[1][0]).toBeCloseTo(-0.1, 10)
    expect(trail[1][1]).toBeCloseTo(-0.4, 10)
    expect(cycleTrail(cli)).toHaveLength(3) // le premier mois n'a pas de variation
    expect(cycleTrail([])).toEqual([])
  })

  it('dernier mouvement d’un taux et changement de phase', () => {
    const policy = [['2026-07-01', 2.25], ['2026-08-01', 2.0], ['2026-09-01', 2.0], ['2026-10-01', 2.0]]
    expect(lastMove(policy)).toEqual({ period: '2026-08-01', from: 2.25, to: 2.0 })
    expect(lastMove([['2026-07-01', 2], ['2026-08-01', 2]])).toBeNull()
    expect(phaseChange(cli)).toEqual({ period: '2026-10-01', before: 'slowdown', now: 'contraction' })
    expect(phaseChange(cli.slice(0, 3))).toEqual({ period: '2026-09-01', before: 'expansion', now: 'slowdown' })
    expect(phaseChange(cli.slice(0, 2))).toBeNull()
  })

  it('horloge : une courbe par zone, le dernier mois en gros point, la croix des quarts', () => {
    const labels = { expansion: 'E', slowdown: 'S', contraction: 'C', recovery: 'R', level: 'L', change: 'V', levelAxis: 'X' }
    const option = cycleClockOption([{ zone: 'US', name: 'États-Unis', points: cycleTrail(cli) }], labels)
    expect(option.series[0].data).toHaveLength(3)
    expect(option.series[0].symbolSize(null, { dataIndex: 2 })).toBeGreaterThan(option.series[0].symbolSize(null, { dataIndex: 0 }))
    expect(option.series[0].markLine.data).toEqual([{ xAxis: 0 }, { yAxis: 0 }])
    expect(option.graphic.map((item) => item.style.text)).toEqual(['R', 'E', 'C', 'S'])
    expect(option.xAxis.min).toBe(-option.xAxis.max)
  })
})

describe('rubrique Macro : marchés', () => {
  // 260 séances fictives : de 100 à 359, puis une baisse à 300
  const daily = Array.from({ length: 260 }, (_, i) => {
    const day = new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString().slice(0, 10)
    return [day, i === 259 ? 300 : 100 + i]
  })
  const weekly = [['2025-06-06', 80], ['2025-12-26', 400], ...daily.filter((_, i) => i % 7 === 6)]

  it('repères d’un marché : un an, tendance, plus haut, place sur un an', () => {
    const stats = marketStats({ daily, weekly })
    expect(stats.day).toBe('2026-09-17')
    expect(stats.value).toBe(300)
    expect(stats.change1y).toBeCloseTo(300 / 80 - 1, 10) // dernier cours connu il y a un an ou plus : juin 2025
    const average = daily.slice(-200).reduce((sum, [, close]) => sum + close, 0) / 200
    expect(stats.trend).toBeCloseTo(300 / average - 1, 10)
    expect(stats.drawdown).toBeCloseTo(300 / 400 - 1, 10) // plus haut : décembre 2025, dans les cours hebdomadaires
    expect([stats.low, stats.high]).toEqual([100, 358])
    expect(stats.position).toBeCloseTo(200 / 258, 10)
    expect(marketStats({ daily: [], weekly: [] })).toBeNull()
  })

  it('moins de 200 séances : pas de tendance', () => {
    expect(marketStats({ daily: daily.slice(0, 50), weekly: [] }).trend).toBeNull()
  })

  it('VIX : humeur et place dans l’historique', () => {
    expect([vixMood(12), vixMood(18), vixMood(28), vixMood(40)]).toEqual(['calm', 'normal', 'stress', 'panic'])
    expect(shareBelow(20, [['a', 10], ['b', 15], ['c', 25], ['d', 30]])).toBe(0.5)
    expect(shareBelow(20, [])).toBeNull()
  })

  it('courbes ramenées à 100 au début de la période', () => {
    expect(rebased([['2026-01-02', 50], ['2026-02-06', 60], ['2026-03-06', 75]], '2026-02-01')).toEqual([['2026-02-06', 100], ['2026-03-06', 125]])
    expect(rebased([], '')).toEqual([])
  })
})

describe('rubrique Macro : grandes tendances', () => {
  const table = {
    columns: ['Asset', 'Instrument', 'Area', 'Assets Master Currency'],
    rows: [
      { Asset: 'Public Equity', Instrument: 'Action A', Area: 'USA', 'Assets Master Currency': 600 },
      { Asset: 'Public Equity', Instrument: 'Action B', Area: 'Allemagne', 'Assets Master Currency': 200 },
      { Asset: 'Public Equity', Instrument: 'Fonds monde', Area: 'World', 'Assets Master Currency': 100 },
      { Asset: 'Public Equity', Instrument: 'ETF fictif', Area: '', 'Assets Master Currency': 100 },
      { Asset: 'Fiat', Instrument: 'Livret', Area: 'France', 'Assets Master Currency': 5000 },
    ],
  }
  // Indice fictif : moitié France, moitié Thaïlande
  const funds = [{ key: 'fictif', index: 'Indice fictif', names: ['ETF fictif'], tickers: [], exclude: [], exposures: { area: [['France', 0.5], ['Thailand', 0.5]] } }]

  it('tes actions par case, ETF répartis selon leur indice, liquidités écartées', () => {
    const exposure = equityExposure(table, funds)
    expect(exposure.total).toBe(1000)
    expect(exposure.shares).toEqual({ US: 0.6, FR: 0.05, EA: 0.2, CN: 0, TH: 0.05, OTHER: 0.1 })
    expect(bucketOf('DE')).toBe('EA')
    expect(bucketOf('GB')).toBe('OTHER')
    expect(equityExposure({ columns: ['Asset'], rows: [] })).toBeNull()
  })

  it('poids dans le PIB mondial : la dernière année complète, la zone euro sans la France', () => {
    const year = (y, v) => [`${y}-01-01`, v]
    const gdp = {
      US: [year(2024, 30)],
      FR: [year(2024, 3)],
      EA: [year(2024, 16)],
      CN: [year(2024, 19)],
      TH: [year(2024, 0.5)],
      WLD: [year(2024, 100), year(2025, 105)],
    }
    const shares = gdpShares(gdp)
    expect(shares.year).toBe(2024) // 2025 : les zones manquent
    expect(shares.shares.EA).toBeCloseTo(0.13, 10)
    expect(shares.shares.OTHER).toBeCloseTo(1 - 0.3 - 0.03 - 0.13 - 0.19 - 0.005, 10)
    expect(gdpShares({})).toBeNull()
    expect(populationIn([year(2050, 9.6e9)], 2050)).toBe(9.6e9)
    expect(populationIn([], 2050)).toBeNull()
  })
})

describe('rubrique Macro : calendrier', () => {
  it('dates triées, banques connues, une seule réunion sans décision', () => {
    const dates = DECISIONS.map((item) => item.date)
    expect([...dates].sort()).toEqual(dates)
    expect(DECISIONS.every((item) => item.bank in CENTRAL_BANKS)).toBe(true)
    expect(DECISIONS.filter((item) => item.noDecision)).toEqual([{ bank: 'fed', date: '2027-10-27', noDecision: true }])
  })

  it('prochaine décision de chaque banque, réunion sans décision sautée', () => {
    const decisions = [
      { bank: 'fed', date: '2027-10-27', noDecision: true },
      { bank: 'ecb', date: '2027-10-28' },
      { bank: 'fed', date: '2027-11-17' },
    ]
    expect(nextDecisions('2027-10-20', decisions)).toEqual({ ecb: decisions[1], fed: decisions[2], bot: null })
    expect(daysUntil('2027-10-28', '2027-10-20')).toBe(8)
    expect(daysUntil('2027-10-20', '2027-10-20')).toBe(0)
  })

  it('groupes par mois à partir du mois en cours, calendrier périmé', () => {
    const groups = decisionsByMonth('2027-10-20')
    expect(groups[0].month).toBe('2027-10')
    expect(groups[0].items.map((item) => item.bank)).toEqual(['fed', 'bot', 'ecb'])
    expect(calendarOutdated('2026-12-20')).toBe(false)
    expect(calendarOutdated('2030-01-01')).toBe(true)
    expect(todayIso(new Date(2026, 11, 20))).toBe('2026-12-20')
  })
})
