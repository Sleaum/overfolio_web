// Triangle rendement, sécurité, liquidité en bas de Snapshot (components/TriangleCard.vue).
// Chaque famille de placements a une place fixe dans le triangle : un compromis entre les trois sommets, donné en
// parts (rendement, sécurité, liquidité) qui font 1. Les lignes de portfolio sont rangées dans une famille d'après
// Asset, Sub Asset, Account et Instrument. Le barycentre est la moyenne de ces places pondérée par les montants
// (actifs bruts) : il montre vers quel sommet penche le patrimoine. Aucun montant n'est affiché.

import { findColumn, requireColumns, rowsOf, toLabel, toNumber } from '../aggregate.js'
import { monthKey } from '../dates.js'
import { classOfRow } from '../target.js'
import { amountTable } from '../amounts.js'
import { baseOption, tooltipBox, tooltipHtml } from '../chartTheme.js'
import { capitalize, formatDateLong, percent } from '../format.js'
import { CONTEXT, FONT, GOAL, NOW, assignAssetColors, chartInk } from '../palette.js'
import { t } from '../../i18n/index.js'

const HEIGHT = Math.sqrt(3) / 2

/**
 * Familles et leur place : r = rendement, s = sécurité, l = liquidité (r + s + l = 1). `side` : côté du nom, choisi
 * pour que deux noms voisins ne se chevauchent pas.
 * L'ordre sert aussi à l'affichage des familles détenues.
 */
export const FAMILIES = [
  { key: 'cash', r: 0.05, s: 0.5, l: 0.45, side: 'right' },
  { key: 'bondShort', r: 0.15, s: 0.35, l: 0.5, side: 'right' },
  { key: 'bondLong', r: 0.3, s: 0.35, l: 0.35, side: 'right' },
  { key: 'gold', r: 0.2, s: 0.5, l: 0.3, side: 'left' },
  { key: 'commodity', r: 0.35, s: 0.2, l: 0.45, side: 'right' },
  { key: 'alternative', r: 0.4, s: 0.2, l: 0.4, side: 'right' },
  { key: 'equity', r: 0.55, s: 0.05, l: 0.4, side: 'right' },
  { key: 'equityLocked', r: 0.55, s: 0.3, l: 0.15, side: 'left' },
  { key: 'realEstate', r: 0.45, s: 0.55, l: 0, side: 'left' },
  { key: 'scpi', r: 0.45, s: 0.4, l: 0.15, side: 'bottom' },
  { key: 'collectible', r: 0.65, s: 0.3, l: 0.05, side: 'left' },
  { key: 'privateEquity', r: 0.75, s: 0.1, l: 0.15, side: 'left' },
  { key: 'crypto', r: 0.75, s: 0, l: 0.25, side: 'right' },
]

/** Place d'une famille dans le repère du graphique : sécurité en bas à gauche, liquidité en bas à droite, rendement en haut. */
export function toPoint({ r, l }) {
  return [l + r / 2, r * HEIGHT]
}

