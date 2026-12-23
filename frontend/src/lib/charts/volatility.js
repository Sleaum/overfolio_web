// Page « Volatilité » (/charts/volatility) : comment le prix de chaque placement a bougé sur 1 mois, 3 mois et 1 an,
// comme la page « Portfolio Volatility » de l'ancien rapport Data Studio (une bulle par ligne : montant détenu et variation).
//
// Calcul, à partir de la table `history` avec le mois prochain (wealth/projection.py) :
// - prix unitaire d'une ligne = Assets Master Currency / Quantity ; il intègre donc le change (un titre en dollars bouge
//   aussi avec l'euro/dollar) mais pas tes achats ni tes ventes, ni une division de titres (lib/splits.js) ;
// - point d'arrivée : tes positions actuelles (lignes tirées de portfolio par le serveur), à la date des positions ;
//   sans elles (mois déjà relevé dans la feuille), le dernier relevé de history ;
// - point de départ : le même jour, 1, 3 ou 12 mois plus tôt (23 novembre -> 23 octobre). Prix connus d'une ligne : ses
//   relevés de history (en général un par mois) et les prix que le serveur garde à chaque synchronisation de portfolio
//   (`price_days` de la réponse, backend/wealth/daily.py : les 62 derniers jours). Le prix du jour de départ est celui
//   de ce jour-là s'il est connu, sinon il est estimé entre les deux prix connus qui l'encadrent, au prorata des jours.
//   Chaque ligne a ses propres dates : une ligne datée du 3 septembre dans un relevé du 6 septembre n'empêche pas les
//   autres d'être estimées. Encadrement de plus de EXACT_GAP_DAYS jours : le départ est dit « estimé » (`estimated`) ;
// - une ligne = même Instrument, même enveloppe, même courtier et même Ticker aux deux dates (lib/lineKeys.js) : deux ETF
//   de même nom dans la même enveloppe restent deux lignes, et leur nom porte alors leur ticker ;
// - les liquidités, l'immobilier, les biens qui se déprécient et les objets (fiat, real estate, depreciating, exotic)
//   n'ont pas de cours : ils sont écartés ;
// - une ligne actuelle sans prix au point de départ (placement plus récent) n'a pas de variation : elle est nommée dans
//   la note sous le graphique (`missing`).
// Chaque bulle porte son nom ; un même instrument dans plusieurs enveloppes (MSCI World en PEA, CTO et PER) porte aussi
// son enveloppe. Deux bulles presque identiques se superposent : leurs noms sont décalés pour rester lisibles.

import { DataError, findColumn, requireColumns, rowsOf, toLabel, toNumber } from '../aggregate.js'
import { axisLabelStyle, baseOption, tooltipBox, tooltipHtml } from '../chartTheme.js'
import { isoToTimestamp } from '../dates.js'
import { axisPercent, capitalize, currencyLabel, formatAmount, formatDateLong } from '../format.js'
import { envelopeLabel } from './envelopes.js'
import { assignAssetColors, chartInk } from '../palette.js'
import { compactNumber, signedPercent } from './flowData.js'
import { t } from '../../i18n/index.js'
import { lineKeyReader, matchLines, shortTicker } from '../lineKeys.js'
import { adjustForSplits } from '../splits.js'
import { MAX_MONTHS } from '../volatilityWindows.js'

export const NOT_QUOTED = new Set(['fiat', 'real estate', 'depreciating', 'exotic', 'cash', 'liquidités'])

const lower = (text) => String(text ?? '').trim().toLowerCase()
const DAY = 86_400_000
export const MAX_GAP_DAYS = 45 // relevés mensuels : au-delà, la ligne n'était pas détenue au point de départ
// Prix encadrant le départ à 3 jours au plus (un week-end) : le départ compte comme connu, pas comme estimé
export const EXACT_GAP_DAYS = 3

