// Plus-values latentes : ce que vaut chaque ligne de portfolio face à ce que tu y as investi (colonne facultative
// Invested : prix de revient, frais d'achat compris ; backend/googlesheet/schema.py accepte aussi Investi, Cost,
// Prix de revient…). Snapshot en donne le total, Envelopes le détail par enveloppe et par ligne.
// Toujours sur la valeur des actifs (colonne Assets Master Currency), sans les dettes : une plus-value se mesure sur
// ce que tu détiens, pas sur ce que tu dois. Fonctions pures (tests/unrealized.test.js).

import { findColumn, rowsOf, toLabel, toNumber } from './aggregate.js'
import { envelopeLabel } from './charts/envelopes.js'

/** Noms de la colonne de montant investi (les mêmes que schema.py, après lecture par le serveur : « Invested »). */
const INVESTED_NAMES = ['Invested']

const lower = (text) => String(text ?? '').trim().toLowerCase()
const withGain = (item) => ({ ...item, gain: item.value - item.invested, pct: item.invested > 0 ? item.value / item.invested - 1 : null })

/**
 * Plus-values latentes de `portfolio`. Renvoie null sans colonne Invested ni ligne qui en a un, sinon
 * { lines, envelopes, total, coverage } :
 * - lines : [{ name, envelope, asset, invested, value, gain, pct }], lignes identiques (instrument et enveloppe)
 *   additionnées, de la plus grosse plus-value à la plus petite ;
 * - envelopes : [{ name, invested, value, gain, pct, count }] (« Sans enveloppe » : envelope vide), par montant ;
 * - total : { invested, value, gain, pct } des lignes qui ont un montant investi ;
 * - coverage : part de tes actifs (en valeur) dont le montant investi est connu.
 */
export function unrealizedGains(portfolio) {
  if (!portfolio?.columns) return null
  const invested = findColumn(portfolio.columns, INVESTED_NAMES)
  const value = findColumn(portfolio.columns, ['Assets Master Currency'])
  if (!invested || !value) return null
  const instrument = findColumn(portfolio.columns, ['Instrument'])
  const envelope = findColumn(portfolio.columns, ['Envelope'])
  const asset = findColumn(portfolio.columns, ['Asset'])

  const lines = new Map()
  let allAssets = 0
  for (const row of rowsOf(portfolio)) {
    const amount = toNumber(row[value])
    if (!(amount > 0)) continue
    allAssets += amount
    const cost = toNumber(row[invested])
    if (!(cost > 0)) continue
    const place = envelope ? toLabel(row[envelope], '') : ''
    const name = instrument ? toLabel(row[instrument]) : toLabel(asset ? row[asset] : '')
    const key = `${lower(name)}|${lower(place)}`
    const line = lines.get(key) ?? { name, envelope: place, asset: asset ? toLabel(row[asset]) : '', invested: 0, value: 0 }
    line.invested += cost
    line.value += amount
    lines.set(key, line)
  }
  if (!lines.size) return null

  const list = [...lines.values()].map(withGain).sort((a, b) => b.gain - a.gain)
  const groups = new Map()
  for (const line of list) {
    const key = lower(line.envelope)
    const group = groups.get(key) ?? { name: line.envelope ? envelopeLabel(line.envelope) : '', invested: 0, value: 0, count: 0 }
    group.invested += line.invested
    group.value += line.value
    group.count += 1
    groups.set(key, group)
  }
  const total = withGain({
    invested: list.reduce((sum, line) => sum + line.invested, 0),
    value: list.reduce((sum, line) => sum + line.value, 0),
  })
  return {
    lines: list,
    envelopes: [...groups.values()].map(withGain).sort((a, b) => b.value - a.value),
    total,
    coverage: allAssets > 0 ? total.value / allAssets : 0,
  }
}
