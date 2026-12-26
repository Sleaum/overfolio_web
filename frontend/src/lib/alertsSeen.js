// Alertes de Month review marquées « Vu » : masquées jusqu'au mois suivant, sauf si elles s'aggravent (AGGRAVATED). Choix
// gardé par le navigateur (préférence alertsSeen de lib/preferences.js) : { id: { month: '2026-12', size } }.

import { ref } from 'vue'
import { readPreference, writePreference } from './preferences.js'

const AGGRAVATED = 1.25 // un quart de plus que le jour où tu l'as vue

function read() {
  try {
    const value = JSON.parse(readPreference('alertsSeen') ?? '{}')
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch {
    return {}
  }
}

/** Alertes vues (réactif). */
export const alertsSeen = ref(read())

function save(value) {
  alertsSeen.value = value
  writePreference('alertsSeen', Object.keys(value).length ? JSON.stringify(value) : null)
}

/** Vrai si l'alerte ({ id, size }) a été vue ce mois-ci (`month` : '2026-12') et ne s'est pas aggravée depuis. */
export function isAlertSeen(alert, month, seen = alertsSeen.value) {
  const entry = seen[alert.id]
  return entry?.month === month && !(alert.size > entry.size * AGGRAVATED)
}

/** Marque une alerte comme vue ; celles des mois passés sont oubliées. */
export function markAlertSeen(alert, month) {
  const current = Object.entries(alertsSeen.value).filter(([, entry]) => entry?.month === month)
  save({ ...Object.fromEntries(current), [alert.id]: { month, size: alert.size } })
}

/** Affiche de nouveau toutes les alertes. */
export const forgetSeenAlerts = () => save({})
