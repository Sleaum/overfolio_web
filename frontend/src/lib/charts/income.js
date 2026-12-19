// Annual review : revenus de tes placements mois par mois (lib/income.js, `months` de yearIncome), en barres empilées
// par type (dividendes, loyers, intérêts, autres). Une nuance de bleu par type présent dans l'année, bien séparées,
// la plus marquée pour le premier. L'infobulle donne le détail du mois et son total. Sur téléphone, pas de légende :
// le tableau « Par type », juste dessous, donne les couleurs (INCOME_PHONE).

import { baseOption, categoryAxis, legendTop, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisAmountFormatter, formatAmount, formatMonthShort } from '../format.js'
import { blues } from '../palette.js'
import { INCOME_KINDS } from '../income.js'
import { t } from '../../i18n/index.js'

/** Types présents dans l'année (au moins un mois non nul), dans l'ordre d'INCOME_KINDS. */
export const incomeKindsOf = (income) => INCOME_KINDS.filter((kind) => income.months.some((month) => month[kind] !== 0))

/** Couleur de chaque type présent : `kinds` nuances de bleu bien séparées. */
export function incomeColors(kinds) {
  const colors = blues(kinds.length)
  return Object.fromEntries(kinds.map((kind, i) => [kind, colors[i]]))
}

/** Réglage téléphone (BaseChart `phone`) : sans légende, la grille reprend sa place. */
export const INCOME_PHONE = {
  option: (option) => ({ ...option, legend: undefined, grid: { ...option.grid, top: 12 } }),
}

/** Option ECharts : `income` est le résultat de yearIncome (au moins un revenu dans l'année). */
export function incomeMonthsOption(income) {
  const kinds = incomeKindsOf(income)
  const colors = incomeColors(kinds)
  const labels = income.months.map((_, i) => formatMonthShort(`${income.year}-${String(i + 1).padStart(2, '0')}-01`))
  const totals = income.months.map((month) => kinds.reduce((sum, kind) => sum + month[kind], 0))
  const max = Math.max(0, ...totals)
  const name = (kind) => t(`annualIncome.kinds.${kind}`)

  return {
    ...baseOption(),
    grid: { left: 4, right: 8, top: kinds.length > 1 ? 40 : 12, bottom: 4, containLabel: true },
    legend: kinds.length > 1 ? legendTop(kinds.map(name)) : undefined,
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const index = [].concat(params)[0]?.dataIndex
        if (index === undefined || !totals[index]) return ''
        const month = income.months[index]
        /** @type {import('../types.js').TooltipRow[]} */
        const rows = kinds.filter((kind) => month[kind] !== 0).map((kind) => ({ color: colors[kind], label: name(kind), value: formatAmount(month[kind]) }))
        if (rows.length > 1) rows.push({ label: t('annualIncome.monthTotal'), value: formatAmount(totals[index]), strong: true })
        return tooltipHtml(`${labels[index]} ${income.year}`, rows)
      },
    }),
    xAxis: categoryAxis(labels),
    yAxis: valueAxis(axisAmountFormatter(max)),
    series: kinds.map((kind, k) => ({
      name: name(kind),
      type: 'bar',
      stack: 'income',
      barMaxWidth: 28,
      data: income.months.map((month, i) => {
        // Le segment du haut de chaque barre a les coins arrondis
        const top = kinds.slice(k + 1).every((other) => month[other] === 0)
        return { value: month[kind] || null, itemStyle: top ? { borderRadius: [4, 4, 0, 0] } : undefined }
      }),
      itemStyle: { color: colors[kind] },
    })),
  }
}
