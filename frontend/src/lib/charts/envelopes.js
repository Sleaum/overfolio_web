// Page « Enveloppes » (/charts/envelopes) : tes enveloppes de placement (CTO, PEA, PER, PEE…), comme la page
// « Portfolio Stocks Enveloppe » de l'ancien rapport Data Studio.
// Une enveloppe de placement est une enveloppe qui contient au moins une ligne d'actions, d'ETF ou de fonds : les comptes
// qui ne détiennent que des liquidités, de l'immobilier ou un véhicule n'y figurent pas.
// Quatre graphiques : anneau enveloppe → instrument, évolution de chaque enveloppe, répartition par sous-type, par zone.

import { DataError, columnNames, findColumn, latestDate, noteDropped, requireColumns, rowsOf, toLabel, toNumber } from '../aggregate.js'
import { capitalize, formatAmount, formatDateLong, formatMonthKey, percent } from '../format.js'
import { BLUES, CONTEXT, blues } from '../palette.js'
import { tint } from '../strategy.js'
import { areaLabel, exposuresOf, fundMatcher } from '../funds.js'
import { ensureFunds } from '../knownFunds.js'
import { stackedOption } from './stackedBars.js'
import { dataSubtitle } from './common.js'
import { assetsLinesOption } from './flowAssets.js'
import { monthEnds, monthsSubtitle, skippedNote, monthlyRows } from './flowData.js'
import { sunburstOption, withLabels } from './sunburst.js'
import { t, tList } from '../../i18n/index.js'

const ENVELOPE_NAMES = ['Envelope']
const ASSET_NAMES = ['Asset']
const VALUE_NAMES = ['Assets Master Currency']
// Types d'actifs « de placement » : une enveloppe qui en contient au moins un est retenue
const INVESTED = new Set(['public equity', 'equity', 'equities', 'stock', 'stocks', 'etf', 'fund', 'funds', 'managed futures'])
// Anneau extérieur : chaque instrument d'au moins 1 % de son enveloppe a sa part (20 au plus), le reste va dans « Autres »
const MIN_CHILD_SHARE = 0.01
const MAX_CHILDREN = 20

const lower = (text) => String(text ?? '').trim().toLowerCase()

/** « cto » -> « CTO », « etf » -> « ETF », « assurance vie » -> « Assurance vie » : les sigles courts en capitales. */
export const envelopeLabel = (name) => (String(name).trim().length <= 4 ? String(name).trim().toUpperCase() : capitalize(name))

/**
 * Colonnes communes ; Asset est facultative (sans elle, toutes les enveloppes sont retenues).
 * @template {string} K
 * @param {import('../types.js').Table} table
 * @param {Record<K, string[]>} [extra] autres colonnes obligatoires
 * @returns {Record<'envelope' | 'value' | K, string> & { asset: string | null }}
 */
function columnsOf(table, extra = /** @type {Record<K, string[]>} */ ({})) {
  const cols = requireColumns(table, { envelope: ENVELOPE_NAMES, value: VALUE_NAMES, ...extra })
  return { ...cols, asset: findColumn(table.columns, ASSET_NAMES) }
}

/** Noms (en minuscules) des enveloppes de placement présentes dans `rows`. */
export function investedEnvelopes(rows, envelopeColumn, assetColumn) {
  const names = new Set()
  for (const row of rows) {
    const envelope = lower(row[envelopeColumn])
    if (!envelope) continue
    if (!assetColumn || INVESTED.has(lower(row[assetColumn]))) names.add(envelope)
  }
  return names
}

/**
 * Toutes les lignes de `portfolio` (ta photo actuelle) et sa date la plus récente, pour le sous-titre.
 * On ne filtre pas sur cette date : selon la place de cotation, les lignes d'un même relevé peuvent porter des dates
 * différentes (titres européens datés de la veille des titres américains, par exemple). Comme Portfolio Snapshot.
 */
function currentRows(table) {
  const rows = rowsOf(table)
  const dateColumn = findColumn(table.columns, ['Date'])
  return { rows, date: dateColumn ? latestDate(rows, dateColumn) : '' }
}

/**
 * Montants des enveloppes de placement, détaillés par une colonne (ou par `labelOf(row)`) :
 * [{ name, total, parts: Map(libellé -> montant) }]. Chaque part est additionnée (dettes comprises en montants nets),
 * puis seules les parts positives sont gardées ; une part négative est relevée (noteDropped).
 */
