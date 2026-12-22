// Graphiques sur téléphone : sous PHONE_WIDTH px de large, BaseChart.vue passe l'option par forWidth(), qui la
// remet en page pour tenir dans l'écran, sans défilement horizontal (seules les cartes de chaleur, des grilles de cases
// comme un tableau, gardent une largeur minimale) :
// - la légende du haut (legendTop) passe sous le graphique, sur une ligne qui défile, et rend sa place au graphique ;
// - les petits graphiques (Flow, Tes crédits) s'empilent sur une colonne ;
// - un graphique en barres verticales qui le demande (spec.phone.horizontal) passe en barres horizontales, plus haut ;
// - une grille de taille fixe (le triangle de Plan > Allocation) est ramenée à la largeur de l'écran ;
// - un diagramme de flux (Budget) resserre sa marge et ses noms ;
// - des barres trop fines pour leur filet de séparation (couleur du fond) le perdent, sinon le filet les cache.
// Les options de lib/charts/ n'en savent rien : elles restent écrites pour un écran large.

/** Largeur (px) sous laquelle un graphique prend sa mise en page « téléphone ». */
export const PHONE_WIDTH = 560

/** Clé de l'option où les petits graphiques rangent leur mise en page (lib/charts/flowAssets.js) ; retirée avant le dessin. */
export const PANELS = '_panels'

const LEGEND_LINE = 28 // hauteur d'une ligne de légende sous le graphique
const ZOOM_HEIGHT = 36 // curseur de zoom (zoomSlider) et sa marge
const MARGIN = 16

const isSlider = (zoom) => [].concat(zoom ?? []).some((item) => item?.type === 'slider')

/** Arrondis d'une barre verticale ([haut gauche, haut droite, bas droite, bas gauche]) pour la même barre couchée. */
function rotateRadius(radius) {
  return Array.isArray(radius) && radius.length === 4 ? [radius[3], radius[0], radius[1], radius[2]] : radius
}

/** Barres verticales -> horizontales : axes échangés, catégories de haut en bas, arrondis tournés. */
function toHorizontal(option) {
  const category = option.xAxis
  const value = option.yAxis
  if (!category || Array.isArray(category) || category.type !== 'category' || !value || Array.isArray(value)) return null
  const series = [].concat(option.series ?? []).map((serie) =>
    serie?.type !== 'bar'
      ? serie
      : {
          ...serie,
          data: (serie.data ?? []).map((item) =>
            item && typeof item === 'object' && item.itemStyle?.borderRadius
              ? { ...item, itemStyle: { ...item.itemStyle, borderRadius: rotateRadius(item.itemStyle.borderRadius) } }
              : item,
          ),
        },
  )
  return { ...option, xAxis: value, yAxis: { ...category, inverse: true }, series }
}

/** Petits graphiques empilés sur une colonne : titres et grilles repositionnés, hauteur totale. */
function stackPanels(option) {
  const layout = option[PANELS]
  const grids = [].concat(option.grid ?? [])
  const titles = [].concat(option.title ?? [])
  const step = layout.title + layout.panel + layout.gap
  return {
    option: {
      ...option,
      title: titles.map((title, i) => ({ ...title, left: '0%', top: i * step })),
      grid: grids.map((grid, i) => ({ ...grid, left: '0%', width: '100%', top: i * step + layout.title })),
    },
    height: grids.length * step,
  }
}

/** Légende du haut (legendTop : top 0) sous le graphique, sur une ligne qui défile ; la grille récupère la place. */
function legendBelow(option) {
  const { legend, grid } = option
  if (!legend || Array.isArray(legend) || legend.top !== 0 || legend.show === false) return option
  if (!grid || Array.isArray(grid) || typeof grid.top !== 'number' || typeof grid.bottom !== 'number') return option
  const lines = legend.textStyle?.rich ? 2 : 1 // légende de « Variation par sous-type » : nom et total
  const below = isSlider(option.dataZoom) ? ZOOM_HEIGHT : 0
  const { top: _top, ...rest } = legend
  return {
    ...option,
    legend: { ...rest, type: 'scroll', bottom: below, left: 0, right: 0, pageIconSize: 11 },
    grid: { ...grid, top: Math.min(grid.top, MARGIN), bottom: grid.bottom + lines * LEGEND_LINE },
  }
}

