import { describe, expect, it } from 'vitest'
import { succession } from '../src/lib/estate.js'
import { COUNTRIES, COUNTRY_CODES, whoTaxes } from '../src/lib/estate/countries/index.js'

const TODAY = '2026-12-20'
const [fr, th] = COUNTRIES
// Taux fictif : 40 bahts pour 1 euro
const toThb = (eur) => eur * 40

describe('selon le pays', () => {
  it('pays connus', () => {
    expect(COUNTRY_CODES).toEqual(['FR', 'TH'])
  })

  it('France : les droits de succession', () => {
    const r = succession({ estate: 400000, status: 'single', children: [{}], today: TODAY })
    expect(fr.heirTaxes(r)).toEqual({ 'child-0': 58194.35 })
  })

  it('Thaïlande : 5 % au-delà de 100 millions de bahts, conjoint exonéré, partenaire à 10 %', () => {
    // 3 millions d'euros = 120 millions de bahts à un enfant : 5 % de 20 millions
    const one = succession({ estate: 3000000, status: 'single', children: [{}], today: TODAY })
    expect(th.heirTaxes(one, toThb, { date: TODAY })['child-0']).toBe(1000000)
    const married = succession({ estate: 6000000, status: 'married', children: [], today: TODAY })
    expect(th.heirTaxes(married, toThb, { date: TODAY }).spouse).toBe(0)
    const pacs = succession({ estate: 6000000, status: 'pacs', will: true, children: [], today: TODAY })
    expect(th.heirTaxes(pacs, toThb, { date: TODAY }).spouse).toBe((240000000 - 100000000) * 0.1)
  })

  it('qui taxe : la France si tu y vis ou si l’héritier y vit ; la Thaïlande si l’héritier y vit', () => {
    const heirs = [{ key: 'spouse' }, { key: 'child-0' }]
    expect(whoTaxes(heirs)).toEqual({ spouse: { FR: true, TH: false }, 'child-0': { FR: true, TH: false } })
    expect(whoTaxes(heirs, { me: 'TH', 'child-0': 'TH' })).toEqual({ spouse: { FR: true, TH: false }, 'child-0': { FR: false, TH: true } })
    expect(whoTaxes(heirs, { 'child-0': 'TH' })['child-0']).toEqual({ FR: true, TH: true })
  })
})
