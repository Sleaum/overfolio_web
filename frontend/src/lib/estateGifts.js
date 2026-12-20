// Models > Estate, « Calendrier de donations » (components/estate/EstateGifts.vue) : ce que tu peux donner sans droits
// à chaque enfant et petit-enfant, aujourd'hui et à chaque recharge, et ce que ça change face à une transmission au
// décès. Règles de lib/estateRules.js, montants en euros, monnaie d'aujourd'hui (sans rendement ni inflation).
// - abattement : 100 000 € d'un parent à chaque enfant, 31 865 € à chaque petit-enfant, rechargés 15 ans après ;
// - don familial de sommes d'argent : 31 865 € de plus, donateur de moins de 80 ans, bénéficiaire majeur, 15 ans ;
// - don pour un logement neuf ou une rénovation énergétique (mesure temporaire) : 100 000 € par donateur et par
//   bénéficiaire, seulement tant que la règle est en vigueur ; hors du calendrier (il faut un projet de logement).
// Une donation au titre de l'abattement faite moins de 15 ans avant le décès réduit l'abattement de la succession
// (allowanceUsedAt de lib/estate.js) ; les dons exonérés, non. Fonctions pures, testées dans tests/estateGifts.test.js.

import { RECALL_YEARS, estateParams, shiftYears, succession, usufructShare } from './estate.js'
import { rule } from './estateRules.js'

export const GIFT_KINDS = ['allowance', 'familyCash', 'housing']
/** Au plus 100 donations et 30 petits-enfants (le même plafond que le serveur). */
export const MAX_GIFTS = 100
export const MAX_GRANDCHILDREN = 30
/** Âge jusqu'où suivre le calendrier (vide : 90 ans). */
export const DEFAULT_HORIZON = 90

const yearOf = (iso) => Number(iso.slice(0, 4))

/** Tes enfants puis tes petits-enfants : [{ key ('child-0', 'grandchild-0'…), kind, index, birthYear }]. */
export function giftBeneficiaries(settings) {
  const list = (items, kind) => (items ?? []).map((item, index) => ({ key: `${kind}-${index}`, kind, index, birthYear: item.birthYear ?? null }))
  return [...list(settings.children, 'child'), ...list(settings.grandchildren, 'grandchild')]
}

/**
 * Donations sans le bénéficiaire retiré (`kind`, `index`), et celles des suivants renumérotées : ce que devient la
 * liste quand on retire un enfant ou un petit-enfant de ta famille.
 */
export function removeBeneficiary(gifts = [], kind, index) {
  return gifts
    .filter((gift) => gift.to !== `${kind}-${index}`)
    .map((gift) => {
      const [giftKind, giftIndex] = String(gift.to ?? '').split('-')
      return giftKind === kind && Number(giftIndex) > index ? { ...gift, to: `${kind}-${Number(giftIndex) - 1}` } : gift
    })
}

/** Ce que les donations ont déjà donné à `key` avec `kind`, dans les 15 ans avant `date` (date comprise). */
function usedWithin(gifts, key, kind, date) {
  const from = shiftYears(date, -RECALL_YEARS)
  return gifts.filter((gift) => gift.to === key && gift.kind === kind && gift.date > from && gift.date <= date).reduce((sum, gift) => sum + (gift.amount ?? 0), 0)
}

/** Date où `beneficiary` devient majeur (1er janvier de ses 18 ans), ou null s'il l'est sans doute déjà. */
function adultDate(beneficiary, options) {
  if (beneficiary.birthYear === null) return null
  return `${beneficiary.birthYear + rule('fr.gift.familyCash', options).adultFrom}-01-01`
}

/**
 * Ce que tu peux donner sans droits le `date` à `beneficiary`, d'après les donations `gifts` (passées et prévues) :
 * { allowance, familyCash, housing, total }. Le don familial demande que tu aies moins de 80 ans et lui 18 ans ou
 * plus ; le don pour un logement, que la règle soit en vigueur à cette date et qu'il soit majeur (sinon 0).
 */
export function availableAt({ beneficiary, gifts = [], donorBirthYear, date, proposed = false }) {
  const options = { date, proposed }
  const base = beneficiary.kind === 'child' ? rule('fr.directLine.allowance', options) : rule('fr.grandchild.allowance', options)
  const allowance = Math.max(0, base - usedWithin(gifts, beneficiary.key, 'allowance', date))
  const cash = rule('fr.gift.familyCash', options)
  const adult = adultDate(beneficiary, options)
  const donorAge = donorBirthYear === null ? null : yearOf(date) - donorBirthYear
  const isAdult = adult === null || adult <= date
  const cashOk = donorAge !== null && donorAge < cash.donorUnder && isAdult
  const familyCash = cashOk ? Math.max(0, cash.amount - usedWithin(gifts, beneficiary.key, 'familyCash', date)) : 0
  const housingRule = rule('fr.gift.housing', options)
  const housing = housingRule && isAdult ? Math.max(0, housingRule.amount - usedWithin(gifts, beneficiary.key, 'housing', date)) : 0
  return { allowance, familyCash, housing, total: allowance + familyCash + housing }
}

