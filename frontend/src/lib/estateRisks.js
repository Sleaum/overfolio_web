// Models > Estate, « Risques » (components/estate/EstateRisks.vue) : les points faibles de ta transmission, chacun
// avec un voyant ('ok', 'watch' : à surveiller, 'alert' : à traiter). Fonctions pures, testées dans
// tests/estateRisks.test.js.
// - liquidité : les droits de succession face à ce qui se vend vite dans la succession (liquidités, actions, ETF,
//   obligations, or…) ; les droits sont dus dans les 6 mois ;
// - indivision : de l'immobilier à partager entre plusieurs enfants ;
// - concentration : la part de la plus grosse ligne dans ce que tu transmets ;
// - cryptos : sans instructions d'accès, elles sont perdues pour tes proches ;
// - démarches : testament (indispensable pour un partenaire de PACS), clause bénéficiaire de l'assurance vie, mandat de
//   protection future, accès aux cryptos (si tu en as), donation au dernier vivant (marié avec des enfants) ; à revoir
//   tous les 3 ans ;
// - risque législatif : les règles en discussion (lib/estateRules.js).

import { shiftYears } from './estate.js'
import { proposedRules } from './estateRules.js'
import { classOfRow } from './target.js'

export const RISK_LEVELS = ['ok', 'watch', 'alert']
/** Démarches suivies (profil estate.checks). */
export const CHECKS = ['will', 'clause', 'protection', 'cryptoAccess']
/** Une démarche se revoit tous les 3 ans. */
export const REVIEW_YEARS = 3
/** Classes qui se vendent vite (lib/target.js : classOfRow). */
const LIQUID = new Set(['equity', 'bondsMid', 'cash', 'gold', 'commodities', 'trend'])

const worst = (levels) => (levels.includes('alert') ? 'alert' : levels.includes('watch') ? 'watch' : 'ok')

/** État d'une démarche : 'missing', 'stale' (revue il y a plus de 3 ans ou jamais datée) ou 'done'. */
export function checkState(check, today) {
  if (!check?.done) return 'missing'
  if (!check.reviewed || check.reviewed < shiftYears(today, -REVIEW_YEARS)) return 'stale'
  return 'done'
}

/**
 * Les risques de ta transmission. `lines` : assetLines (montants en euros) ; `share` : ta part (0 à 1) ; `result` :
 * succession ; `settings` : profil estate ; `today`. Renvoie [{ key, level, values }] dans l'ordre d'affichage
 * (les clés des textes : estatePage.risks.<key>) ; [] sans résultat.
 * @param {{ lines: any[], share?: number, result: any, settings?: any, today: string }} options
 */
export function estateRisks({ lines, share = 1, result, settings = {}, today }) {
  if (!result?.heirs) return []
  const risks = []
  const own = (line) => (line.regime === 'lifeInsurance' ? line.value : line.value * share)
  const inEstate = (line) => line.regime === 'estate' || line.regime === 'residence' || line.regime === 'dutreil'

  // Liquidité
  const liquid = lines.filter((line) => line.regime === 'estate' && LIQUID.has(classOfRow(line.asset))).reduce((sum, line) => sum + own(line), 0)
  const tax = result.estateTax
  const liquidity = tax <= 0 ? 'ok' : liquid >= tax * 1.5 ? 'ok' : liquid >= tax ? 'watch' : 'alert'
  risks.push({ key: 'liquidity', level: liquidity, values: { liquid: Math.max(0, liquid), tax } })

  // Indivision
  const count = settings.children?.length ?? 0
  const realEstate = Math.max(0, lines.filter((line) => inEstate(line) && classOfRow(line.asset) === 'realEstate').reduce((sum, line) => sum + own(line), 0))
  const realShare = result.estate > 0 ? realEstate / result.estate : 0
  const indivision = count < 2 || realEstate <= 0 ? 'ok' : realShare > 0.5 ? 'alert' : 'watch'
  risks.push({ key: 'indivision', level: indivision, values: { realEstate, count, share: realShare } })

  // Concentration
  const biggest = lines.filter((line) => line.regime !== 'notMine').reduce((top, line) => (own(line) > (top ? own(top) : 0) ? line : top), null)
  const topShare = biggest && result.transmitted > 0 ? own(biggest) / result.transmitted : 0
  risks.push({ key: 'concentration', level: topShare > 0.5 ? 'alert' : topShare > 0.3 ? 'watch' : 'ok', values: { name: biggest?.name ?? '', share: topShare } })

  // Cryptos
  const crypto = Math.max(0, lines.filter((line) => line.regime !== 'notMine' && classOfRow(line.asset) === 'crypto').reduce((sum, line) => sum + own(line), 0))
  const access = checkState(settings.checks?.cryptoAccess, today)
  const cryptoShare = result.transmitted > 0 ? crypto / result.transmitted : 0
  const cryptoLevel = crypto <= 0 || access === 'done' ? 'ok' : access === 'stale' || cryptoShare <= 0.05 ? 'watch' : 'alert'
  risks.push({ key: 'crypto', level: cryptoLevel, values: { crypto, access } })

  // Démarches
  const status = settings.status ?? 'single'
  const steps = []
  const pacs = status === 'pacs'
  const will = checkState(settings.checks?.will, today)
  steps.push({ key: 'will', state: will, level: will === 'done' ? 'ok' : pacs && will === 'missing' ? 'alert' : 'watch' })
  if (result.insurance > 0) {
    const clause = checkState(settings.checks?.clause, today)
    steps.push({ key: 'clause', state: clause, level: clause === 'done' ? 'ok' : 'watch' })
  }
  const protection = checkState(settings.checks?.protection, today)
  steps.push({ key: 'protection', state: protection, level: protection === 'done' ? 'ok' : 'watch' })
  if (crypto > 0) steps.push({ key: 'cryptoAccess', state: access, level: access === 'done' ? 'ok' : 'watch' })
  if (status === 'married' && count > 0) steps.push({ key: 'lastSurvivor', state: settings.lastSurvivor ? 'done' : 'missing', level: settings.lastSurvivor ? 'ok' : 'watch' })
  risks.push({ key: 'steps', level: worst(steps.map((step) => step.level)), values: { steps } })

  // Risque législatif
  const proposed = proposedRules(today)
  risks.push({ key: 'law', level: proposed.length ? 'watch' : 'ok', values: { rules: proposed } })
  return risks
}
