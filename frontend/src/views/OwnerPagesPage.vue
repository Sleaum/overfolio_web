<!--
  Page « Page visibility » (/owner/pages) : propriétaire du site seulement. Chaque page des rubriques Simulation,
  Models et Resources (lib/hiddenPages.js), avec un interrupteur « affiché / masqué » (components/VisibilityEditor.vue).
  Une page masquée disparaît pour tous, visiteurs de Resources compris : du menu de sa rubrique, et son adresse mène à
  la première page encore affichée de la rubrique. Une rubrique sans aucune page affichée sort de l'en-tête et du pied
  de page. Enregistrement : PUT /api/owner/pages/.
  Garde du routeur : lib/access.js ; le serveur refuse de toute façon les autres comptes (403 owner_required).
-->
<template>
  <VisibilityEditor
    :title="t('pages.ownerPages')"
    :intro="t('pageVisibility.intro')"
    :groups="groups"
    list-key="hiddenPages"
    :save="saveHiddenPages"
    count-key="pageVisibility.count"
    count-none-key="pageVisibility.countNone"
    testid="owner-pages"
  />
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import VisibilityEditor from '../components/VisibilityEditor.vue'
import { saveHiddenPages } from '../lib/api.js'
import { PAGE_SECTIONS } from '../lib/hiddenPages.js'

const { t } = useI18n()

// Noms des menus : toujours en anglais (i18n/menu.js)
const groups = PAGE_SECTIONS.map((section) => ({
  key: section.key,
  title: section.title,
  items: section.pages.map((page) => ({ id: page.id, title: page.title })),
}))
</script>
