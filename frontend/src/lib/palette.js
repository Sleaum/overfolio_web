import { CHART_COLORS, COLORS, SERIES_COLORS } from './theme.js'

import { useTheme } from '../composables/useTheme.js'
import { saveProfile } from './api.js'
import { readPreference, writePreference } from './preferences.js'
import { createProfileSetting } from './profileSetting.js'

// Couleurs des graphiques, dans l'esprit des couleurs Google :
// - types d'actifs : une teinte vive par type (ASSET_SWATCHES), choisie type par type sous le menu de GoogleSheet ;
// - tout le reste : des nuances de bleu (BLUES), de la plus marquée à la plus discrète ;
// - montants négatifs (baisses, sorties, dettes) : des couleurs chaudes de la même famille (NEGATIVE, NEGATIVE_2).
// Deux familles qui ne se croisent pas : le sens (hausse en bleu, baisse en rouge, second montant négatif en orange)
// et les catégories (types d'actifs, enveloppes, ETF). Aucun type d'actif ne prend d'office le rouge ou l'orange
// (SENSE_HUES) ; les ETF de comparaison sont en gris, en pointillés (BENCHMARK_COLOR, BENCHMARK_DASHES).
//
// Clair et sombre : les bleus, les rouges et l'orange des séries viennent de lib/theme.js (SERIES_COLORS), une
// jumelle sombre pour chaque couleur claire. Les graphiques sont construits avec les couleurs claires (constantes
// ci-dessous) ; en sombre, BaseChart.vue passe l'option par forMode(), qui remplace chaque couleur claire par sa
// jumelle (dans l'option, les infobulles et les couleurs calculées). Une pastille hors ECharts passe par seriesColor().
// Toutes atteignent 3:1 sur le fond de leur mode ; un texte posé sur une couleur prend l'encre ou le blanc, celui
// qui contraste le plus (textOn, 4,5:1 visé), et un texte « dans » la couleur d'une série reste en encre, avec une
// pastille (infobulles : chartTheme.tooltipHtml).

/** Nuances de bleu, de la plus marquée (la plus foncée en clair) à la plus discrète, toutes à 3:1 sur le blanc. */
export const BLUES = SERIES_COLORS.blues.light

/** Bleu principal : une seule série, une ligne, une carte. */
export const BLUE = BLUES[4]
/** Bleu nuit : repère posé sur du bleu (tendance, objectif, bulles de la carte). */
export const NAVY = BLUES[2]
/** Bleu discret : barres sous une ligne de tendance. */
export const PALE_BLUE = BLUES[7]

/** Maintenant (bleu plein) et objectif ou cible (violet, évidé ou en pointillés) : la même paire sur tout le site. */
export const NOW = SERIES_COLORS.now.light[0]
export const GOAL = SERIES_COLORS.goal.light[0]
/** Part des dépenses payée par la pension (Your plan) : le violet de la palette. */
export const PENSION = GOAL

/** Montants négatifs : rouge (baisse, sortie, dette), orange (second montant négatif, comme les impôts). */
export const NEGATIVE = SERIES_COLORS.reds.light[5]
export const NEGATIVE_2 = SERIES_COLORS.orange.light[0]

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

const [BITCOIN, GOLD, CORN, BIG_MAC, BRENT] = SERIES_COLORS.assetLines.light

/**
 * Actifs de « Patrimoine par devise » (lib/chartAssets.js) : une couleur et un tracé (lineStyle.type d'ECharts) par
 * courbe, toujours les mêmes. Ce graphique n'a ni montant négatif ni type d'actif : l'orange y est celui du bitcoin.
 */
export const ASSET_LINES = {
  bitcoin: { color: BITCOIN, dash: 'solid' },
  gold: { color: GOLD, dash: [12, 4] },
  corn: { color: CORN, dash: [2, 3] },
  bigmac: { color: BIG_MAC, dash: [10, 3, 2, 3] },
  brent: { color: BRENT, dash: [5, 3] },
}

/** Nuances de rouge, de la plus marquée à la plus discrète : montants négatifs de plusieurs séries (une par série). */
export const REDS = SERIES_COLORS.reds.light

/** `count` nuances de rouge, comme blues() : la série i a son bleu (hausse) et son rouge (baisse). */
export function reds(count) {
  const n = Math.max(1, Math.min(count, REDS.length))
  if (n === 1) return [NEGATIVE]
  return Array.from({ length: n }, (_, i) => REDS[Math.round((i * (REDS.length - 1)) / (n - 1))])
}

/**
 * `count` nuances de bleu bien séparées, de la plus marquée à la plus discrète (au plus BLUES.length).
 * La première catégorie (la plus grosse) est la plus marquée : la plus foncée en clair, la plus claire en sombre.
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

/* ---------- Clair et sombre : conversion des couleurs des séries ---------- */

/** Mode actif ('light' ou 'dark') ; lu dans un computed, il le fait recalculer quand on bascule. */
export function currentMode() {
  return useTheme().isDark.value ? 'dark' : 'light'
}

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

// Couleur claire (minuscules) -> jumelle sombre, au même rang de SERIES_COLORS ; même table en canaux « r,g,b »
const DARK_OF = new Map(
  Object.values(SERIES_COLORS).flatMap((pair) => pair.light.map((light, i) => [light.toLowerCase(), pair.dark[i]])),
)
const DARK_RGB = new Map([...DARK_OF].map(([light, dark]) => [channels(light).join(','), channels(dark)]))

