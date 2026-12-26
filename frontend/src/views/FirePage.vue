<!--
  Plan > FIRE (/plan/fire, PlanLayout.vue) : ce que veut dire FIRE, la règle des 4 %, les formes de FIRE (Lean, Fat,
  Coast, Barista), ce qui rapproche la date et les limites. Du texte seul (rubrique fireGuide) : tes chiffres sont dans
  Your plan.
-->
<template>
  <div class="max-w-3xl space-y-6" data-testid="fire-guide">
    <section v-for="part in ['what', 'number']" :key="part" :class="CARD">
      <h2 class="text-h3 text-ink">{{ t(`fireGuide.${part}.title`) }}</h2>
      <p class="mt-3 text-ink-2">{{ t(`fireGuide.${part}.text`) }}</p>
      <p v-if="part === 'number'" class="mt-3 rounded-lg bg-wash p-3 font-semibold text-ink">{{ t('fireGuide.number.formula') }}</p>
    </section>
    <section :class="CARD">
      <h2 class="text-h3 text-ink">{{ t('fireGuide.kinds.title') }}</h2>
      <dl class="mt-3 divide-y divide-line">
        <div v-for="kind in KINDS" :key="kind" class="py-3 sm:grid sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-4">
          <dt class="font-semibold text-ink">{{ t(`fireGuide.kinds.${kind}.name`) }}</dt>
          <dd class="mt-1 text-ink-2 sm:mt-0">{{ t(`fireGuide.kinds.${kind}.text`) }}</dd>
        </div>
      </dl>
    </section>
    <section v-for="part in ['levers', 'limits']" :key="part" :class="CARD">
      <h2 class="text-h3 text-ink">{{ t(`fireGuide.${part}.title`) }}</h2>
      <p class="mt-3 text-ink-2">{{ t(`fireGuide.${part}.text`) }}</p>
    </section>
    <p class="text-sm text-ink-2">{{ t('fireGuide.yours') }} <PlanLink group="lifestyle" /></p>
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import PlanLink from '../components/plan/PlanLink.vue'

const { t } = useI18n()

const CARD = 'rounded-xl border border-line bg-paper p-5 shadow-soft sm:p-6'
const KINDS = ['lean', 'classic', 'fat', 'coast', 'barista']
</script>