export function envelopeBreakdown(rows, cols, detailColumn, labelOf = null) {
  const keep = investedEnvelopes(rows, cols.envelope, cols.asset)
  const groups = new Map()
  for (const row of rows) {
    const key = lower(row[cols.envelope])
    const value = toNumber(row[cols.value])
    if (!keep.has(key) || !value) continue
    const group = groups.get(key) ?? { name: envelopeLabel(row[cols.envelope]), total: 0, parts: new Map() }
    // labelOf peut répartir une ligne sur plusieurs parts : [[nom, poids]] (un ETF selon la composition de son indice)
    const part = labelOf ? labelOf(row) : detailColumn ? toLabel(row[detailColumn]) : t('chart.total')
    for (const [name, weight] of Array.isArray(part) ? part : [[part, 1]]) {
      group.parts.set(name, (group.parts.get(name) ?? 0) + value * weight)
    }
    groups.set(key, group)
  }
  for (const group of groups.values()) {
    for (const [part, value] of group.parts) {
      if (value > 0) continue
      if (value < 0) noteDropped(`${group.name} · ${part}`)
      group.parts.delete(part)
    }
    group.total = [...group.parts.values()].reduce((sum, value) => sum + value, 0)
  }
  return [...groups.values()].filter((group) => group.total > 0).sort((a, b) => b.total - a.total)
}

const noEnvelope = (table) => ({
  empty: t('charts.envelopes.none', { table: table?.name ?? '' }),
})

/* ---------- 1. Anneau enveloppe → instrument ---------- */

/** « DE:UETW » -> « UETW » ; vide si la ligne n'a pas de ticker. */
const shortTicker = (value) => String(value ?? '').trim().split(':').pop().toUpperCase()

/** Nom affiché d'un instrument : « MSCI world · UETW » (le ticker distingue deux « msci world » d'enveloppes différentes). */
function instrumentLabel(row, cols) {
  const name = envelopeLabel(toLabel(row[cols.instrument]))
  const ticker = cols.ticker ? shortTicker(row[cols.ticker]) : ''
  if (!ticker) return name
  return ticker === name.toUpperCase() ? ticker : `${name} · ${ticker}`
}

export const envelopeInstruments = {
  slug: 'envelope-instruments',
  amounts: true, // suit le bouton Brut / Net (lib/amounts.js)
  get title() {
    return t('charts.envelopeInstruments.title')
  },
  get summary() {
    return t('charts.envelopeInstruments.summary')
  },
  table: 'portfolio',
  get explain() {
    return tList('charts.envelopeInstruments.explain')
  },
  get source() {
    return t('charts.envelopeInstruments.source')
  },

  build(table) {
    const cols = { ...columnsOf(table, { instrument: ['Instrument'] }), ticker: findColumn(table.columns, ['Ticker']) }
    const { rows, date } = currentRows(table)
    const groups = envelopeBreakdown(rows, cols, cols.instrument, (row) => instrumentLabel(row, cols))
    if (!groups.length) return noEnvelope(table)

    const total = groups.reduce((sum, group) => sum + group.total, 0)
    const sortedParts = groups.map((group) => [...group.parts.entries()].sort((a, b) => b[1] - a[1]))
    const shades = blues(groups.length)
    const categories = groups.map((group, g) => {
      const color = g < BLUES.length ? shades[g] : CONTEXT
      const parts = sortedParts[g]
      const big = parts.filter(([, value]) => value >= MIN_CHILD_SHARE * group.total)
      const shown = big.slice(0, MAX_CHILDREN)
      const rest = parts.filter((part) => !shown.includes(part))
      if (rest.length) shown.push([t('data.othersCount', { count: rest.length }), rest.reduce((sum, [, value]) => sum + value, 0)])
      return {
        name: group.name,
        value: group.total,
        share: group.total / total,
        color,
        children: shown.map(([name, value], c) => ({
          name,
          value,
          share: value / group.total,
          color: tint(color, 0.15 + (0.55 * c) / Math.max(shown.length, 1)),
        })),
      }
    })

    return {
      subtitle: date ? t('subtitle.recordOf', { date: formatDateLong(date) }) : dataSubtitle(table),
      summary: t('charts.envelopes.ringA11y', {
        envelopes: t('charts.envelopes.count', { count: groups.length }, groups.length),
        total: formatAmount(total),
        shares: groups.map((group) => `${group.name} ${percent(group.total / total)}`).join(', '),
      }),
      option: withLabels(sunburstOption(categories, total), total),
      height: 520,
      table: {
        columns: [t('charts.envelopes.envelope'), t('charts.envelopes.instrument'), t('chart.amount'), t('charts.envelopes.shareOfEnvelope')],
        numeric: [false, false, true, true],
        // Le tableau liste tous les instruments, y compris ceux regroupés en « Autres » dans l'anneau
        rows: groups.flatMap((group, g) => [
          [group.name, t('chart.total'), formatAmount(group.total), percent(1)],
          ...sortedParts[g].map(([name, value]) => ['', name, formatAmount(value), percent(value / group.total)]),
        ]),
      },
      note: t('charts.envelopes.total', { total: formatAmount(total) }),
    }
  },
}