/** Grille de taille fixe plus large que l'écran (triangle) : ramenée à la largeur, proportions gardées. */
function fitGrid(option, height, width) {
  const { grid } = option
  if (!grid || Array.isArray(grid) || typeof grid.width !== 'number' || grid.width <= width - MARGIN) return { option, height }
  const ratio = (width - MARGIN) / grid.width
  const gridHeight = typeof grid.height === 'number' ? Math.round(grid.height * ratio) : grid.height
  const saved = typeof grid.height === 'number' ? grid.height - gridHeight : 0
  return { option: { ...option, grid: { ...grid, width: width - MARGIN, height: gridHeight } }, height: Math.max(160, height - saved) }
}

/** Diagramme de flux : moins de marge à droite, noms plus petits et coupés. */
function narrowSankey(option) {
  const series = [].concat(option.series ?? [])
  if (!series.some((serie) => serie?.type === 'sankey')) return option
  return {
    ...option,
    series: series.map((serie) =>
      serie?.type === 'sankey'
        ? { ...serie, right: Math.min(serie.right ?? 0, 92), nodeGap: 10, label: { ...serie.label, fontSize: 11, width: 84, overflow: 'truncate' } }
        : serie,
    ),
  }
}

/** Barres plus fines que THIN_BAR px : sans filet de séparation (un filet de 2 px de chaque côté les effacerait). */
const THIN_BAR = 8
function thinBars(option, width) {
  const series = [].concat(option.series ?? [])
  const axis = [].concat(option.xAxis ?? [])[0]
  const count = axis?.type === 'category' ? (axis.data?.length ?? 0) : 0
  if (!count || !series.some((serie) => serie?.type === 'bar' && serie.itemStyle?.borderWidth)) return option
  if ((width / count) * 0.7 >= THIN_BAR) return option
  return {
    ...option,
    series: series.map((serie) =>
      serie?.type === 'bar' && serie.itemStyle?.borderWidth ? { ...serie, itemStyle: { ...serie.itemStyle, borderWidth: 0 } } : serie,
    ),
  }
}

/**
 * Option et hauteur d'un graphique pour une largeur d'écran `width` (px). Au-delà de PHONE_WIDTH, l'option est rendue
 * telle quelle (sans la clé PANELS). `phone` : réglages du graphique pour le téléphone (spec.phone) :
 * { horizontal: true, rowHeight } pour passer des barres verticales en horizontales, `rowHeight` px par catégorie ;
 * { option: (option) => option } pour une retouche propre au graphique (le triangle n'écrit que les familles détenues).
 */
export function forWidth(option, height, width, phone = null) {
  if (!option || typeof option !== 'object') return { option, height }
  const { [PANELS]: layout, ...clean } = option
  if (!(width > 0) || width >= PHONE_WIDTH) return { option: clean, height }

  let result = { option: clean, height }
  if (layout) result = stackPanels(option)
  if (phone?.horizontal) {
    const swapped = toHorizontal(result.option)
    if (swapped) {
      const rows = swapped.yAxis.data?.length ?? 0
      result = { option: swapped, height: Math.max(result.height, rows * (phone.rowHeight ?? 40) + 96) }
    }
  }
  const { [PANELS]: _layout, ...withoutLayout } = result.option
  let next = typeof phone?.option === 'function' ? phone.option(withoutLayout) : withoutLayout
  next = legendBelow(next)
  next = narrowSankey(next)
  next = thinBars(next, width)
  return fitGrid(next, result.height, width)
}
