// Annual review, « mois de liberté gagnés » : de combien de mois de tes dépenses ton patrimoine financier a grandi dans
// l'année, et la part qui vient du seul gain de tes placements (le reste : tes versements). Les dépenses sont celles de
// Models > FIRE (profil fire, sinon 12 fois celles de l'onglet budget). Fonction pure, testée dans
// tests/freedomMonths.test.js.

/**
 * `growth` : hausse du patrimoine financier sur l'année (versements compris) ; `gain` : gain des placements (null s'il
 * n'est pas connu) ; `expenses` : dépenses annuelles. Renvoie { months, fromGain } (fromGain null sans gain), ou null
 * sans dépenses positives ou sans hausse.
 */
export function freedomMonths({ growth, gain = null, expenses }) {
  if (!(expenses > 0) || !(growth > 0)) return null
  const perMonth = expenses / 12
  return { months: growth / perMonth, fromGain: gain === null ? null : Math.max(0, gain) / perMonth }
}