/** "AAAA-MM-JJ" décalée de `months` mois en arrière, le même jour (ramené à la fin du mois : 31 mars -> 28 février). */
export function monthsBefore(iso, months) {
  const [y, m, d] = iso.split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 1 - months, 1))
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  first.setUTCDate(Math.min(d, lastDay))
  return first.toISOString().slice(0, 10)
}

/*
 * priceChanges : variation du prix unitaire de chaque ligne entre le point de départ (même jour, `months` mois plus tôt) et le point
 * d'arrivée (positions actuelles, sinon dernier relevé).
 * Retourne { latest, reference, lines: [{ name, envelope, asset, amount, before, after, pct }], missing: [noms],
 * current (prix d'arrivée = positions actuelles), estimated: { before, after } | null (relevés qui encadrent le départ) } ;
 * reference = '' si l'historique ne remonte pas assez loin.
 */
/**
 * Prix gardés chaque jour par le serveur (`price_days` de la réponse : { keys, days: [{ date, prices }] }), avant
 * `latest` : Map date -> Map(ligne -> prix). Vide sans eux (feuilles de démo, premier jour).
 */
function dailyPrices(table, latest) {
  const found = new Map()
  const data = table?.price_days
  if (!data?.keys || !Array.isArray(data.days)) return found
  for (const day of data.days) {
    if (!(day?.date < latest)) continue
    found.set(day.date, new Map(day.prices.map((value, i) => [data.keys[i], value]).filter(([, value]) => value > 0)))
  }
  return found
}

/** "AAAA-MM-JJ" décalée de `days` jours en arrière. */
export function daysBefore(iso, days) {
  return new Date(isoToTimestamp(iso) - days * DAY).toISOString().slice(0, 10)
}

/**
 * Prix connus de chaque ligne détenue aujourd'hui (Volatility, « Variation par sous-type » et alertes de Snapshot,
 * lib/priceMoves.js) : { cols, latest (jour d'arrivée, '' sans relevé), dates (relevés de history), current (arrivée =
 * positions actuelles), end : Map(ligne -> { row, amount, quantity }), seriesOf(ligne) : [[iso, prix]] jusqu'à l'arrivée,
 * ramenés aux parts d'aujourd'hui }.
 */
export function priceHistory(table) {
  const cols = requireColumns(table, {
    date: ['Date'],
    instrument: ['Instrument'],
    quantity: ['Quantity'],
    value: ['Assets Master Currency'],
  })
  const asset = findColumn(table.columns, ['Asset'])
  const projection = table?.projection?.rows ? table.projection : null

  const keyOf = lineKeyReader(table.columns)

  // Montants et quantités par date et par ligne ; les lignes du mois prochain (positions actuelles) à part
  const records = new Map()
  const current = new Map()
  for (const row of rowsOf(table)) {
    const iso = row[cols.date]
    if (!iso || !toLabel(row[cols.instrument], '')) continue
    if (asset && NOT_QUOTED.has(lower(row[asset]))) continue
    const amount = toNumber(row[cols.value])
    const quantity = toNumber(row[cols.quantity])
    if (!(amount > 0 && quantity > 0)) continue
    const target = projection && iso === projection.date ? current : records.get(iso) ?? records.set(iso, new Map()).get(iso)
    const key = keyOf(row)
    const sum = target.get(key)
    // Deux lignes identiques le même jour (achats successifs) : on additionne montants et quantités
    target.set(key, { row, amount: (sum?.amount ?? 0) + amount, quantity: (sum?.quantity ?? 0) + quantity })
  }

  // Point d'arrivée : positions actuelles à leur date, sinon le dernier relevé
  const dates = [...records.keys()].sort()
  const useCurrent = current.size > 0
  const latest = useCurrent ? projection.source_date : dates[dates.length - 1]
  if (!latest) return { cols, latest: '', dates, current: false, end: new Map(), seriesOf: () => [] }
  const end = useCurrent ? current : records.get(latest)
  const price = (entry) => entry.amount / entry.quantity
  const before = dates.filter((iso) => iso < latest)
  // Prix connus de chaque ligne actuelle avant l'arrivée : prix gardés chaque jour, puis relevés de history (un relevé
  // l'emporte le même jour)
  const known = new Map([...end.keys()].map((key) => [key, new Map()]))
  const learn = (iso, prices) => {
    for (const [key, other] of matchLines([...end.keys()], [...prices.keys()])) known.get(key).set(iso, { iso, ...prices.get(other) })
  }
  for (const [iso, prices] of dailyPrices(table, latest)) learn(iso, new Map([...prices].map(([key, value]) => [key, { price: value, quantity: null }])))
  for (const iso of before) learn(iso, new Map([...records.get(iso)].map(([key, entry]) => [key, { price: price(entry), quantity: entry.quantity }])))
  // Prix ramenés aux parts d'aujourd'hui : une division de titres n'est pas une chute (lib/splits.js)
  const seriesOf = (key) =>
    adjustForSplits([
      ...[...known.get(key).values()].sort((a, b) => (a.iso < b.iso ? -1 : 1)),
      { iso: latest, price: price(end.get(key)), quantity: end.get(key).quantity },
    ])
  return { cols, latest, dates, current: useCurrent, end, seriesOf }
}