/**
 * Le calendrier : tout ce que l'abattement et le don familial permettent de donner sans droits, à chaque bénéficiaire,
 * dès que c'est possible (aujourd'hui, à sa majorité, à chaque recharge 15 ans après), jusqu'au 31 décembre de tes
 * `horizonAge` ans, dans la limite de `budget` (ce que tu peux donner : ta part de ce qui est dans la succession, hors
 * résidence et parts Dutreil). Les dons pour un logement n'y sont pas. Renvoie { horizon, gifts: [{ date, to, kind,
 * amount }], total, byYear: [{ year, values: { clé: cumul } }] } ; null sans année de naissance.
 */
export function giftPlan({ beneficiaries, gifts = [], donorBirthYear, today, horizonAge = DEFAULT_HORIZON, budget = Infinity, proposed = false }) {
  if (donorBirthYear === null || donorBirthYear === undefined) return null
  const horizon = `${donorBirthYear + horizonAge}-12-31`
  const plan = []
  let remaining = Math.max(0, budget)
  // Dates à regarder : aujourd'hui, tous les 15 ans, 15 ans après chaque donation passée, la majorité
  const dates = new Set([today])
  for (let k = 1; shiftYears(today, k * RECALL_YEARS) <= horizon; k += 1) dates.add(shiftYears(today, k * RECALL_YEARS))
  for (const gift of gifts) {
    const again = gift.date ? shiftYears(gift.date, RECALL_YEARS) : null
    if (again && again > today && again <= horizon) dates.add(again)
  }
  for (const beneficiary of beneficiaries) {
    const adult = adultDate(beneficiary, { date: today, proposed })
    if (adult && adult > today && adult <= horizon) dates.add(adult)
  }
  for (const date of [...dates].sort()) {
    for (const beneficiary of beneficiaries) {
      if (remaining <= 0) break
      const free = availableAt({ beneficiary, gifts: [...gifts, ...plan], donorBirthYear, date, proposed })
      for (const kind of ['allowance', 'familyCash']) {
        const amount = Math.min(free[kind], remaining)
        if (amount <= 0) continue
        plan.push({ date, to: beneficiary.key, kind, amount })
        remaining -= amount
      }
    }
  }
  const total = plan.reduce((sum, gift) => sum + gift.amount, 0)
  const byYear = []
  for (let year = yearOf(today); year <= yearOf(horizon); year += 1) {
    const values = {}
    for (const beneficiary of beneficiaries) {
      values[beneficiary.key] = plan.filter((gift) => gift.to === beneficiary.key && yearOf(gift.date) <= year).reduce((sum, gift) => sum + gift.amount, 0)
    }
    byYear.push({ year, values })
  }
  return { horizon, gifts: plan, total, byYear }
}

/**
 * Ce que permet la nue-propriété : en gardant l'usufruit, seule la nue-propriété est taxée (sa valeur selon ton âge,
 * article 669), donc `allowance` couvre des biens d'une valeur de allowance / (1 − usufruit). { usufruct, value }.
 */
export function bareOwnershipReach(allowance, donorAge, options) {
  const usufruct = usufructShare(donorAge, options)
  return { usufruct, value: allowance / (1 - usufruct) }
}

/**
 * Tout transmettre au décès ou donner selon le calendrier, avec un décès au 31 décembre de tes `horizonAge` ans, sur
 * ton patrimoine d'aujourd'hui (sans rendement) : { atDeath, planned (succession), given (donné sans droits), saving
 * (droits en moins), familyAtDeath, familyPlanned (ce que reçoit ta famille : succession nette, et donations) } ;
 * null sans calendrier ou quand la succession ne se calcule pas.
 */
export function compareGiving({ settings, totals, plan, proposed = false }) {
  if (!plan) return null
  const at = (gifts, estateTotals) => {
    const params = estateParams({ ...settings, gifts }, { totals: estateTotals, today: plan.horizon })
    return succession({ ...params, proposed })
  }
  const atDeath = at(settings.gifts ?? [], totals)
  const estate = Math.max(0, totals.estate - plan.total)
  const planned = at([...(settings.gifts ?? []), ...plan.gifts], {
    ...totals,
    estate,
    residence: Math.min(totals.residence ?? 0, estate),
    dutreil: Math.min(totals.dutreil ?? 0, estate),
  })
  if (!atDeath.heirs || !planned.heirs) return null
  return {
    atDeath,
    planned,
    given: plan.total,
    saving: atDeath.tax - planned.tax,
    familyAtDeath: atDeath.net,
    familyPlanned: planned.net + plan.total,
  }
}
