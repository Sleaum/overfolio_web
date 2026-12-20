// Graphiques de la rubrique Macro (views/Macro*Page.vue) : un indicateur, une courbe par zone (couleur et tracé de
// lib/macroBoard.js, toujours les mêmes d'une page à l'autre), et sa version tableau (DataTableView).
// Valeurs en points de pourcentage (4.25 = 4,25 %).

import { baseOption, categoryAxis, legendTop, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisPercent, formatDecimal, formatDecimal2, percentPrecise } from '../format.js'
import { formatPoints, periodLabel, ZONE_COLORS, ZONE_DASHES } from '../macroBoard.js'
import { chartInk } from '../palette.js'

const asPercent = (value) => percentPrecise(value / 100)

// Unité des valeurs : un taux (« 4,25 % »), un écart en points (« +0,70 pt » : pente de la courbe, règle de Sahm) ou un
// indice centré sur 100 (« 100,94 » : indicateur avancé, confiance ; son axe ne part pas de 0)
const WRITERS = { percent: asPercent, points: formatPoints, index: formatDecimal2 }
const AXES = { percent: axisPercent, points: formatDecimal, index: formatDecimal }

/** Couleur et tracé d'une courbe : ceux de sa zone, sauf s'ils sont donnés (`color`, `dash` : une courbe sans zone). */
const colorOf = (line) => line.color ?? ZONE_COLORS[line.zone]
const dashOf = (line) => line.dash ?? ZONE_DASHES[line.zone]

/** Périodes de toutes les courbes, sans doublon, dans l'ordre. */
function periodsOf(lines) {
  return [...new Set(lines.flatMap((line) => line.points.map(([period]) => period)))].sort()
}

/**
 * Courbes d'un indicateur, une par zone. `lines` : [{ zone, name, points: [[période, valeur]], color?, dash? }] (zones sans valeur
 * déjà écartées) ; `freq` : 'M' | 'Q' | 'A' ; `zero` : trait à 0 (écart de taux : sous 0, courbe inversée) ;
 * `reference` : { value, label } : un repère en pointillés (cible d'inflation de 2 %), son nom au bout ;
 * `unit` : 'percent' (taux), 'points' (écart) ou 'index' (indice centré sur 100).
 */
export function zoneLinesOption(lines, { freq = 'M', zero = false, reference = null, unit = 'percent' } = {}, ink = chartInk()) {
  const write = WRITERS[unit]
  const periods = periodsOf(lines)
  const values = lines.map((line) => new Map(line.points))
  const all = lines.flatMap((line) => line.points.map(([, value]) => value))
  const low = Math.min(0, ...all)
  return {
    ...baseOption(),
    grid: { left: 4, right: 16, top: 44, bottom: 8, containLabel: true },
    // Légende : le trait de chaque zone avec son tracé (icône par défaut d'une courbe, sans le rond), comme Performance
    legend: { ...legendTop(lines.map((line) => line.name), { line: true }), icon: undefined, itemWidth: 28, itemHeight: 10, itemStyle: { opacity: 0 } },
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { width: 1 } },
      formatter: (params) => {
        const index = [].concat(params)[0]?.dataIndex
        const period = periods[index]
        if (!period) return ''
        const rows = lines
          .map((line, i) => ({ line, value: values[i].get(period) }))
          .filter(({ value }) => value !== undefined)
          .map(({ line, value }) => ({ color: colorOf(line), label: line.name, value: write(value), strong: false }))
        return tooltipHtml(periodLabel(period, freq), rows)
      },
    }),
    xAxis: categoryAxis(
      periods.map((period) => periodLabel(period, freq)),
      { boundaryGap: false },
    ),
    yAxis: valueAxis(AXES[unit], unit === 'index' ? { scale: true } : low < 0 ? { min: Math.floor(low) } : {}),
    series: lines.map((line, i) => ({
      name: line.name,
      type: 'line',
      showSymbol: false,
      connectNulls: true,
      data: periods.map((period) => values[i].get(period) ?? null),
      lineStyle: { width: 2, color: colorOf(line), type: dashOf(line) },
      itemStyle: { color: colorOf(line) },
      ...((zero || reference) && i === 0
        ? {
            markLine: {
              silent: true,
              symbol: 'none',
              data: [
                ...(zero ? [{ yAxis: 0, lineStyle: { color: ink.ink2, type: 'solid', width: 1 }, label: { show: false } }] : []),
                ...(reference
                  ? [{ yAxis: reference.value, lineStyle: { color: ink.ink2, type: 'dashed', width: 1 }, label: { show: true, position: 'insideEndTop', formatter: reference.label, color: ink.ink2, fontSize: 12 } }]
                  : []),
              ],
            },
          }
        : {}),
    })),
  }
}

