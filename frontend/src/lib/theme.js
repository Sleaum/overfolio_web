// Source unique des couleurs des deux modes, clair et sombre : chaque valeur n'est écrite qu'ici.
//
// Qui lit ce fichier :
// - tailwind.config.js : crée les couleurs Tailwind (bg-paper, text-ink…) et génère les variables CSS
//   de :root (clair) et html.dark (sombre) ;
// - vite.config.ts : injecte les couleurs de fond dans index.html (script lancé avant l'affichage) ;
// - lib/palette.js : couleurs des graphiques et table de conversion vers le sombre (SERIES_COLORS) ;
// - composables/useTheme.js : couleur de la barre du navigateur.
// La clé du choix enregistré est dans lib/preferences.js, avec les autres préférences.
//
// Pas d'import dans ce fichier : il est lu aussi bien par Node (configs) que par le navigateur.

/**
 * Couleurs du site, en hexadécimal. Le nom devient la classe Tailwind (`ink-2` → `text-ink-2`).
 * Contrastes du texte sur `paper` : clair / sombre.
 */
export const COLORS = {
  // Fond et surfaces
  paper: { light: '#ffffff', dark: '#16191d' },
  wash: { light: '#f6f7f8', dark: '#0f1114' },
  // Encre : gris très foncé en clair (jamais de noir pur), gris très clair en sombre
  ink: { light: '#1f2328', dark: '#e6e8eb' }, // 15,6:1 / 14,4:1
  'ink-2': { light: '#4b5159', dark: '#b4bac2' }, // 7,7:1 / 9,0:1  texte secondaire
  'ink-3': { light: '#5d646c', dark: '#9aa1aa' }, // 6,0:1 / 6,8:1  texte discret (légendes, aides)
  // Filets et bordures fines
  line: { light: '#e4e6e9', dark: '#2b3036' },
  'line-strong': { light: '#cfd3d8', dark: '#3d434b' },
  // Une seule couleur d'accent : le bleu des graphiques, foncé en clair, éclairci en sombre
  accent: { light: '#1c5cab', dark: '#6aa6ee' }, // 6,6:1 / 7,0:1
  'accent-hover': { light: '#184f95', dark: '#8bbaf2' },
  'accent-wash': { light: '#eef4fc', dark: '#17263a' },
  'accent-ring': { light: '#2a78d6', dark: '#6aa6ee' }, // anneau de focus
  // Texte posé sur un fond d'accent (bouton principal) : 6,6:1 / 7,5:1
  'on-accent': { light: '#ffffff', dark: '#0d1117' },
  // Patrimoine d'usage (résidence, voiture…), en jaune à côté du financier en bleu d'accent : forme pleine (barre,
  // pastille : 3:1), texte et icône, fond du bouton choisi
  usage: { light: '#c28a00', dark: '#f2c14e' }, // 3,0:1 / 10,5:1
  'usage-ink': { light: '#855d00', dark: '#f2c14e' }, // sur usage-wash : 5,3:1 / 8,5:1
  'usage-wash': { light: '#fdf3d0', dark: '#33290f' },
  // Objectif ou cible, à côté de « maintenant » (accent) : trait en pointillés ou forme évidée. 5,3:1 / 7,3:1
  goal: { light: '#7451d6', dark: '#a896f7' },
  // États (toujours accompagnés d'un texte)
  danger: { light: '#b42318', dark: '#f97066' },
  'danger-wash': { light: '#fef3f2', dark: '#2b1614' },
  'danger-line': { light: '#fecdca', dark: '#5c2620' },
  success: { light: '#067647', dark: '#47cd89' },
  // Remarque à vérifier (pas une erreur) : un choix inhabituel, comme des liquidités comptées en usage
  warning: { light: '#b54708', dark: '#f29a4c' }, // 5,4:1 / 7,9:1
  'success-wash': { light: '#ecfdf3', dark: '#0f2419' },
  'success-line': { light: '#abefc6', dark: '#1d4d33' },
}

/**
 * Couleurs des séries des graphiques, par mode (lib/palette.js) : chaque couleur claire a sa jumelle sombre, au même
 * rang. Toutes atteignent 3:1 au moins sur `paper` (forme pleine) dans leur mode : plus foncées en clair, plus claires
 * en sombre. Les bleus et les rouges vont du plus marqué au plus discret : en sombre, le plus marqué est le plus clair.
 * Contrastes sur `paper`, clair puis sombre, dans les commentaires.
 */
export const SERIES_COLORS = {
  blues: {
    light: ['#0b316f', '#0f4296', '#174ea6', '#185abc', '#1a73e8', '#3279eb', '#4285f4', '#518dee'], // 12,5 → 3,3:1
    dark: ['#c8dcfb', '#abc8f8', '#8fb6f6', '#76a6f4', '#5e97f2', '#4787f0', '#2f78ee', '#1f6be6'], // 12,7 → 3,6:1
  },
  reds: {
    light: ['#671711', '#891e16', '#a50e0e', '#b31412', '#c5221f', '#d93025', '#df4539', '#e5675d'], // 12,3 → 3,3:1
    dark: ['#fbc0bc', '#f9a9a4', '#f8938b', '#f67c73', '#f4655a', '#f3483c', '#e83a2e', '#d9362b'], // 11,2 → 3,8:1
  },
  // Maintenant et objectif (ou cible), comme les classes `accent` et `goal` : bleu plein, violet évidé ou en pointillés
  now: { light: ['#1c5cab'], dark: ['#6aa6ee'] },
  goal: { light: ['#7451d6'], dark: ['#a896f7'] },
  // Second montant négatif (impôts) : 3,1:1 / 8,0:1
  orange: { light: ['#e8710a'], dark: ['#f29a4c'] },
  // Actifs de « Patrimoine par devise », en courbes : bitcoin, or, maïs, Big Mac, Brent (3,8 à 5,4:1 / 6,5 à 9,1:1)
  assetLines: {
    light: ['#d95f0e', '#a87800', '#00857a', '#d0418a', '#7451d6'],
    dark: ['#f0803c', '#e3b341', '#2dbfa6', '#ee74aa', '#a896f7'],
  },
}

/** Couleurs propres aux graphiques (pas de classe Tailwind) : ombres, en rgba. */
export const CHART_COLORS = {
  hoverShade: { light: 'rgba(31, 35, 40, 0.04)', dark: 'rgba(255, 255, 255, 0.06)' }, // survol des barres
  tooltipShadow: { light: 'rgba(31, 35, 40, 0.22)', dark: 'rgba(0, 0, 0, 0.55)' }, // ombre des infobulles
}

/** '#1f2328' → '31 35 40' (format des variables CSS, pour garder les opacités de Tailwind : bg-paper/95). */
export function rgbChannels(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(' ')
}

/** Variables CSS d'un mode : { '--c-paper': '255 255 255', … } */
export function cssVariables(mode) {
  return Object.fromEntries(Object.entries(COLORS).map(([name, value]) => [`--c-${name}`, rgbChannels(value[mode])]))
}
