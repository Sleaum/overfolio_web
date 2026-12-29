// Explore > Allocation (/explore/classic et /explore/compare) : portefeuilles modèles (lazy portfolios), leurs répartitions, et ta proximité avec chacun.
// Fonctions pures, sauf les couleurs (lues dans les choix de couleurs des types d'actifs, réactifs : à lire dans un computed).
//
// Couleurs : chaque classe d'actifs prend la couleur d'un type d'actif du site (« Couleurs des actifs », sous le menu de GoogleSheet),
// en nuances plus foncées ou plus claires pour les sous-classes :
//   actions = public equity · obligations et liquidités = fiat · or et matières premières = commodity ·
//   immobilier = real estate · suivi de tendance et volatilité longue = managed futures · bitcoin = crypto.

import { t } from '../i18n/index.js'
import { findColumn, rowsOf, splitBy } from './aggregate.js'
import { amountTable } from './amounts.js'
import { ASSET_ORDER, CONTEXT, assignAssetColors, shade } from './palette.js'

/** Familles comparées entre ton portefeuille et les modèles, dans l'ordre d'affichage. */
export const FAMILIES = ['equity', 'defensive', 'real', 'realEstate', 'alternative', 'crypto', 'other']

/** Type d'actif du site qui donne sa couleur à chaque famille (« other » : gris des séries de contexte). */
const FAMILY_TYPE = {
  equity: 'public equity',
  defensive: 'fiat',
  real: 'commodity',
  realEstate: 'real estate',
  alternative: 'managed futures',
  crypto: 'crypto',
}

/** Classes d'actifs des modèles : famille et nuance de la couleur du type (négatif = plus foncé, positif = plus clair). */
export const CLASSES = {
  equity: { family: 'equity', shade: 0 },
  equityValue: { family: 'equity', shade: -0.25 },
  smallValue: { family: 'equity', shade: -0.5 },
  privateEquity: { family: 'equity', shade: -0.7 },
  equityIntl: { family: 'equity', shade: 0.4 },
  emerging: { family: 'equity', shade: 0.65 },
  bondsLong: { family: 'defensive', shade: -0.5 },
  bondsMid: { family: 'defensive', shade: -0.25 },
  cash: { family: 'defensive', shade: 0 },
  bondsIndexed: { family: 'defensive', shade: 0.45 },
  gold: { family: 'real', shade: -0.2 },
  commodities: { family: 'real', shade: 0.4 },
  realEstate: { family: 'realEstate', shade: 0 },
  trend: { family: 'alternative', shade: 0 },
  longVol: { family: 'alternative', shade: 0.45 },
  crypto: { family: 'crypto', shade: 0 },
}

/**
 * Brique du tableau « Les répliquer en France » (modelsPage.france.bricks) qui dit où loger une classe :
 * la classe elle-même, sinon la brique la plus proche (value et petites cap. comme la small cap value, internationales
 * et émergents comme les actions du PEA).
 */
const BRICK = { equityValue: 'smallValue', equityIntl: 'equity', emerging: 'equity' }

/** Briques du tableau « Les répliquer en France », dans l'ordre. */
export const BRICKS = ['equity', 'smallValue', 'privateEquity', 'bondsLong', 'bondsMid', 'cash', 'gold', 'commodities', 'trend', 'longVol', 'realEstate', 'bondsIndexed', 'crypto']
export const brickOf = (cls) => BRICK[cls] ?? cls

/** Ordre de la légende : classes regroupées par famille. */
export const LEGEND = [
  { family: 'equity', classes: ['equity', 'equityValue', 'smallValue', 'privateEquity', 'equityIntl', 'emerging'] },
  { family: 'defensive', classes: ['bondsLong', 'bondsMid', 'bondsIndexed', 'cash'] },
  { family: 'real', classes: ['gold', 'commodities', 'realEstate', 'trend', 'longVol', 'crypto'] },
]

/** Familles des filtres de la page (colonnes à droite du tableau). */
export const STYLES = ['seasons', 'balanced', 'index', 'active']

const wiki = (en, fr) => ({ en: `https://en.wikipedia.org/wiki/${en}`, fr: fr ? `https://fr.wikipedia.org/wiki/${fr}` : null })

