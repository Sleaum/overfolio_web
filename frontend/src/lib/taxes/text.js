// Écriture des montants de la page Taxes : toujours en euros (règles françaises), masqués par Privacy (money).

import { t } from '../../i18n/index.js'
import { money } from '../format.js'
import { privacyMode } from '../privacy.js'

export const euros = (value) => money(value, 'EUR')
const signed = (value) => (privacyMode.value || Math.abs(value) < 0.5 ? euros(value) : `${value > 0 ? '+' : '−'}${euros(Math.abs(value))}`)

/** Fourchette : « entre 250 € et 500 € », ou un seul montant quand les deux bouts s'écrivent pareil. */
export function euroRange({ low, high }, sign = false) {
  const write = sign ? signed : euros
  const [from, to] = [write(low), write(high)]
  return from === to ? to : t('taxes.between', { low: from, high: to })
}
