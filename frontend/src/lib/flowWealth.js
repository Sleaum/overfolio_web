// Patrimoine de chaque ligne de `inout` : financier ou usage, d'après sa colonne facultative Wealth (« Patrimoine » dans
// la feuille, backend/googlesheet/schema.py). Sert à Performance (lib/returns.js) et au versement de Plan
// (averageContribution de lib/simulation.js). Fonctions pures, testées dans tests/flowWealth.test.js.

import { findColumn, rowsOf } from './aggregate.js'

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
