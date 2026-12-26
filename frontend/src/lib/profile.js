// Profil gardé en base (GET /api/profile/) : celui du compte connecté, sinon celui du site. À recharger après une
// connexion ou une déconnexion. Chaque réglage de SETTINGS est un createProfileSetting (lib/profileSetting.js) :
// il prend sa valeur dans le profil reçu, et l'y enregistre quand on la change.

import { getProfile } from './api.js'
import { session, sessionReady, takeFirstLogin } from './auth.js'
import { chartAssetsSetting } from './chartAssets.js'
import { chartCurrenciesSetting } from './currencies.js'
import { displayCurrencySetting, loadCurrencies } from './displayCurrency.js'
import { languageSetting } from './language.js'
import { marketSetting } from './market.js'
import { modelTargetSetting } from './modelTarget.js'
import { assetColorsSetting } from './palette.js'
import { performanceWindows } from './performanceWindows.js'
import { privacySetting } from './privacy.js'
import { snapshotSinceSetting } from './snapshotSince.js'
import { usageSetting } from './usageWealth.js'
import { goalSetting } from './goal.js'
import { annualNotesSetting } from './annualNotes.js'
import { fireSetting } from './fireSettings.js'
import { estateSetting } from './estateSettings.js'
import { volatilityWindows } from './volatilityWindows.js'
import { themeSetting } from '../composables/useTheme.js'

/** Réglages gardés sur le profil, dans l'ordre où ils sont appliqués. */
export const SETTINGS = [
  assetColorsSetting, // couleurs des types d'actifs (sous le menu de GoogleSheet)
  chartCurrenciesSetting, // devises de « Patrimoine par devise »
  chartAssetsSetting, // actifs de « Patrimoine par devise »
  themeSetting, // mode clair / sombre (compte connecté)
  privacySetting, // bouton Privacy : montants masqués (compte connecté)
  displayCurrencySetting, // devise d'affichage du menu du compte (compte connecté)
  languageSetting, // langue du site (compte connecté)
  volatilityWindows, // périodes de Volatility (compte connecté)
  performanceWindows, // périodes de Snapshot (compte connecté)
  snapshotSinceSetting, // date de « Depuis une date » de Snapshot (compte connecté)
  modelTargetSetting, // cible de Plan > Your plan
  usageSetting, // sous-types de patrimoine d'usage (Snapshot, Target)
  goalSetting, // ton plan (toute la rubrique Plan)
  marketSetting, // hypothèses de marché : rendement et frais par type d'actif (Your plan)
  annualNotesSetting, // tes décisions pour l'année suivante (Annual review)
  fireSetting, // réglages de Plan > FIRE
  estateSetting, // réglages de Plan > Estate (ta famille, ta transmission)
]

export async function loadProfile() {
  let profile
  try {
    profile = await getProfile()
  } catch (error) {
    assetColorsSetting.error.value = error.message // affiché sous les couleurs des actifs, comme avant
    return
  }
  const account = { authenticated: session.authenticated, firstLogin: takeFirstLogin() }
  for (const setting of SETTINGS) {
    try {
      await setting.applyProfile(profile, account)
    } catch (error) {
      setting.error.value = error.message // un réglage en erreur n'empêche pas les autres
    }
  }
}

/**
 * Au démarrage : état de la connexion, puis, pour un compte connecté, réglages du profil et devises proposées.
 * Sans session, l'API refuse tout (401) : rien d'autre n'est demandé, la garde du routeur affiche /newpage.
 */
export async function startSession() {
  await sessionReady()
  if (!session.authenticated) return
  await Promise.all([loadProfile(), loadCurrencies()])
}