/**
 * Les portefeuilles modèles. `key` sert aux textes traduits (modelsPage.models.<key>.goal / detail / note).
 * `allocation` : [classe, pourcentage, libellé particulier (modelsPage.slices.<clé>) facultatif].
 * Les noms des portefeuilles et des personnes ne se traduisent pas. Liens Wikipédia : français s'il existe, sinon anglais.
 */
export const MODELS = [
  {
    key: 'allWeather',
    name: 'All Weather',
    group: 'seasons',
    styles: ['seasons', 'index'],
    people: [
      { name: 'Ray Dalio', url: wiki('Ray_Dalio', 'Ray_Dalio') },
      { name: 'Tony Robbins', url: wiki('Tony_Robbins', 'Tony_Robbins') },
    ],
    allocation: [['equity', 30], ['bondsLong', 40], ['bondsMid', 15], ['gold', 7.5], ['commodities', 7.5]],
  },
  {
    key: 'permanent',
    name: 'Permanent Portfolio',
    group: 'seasons',
    styles: ['seasons', 'index'],
    people: [{ name: 'Harry Browne', url: wiki('Harry_Browne') }],
    allocation: [['equity', 25], ['bondsLong', 25], ['cash', 25], ['gold', 25]],
  },
  {
    key: 'goldenButterfly',
    name: 'Golden Butterfly',
    group: 'seasons',
    styles: ['seasons', 'index'],
    people: [{ name: 'Tyler', url: { en: 'https://portfoliocharts.com/', fr: null } }],
    allocation: [['equity', 20], ['smallValue', 20], ['bondsLong', 20], ['cash', 20, 'shortBonds'], ['gold', 20]],
  },
  {
    key: 'dragon',
    name: 'Dragon Portfolio',
    group: 'seasons',
    styles: ['seasons', 'active'],
    people: [{ name: 'Christopher Cole' }],
    allocation: [['equity', 24], ['bondsMid', 18, 'bonds'], ['gold', 19], ['trend', 18], ['longVol', 21]],
  },
  {
    key: 'sixtyForty',
    name: '60/40',
    group: 'classic',
    styles: ['balanced', 'index'],
    people: [],
    allocation: [['equity', 60], ['bondsMid', 40, 'bonds']],
  },
  {
    key: 'threeFund',
    name: 'Three-Fund',
    group: 'classic',
    styles: ['balanced', 'index'],
    people: [{ name: 'Taylor Larimore' }, { name: 'John Bogle', url: wiki('John_C._Bogle', 'John_C._Bogle') }],
    allocation: [['equity', 64, 'usEquity'], ['equityIntl', 16], ['bondsMid', 20, 'bonds']],
  },
  {
    key: 'buffett',
    name: 'Buffett 90/10',
    group: 'classic',
    styles: ['index'],
    people: [{ name: 'Warren Buffett', url: wiki('Warren_Buffett', 'Warren_Buffett') }],
    allocation: [['equity', 90, 'sp500'], ['cash', 10, 'shortBonds']],
  },
  {
    key: 'swensen',
    name: 'Swensen',
    group: 'classic',
    styles: ['balanced', 'index'],
    people: [{ name: 'David Swensen', url: wiki('David_Swensen') }],
    allocation: [
      ['equity', 30, 'usEquity'],
      ['equityIntl', 15, 'developed'],
      ['emerging', 5],
      ['realEstate', 20],
      ['bondsMid', 15, 'treasuries'],
      ['bondsIndexed', 15],
    ],
  },
  {
    key: 'coffeehouse',
    name: 'Coffeehouse',
    group: 'classic',
    styles: ['balanced', 'index'],
    people: [{ name: 'Bill Schultheis' }],
    allocation: [
      ['equity', 10, 'largeCap'],
      ['equityValue', 10, 'largeValue'],
      ['equityValue', 10, 'smallCap'],
      ['smallValue', 10],
      ['equityIntl', 10],
      ['realEstate', 10],
      ['bondsMid', 40, 'bonds'],
    ],
  },
  {
    key: 'ivy',
    name: 'Ivy Portfolio',
    group: 'classic',
    styles: ['index'],
    people: [{ name: 'Mebane Faber' }],
    allocation: [['equity', 20, 'usEquity'], ['equityIntl', 20], ['bondsMid', 20], ['commodities', 20], ['realEstate', 20]],
  },
  {
    key: 'larry',
    name: 'Larry Portfolio',
    group: 'classic',
    styles: ['balanced', 'index'],
    people: [{ name: 'Larry Swedroe' }],
    allocation: [['smallValue', 15, 'usSmallValue'], ['smallValue', 7.5, 'intlSmallValue'], ['emerging', 7.5, 'emergingValue'], ['bondsMid', 70, 'treasuries']],
  },
  // Prix Nobel d'économie
  {
    key: 'markowitz',
    name: 'Markowitz 50/50',
    group: 'nobel',
    styles: ['balanced', 'index'],
    people: [{ name: 'Harry Markowitz', url: wiki('Harry_Markowitz', 'Harry_Markowitz') }],
    allocation: [['equity', 50], ['bondsMid', 50, 'bonds']],
  },
  {
    // Portefeuille de marché de Sharpe (CAPM) : poids de Doeswijk, Lam et Swinkels, mise à jour de fin 2023
    key: 'marketPortfolio',
    name: 'Global Market Portfolio',
    group: 'nobel',
    styles: ['index'],
    people: [{ name: 'William F. Sharpe', url: wiki('William_F._Sharpe') }],
    allocation: [
      ['equity', 43, 'globalEquity'],
      ['privateEquity', 7.8],
      ['bondsMid', 27.8, 'treasuries'],
      ['bondsMid', 15.8, 'credit'],
      ['bondsIndexed', 1.6],
      ['realEstate', 4, 'realEstateAll'],
    ],
  },
  // Avec du bitcoin
  {
    key: 'sixtyFortyBitcoin',
    name: '60/40 + Bitcoin',
    group: 'bitcoin',
    styles: ['balanced', 'index'],
    people: [],
    allocation: [['equity', 59], ['bondsMid', 39, 'bonds'], ['crypto', 2, 'bitcoin']],
  },
  {
    key: 'allWeatherBitcoin',
    name: 'All Weather + Bitcoin',
    group: 'bitcoin',
    styles: ['seasons', 'index'],
    people: [{ name: 'Ray Dalio', url: wiki('Ray_Dalio', 'Ray_Dalio') }],
    allocation: [['equity', 30], ['bondsLong', 40], ['bondsMid', 15], ['gold', 5.5], ['crypto', 2, 'bitcoin'], ['commodities', 7.5]],
  },
  // Family offices et fonds souverains
  {
    // Moyenne du UBS Global Family Office Report 2025 (répartition de 2024)
    key: 'familyOffice',
    name: 'Family Office',
    group: 'institutions',
    styles: ['balanced', 'active'],
    people: [],
    allocation: [
      ['equity', 26, 'developed'],
      ['emerging', 4],
      ['privateEquity', 21],
      ['bondsMid', 18, 'bonds'],
      ['bondsMid', 4, 'privateDebt'],
      ['cash', 8],
      ['realEstate', 11, 'realEstateAll'],
      ['realEstate', 1, 'infrastructure'],
      ['trend', 4, 'hedgeFunds'],
      ['gold', 2],
      ['commodities', 1, 'art'],
    ],
  },
  {
    // Indice de référence stratégique du mandat (70 % actions, 30 % obligations)
    key: 'norway',
    name: 'Norway GPFG',
    group: 'institutions',
    styles: ['balanced', 'index'],
    people: [],
    allocation: [['equity', 70, 'globalEquity'], ['bondsMid', 30, 'bonds']],
  },
]

