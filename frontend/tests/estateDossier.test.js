import { describe, expect, it } from 'vitest'
import { envelopeGroups } from '../src/lib/estateAssets.js'
import { cleanEstate, looksSecret } from '../src/lib/estateSettings.js'

describe('dossier de transmission', () => {
  it('un texte qui ressemble à un secret n’est jamais gardé', () => {
    // Phrase de 12 mots inventée, clé et jeton fictifs
    const seed = 'pomme table vert soleil maison chemin livre route chaise fleur nuage piano'
    expect(looksSecret(seed)).toBe(true)
    expect(looksSecret('a'.repeat(40))).toBe(true)
    expect(looksSecret('Enveloppe scellée chez le notaire, coffre de la banque, étagère du bureau.')).toBe(false)
    expect(looksSecret('Maître Exemple, 01 23 45 67 89, contact@example.test')).toBe(false)
    expect(cleanEstate({ cryptoWhere: seed })).toBeNull()
    expect(cleanEstate({ documents: 'Dans le coffre de la banque' })).toEqual({ documents: 'Dans le coffre de la banque' })
    expect(cleanEstate({ contacts: [{ role: 'notary', name: 'Maître Exemple' }] })).toEqual({ contacts: [{ role: 'notary', name: 'Maître Exemple' }] })
    expect(cleanEstate({ contacts: [{ role: 'lawyer' }] })).toBeNull()
  })

  it('lignes regroupées par enveloppe', () => {
    const groups = envelopeGroups([
      { envelope: 'PEA', regime: 'estate', value: 100 },
      { envelope: 'AV', regime: 'lifeInsurance', value: 300 },
      { envelope: 'PEA', regime: 'estate', value: 50 },
      { envelope: '', regime: 'residence', value: 20 },
    ])
    expect(groups).toEqual([
      { envelope: 'AV', count: 1, value: 300, regimes: ['lifeInsurance'] },
      { envelope: 'PEA', count: 2, value: 150, regimes: ['estate'] },
      { envelope: '', count: 1, value: 20, regimes: ['residence'] },
    ])
  })
})
