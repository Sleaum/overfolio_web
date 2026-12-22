// Une ligne de placement d'un relevé à l'autre : « instrument|enveloppe|courtier », puis « |ticker » quand la feuille en
// donne un. Le ticker sépare deux titres de même nom dans la même enveloppe (deux ETF « MSCI World » d'un PEA). Même clé
// que le serveur (line_key de backend/wealth/daily.py), qui range ainsi les prix gardés chaque jour et les variations du
// jour. Fonctions pures, testées dans tests/lineKeys.test.js.

import { findColumn } from './aggregate.js'

const lower = (text) => String(text ?? '').trim().toLowerCase()

/** Ticker sans sa place de cotation : « EPA:CW8 » et « CW8 » sont le même titre. */
export const shortTicker = (ticker) => String(ticker ?? '').split(':').pop().trim()

/** Lecteur de clés d'une table : (ligne) -> clé. */
export function lineKeyReader(columns) {
  const names = ['Instrument', 'Envelope', 'Broker'].map((name) => findColumn(columns, [name]))
  const ticker = findColumn(columns, ['Ticker'])
  return (row) => {
    const base = names.map((column) => (column ? lower(row[column]) : '')).join('|')
    const code = ticker ? lower(shortTicker(row[ticker])) : ''
    return code ? `${base}|${code}` : base
  }
}

function splitKey(key) {
  const parts = key.split('|')
  return { base: parts.slice(0, 3).join('|'), ticker: parts.slice(3).join('|') }
}

/** Clés de `keys` par ligne sans ticker : Map base -> [clés]. */
function byBase(keys) {
  const groups = new Map()
  for (const key of keys) {
    const { base } = splitKey(key)
    groups.set(base, [...(groups.get(base) ?? []), key])
  }
  return groups
}

/**
 * Relie les lignes actuelles `current` à celles d'un autre jour `known` : Map clé actuelle -> clé de ce jour. Même clé,
 * sinon la seule ligne de même instrument, enveloppe et courtier des deux côtés, si l'une des deux n'a pas de ticker
 * (relevé d'avant la colonne Ticker, prix gardés avant que la clé ne le compte). Deux tickers différents sont deux
 * titres : jamais reliés.
 */
export function matchLines(current, known) {
  const knownKeys = new Set(known)
  const [ours, theirs] = [byBase(current), byBase(knownKeys)]
  const matches = new Map()
  for (const key of current) {
    if (knownKeys.has(key)) {
      matches.set(key, key)
      continue
    }
    const { base, ticker } = splitKey(key)
    const others = theirs.get(base) ?? []
    if (ours.get(base).length === 1 && others.length === 1 && (!ticker || !splitKey(others[0]).ticker)) matches.set(key, others[0])
  }
  return matches
}
