// Page « Volatilité » (/charts/volatility), entre les bulles et la corrélation : écart entre le dernier cours de chaque
// placement financier et son cours moyen des 290 derniers jours (200 séances de bourse), une barre par instrument, du
// plus bas au plus haut. Adresse du graphique seul : /charts/trend-gap.
//
// - Cours et moyenne : lus chez Yahoo Finance par le serveur (backend/wealth/trends.py), envoyés avec history
//   (`price_trends` : { ligne : { symbol, pct, price, average, currency, date } }), dans la devise de cotation : sans
//   l'effet du change, contrairement aux bulles. La période est la même pour tous, actions comme cryptos ;
// - placements : positions actuelles (sinon le dernier relevé), sans le patrimoine d'usage (lib/usageWealth.js), choisi
//   sur Snapshot ;
// - une barre = un symbole, toutes enveloppes confondues, montants additionnés ;
// - deux lectures au choix (`toggle`, lib/trendMode.js) : écart à la moyenne en %, ou écart à la droite de régression de
//   20 ans (logarithme des cours), en écarts-types (σ), avec des repères à 1, 2 et 3 σ de chaque côté ;
// - un titre coté depuis trop peu de temps (`pct` vide) garde sa ligne en bas du graphique, sans barre : « pas assez de
//   cours » ;
// - part du patrimoine financier couverte et placements sans cours (fonds sans cotation, objets…) dans la note ; les
//   liquidités n'y sont pas nommées.

import { findColumn, requireColumns, rowsOf, toLabel, toNumber } from '../aggregate.js'
import { baseOption, categoryAxis, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisPercent, currencySymbol, formatAmount, formatDateLong, formatDecimal, formatDecimal2, percent } from '../format.js'
import { BLUE, NEGATIVE, assignAssetColors, chartInk } from '../palette.js'
import { lineKeyReader, matchLines, shortTicker } from '../lineKeys.js'
import { usageSubtypes, usageTest } from '../usageWealth.js'
import { TREND_MODES, setTrendMode, trendMode } from '../trendMode.js'
import { signedPercent } from './flowData.js'
import { t } from '../../i18n/index.js'

const NAME_LENGTH = 22 // au-delà, le nom est coupé sur l'axe (entier dans l'infobulle et la vue Tableau)
const MAX_NAMES = 12 // placements sans moyenne nommés dans la note
const CASH = new Set(['fiat', 'cash', 'liquidités'])
const lower = (text) => String(text ?? '').trim().toLowerCase()

/**
 * { items : [{ symbol, name, asset, amount, gap (% ou σ selon `mode`), price, average, line, sigma, years, currency, date }] du
 *   plus bas au plus haut écart,
 *   recent : [mêmes champs, gap null] (cotés depuis trop peu de temps, du plus gros au plus petit montant),
 *   missing : [noms sans cours, liquidités à part, du plus gros au plus petit montant], total (patrimoine financier brut), covered (part des items) }.
 */
