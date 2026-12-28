// Your plan, carte Retraite, « Ce que tu toucherais au total » : mois par mois (abscisse), le total touché depuis chaque âge de
// départ (ordonnée), en trait plein, et ce total placé au fur et à mesure au rendement choisi, en pointillés, de la
// même couleur (pensionCurves de lib/firePensions.js). Une nuance de bleu par âge, du plus jeune (la plus marquée) au
// plus âgé, la même qu'il soit affiché ou non ; les âges affichés se choisissent par des cases à cocher au-dessus du
// graphique (components/plan/PensionCurves.vue, pastilles : pensionColors), d'où l'absence de légende.
// Deux âges affichés : un trait vertical descend de chaque croisement jusqu'à l'abscisse, plein pour le total touché, en
// pointillés pour le total placé, avec l'âge où le départ tardif rattrape l'autre.

import { axisLabelStyle, baseOption, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { curveCrossing } from '../firePensions.js'
import { axisAmountFormatter, formatAmount, formatMonthKey } from '../format.js'
import { blues, chartInk } from '../palette.js'
import { t } from '../../i18n/index.js'

/** Couleur de chaque âge de départ (par âge), dans l'ordre des courbes, affichées ou non. */
export function pensionColors(curves) {
  const colors = blues(curves.length)
  return Object.fromEntries(curves.map((curve, k) => [curve.age, colors[k]]))
}

/** « 78 ans et 8 mois ». */
export function ageText(value) {
  const months = Math.round(value * 12)
  const age = Math.floor(months / 12)
  return months % 12 ? t('firePensions.crossing.ageMonths', { age, months: months % 12 }) : t('firePensions.chart.age', { age })
}

/** Croisements de deux âges affichés : { total, invested } (curveCrossing, ou null) ; null s'il n'y a pas deux âges. */
export function pensionCrossings(data, hidden = []) {
  const shown = data.curves.filter((curve) => !hidden.includes(curve.age))
  if (shown.length !== 2) return null
  return { ages: shown.map((curve) => curve.age), total: curveCrossing(data, shown, 'total'), invested: curveCrossing(data, shown, 'invested') }
}

/** Traits verticaux des croisements, avec leur âge au pied : { total, invested } -> options de série ECharts. */
function crossingMarks(data, crossings, ink) {
  const found = ['total', 'invested'].filter((key) => crossings?.[key]).sort((a, b) => crossings[a].index - crossings[b].index)
  const last = data.months.length - 1
  // Le premier âge s'écrit à gauche de son trait, le second à droite, sauf au bord du graphique ; du même côté, l'un au-dessus de l'autre
  const sides = found.map((key, k) => {
    const place = crossings[key].index / last
    if (place < 0.2) return 'right'
    if (place > 0.8) return 'left'
    return k === 0 ? 'left' : 'right'
  })
  return Object.fromEntries(
    found.map((key, k) => {
      const { index, value, age } = crossings[key]
      const month = data.months[index]
      const lift = k === 1 && sides[0] === sides[1] ? 32 : 12
      return [
        key,
        {
          markLine: {
            silent: true,
            symbol: 'none',
            label: { show: false },
            lineStyle: { color: ink.ink2, width: 1.5, type: key === 'total' ? 'solid' : [6, 4] },
            data: [[{ coord: [month, value] }, { coord: [month, 0] }]],
          },
          markPoint: {
            silent: true,
            symbol: 'circle',
            itemStyle: { color: ink.ink2 },
            label: { show: false },
            data: [
              { coord: [month, value], symbolSize: 7 },
              {
                coord: [month, 0],
                symbolSize: 0,
                label: { show: true, position: sides[k], distance: 6, offset: [0, -lift], color: ink.ink, fontWeight: 600, fontSize: 12, backgroundColor: ink.surface, padding: [2, 3], formatter: () => ageText(age) },
              },
            ],
          },
        },
      ]
    }),
  )
}

/**
 * `data` : résultat de pensionCurves ; `yieldRate` : rendement des sommes placées (pour les infobulles) ; `hidden` :
 * âges à ne pas tracer.
 */
export function firePensionsOption(data, yieldRate, ink = chartInk(), hidden = []) {
  const colors = pensionColors(data.curves)
  const shown = data.curves.filter((curve) => !hidden.includes(curve.age))
  const name = (age) => t('firePensions.chart.age', { age })
  const firstYear = Number(data.months[0].slice(0, 4))
  const years = data.months.length / 12
  const step = years > 30 ? 5 : years > 15 ? 2 : 1
  const max = Math.max(1, ...shown.flatMap((curve) => [...curve.total, ...curve.invested].filter((v) => v !== null)))
  const marks = crossingMarks(data, pensionCrossings(data, hidden), ink)
  const line = (curve, key) => ({
    name: name(curve.age),
    type: 'line',
    showSymbol: false,
    connectNulls: false,
    lineStyle: { width: key === 'total' ? 2.5 : 1.5, type: key === 'total' ? 'solid' : [6, 4], color: colors[curve.age] },
    itemStyle: { color: colors[curve.age] },
    emphasis: { focus: 'series' },
    data: curve[key],
    // Portés par la courbe du départ tardif, une seule fois
    ...(curve === shown.at(-1) ? marks[key] : {}),
  })
  return {
    ...baseOption(),
    grid: { left: 8, right: 16, top: 16, bottom: 8, containLabel: true },
    tooltip: tooltipBox({
      trigger: 'axis',
      formatter: (params) => {
        const index = [].concat(params)[0]?.dataIndex ?? 0
        const age = data.firstAge + index / 12
        const rows = shown
          .filter((curve) => curve.total[index] !== null)
          .map((curve) => ({
            color: colors[curve.age],
            label: name(curve.age),
            value: t('firePensions.chart.row', { total: formatAmount(curve.total[index]), invested: formatAmount(curve.invested[index]) }),
          }))
        return tooltipHtml(t('firePensions.chart.tooltipTitle', { date: formatMonthKey(data.months[index]), age: Math.floor(age) }), [
          ...rows,
          { label: t('firePensions.chart.legendNote', { rate: yieldRate }), value: '', gap: true },
        ])
      },
    }),
    xAxis: {
      type: 'category',
      data: data.months,
      boundaryGap: false,
      axisTick: { show: false },
      axisLabel: {
        ...axisLabelStyle,
        // Une étiquette en janvier, toutes les `step` années pour qu'elles ne se chevauchent pas
        interval: (index, value) => value.endsWith('-01') && (Number(value.slice(0, 4)) - firstYear) % step === 0,
        hideOverlap: true,
        formatter: (value) => value.slice(0, 4),
      },
    },
    yAxis: valueAxis(axisAmountFormatter(max)),
    series: shown.flatMap((curve) => [line(curve, 'total'), line(curve, 'invested')]),
    textStyle: { color: ink.ink2 },
  }
}