const plain = (value) =>
  toLabel(value, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
const words = (text) => text.split(/[^a-z0-9]+/).filter(Boolean)
const has = (text, ...parts) => parts.some((part) => text.includes(part))
const hasWord = (text, ...list) => words(text).some((word) => list.includes(word))

// Enveloppes de retraite ou d'épargne salariale : argent bloqué (PER, PEE, PERCO…)
const LOCKED = ['per', 'perin', 'perco', 'pereco', 'pee', 'pero', 'retraite', 'retirement', '401k', 'ira']

/** Famille d'un type d'actif (texte en minuscules sans accents), ou null. */
function familyOfType(type, detail, account) {
  if (!type) return null
  if (has(type, 'deprecia', 'vehic')) return 'excluded'
  if (has(type, 'crypto', 'bitcoin')) return 'crypto'
  if (has(type, 'fonds euro')) return 'cash'
  if (has(type, 'bond', 'obligation', 'fixed income', 'treasur')) {
    return has(detail, 'short', 'court', 'monetaire', 'money market', 'tresor', 't-bill', 'tbill', 'ultra') ? 'bondShort' : 'bondLong'
  }
  if (has(type, 'scpi', 'reit', 'opci')) return 'scpi'
  if (has(type, 'real estate', 'immobilier', 'property')) return has(detail, 'scpi', 'reit', 'opci') || hasWord(detail, 'sci') ? 'scpi' : 'realEstate'
  if (has(type, 'private equity', 'capital investissement', 'non cote', 'unlisted')) return 'privateEquity'
  if (has(type, 'exotic', 'collect', 'wine') || hasWord(type, 'art', 'vin')) return 'collectible'
  if (has(type, 'managed futures', 'alternative', 'hedge')) return 'alternative'
  if (has(type, 'commodit', 'matiere', 'gold', 'precious', 'metal')) {
    const text = `${type} ${detail}`
    return has(text, 'gold', 'silver', 'argent', 'precious', 'precieux') || hasWord(text, 'or') ? 'gold' : 'commodity'
  }
  if (has(type, 'fiat', 'cash', 'livret', 'savings', 'epargne', 'monetaire', 'liquidit', 'deposit')) return 'cash'
  if (has(type, 'equity', 'stock', 'action', 'etf', 'fund', 'fonds', 'share')) {
    return hasWord(account, ...LOCKED) ? 'equityLocked' : 'equity'
  }
  return null
}

/**
 * Famille d'une ligne de portfolio : 'excluded' pour ce qui perd de la valeur (véhicules), null si inconnue.
 * Asset décide d'abord ; Sub Asset prend le relais quand Asset ne dit rien de connu.
 */
export function familyOf({ asset, subAsset = '', account = '', instrument = '' }) {
  const [type, sub, acc, inst] = [asset, subAsset, account, instrument].map(plain)
  const detail = `${sub} ${inst} ${acc}`
  return familyOfType(type, detail, acc) ?? familyOfType(sub, detail, acc)
}

/**
 * Familles détenues, barycentre et types laissés de côté, selon le bouton Brut / Net (lib/amounts.js) :
 * - brut ('gross') : actifs seuls, sans les dettes ;
 * - net ('net') : actifs moins les dettes de chaque ligne ; une famille dont les dettes dépassent les actifs
 *   (total net négatif ou nul) n'a pas de place dans le triangle : elle est écartée et nommée (`dropped`).
 * Les montants servent aux parts et au barycentre ; ils ne sortent pas de cette fonction.
 */
export function buildTriangle(portfolio, mode = 'gross') {
  const cols = requireColumns(portfolio, { asset: ['Asset'], value: ['Assets Master Currency'] })
  const column = (names) => findColumn(portfolio.columns, names)
  const sub = column(['Sub Asset'])
  const account = column(['Account', 'Envelope'])
  const instrument = column(['Instrument'])

  const families = new Map() // clé -> { value, types: Map(type -> montant) }
  const excluded = new Set()
  const unknown = new Set()
  for (const row of rowsOf(amountTable(portfolio, mode === 'net' ? 'net' : 'gross'))) {
    const value = toNumber(row[cols.value])
    if (!value) continue
    const asset = toLabel(row[cols.asset], t('data.unknown'))
    const key = familyOf({
      asset,
      subAsset: sub ? row[sub] : '',
      account: account ? row[account] : '',
      instrument: instrument ? row[instrument] : '',
    })
    if (key === 'excluded') {
      excluded.add(capitalize(asset))
      continue
    }
    if (!key) {
      unknown.add(capitalize(asset))
      continue
    }
    const family = families.get(key) ?? { value: 0, types: new Map() }
    family.value += value
    family.types.set(asset.toLowerCase(), (family.types.get(asset.toLowerCase()) ?? 0) + value)
    families.set(key, family)
  }

  // En net, une famille à total négatif ou nul est écartée (même règle que l'anneau des types d'actifs)
  const dropped = []
  for (const [key, family] of families) {
    if (family.value > 0) continue
    families.delete(key)
    dropped.push(familyName(key))
  }
  const total = [...families.values()].reduce((sum, family) => sum + family.value, 0)
  if (!(total > 0)) return { empty: true, excluded: [...excluded], unknown: [...unknown], dropped }

  // Couleur d'une famille : celle de son type d'actif le plus gros (mêmes couleurs que l'anneau)
  const allTypes = [...new Set([...families.values()].flatMap((family) => [...family.types.keys()]))]
  const { colors } = assignAssetColors(allTypes)
  const points = FAMILIES.map((family) => {
    const held = families.get(family.key)
    if (!held) return { ...family, share: 0, held: false, color: CONTEXT, types: [] }
    const types = [...held.types.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name)
    return { ...family, share: held.value / total, held: true, color: colors.get(types[0])?.color ?? CONTEXT, types: types.map(capitalize) }
  })

  const weighted = (axis) => points.reduce((sum, point) => sum + Number(point[axis]) * point.share, 0)
  const barycenter = { r: weighted('r'), s: weighted('s'), l: weighted('l') }
  return { points, barycenter, excluded: [...excluded], unknown: [...unknown], dropped }
}

// Famille d'une classe des modèles (cible « par classes »), quand la feuille n'en détient pas
const CLASS_FAMILY = {
  equity: 'equity', equityValue: 'equity', smallValue: 'equity', equityIntl: 'equity', emerging: 'equity', privateEquity: 'privateEquity',
  bondsLong: 'bondLong', bondsMid: 'bondLong', bondsIndexed: 'bondLong', cash: 'cash', gold: 'gold', commodities: 'commodity',
  realEstate: 'realEstate', trend: 'alternative', longVol: 'alternative', crypto: 'crypto',
}

/** Moyenne des places pondérée par `weights` ({ famille: poids }), ou null sans poids. */
function average(weights) {
  const total = Object.values(weights).reduce((sum, value) => sum + value, 0)
  if (!(total > 0)) return null
  const mean = (axis) => FAMILIES.reduce((sum, family) => sum + Number(family[axis]) * (weights[family.key] ?? 0), 0) / total
  return { r: mean('r'), s: mean('s'), l: mean('l') }
}

/**
 * Barycentre de la cible de Plan > Allocation ({ basis, types, classes } en %), ou null si elle ne fait pas 100 %. La
 * part d'une catégorie va aux familles où `portfolio` la détient (une matière première gardée en or reste en or, des
 * actions sur un PER restent bloquées) ; sinon à sa famille habituelle. Les catégories sans famille sont ignorées.
 */
export function targetBarycenter(portfolio, target) {
  const basis = target?.basis === 'classes' ? 'classes' : 'types'
  const shares = Object.entries(target?.[basis] ?? {}).filter(([, share]) => Number(share) > 0)
  if (Math.abs(shares.reduce((sum, [, share]) => sum + Number(share), 0) - 100) > 0.5) return null
  const cols = requireColumns(portfolio, { asset: ['Asset'], value: ['Assets Master Currency'] })
  const [sub, account, instrument] = [['Sub Asset'], ['Account', 'Envelope'], ['Instrument']].map((names) => findColumn(portfolio.columns, names))
  const held = new Map() // catégorie -> { famille: montant }
  for (const row of rowsOf(amountTable(portfolio, 'net'))) {
    const value = toNumber(row[cols.value])
    const asset = toLabel(row[cols.asset], '')
    if (!(value > 0) || !asset) continue
    const family = familyOf({ asset, subAsset: sub ? row[sub] : '', account: account ? row[account] : '', instrument: instrument ? row[instrument] : '' })
    if (!family || family === 'excluded') continue
    const category = basis === 'classes' ? classOfRow(asset, sub ? row[sub] : '') : asset.trim().toLowerCase()
    const families = held.get(category) ?? {}
    families[family] = (families[family] ?? 0) + value
    held.set(category, families)
  }
  const weights = {}
  for (const [category, share] of shares) {
    const usual = basis === 'classes' ? CLASS_FAMILY[category] : familyOf({ asset: category })
    const families = held.get(category) ?? (usual && usual !== 'excluded' ? { [usual]: 1 } : {})
    const total = Object.values(families).reduce((sum, value) => sum + value, 0)
    for (const [family, value] of Object.entries(families)) weights[family] = (weights[family] ?? 0) + (Number(share) * value) / total
  }
  return average(weights)
}

/**
 * Chemin du barycentre avant `asOf` (date des positions), d'après les relevés de `history` : le dernier relevé de chaque
 * année, ou, avec moins de deux années, celui de chacun des 12 derniers mois. [{ iso, r, s, l }], du plus ancien au plus
 * récent ; les lignes sans actif (objectifs) ne comptent pas.
 */
export function trianglePath(history, asOf) {
  if (!history || !asOf || !findColumn(history.columns, ['Date']) || !findColumn(history.columns, ['Asset'])) return []
  const date = findColumn(history.columns, ['Date'])
  const asset = findColumn(history.columns, ['Asset'])
  const rows = history.rows.filter((row) => row[date] && row[asset] && monthKey(row[date]) < monthKey(asOf))
  const lastBy = (period) => {
    const last = new Map()
    for (const row of rows) if (!(last.get(period(row[date])) >= row[date])) last.set(period(row[date]), row[date])
    return [...last.values()].sort()
  }
  const years = lastBy((iso) => iso.slice(0, 4)).filter((iso) => iso.slice(0, 4) < asOf.slice(0, 4))
  const dates = years.length >= 2 ? years : lastBy(monthKey).slice(-12)
  return dates.flatMap((iso) => {
    const model = buildTriangle({ ...history, rows: rows.filter((row) => row[date] === iso) }, 'net')
    return model.empty ? [] : [{ iso, ...model.barycenter }]
  })
}

/** Ce qu'il faut changer pour aller du barycentre à la cible : « plus de sécurité, moins de liquidité », ou ''. */
export function movesText(from, to) {
  const gaps = [
    { name: 'return', gap: to.r - from.r },
    { name: 'safety', gap: to.s - from.s },
    { name: 'liquidity', gap: to.l - from.l },
  ]
  return gaps
    .filter(({ gap }) => Math.abs(gap) >= 0.01)
    .sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))
    .map(({ name, gap }) => t(gap > 0 ? 'triangle.more' : 'triangle.less', { axis: t(`triangle.axes.${name}`) }))
    .join(', ')
}