export function trendGaps(table, usageNames = usageSubtypes.value, mode = trendMode.value) {
  const field = mode === 'regression' ? 'sigmas' : 'pct'
  const cols = requireColumns(table, { date: ['Date'], instrument: ['Instrument'], value: ['Assets Master Currency'] })
  const asset = findColumn(table.columns, ['Asset'])
  const ticker = findColumn(table.columns, ['Ticker'])
  const keyOf = lineKeyReader(table.columns)
  const isUsageRow = usageTest(table, usageNames)
  const rows = rowsOf(table).filter((row) => row[cols.date] && toLabel(row[cols.instrument], ''))
  // Positions actuelles (mois prochain du serveur), sinon le dernier relevé de la feuille
  const latest = table?.projection?.rows ? table.projection.date : rows.map((row) => row[cols.date]).sort().pop()
  const current = rows.filter((row) => row[cols.date] === latest && toNumber(row[cols.value]) > 0 && !isUsageRow(row))

  const trends = table?.price_trends ?? {}
  const matches = matchLines([...new Set(current.map(keyOf))], Object.keys(trends))
  const items = new Map()
  const young = new Map()
  const others = new Map()
  let total = 0
  for (const row of current) {
    const amount = toNumber(row[cols.value])
    const name = toLabel(row[cols.instrument], '')
    const type = asset ? toLabel(row[asset], '') : ''
    total += amount
    // Des liquidités ont parfois une devise pour Ticker (« USD » est aussi un ETF) : jamais de tendance
    if (CASH.has(lower(type))) continue
    const trend = trends[matches.get(keyOf(row))]
    const recent = Boolean(trend) && trend.pct === null
    if (!recent && !Number.isFinite(trend?.[field])) {
      others.set(name, (others.get(name) ?? 0) + amount)
      continue
    }
    const group = recent ? young : items
    const item = group.get(trend.symbol)
    if (item) {
      item.amount += amount
      // Deux noms pour un même cours (pièces d'or…) : les deux
      if (!item.name.split(', ').some((known) => lower(known) === lower(name))) item.name += `, ${name}`
    } else group.set(trend.symbol, { ...trend, gap: recent ? null : trend[field], name, ticker: ticker ? shortTicker(row[ticker]) : '', asset: type, amount })
  }
  // Deux titres de même nom : leur ticker les distingue
  const list = [...items.values(), ...young.values()]
  const count = (name) => list.filter((item) => lower(item.name) === lower(name)).length
  const all = list.map(({ ticker: code, ...item }) => ({
    ...item,
    name: count(item.name) > 1 ? `${item.name} (${code || item.symbol})` : item.name,
  }))
  const named = all.filter((item) => item.gap !== null).sort((a, b) => a.gap - b.gap)
  return {
    items: named,
    recent: all.filter((item) => item.gap === null).sort((a, b) => b.amount - a.amount),
    missing: [...others].sort((a, b) => b[1] - a[1]).map(([name]) => name),
    total,
    covered: named.reduce((sum, item) => sum + item.amount, 0),
  }
}

const short = (name) => (name.length > NAME_LENGTH ? `${name.slice(0, NAME_LENGTH - 1).trimEnd()}…` : name)

/** Cours public d'une part, avec ses centimes (comme Macro > Markets) : pas un montant à toi, donc pas masqué. */
const quote = (item, value) => `${formatDecimal2(value)} ${currencySymbol(item.currency)}`

const SIGMAS = [1, 2, 3] // repères de chaque côté de la droite
const HISTORY_LIMITS = [10, 15, 20] // années de cours sous lesquelles le graphique prévient
const FAR = 2 // au-delà, l'instrument est compté dans la phrase de tête

/** Écart en écarts-types : -1.23 -> « −1,2 σ ». */
export function signedSigmas(value) {
  const rounded = Number(value.toFixed(1))
  return `${rounded < 0 ? '−' : rounded > 0 ? '+' : ''}${formatDecimal(Math.abs(rounded))}\u00a0σ`
}

/** Avertissement d'une droite courte : 10, 15 ou 20 si elle a moins de tant d'années de cours, sinon 0. */
export const shortHistory = (years) => HISTORY_LIMITS.find((limit) => years < limit) ?? 0

const historyText = (item) => {
  const limit = shortHistory(item.years)
  const years = t('charts.trendGap.years', { count: formatDecimal(item.years) }, item.years)
  return limit ? `${years} (${t('charts.trendGap.under', { limit })})` : years
}

const gapText = (item, mode) => (mode === 'regression' ? signedSigmas(item.gap) : signedPercent(item.gap))

/**
 * Lignes propres à chaque lecture, pour l'infobulle et le tableau : [libellé, valeur d'un instrument].
 * @returns {[string, (item: any) => string][]}
 */
