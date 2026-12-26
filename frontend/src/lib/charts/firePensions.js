// Your plan, carte Retraite, « Ce que tu toucherais au total » : mois par mois (abscisse), le total touché depuis chaque âge de
// départ (ordonnée), en trait plein, et ce total placé au fur et à mesure au rendement choisi, en pointillés, de la
// même couleur (pensionCurves de lib/firePensions.js). Une nuance de bleu par âge, du plus jeune (la plus marquée) au
// plus âgé, la même qu'il soit affiché ou non ; les âges affichés se choisissent par des cases à cocher au-dessus du
// graphique (components/plan/PensionCurves.vue, pastilles : pensionColors), d'où l'absence de légende.

import { axisLabelStyle, baseOption, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisAmountFormatter, formatAmount, formatMonthKey } from '../format.js'
import { blues, chartInk } from '../palette.js'
import { t } from '../../i18n/index.js'

/** Couleur de chaque âge de départ (par âge), dans l'ordre des courbes, affichées ou non. */
export function pensionColors(curves) {
  const colors = blues(curves.length)
  return Object.fromEntries(curves.map((curve, k) => [curve.age, colors[k]]))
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
  const line = (curve, key) => ({
    name: name(curve.age),
    type: 'line',
    showSymbol: false,
    connectNulls: false,
    lineStyle: { width: key === 'total' ? 2.5 : 1.5, type: key === 'total' ? 'solid' : [6, 4], color: colors[curve.age] },
    itemStyle: { color: colors[curve.age] },
    emphasis: { focus: 'series' },
    data: curve[key],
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
