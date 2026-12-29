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
  // Explore : Allocation et Macro (macro et resources : plus bas, avec Visibility)
  allocation: 'M5 13h3v7H5zM10.5 4h3v16h-3zM16 9h3v11h-3z', // barres
  classic: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 4v8M12 12l6 5M12 12l-7 4', // camembert
  overview: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM4 12h16M12 4c-5 5-5 11 0 16M12 4c5 5 5 11 0 16', // globe
  rates: 'M18 6L6 18M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM16 13.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', // pour cent
  inflation: 'M4 5h2l2 10h10l2-7H7M9 18.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2zM17 18.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2z', // chariot
  labor: 'M5 8h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM9 8V5h6v3M3 13h18', // mallette
  leading: 'M4 18a8 8 0 0 1 16 0M12 18l4-6M4 18h2M18 18h2', // compteur
  markets: 'M7 4v3M7 15v4M5 7h4v8H5zM17 5v4M17 16v4M15 9h4v7h-4z', // chandeliers
  megatrends: 'M9 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 19c0-3 2.5-5 6-5s6 2 6 5M18 13V6M15.5 8.5L18 6l2.5 2.5', // population qui croît
  calendar: 'M6 6h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM4 11h16M8 4v4M16 4v4', // calendrier
  // Explore : Resources
  general: 'M12 7c-2-2-5-2-8-2v13c3 0 6 0 8 2 2-2 5-2 8-2V5c-3 0-6 0-8 2zM12 7v13', // livre ouvert
  stocks: 'M4 20V10l5 3v-3l5 3V5h6v15zM8 17h.01M12 17h.01M16 17h.01', // usine
  etfs: 'M4 8l8-4 8 4-8 4zM4 12l8 4 8-4M4 16l8 4 8-4', // couches
  bonds: 'M7 4h7l4 4v12H7zM14 4v4h4M10 12h5M10 16h5', // titre
  cash: 'M4 7h16v10H4zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM7 12h.01M17 12h.01', // billet
  realEstate: 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-6h4v6', // maison
  bitcoin: 'M8 6h6a3 3 0 0 1 0 6H8zM8 12h7a3 3 0 0 1 0 6H8zM8 6v12M10 4v2M13 4v2M10 18v2M13 18v2', // B barré
  crypto: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9', // bloc
  commodities: 'M12 4c3 4 6 7 6 10a6 6 0 0 1-12 0c0-3 3-6 6-10z', // goutte
  privateEquity: 'M6 20V5h8v15M14 10h4v10M4 20h16M9 9h2M9 13h2M9 17h2', // immeubles
  alternatives: 'M7 4h10l4 5-9 11L3 9zM3 9h18M9.5 9L12 20l2.5-11', // diamant
  derivatives: 'M4 17h7l7-9M4 20V4M4 20h16', // gain d'une option
  taxes: 'M6 4h12v16l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 20zM9 9h6M9 13h6', // avis
  // Visibility et Explore (Charts et Plan : celles de l'en-tête)
  charts: CHARTS,
  plan: PLAN,
  macro: 'M4 9l8-5 8 5zM6 12v5M10 12v5M14 12v5M18 12v5M4 20h16', // banque centrale
  resources: 'M7 4h10v16l-5-4-5 4z', // marque-page
}