/** Version tableau des mêmes courbes : la période la plus récente en premier. */
export function zoneLinesTable(lines, { freq = 'M', periodTitle, unit = 'percent' }) {
  const write = WRITERS[unit]
  const periods = periodsOf(lines).reverse()
  const values = lines.map((line) => new Map(line.points))
  return {
    columns: [periodTitle, ...lines.map((line) => line.name)],
    numeric: [false, ...lines.map(() => true)],
    rows: periods.map((period) => [
      periodLabel(period, freq),
      ...values.map((map) => (map.has(period) ? write(map.get(period)) : '–')),
    ]),
  }
}

/**
 * Horloge du cycle (comme celle de l'OCDE) : chaque zone placée selon son indicateur avancé, écart à 100 en abscisse
 * (au-dessus ou en dessous de sa tendance) et variation sur un mois en ordonnée (en hausse ou en baisse), avec ses
 * derniers mois en traînée, le plus récent en gros point. Quatre quarts : expansion (en haut à droite),
 * ralentissement (en bas à droite), contraction (en bas à gauche), reprise (en haut à gauche).
 * `trails` : [{ zone, name, points: [[écart, variation, période]] }] ; `labels` : { expansion, slowdown, contraction,
 * recovery, level, change } traduits.
 */
export function cycleClockOption(trails, labels, ink = chartInk()) {
  const xs = trails.flatMap((trail) => trail.points.map(([x]) => Math.abs(x)))
  const ys = trails.flatMap((trail) => trail.points.map(([, y]) => Math.abs(y)))
  // Axes symétriques autour de la croix, arrondis : demi-point pour l'écart, 0,05 pour la variation
  const xMax = Math.ceil(Math.max(0.5, ...xs) * 1.2 * 2) / 2
  const yMax = Math.ceil(Math.max(0.1, ...ys) * 1.2 * 20) / 20
  // Nom de chaque quart, dans son coin du graphique
  const corner = (text, place) => ({ type: 'text', ...place, silent: true, style: { text, fill: ink.ink2, fontSize: 12, fontWeight: 600 } })
  return {
    ...baseOption(),
    grid: { left: 8, right: 16, top: 40, bottom: 28, containLabel: true },
    legend: { ...legendTop(trails.map((trail) => trail.name), { line: true }), icon: undefined, itemWidth: 28, itemHeight: 10, itemStyle: { opacity: 0 } },
    tooltip: tooltipBox({
      trigger: 'item',
      formatter: (params) => {
        const trail = trails[params.seriesIndex]
        const point = trail?.points[params.dataIndex]
        if (!point) return ''
        return tooltipHtml(`${trail.name} · ${periodLabel(point[2])}`, [
          { color: ZONE_COLORS[trail.zone], label: labels.level, value: formatDecimal2(100 + point[0]), strong: true },
          { label: labels.change, value: formatPoints(point[1]), strong: false },
        ])
      },
    }),
    graphic: [
      corner(labels.recovery, { left: 56, top: 48 }),
      corner(labels.expansion, { right: 24, top: 48 }),
      corner(labels.contraction, { left: 56, bottom: 52 }),
      corner(labels.slowdown, { right: 24, bottom: 52 }),
    ],
    xAxis: { ...valueAxis(formatDecimal, { min: -xMax, max: xMax }), name: labels.levelAxis, nameLocation: 'middle', nameGap: 26, nameTextStyle: { color: ink.ink2, fontSize: 12 } },
    yAxis: valueAxis(formatDecimal2, { min: -yMax, max: yMax }),
    series: trails.map((trail, i) => ({
      name: trail.name,
      type: 'line',
      data: trail.points.map(([x, y]) => [x, y]),
      lineStyle: { width: 1.5, color: ZONE_COLORS[trail.zone], type: ZONE_DASHES[trail.zone] },
      itemStyle: { color: ZONE_COLORS[trail.zone] },
      symbol: 'circle',
      symbolSize: (value, params) => (params.dataIndex === trail.points.length - 1 ? 12 : 5),
      z: 3,
      // La croix des quatre quarts : tendance (100) et variation nulle
      ...(i === 0
        ? { markLine: { silent: true, symbol: 'none', label: { show: false }, lineStyle: { color: ink.ink2, type: 'solid', width: 1 }, data: [{ xAxis: 0 }, { yAxis: 0 }] } }
        : {}),
    })),
  }
}