/** Nom affiché d'une famille. */
export const familyName = (key) => t(`triangle.families.${key}`)

/** Phrase du barycentre : « rendement 42 %, sécurité 33 %, liquidité 25 % ». */
export function barycenterText({ r, s, l }) {
  return t('triangle.barycenterParts', { r: percent(r), s: percent(s), l: percent(l) })
}

// Largeur d'un caractère de 12 px, en unités du graphique (grille de 720 px pour 1,62 unité) : sert à estimer la
// place des noms pour poser celui du barycentre là où il ne gêne aucun autre nom ni aucun point.
const CHAR = 6.5 / 444
const OFFSET = { right: [1, 0], left: [-1, 0], top: [0, 1], bottom: [0, -1] }

/** Côté du nom du barycentre : celui dont le texte reste le plus loin des points et des noms des familles. */
export function barycenterSide(model, name = t('triangle.barycenter'), marks = []) {
  const [x, y] = toPoint(model.barycenter)
  const half = (name.length * CHAR) / 2
  const obstacles = [...marks] // en plus des familles : autre losange, chemin
  for (const point of model.points) {
    const [px, py] = toPoint(point)
    obstacles.push([px, py])
    const width = familyName(point.key).length * CHAR
    const [dx, dy] = OFFSET[point.side]
    // Trois repères le long du nom : début, milieu, fin
    for (const step of [0.1, 0.5, 1]) {
      obstacles.push(dy ? [px + (step - 0.5) * width, py + dy * 0.04] : [px + dx * (0.02 + step * width), py])
    }
  }
  const score = (side) => {
    const [dx, dy] = OFFSET[side]
    const centre = dy ? [x, y + dy * 0.045] : [x + dx * (0.03 + half), y]
    const marks = dy ? [[centre[0] - half, centre[1]], centre, [centre[0] + half, centre[1]]] : [[centre[0] - half, y], centre, [centre[0] + half, y]]
    // L'écart vertical compte double : les noms sont plus larges que hauts
    return Math.min(...marks.flatMap(([mx, my]) => obstacles.map(([ox, oy]) => Math.hypot(mx - ox, 2 * (my - oy)))))
  }
  return ['right', 'bottom', 'left', 'top'].reduce((best, side) => (score(side) > score(best) + 1e-9 ? side : best), 'right')
}

