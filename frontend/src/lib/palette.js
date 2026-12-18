import { CHART_COLORS, COLORS } from './theme.js'

import { useTheme } from '../composables/useTheme.js'
import { saveProfile } from './api.js'
import { readPreference, writePreference } from './preferences.js'
import { createProfileSetting } from './profileSetting.js'

// Couleurs des graphiques, dans l'esprit des couleurs Google :
// - types d'actifs : une teinte vive par type (ASSET_SWATCHES), choisie type par type sous le menu de GoogleSheet ;
// - tout le reste : des nuances de bleu (BLUES), du plus foncé au plus clair ;
// - montants négatifs (baisses, sorties, dettes) : des couleurs chaudes de la même famille (NEGATIVE, NEGATIVE_2).
// Deux familles qui ne se croisent pas : le sens (hausse en bleu, baisse en rouge, second montant négatif en orange)
// et les catégories (types d'actifs, enveloppes, ETF). Aucun type d'actif ne prend d'office le rouge ou l'orange
// (SENSE_HUES) ; les ETF de comparaison sont en gris, en pointillés (BENCHMARK_COLOR, BENCHMARK_DASHES).

/** Nuances de bleu, de la plus foncée à la plus claire. */
export const BLUES = [
  '#174ea6', // 1 bleu nuit
  '#185abc',
  '#1967d2',
  '#1a73e8', // 4 bleu principal
  '#4285f4',
  '#669df6',
  '#8ab4f8',
  '#aecbfa', // 8 bleu pâle
]

/** Bleu principal : une seule série, une ligne, une carte. */
export const BLUE = BLUES[3]
/** Bleu nuit : repère posé sur du bleu (tendance, objectif, bulles de la carte). */
export const NAVY = BLUES[0]
/** Bleu pâle : barres sous une ligne de tendance. */
export const PALE_BLUE = BLUES[6]

/** Montants négatifs : rouge (baisse, sortie, dette), orange (second montant négatif, comme les impôts). */
export const NEGATIVE = '#d93025'
export const NEGATIVE_2 = '#e8710a'

/**
 * ETF de comparaison de la page Performance (lib/benchmarks.js) : tous en gris (la série de contexte, CONTEXT), en
 * pointillés, pour ne reprendre ni une couleur de type d'actif ni celle du sens ; ta performance reste en bleu plein.
 * Chaque ETF a son tracé, toujours le même (lineStyle.type d'ECharts), que la légende reprend.
 */
export const BENCHMARK_DASHES = {
  msciWorld: 'dashed',
  sp500: 'dotted',
  nasdaq100: [10, 4, 2, 4],
  acwi: [16, 5],
  cac40: [3, 7],
}

/** Nuances de rouge, de la plus foncée à la plus claire : montants négatifs de plusieurs séries (une par série). */
export const REDS = [
  '#a50e0e',
  '#b31412',
  '#c5221f',
  '#d93025', // NEGATIVE
  '#ea4335',
  '#ee675c',
  '#f28b82',
  '#f6aea9',
]

/** `count` nuances de rouge, comme blues() : la série i a son bleu (hausse) et son rouge (baisse). */
export function reds(count) {
  const n = Math.max(1, Math.min(count, REDS.length))
  if (n === 1) return [NEGATIVE]
  return Array.from({ length: n }, (_, i) => REDS[Math.round((i * (REDS.length - 1)) / (n - 1))])
}

/**
 * `count` nuances de bleu bien séparées, de la plus foncée à la plus claire (au plus BLUES.length).
 * La première catégorie (la plus grosse) est la plus foncée.
 */
export function blues(count) {
  const n = Math.max(1, Math.min(count, BLUES.length))
  if (n === 1) return [BLUE]
  return Array.from({ length: n }, (_, i) => BLUES[Math.round((i * (BLUES.length - 1)) / (n - 1))])
}

// Série de contexte (courbes secondaires, « Autres », ETF de comparaison)
export const CONTEXT = '#898781'
export const BENCHMARK_COLOR = CONTEXT

/**
 * Surfaces, encres et ombres des graphiques dans un mode ('light' ou 'dark'), tirées de lib/theme.js (seule source).
 * Les thèmes ECharts (lib/echartsThemes.js) en sont faits ; un graphique n'y fait appel lui-même que pour une couleur
 * que le thème ne donne pas (texte en encre plutôt qu'en gris, filet de la couleur du fond autour d'un texte…).
 */
export function chartInk(mode = useTheme().isDark.value ? 'dark' : 'light') {
  return {
    surface: COLORS.paper[mode],
    ink: COLORS.ink[mode],
    ink2: COLORS['ink-2'][mode],
    grid: COLORS.line[mode],
    axis: COLORS['line-strong'][mode],
    hoverShade: CHART_COLORS.hoverShade[mode],
    tooltipShadow: CHART_COLORS.tooltipShadow[mode],
  }
}

export const FONT =
  'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'