const readings = (mode) =>
  mode === 'regression'
    ? [
        [t('charts.trendGap.sigmaGap'), (item) => signedSigmas(item.gap)],
        [t('charts.trendGap.price'), (item) => quote(item, item.price)],
        [t('charts.trendGap.line'), (item) => quote(item, item.line)],
        [t('charts.trendGap.sigma'), (item) => `±${percent(Math.exp(item.sigma) - 1)}`],
        [t('charts.trendGap.history'), historyText],
      ]
    : [
        [t('charts.trendGap.gap'), (item) => signedPercent(item.gap)],
        [t('charts.trendGap.price'), (item) => quote(item, item.price)],
        [t('charts.trendGap.average'), (item) => quote(item, item.average)],
      ]

/** Bornes de l'axe : `share` de l'étendue en plus de chaque côté, pour la valeur écrite au bout de la barre. */
function axisRange(values, share) {
  const low = Math.min(0, ...values)
  const high = Math.max(0, ...values)
  const room = Math.max((high - low) * share, 1)
  return { min: low < 0 ? Math.floor(low - room) : 0, max: high > 0 ? Math.ceil(high + room) : 0 }
}

/** Réglage téléphone (BaseChart `phone`) : noms et valeurs plus petits, plus de place au bout des barres, sans graduations (gardées pour σ). */
export const TREND_PHONE = {
  option: (option) => {
    const { rich, ...axisLabel } = option.yAxis.axisLabel
    const small = Object.fromEntries(Object.entries(rich).map(([key, style]) => [key, { ...style, fontSize: 11 }]))
    const [serie] = option.series
    const xAxis = option.xAxis.interval
      ? // σ : graduations sans leur lettre, elles se toucheraient ; place pour la valeur au bout de la plus longue barre
        {
          ...option.xAxis,
          min: option.xAxis.min - 1,
          max: option.xAxis.max + 1,
          axisLabel: { ...option.xAxis.axisLabel, fontSize: 11, formatter: (value) => `${value}`.replace('-', '−') },
        }
      : {
          ...option.xAxis,
          ...axisRange(serie.data.map((item) => item.value), 0.5),
          axisLabel: { show: false },
          splitLine: { show: false },
        }
    return {
      ...option,
      xAxis,
      yAxis: { ...option.yAxis, axisLabel: { ...axisLabel, rich: small } },
      series: [{ ...serie, label: { ...serie.label, fontSize: 11 } }],
    }
  },
}

/** Axe des écarts-types : une graduation par σ, au moins jusqu'à 3 de chaque côté. */
function sigmaAxis(values) {
  const bound = Math.max(SIGMAS[SIGMAS.length - 1], ...values.map(Math.abs)) + 0.6
  const label = (value) => `${value < 0 ? '−' : ''}${Math.abs(value)} σ`
  return valueAxis(label, {
    min: -Math.ceil(bound),
    max: Math.ceil(bound),
    interval: bound > 8 ? Math.ceil(bound / 4) : 1,
    axisLabel: { ...valueAxis(label).axisLabel, showMinLabel: false, showMaxLabel: false },
    splitLine: { show: false },
  })
}

