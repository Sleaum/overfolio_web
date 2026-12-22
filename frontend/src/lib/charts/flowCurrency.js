// Portfolio Flow 1 : patrimoine exprimé dans les devises choisies (EUR, USD, CHF, THB), un groupe de barres par mois.
// Table `history` : une colonne de montants par devise (par exemple « EUR » ou « Assets CHF »).
// Devises affichées : celles cochées au-dessus du graphique (lib/currencies.js, gardées sur le profil).
// Chaque devise a son échelle (currencyScales) : le premier mois de la période, toutes les barres ont la même hauteur, et
// leur écart ensuite montre de combien ton patrimoine a varié dans chaque devise. Seul l'axe de la devise principale
// (devise d'affichage) est affiché ; les montants des autres sont dans l'infobulle et le tableau.
// Choix au-dessus du graphique (`toggle`, lib/currencyAxis.js) : axes depuis 0, ou depuis le plus petit montant.

import { DataError, columnNames, requireColumns, rowsOf } from '../aggregate.js'
import { baseOption, categoryAxis, legendTop, tooltipBox, tooltipHtml, valueAxis, zoomSlider } from '../chartTheme.js'
import { axisAmountFormatter, formatMonthKey, formatMonthKeyTiny } from '../format.js'
import { blues } from '../palette.js'
import { availableCurrencies, chartCurrencies, selectedCurrencies } from '../currencies.js'
import { displayCurrency } from '../displayCurrency.js'
import { CURRENCY_AXIS_STARTS, currencyAxisStart, setCurrencyAxisStart } from '../currencyAxis.js'
import { money, monthEnds, monthsSubtitle, signedPercent, skippedNote, totalsByDate, monthlyRows } from './flowData.js'
import { t, tList } from '../../i18n/index.js'


/**
 * Échelles des devises : chacune a son axe, et le premier mois de la période a la même hauteur dans toutes les devises.
 * L'axe de référence (`ref`, celui de la devise principale) commence et finit sur des nombres ronds ; les autres ont les
 * mêmes rapports « bas de l'axe ÷ premier mois » et « haut de l'axe ÷ premier mois ». Base d'une devise : son premier
 * montant positif (le premier mois, sauf s'il manque).
 * `start` : 'zero', chaque axe part de 0 ; 'min', il part juste sous le plus petit montant de la période, rapporté à la
 * base (la devise et le mois les plus bas) : les écarts entre devises prennent toute la hauteur. La barre la plus basse
 * garde au moins une demi-graduation.
 * Renvoie [{ base, min, max }] dans l'ordre des séries.
 */
export function currencyScales(series, ref = 0, start = 'zero') {
  const bases = series.map((serie) => serie.values.find((value) => value > 0) ?? 0)
  const relative = (pick, fallback) =>
    series.map((serie, i) => (bases[i] > 0 ? pick(...serie.values) / bases[i] : fallback))
  const top = Math.max(1, ...relative(Math.max, 1))
  const bottom = start === 'min' ? Math.min(1, ...relative(Math.min, 1)) : 0
  const first = bases[ref] > 0 ? ref : bases.findIndex((base) => base > 0)
  if (first < 0) return series.map(() => ({ base: 0, min: 0, max: 1 }))
  const axis = start === 'min' ? niceRange(bases[first] * bottom, bases[first] * top) : { min: 0, max: niceStep((bases[first] * top) / SPLITS) * SPLITS }
  const [low, high] = [axis.min / bases[first], axis.max / bases[first]]
  return bases.map((base, i) =>
    base > 0 ? { base, min: base * low, max: base * high } : { base, min: 0, max: Math.max(1, ...series[i].values) },
  )
}

/**
 * Axe [min, min + SPLITS × pas] aux bornes rondes qui couvre [lo, hi], avec au moins une demi-graduation sous `lo` (la
 * barre la plus basse reste visible). Ne descend pas sous 0 quand tous les montants sont positifs.
 */
function niceRange(lo, hi) {
  let step = niceStep(Math.max(hi - lo, hi * 0.01) / (SPLITS - 1))
  for (let tries = 0; tries < 40; tries += 1) {
    let min = Math.floor((lo - step / 2) / step) * step
    if (lo >= 0) min = Math.max(0, min)
    if (min + SPLITS * step >= hi - 1e-9) return { min, max: min + SPLITS * step }
    step = niceStep(step * 1.0001) // pas rond suivant
  }
  return { min: 0, max: niceStep(hi / SPLITS) * SPLITS }
}

/** Nombre de graduations de l'axe affiché. */
const SPLITS = 5

/** Pas « rond » au moins égal à `raw` : 1, 2, 2,5, 3, 4, 5, 6 ou 8 × 10^n (assez fin pour ne pas gâcher la hauteur). */
function niceStep(raw) {
  if (!(raw > 0)) return 1
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * power >= raw - 1e-9) ?? 10
  return step * power
}

/**
 * `principal` : code de la devise principale (devise d'affichage de l'en-tête). Seul son axe est affiché, à gauche ;
 * ceux des autres devises restent invisibles, ils ne servent qu'à leur échelle. Sans elle parmi les séries : la première.
 */