/**
 * `referenceOf` (facultatif) : point de départ à partir du point d'arrivée, par défaut le même jour `months` mois plus
 * tôt ; Snapshot passe un nombre de jours (daysBefore).
 */
export function priceChanges(table, months, referenceOf = (latest) => monthsBefore(latest, months)) {
  const { cols, latest, dates, current: useCurrent, end, seriesOf } = priceHistory(table)
  const asset = findColumn(table.columns, ['Asset'])
  const envelope = findColumn(table.columns, ['Envelope'])
  const ticker = findColumn(table.columns, ['Ticker'])
  const subAsset = findColumn(table.columns, ['Sub Asset'])
  const empty = { latest: '', reference: '', lines: [], missing: [], unpriced: [], current: false, estimated: null }
  if (!latest) return empty
  // Point de départ : le même jour, `months` mois plus tôt. Chaque ligne est estimée entre ses deux relevés à elle qui
  // encadrent ce jour : une ligne peut être datée autrement que les autres (cours du 3 septembre dans un relevé du 6).
  const reference = referenceOf(latest)
  if (!dates.some((iso) => iso <= reference)) return { ...empty, latest, current: useCurrent }
  const price = (entry) => entry.amount / entry.quantity
  const pairs = new Map() // relevés utilisés pour l'estimation -> nombre de lignes (pour la phrase sous le graphique)
  let linePair = null // relevés qui encadrent le départ de la ligne en cours, s'il est dit « estimé »
  const priceAtReference = (key) => {
    linePair = null
    const series = seriesOf(key)
    const exact = series.find(([iso]) => iso === reference)
    if (exact) return exact[1]
    const previous = series.filter(([iso]) => iso < reference).pop()
    const next = series.find(([iso]) => iso > reference)
    // Pas encore détenu ce jour-là, ou dernier relevé de la ligne trop ancien (vendue puis rachetée)
    if (!previous || isoToTimestamp(reference) - isoToTimestamp(previous[0]) > MAX_GAP_DAYS * DAY) return null
    if (isoToTimestamp(next[0]) - isoToTimestamp(previous[0]) > EXACT_GAP_DAYS * DAY) {
      const pair = `${previous[0]}|${next[0]}`
      pairs.set(pair, (pairs.get(pair) ?? 0) + 1)
      linePair = { before: previous[0], after: next[0] }
    }
    const weight = (isoToTimestamp(reference) - isoToTimestamp(previous[0])) / (isoToTimestamp(next[0]) - isoToTimestamp(previous[0]))
    return previous[1] + (next[1] - previous[1]) * weight
  }

  // Titres de même nom dans la même enveloppe : leur ticker les distingue
  const nameOf = (row) => envelopeLabel(toLabel(row[cols.instrument]))
  const codeOf = (row) => (ticker ? shortTicker(row[ticker]) : '')
  const codes = new Map()
  for (const { row } of end.values()) {
    const place = `${lower(nameOf(row))}|${envelope ? lower(row[envelope]) : ''}`
    codes.set(place, (codes.get(place) ?? new Set()).add(lower(codeOf(row))))
  }
  const labelOf = (row) => {
    const twins = codes.get(`${lower(nameOf(row))}|${envelope ? lower(row[envelope]) : ''}`).size > 1
    return twins && codeOf(row) ? `${nameOf(row)} · ${codeOf(row)}` : nameOf(row)
  }

  const lines = []
  const missing = []
  const unpriced = [] // lignes sans prix de départ, pour qui sait le trouver ailleurs (Snapshot : variation Yahoo du jour)
  for (const [key, now] of end) {
    const priceBefore = priceAtReference(key)
    const line = {
      key, // la ligne pour le serveur (day_changes, Yahoo Finance)
      name: labelOf(now.row),
      envelope: envelope ? toLabel(now.row[envelope], '') : '',
      asset: asset ? toLabel(now.row[asset]) : t('data.unknown'),
      subAsset: subAsset ? toLabel(now.row[subAsset], '') : '',
      instrument: toLabel(now.row[cols.instrument]),
      amount: now.amount,
      after: price(now),
    }
    if (priceBefore === null) {
      const label = line.envelope ? `${line.name} (${envelopeLabel(line.envelope)})` : line.name
      missing.push(label)
      unpriced.push({ ...line, label })
      continue
    }
    // estimate : relevés qui encadrent le départ de cette ligne s'il est dit « estimé » (Snapshot écarte ceux que Yahoo
    // Finance remplace), sinon null
    lines.push({ ...line, before: priceBefore, pct: (line.after / priceBefore - 1) * 100, estimate: linePair })
  }
  lines.sort((a, b) => a.pct - b.pct)
  return {
    latest,
    reference,
    lines,
    missing,
    unpriced,
    current: useCurrent,
    // Relevés de l'estimation la plus courante (null si toutes les lignes avaient un relevé ce jour-là)
    estimated: pairs.size
      ? (([pair]) => ({ before: pair.split('|')[0], after: pair.split('|')[1] }))([...pairs].sort((a, b) => b[1] - a[1])[0])
      : null,
  }
}

