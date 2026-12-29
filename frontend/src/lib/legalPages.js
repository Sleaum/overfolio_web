// Pages légales, ouvertes à tous (views/LegalPage.vue) : mentions légales, confidentialité, conditions.
// Textes : rubrique `legal` des fichiers de langue. Un texte : une ligne par paragraphe, « - » devant pour une liste.
// Éditeur, hébergeur et médiateur viennent du serveur (LEGAL_* du .env), jamais du dépôt.
// Une nouvelle donnée gardée, un nouveau cookie ou un nouveau service extérieur : mettre `privacy` et LEGAL_DATE à jour.

/** Date de la dernière modification des textes, affichée en haut des trois pages. */
export const LEGAL_DATE = '2026-12-29'

export const LEGAL_PATHS = { legal: '/legal', privacy: '/privacy', terms: '/terms' }

/** Rubriques de chaque page, dans l'ordre. */
export const LEGAL_SECTIONS = {
  legal: ['publisher', 'purpose', 'property', 'report'],
  privacy: ['controller', 'data', 'why', 'google', 'sharing', 'duration', 'cookies', 'rights', 'security'],
  terms: ['service', 'advice', 'account', 'subscription', 'withdrawal', 'liability', 'disputes', 'changes'],
}

/** Valeurs du serveur que chaque page affiche : une seule vide, et la page dit qu'elle est à compléter. */
const NEEDED = {
  legal: ['name', 'address', 'host', 'contact'],
  privacy: ['name', 'host', 'contact'],
  terms: ['name', 'contact', 'mediator'],
}
export const isIncomplete = (page, values) => NEEDED[page].some((key) => !values[key])

/** Texte -> blocs à afficher : { list: false, lines: [un paragraphe] } ou { list: true, lines: [points] }. */
export function textBlocks(text) {
  const blocks = []
  for (const line of text.split('\n')) {
    const list = line.startsWith('- ')
    const last = blocks[blocks.length - 1]
    if (list && last?.list) last.lines.push(line.slice(2))
    else blocks.push({ list, lines: [list ? line.slice(2) : line] })
  }
  return blocks
}