// Types d'actifs : une couleur par type, la même dans l'anneau, dans les barres empilées et partout ailleurs.
// ASSET_ORDER fixe l'ordre d'affichage des types habituels.
export const ASSET_ORDER = [
  'public equity',
  'real estate',
  'fiat',
  'crypto',
  'commodity',
  'managed futures',
  'exotic',
  'depreciating',
]

/**
 * Teintes proposées pour les types d'actifs : 8 teintes Google, plus brun et ardoise (bleu-gris), en vif puis en clair.
 * Le rouge et l'orange restent au choix, mais aucun type ne les prend d'office : ce sont les couleurs du sens.
 */
export const ASSET_SWATCHES = [
  { hue: 'blue', light: false, color: '#1a73e8' },
  { hue: 'red', light: false, color: '#d93025' },
  { hue: 'yellow', light: false, color: '#f9ab00' },
  { hue: 'green', light: false, color: '#1e8e3e' },
  { hue: 'orange', light: false, color: '#e8710a' },
  { hue: 'pink', light: false, color: '#e52592' },
  { hue: 'purple', light: false, color: '#9334e6' },
  { hue: 'cyan', light: false, color: '#12b5cb' },
  { hue: 'brown', light: false, color: '#8d6e63' },
  { hue: 'slate', light: false, color: '#607d8b' },
  { hue: 'blue', light: true, color: '#8ab4f8' },
  { hue: 'red', light: true, color: '#f28b82' },
  { hue: 'yellow', light: true, color: '#fdd663' },
  { hue: 'green', light: true, color: '#81c995' },
  { hue: 'orange', light: true, color: '#fcad70' },
  { hue: 'pink', light: true, color: '#ff8bcb' },
  { hue: 'purple', light: true, color: '#c58af9' },
  { hue: 'cyan', light: true, color: '#78d9ec' },
  { hue: 'brown', light: true, color: '#bcaaa4' },
  { hue: 'slate', light: true, color: '#b0bec5' },
]

/** Teintes du sens (baisse en rouge, second montant négatif en orange) : jamais données d'office à un type d'actif. */
export const SENSE_HUES = new Set(['red', 'orange'])

const swatch = (hue) => ASSET_SWATCHES.find((s) => s.hue === hue && !s.light).color

/**
 * Couleur par défaut des types habituels, hors teintes du sens : real estate en brun (autrefois l'orange des impôts),
 * depreciating en ardoise (autrefois le rouge des baisses). Une couleur choisie sous GoogleSheet passe avant.
 */
export const ASSET_DEFAULTS = {
  'public equity': swatch('blue'),
  'real estate': swatch('brown'),
  fiat: swatch('green'),
  crypto: swatch('yellow'),
  commodity: swatch('cyan'),
  'managed futures': swatch('purple'),
  exotic: swatch('pink'),
  depreciating: swatch('slate'),
}

const keyOf = (name) => String(name ?? '').trim().toLowerCase()
const SWATCH_COLORS = new Set(ASSET_SWATCHES.map((s) => s.color))

/** Garde seulement les couleurs proposées : { type en minuscules: couleur }. */
function validChoices(value) {
  return Object.fromEntries(
    Object.entries(value && typeof value === 'object' ? value : {})
      .map(([name, color]) => [keyOf(name), String(color).toLowerCase()])
      .filter(([name, color]) => name && SWATCH_COLORS.has(color)),
  )
}

const setting = createProfileSetting({ field: 'asset_colors', default: () => ({}), validate: validChoices })

/**
 * Couleurs choisies sous le menu de GoogleSheet : { 'crypto': '#f9ab00', … } (clé = type en minuscules).
 * Gardées en base, sur le profil (GET / PUT /api/profile/) : celui du compte connecté, sinon celui du site.
 * Chargées au démarrage et à chaque connexion ou déconnexion (lib/profile.js) ; enregistrement et retour en arrière :
 * lib/profileSetting.js. Réactif : les graphiques se recalculent quand une couleur change.
 */
export const assetColorChoices = setting.value

/** Dernière erreur d'enregistrement ou de chargement des couleurs (message déjà traduit), sinon ''. */
export const assetColorError = setting.error

/**
 * Réglage des couleurs pour lib/profile.js. Les couleurs gardées par le navigateur avant le passage en base sont
 * recopiées sur le profil s'il n'en a pas encore, puis effacées du navigateur.
 */
export const assetColorsSetting = {
  ...setting,
  async applyProfile(profile, account) {
    const legacy = readLegacyChoices()
    if (Object.keys(legacy).length) {
      if (!Object.keys(validChoices(profile?.asset_colors)).length) profile = await saveProfile({ asset_colors: legacy })
      writePreference('assetColors', null)
    }
    await setting.applyProfile(profile, account)
  },
}

function readLegacyChoices() {
  try {
    return validChoices(JSON.parse(readPreference('assetColors') ?? '{}'))
  } catch {
    return {}
  }
}