export function bubbleOption(lines) {
  const { colors } = assignAssetColors([...new Set(lines.map((line) => line.asset))])
  const maxAmount = Math.max(...lines.map((line) => line.amount))
  const size = (amount) => 8 + 40 * Math.sqrt(amount / maxAmount)
  const assets = [...new Set(lines.map((line) => line.asset))].sort(
    (a, b) => (colors.get(a)?.slot ?? 99) - (colors.get(b)?.slot ?? 99),
  )
  // Nom de la bulle ; l'enveloppe s'ajoute quand le même instrument est détenu dans plusieurs enveloppes
  const count = new Map()
  for (const line of lines) count.set(line.name, (count.get(line.name) ?? 0) + 1)
  const bubbleName = (line) =>
    count.get(line.name) > 1 && line.envelope ? `${line.name} · ${envelopeLabel(line.envelope)}` : line.name

  // Bulles presque au même endroit (même variation à 0,5 point près, montants proches) : leurs noms sont écartés
  // verticalement, l'un au-dessus de l'autre, pour rester lisibles
  const near = (a, b) => Math.abs(a.pct - b.pct) < 0.5 && Math.abs(Math.log10(Math.max(a.amount, 1) / Math.max(b.amount, 1))) < 0.15
  const clusters = []
  for (const line of lines) {
    const cluster = clusters.find((group) => group.some((other) => near(line, other)))
    if (cluster) cluster.push(line)
    else clusters.push([line])
  }
  const labelOffset = new Map()
  for (const cluster of clusters) {
    cluster.sort((a, b) => b.pct - a.pct)
    cluster.forEach((line, index) => labelOffset.set(line, [0, (index - (cluster.length - 1) / 2) * 14]))
  }

  return {
    ...baseOption(),
    grid: { left: 8, right: 24, top: 44, bottom: 36, containLabel: true },
    legend: {
      data: assets.map(capitalize),
      top: 0,
      left: 0,
      icon: 'circle',
      itemWidth: 10,
      itemHeight: 10,
      itemGap: 18,
      textStyle: { fontSize: 13 },
    },
    tooltip: tooltipBox({
      trigger: 'item',
      formatter: (p) => {
        const line = p?.data?.line
        if (!line) return ''
        return tooltipHtml(line.envelope ? `${line.name} (${envelopeLabel(line.envelope)})` : line.name, [
          { color: colors.get(line.asset)?.color, label: t('charts.volatility.priceChange'), value: signedPercent(line.pct), strong: true },
          { label: t('charts.volatility.held'), value: formatAmount(line.amount) },
          { label: t('charts.volatility.priceBefore'), value: formatAmount(line.before) },
          { label: t('charts.volatility.priceNow'), value: formatAmount(line.after) },
        ])
      },
    }),
    xAxis: {
      type: 'log',
      name: t('charts.volatility.heldLog'),
      nameLocation: 'middle',
      nameGap: 26,
      nameTextStyle: { fontSize: 12 },
      axisLabel: { ...axisLabelStyle, formatter: (value) => compactNumber(value) },
    },
    yAxis: {
      type: 'value',
      axisLine: { show: false },
      axisLabel: { ...axisLabelStyle, formatter: axisPercent },
    },
    series: assets.map((name) => ({
      name: capitalize(name),
      type: 'scatter',
      // Bulles un peu transparentes : deux bulles superposées restent visibles toutes les deux
      itemStyle: { color: colors.get(name)?.color, opacity: 0.7, borderWidth: 1 },
      emphasis: { focus: 'series' },
      label: {
        show: true,
        position: 'right',
        distance: 4,
        fontSize: 11,
        formatter: (p) => (p?.data?.line ? bubbleName(p.data.line) : ''),
      },
      data: lines
        .filter((line) => line.asset === name)
        .map((line) => ({
          value: [Math.max(line.amount, 1), Number(line.pct.toFixed(2))],
          symbolSize: size(line.amount),
          label: { offset: labelOffset.get(line) },
          line,
        })),
      markLine:
        name === assets[0]
          ? { silent: true, symbol: 'none', label: { show: false }, lineStyle: { color: chartInk().ink2, type: 'solid', width: 1 }, data: [{ yAxis: 0 }] } // ligne du zéro
          : undefined,
    })),
  }
}