/** Couleur d'une série dans un mode : sa jumelle sombre en sombre, elle-même sinon (et toute autre couleur). */
export function seriesColor(color, mode = currentMode()) {
  if (mode !== 'dark' || typeof color !== 'string') return color
  return DARK_OF.get(color.toLowerCase()) ?? color
}

const HEX = /#[0-9a-f]{6}\b/gi
const RGB = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(,\s*[\d.]+\s*)?\)/gi

/** Texte (couleur seule, ou HTML d'une infobulle) dont chaque couleur de série claire passe à sa jumelle sombre. */
export function seriesText(text, mode = currentMode()) {
  if (mode !== 'dark' || typeof text !== 'string' || !(text.includes('#') || text.includes('rgb'))) return text
  return text
    .replace(HEX, (hex) => DARK_OF.get(hex.toLowerCase()) ?? hex)
    .replace(RGB, (all, r, g, b, alpha) => {
      const dark = DARK_RGB.get(`${Number(r)},${Number(g)},${Number(b)}`)
      return dark ? (alpha ? `rgba(${dark.join(', ')}${alpha.replace(/\s+/g, ' ')})` : `rgb(${dark.join(', ')})`) : all
    })
}

const isPlain = (value) => {
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/**
 * Option ECharts pour un mode (BaseChart.vue) : en sombre, chaque couleur de série claire, où qu'elle soit (séries,
 * légendes, visualMap, HTML des infobulles et couleurs renvoyées par une fonction), devient sa jumelle sombre.
 * En clair, l'option est rendue telle quelle. Seuls les objets simples et les tableaux sont parcourus.
 */
export function forMode(option, mode = currentMode()) {
  if (mode !== 'dark') return option
  const walk = (value) => {
    if (typeof value === 'string') return seriesText(value, mode)
    if (typeof value === 'function') {
      /** @this {any} */
      return function (...args) {
        const result = value.apply(this, args)
        return typeof result === 'string' ? seriesText(result, mode) : result
      }
    }
    if (Array.isArray(value)) return value.map(walk)
    if (value && typeof value === 'object' && isPlain(value)) {
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, walk(item)]))
    }
    return value
  }
  return walk(option)
}

/** `hex` en rgba avec l'opacité `alpha` (aplats d'un éventail, par exemple) ; converti en sombre comme le reste. */
export function withAlpha(hex, alpha) {
  return `rgba(${channels(hex).join(', ')}, ${alpha})`
}

/** Contraste WCAG entre deux couleurs hexadécimales (1 à 21). */
export function contrast(a, b) {
  const luminance = (hex) => {
    const [r, g, b2] = channels(hex).map((c) => {
      const x = c / 255
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b2
  }
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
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

// Nuances d'une couleur de type d'actif (Explore > Allocation : sous-classes d'une même famille dans les camemberts)

/** Mélange `hex` avec du blanc (`amount` > 0) ou du noir (`amount` < 0), de 0 à 1. */
export function shade(hex, amount) {
  const target = amount < 0 ? 0 : 255
  const t = Math.min(Math.abs(amount), 1)
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return `#${channels.map((c) => Math.round(c + (target - c) * t).toString(16).padStart(2, '0')).join('')}`
}

/** Nuances données aux sous-types d'un même type, dans l'ordre (du plus gros au plus petit) : la couleur du type, puis
 * plus foncée et plus claire en alternance, pour que deux voisines se distinguent. Plus foncée d'abord : les teintes
 * claires (ASSET_SWATCHES « light ») peuvent être celles d'un autre type. */
const FAMILY_SHADES = [0, -0.35, 0.45, -0.6, 0.7, -0.15, 0.25, 0.85]

/**
 * Nuance n° `index` de la couleur de type `hex`, pour ses sous-types (anneau par Sub Asset de Snapshot). Sa jumelle
 * sombre (la même nuance de la jumelle sombre du type) est retenue : seriesColor et forMode la trouvent comme les autres.
 */
export function familyShade(hex, index) {
  const amount = FAMILY_SHADES[index % FAMILY_SHADES.length]
  if (!amount) return hex
  const light = shade(hex, amount)
  if (!DARK_OF.has(light)) {
    const dark = shade(DARK_OF.get(hex.toLowerCase()) ?? hex, amount)
    DARK_OF.set(light, dark)
    DARK_RGB.set(channels(light).join(','), channels(dark))
  }
  return light
}

/**
 * Texte lisible posé sur la couleur `hex` (étiquettes de la carte de chaleur, noms sur les anneaux) : l'encre foncée ou
 * le blanc, celui qui contraste le plus avec la couleur telle qu'elle est dessinée dans le mode (sa jumelle sombre en
 * sombre). Lu dans un computed, il suit le mode.
 */
export function textOn(hex, mode = currentMode()) {
  const fill = seriesColor(hex, mode)
  const white = '#ffffff' // couleur fixe : texte blanc sur une couleur de série
  return contrast(fill, COLORS.ink.light) >= contrast(fill, white) ? COLORS.ink.light : white
}

/**
 * Dessins des portefeuilles modèles (components/models/PortfolioIcon.vue), en formes pleines : teintes Google de
 * ASSET_SWATCHES, quelques bleus et rouges, plus des teintes propres aux objets dessinés (café, bois, glace).
 * Les mêmes en clair et en sombre : chaque forme a sa couleur, sans contour.
 */
export const ILLUSTRATION = {
  blue: swatch('blue'),
  paleBlue: '#8ab4f8',
  ice: '#d2e3fc', // pente de la boule de neige
  red: swatch('red'),
  darkRed: '#a50e0e',
  paleRed: '#f6aea9',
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