/* ---------- 2. Évolution de chaque enveloppe ---------- */

/**
 * Montant de chaque enveloppe de placement à chaque fin de mois de `table` (history, mois prochain compris) :
 * { months, shownMonths, series, values, totals }, ou { empty } s'il n'y en a pas. Évolution de chaque enveloppe et
 * chiffres clés d'Envelopes (envelopeFigures).
 */
export function envelopeMonthly(table) {
  const cols = columnsOf(table, { date: ['Date'] })
  const rows = monthlyRows(rowsOf(table), cols.date)
  const months = monthEnds(rows, cols.date)
  if (!months.length) return { empty: t('charts.envelopes.noRecord') }

  const lastRows = rows.filter((row) => row[cols.date] === months[months.length - 1].iso)
  const keep = investedEnvelopes(lastRows.length ? lastRows : rows, cols.envelope, cols.asset)
  if (!keep.size) return noEnvelope(table)

  // Montant de chaque enveloppe à chaque date de relevé
  const byDate = new Map()
  const labels = new Map()
  for (const row of rows) {
    const key = lower(row[cols.envelope])
    const value = toNumber(row[cols.value])
    if (!keep.has(key) || !value) continue
    const iso = row[cols.date]
    if (!iso) continue
    if (!labels.has(key)) labels.set(key, envelopeLabel(row[cols.envelope]))
    const day = byDate.get(iso) ?? new Map()
    day.set(key, (day.get(key) ?? 0) + value)
    byDate.set(iso, day)
  }
  // Total négatif d'une enveloppe à une date (montants nets) : écarté et relevé
  for (const day of byDate.values()) {
    for (const [key, value] of day) {
      if (value > 0) continue
      if (value < 0) noteDropped(labels.get(key))
      day.delete(key)
    }
  }

  const last = byDate.get(months[months.length - 1].iso) ?? new Map()
  const keys = [...labels.keys()].sort((a, b) => (last.get(b) ?? 0) - (last.get(a) ?? 0))
  const shades = blues(keys.length)
  const series = keys.map((key, s) => ({ label: labels.get(key), color: s < BLUES.length ? shades[s] : CONTEXT, slot: s, members: [key] }))
  const shownMonths = months.filter((month) => keys.some((key) => (byDate.get(month.iso)?.get(key) ?? 0) > 0))
  const values = series.map((serie) => shownMonths.map((month) => byDate.get(month.iso)?.get(serie.members[0]) ?? 0))
  const totals = shownMonths.map((_, m) => values.reduce((sum, row) => sum + row[m], 0))
  if (!shownMonths.length) return noEnvelope(table)
  return { months, shownMonths, series, values, totals }
}

/* ---------- Chiffres clés de la page ---------- */

/**
 * Chiffres clés d'Envelopes (components/KeyFigures.vue), sur les mêmes montants que les graphiques (brut ou net) :
 * `portfolio` et `history` déjà passés par amountTable. Renvoie null sans enveloppe de placement, sinon
 * { total, share (du patrimoine), count, names, biggest: { name, total, share }, year: { change, pct, fromIso } | null } ;
 * `year` : l'écart du total des enveloppes sur 12 mois, versements compris (dernier relevé, 12 mois avant).
 */
