// Icônes des menus de gauche (components/SectionLayout.vue), par clé d'entrée : même dessin que celles de l'en-tête
// (lib/mainMenu.js), au trait, viewBox 24 × 24 (components/MenuIcon.vue). Une clé, une icône : toute nouvelle entrée de
// menu en ajoute une ici (vérifié par tests/menuIcons.test.js).
import { MAIN_MENU } from './mainMenu.js'

const [, CHARTS, PLAN] = MAIN_MENU.map((link) => link.icon)

export const MENU_ICONS = {
  // Sheet
  connection: 'M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1', // maillons
  monthlyCopy: 'M10 8h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2', // deux feuilles
  demo: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM10.5 9l4.5 3-4.5 3z', // lecture
  tutorial: 'M3 9l9-4 9 4-9 4zM7 11v4.5c3 2 7 2 10 0V11M21 9v5', // toque d'étudiant
  // Charts
  snapshot: 'M5 7h3l1.5-2h5L16 7h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM12 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', // appareil photo
  flow: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4', // entrées et sorties
  performance: 'M4 17l5-5 4 3 7-8M15 7h5v5', // courbe qui monte
  strategy: 'M12 4a8 8 0 1 0 8 8h-8zM15.5 4.2a8 8 0 0 1 4.3 4.3h-4.3z', // part de camembert
  budget: 'M5 6h12a2 2 0 0 1 2 2v2M5 6a2 2 0 0 0 0 4h14a1 1 0 0 1 1 1v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8M16 15h.01', // portefeuille
  // Plan
  inputs: 'M4 7h8M16 7h4M14 5v4M4 12h3M11 12h9M9 10v4M4 17h9M17 17h3M15 15v4', // réglages
  projection: 'M4 4v16h16M7 15c4 0 5-7 12-8M7 15c5 0 7-2 12-2', // éventail
  risk: 'M12 4l9 16H3zM12 10v4M12 17h.01', // triangle d'alerte
  fire: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-4 2.5-5 0 2 1 3 2 3 1.5-2 .5-6 1.5-9z', // flamme
  estate: 'M8 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 19c0-3 2-5 5-5s5 2 5 5M17 9a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM16 16c3-.5 5 1 5 3', // deux générations
  // Explore (macro et resources : plus bas, avec Visibility)
  allocation: 'M5 13h3v7H5zM10.5 4h3v16h-3zM16 9h3v11h-3z', // barres
  // Visibility et Explore (Charts et Plan : celles de l'en-tête)
  charts: CHARTS,
  plan: PLAN,
  macro: 'M4 9l8-5 8 5zM6 12v5M10 12v5M14 12v5M18 12v5M4 20h16', // banque centrale
  resources: 'M7 4h10v16l-5-4-5 4z', // marque-page
}