export function trendGapOption({ items: measured, recent = [], total }, mode = trendMode.value) {
  const items = [...measured, ...recent] // sans barre, en bas
  const regression = mode === 'regression'
  const { colors } = assignAssetColors([...new Set(items.map((item) => item.asset))])
  const types = [...colors.keys()]
  const rich = { name: { fontSize: 12, lineHeight: 18, color: chartInk().ink } }
  types.forEach((type, i) => {
    // Sous le nom, en mode régression : « moins de 15 ans »
    rich.short = { fontSize: 11, lineHeight: 14, color: chartInk().ink2 }
    rich[`dot${i}`] = { fontSize: 12, lineHeight: 18, color: colors.get(type).color }
  })
  return {
    ...baseOption(),
    grid: { left: 4, right: 12, top: 8, bottom: 8, containLabel: true },
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const item = items[[].concat(params)[0]?.dataIndex]
        if (!item) return ''
        return tooltipHtml(item.name, [
          ...(item.gap === null
            ? [
                { label: t('charts.trendGap.tooRecent'), value: '' },
                { label: t('charts.trendGap.price'), value: quote(item, item.price) },
              ]
            : readings(mode).map(([label, text], i) => ({ label, value: text(item), ...(i ? {} : { color: item.gap < 0 ? NEGATIVE : BLUE, strong: true }) }))),
          { label: t('charts.trendGap.weight'), value: `${percent(item.amount / total)} · ${formatAmount(item.amount)}` },
          ...(item.asset ? [{ color: colors.get(item.asset)?.color, label: t('charts.volatility.type'), value: item.asset }] : []),
        ])
      },
    }),
    xAxis: regression
      ? sigmaAxis(measured.map((item) => item.gap))
      : valueAxis(axisPercent, {
          ...axisRange(measured.map((item) => item.gap), 0.18),
          axisLabel: { ...valueAxis(axisPercent).axisLabel, showMinLabel: false, showMaxLabel: false, hideOverlap: true },
        }),
    yAxis: categoryAxis(
      items.map((item) => item.symbol),
      {
        inverse: true,
        axisLine: { show: false },
        axisLabel: {
          interval: 0,
          rich,
          formatter: (symbol) => {
            const item = items.find((entry) => entry.symbol === symbol)
            if (!item) return ''
            const name = `{name|${short(item.name).replace(/[{}|]/g, ' ')}} {dot${types.indexOf(item.asset)}|●}`
            if (item.gap === null) return `${name}\n{short|${t('charts.trendGap.tooRecent')}}`
            const limit = regression ? shortHistory(item.years) : 0
            return limit ? `${name}\n{short|${t('charts.trendGap.under', { limit })}}` : name
          },
        },
      },
    ),
    series: [
      {
        type: 'bar',
        barMaxWidth: 16,
        data: items.map((item) => item.gap === null ? { value: null } : ({
          value: Number(item.gap.toFixed(2)),
          itemStyle: {
            color: item.gap < 0 ? NEGATIVE : BLUE,
            opacity: regression && shortHistory(item.years) === HISTORY_LIMITS[0] ? 0.5 : 1, // moins de 10 ans : barre pâle
            borderRadius: item.gap < 0 ? [4, 0, 0, 4] : [0, 4, 4, 0] },
          label: { position: item.gap < 0 ? 'left' : 'right', opacity: 1 },
        })),
        label: { show: true, fontSize: 12, color: chartInk().ink, formatter: (p) => gapText(items[p.dataIndex], mode) },
        markLine: {
          silent: true,
          symbol: 'none',
          animation: false,
          label: { show: false },
          lineStyle: { type: 'solid', width: 1, color: chartInk().ink },
          data: [
            { xAxis: 0 },
            // Repères à 1, 2 et 3 σ de part et d'autre de la droite de régression
            ...(regression
              ? SIGMAS.flatMap((n) => [-n, n]).map((xAxis) => ({ xAxis, lineStyle: { type: 'dashed', width: 1, color: chartInk().axis } }))
              : []),
          ],
        },
      },
    ],
  }
}

/** « 4 instruments sur 7 au-dessus de leur moyenne, soit 82 % du montant affiché. » */
function aboveHeadline(items, covered) {
  const above = items.filter((item) => item.gap >= 0)
  const share = percent(above.reduce((sum, item) => sum + item.amount, 0) / covered)
  return t('charts.trendGap.headline', { above: above.length, count: items.length, share }, items.length)
}

/** « 3 instruments sur 7 à plus de 2 σ de leur droite de régression. » */
function farHeadline(items) {
  const far = items.filter((item) => Math.abs(item.gap) > FAR).length
  if (!far) return t('charts.trendGap.noneFar', { sigma: FAR })
  return t('charts.trendGap.far', { count: far, total: items.length, sigma: FAR }, far)
}

