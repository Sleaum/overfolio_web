// Macro > Calendar : les dates des décisions de taux des banques centrales suivies, recopiées de leurs calendriers
// officiels (liens dans CENTRAL_BANKS) et vérifiées le CALENDAR_CHECKED. À mettre à jour chaque année, quand les
// banques publient l'année suivante : la page dit quand toutes les dates sont passées.
// Une date est celle de l'annonce de la décision (le second jour d'une réunion sur deux jours).
//
// - BCE : 8 réunions par an ; nouvelles projections des équipes en mars, juin, septembre et décembre ;
// - Réserve fédérale (FOMC) : 8 réunions par an ; projections (SEP) aux réunions marquées ; en 2027, celle d'octobre est
//   consacrée à la stratégie, sans décision (calendrier révisé du 12 novembre 2026) ;
// - Banque de Thaïlande (MPC) : 6 réunions par an ;
// - Banque populaire de Chine : pas de calendrier de réunions ; ses taux de référence des prêts (LPR) sont publiés le 20
//   de chaque mois (le jour ouvré suivant si c'est un jour férié) : une règle, pas une liste.

/** Date de la dernière vérification des dates ci-dessous. */
export const CALENDAR_CHECKED = '2026-12-20'

/** Banques centrales : zone (couleur et taux directeur de la page) et page officielle du calendrier. */
export const CENTRAL_BANKS = {
  ecb: { zone: 'EA', url: 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html' },
  fed: { zone: 'US', url: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm' },
  bot: { zone: 'TH', url: 'https://www.bot.or.th/en/our-roles/monetary-policy/mpc-meeting.html' },
}

/** Décisions : { bank, date, projections? (nouvelles projections publiées), noDecision? (réunion sans décision) }. */
export const DECISIONS = [
  { bank: 'fed', date: '2026-12-09', projections: true },
  { bank: 'ecb', date: '2026-12-17', projections: true },
  { bank: 'bot', date: '2026-12-23' },
  { bank: 'fed', date: '2027-01-27' },
  { bank: 'ecb', date: '2027-02-04' },
  { bank: 'bot', date: '2027-03-03' },
  { bank: 'fed', date: '2027-03-17', projections: true },
  { bank: 'ecb', date: '2027-03-18', projections: true },
  { bank: 'bot', date: '2027-04-28' },
  { bank: 'fed', date: '2027-04-28' },
  { bank: 'ecb', date: '2027-04-29' },
  { bank: 'fed', date: '2027-06-09', projections: true },
  { bank: 'ecb', date: '2027-06-10', projections: true },
  { bank: 'bot', date: '2027-06-23' },
  { bank: 'ecb', date: '2027-07-22' },
  { bank: 'fed', date: '2027-07-28' },
  { bank: 'bot', date: '2027-08-25' },
  { bank: 'ecb', date: '2027-09-09', projections: true },
  { bank: 'fed', date: '2027-09-15', projections: true },
  { bank: 'fed', date: '2027-10-27', noDecision: true },
  { bank: 'bot', date: '2027-10-27' },
  { bank: 'ecb', date: '2027-10-28' },
  { bank: 'fed', date: '2027-11-17', projections: true },
  { bank: 'ecb', date: '2027-12-16', projections: true },
  { bank: 'bot', date: '2027-12-22' },
  { bank: 'fed', date: '2028-01-26' },
]

/** Jour d'aujourd'hui "AAAA-MM-JJ", dans l'heure du navigateur. */
export function todayIso(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

/** Jours entre aujourd'hui et `date` (0 : aujourd'hui, négatif : passée). */
export function daysUntil(date, today = todayIso()) {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000)
}

/** Prochaine décision de chaque banque (une réunion sans décision est sautée) : { banque: décision | null }. */
export function nextDecisions(today = todayIso(), decisions = DECISIONS) {
  return Object.fromEntries(
    Object.keys(CENTRAL_BANKS).map((bank) => [bank, decisions.find((item) => item.bank === bank && !item.noDecision && item.date >= today) ?? null]),
  )
}

/** Décisions à partir du mois en cours, groupées par mois : [{ month: "AAAA-MM", items }]. */
export function decisionsByMonth(today = todayIso(), decisions = DECISIONS) {
  const month = today.slice(0, 7)
  const groups = []
  for (const item of decisions.filter((decision) => decision.date.slice(0, 7) >= month)) {
    const key = item.date.slice(0, 7)
    if (groups[groups.length - 1]?.month !== key) groups.push({ month: key, items: [] })
    groups[groups.length - 1].items.push(item)
  }
  return groups
}

/** Vrai quand toutes les dates connues sont passées : le calendrier est à mettre à jour. */
export const calendarOutdated = (today = todayIso(), decisions = DECISIONS) => decisions.every((item) => item.date < today)