export function envelopeFigures(portfolio, history = null) {
  if (!portfolio?.rows) return null
  const cols = columnsOf(portfolio)
  const groups = envelopeBreakdown(rowsOf(portfolio), cols, null)
  if (!groups.length) return null
  const total = groups.reduce((sum, group) => sum + group.total, 0)
  const all = splitTotal(portfolio, cols)
  let year = null
  if (history?.rows) {
    try {
      const monthly = envelopeMonthly(history)
      if (!monthly.empty) {
        const { shownMonths, totals } = monthly
        const last = shownMonths.length - 1
        const target = shownMonths[last].iso.replace(/^(\d{4})/, (y) => String(Number(y) - 1))
        const start = [...shownMonths.keys()].filter((m) => shownMonths[m].iso <= target).pop()
        if (start !== undefined && totals[start] > 0) {
          year = { change: totals[last] - totals[start], pct: totals[last] / totals[start] - 1, fromIso: shownMonths[start].iso }
        }
      }
    } catch {
      year = null // colonnes manquantes : le graphique d'évolution dit déjà ce qui ne va pas
    }
  }
  return {
    total,
    share: all > 0 ? total / all : null,
    count: groups.length,
    names: groups.map((group) => group.name),
    biggest: { name: groups[0].name, total: groups[0].total, share: groups[0].total / total },
    year,
  }
}

/** Total positif de `table` (tous les types), base de la part des enveloppes dans le patrimoine. */
function splitTotal(table, cols) {
  const byAsset = new Map()
  for (const row of rowsOf(table)) {
    const key = cols.asset ? lower(row[cols.asset]) : ''
    byAsset.set(key, (byAsset.get(key) ?? 0) + toNumber(row[cols.value]))
  }
  return [...byAsset.values()].filter((value) => value > 0).reduce((sum, value) => sum + value, 0)
}

export const envelopeHistory = {
  slug: 'envelope-history',
  amounts: true, // suit le bouton Brut / Net (lib/amounts.js)
  get title() {
    return t('charts.envelopeHistory.title')
  },
  get summary() {
    return t('charts.envelopeHistory.summary')
  },
  table: 'history',
  projection: true, // + le mois prochain, tiré de portfolio (wealth/projection.py)
  get explain() {
    return tList('charts.envelopeHistory.explain')
  },
  get source() {
    return t('charts.envelopeHistory.source')
  },

  build(table) {
    const monthly = envelopeMonthly(table)
    if (monthly.empty) return monthly
    const { months, shownMonths, series, values, totals } = monthly
    const model = { months: shownMonths, series, values, totals }
    return {
      subtitle: monthsSubtitle(shownMonths, table),
      summary: t('charts.envelopes.historyA11y', {
        envelopes: t('charts.envelopes.count', { count: series.length }, series.length),
        months: t('charts.envelopes.months', { count: shownMonths.length }, shownMonths.length),
        last: series.map((serie, s) => `${serie.label} ${formatAmount(values[s][shownMonths.length - 1])}`).join(', '),
      }),
      option: assetsLinesOption(model),
      height: 400,
      table: {
        columns: [t('chart.month'), ...series.map((serie) => serie.label), t('chart.total')],
        numeric: [false, ...series.map(() => true), true],
        rows: [...shownMonths.keys()]
          .reverse()
          .map((m) => [formatMonthKey(shownMonths[m].key), ...values.map((row) => formatAmount(row[m])), formatAmount(totals[m])]),
      },
      note: skippedNote(months.skipped),
    }
  },
}

/* ---------- 3 et 4. Répartition de chaque enveloppe (par sous-type, par zone) ---------- */

/**
 * Zone d'une ligne de portfolio pour « Zones géographiques par enveloppe », comme Strategy : un ETF dont l'indice est
 * connu (lib/funds.js : colonne Index, sinon son nom ou son ticker) est réparti selon la composition de l'indice, en
 * poids qui font 1 ; sinon la colonne Area. Les pays reconnus prennent leur nom dans la langue active (areaLabel), pour
 * que « usa » et « United States » se regroupent. Renvoie (row) => nom ou [[nom, poids]].
 */
