// Bouton Privacy (menu du compte, en haut à droite) : masque tous les montants du site (patrimoine, gains, prix, axes
// des graphiques), pour montrer l'écran ou le PDF sans dévoiler ce que tu possèdes. Pourcentages, dates et quantités
// restent visibles, sauf les quantités qui valent tout ton patrimoine (formatWealthQuantity : « Patrimoine par devise »).
//
// Le masquage se fait à l'écriture des montants, dans lib/format.js (formatAmount, money, axes de montants) : chaque
// graphique, tableau et texte qui passe par ces fonctions est refait quand on bascule, sans rien à changer ailleurs.
// Le tableau de la page GoogleSheet (cellules brutes de la feuille) est flouté. La page de présentation (données
// fictives : euro(), axisEuroFormatter) n'est pas concernée.
//
// Choix gardé comme le mode sombre (lib/profileSetting.js, appliqué par lib/profile.js) : par le navigateur pour un
// visiteur (préférence `privacy`), sur le profil du compte connecté (champ `privacy`) et donc sur tous ses appareils.

import { createProfileSetting } from './profileSetting.js'

export const privacySetting = createProfileSetting({
  field: 'privacy',
  preference: 'privacy',
  default: false,
  // true / false (profil), 'on' / absente (navigateur)
  validate: (raw) => (raw === true || raw === 'on' ? true : raw === false || raw === null || raw === undefined ? false : null),
  toPreference: () => 'on', // seule la valeur true est gardée par le navigateur (false = absente)
  onlyWhenSignedIn: true,
})

/** true : montants masqués. Réactif : lu par format.js, il refait les textes et les graphiques qui l'appellent. */
export const privacyMode = privacySetting.value

export const setPrivacy = (on) => privacySetting.set(Boolean(on))

export const togglePrivacy = () => setPrivacy(!privacyMode.value)

/** Ce qui remplace les chiffres d'un montant masqué. */
export const MASK = '•••••'
