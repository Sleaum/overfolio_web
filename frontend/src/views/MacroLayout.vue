<!--
  Pages « Macro » (/macro) de la rubrique Explore : menu à gauche, page choisie à droite. Indicateurs macroéconomiques publics, zone par
  zone (zone euro, France, États-Unis, Chine, Thaïlande) : Overview (/macro/overview, la conjoncture en un coup
  d'œil et l'horloge du cycle), Rates (/macro/rates, taux directeurs, taux de marché et
  pente de la courbe), Inflation (/macro/inflation, hausse des prix et taux réels), Labor (/macro/labor, chômage, règle de Sahm,
  croissance), Leading (/macro/leading, baromètre de récession, indicateur avancé, confiance), Markets (/macro/markets,
  indices boursiers, VIX, or, pétrole, dollar), Megatrends (/macro/megatrends, démographie, poids dans l'économie
  mondiale, dette publique, tes actions face au PIB mondial), Calendar (/macro/calendar, dates des décisions des
  banques centrales). /macro mène à Overview. Noms des entrées toujours en anglais (i18n/menu.js).
  Données : lib/macroBoard.js (GET /api/macro/). Menu commun (lib/explore.js), onglets sur mobile et largeurs : components/SectionLayout.vue.
-->
<template>
  <SectionLayout :title="MENU_NAMES.explore" :items="EXPLORE_MENU" :width="EXPLORE_WIDTH" />
</template>

<script setup>
import SectionLayout from '../components/SectionLayout.vue'
import { MENU_NAMES } from '../i18n/menu.js'
import { EXPLORE_MENU, EXPLORE_WIDTH } from '../lib/explore.js'
</script>
