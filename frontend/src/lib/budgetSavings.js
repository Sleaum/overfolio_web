// Page Budget : ton épargne du mois et les mois de dépenses que couvrent tes liquidités (épargne de précaution).
// Fonctions pures, testables sans navigateur (tests/budgetSavings.test.js).
//
// - revenus du mois : les flux qui partent d'un bloc sans flux entrant (Salary, Dividends…), comme le total du
//   diagramme de flux (lib/charts/budgetFlow.js) ;
// - épargne : les flux vers un bloc qui s'appelle Savings ou Épargne (SAVINGS_NAMES, sans tenir compte des majuscules ni
//   des accents) ; un flux d'un bloc d'épargne vers un autre n'est pas compté deux fois ;
// - taux d'épargne : épargne / revenus ; dépenses du mois : revenus − épargne ;
// - liquidités : les lignes de portfolio de la famille « liquidités » du triangle (familyOf de lib/charts/triangle.js :
//   fiat, cash, livrets, fonds euros…), actifs bruts ;
// - mois couverts : liquidités / dépenses du mois.

import { buildFlow, findColumn, requireColumns, rowsOf, toNumber } from './aggregate.js'
import { amountTable } from './amounts.js'
import { familyOf } from './charts/triangle.js'

/** Noms d'un bloc d'épargne (mots entiers, minuscules sans accents) ; « ออม » en thaï, dans le nom. */
export const SAVINGS_NAMES = ['savings', 'saving', 'epargne']

const plain = (text) =>
  String(text ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

/** Vrai si le bloc du budget est un bloc d'épargne (« Savings », « Épargne », « Épargne de précaution »…). */
export function isSavings(name) {
  const text = plain(name)
  return text.split(/[^a-z0-9]+/).some((word) => SAVINGS_NAMES.includes(word)) || text.includes('ออม')
}

/**
 * Revenus, épargne et dépenses du mois d'après la table `budget` : { income, savings, expenses, rate, savingsFound }.
 * `rate` : null sans revenus ou sans bloc d'épargne. null si la table n'a aucun flux.
 */
export function budgetSavings(budget) {
  const cols = requireColumns(budget, { source: ['Source'], target: ['Destination'], value: ['Value'] })
  const { links } = buildFlow(rowsOf(budget), cols.source, cols.target, cols.value)
  if (!links.length) return null
  const targets = new Set(links.map((link) => link.target))
  const income = links.filter((link) => !targets.has(link.source)).reduce((sum, link) => sum + link.value, 0)
  const toSavings = links.filter((link) => isSavings(link.target) && !isSavings(link.source))
  const savings = toSavings.reduce((sum, link) => sum + link.value, 0)
  const savingsFound = links.some((link) => isSavings(link.target))
  return {
    income,
    savings,
    expenses: income - savings,
    rate: savingsFound && income > 0 ? savings / income : null,
    savingsFound,
  }
}

/** Liquidités de `portfolio` (famille « liquidités » du triangle, actifs bruts) ; null sans colonnes utilisables. */
export function liquidAssets(portfolio) {
  if (!portfolio) return null
  try {
    const cols = requireColumns(portfolio, { asset: ['Asset'], value: ['Assets Master Currency'] })
    const column = (names) => findColumn(portfolio.columns, names)
    const sub = column(['Sub Asset'])
    const account = column(['Account', 'Envelope'])
    const instrument = column(['Instrument'])
    return rowsOf(amountTable(portfolio, 'gross')).reduce((sum, row) => {
      const value = toNumber(row[cols.value])
      if (!(value > 0)) return sum
      const family = familyOf({
        asset: row[cols.asset],
        subAsset: sub ? row[sub] : '',
        account: account ? row[account] : '',
        instrument: instrument ? row[instrument] : '',
      })
      return family === 'cash' ? sum + value : sum
    }, 0)
  } catch {
    return null // portfolio illisible : les mois couverts restent « – »
  }
}

/** Mois de dépenses couverts par les liquidités ; null sans dépenses positives ou sans liquidités connues. */
export function monthsCovered(liquid, expenses) {
  return liquid === null || !(expenses > 0) ? null : liquid / expenses
}
