import { describe, expect, it } from 'vitest'
import { addMonthsIso, amortize, annuityPayment, creditDetails, monthsUntil, readRate } from '../src/lib/credits.js'

const table = (columns, rows) => ({ name: 'portfolio', columns, rows: rows.map((row) => Object.fromEntries(columns.map((c, i) => [c, row[i]]))) })
const COLS = ['Asset', 'Instrument', 'Assets Master Currency', 'Liabilities Master Currency', 'Rate', 'Payment', 'End Date']

describe('calculs d’un prêt', () => {
  it('lit le taux en %, ou en fraction (cellule au format pourcentage)', () => {
    expect(readRate(1.6)).toBe(1.6)
    expect(readRate(0.016)).toBeCloseTo(1.6)
    expect(readRate(0.2)).toBe(0.2) // prêt aidé à 0,2 %, pas 20 %
    expect(readRate(0)).toBe(0)
    expect(readRate('')).toBeNull()
    expect(readRate(80)).toBeNull()
  })

  it('mensualité constante et remboursement mois par mois', () => {
    const payment = annuityPayment(100000, 3, 120)
    expect(payment).toBeCloseTo(965.61, 1)
    const plan = amortize(100000, 3, payment)
    expect(plan.months).toBe(120)
    expect(plan.interest).toBeCloseTo(payment * 120 - 100000, 0)
    expect(annuityPayment(1200, 0, 12)).toBe(100)
    // Une mensualité qui ne couvre pas les intérêts : jamais remboursé
    expect(amortize(100000, 3, 200)).toBeNull()
  })

  it('compte les mois et ajoute des mois à une date', () => {
    expect(monthsUntil('2026-12-19', '2027-12-19')).toBe(12)
    expect(monthsUntil('2026-12-19', '2027-12-20')).toBe(13)
    expect(monthsUntil('2026-12-19', '2025-01-01')).toBe(0)
    expect(addMonthsIso('2026-12-19', 13)).toBe('2028-01-01')
  })
})

describe('détail de tes crédits', () => {
  const today = '2026-12-19'

  it('donne pour chaque prêt ce que la feuille dit et ce qui s’en déduit', () => {
    const { loans, known } = creditDetails(
      table(COLS, [
        ['real estate', 'Mortgage', null, -100000, 3, 965.61, ''], // taux et mensualité : la fin s'en déduit
        ['depreciating', 'Car loan', null, -12000, 0.049, '', '2028-12-19'], // taux en fraction et fin : la mensualité s'en déduit
        ['fiat', 'Overdraft', null, -500, '', '', ''], // rien d'autre que le capital
        ['public equity', 'ETF', 20000, null, '', '', ''], // pas une dette
      ]),
      today,
    )
    expect(known).toBe(true)
    expect(loans.map((loan) => loan.name)).toEqual(['Mortgage', 'Car loan', 'Overdraft'])
    const [mortgage, car, overdraft] = loans
    expect(mortgage).toMatchObject({ balance: 100000, rate: 3, payment: 965.61, paymentEstimated: false, endEstimated: true, monthsLeft: 120 })
    expect(mortgage.end).toBe('2036-12-01')
    expect(mortgage.interestLeft).toBeGreaterThan(15800)
    expect(car).toMatchObject({ rate: 4.9, end: '2028-12-19', endEstimated: false, paymentEstimated: true, monthsLeft: 24 })
    expect(car.payment).toBeCloseTo(annuityPayment(12000, 4.9, 24))
    expect(overdraft).toMatchObject({ rate: null, payment: null, end: null, interestLeft: null, monthsLeft: null })
  })

  it('signale une mensualité qui contredit la date de fin, ou qui ne rembourse jamais le prêt', () => {
    const conflicts = (rows) => Object.fromEntries(creditDetails(table(COLS, rows), today).loans.map((loan) => [loan.name, loan.conflict]))
    const result = conflicts([
      ['real estate', 'Right', null, -100000, 3, 965.61, '2036-12-19'],
      ['real estate', 'Insured', null, -90000, 3, 910, '2036-12-19'], // assurance comprise : quelques mois d'écart
      ['real estate', 'Wrong', null, -80000, 3, 965.61, '2050-12-19'],
      ['real estate', 'Interest only', null, -70000, 3, 175, '2036-12-19'],
      ['real estate', 'No end', null, -60000, 3, 965.61, ''],
      ['real estate', 'No rate', null, -50000, '', 965.61, '2050-12-19'],
    ])
    expect(result.Right).toBeNull()
    expect(result.Insured).toBeNull()
    expect(result.Wrong).toEqual({ end: '2034-09-01' }) // 93 mensualités
    expect(result['Interest only']).toEqual({ end: null })
    expect(result['No end']).toBeNull()
    expect(result['No rate']).toBeNull()
  })

  it('sans colonne de détail : les prêts, et l’invitation à les ajouter', () => {
    const { loans, known } = creditDetails(table(['Instrument', 'Liabilities Master Currency'], [['Loan', -5000]]), today)
    expect(known).toBe(false)
    expect(loans).toHaveLength(1)
    expect(creditDetails(null, today)).toEqual({ loans: [], known: false })
  })
})