/** Durée lisible : 1 mois, 6 mois, 1 an, 2 ans, 18 mois… */
export function periodLabel(months) {
  return months % 12 === 0
    ? t('charts.volatility.years', { count: months / 12 }, months / 12)
    : t('charts.volatility.months', { count: months }, months)
}

/** Adresse du graphique : volatility-1-year (12 mois), volatility-6-months… */
export const volatilitySlug = (months) => (months === 12 ? 'volatility-1-year' : `volatility-${months}-months`)

/** Nombre de mois d'une adresse de graphique de Volatility, ou null. */
export function monthsOfSlug(slug) {
  const match = String(slug).match(/^volatility-(\d+)-(months?|years?)$/)
  if (!match) return null
  const months = Number(match[1]) * (match[2].startsWith('month') ? 1 : 12)
  return months >= 1 && months <= MAX_MONTHS ? months : null
}

function volatilitySpec(months) {
  const period = () => periodLabel(months)
  return {
    slug: volatilitySlug(months),
    months,
    get title() {
      return t('charts.volatility.title', { period: period() })
    },
    get summary() {
      return t('charts.volatility.summary', { period: period() })
    },
    table: 'history',
    projection: 'positions', // + positions actuelles (mois prochain du serveur), comptées à leur date : point d'arrivée
    get explain() {
      return [
        t('charts.volatility.explain1', { period: period() }),
        t('charts.volatility.explain2', { currency: currencyLabel() }),
        t('charts.volatility.explain3'),
      ]
    },
    get source() {
      return t('charts.volatility.source', { period: period() })
    },

    build(table) {
      const { latest, reference, lines, missing, current, estimated } = priceChanges(table, months)
      if (!latest) return { empty: t('charts.envelopes.noRecord') }
      if (!reference) return { empty: t('charts.volatility.notYet', { period: period(), date: formatDateLong(latest) }) }
      if (!lines.length) {
        throw new DataError(
          t('charts.volatility.noCommon', { from: formatDateLong(reference), to: formatDateLong(latest) }),
        )
      }

      const total = lines.reduce((sum, line) => sum + line.amount, 0)
      const weighted = lines.reduce((sum, line) => sum + line.pct * line.amount, 0) / total
      const worst = lines[0]
      const best = lines[lines.length - 1]
      return {
        subtitle: t('charts.volatility.range', { from: formatDateLong(reference), to: formatDateLong(latest) }),
        summary: t('charts.volatility.a11y', {
          investments: t('charts.volatility.count', { count: lines.length }, lines.length),
          from: formatDateLong(reference),
          to: formatDateLong(latest),
          weighted: signedPercent(weighted),
          worst: worst.name,
          worstPct: signedPercent(worst.pct),
          best: best.name,
          bestPct: signedPercent(best.pct),
        }),
        option: bubbleOption(lines),
        height: 440,
        table: {
          columns: [
            t('charts.volatility.investment'),
            t('charts.envelopes.envelope'),
            t('charts.volatility.type'),
            t('chart.amount'),
            t('charts.volatility.priceChange'),
          ],
          numeric: [false, false, false, true, true],
          rows: lines.map((line) => [line.name, line.envelope ? envelopeLabel(line.envelope) : '', capitalize(line.asset), formatAmount(line.amount), signedPercent(line.pct)]),
        },
        note: [
          t('charts.volatility.note', { weighted: signedPercent(weighted), total: formatAmount(total) }),
          missing.length
            ? t('charts.volatility.missing', { date: formatDateLong(reference), names: missing.join(', ') }, missing.length)
            : '',
          current ? t('charts.volatility.current', { date: formatDateLong(latest) }) : '',
          estimated
            ? t('charts.volatility.estimated', {
                date: formatDateLong(reference),
                before: formatDateLong(estimated.before),
                after: formatDateLong(estimated.after),
              })
            : '',
        ]
          .filter(Boolean)
          .join(' '),
      }
    },
  }
}

