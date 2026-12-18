// Anneau des types d'actifs, utilisé par la page Portfolio Snapshot (SnapshotPage.vue, lib/snapshot.js).
// L'anneau suit l'ordre fixe des couleurs (jamais l'ordre de taille) pour que chaque type garde sa place et sa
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

/** Lignes de détail de l'infobulle : chaque sous-groupe (titre et sous-total), puis ses positions, décalées. */
function detailRows(detail, format) {
  const rows = []
  for (const group of detail.groups) {
    if (group.label) rows.push({ label: group.label, value: format(group.amount), heading: true, gap: true })
    for (const position of group.positions) {
      rows.push({ label: position.label, value: format(position.amount), indent: Boolean(group.label), gap: !group.label && position === group.positions[0] })
    }
  }
  if (detail.more) {
    rows.push({ label: t('snapshot.morePositions', { count: detail.more.count }, detail.more.count), value: format(detail.more.amount), gap: true })
  }
  return rows
}

/**
 * `format` : écriture des montants (devise d'affichage ; la page de présentation passe `euro`, données fictives).
 * `details` (facultatif) : { [nom du type]: { groups: [{ label, amount, positions: [{ label, amount }] }], more } },
 * le détail affiché dans l'infobulle sous le montant et la part (lib/snapshot.js, typeDetails).
 */
export function donutOption(parts, total, caption = t('chart.totalAssets'), format = formatAmount, details = null) {
  const ring = [...parts].sort((a, b) => a.slot - b.slot)
  return {
    ...baseOption(),
    // Infobulle attachée à la page, pas au cadre du graphique : avec le détail des positions, elle est souvent plus
    // haute que l'anneau, et le cadre (420 px, défilement horizontal de BaseChart) la couperait
    tooltip: tooltipBox({
      trigger: 'item',
      confine: false,
      appendTo: 'body',
      formatter: (p) =>
        tooltipHtml(p.name, [
          { color: p.color, label: t('chart.amount'), value: format(p.value), strong: true },
          { label: t('chart.shareOfTotal'), value: percent(p.value / total) },
          ...(details?.[p.name] ? detailRows(details[p.name], format) : []),
        ]),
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