export function areaOf(table, areaColumn, funds) {
  const match = fundMatcher(funds)
  const column = (names) => findColumn(table.columns, names)
  const index = column(['Index'])
  const instrument = column(['Instrument'])
  const name = column(['Name'])
  const ticker = column(['Ticker'])
  const text = (row, col) => (col ? toLabel(row[col], '') : '')
  return (row) => {
    const fund = funds?.length
      ? match({
          index: text(row, index),
          texts: [text(row, instrument), text(row, name)].filter(Boolean),
          tickers: [text(row, ticker)].filter(Boolean),
        })
      : null
    const list = exposuresOf(fund, 'area')
    const sum = list ? list.reduce((total, [, weight]) => total + weight, 0) : 0
    if (list && sum > 0) return list.map(([zone, weight]) => [areaLabel(zone), weight / sum])
    return areaLabel(toLabel(row[areaColumn])) || toLabel(row[areaColumn])
  }
}

// `key` : rubrique des textes dans i18n (title, summary, explain, a11y) ; `split` : (table, colonne) => labelOf(row) ;
// `label` : nom affiché d'une part (par défaut comme une enveloppe : sigle court en majuscules)
function mixSpec({ slug, key, names, split = null, label = envelopeLabel }) {
  return {
    slug,
    amounts: true, // suit le bouton Brut / Net (lib/amounts.js)
    get title() {
      return t(`${key}.title`)
    },
    get summary() {
      return t(`${key}.summary`)
    },
    table: 'portfolio',
    get explain() {
      return tList(`${key}.explain`)
    },
    get source() {
      return t('charts.envelopes.mixSource', { column: names[0] })
    },

    build(table) {
      const cols = columnsOf(table)
      const detail = findColumn(table.columns, names)
      if (!detail) {
        throw new DataError(
          t('charts.envelopes.missingColumn', {
            column: names[0],
            table: table?.name ?? 'portfolio',
            available: columnNames(table).join(', ') || t('data.none'),
          }),
        )
      }
      const { rows, date } = currentRows(table)
      const groups = envelopeBreakdown(rows, cols, detail, split ? split(table, detail) : null)
      if (!groups.length) return noEnvelope(table)

      // Une couleur par valeur de la dimension, de la plus grosse à la plus petite (au-delà de 8 : « Autres »)
      const totals = new Map()
      for (const group of groups) for (const [name, value] of group.parts) totals.set(name, (totals.get(name) ?? 0) + value)
      const labels = [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name)
      const shown = labels.slice(0, BLUES.length - 1)
      const folded = labels.slice(BLUES.length - 1)
      const shades = blues(shown.length)
      const series = shown.map((name, s) => ({ label: label(name), color: shades[s], members: [name] }))
      if (folded.length) series.push({ label: t('data.othersCount', { count: folded.length }), color: CONTEXT, members: folded })
      const values = groups.map((group) =>
        series.map((serie) => serie.members.reduce((sum, member) => sum + (group.parts.get(member) ?? 0), 0)),
      )

      return {
        subtitle: date ? t('subtitle.recordOf', { date: formatDateLong(date) }) : dataSubtitle(table),
        summary: t(`${key}.a11y`, {
          envelopes: t('charts.envelopes.count', { count: groups.length }, groups.length),
          details: groups
            .map((group, g) => {
              const top = series.map((serie, s) => ({ serie, value: values[g][s] })).sort((a, b) => b.value - a.value)[0]
              return `${group.name} : ${top.serie.label} ${percent(top.value / group.total)}`
            })
            .join(' ; '),
        }),
        option: stackedOption(groups, series, values),
        height: Math.max(220, groups.length * 56 + 70),
        table: {
          columns: [t('charts.envelopes.envelope'), ...series.map((serie) => serie.label), t('chart.total')],
          numeric: [false, ...series.map(() => true), true],
          rows: groups.map((group, g) => [
            group.name,
            ...values[g].map((value) => (value > 0 ? `${formatAmount(value)} (${percent(value / group.total)})` : '')),
            formatAmount(group.total),
          ]),
        },
      }
    },
  }
}

export const envelopeTypes = mixSpec({
  slug: 'envelope-asset-types',
  key: 'charts.envelopeTypes',
  names: ['Sub Asset'],
})

export const envelopeAreas = mixSpec({
  slug: 'envelope-areas',
  key: 'charts.envelopeAreas',
  names: ['Area'],
  // ETF répartis selon la composition de leur indice, comme Strategy (lus une fois : lib/knownFunds.js)
  split: (table, column) => areaOf(table, column, ensureFunds()),
  label: (name) => name, // déjà écrit par areaLabel (« Inde » reste « Inde »)
})

export const ENVELOPE_CHARTS = [envelopeInstruments, envelopeHistory, envelopeTypes, envelopeAreas]
