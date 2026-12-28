<!--
  Page d'accueil « / » : présentation et vente.
  Ordre : promesse + aperçu → la feuille gardée et ce que montre chaque page → la procédure en quatre étapes (essai sans abonnement : chargement de la feuille, Demo) → questions.
  Ouverte sans connexion (router/index.ts) : données fictives seulement, aucun appel à l'API.
-->
<template>
  <div>
    <section aria-labelledby="titre-principal" class="pb-6 pt-12 sm:pt-16 lg:pb-12 lg:pt-24">
      <div class="page-container">
        <div class="grid grid-cols-12 items-center gap-y-14 lg:gap-x-10">
          <div class="col-span-12 lg:col-span-6">
            <h1 id="titre-principal" class="text-display text-ink">{{ t('home.title') }}</h1>
            <p class="mt-6 max-w-xl text-lead text-ink-2">
              {{ t('home.lead') }}
            </p>

            <div class="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4">
              <AppButton :to="startPath" data-testid="home-start">{{ t('home.start') }}</AppButton>
            </div>

            <p class="mt-6 max-w-md text-sm text-ink-3">
              {{ t('home.ownership') }}
            </p>
          </div>

          <div class="col-span-12 lg:col-span-6">
            <HeroPreview />
          </div>
        </div>
      </div>
    </section>

    <BenefitsSection />
    <ProcedureSection />
    <FaqSection />
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '../components/ui/AppButton.vue'
import BenefitsSection from '../components/landing/BenefitsSection.vue'
import FaqSection from '../components/landing/FaqSection.vue'
import HeroPreview from '../components/landing/HeroPreview.vue'
import ProcedureSection from '../components/landing/ProcedureSection.vue'
import { session } from '../lib/auth.js'
import { DEMO_PATH } from '../lib/demo.js'

const { t } = useI18n()

// « Commencer » : Demo pour un visiteur (essayer sans compte), Connection pour un compte connecté
const startPath = computed(() => (session.authenticated ? '/googlesheet' : DEMO_PATH))
</script>
