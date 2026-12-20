// Règles de transmission connues du site (Models > Estate), toutes ici, datées. La page affiche la date à laquelle
// elles ont été vérifiées (RULES_CHECKED) ; les montants sont en euros pour la France.
//
// Chaque règle : { id, value, source, from?, to?, status?, key? }
// - `from` / `to` : premier et dernier jour où la règle s'applique (AAAA-MM-JJ) ; absents : sans limite connue ;
// - `status` : 'inForce' (par défaut) ou 'proposed' (en discussion : votée par une seule chambre, projet de loi…).
//   Une règle en discussion ne s'applique que si on le demande (`proposed: true`) : elle passe alors avant celle en
//   vigueur. `key` : son nom dans les textes de la page (estatePage.risks.proposed.<key>), pour une règle en discussion.
// Sources : Code général des impôts (CGI) et Code civil, sur legifrance.gouv.fr ; impots.gouv.fr ; service-public.fr.
// Vérifier chaque chiffre avant de le changer : les lois de finances les modifient chaque année.

/** Jour où les règles ci-dessous ont été vérifiées. */
export const RULES_CHECKED = '2026-12-20'

/** @type {Array<{ id: string, value: any, source: string, from?: string, to?: string, status?: string, key?: string }>} */
export const RULES = [
  // Abattement de chaque enfant, par parent (renouvelé tous les 15 ans pour les donations)
  { id: 'fr.directLine.allowance', value: 100000, source: 'CGI, art. 779 I' },
  // Abattement en plus pour une personne handicapée, cumulable
  { id: 'fr.disabled.allowance', value: 159325, source: 'CGI, art. 779 II' },
  // Barème en ligne directe : [plafond de la tranche (null : sans plafond), taux]
  {
    id: 'fr.directLine.brackets',
    value: [
      [8072, 0.05],
      [12109, 0.1],
      [15932, 0.15],
      [552324, 0.2],
      [902838, 0.3],
      [1805677, 0.4],
      [null, 0.45],
    ],
    source: 'CGI, art. 777, tableau I',
  },
  // Résidence principale occupée par le conjoint, le partenaire de PACS ou un enfant mineur ou protégé : 20 % de moins
  { id: 'fr.residence.cut', value: 0.2, source: 'CGI, art. 764 bis' },
  // Valeur de l'usufruit selon l'âge de l'usufruitier : [moins de … ans (null : au-delà), part de la pleine propriété]
  {
    id: 'fr.usufruct.scale',
    value: [
      [21, 0.9],
      [31, 0.8],
      [41, 0.7],
      [51, 0.6],
      [61, 0.5],
      [71, 0.4],
      [81, 0.3],
      [91, 0.2],
      [null, 0.1],
    ],
    source: 'CGI, art. 669',
  },
  // Réserve héréditaire des enfants : 1/2 avec un enfant, 2/3 avec deux, 3/4 avec trois ou plus
  { id: 'fr.reserve', value: [1 / 2, 2 / 3, 3 / 4], source: 'Code civil, art. 913' },
  // Droits du conjoint sans testament : 1/4 en pleine propriété, ou tout en usufruit si tous les enfants sont communs
  { id: 'fr.spouse.legal', value: 1 / 4, source: 'Code civil, art. 757' },
  // Assurance vie, primes versées avant 70 ans : 152 500 € par bénéficiaire (tous contrats), puis 20 % jusqu'à 700 000 €
  // taxables et 31,25 % au-delà ; conjoint et partenaire de PACS exonérés
  {
    id: 'fr.insurance.before70',
    value: {
      allowance: 152500,
      brackets: [
        [700000, 0.2],
        [null, 0.3125],
      ],
    },
    source: 'CGI, art. 990 I',
  },
  // En discussion : abattement de 100 000 € par bénéficiaire, voté par le Sénat le 25 novembre 2026 (projet de loi de
  // finances pour 2027)
  {
    id: 'fr.insurance.before70',
    status: 'proposed',
    key: 'insuranceAllowance',
    value: {
      allowance: 100000,
      brackets: [
        [700000, 0.2],
        [null, 0.3125],
      ],
    },
    source: 'Projet de loi de finances pour 2027, vote du Sénat du 25 novembre 2026',
  },
  // Assurance vie, primes versées après 70 ans : 30 500 € d'abattement pour tous les bénéficiaires, puis les primes
  // (pas les gains) entrent dans la succession, au barème de chacun
  { id: 'fr.insurance.after70.allowance', value: 30500, source: 'CGI, art. 757 B' },
  // Donations : abattement de 31 865 € d'un grand-parent à chaque petit-enfant (100 000 € d'un parent à chaque enfant :
  // fr.directLine.allowance), renouvelés tous les 15 ans ; même barème que la succession
  { id: 'fr.grandchild.allowance', value: 31865, source: 'CGI, art. 790 B' },
  // Don familial de sommes d'argent : 31 865 € de plus tous les 15 ans, sans droits, d'un donateur de moins de 80 ans à
  // un enfant ou petit-enfant majeur
  { id: 'fr.gift.familyCash', value: { amount: 31865, donorUnder: 80, adultFrom: 18 }, source: 'CGI, art. 790 G' },
  // En discussion : 50 000 € au lieu de 31 865 €, proposé par le gouvernement dans le projet de loi de finances pour 2027
  {
    id: 'fr.gift.familyCash',
    status: 'proposed',
    key: 'familyCash',
    value: { amount: 50000, donorUnder: 80, adultFrom: 18 },
    source: 'Projet de loi de finances pour 2027, proposition du gouvernement',
  },
  // Don d'argent pour un logement neuf ou une rénovation énergétique : 100 000 € par donateur, 300 000 € par bénéficiaire,
  // jusqu'au 31 décembre 2026
  { id: 'fr.gift.housing', value: { amount: 100000, perRecipient: 300000 }, source: 'CGI, art. 790 A bis', from: '2025-02-15', to: '2026-12-31' },
  // Pacte Dutreil : 75 % de la valeur des parts exonérés (hors actifs somptuaires depuis la loi de finances pour 2026)
  { id: 'fr.dutreil.exemption', value: 0.75, source: 'CGI, art. 787 B' },
  // Engagements de conservation, en années : collectif puis individuel (4 ans avant la loi de finances pour 2026)
  { id: 'fr.dutreil.commitment', value: { collective: 2, individual: 4 }, source: 'CGI, art. 787 B', to: '2026-02-20' },
  { id: 'fr.dutreil.commitment', value: { collective: 2, individual: 6 }, source: 'CGI, art. 787 B (loi de finances pour 2026)', from: '2026-02-21' },
  // Qui la France taxe : tout ce que laisse un défunt domicilié en France ; sinon ses biens situés en France, et tout ce
  // que reçoit un héritier domicilié en France 6 ans au moins sur les 10 dernières années
  { id: 'fr.territory.heir', value: { years: 6, outOf: 10 }, source: 'CGI, art. 750 ter' },
  // Les droits payés à l'étranger sur des biens situés hors de France s'imputent sur les droits dus en France
  { id: 'fr.territory.credit', value: true, source: 'CGI, art. 784 A' },
  // Trust vu de France : barème selon le lien de parenté pour un bénéficiaire identifié ; 60 % sinon (bénéficiaires non
  // identifiés ou non apparentés, biens restés dans le trust)
  { id: 'fr.trust', value: { unidentified: 0.6 }, source: 'CGI, art. 792-0 bis' },
  // Trust : déclaration dans le mois de chaque constitution, modification ou extinction, et valeur déclarée chaque année
  { id: 'fr.trust.reporting', value: { eventMonths: 1, annual: true }, source: 'CGI, art. 1649 AB' },
  // Thaïlande : impôt payé par chaque héritier sur ce qu'il reçoit d'un même défunt au-delà de 100 millions de bahts, à
  // 5 % pour ascendants et descendants, 10 % pour les autres ; conjoint marié exonéré. Montants en bahts
  { id: 'th.inheritance', value: { threshold: 100000000, family: 0.05, others: 0.1 }, source: 'Inheritance Tax Act B.E. 2558 (2015)' },
  // Thaïlande : donations sans impôt jusqu'à 20 millions de bahts par an de tes parents, enfants ou conjoint
  // (10 millions des autres), puis 5 %
  { id: 'th.gift', value: { family: 20000000, others: 10000000, rate: 0.05 }, source: 'Revenue Code (Thaïlande)' },
]

const inRange = (rule, date) => (!rule.from || rule.from <= date) && (!rule.to || date <= rule.to)

/**
 * Règle `id` qui s'applique le `date` (AAAA-MM-JJ, aujourd'hui par défaut) : celle en vigueur, ou, avec `proposed`,
 * celle en discussion s'il y en a une. null si aucune ne s'applique.
 */
export function ruleOf(id, { date = new Date().toISOString().slice(0, 10), proposed = false } = {}) {
  const found = RULES.filter((rule) => rule.id === id && inRange(rule, date))
  return (proposed && found.find((rule) => rule.status === 'proposed')) || found.find((rule) => rule.status !== 'proposed') || null
}

/** Règles en discussion qui pourraient s'appliquer le `date` (Risques de Models > Estate). */
export function proposedRules(date = new Date().toISOString().slice(0, 10)) {
  return RULES.filter((rule) => rule.status === 'proposed' && (!rule.to || date <= rule.to))
}

/**
 * Valeur de la règle `id` (voir ruleOf), ou null.
 * @returns {any}
 */
export function rule(id, options) {
  return ruleOf(id, options)?.value ?? null
}
