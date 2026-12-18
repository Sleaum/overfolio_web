// Portfolio Flow : tes crédits, en brut comme en net. Le capital restant dû de chaque prêt mois par mois (un petit
// graphique par prêt, chacun à son échelle : assetsPanelsOption de flowAssets.js), et la liste du capital restant dû
// au dernier mois (`bars`, sous le graphique : ChartCard.vue, ChartView.vue), ce qu'affichait « Tes dettes » de Snapshot.
// Table `history` : la dette de chaque ligne (« Liabilities Master Currency », ou la colonne EUR négative des anciens
// relevés) en valeur positive (lib/amounts.js, mode 'debt'), regroupée par prêt (colonne Instrument, sinon le type
// d'actif). Le dernier mois est celui de tes positions actuelles (portfolio), quand il est ajouté.

import { findColumn, requireColumns, rowsOf, toNumber } from '../aggregate.js'
import { formatAmount, formatDateLong } from '../format.js'
import { NEGATIVE } from '../palette.js'
import { assetPanels, assetsPanelsOption, panelsHeight } from './flowAssets.js'
import { assetMonthly, assetMonthlyNote, assetMonthlyTable, monthsSubtitle } from './flowData.js'
import { t, tList } from '../../i18n/index.js'

/** Capital restant dû par prêt au dernier mois : [{ name, value, share }], du plus gros au plus petit. */
export function lastBalances(model) {
  const last = model.months.length - 1
  const total = model.totals[last] ?? 0
  if (last < 0 || !(total > 0)) return []
  return model.series
    .map((serie, s) => ({ name: serie.label, value: model.values[s][last], share: model.values[s][last] / total }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value)
}

export default {
  slug: 'debts-by-asset', // adresse gardée (favoris) : le graphique est maintenant par prêt
  amounts: 'debt', // la table arrive avec les dettes seules, en positif (lib/amounts.js), en brut comme en net
  get title() {
    return t('charts.debts.title')
  },
  get summary() {
    return t('charts.debts.summary')
  },
  table: 'history',
  projection: true, // + le mois prochain, tiré de portfolio (wealth/projection.py)
  minWidth: 720,
  get explain() {
    return tList('charts.debts.explain')
  },
  get source() {
    return t('charts.debts.source')
  },

  build(table) {
    const cols = requireColumns(table, { date: ['Date'], asset: ['Asset'], value: ['Assets Master Currency'] })
    const rows = rowsOf(table)
    if (!rows.some((row) => toNumber(row[cols.value]) > 0)) return { empty: t('charts.debts.none') }
    const loan = findColumn(table.columns, ['Instrument']) ?? cols.asset // un prêt par ligne, sinon par type d'actif
    const model = assetMonthly(rows, cols.date, loan, cols.value)
    if (!model.months.length) return { empty: t('charts.debts.none') }
    const last = model.months.length - 1
    // Le dernier mois, recopié de portfolio par le serveur, est daté du mois prochain : la date des positions à la place
    const projection = table.projection
    const lastIso = model.months[last].iso
    const when =
      projection?.date && projection.source_date && lastIso === projection.date
        ? formatDateLong(projection.source_date)
        : formatDateLong(lastIso)
    return {
      subtitle: monthsSubtitle(model.months, table),
      summary: t('charts.debts.a11y', { count: model.series.length, date: when, total: formatAmount(model.totals[last]) }),
      option: assetsPanelsOption(model),
      height: panelsHeight(assetPanels(model).length),
      table: assetMonthlyTable(model, (s, m) => formatAmount(model.values[s][m])),
      bars: {
        title: t('charts.debts.barsTitle', { date: when, total: formatAmount(model.totals[last]) }),
        items: lastBalances(model),
        color: NEGATIVE,
      },
      note: assetMonthlyNote(model),
    }
  },
}
