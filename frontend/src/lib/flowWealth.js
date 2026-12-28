// Patrimoine de chaque ligne de `inout` : financier ou usage, d'après sa colonne facultative Wealth (« Patrimoine » dans
// la feuille, backend/googlesheet/schema.py). Sert à Performance (lib/returns.js) et au versement de Plan
// (averageContribution de lib/simulation.js), à « Entrées, sorties et impôts » de Flow (lib/charts/inout.js) et au détail
// des versements de Flow, Month review et Annual review (splitText). Fonctions pures, testées dans tests/flowWealth.test.js.

import { t } from '../i18n/index.js'
import { findColumn, rowsOf } from './aggregate.js'
import { formatAmountChange } from './format.js'

const plain = (value) =>
  String(value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

// « usage », « patrimoine d'usage », « personal use », « perso » ; « financier », « financial »
const isUsage = (value) => /\busage\b|\bperso(nal|nnel)?\b/.test(plain(value))
const isFinancial = (value) => /\bfinanc/.test(plain(value))

/**
 * Test « ligne d'usage » : (ligne de inout) -> vrai ou faux. Une case vide ou inconnue est financière. null si la feuille
 * ne le dit pas : pas de colonne, ou aucune case reconnue (le site calcule alors comme sans elle).
 */
export function usageFlowTest(inout) {
  const column = findColumn(inout?.columns, ['Wealth'])
  if (!column || !rowsOf(inout).some((row) => isUsage(row[column]) || isFinancial(row[column]))) return null
  return (row) => isUsage(row[column])
}

/**
 * « Financier +1 000 € · usage +740 € » : la part de chaque patrimoine dans un montant versé ou retiré, d'après `amounts`
 * ({ financial, usage }, avec leur signe). Une part nulle n'est pas écrite ; '' si les deux le sont ou sans `amounts`.
 */
export function splitText(amounts) {
  return ['financial', 'usage']
    .filter((side) => amounts?.[side])
    .map((side) => t(`flowSplit.${side}Part`, { amount: formatAmountChange(amounts[side]) }))
    .join(' · ')
}
