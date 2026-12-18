import { afterEach, describe, expect, it } from 'vitest'
import { formatAmountChange, formatChange } from '../src/lib/format.js'
import { signedPercent } from '../src/lib/charts/flowData.js'
import { MASK, setPrivacy } from '../src/lib/privacy.js'

const plain = (text) => text.replace(/\s/g, ' ')

afterEach(() => setPrivacy(false))

describe('variations : une seule écriture sur tout le site', () => {
  it('une décimale, le signe toujours écrit, le vrai signe moins', () => {
    expect(plain(formatChange(0.0304))).toBe('+3,0 %')
    expect(plain(formatChange(0.1389))).toBe('+13,9 %')
    expect(plain(formatChange(-0.0864))).toBe('−8,6 %')
    expect(plain(signedPercent(-1.5))).toBe('−1,5 %') // points de pourcentage
  })

  it('deux décimales sous 1 %, pour la variation d’un jour', () => {
    expect(plain(formatChange(-0.0012))).toBe('−0,12 %')
    expect(plain(formatChange(0.0061))).toBe('+0,61 %')
  })

  it('pas de signe pour une variation nulle ou arrondie à zéro', () => {
    expect(plain(formatChange(0))).toBe('0,0 %')
    expect(plain(formatChange(0.00001))).toBe('0,00 %')
    expect(formatChange(null)).toBe('–')
  })

  it('les écarts en montant : signe, vrai moins, masqués par Privacy', () => {
    expect(plain(formatAmountChange(12283))).toBe('+12 283 €')
    expect(plain(formatAmountChange(-500))).toBe('−500 €')
    expect(plain(formatAmountChange(0.2))).toBe('0 €')
    setPrivacy(true)
    expect(plain(formatAmountChange(-500))).toBe(`${MASK} €`)
  })
})