export function triangleOption(model, ink = chartInk(), { shareKey = 'triangle.share', showAll = false, target = null, path = [] } = {}) {
  const corners = [
    { name: t('triangle.return'), value: [0.5, HEIGHT], position: 'top' },
    { name: t('triangle.safety'), value: [0, 0], position: 'bottom' },
    { name: t('triangle.liquidity'), value: [1, 0], position: 'bottom' },
  ]
  const label = (point) => ({
    show: true,
    position: point.side,
    distance: 8,
    fontSize: 12,
    fontFamily: FONT,
    color: point.held ? ink.ink : ink.ink2,
    formatter: point.held ? `${familyName(point.key)} · ${percent(point.share)}` : familyName(point.key),
  })
  const shown = model.points.filter((point) => point.held || showAll)
  const center = toPoint(model.barycenter)
  const wanted = target ? toPoint(target) : null
  // Deux losanges proches : un nom de chaque côté ; sinon chacun là où il gêne le moins
  const close = wanted && Math.hypot(wanted[0] - center[0], wanted[1] - center[1]) < 0.08
  // Le chemin et les traits entre les points, que les noms évitent aussi
  const trail = [...path.map(toPoint), ...(path.length ? [center] : [])]
  const along = (from, to) => [0.25, 0.5, 0.75].map((step) => [from[0] + (to[0] - from[0]) * step, from[1] + (to[1] - from[1]) * step])
  const marks = [...trail, ...trail.slice(1).flatMap((point, i) => along(trail[i], point)), ...(wanted ? along(center, wanted) : [])]
  const nowSide = close
    ? wanted[0] > center[0] ? 'left' : 'right'
    : barycenterSide({ ...model, points: shown }, t('triangle.now'), [...marks, ...(wanted ? [wanted] : [])])
  const targetSide = close ? (nowSide === 'left' ? 'right' : 'left') : target && barycenterSide({ points: shown, barycenter: target }, t('triangle.target'), [...marks, center])
  const diamond = (kind, value, side, name, color, hollow) => ({
    kind,
    value,
    symbol: 'diamond',
    symbolSize: 18,
    itemStyle: hollow ? { color: 'transparent', borderColor: color, borderWidth: 3 } : { color, borderColor: ink.surface, borderWidth: 2 },
    label: { show: true, position: side, distance: 8, fontSize: 12, fontWeight: 600, color, formatter: name },
  })
  const shares = (title, place) =>
    tooltipHtml(title, [
      { label: t('triangle.return'), value: percent(place.r) },
      { label: t('triangle.safety'), value: percent(place.s) },
      { label: t('triangle.liquidity'), value: percent(place.l) },
    ])

  return {
    ...baseOption(),
    grid: { top: 30, bottom: 30, left: 'center', width: 720, height: 420 },
    xAxis: { type: 'value', min: -0.31, max: 1.31, show: false },
    yAxis: { type: 'value', min: -0.04, max: HEIGHT + 0.04, show: false },
    tooltip: tooltipBox({
      trigger: 'item',
      formatter: (params) => {
        const data = params.data ?? {}
        if (data.kind === 'barycenter') return shares(t('triangle.now'), model.barycenter)
        if (data.kind === 'target') return shares(t('triangle.target'), target)
        if (data.kind === 'past') return shares(formatDateLong(data.place.iso), data.place)
        if (data.kind !== 'family') return ''
        const point = data.point
        if (!point.held) return tooltipHtml(familyName(point.key), [{ label: t('triangle.notHeld'), value: '' }])
        return tooltipHtml(familyName(point.key), [
          { color: point.color, label: point.types.join(', '), value: t(shareKey, { share: percent(point.share) }), strong: true },
        ])
      },
    }),
    series: [
      {
        type: 'line',
        silent: true,
        z: 1,
        symbol: 'none',
        animation: false,
        lineStyle: { color: ink.axis, width: 1 },
        data: [[0, 0], [1, 0], [0.5, HEIGHT], [0, 0]],
      },
      {
        type: 'scatter',
        silent: true,
        symbolSize: 0,
        z: 2,
        data: corners.map((corner) => ({
          value: corner.value,
          label: { show: true, position: corner.position, distance: 10, fontSize: 14, fontWeight: 600, color: ink.ink, formatter: corner.name },
        })),
      },
      {
        type: 'scatter',
        z: 3,
        data: shown.map((point) => ({
          kind: 'family',
          point,
          value: toPoint(point),
          symbolSize: point.held ? 10 + 26 * Math.sqrt(point.share) : 9,
          itemStyle: point.held
            ? { color: point.color, borderColor: ink.surface, borderWidth: 1 }
            : { color: 'transparent', borderColor: CONTEXT, borderWidth: 1, borderType: 'dashed' },
          label: label(point),
        })),
      },
      // Évolution : le chemin des anciens barycentres jusqu'à aujourd'hui
      ...(path.length
        ? [
            { type: 'line', silent: true, z: 2, symbol: 'none', animation: false, lineStyle: { color: NOW, width: 1.5, opacity: 0.6 }, data: [...path.map(toPoint), center] },
            {
              type: 'scatter',
              z: 4,
              data: path.map((place, i) => ({
                kind: 'past',
                place,
                value: toPoint(place),
                symbolSize: 6,
                itemStyle: { color: NOW, opacity: 0.6 },
                // L'année du point le plus ancien, pour dire d'où part le chemin
                label: { show: i === 0, position: 'left', fontSize: 11, color: ink.ink2, formatter: place.iso.slice(0, 4) },
              })),
            },
          ]
        : []),
      ...(wanted
        ? [{ type: 'line', silent: true, z: 2, symbol: 'none', animation: false, lineStyle: { color: GOAL, width: 1.5, type: 'dashed' }, data: [center, wanted] }]
        : []),
      {
        type: 'scatter',
        z: 5,
        data: [
          diamond('barycenter', center, nowSide, t('triangle.now'), NOW, false),
          ...(wanted ? [diamond('target', wanted, targetSide, t('triangle.target'), GOAL, true)] : []),
        ],
      },
    ],
  }
}

/**
 * Le triangle sur téléphone (BaseChart.vue, `phone.option`) : ramené à la largeur de l'écran, il n'a plus la place
 * d'écrire le nom de chaque famille ; seules celles que tu détiens gardent le leur (les autres se lisent au survol).
 */
export function trianglePhone(option) {
  return {
    ...option,
    series: [].concat(option.series ?? []).map((serie) =>
      serie?.type === 'scatter'
        ? {
            ...serie,
            data: (serie.data ?? []).map((item) =>
              item?.kind === 'family'
                ? {
                    ...item,
                    // Nom sur deux lignes au besoin, pour ne pas sortir de l'écran
                    label: { ...item.label, show: Boolean(item.point?.held), fontSize: 11, distance: 6, width: 92, overflow: 'break', lineHeight: 13 },
                  }
                : item?.label
                  ? { ...item, label: { ...item.label, fontSize: Math.min(item.label.fontSize ?? 12, 12) } }
                  : item,
            ),
          }
        : serie,
    ),
  }
}
