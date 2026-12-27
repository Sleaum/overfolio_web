// Hypothèses de marché (Plan > Your plan, components/plan/MarketBox.vue) : le rendement et les frais annuels de chaque
// type d'actif, et de chacun de ses sous-types. Gardées sur ton compte (profil `market`, PUT /api/profile/). Seules les
// valeurs que tu changes sont gardées ; un sous-type sans valeur reprend celle de son type.
// Elles donnent le rendement moyen de ton plan (net de frais, lib/plan.js) et le rendement de chaque actif dans Monte
// Carlo. Forme : { assets: { type: { mu?, fees? } }, subs: { type: { sous-type: { mu?, fees? } } } } (en % par an).
// Fonctions pures, testées dans tests/market.test.js.

import { findColumn, rowsOf, toLabel, toNumber } from './aggregate.js'
import { recordChange } from './planHistory.js'
import { createProfileSetting } from './profileSetting.js'
import { assumptionFor } from './simulation.js'

/** Bornes de chaque valeur, en % par an (les mêmes que côté serveur). */
export const MARKET_LIMITS = { mu: { min: -20, max: 50 }, fees: { min: 0, max: 10 } }
/** Frais annuels proposés pour les actifs qui en ont (actions, crypto, matières premières…). */
export const DEFAULT_FEES = 0.3
const MAX_ENTRIES = 200

export const marketKey = (name) => String(name ?? '').trim().toLowerCase()
const round = (value) => Math.round(value * 1e6) / 1e6

/** Hypothèses proposées pour un type d'actif : { mu, fees } en %. */
export function defaultAssumption(asset) {
  const a = assumptionFor(asset)
  return { mu: round(a.mu * 100), fees: a.fees ? DEFAULT_FEES : 0 }
}

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value)

function cleanEntry(raw) {
  if (!isObject(raw)) return null
  const entry = {}
  for (const [key, value] of Object.entries(raw)) {
    const limit = MARKET_LIMITS[key]
    if (!limit) return null
    if (value === null || value === undefined) continue
    if (typeof value !== 'number' || !Number.isFinite(value) || value < limit.min || value > limit.max) return null
    entry[key] = value
  }
  return entry
}

/** { nom: { mu?, fees? } } sans les entrées vides, ou null si ce n'est pas valable. */
function cleanEntries(raw) {
  if (!isObject(raw) || Object.keys(raw).length > MAX_ENTRIES) return null
  const out = {}
  for (const [name, value] of Object.entries(raw)) {
    const entry = cleanEntry(value)
    if (!entry || !name || name.length > 80) return null
    if (Object.keys(entry).length) out[name] = entry
  }
  return out
}

/** Hypothèses reçues (profil ou saisie) -> hypothèses propres ({} = rien de changé), ou null. */
export function cleanMarket(raw) {
  if (raw === null || raw === undefined) return {}
  if (!isObject(raw) || Object.keys(raw).some((key) => key !== 'assets' && key !== 'subs')) return null
  const market = {}
  const assets = cleanEntries(raw.assets ?? {})
  if (!assets) return null
  if (Object.keys(assets).length) market.assets = assets
  if (raw.subs !== undefined && raw.subs !== null) {
    if (!isObject(raw.subs) || Object.keys(raw.subs).length > MAX_ENTRIES) return null
    const subs = {}
    for (const [name, value] of Object.entries(raw.subs)) {
      const entries = cleanEntries(value)
      if (!entries) return null
      if (Object.keys(entries).length) subs[name] = entries
    }
    if (Object.keys(subs).length) market.subs = subs
  }
  return market
}

export const marketSetting = createProfileSetting({ field: 'market', default: () => ({}), validate: cleanMarket, record: recordChange })

/** Tes hypothèses (réactives) : {} tant que rien n'est changé. */
export const market = marketSetting.value
/** Dernière erreur d'enregistrement (message déjà traduit), sinon ''. */
export const marketError = marketSetting.error

/** `saved` avec `field` ('mu' ou 'fees') du type `asset` (ou de son sous-type `sub`) à `value` (null : valeur proposée). */
export function withAssumption(saved, asset, sub, field, value) {
  const next = { assets: { ...(saved.assets ?? {}) }, subs: { ...(saved.subs ?? {}) } }
  const list = sub === null ? next.assets : (next.subs[asset] = { ...(next.subs[asset] ?? {}) })
  const name = sub === null ? asset : sub
  list[name] = { ...(list[name] ?? {}), [field]: value }
  if (value === null) delete list[name][field]
  return next
}

