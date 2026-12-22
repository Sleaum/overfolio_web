// Anneau des types d'actifs : la répartition d'aujourd'hui, montrée de la même façon partout (components/AssetRing.vue) :
// Portfolio Snapshot (lib/snapshot.js), Allocation > Classic (ta répartition face aux modèles) et Plan > Allocation
// (aujourd'hui et ta cible, par catégorie). L'anneau suit l'ordre fixe des couleurs (jamais l'ordre de taille) pour que chaque type garde sa place et sa
// couleur d'une synchronisation à l'autre ; la liste à côté donne les montants, du plus gros au plus petit.

import { baseOption, tooltipBox, tooltipHtml } from '../chartTheme.js'
import { capitalize, formatAmount, percent } from '../format.js'
import { CONTEXT, FONT, assignAssetColors } from '../palette.js'
import { t } from '../../i18n/index.js'

/** Regroupe les types sans couleur libre en « Autres » et prépare les parts. */
export function assetParts(entries, total) {
  const { colors, overflow } = assignAssetColors(entries.map((entry) => entry.name))
  const folded = new Set(overflow)

  const parts = entries
    .filter((entry) => !folded.has(entry.name))
    .map((entry) => ({
      name: capitalize(entry.name),
      value: entry.value,
      share: entry.value / total,
      color: colors.get(entry.name).color,
      slot: colors.get(entry.name).slot,
    }))

  const othersValue = entries
    .filter((entry) => folded.has(entry.name))
    .reduce((sum, entry) => sum + entry.value, 0)
  if (othersValue > 0) {
    parts.push({ name: t('data.others'), value: othersValue, share: othersValue / total, color: CONTEXT, slot: 99 })
  }
  return parts
}

/**
 * Liste à côté de l'anneau : du plus gros au plus petit, montant et part du total écrits (Privacy masque les montants) ;
 * `hint` : une précision sous le nom (le type d'un sous-type, anneau par Sub Asset de Snapshot), sinon ''.
 */
export function ringLegend(parts) {
  return [...parts]
    .sort((a, b) => b.value - a.value)
    .map((part) => ({ name: part.name, hint: part.hint ?? '', color: part.color, amount: formatAmount(part.value), share: percent(part.share) }))
}

/** Lignes de détail de l'infobulle : chaque sous-groupe (titre et sous-total), puis ses positions, décalées. */
function detailRows(detail, format) {
  const rows = []
  for (const group of detail.groups) {
    if (group.label) rows.push({ label: group.label, value: format(group.amount), heading: true, gap: true })
    for (const position of group.positions) {
      rows.push({ label: position.label, value: format(position.amount), indent: Boolean(group.label), gap: !group.label && position === group.positions[0] })
    }
  }
  return rows
}

const ROW_HEIGHT = 19 // px d'une ligne de détail (12 px, interligne 1,5), marge comprise
const MAX_COLUMNS = 4

/**
 * Détail en HTML, sur plusieurs colonnes s'il est plus haut que la fenêtre : toutes les positions restent visibles
 * sans dépasser l'écran (au plus MAX_COLUMNS colonnes ; au-delà, l'infobulle défile avec la page).
 */
function detailHtml(detail, format) {
  const rows = detailRows(detail, format)
  const room = (typeof window === 'undefined' ? 800 : window.innerHeight) - 140 // titre, montant, part, marges
  const perColumn = Math.max(10, Math.floor(room / ROW_HEIGHT))
  const columns = Math.min(MAX_COLUMNS, Math.ceil(rows.length / perColumn))
  const body = tooltipHtml('', rows)
  return columns > 1 ? `<div style="column-count:${columns};column-gap:32px">${body}</div>` : body
}

/**
 * Position de l'infobulle, recalée dans la fenêtre du navigateur (ECharts ne la recale que dans le graphique) : à
 * droite du pointeur, sinon à gauche ; centrée sur lui en hauteur, sans dépasser le haut ni le bas de la fenêtre.
 * `chart()` : l'élément du graphique (donné par appendTo), pour passer des coordonnées du graphique à celles de la
 * fenêtre.
 */
function viewportPosition(chart) {
  return (point, _params, _dom, _rect, size) => {
    const box = chart()?.getBoundingClientRect()
    if (!box || typeof window === 'undefined') return [point[0] + 16, point[1] - size.contentSize[1] / 2]
    const [width, height] = size.contentSize
    const margin = 8
    const mouseX = box.left + point[0]
    const mouseY = box.top + point[1]
    let left = mouseX + 16
    if (left + width + margin > window.innerWidth) left = Math.max(margin, mouseX - 16 - width)
    const top = Math.max(margin, Math.min(mouseY - height / 2, window.innerHeight - height - margin))
    return [left - box.left, top - box.top]
  }
}

/**
 * `format` : écriture des montants (devise d'affichage ; la page de présentation passe `euro`, données fictives).
 * `details` (facultatif) : { [nom du type]: { groups: [{ label, amount, positions: [{ label, amount }] }] } }, le
 * détail complet affiché dans l'infobulle sous le montant et la part (lib/snapshot.js, typeDetails).
 */
export function donutOption(parts, total, caption = t('chart.totalAssets'), format = formatAmount, details = null) {
  const ring = [...parts].sort((a, b) => a.slot - b.slot)
  /** @type {HTMLElement | null} */
  let chartDom = null
  return {
    ...baseOption(),
    // Infobulle attachée à la page, pas au cadre du graphique : avec le détail des positions, elle est souvent plus
    // haute que l'anneau, et le cadre (420 px, défilement horizontal de BaseChart) la couperait
    tooltip: tooltipBox({
      trigger: 'item',
      confine: false,
      // Attachée à la page ; l'élément du graphique est gardé pour recaler l'infobulle dans la fenêtre
      appendTo: (dom) => {
        chartDom = dom
        return document.body
      },
      position: viewportPosition(() => chartDom),
      formatter: (p) =>
        tooltipHtml(p.name, [
          { color: p.color, label: t('chart.amount'), value: format(p.value), strong: true },
          { label: t('chart.shareOfTotal'), value: percent(p.value / total) },
        ]) + (details?.[p.name] ? detailHtml(details[p.name], format) : ''),
    }),
    title: {
      text: format(total),
      subtext: caption,
      left: 'center',
      top: 'center',
      itemGap: 4,
      textStyle: { fontSize: 22, fontWeight: 700, fontFamily: FONT },
      subtextStyle: { fontSize: 12, fontFamily: FONT },
    },
    series: [
      {
        type: 'pie',
        radius: ['62%', '88%'],
        center: ['50%', '50%'],
        startAngle: 90,
        avoidLabelOverlap: false,
        label: { show: false },
        labelLine: { show: false },
        // L'écart de 2 px entre les parts est un filet de la couleur du fond
        itemStyle: { borderWidth: 2, borderRadius: 4 },
        emphasis: { scale: true, scaleSize: 4 },
        data: ring.map((part) => ({
          name: part.name,
          value: part.value,
          itemStyle: { color: part.color },
        })),
      },
    ],
  }
}
