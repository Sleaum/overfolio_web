import { describe, expect, it } from 'vitest'
import { FIRST_YEAR, LAST_YEAR, RETURNS, SERIES, YEARS } from '../src/lib/backtestData.js'
import {
  CLASS_SERIES,
  NO_HISTORY,
  MODEL_CHOICES,
  clampPeriod,
  growth,
  modelClasses,
  portfolioReturns,
  runBacktest,
  sheetClasses,
  stats,
  targetClasses,
  testable,
} from '../src/lib/backtest.js'
import { CLASSES, MODELS } from '../src/lib/models.js'
import { portfolioCleanTable } from './fixtures/index.js'

const compound = (series, from, to) =>
  RETURNS[series].slice(from - FIRST_YEAR, to - FIRST_YEAR + 1).reduce((value, r) => value * (1 + r), 100)

describe('backtestData : rendements de Damodaran', () => {
  it('une ligne par année, sans trou, pour chaque série', () => {
    expect(YEARS[0]).toBe(1928)
    expect(YEARS).toEqual(Array.from({ length: LAST_YEAR - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i))
    for (const name of SERIES) {
      expect(RETURNS[name]).toHaveLength(YEARS.length)
      expect(RETURNS[name].every(Number.isFinite), name).toBe(true)
    }
  })

  it('retrouve les valeurs cumulées publiées (100 $ début 1928)', () => {
    // Fin 2025, d'après la page source, à 0,1 % près (arrondis des pourcentages publiés) : une erreur de recopie
    // d'une seule ligne ferait sortir de la tolérance
    const near = (value, published) => expect(Math.abs(value / published - 1)).toBeLessThan(0.001)
    near(compound('stocks', 1928, 2025), 1157598.95)
    near(compound('bills', 1928, 2025), 2578.3)
    near(compound('realEstate', 1928, 2025), 5626.02)
    near(compound('gold', 1928, 2025), 21025.41)
    // Obligations : fin 2024 (la ligne 2025 de la page ne suit pas sa propre colonne cumulée)
    near(compound('bonds', 1928, 2024), 7159.45)
    // Petites cap. : de fin 1928 à fin 2025 (la colonne cumulée de la page part d'un autre chiffre pour 1928)
    near(compound('smallCaps', 1929, 2025) / 100, 6462598.52 / 159.91)
  })
})

describe('répartitions testées', () => {
  it('chaque classe des modèles a une série historique', () => {
    for (const cls of Object.keys(CLASSES)) if (!NO_HISTORY.includes(cls)) expect(SERIES, cls).toContain(CLASS_SERIES[cls]?.series)
  })

  it('un modèle additionne les classes présentes deux fois', () => {
    const coffeehouse = MODELS.find((model) => model.key === 'coffeehouse')
    expect(modelClasses(coffeehouse).equityValue).toBe(20)
    expect(MODEL_CHOICES).toHaveLength(MODELS.length)
    for (const choice of MODEL_CHOICES) {
      expect(Object.values(choice.classes).reduce((a, b) => a + b, 0), choice.key).toBeCloseTo(100, 6)
    }
  })

  it("écarte ce qui n'a pas d'historique et ramène le reste à 100 %", () => {
    const result = testable({ equity: 50, cash: 20, other: 25, gold: 5 })
    expect(result.excluded).toBeCloseTo(0.25)
    expect(result.classes.map((row) => row.cls)).toEqual(['equity', 'cash', 'gold'])
    expect(result.classes.reduce((sum, row) => sum + row.share, 0)).toBeCloseTo(1)
    expect(result.weights).toEqual({ stocks: 50 / 75, bills: 20 / 75, gold: 5 / 75 })
    expect(testable({ other: 100 })).toBeNull()
    expect(testable({})).toBeNull()
  })

  it('plusieurs classes sur une même série : poids additionnés', () => {
    const result = testable({ bondsLong: 40, bondsMid: 15, equity: 45 })
    expect(result.weights.bonds).toBeCloseTo(0.55)
    expect(result.classes.find((row) => row.cls === 'bondsLong').proxy).toBe(true)
  })

  it('cible de Plan > Allocation : réglée en types ou en classes ; null si incomplète', () => {
    expect(targetClasses({ basis: 'types', types: { 'public equity': 70, fiat: 20, crypto: 10 }, classes: {} })).toEqual({
      equity: 70,
      cash: 20,
      crypto: 10,
    })
    expect(targetClasses({ basis: 'classes', types: {}, classes: { gold: 30, equity: 70 } })).toEqual({ gold: 30, equity: 70 })
    expect(targetClasses({ basis: 'classes', types: {}, classes: { gold: 30 } })).toBeNull()
    expect(targetClasses(null)).toBeNull()
  })

  it("répartition d'aujourd'hui lue dans portfolio : pourcentages par classe", () => {
    const classes = sheetClasses(portfolioCleanTable())
    expect(classes).not.toBeNull()
    expect(Object.values(classes).reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6)
    expect(sheetClasses(null)).toBeNull()
  })

  it('répartition en net : les dettes réduisent leur classe, une classe négative compte pour 0', () => {
    const portfolio = {
      name: 'portfolio',
      columns: ['Asset', 'Assets Master Currency', 'Liabilities Master Currency'],
      rows: [
        { Asset: 'real estate', 'Assets Master Currency': 200, 'Liabilities Master Currency': -150 },
        { Asset: 'public equity', 'Assets Master Currency': 50, 'Liabilities Master Currency': '' },
        { Asset: 'fiat', 'Assets Master Currency': '', 'Liabilities Master Currency': -10 },
      ],
    }
    const gross = sheetClasses(portfolio)
    const net = sheetClasses(portfolio, 'net')
    expect(gross.realEstate).toBeCloseTo(80)
    expect(net.realEstate).toBeCloseTo(50)
    expect(net.equity).toBeCloseTo(50)
    expect(net.cash ?? 0).toBe(0)
  })
})

describe('calcul', () => {
  it('rééquilibrage annuel : rendement de l’année = moyenne pondérée des séries', () => {
    const [r2008] = portfolioReturns({ stocks: 0.6, bonds: 0.4 }, 2008, 2008)
    expect(r2008.year).toBe(2008)
    expect(r2008.r).toBeCloseTo(0.6 * -0.3655 + 0.4 * 0.201, 10)
    portfolioReturns({ stocks: 1 }, 1928, 1930).forEach(({ r }, i) => expect(r).toBeCloseTo([0.4381, -0.083, -0.2512][i], 10))
  })

  it('valeur de 100 au départ, puis en fin d’année, et écart au plus haut', () => {
    const points = growth([
      { year: 2000, r: 0.1 },
      { year: 2001, r: -0.5 },
    ])
    expect(points.map((p) => p.year)).toEqual([1999, 2000, 2001])
    expect(points[1].value).toBeCloseTo(110)
    expect(points[2].value).toBeCloseTo(55)
    expect(points[2].drawdown).toBeCloseTo(-0.5)
  })

  it('repères : rendement annualisé, volatilité, pire année, perte maximale et retour au plus haut', () => {
    const returns = [
      { year: 2000, r: 0.1 },
      { year: 2001, r: -0.5 },
      { year: 2002, r: 0.2 },
      { year: 2003, r: 1 },
    ]
    const s = stats(returns)
    expect(s.final).toBeCloseTo(132)
    expect(s.cagr).toBeCloseTo(1.32 ** 0.25 - 1)
    expect(s.mean).toBeCloseTo(0.2)
    expect(s.worst).toEqual({ year: 2001, r: -0.5 })
    expect(s.best).toEqual({ year: 2003, r: 1 })
    expect(s.negativeYears).toBe(1)
    expect(s.drawdown).toEqual({ depth: expect.closeTo(-0.5), peakYear: 2000, troughYear: 2001, recoveryYear: 2003, years: 3 })
    expect(stats([{ year: 2000, r: 0.05 }]).volatility).toBeNull()
    expect(stats([])).toBeNull()
  })

  it('krach de 1929 : actions US au plus bas fin 1932, revenues au départ fin 1936', () => {
    const s = stats(portfolioReturns({ stocks: 1 }, 1929, 1940))
    expect(s.drawdown.peakYear).toBe(1928) // le départ, début 1929
    expect(s.drawdown.troughYear).toBe(1932)
    expect(s.drawdown.depth).toBeCloseTo(-0.6476, 3)
    expect(s.drawdown.recoveryYear).toBe(1936)
    expect(s.drawdown.years).toBe(8)
  })

  it('pas encore revenu au plus haut : recoveryYear et years à null', () => {
    const s = stats(portfolioReturns({ stocks: 1 }, 2007, 2008))
    expect(s.drawdown.recoveryYear).toBeNull()
    expect(s.drawdown.years).toBeNull()
  })

  it('compare toujours au 100 % actions et au 60/40', () => {
    const result = runBacktest({ gold: 1 }, 2000, 2010)
    expect(result.runs.map((run) => run.key)).toEqual(['portfolio', 'stocks', 'sixtyForty'])
    expect(result.runs[1].stats.final).toBeCloseTo(compound('stocks', 2000, 2010))
  })

  it('période ramenée dans les données', () => {
    expect(clampPeriod(1900, 3000)).toEqual({ from: FIRST_YEAR, to: LAST_YEAR })
    expect(clampPeriod(2010, 2005)).toEqual({ from: 2010, to: 2010 })
  })
})

describe('portefeuilles modèles', () => {
  it('chaque modèle fait 100 % et n’utilise que des classes connues', () => {
    for (const model of MODELS) {
      expect(model.allocation.reduce((sum, [, value]) => sum + value, 0), model.key).toBeCloseTo(100)
      for (const [cls] of model.allocation) expect(CLASSES, `${model.key} : ${cls}`).toHaveProperty(cls)
    }
  })

  it('le bitcoin est écarté du test, faute d’historique assez long', () => {
    const tested = testable(modelClasses(MODELS.find((model) => model.key === 'sixtyFortyBitcoin')))
    expect(tested.excluded).toBeCloseTo(0.02)
    expect(tested.classes.some((row) => row.cls === 'crypto')).toBe(false)
  })
})
