// Graphiques de Models > Estate (views/ModelsEstatePage.vue), montants dans la devise d'affichage :
// - droits selon le nombre d'enfants : la même succession avec 1 à 5 enfants (taxByChildren de lib/estate.js), droits
//   en barres (ton nombre d'enfants dans une autre nuance) et taux réel en courbe grise, sur un second axe ;
// - par actif : ce qui est dans la succession, hors succession et à part, empilé par type d'actif ;
// - calendrier de donations : le cumul donné sans droits, année par année, empilé par bénéficiaire ;
// - deux générations : ce qui reste et les droits payés, aujourd'hui, après ta succession, après celle de tes enfants.

import { baseOption, categoryAxis, legendTop, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisAmountFormatter, axisPercent, formatAmount, percent } from '../format.js'
import { BLUE, CONTEXT, NAVY, NEGATIVE, assignAssetColors, blues, chartInk } from '../palette.js'
import { t } from '../../i18n/index.js'

/** `rows` : [{ count, tax, rate, perChild }] (montants déjà dans la devise d'affichage) ; `mine` : ton nombre d'enfants. */
export function estateChildrenOption(rows, mine, ink = chartInk()) {
  const taxName = t('estatePage.children.tax')
  const rateName = t('estatePage.children.rate')
  const max = Math.max(...rows.map((row) => row.tax ?? 0), 1)
  const maxRate = Math.max(...rows.map((row) => row.rate ?? 0), 0.01)
  return {
    ...baseOption(),
    grid: { left: 8, right: 8, top: 40, bottom: 8, containLabel: true },
    legend: legendTop([taxName, rateName]),
    tooltip: tooltipBox({
      trigger: 'axis',
      formatter: (params) => {
        const row = rows[params[0]?.dataIndex ?? 0]
        return tooltipHtml(t('estatePage.children.count', { count: row.count }, row.count), [
          { color: BLUE, label: taxName, value: formatAmount(row.tax ?? 0), strong: true },
          { color: CONTEXT, label: rateName, value: percent(row.rate ?? 0) },
          { label: t('estatePage.children.perChild'), value: formatAmount(row.perChild ?? 0) },
        ])
      },
    }),
    xAxis: categoryAxis(rows.map((row) => t('estatePage.children.count', { count: row.count }, row.count))),
    yAxis: [
      valueAxis(axisAmountFormatter(max), { min: 0 }),
      valueAxis(axisPercent, { min: 0, max: Math.min(100, Math.ceil(maxRate * 20) * 5), splitLine: { show: false } }),
    ],
    series: [
      {
        name: taxName,
        type: 'bar',
        barMaxWidth: 48,
        itemStyle: { color: BLUE, borderRadius: [4, 4, 0, 0] },
        data: rows.map((row) => ({ value: row.tax ?? 0, itemStyle: { color: row.count === mine ? NAVY : BLUE } })),
      },
      {
        name: rateName,
        type: 'line',
        yAxisIndex: 1,
        symbolSize: 7,
        lineStyle: { width: 2, color: CONTEXT },
        itemStyle: { color: CONTEXT, borderColor: ink.surface, borderWidth: 2 },
        data: rows.map((row) => (row.rate === null ? null : row.rate * 100)),
      },
    ],
    textStyle: { color: ink.ink2 },
  }
}

/**
 * Par actif : une barre par groupe (dans la succession, hors succession, régime à part), empilée par type d'actif aux
 * couleurs du site (assignAssetColors). `groups` : [{ key, label, items: [{ asset, value }] }] (devise d'affichage).
 */