/** Une phrase par seuil : « Moins de 10 ans de cours : A, B. », du plus court au plus long. */
const historyWarnings = (items) =>
  HISTORY_LIMITS.map((limit) => ({ limit, names: items.filter((item) => shortHistory(item.years) === limit).map((item) => item.name) }))
    .filter(({ names }) => names.length)
    .map(({ limit, names }) => t(limit === HISTORY_LIMITS[0] ? 'charts.trendGap.veryShort' : 'charts.trendGap.shortNames', { limit, names: names.join(', ') }))

export default {
  slug: 'trend-gap',
  get title() {
    return t('charts.trendGap.title')
  },
  get summary() {
    return t('charts.trendGap.summary')
  },
  table: 'history',
  projection: 'positions', // + positions actuelles (mois prochain du serveur)
  phone: TREND_PHONE,
  toggle: {
    get label() {
      return t('charts.trendGap.mode.label')
    },
    get options() {
      return TREND_MODES.map((value) => ({ value, label: t(`charts.trendGap.mode.${value}`) }))
    },
    value: trendMode,
    set: setTrendMode,
    testid: 'trend-mode',
  },
  get explain() {
    return [t('charts.trendGap.explain1'), t('charts.trendGap.explainRegression'), t('charts.trendGap.explain2'), t('charts.trendGap.explain3')]
  },
  get source() {
    return t('charts.trendGap.source')
  },

  build(table) {
    let mode = trendMode.value
    let result = trendGaps(table)
    // Cours lus avant l'ajout de la droite : la moyenne reste affichée, et le bouton avec elle, jusqu'à la prochaine lecture
    const pending = mode === 'regression' && !result.items.length
    if (pending) {
      mode = 'average'
      result = trendGaps(table, undefined, mode)
    }
    const { items, recent, missing, total, covered } = result
    const recentNote = recent.length ? t('charts.trendGap.recent', { names: recent.map((item) => item.name).join(', ') }) : ''
    if (!items.length) return { empty: recentNote || t('charts.trendGap.notYet') }
    const regression = mode === 'regression'
    const headline = pending ? t('charts.trendGap.regressionNotYet') : regression ? farHeadline(items) : aboveHeadline(items, covered)
    const lowest = items[0]
    const highest = items[items.length - 1]
    const dates = items.map((item) => item.date).sort()
    const names = missing.slice(0, MAX_NAMES).join(', ') + (missing.length > MAX_NAMES ? '…' : '')
    return {
      subtitle: headline,
      summary: `${headline} ${t('charts.trendGap.a11y', {
        low: lowest.name,
        lowPct: gapText(lowest, mode),
        high: highest.name,
        highPct: gapText(highest, mode),
      })}`,
      option: trendGapOption(result, mode),
      height: 48 + (items.length + recent.length) * (regression || recent.length ? 40 : 30), // 40 : deux lignes de texte
      table: {
        columns: [
          t('charts.volatility.investment'),
          t('charts.volatility.type'),
          ...readings(mode).map(([label]) => label),
          t('charts.volatility.held'),
          t('charts.trendGap.weight'),
        ],
        numeric: [false, false, ...readings(mode).map(() => true), true, true],
        rows: [...items, ...recent].map((item) => [
          item.name,
          item.asset,
          ...readings(mode).map(([, text], i) => (item.gap !== null ? text(item) : i ? '–' : t('charts.trendGap.tooRecent'))),
          formatAmount(item.amount),
          percent(item.amount / total),
        ]),
      },
      note: [
        regression ? t('charts.trendGap.noteRegression') : t('charts.trendGap.note'),
        ...(regression ? historyWarnings(items) : []),
        t('charts.trendGap.covered', { share: percent(covered / total) }),
        recentNote,
        missing.length ? t(regression ? 'charts.trendGap.missingRegression' : 'charts.trendGap.missing', { names }) : '',
        t('charts.trendGap.asOf', { date: formatDateLong(dates[dates.length - 1]) }),
      ]
        .filter(Boolean)
        .join(' '),
    }
  },
}