/**
 * Chiffres clés de Volatility (components/KeyFigures.vue) : pour chaque période choisie, la variation du prix de tes
 * placements cotés, pondérée par leur montant (comme la note sous chaque graphique), le meilleur et le moins bon
 * placement. [{ months, weighted, best, worst, count }] ; une période sans point de départ commun est laissée de côté.
 */
export function volatilityFigures(table, monthsList) {
  if (!table?.rows) return []
  return monthsList
    .map((months) => {
      try {
        const { reference, lines } = priceChanges(table, months)
        if (!reference || !lines.length) return null
        const total = lines.reduce((sum, line) => sum + line.amount, 0)
        const weighted = lines.reduce((sum, line) => sum + line.pct * line.amount, 0) / total
        return { months, weighted, worst: lines[0], best: lines[lines.length - 1], count: lines.length }
      } catch {
        return null // colonnes manquantes : le graphique de la période le dit déjà
      }
    })
    .filter(Boolean)
}

// Une spécification par durée, gardée : le même objet d'un affichage à l'autre
const specs = new Map()

/** Graphique de Volatility pour `months` mois. */
export function volatilityChart(months) {
  if (!specs.has(months)) specs.set(months, volatilitySpec(months))
  return specs.get(months)
}

/** Graphiques des périodes choisies (lib/volatilityWindows.js), de la plus courte à la plus longue. */
export const volatilityCharts = (months) => months.map(volatilityChart)