export function currencyOption(months, series, principal = displayCurrency.value, start = 'zero') {
  const zoom = months.length > 30
  const shown = Math.max(0, series.findIndex((serie) => serie.code === principal))
  const scales = currencyScales(series, shown, start)
  const yAxis = series.map((serie, i) => {
    const { min, max } = scales[i]
    const scale = { show: i === shown, position: 'left', min, max, interval: (max - min) / SPLITS }
    if (i === shown) return valueAxis(axisAmountFormatter(max, serie.code), scale)
    // Axe caché : ni étiquettes ni lignes, sinon containLabel lui garderait de la place (et ECharts le mettrait à droite)
    return { type: 'value', ...scale, axisLabel: { show: false }, axisLine: { show: false }, axisTick: { show: false }, splitLine: { show: false } }
  })
  return {
    ...baseOption(),
    grid: { left: 4, right: 8, top: 40, bottom: zoom ? 44 : 8, containLabel: true },
    legend: legendTop(series.map((serie) => serie.code)),
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const index = [].concat(params)[0]?.dataIndex
        const month = months[index]
        if (!month) return ''
        return tooltipHtml(
          formatMonthKey(month.key),
          series.map((serie, i) => {
            const base = scales[i].base
            const change = base > 0 && index > 0 ? ` (${signedPercent((serie.values[index] / base - 1) * 100)})` : ''
            return { color: serie.color, label: serie.code, value: money(serie.values[index], serie.code) + change }
          }),
        )
      },
    }),
    xAxis: categoryAxis(months.map((month) => formatMonthKeyTiny(month.key))),
    yAxis,
    dataZoom: zoom ? [zoomSlider()] : undefined,
    series: series.map((serie, i) => ({
      name: serie.code,
      type: 'bar',
      yAxisIndex: i,
      barMaxWidth: 14,
      barGap: '12%',
      barCategoryGap: '35%',
      itemStyle: { color: serie.color, borderRadius: [3, 3, 0, 0] },
      data: serie.values.map((value) => Math.round(value)),
    })),
  }
}

/**
 * Vrai si tu n'as gardé qu'une devise (celle d'affichage) : le graphique répéterait « Patrimoine et tendance ». Sur Flow,
 * son cadre garde le choix des devises et une phrase à la place du graphique (`replacedBy`, ChartCard.vue). Sans choix
 * (liste vide), toutes les devises connues : graphique affiché.
 */
export const singleCurrency = () =>
  chartCurrencies.value.length > 0 && new Set([...chartCurrencies.value, displayCurrency.value]).size < 2

export default {
  slug: 'wealth-by-currency',
  replacedBy: () => (singleCurrency() ? t('flowPage.singleCurrency') : ''), // il répéterait « Patrimoine et tendance »
  amounts: true, // suit le bouton Brut / Net (lib/amounts.js)
  get title() {
    return t('charts.currency.title')
  },
  get summary() {
    return t('charts.currency.summary')
  },
  table: 'history',
  projection: true, // + le mois prochain, tiré de portfolio (wealth/projection.py)
  // Début de l'axe des montants, au-dessus du graphique (ChartCard.vue, ChartView.vue) : depuis 0 ou depuis le minimum
  toggle: {
    get label() {
      return t('charts.currency.axisStart.label')
    },
    get options() {
      return CURRENCY_AXIS_STARTS.map((value) => ({ value, label: t(`charts.currency.axisStart.${value}`) }))
    },
    value: currencyAxisStart,
    set: setCurrencyAxisStart,
    testid: 'currency-axis-start',
  },
  get explain() {
    return tList('charts.currency.explain')
  },
  get source() {
    return t('charts.currency.source')
  },

  build(table) {
    const cols = requireColumns(table, { date: ['Date'] })
    const { shown: available, more } = availableCurrencies(table)

    if (!available.length) {
      throw new DataError(
        t('charts.currency.noColumn', {
          table: table?.name ?? 'history',
          available: columnNames(table).join(', ') || t('data.none'),
        }),
      )
    }

    const rows = monthlyRows(rowsOf(table), cols.date)
    const months = monthEnds(rows, cols.date)
    if (!months.length) return { empty: t('errors.noDates', { table: 'history' }) }

    // Devises cochées, une nuance de bleu chacune (de la plus foncée à la plus claire)
    const codes = selectedCurrencies(available)
    const shades = blues(codes.length)
    const found = available.filter((item) => codes.includes(item.code))
    const series = found.map((currency, index) => {
      const totals = totalsByDate(rows, cols.date, currency.column)
      return { ...currency, color: shades[index], values: months.map((month) => totals.get(month.iso) ?? 0) }
    })
    const last = months.length - 1

    return {
      subtitle: monthsSubtitle(months, table),
      summary: t('charts.currency.a11y', {
        codes: series.map((serie) => serie.code).join(', '),
        from: formatMonthKey(months[0].key),
        to: formatMonthKey(months[last].key),
        amounts: series.map((serie) => money(serie.values[last], serie.code)).join(', '),
      }),
      option: currencyOption(months, series, displayCurrency.value, currencyAxisStart.value),
      // Choix des devises, affiché au-dessus du graphique (CurrencyPicker.vue)
      currencies: { available: available.map((item) => item.code), selected: codes, more },
      height: 360,
      table: {
        columns: [t('chart.month'), ...series.map((serie) => serie.code)],
        numeric: [false, ...series.map(() => true)],
        rows: [...months]
          .map((month, m) => [formatMonthKey(month.key), ...series.map((serie) => money(serie.values[m], serie.code))])
          .reverse(),
      },
      note: [
        t('charts.currency.columnsFound', { columns: found.map((currency) => currency.column).join(', ') }),
        skippedNote(months.skipped),
      ]
        .filter(Boolean)
        .join(' '),
    }
  },
}