/** Groupes de la page, dans l'ordre. */
export const GROUPS = ['seasons', 'classic', 'nobel', 'bitcoin', 'institutions']

/** Lien d'une personne dans la langue du site : page française si elle existe, sinon anglaise ; null sans page. */
export function personUrl(person, locale) {
  if (!person.url) return null
  return (locale === 'fr' && person.url.fr) || person.url.en
}

/**
 * Couleurs des familles et des classes, d'après les couleurs choisies pour les types d'actifs.
 * Réactif (assetColorChoices) : à appeler dans un computed.
 */
export function modelColors() {
  const { colors } = assignAssetColors(ASSET_ORDER)
  const family = Object.fromEntries(
    FAMILIES.map((key) => [key, FAMILY_TYPE[key] ? colors.get(FAMILY_TYPE[key])?.color ?? CONTEXT : CONTEXT]),
  )
  const classes = Object.fromEntries(Object.entries(CLASSES).map(([key, c]) => [key, shade(family[c.family], c.shade)]))
  return { family, classes }
}

/** Répartition d'un modèle par famille : { equity: 0.3, defensive: 0.55, … } (fractions). */
export function familyShares(model) {
  const shares = Object.fromEntries(FAMILIES.map((key) => [key, 0]))
  for (const [cls, value] of model.allocation) shares[CLASSES[cls].family] += value / 100
  return shares
}

