// Actifs de « Patrimoine par devise » (lib/charts/flowCurrency.js) : une courbe par actif choisi, qui dit combien ton
// patrimoine permet d'en acheter chaque mois (des bitcoins, des onces d'or, des tonnes de maïs, des Big Mac, des barils).
//
// - ASSET_IDS : les actifs proposés, mêmes identifiants que backend/benchmarks/assets.py (ASSETS) ;
// - chartAssets : ceux que tu affiches, gardés sur le profil (PUT /api/profile/ { chart_assets }), comme les devises ;
//   null sur le profil = pas encore choisis : bitcoin et or ; [] = aucun ;
// - assetLines : les quantités, mois par mois. Prix : lib/assetPrices.js.

import { t } from '../i18n/index.js'
import { lastPointReader } from './benchmarks.js'
import { formatWealthQuantity } from './format.js'
import { ASSET_LINES } from './palette.js'
import { createProfileSetting } from './profileSetting.js'

/** Actifs proposés, dans l'ordre d'affichage. */
export const ASSET_IDS = ['bitcoin', 'gold', 'corn', 'bigmac', 'brent']
/** Deux courbes au plus au départ : à cinq, le graphique est chargé. */
export const DEFAULT_ASSETS = ['bitcoin', 'gold']

// Âge du dernier prix, en jours, au-delà duquel il ne dit plus rien du mois (Big Mac : deux éditions par an)
const MAX_AGE = 45
const BIG_MAC_MAX_AGE = 400

const valid = (list) => (Array.isArray(list) ? ASSET_IDS.filter((id) => list.includes(id)) : null)

export const chartAssetsSetting = createProfileSetting({ field: 'chart_assets', default: () => [...DEFAULT_ASSETS], validate: valid })

/** Actifs affichés (réactif). */
export const chartAssets = chartAssetsSetting.value
/** Dernière erreur d'enregistrement du choix (message déjà traduit), sinon ''. */
export const chartAssetsError = chartAssetsSetting.error

/** Ajoute ou retire un actif ; affiché tout de suite, remis comme avant si le serveur refuse. */
export function toggleChartAsset(id) {
  const chosen = chartAssets.value
  return chartAssetsSetting.set(chosen.includes(id) ? chosen.filter((item) => item !== id) : [...chosen, id])
}

export const assetName = (id) => t(`chartAssets.names.${id}`)

/** « 78,1 onces », « 1 389 tonnes » ; masqué par Privacy (c'est tout ton patrimoine). */
export const assetQuantity = (id, value) =>
  t(`chartAssets.quantity.${id}`, { n: formatWealthQuantity(value) }, Math.abs(value) < 2 ? 1 : 2)

const DAY = 86_400_000

/**
 * Courbes des actifs `ids` : [{ id, name, color, dash, values, first, base }], sans ceux qui n'ont aucun prix.
 * `months` : [{ iso }], date du relevé de chaque mois ; `wealth` : ton patrimoine à ces dates, dans la devise des prix ;
 * `pointsOf(id)` : [[iso, prix d'une unité]], triés.
 * `values` : quantité achetée chaque mois avec tout ton patrimoine, au dernier prix connu ce jour-là (null sans prix) ;
 * `first` : rang du premier mois connu ; `base` : quantité qui a la hauteur du premier mois de `wealth`. La courbe part
 * ainsi de la barre de la devise principale, même si l'actif n'a pas encore de prix au premier mois.
 */
export function assetLines(months, wealth, ids, pointsOf) {
  const start = wealth.find((value) => value > 0) ?? 0
  return ids.flatMap((id) => {
    const lastPoint = lastPointReader(pointsOf(id))
    const maxAge = (id === 'bigmac' ? BIG_MAC_MAX_AGE : MAX_AGE) * DAY
    const values = months.map(({ iso }, m) => {
      const point = lastPoint(iso)
      if (!point || !(point[1] > 0) || Date.parse(iso) - Date.parse(point[0]) > maxAge) return null
      return wealth[m] / point[1]
    })
    const first = values.findIndex((value) => value !== null && value > 0)
    if (first < 0) return []
    return [{ id, name: assetName(id), ...ASSET_LINES[id], values, first, base: (values[first] * start) / wealth[first] }]
  })
}