export function estateAssetsOption(groups, ink = chartInk()) {
  const assets = [...new Set(groups.flatMap((group) => group.items.map((item) => item.asset)))]
  const { colors } = assignAssetColors(assets)
  const ordered = assets.sort((a, b) => (colors.get(a)?.slot ?? 99) - (colors.get(b)?.slot ?? 99))
  const totals = groups.map((group) => group.items.reduce((sum, item) => sum + item.value, 0))
  const max = Math.max(...totals, 1)
  return {
    ...baseOption(),
    grid: { left: 8, right: 16, top: 40, bottom: 8, containLabel: true },
    legend: legendTop(ordered),
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const index = params[0]?.dataIndex ?? 0
        const group = groups[index]
        const rows = group.items
          .slice()
          .sort((a, b) => b.value - a.value)
          .map((item) => ({ color: colors.get(item.asset)?.color ?? CONTEXT, label: item.asset, value: formatAmount(item.value) }))
        return tooltipHtml(group.label, [...rows, { label: t('estatePage.assets.chartTotal'), value: formatAmount(totals[index]), strong: true, gap: true }])
      },
    }),
    yAxis: categoryAxis(groups.map((group) => group.label), { inverse: true }),
    xAxis: valueAxis(axisAmountFormatter(max), { min: 0 }),
    series: ordered.map((asset) => ({
      name: asset,
      type: 'bar',
      stack: 'total',
      barMaxWidth: 36,
      itemStyle: { color: colors.get(asset)?.color ?? CONTEXT },
      data: groups.map((group) => group.items.filter((item) => item.asset === asset).reduce((sum, item) => sum + item.value, 0) || null),
    })),
    textStyle: { color: ink.ink2 },
  }
}

/**
 * Calendrier de donations : ce que tu as donné sans droits, en cumul, année par année, empilé par bénéficiaire.
 * `byYear` : [{ year, values: { clé: cumul } }] (devise d'affichage) ; `people` : [{ key, label }].
 */
export function estateGiftsOption(byYear, people, ink = chartInk()) {
  const colors = blues(people.length)
  const totals = byYear.map((row) => people.reduce((sum, person) => sum + (row.values[person.key] ?? 0), 0))
  const max = Math.max(...totals, 1)
  return {
    ...baseOption(),
    grid: { left: 8, right: 16, top: 40, bottom: 8, containLabel: true },
    legend: legendTop(people.map((person) => person.label), { line: true }),
    tooltip: tooltipBox({
      trigger: 'axis',
      formatter: (params) => {
        const index = params[0]?.dataIndex ?? 0
        const row = byYear[index]
        return tooltipHtml(String(row.year), [
          ...people.map((person, k) => ({ color: colors[k], label: person.label, value: formatAmount(row.values[person.key] ?? 0) })),
          { label: t('estatePage.gifts.chartTotal'), value: formatAmount(totals[index]), strong: true, gap: true },
        ])
      },
    }),
    xAxis: categoryAxis(byYear.map((row) => String(row.year)), { boundaryGap: false }),
    yAxis: valueAxis(axisAmountFormatter(max), { min: 0 }),
    series: people.map((person, k) => ({
      name: person.label,
      type: 'line',
      stack: 'total',
      step: 'end',
      showSymbol: false,
      lineStyle: { width: 1.5, color: colors[k] },
      itemStyle: { color: colors[k] },
      areaStyle: { color: colors[k], opacity: 0.25 },
      data: byYear.map((row) => row.values[person.key] ?? 0),
    })),
    textStyle: { color: ink.ink2 },
  }
}

/**
 * Deux générations : aujourd'hui, après ta succession, après celle de tes enfants ; en barres empilées, ce qui reste
 * (bleu) et les droits payés (rouge). `gen` : twoGenerations de lib/estateDurability.js (devise d'affichage).
 */
export function estateGenerationsOption(gen, labels, ink = chartInk()) {
  const netName = t('estatePage.durability.chartNet')
  const taxName = t('estatePage.durability.chartTax')
  const nets = [gen.today, gen.first.net, gen.second.net]
  const taxes = [0, gen.first.tax, gen.first.tax + gen.second.tax]
  const max = Math.max(...nets.map((value, k) => value + taxes[k]), 1)
  return {
    ...baseOption(),
    grid: { left: 8, right: 16, top: 40, bottom: 8, containLabel: true },
    legend: legendTop([netName, taxName]),
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const k = params[0]?.dataIndex ?? 0
        return tooltipHtml(labels[k], [
          { color: BLUE, label: netName, value: formatAmount(nets[k]), strong: true },
          { color: NEGATIVE, label: taxName, value: formatAmount(taxes[k]) },
        ])
      },
    }),
    xAxis: categoryAxis(labels),
    yAxis: valueAxis(axisAmountFormatter(max), { min: 0 }),
    series: [
      { name: netName, type: 'bar', stack: 'total', barMaxWidth: 56, itemStyle: { color: BLUE }, data: nets },
      { name: taxName, type: 'bar', stack: 'total', barMaxWidth: 56, itemStyle: { color: NEGATIVE, borderRadius: [4, 4, 0, 0] }, data: taxes },
    ],
    textStyle: { color: ink.ink2 },
  }
}
