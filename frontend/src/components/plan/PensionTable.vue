<!--
  Your plan, retraite : pour chaque âge de départ, son année, la pension nette par mois estimée (info-retraite.fr) et son total par an (12 mois). L'âge
  choisi place le repère ③ : sa ligne en porte la pastille, et un lien mène au graphique (`charted` : il est dans la page). Gardés sur ton compte avec FIRE (pensionAge, pensions de lib/fireSettings.js).
-->
<template>
  <div data-testid="plan-pensions">
    <p class="text-sm text-ink-2">
      {{ t('lifePlan.pensions.lead') }}
      <a href="https://www.info-retraite.fr" target="_blank" rel="noopener" class="font-semibold text-accent underline underline-offset-4">info-retraite.fr</a>
    </p>
    <table class="mt-3 w-full border-collapse text-sm">
      <thead class="border-b border-line-strong text-xs text-ink-3">
        <tr>
          <th scope="col" class="py-2 pr-2 text-left font-medium">{{ t('lifePlan.pensions.age') }}</th>
          <th scope="col" class="py-2 pr-2 text-right font-medium">{{ t('lifePlan.need.year') }}</th>
          <th scope="col" class="py-2 pr-2 text-right font-medium">{{ t('lifePlan.pensions.monthly', { currency: currencyLabel() }) }}</th>
          <th scope="col" class="py-2 text-right font-medium">{{ t('lifePlan.pensions.yearly') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="age in ages"
          :id="age === retired.age ? MARKER_FIELDS.retirement : undefined"
          :key="age"
          class="border-b border-line"
          :class="[age === retired.age ? 'bg-accent-wash' : '', age === retired.age && spotlight === MARKER_FIELDS.retirement ? SPOTLIGHT_CLASS : '']"
        >
          <th scope="row" class="py-1.5 pr-2 text-left font-medium text-ink">
            <label class="inline-flex items-center gap-1.5 whitespace-nowrap sm:gap-2">
              <input type="radio" name="depart" class="accent-accent" :checked="age === retired.age" :data-testid="`pension-age-${age}`" @change="updateFire({ pensionAge: age })" />
              {{ t('lifePlan.age', { age }) }}
              <MarkerBadge v-if="age === retired.age" :n="3" />
            </label>
          </th>
          <td class="py-1.5 pr-2 text-right tabular-nums text-ink-2">{{ birthYear ? birthYear + age : '–' }}</td>
          <td class="py-1.5 pr-2 text-right">
            <span v-if="privacyMode" class="tabular-nums text-ink-2">{{ formatAmount(pensionAt(fireSettings, age)) }}</span>
            <input
              v-else
              :key="`${age}-${fireSettings.pensions?.[age]}-${fireSettings.pension}`"
              type="number"
              inputmode="decimal"
              min="0"
              step="10"
              :value="fireSettings.pensions?.[age] ?? ''"
              :placeholder="fireSettings.pension ? String(fireSettings.pension) : ''"
              :aria-label="t('lifePlan.pensions.a11y', { age })"
              :data-testid="`pension-amount-${age}`"
              class="w-20 rounded-md border border-line-strong bg-paper px-2 py-1 text-right tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:w-24"
              @change="setAmount(age, $event.target.value)"
            />
          </td>
          <td class="py-1.5 text-right font-semibold tabular-nums text-ink" :data-testid="`pension-yearly-${age}`">{{ pensionAt(fireSettings, age) > 0 ? formatAmount(pensionAt(fireSettings, age) * 12) : '–' }}</td>
        </tr>
      </tbody>
    </table>
    <p class="mt-2 text-xs text-ink-3">{{ t('lifePlan.pensions.rule') }}</p>
    <ChartJump v-if="charted && birthYear" marker="retirement" />
    <p class="mt-2 text-xs text-ink-3">{{ t('planBar.usedBy') }} <span class="font-semibold text-ink-2">{{ FIELD_PAGES.pensions.join(' · ') }}</span></p>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import ChartJump from './ChartJump.vue'
import MarkerBadge from './MarkerBadge.vue'
import { fireSettings, updateFire } from '../../lib/fireSettings.js'
import { currencyLabel, formatAmount } from '../../lib/format.js'
import { PENSION_TABLE_AGES, pensionAt, retirement } from '../../lib/lifePlan.js'
import { FIELD_PAGES } from '../../lib/planForm.js'
import { MARKER_FIELDS, SPOTLIGHT_CLASS, spotlight } from '../../lib/planJump.js'
import { privacyMode } from '../../lib/privacy.js'

defineProps({
  charted: { type: Boolean, default: false },
})

const { t } = useI18n()
const retired = computed(() => retirement(fireSettings.value))
const birthYear = computed(() => fireSettings.value.birthYear ?? null)
// 62 à 67 ans, plus ton âge de départ et ceux déjà chiffrés
const ages = computed(() => [...new Set([...PENSION_TABLE_AGES, retired.value.age, ...Object.keys(fireSettings.value.pensions ?? {}).map(Number)])].sort((a, b) => a - b))

function setAmount(age, raw) {
  const pensions = { ...(fireSettings.value.pensions ?? {}) }
  const value = Number(String(raw).trim().replace(',', '.'))
  if (String(raw).trim() === '' || !Number.isFinite(value) || value < 0) delete pensions[age]
  else pensions[age] = value
  updateFire({ pensions: Object.keys(pensions).length ? pensions : null })
}
</script>
