// Dates du site, toujours en "AAAA-MM-JJ" (UTC), jamais en heure locale : pas de décalage d'un jour.
// Le serveur lit les dates de la feuille ("14/11/2026"…) et les envoie déjà ainsi (googlesheet/schema.py). Seule la
// page GoogleSheet reçoit les cellules telles quelles : une date y est parfois un numéro de série (45 000 = jours
// depuis le 30/12/1899), que toIsoDate sait encore lire pour l'afficher.

const SERIAL_ORIGIN = Date.UTC(1899, 11, 30)
const DAY_MS = 86_400_000

const pad = (n) => String(n).padStart(2, '0')

function build(year, month, day) {
  const y = Number(year)
  const m = Number(month)
  const d = Number(day)
  if (!(y >= 1900 && y <= 2200 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return ''
  // Écarte les dates impossibles (31/02…)
  const check = new Date(Date.UTC(y, m - 1, d))
  if (check.getUTCMonth() !== m - 1) return ''
  return `${y}-${pad(m)}-${pad(d)}`
}

/** "AAAA-MM-JJ" (suivi éventuel d'une heure) ou numéro de série -> "AAAA-MM-JJ", sinon "". */
export function toIsoDate(value) {
  if (value === null || value === undefined || value === '') return ''

  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 20_000 || value > 80_000) return ''
    return new Date(SERIAL_ORIGIN + Math.floor(value) * DAY_MS).toISOString().slice(0, 10)
  }

  const text = String(value).trim()

  // 2026-11-14, 2026/11/14, 2026.11.14 (suivi éventuel d'une heure)
  const match = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/)
  return match ? build(match[1], match[2], match[3]) : ''
}

/** "AAAA-MM-JJ" -> millisecondes UTC (axe temporel d'ECharts). */
export function isoToTimestamp(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

/** "AAAA-MM-JJ" -> "AAAA-MM" (regroupement par mois). */
export function monthKey(iso) {
  return iso.slice(0, 7)
}

/**
 * Mois que clôt un relevé : un relevé daté du 1er au 15 clôt le mois d'avant (celui du 5 janvier ferme décembre), les
 * autres leur propre mois. "2026-01-05" -> "2025-12" ; "2026-01-31" -> "2026-01".
 */
export function closingMonth(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return d > 15 ? monthKey(iso) : new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7)
}

/**
 * Relevé qui clôt chaque mois, d'après leurs dates : [{ key: '2025-12', iso: '2026-01-05' }], du plus ancien au plus
 * récent. À plusieurs pour un mois, le plus proche du changement de mois ; un relevé de début de mois compte alors pour
 * son propre mois si aucun autre ne le clôt (positions du 12 décembre après un relevé du 5 ; relevé du 14 décembre après
 * celui du 16 novembre) : un relevé n'est laissé de côté que s'il n'y a pas de mois libre. La même règle pour
 * Performance, Annual review, Month review, Flow et Snapshot (« Cette année », « Ce mois-ci »).
 */
export function monthClosings(isos) {
  const distance = (iso, key) => {
    const [y, m] = key.split('-').map(Number)
    return Math.abs(isoToTimestamp(iso) - Date.UTC(y, m, 1)) // au 1er du mois suivant
  }
  const closings = new Map()
  const rest = []
  for (const iso of [...new Set(isos)].sort()) {
    const key = closingMonth(iso)
    const held = closings.get(key)
    if (held && distance(held, key) <= distance(iso, key)) rest.push(iso)
    else {
      if (held) rest.push(held)
      closings.set(key, iso)
    }
  }
  rest.sort()
  // Début de mois laissé de côté : le dernier compte pour son mois, s'il est libre
  const own = new Map()
  for (const iso of rest) if (closingMonth(iso) !== monthKey(iso) && !closings.has(monthKey(iso))) own.set(monthKey(iso), iso)
  for (const [key, iso] of own) closings.set(key, iso)
  // Fin de mois laissée de côté pour un relevé du début du suivant : celui-ci compte pour son mois, s'il est libre
  for (const iso of rest) {
    const key = monthKey(iso)
    const held = closings.get(key)
    if (closingMonth(iso) !== key) continue
    if (monthKey(held) === key ? iso > held : !closings.has(monthKey(held))) {
      if (monthKey(held) !== key) closings.set(monthKey(held), held)
      closings.set(key, iso)
    }
  }
  return [...closings].map(([key, iso]) => ({ key, iso })).sort((a, b) => (a.key < b.key ? -1 : 1))
}

/** Nombre de mois entre deux dates « AAAA-MM-JJ » (au mois près : les jours sont ignorés). */
export function monthsBetween(fromIso, toIso) {
  const [y1, m1] = fromIso.split('-').map(Number)
  const [y2, m2] = toIso.split('-').map(Number)
  return (y2 - y1) * 12 + (m2 - m1)
}

/** Date « AAAA-MM-01 » située `months` mois après `fromIso`. */
export function addMonths(fromIso, months) {
  const [y, m] = fromIso.split('-').map(Number)
  const total = y * 12 + (m - 1) + months
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}-01`
}
