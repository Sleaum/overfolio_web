// Menu de la rubrique Models (ModelsLayout.vue) : Target (/models/target) puis Classic (/models).
// Noms toujours en anglais (i18n/menu.js).

import { MENU_NAMES } from '../i18n/menu.js'

export const MODELS_MENU = [
  { key: 'target', to: '/models/target', title: MENU_NAMES.target },
  { key: 'classic', to: '/models', title: MENU_NAMES.classic },
]
