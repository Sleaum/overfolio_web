<!--
  Rubrique « Macro » (/macro) : menu à gauche, page choisie à droite. Indicateurs macroéconomiques publics, zone par
  zone (zone euro, France, États-Unis, Chine, Thaïlande) : Overview (/macro/overview, la conjoncture en un coup
  d'œil et l'horloge du cycle), Rates (/macro/rates, taux directeurs, taux de marché et
  pente de la courbe), Inflation (/macro/inflation, hausse des prix et taux réels), Labor (/macro/labor, chômage, règle de Sahm,
  croissance), Leading (/macro/leading, baromètre de récession, indicateur avancé, confiance), Markets (/macro/markets,
  indices boursiers, VIX, or, pétrole, dollar), Megatrends (/macro/megatrends, démographie, poids dans l'économie
  mondiale, dette publique, tes actions face au PIB mondial), Calendar (/macro/calendar, dates des décisions des
  banques centrales). /macro mène à Overview. Noms des entrées toujours en anglais (i18n/menu.js).
  Données : lib/macroBoard.js (GET /api/macro/). Menu, onglets sur mobile et largeurs : components/SectionLayout.vue.
-->
<template>
  <SectionLayout :title="MENU_NAMES.macroSection" :items="MENU" :width="WIDTH" />
</template>

<script setup>
import SectionLayout from '../components/SectionLayout.vue'
import { MENU_NAMES } from '../i18n/menu.js'

const WIDTH = { column: 'lg:w-48', content: 'page-container' }

const MENU = [
  { key: 'overview', to: '/macro/overview', title: MENU_NAMES.mac_overview },
  { key: 'rates', to: '/macro/rates', title: MENU_NAMES.mac_rates },
  { key: 'inflation', to: '/macro/inflation', title: MENU_NAMES.mac_inflation },
  { key: 'labor', to: '/macro/labor', title: MENU_NAMES.mac_labor },
  { key: 'leading', to: '/macro/leading', title: MENU_NAMES.mac_leading },
  { key: 'markets', to: '/macro/markets', title: MENU_NAMES.mac_markets },
  { key: 'megatrends', to: '/macro/megatrends', title: MENU_NAMES.mac_megatrends },
  { key: 'calendar', to: '/macro/calendar', title: MENU_NAMES.mac_calendar },
]
</script>