export const setAssumption = (asset, sub, field, value) => marketSetting.set(withAssumption(market.value, asset, sub, field, value))

/** Montants positifs de la table portfolio par type et sous-type : { type: { label, amount, subs: { sous-type: { label, amount } } } }. */
function holdings(portfolio) {
  const out = {}
  if (!portfolio) return out
  const asset = findColumn(portfolio.columns, ['Asset'])
  const value = findColumn(portfolio.columns, ['Assets Master Currency'])
  if (!asset || !value) return out
  const sub = findColumn(portfolio.columns, ['Sub Asset'])
  for (const row of rowsOf(portfolio)) {
    const amount = toNumber(row[value])
    const label = toLabel(row[asset], '')
    if (!(amount > 0) || !label) continue
    const held = (out[marketKey(label)] ??= { label, amount: 0, subs: {} })
    held.amount += amount
    const subLabel = sub ? toLabel(row[sub], '') : ''
    const part = (held.subs[marketKey(subLabel)] ??= { label: subLabel, amount: 0 })
    part.amount += amount
  }
  return out
}

/**
 * Lignes des hypothèses : un type par ligne, avec ses sous-types, le plus gros d'abord, puis les types de `extra` (ta
 * cible) que tu ne détiens pas. `mu`, `fees` : ce qui est saisi (ou proposé) pour la ligne ; `net` : rendement net de
 * frais utilisé, moyenne des sous-types selon leurs montants (`effective` : { mu, fees } de cette moyenne).
 * `portfolio` : ton patrimoine financier (lib/usageWealth.js, withoutUsage).
 */
export function marketRows(portfolio, saved = {}, extra = []) {
  const held = holdings(portfolio)
  const keys = Object.keys(held).sort((a, b) => held[b].amount - held[a].amount)
  for (const name of extra) if (!keys.includes(marketKey(name))) keys.push(marketKey(name))
  return keys.map((key) => {
    const own = saved.assets?.[key] ?? {}
    const base = { ...defaultAssumption(key), ...own }
    const subs = Object.entries(held[key]?.subs ?? {})
      .filter(([name]) => name)
      .sort((a, b) => b[1].amount - a[1].amount)
      .map(([name, part]) => {
        const mine = saved.subs?.[key]?.[name] ?? {}
        const values = { ...base, ...mine }
        return { key: name, label: part.label, amount: part.amount, ...values, net: round(values.mu - values.fees), custom: Object.keys(mine) }
      })
    // Les montants sans sous-type gardent les valeurs du type
    const amount = held[key]?.amount ?? 0
    const rest = amount - subs.reduce((sum, row) => sum + row.amount, 0)
    const weighted = (field) => (amount > 0 ? round((subs.reduce((sum, row) => sum + row[field] * row.amount, 0) + base[field] * rest) / amount) : base[field])
    const effective = { mu: weighted('mu'), fees: weighted('fees') }
    return { key, label: held[key]?.label ?? key, amount, ...base, effective, net: round(effective.mu - effective.fees), custom: Object.keys(own), subs }
  })
}

/**
 * Rendement moyen net de frais (% par an) : pondéré par les parts de ta cible si elle fait 100 % (`shares` :
 * { type: % }), sinon par tes montants d'aujourd'hui ; null sans l'un ni l'autre.
 */
export function averageNet(rows, shares = null) {
  const byKey = Object.fromEntries(rows.map((row) => [row.key, row]))
  const list = Object.entries(shares ?? {}).filter(([, share]) => share > 0)
  const complete = Math.abs(list.reduce((sum, [, share]) => sum + share, 0) - 100) < 0.01
  const weights = complete ? list : rows.map((row) => [row.key, row.amount])
  let total = 0
  let sum = 0
  for (const [key, weight] of weights) {
    const net = byKey[key]?.net ?? (() => { const d = defaultAssumption(key); return d.mu - d.fees })()
    sum += net * weight
    total += weight
  }
  return total > 0 ? Math.round((sum / total) * 100) / 100 : null
}