/**
 * Donne la couleur `color` au type `name`. Si un autre type de `names` l'avait déjà, il prend l'ancienne
 * couleur de `name` : deux types ne se retrouvent jamais avec la même couleur.
 */
export function setAssetColor(name, color, names) {
  if (!SWATCH_COLORS.has(color)) return
  const { colors } = assignAssetColors(names)
  const previous = colors.get(name)?.color
  const next = { ...assetColorChoices.value, [keyOf(name)]: color }
  for (const other of names) {
    if (keyOf(other) !== keyOf(name) && colors.get(other)?.color === color && SWATCH_COLORS.has(previous)) {
      next[keyOf(other)] = previous
    }
  }
  setting.set(next)
}

/** Revient aux couleurs par défaut. */
export function resetAssetColors() {
  setting.set({})
}

/**
 * Attribue une couleur à chaque type d'actif présent.
 * Couleur choisie dans le menu, sinon couleur par défaut du type ; un type inconnu prend une teinte restée libre
 * (ni choisie, ni réservée à un type habituel, ni rouge ni orange : les couleurs du sens) ; s'il n'en reste plus, il est signalé dans `overflow`
 * (à regrouper en « Autres », gris). `slot` donne l'ordre d'affichage.
 */
export function assignAssetColors(names) {
  const choices = assetColorChoices.value
  const orderOf = new Map(ASSET_ORDER.map((key, index) => [key, index]))
  const colors = new Map()
  const unknown = []
  // Teintes déjà prises : celles des types habituels et celles choisies
  const taken = new Set([...Object.values(ASSET_DEFAULTS), ...Object.values(choices)])

  for (const name of names) {
    const key = keyOf(name)
    const color = choices[key] ?? ASSET_DEFAULTS[key]
    if (color) colors.set(name, { slot: orderOf.get(key) ?? ASSET_ORDER.length, color })
    else unknown.push(name)
  }

  // Teintes libres pour un type inconnu : ni prises, ni du sens (rouge, orange)
  const free = ASSET_SWATCHES.filter((s) => !SENSE_HUES.has(s.hue))
    .map((s) => s.color)
    .filter((color) => !taken.has(color))
  const overflow = []
  const sorted = [...new Set(unknown)].sort((a, b) => a.localeCompare(b, 'fr'))
  sorted.forEach((name, index) => {
    const color = free.shift()
    if (color === undefined) {
      overflow.push(name)
      colors.set(name, { slot: -1, color: CONTEXT })
    } else {
      colors.set(name, { slot: ASSET_ORDER.length + 1 + index, color })
    }
  })

  // Les types connus mais choisis à la main gardent leur place ; un type inconnu avec une couleur choisie va à la suite
  for (const [name, entry] of colors) {
    if (entry.slot === ASSET_ORDER.length) colors.set(name, { ...entry, slot: ASSET_ORDER.length + 1 + sorted.length })
  }

  return { colors, overflow }
}

// Nuances d'une couleur de type d'actif (page Models : sous-classes d'une même famille dans les camemberts)

/** Mélange `hex` avec du blanc (`amount` > 0) ou du noir (`amount` < 0), de 0 à 1. */
export function shade(hex, amount) {
  const target = amount < 0 ? 0 : 255
  const t = Math.min(Math.abs(amount), 1)
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return `#${channels.map((c) => Math.round(c + (target - c) * t).toString(16).padStart(2, '0')).join('')}`
}

/**
 * Texte lisible posé sur `hex` : encre foncée sur une couleur claire, blanc sur une couleur foncée. Le même dans les
 * deux modes, puisque la couleur du fond, elle, ne change pas.
 */
export function textOn(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return luminance > 0.55 ? COLORS.ink.light : '#ffffff'
}

/**
 * Dessins des portefeuilles modèles (components/models/PortfolioIcon.vue), en formes pleines : teintes Google de
 * ASSET_SWATCHES et nuances de BLUES et REDS, plus quelques teintes propres aux objets dessinés (café, bois, glace).
 * Les mêmes en clair et en sombre : chaque forme a sa couleur, sans contour.
 */
export const ILLUSTRATION = {
  blue: swatch('blue'),
  paleBlue: BLUES[6],
  ice: '#d2e3fc', // pente de la boule de neige
  red: swatch('red'),
  darkRed: REDS[0],
  paleRed: REDS[7],
  palestRed: '#fce8e6',
  yellow: swatch('yellow'),
  paleYellow: '#fdd663',
  amber: '#e37400',
  brown: '#7a4a12',
  coffee: '#4e2c0b',
  green: swatch('green'),
  lightGreen: '#81c995',
  darkGreen: '#0d652d',
  purple: swatch('purple'),
  darkPurple: '#681da8',
  orange: swatch('orange'),
  darkOrange: '#b06000',
  teal: '#007b83',
  paleTeal: '#e4f7fb',
  gray: CONTEXT,
  darkGray: '#5f6368',
  silver: '#bdc1c6',
  paleGray: '#dadce0',
}
