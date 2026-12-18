// Briques ECharts communes : mêmes axes, mêmes filets, mêmes infobulles sur tous les graphiques.
// Règles appliquées : marques fines, filets de 1 px pleins et discrets, texte en encre (jamais en couleur de série).
// Aucune couleur ici : celles du mode actif viennent du thème ECharts (lib/echartsThemes.js).

import { esc } from './format.js'
import { FONT } from './palette.js'

const labelStyle = { fontSize: 12, fontFamily: FONT }

// Encres du HTML des infobulles : variables CSS du mode actif (tailwind.config.js, depuis lib/theme.js)
const HTML_INK = 'rgb(var(--c-ink))'
const HTML_INK_2 = 'rgb(var(--c-ink-2))'

/** Options de base : police, durées d'animation (coupées par BaseChart si « réduire les animations »). */
export function baseOption() {
  return {
    textStyle: { fontFamily: FONT },
    animationDuration: 700,
    animationDurationUpdate: 300,
    animationEasing: 'cubicOut',
  }
}

/** Pastille de couleur d'une infobulle. */
export function swatch(color) {
  return (
    `<span style="display:inline-block;width:10px;height:10px;border-radius:3px;` +
    `background:${color};margin-right:8px;vertical-align:-1px"></span>`
  )
}

/**
 * Contenu d'une infobulle : un titre puis des lignes « étiquette ... valeur ».
 * Les textes viennent de la feuille : ils sont échappés.
 * @param {string} title
 * @param {import('./types.js').TooltipRow[]} rows
 */
// Ligne : { label, value, color?, strong? (valeur en gras), heading? (libellé en gras : titre d'un sous-groupe),
// indent? (décalée, valeur en maigre : détail d'un sous-groupe), gap? (espace avant : début d'un sous-groupe) }
export function tooltipHtml(title, rows) {
  const head = title
    ? `<div style="font-weight:600;color:${HTML_INK};margin-bottom:6px">${esc(title)}</div>`
    : ''
  const body = rows
    .map(
      (row) =>
        `<div style="display:flex;justify-content:space-between;gap:24px;line-height:${row.indent ? '1.5;font-size:12px' : '1.7'}` +
        `${row.gap ? ';margin-top:6px' : ''}${row.indent ? ';padding-left:14px' : ''}">` +
        `<span style="color:${row.heading ? HTML_INK : HTML_INK_2}${row.heading ? ';font-weight:600' : ''}">` +
        `${row.color ? swatch(row.color) : ''}${esc(row.label)}</span>` +
        `<span style="font-weight:${row.strong ? 700 : row.indent ? 400 : 600};font-variant-numeric:tabular-nums;color:${HTML_INK}">` +
        `${esc(row.value)}</span></div>`,
    )
    .join('')
  return head + body
}

/** Cadre de l'infobulle : filet fin, marges ; fond, couleurs, coins arrondis et ombre viennent du thème. */
export function tooltipBox(extra = {}) {
  return {
    confine: true,
    borderWidth: 1,
    padding: [10, 14],
    textStyle: { fontSize: 13, fontFamily: FONT },
    ...extra,
  }
}

/** Légende : en haut à gauche, pastilles carrées (ou petit trait pour une courbe). */
export function legendTop(data, { line = false } = {}) {
  return {
    data,
    top: 0,
    left: 0,
    icon: 'roundRect',
    itemWidth: line ? 16 : 12,
    itemHeight: line ? 3 : 12,
    itemGap: 20,
    textStyle: { fontSize: 13, fontFamily: FONT },
  }
}

/** Axe de catégories (noms, mois…). */
export function categoryAxis(data, extra = {}) {
  return {
    type: 'category',
    data,
    axisTick: { show: false },
    axisLabel: { ...labelStyle, hideOverlap: true },
    ...extra,
  }
}

/** Axe de valeurs : sans trait, filets pleins de 1 px. */
export function valueAxis(formatter, extra = {}) {
  return {
    type: 'value',
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { ...labelStyle, formatter },
    splitLine: { lineStyle: { width: 1, type: 'solid' } },
    ...extra,
  }
}

/** Curseur de zoom discret, utile seulement quand il y a beaucoup de points. */
export function zoomSlider() {
  return {
    type: 'slider',
    height: 16,
    bottom: 4,
    fillerColor: 'rgba(26, 115, 232, 0.12)', // couleur fixe : bleu des séries, lisible dans les deux modes
    handleSize: 14,
    brushSelect: false,
    showDetail: false,
  }
}

export const axisLabelStyle = labelStyle