/** Famille d'un type d'actif du site (public equity, fiat…) ; une valeur inconnue va dans « other ». */
export function familyOfType(name) {
  const key = String(name ?? '').trim().toLowerCase()
  if (key === 'public equity' || key === 'equity' || key === 'stock' || key === 'action' || key === 'actions') return 'equity'
  if (key === 'fiat' || key === 'cash' || /bond|oblig/.test(key)) return 'defensive'
  if (key === 'commodity' || key === 'gold' || key === 'or') return 'real'
  if (key === 'real estate' || key === 'immobilier') return 'realEstate'
  if (key === 'managed futures') return 'alternative'
  if (key === 'private equity') return 'equity'
  if (key === 'crypto' || key === 'bitcoin' || key === 'btc') return 'crypto'
  return 'other'
}

/**
 * Ton patrimoine (table portfolio) : { types: [{ name, value }], total, shares: { famille: fraction } },
 * ou null si la table n'a pas les colonnes Asset et Assets Master Currency, ou rien de positif.
 * `mode` : 'gross' (actifs seuls) ou 'net' (chaque dette retirée de son type ; un type négatif est écarté et relevé
 * par noteDropped, à lire avec collectDropped de lib/aggregate.js), comme le bouton Brut / Net de Charts.
 */
export function userAllocation(portfolio, mode = 'gross') {
  if (!portfolio) return null
  const asset = findColumn(portfolio.columns, ['Asset'])
  const value = findColumn(portfolio.columns, ['Assets Master Currency'])
  if (!asset || !value) return null
  const { entries, total } = splitBy(rowsOf(amountTable(portfolio, mode)), asset, value)
  if (!entries.length || !(total > 0)) return null
  const shares = Object.fromEntries(FAMILIES.map((key) => [key, 0]))
  for (const entry of entries) shares[familyOfType(entry.name)] += entry.value / total
  return { types: entries, total, shares }
}

/**
 * Écart entre deux répartitions par famille, en points de pourcentage : la part qu'il faudrait déplacer
 * pour passer de l'une à l'autre (0 = identiques, 100 = rien en commun).
 */
export function gap(a, b) {
  return (FAMILIES.reduce((sum, key) => sum + Math.abs((a[key] ?? 0) - (b[key] ?? 0)), 0) / 2) * 100
}

/** Deux répartitions famille par famille : [{ key, yours, theirs }] ; une famille absente des deux est omise. */
export function familyRows(shares, model) {
  const theirs = familyShares(model)
  return FAMILIES.map((key) => ({ key, yours: shares[key] ?? 0, theirs: theirs[key] })).filter((row) => row.yours > 0.0005 || row.theirs > 0)
}

/** Parts d'un modèle pour son camembert : [{ label, value, color }] ; `classes` : couleurs de modelColors. */
export const modelSlices = (model, classes) =>
  model.allocation.map(([cls, value, label]) => ({ label: t(label ? `modelsPage.slices.${label}` : `modelsPage.classes.${cls}`), value, color: classes[cls] }))

/** Modèles du plus proche au plus éloigné de `shares` : [{ model, gap }]. */
export function closestModels(shares) {
  return MODELS.map((model) => ({ model, gap: gap(shares, familyShares(model)) })).sort((x, y) => x.gap - y.gap)
}
