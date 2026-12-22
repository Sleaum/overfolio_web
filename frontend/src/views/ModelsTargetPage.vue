<!--
  Page « Target » de la rubrique Models (/models/target, menu à gauche : ModelsLayout.vue). Date, versement, rendement,
  inflation et départ : ton plan (bandeau du haut, composables/usePlan.js), en monnaie d'aujourd'hui ou courante.
  1. Aujourd'hui et ta cible : deux anneaux (celui de Snapshot, components/AssetRing.vue) de ton patrimoine financier net,
     ce que la cible répartit ; sous chacun, avec du patrimoine d'usage, financier, usage (hors cible) et total
     (components/WealthSides.vue) ; puis le tableau des écarts. Puis le triangle rendement, sécurité, liquidité de ce que
     tu détiens (components/TriangleCard.vue, lib/charts/triangle.js).
  2. Ta cible, en deux blocs. Projection de ton plan à rendement constant (components/plan/CompoundProjection.vue).
     Répartition visée : base (tes types d'actifs ou les classes des modèles), points de départ, un pourcentage par
     catégorie (curseur et champ), total à 100 %. Gardée sur le profil (lib/modelTarget.js, PUT /api/profile/
     {"model_target"}), retrouvée sur tous tes appareils. Avec du patrimoine d'usage, la répartition visée est en deux :
     le financier (curseurs ci-dessus, sans depreciating) et l'usage : un montant visé par type d'actif, en monnaie
     d'aujourd'hui (vide : celui d'aujourd'hui), et ce montant ajusté de l'inflation jusqu'à l'année du plan
     (model_target.usageTargets ; usageGoal de lib/target.js), avec son tableau d'écarts en 1.
  3. Plan d'actions, année par année : où placer tes versements, et ce qu'il faudrait vendre la dernière année si
     les versements ne suffisent pas (lib/target.js, buildPlan). Financier seulement.
-->
<template>
  <div>
    <header class="max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t('pages.modelsTarget') }}</h1>
      <p class="mt-3 text-lead text-ink-2">{{ t('targetPage.lead') }}</p>
      <p class="mt-2 text-sm text-ink-3">{{ t('modelsPage.disclaimer') }}</p>
    </header>

    <!-- 1. Aujourd'hui et ta cible -->
    <section aria-labelledby="titre-ecarts" class="mt-10 rounded-xl border border-line bg-paper shadow-soft">
      <div class="border-b border-line px-4 py-4 sm:px-6">
        <h2 id="titre-ecarts" class="text-h3 text-ink">{{ t('targetPage.compare.title') }}</h2>
        <p v-if="current" class="mt-1 text-sm text-ink-3">{{ amountNote('net') }}</p>
        <!-- Patrimoine d'usage (résidence, voiture…) laissé hors de la cible : lib/usageWealth.js, choix sous le menu de Charts -->
        <p v-if="current && usageExcluded.length" class="mt-1 text-sm text-ink-3" data-testid="target-usage-excluded">
          {{ t('usageWealth.excluded', { subtypes: usageExcluded.join(', ') }) }}
        </p>
      </div>
      <div v-if="!portfolio.data.value && !portfolio.error.value" role="status" class="m-4 h-40 rounded-lg bg-wash motion-safe:animate-pulse sm:m-6">
        <span class="sr-only">{{ t('modelsPage.compare.loading') }}</span>
      </div>
      <p v-else-if="!current" class="px-4 py-6 text-ink-2 sm:px-6">{{ t('targetPage.compare.noData') }}</p>
      <template v-else>
        <!-- Aujourd'hui et ta cible : l'anneau de Snapshot (components/AssetRing.vue), par catégorie, dans le même
             ordre et aux mêmes couleurs que le tableau dessous (sa légende). Masquables pour tous par le propriétaire
             (rubrique Visibility, lib/hiddenCharts.js) -->
        <!-- Avec du patrimoine d'usage : les anneaux disent « Financier », et sous chacun financier, usage et total
             (components/WealthSides.vue), alignés d'une colonne à l'autre -->
        <div v-if="ringsShown || hasUsage" class="grid gap-x-4 gap-y-6 p-4 sm:p-6 md:grid-cols-2" data-testid="target-rings">
          <div class="flex flex-col">
            <AssetRing v-if="ringsShown" :parts="todayParts" :total="total" :caption="hasUsage ? t('targetPage.compare.financialToday') : t('targetPage.today')" :height="280" :list="false" />
            <WealthSides v-if="hasUsage" :sides="sides.today" :when="t('targetPage.today')" :usage-hint="t('targetPage.compare.sides.usageToday')" />
          </div>
          <div class="flex flex-col">
            <template v-if="sum > 0 && finalAmounts">
              <AssetRing v-if="ringsShown" :parts="targetParts" :total="finalAmounts.finalTotal" :caption="hasUsage ? t('targetPage.compare.financialTarget', { year }) : t('targetPage.compare.target', { year })" :height="280" :list="false" />
              <WealthSides
                v-if="hasUsage && sides.target"
                :sides="sides.target"
                :when="t('targetPage.compare.target', { year })"
                :usage-hint="usageSet ? t('targetPage.compare.sides.usageTargetSet', { year: usageGoalView.year }) : t('targetPage.compare.sides.usageTarget')"
              />
            </template>
            <p v-else class="flex flex-1 items-center justify-center rounded-lg bg-wash p-6 text-center text-sm text-ink-2">{{ t('targetPage.compare.emptyTarget') }}</p>
          </div>
        </div>
        <div class="overflow-x-auto border-t border-line">
          <table class="w-full min-w-[52rem] border-collapse text-sm">
            <caption class="sr-only">{{ t('targetPage.compare.tableCaption') }}</caption>
            <thead>
              <tr class="border-b border-line-strong text-left text-xs font-semibold text-ink-3">
                <th scope="col" class="px-4 py-3 sm:px-6">{{ t('targetPage.compare.columns.category') }}</th>
                <th scope="col" class="px-3 py-3 text-right">{{ t('targetPage.compare.columns.today') }}</th>
                <th scope="col" class="px-3 py-3 text-right">{{ t('targetPage.compare.columns.target') }}</th>
                <th scope="col" class="px-3 py-3 text-right">{{ t('targetPage.compare.columns.gap') }}</th>
                <th scope="col" class="px-3 py-3 text-right">{{ t('targetPage.compare.columns.todayAmount') }}</th>
                <th scope="col" class="px-3 py-3 text-right">{{ t('targetPage.compare.columns.targetAmount', { year }) }}</th>
                <th scope="col" class="px-4 py-3 text-right sm:px-6">{{ t('targetPage.compare.columns.move', { year }) }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in gapRows" :key="row.key" class="border-b border-line last:border-b-0">
                <th scope="row" class="px-4 py-2.5 text-left font-medium text-ink sm:px-6">
                  <span class="flex items-center gap-2">
                    <span class="h-2.5 w-2.5 shrink-0 rounded-sm" :style="{ backgroundColor: seriesColor(row.color) }" aria-hidden="true"></span>
                    {{ row.label }}
                  </span>
                </th>
                <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ formatDecimal(row.today) }} %</td>
                <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ formatDecimal(row.target) }} %</td>
                <td class="px-3 py-2.5 text-right tabular-nums" :class="Math.abs(row.gap) <= TOLERANCE ? 'text-ink-3' : 'text-ink'">{{ signedPoints(row.gap) }}</td>
                <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ formatAmount(row.todayAmount) }}</td>
                <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ formatAmount(row.targetAmount) }}</td>
                <td class="px-4 py-2.5 text-right tabular-nums font-medium sm:px-6" :class="row.move < 0 ? 'text-danger' : 'text-ink'">{{ signedAmount(row.move) }}</td>
              </tr>
            </tbody>
            <!-- Totaux : aujourd'hui, somme finale (versements compris), et ce que les versements ajoutent -->
            <tfoot v-if="finalAmounts">
              <tr class="border-t border-line-strong font-semibold text-ink">
                <th scope="row" class="px-4 py-3 text-left sm:px-6">{{ hasUsage ? t('targetPage.compare.totalFinancial') : t('targetPage.compare.total') }}</th>
                <td class="px-3 py-3 text-right tabular-nums">100 %</td>
                <td class="px-3 py-3 text-right tabular-nums">{{ formatDecimal(targetTotal) }} %</td>
                <td class="px-3 py-3"></td>
                <td class="px-3 py-3 text-right tabular-nums">{{ formatAmount(total) }}</td>
                <td class="px-3 py-3 text-right tabular-nums">{{ formatAmount(finalAmounts.finalTotal) }}</td>
                <td class="px-4 py-3 text-right tabular-nums sm:px-6">{{ signedAmount(finalAmounts.added) }}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p class="px-4 py-3 text-xs text-ink-3 sm:px-6">
          {{ t('targetPage.compare.moveHint', { year: year, monthly: formatAmount(flows.monthly), added: formatAmount(finalAmounts?.added ?? 0) }) }}
        </p>
        <!-- Patrimoine d'usage : écart entre aujourd'hui et le montant visé (monnaie d'aujourd'hui), puis ce montant ajusté
             de l'inflation à l'année cible (usageGoal de lib/target.js) ; hors plan d'actions -->
        <div v-if="usageSet && usageGoalRows.length" class="border-t border-line" data-testid="target-usage-gaps">
          <h3 class="px-4 pt-4 text-sm font-semibold text-ink sm:px-6">{{ t('usageWealth.usage') }}</h3>
          <div class="mt-2 overflow-x-auto">
            <table class="w-full min-w-[44rem] border-collapse text-sm">
              <caption class="sr-only">{{ t('targetPage.compare.usageTableCaption') }}</caption>
              <thead>
                <tr class="border-b border-line-strong text-left text-xs font-semibold text-ink-3">
                  <th scope="col" class="px-4 py-3 sm:px-6">{{ t('targetPage.compare.columns.category') }}</th>
                  <th scope="col" class="px-3 py-3 text-right">{{ t('targetPage.compare.columns.todayAmount') }}</th>
                  <th scope="col" class="px-3 py-3 text-right">{{ t('targetPage.compare.columns.usageWanted', { currency: currencyLabel() }) }}</th>
                  <th scope="col" class="px-3 py-3 text-right">{{ t('targetPage.compare.columns.usageGap') }}</th>
                  <th scope="col" class="px-4 py-3 text-right sm:px-6">{{ t('targetPage.compare.columns.usageInflated', { year: usageGoalView.year }) }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in usageGoalRows" :key="row.key" class="border-b border-line last:border-b-0">
                  <th scope="row" class="px-4 py-2.5 text-left font-medium text-ink sm:px-6">
                    <span class="flex items-center gap-2">
                      <span class="h-2.5 w-2.5 shrink-0 rounded-sm" :style="{ backgroundColor: seriesColor(row.color) }" aria-hidden="true"></span>
                      {{ row.label }}
                    </span>
                  </th>
                  <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ formatAmount(row.today) }}</td>
                  <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ formatAmount(row.wanted) }}</td>
                  <td class="px-3 py-2.5 text-right tabular-nums font-medium" :class="row.diff < 0 ? 'text-danger' : 'text-ink'">{{ signedAmount(row.diff) }}</td>
                  <td class="px-4 py-2.5 text-right tabular-nums text-ink sm:px-6">{{ formatAmount(row.inflated) }}</td>
                </tr>
              </tbody>
              <tfoot>
                <tr class="border-t border-line-strong font-semibold text-ink">
                  <th scope="row" class="px-4 py-3 text-left sm:px-6">{{ t('targetPage.compare.totalUsage') }}</th>
                  <td class="px-3 py-3 text-right tabular-nums">{{ formatAmount(usageGoalView.today) }}</td>
                  <td class="px-3 py-3 text-right tabular-nums">{{ formatAmount(usageGoalView.wanted) }}</td>
                  <td class="px-3 py-3 text-right tabular-nums">{{ signedAmount(usageGoalView.wanted - usageGoalView.today) }}</td>
                  <td class="px-4 py-3 text-right tabular-nums sm:px-6">{{ formatAmount(usageGoalView.inflated) }}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p class="px-4 py-3 text-xs text-ink-3 sm:px-6">{{ usageHint }}</p>
        </div>
      </template>
    </section>

    <!-- Triangle rendement, sécurité, liquidité : familles détenues et barycentre (aucun montant affiché) -->
    <TriangleCard v-if="invested && isChartVisible('snapshot-triangle')" class="mt-10" :portfolio="invested" />

    <!-- 2. Ta cible (curseurs) -->
    <section aria-labelledby="titre-cible" class="mt-10 rounded-xl border border-line bg-paper shadow-soft">
      <div class="border-b border-line px-4 py-4 sm:px-6">
        <h2 id="titre-cible" class="text-h3 text-ink">{{ t('targetPage.settings.title') }}</h2>
        <p class="mt-1 text-sm text-ink-2">{{ t('targetPage.settings.lead') }}</p>
      </div>

      <!-- A. Projection de ton plan à rendement constant (components/plan/CompoundProjection.vue) -->
      <div v-if="current" class="border-b border-line p-4 sm:p-6">
        <h3 class="mb-4 text-sm font-semibold uppercase tracking-wide text-ink-3">{{ t('targetPage.settings.projection') }}</h3>
        <CompoundProjection :today="total" />
      </div>

      <!-- B. Répartition visée : base (types ou classes), points de départ, puis un pourcentage par catégorie -->
      <div class="flex flex-wrap items-end gap-x-4 gap-y-3 border-b border-line px-4 pb-3 pt-5 sm:px-6">
        <div class="mr-auto">
          <h3 class="text-sm font-semibold uppercase tracking-wide text-ink-3">{{ t('targetPage.settings.allocation') }}</h3>
          <div class="mt-2 flex flex-wrap items-center gap-3">
            <span class="text-sm text-ink-2">{{ t('targetPage.settings.basis') }}</span>
            <SegmentedControl :model-value="target.basis" :options="basisOptions" :label="t('targetPage.settings.basis')" @update:model-value="setBasis" />
          </div>
        </div>
        <AppButton variant="secondary" size="sm" :disabled="!current" @click="startFromCurrent">{{ t('targetPage.settings.fromCurrent') }}</AppButton>
        <template v-if="target.basis === 'classes'">
          <label for="cible-modele" class="sr-only">{{ t('targetPage.settings.fromModel') }}</label>
          <AppSelect id="cible-modele" :key="modelPick" :model-value="''" size="sm" @update:model-value="startFromModel">
            <option value="">{{ t('targetPage.settings.fromModel') }}</option>
            <option v-for="model in MODELS" :key="model.key" :value="model.key">{{ model.name }}</option>
          </AppSelect>
        </template>
        <button type="button" class="rounded-md px-2 py-1 text-sm text-ink-2 underline-offset-4 hover:text-ink hover:underline" @click="clearTarget">
          {{ t('targetPage.settings.clear') }}
        </button>
      </div>

      <!-- Répartition en deux, d'après « Financier ou usage » (Snapshot) : le financier, que la cible
           répartit (un pourcentage par catégorie), puis l'usage, hors cible (montants, liste plus bas) -->
      <div v-if="usageAssets.length" class="px-4 pt-4 sm:px-6">
        <h4 class="text-sm font-semibold text-ink">{{ t('usageWealth.financial') }}</h4>
        <p class="mt-0.5 text-sm text-ink-3">{{ t('targetPage.settings.financialLead') }}</p>
      </div>
      <!-- Un pourcentage par catégorie -->
      <ul class="divide-y divide-line" :aria-label="t('targetPage.settings.title')">
        <li v-for="row in rows" :key="row.key" class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-2.5 sm:grid-cols-[15rem_5rem_minmax(0,1fr)_6rem] sm:px-6">
          <span class="flex min-w-0 items-center gap-2 text-ink">
            <span class="h-3 w-3 shrink-0 rounded-[3px]" :style="{ backgroundColor: seriesColor(row.color) }" aria-hidden="true"></span>
            <span class="truncate">{{ row.label }}</span>
          </span>
          <span class="text-right text-sm tabular-nums text-ink-3 sm:text-left">
            <span class="sr-only">{{ t('targetPage.today') }} :</span>{{ current ? `${formatDecimal(row.today)} %` : '–' }}
          </span>
          <!-- Mobile : curseur et champ sur une même ligne ; à partir de 640 px, chacun dans sa colonne -->
          <div class="col-span-2 flex items-center gap-3 sm:contents">
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            :value="row.target"
            class="min-w-0 flex-1 accent-accent sm:w-full"
            :aria-label="t('targetPage.settings.sliderA11y', { name: row.label })"
            @input="setShare(row.key, $event.target.value)"
          />
          <span class="flex shrink-0 items-center gap-1">
            <input
              type="number"
              min="0"
              max="100"
              step="0.5"
              :value="row.target"
              :class="[field, 'w-20 py-1 text-right tabular-nums']"
              :aria-label="t('targetPage.settings.inputA11y', { name: row.label })"
              @change="setShare(row.key, $event.target.value)"
            />
            <span class="text-ink-2">%</span>
          </span>
          </div>
        </li>
      </ul>

      <div class="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6" aria-live="polite">
        <p class="font-semibold tabular-nums" :class="balanced ? 'text-success' : 'text-danger'">
          {{ t('targetPage.total', { sum: formatDecimal(sum) }) }}
          <span v-if="!balanced" class="font-normal">
            · {{ sum < 100 ? t('targetPage.missing', { points: formatDecimal(100 - sum) }) : t('targetPage.over', { points: formatDecimal(sum - 100) }) }}
          </span>
        </p>
        <AppButton v-if="!balanced && sum > 0" variant="secondary" size="sm" @click="normalize">{{ t('targetPage.normalize') }}</AppButton>
        <p v-if="targetError" class="text-sm text-danger">{{ t('targetPage.saveError', { message: targetError }) }}</p>
      </div>

      <!-- Patrimoine d'usage : pour chaque type d'actif d'usage, un montant visé en monnaie d'aujourd'hui (vide : celui
           d'aujourd'hui), l'inflation et l'année cible, et ce montant ajusté de l'inflation ; hors plan d'actions -->
      <div v-if="usageRows.length" class="border-t border-line" data-testid="target-usage">
        <div class="flex flex-wrap items-end gap-x-4 gap-y-3 px-4 pt-4 sm:px-6">
          <div class="mr-auto max-w-2xl">
            <h4 class="text-sm font-semibold text-ink">{{ t('usageWealth.usage') }}</h4>
            <p class="mt-0.5 text-sm text-ink-3">
              {{ t('targetPage.settings.usageLead', { currency: currencyLabel() }) }}
              <router-link to="/charts/snapshot#patrimoine-usage" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">
                {{ t('annualReview.wealth.usageLink') }}
              </router-link>
            </p>
          </div>
          <AppButton v-if="Object.keys(usageTargets).length" variant="secondary" size="sm" @click="usageReset">{{ t('targetPage.settings.usageReset') }}</AppButton>
        </div>
        <!-- En-têtes des colonnes (à partir de 640 px ; sur mobile, chaque montant dit ce qu'il est par sa place) -->
        <div class="mt-3 hidden border-t border-line px-4 pt-2.5 text-xs font-semibold text-ink-3 sm:grid sm:grid-cols-[15rem_8rem_11rem_minmax(0,1fr)] sm:gap-x-4 sm:px-6" aria-hidden="true">
          <span>{{ t('targetPage.compare.columns.category') }}</span>
          <span>{{ t('targetPage.compare.columns.todayAmount') }}</span>
          <span class="text-right">{{ t('targetPage.compare.columns.usageWanted', { currency: currencyLabel() }) }}</span>
          <span>{{ t('targetPage.compare.columns.usageInflated', { year: usageGoalView.year }) }}</span>
        </div>
        <ul class="mt-3 divide-y divide-line border-t border-line sm:mt-0 sm:border-t-0" :aria-label="t('targetPage.settings.usageTitle')">
          <li v-for="row in usageRows" :key="row.key" class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:grid-cols-[15rem_8rem_11rem_minmax(0,1fr)] sm:px-6">
            <span class="flex min-w-0 items-center gap-2 text-ink">
              <span class="h-3 w-3 shrink-0 rounded-[3px]" :style="{ backgroundColor: seriesColor(row.color) }" aria-hidden="true"></span>
              <span class="min-w-0">
                <span class="block sm:truncate">{{ row.label }}</span>
                <span v-if="row.subs" class="block truncate text-xs text-ink-3">{{ row.subs }}</span>
              </span>
            </span>
            <span class="text-right text-sm tabular-nums text-ink-3 sm:text-left">
              <span class="sr-only">{{ t('targetPage.today') }} :</span>{{ formatAmount(row.today) }}
            </span>
            <input
              type="number"
              min="0"
              step="1000"
              :value="row.set ? row.wanted : ''"
              :placeholder="String(Math.round(row.today))"
              :class="[field, 'w-full py-1 text-right tabular-nums']"
              :aria-label="t('targetPage.settings.usageInputA11y', { name: row.label, currency: currencyLabel() })"
              @change="setUsageTarget(row.key, $event.target.value)"
            />
            <span class="text-right text-sm tabular-nums text-ink-2 sm:text-left">{{ t('targetPage.settings.usageInflatedRow', { amount: formatAmount(row.inflated), year: usageGoalView.year }) }}</span>
          </li>
        </ul>
        <p class="border-t border-line px-4 py-3 text-sm font-semibold tabular-nums text-ink sm:px-6" aria-live="polite">
          {{ t('targetPage.settings.usageTotal', { today: formatAmount(usageGoalView.today), wanted: formatAmount(usageGoalView.wanted), inflated: formatAmount(usageGoalView.inflated), year: usageGoalView.year }) }}
        </p>
      </div>

    </section>

    <!-- 3. Plan d'actions -->
    <section aria-labelledby="titre-plan" class="mt-10 rounded-xl border border-line bg-paper shadow-soft">
      <div class="border-b border-line px-4 py-4 sm:px-6">
        <h2 id="titre-plan" class="text-h3 text-ink">{{ t('targetPage.plan.title', { year }) }}</h2>
        <p class="mt-1 text-sm text-ink-2">{{ t('targetPage.plan.lead', { amount: formatAmount(flows.monthly) }) }}</p>
      </div>
      <p v-if="!current" class="px-4 py-6 text-ink-2 sm:px-6">{{ t('targetPage.compare.noData') }}</p>
      <p v-else-if="!balanced" class="px-4 py-6 text-ink-2 sm:px-6">{{ t('targetPage.plan.invalidSum') }}</p>
      <template v-else-if="actions">
        <p class="px-4 pt-4 font-semibold sm:px-6" :class="actions.reachedYear !== null ? 'text-success' : 'text-ink'">{{ planSummary }}</p>
        <!-- Une ligne par année, une colonne par catégorie : + à verser ou acheter, − à vendre -->
        <div v-if="planSteps.length" class="mt-3 overflow-x-auto">
          <table class="w-full border-collapse text-sm" :style="{ minWidth: `${10 + planColumns.length * 8}rem` }">
            <caption class="sr-only">{{ t('targetPage.plan.tableCaption') }}</caption>
            <thead>
              <tr class="border-y border-line-strong text-left text-xs font-semibold text-ink-3">
                <th scope="col" class="px-4 py-2.5 sm:px-6">{{ t('targetPage.plan.year') }}</th>
                <th v-for="col in planColumns" :key="col.key" scope="col" class="px-3 py-2.5 text-right">
                  <span class="inline-flex items-center gap-1.5">
                    <span class="h-2.5 w-2.5 shrink-0 rounded-sm" :style="{ backgroundColor: seriesColor(col.color) }" aria-hidden="true"></span>
                    {{ col.label }}
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="step in planSteps" :key="step.year" class="border-b border-line last:border-b-0">
                <th scope="row" class="px-4 py-2 text-left font-semibold tabular-nums text-ink sm:px-6">{{ step.year }}</th>
                <td v-for="col in planColumns" :key="col.key" class="px-3 py-2 text-right tabular-nums" :class="step.cells[col.key]?.sell ? 'text-danger' : 'text-ink'">
                  <span v-if="step.cells[col.key]" :title="step.cells[col.key].text">{{ step.cells[col.key].short }}</span>
                  <span v-else class="text-ink-3" aria-hidden="true">·</span>
                </td>
              </tr>
            </tbody>
          </table>
          <p class="px-4 pt-3 text-xs text-ink-3 sm:px-6">{{ t('targetPage.plan.legend') }}</p>
        </div>
        <p v-if="!planSteps.length" class="px-4 py-4 text-ink-2 sm:px-6">{{ t('targetPage.plan.nothing') }}</p>
        <p class="border-t border-line px-4 py-3 text-xs text-ink-3 sm:px-6">{{ t(`targetPage.plan.assumption.${planUnit}`, { rate: formatDecimal(plan.rate), inflation: formatDecimal(plan.inflation) }) }}</p>
      </template>
    </section>

  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import AppSelect from '../components/ui/AppSelect.vue'
import { useI18n } from 'vue-i18n'
import AppButton from '../components/ui/AppButton.vue'
import SegmentedControl from '../components/ui/SegmentedControl.vue'
import TriangleCard from '../components/TriangleCard.vue'
import AssetRing from '../components/AssetRing.vue'
import WealthSides from '../components/WealthSides.vue'
import CompoundProjection from '../components/plan/CompoundProjection.vue'
import { useCompound } from '../composables/useCompound.js'
import { usePlan } from '../composables/usePlan.js'
import { amountNote } from '../lib/amounts.js'
import { currencyLabel, formatAmount, formatDecimal, formatDecimal2 } from '../lib/format.js'
import { MODELS } from '../lib/models.js'
import { clearTarget, modelTarget, targetError, updateTarget } from '../lib/modelTarget.js'
import { CONTEXT, NEGATIVE, seriesColor } from '../lib/palette.js'
import { planUnit } from '../lib/plan.js'
import { BASES, TOLERANCE, buildPlan, categories, categoryColors, categoryLabel, currentAmounts, formatPoints, targetAmounts, targetSum, usageGoal, wealthSides } from '../lib/target.js'
import { isChartVisible } from '../lib/hiddenCharts.js'
import { onlyUsage, splitUsage, usageSubtypes, withoutUsage } from '../lib/usageWealth.js'
import { usageTable } from '../lib/usageTable.js'

const { t } = useI18n()

const field =
  'rounded-lg border border-line-strong bg-paper px-3 py-2 text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'

// Ton plan (bandeau du haut) : année, versement, rendement, inflation, départ ; ta cible (profil) : la répartition visée
const { portfolio, current: plan } = usePlan()
const { thisYear, year, flows, span, amounts: scaled } = useCompound()
const target = computed(() => modelTarget.value)
const basis = computed(() => target.value.basis)
// Parts financières visées : depreciating (véhicules…, d'usage par nature) n'y est pas, sauf s'il est choisi en
// financier et détenu ; une ancienne part gardée sur le profil est retirée au prochain réglage
const shares = computed(() => {
  const all = target.value[basis.value] ?? {}
  if (basis.value !== 'types' || (current.value?.amounts.depreciating ?? 0) > 0 || !('depreciating' in all)) return all
  return Object.fromEntries(Object.entries(all).filter(([key]) => key !== 'depreciating'))
})
const sum = computed(() => Math.round(targetSum(shares.value) * 100) / 100)
const balanced = computed(() => Math.abs(sum.value - 100) < 0.01)

const basisOptions = computed(() => BASES.map((value) => ({ value, label: t(`targetPage.settings.bases.${value}`) })))

// Aujourd'hui : montants nets par catégorie, sans le patrimoine d'usage (résidence,
// voiture… : on ne les rééquilibre pas ; lib/usageWealth.js), comme l'écart à ta cible de Snapshot
const invested = computed(() => withoutUsage(portfolio.data.value, usageSubtypes.value))
const current = computed(() => currentAmounts(invested.value, basis.value, 'net'))
// Départ du plan, par catégorie : les montants de la feuille, ou à l'échelle du départ que tu as choisi
const start = computed(() => (current.value ? scaled(current.value.amounts) : {}))
const total = computed(() => Object.values(start.value).reduce((sum, value) => sum + value, 0))
const usageSplit = computed(() => splitUsage(portfolio.data.value, usageSubtypes.value, 'net'))
const usageExcluded = computed(() => usageSplit.value?.subtypes ?? [])
const hasUsage = computed(() => usageExcluded.value.length > 0)
// Répartition visée en deux : le patrimoine d'usage par type d'actif (montant d'usage, sous-types), d'après le choix de
// Snapshot (lib/usageTable.js)
const usageAssets = computed(() => {
  const table = usageTable(portfolio.data.value, usageSubtypes.value, 'net')
  return (table?.assets ?? [])
    .map((entry) => ({
      asset: entry.asset,
      key: entry.asset.trim().toLowerCase(),
      amount: entry.subs.reduce((sum, item) => sum + item.usageAmount, 0),
      subs: entry.subs.filter((item) => item.side !== 'financial').map((item) => item.sub || '–'),
    }))
    .filter((entry) => entry.subs.length)
})
const usageKeys = computed(() => new Set(usageAssets.value.map((entry) => entry.key)))

// Patrimoine d'usage visé : un montant par type d'actif en monnaie d'aujourd'hui (vide : celui d'aujourd'hui), ajusté
// de l'inflation jusqu'à l'année de ton plan ; lib/target.js, usageGoal
const usageCurrent = computed(() => currentAmounts(onlyUsage(portfolio.data.value, usageSubtypes.value), 'types', 'net'))
const usageTargets = computed(() => target.value.usageTargets ?? {})
// Quelque chose de réglé pour l'usage : sinon, sous l'anneau Cible, l'usage garde sa valeur d'aujourd'hui
const usageSet = computed(() => Object.keys(usageTargets.value).length > 0)
const usageKeyList = computed(() => {
  const held = Object.keys(usageCurrent.value?.amounts ?? {})
    .filter((key) => usageCurrent.value.amounts[key] > 0)
    .sort((a, b) => usageCurrent.value.amounts[b] - usageCurrent.value.amounts[a])
  return [...held, ...Object.keys(usageTargets.value).filter((key) => !held.includes(key))]
})
const usageColors = computed(() => categoryColors(usageKeyList.value, 'types'))
const usageSubsOf = computed(() => Object.fromEntries(usageAssets.value.map((entry) => [entry.key, entry.subs.join(', ')])))
const usageLabel = (key) => t('targetPage.settings.usagePart', { name: categoryLabel(key, 'types', usageCurrent.value?.names) })
const usageGoalView = computed(() =>
  usageGoal({
    amounts: usageCurrent.value?.amounts ?? {},
    targets: usageTargets.value,
    inflation: plan.value.inflation,
    fromYear: thisYear,
    toYear: year.value,
  }),
)
const usageRows = computed(() =>
  usageKeyList.value.map((key) => ({
    key,
    label: usageLabel(key),
    subs: usageSubsOf.value[key] ?? '',
    color: usageColors.value[key],
    ...(usageGoalView.value.rows[key] ?? { today: 0, wanted: 0, set: false, diff: 0, inflated: 0 }),
  })),
)
const usageGoalRows = computed(() => usageRows.value.filter((row) => row.today > 0 || row.wanted > 0))
const usageHint = computed(() => {
  const view = usageGoalView.value
  const rate = plan.value.inflation
  return t('targetPage.compare.usageHint', { currency: currencyLabel(), rate: formatDecimal(rate), year: view.year, factor: formatDecimal2(view.factor) })
})
function setUsageTarget(key, raw) {
  const text = String(raw).trim()
  const value = Number(text.replace(',', '.'))
  const next = { ...usageTargets.value }
  if (text === '' || !Number.isFinite(value)) delete next[key]
  else next[key] = clamp(Math.round(value), 0, 1e11)
  updateTarget({ usageTargets: next })
}
function usageReset() {
  updateTarget({ usageTargets: {} })
}
const keys = computed(() => {
  const held = Object.keys(current.value?.amounts ?? {}).filter((key) => current.value.amounts[key] > 0)
  const list = categories(basis.value, held)
  // Une catégorie de la cible absente de la liste (type d'une autre feuille) reste visible
  return [...list, ...Object.keys(shares.value).filter((key) => !list.includes(key))]
})

// Couleurs et libellés des catégories : les mêmes que l'écart à ta cible de Snapshot (lib/target.js)
const colors = computed(() => categoryColors(keys.value, basis.value))

// Un type d'actif qui a aussi du patrimoine d'usage (real estate : ta résidence) : « Real estate · financier » dans la
// cible, « Real estate · usage » dans la liste hors cible
const labelOf = (key) => {
  const label = categoryLabel(key, basis.value, current.value?.names)
  return basis.value === 'types' && usageKeys.value.has(key) ? t('targetPage.settings.financialPart', { name: label }) : label
}

const todayShare = (key) => (current.value ? ((current.value.amounts[key] ?? 0) / current.value.total) * 100 : 0)

const rows = computed(() =>
  keys.value.map((key) => ({ key, label: labelOf(key), color: colors.value[key], today: todayShare(key), target: Number(shares.value[key] ?? 0) })),
)

// Réglages (enregistrés sur le profil peu après chaque changement)
const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
function setShare(key, raw) {
  const value = clamp(Math.round(Number(raw) * 2) / 2 || 0, 0, 100)
  updateTarget({ [basis.value]: { ...shares.value, [key]: value } })
}
function setBasis(value) {
  updateTarget({ basis: value })
}
/** Pourcentages arrondis au demi-point, la somme ramenée à 100 sur la plus grosse catégorie. */
function toHundred(values) {
  const total = Object.values(values).reduce((s, v) => s + v, 0)
  if (!(total > 0)) return {}
  const out = Object.fromEntries(Object.entries(values).filter(([, v]) => v > 0).map(([k, v]) => [k, Math.round((v / total) * 200) / 2]))
  const biggest = Object.keys(out).sort((a, b) => out[b] - out[a])[0]
  if (biggest) out[biggest] = Math.round((out[biggest] + 100 - Object.values(out).reduce((s, v) => s + v, 0)) * 2) / 2
  return out
}
function normalize() {
  updateTarget({ [basis.value]: toHundred(shares.value) })
}
function startFromCurrent() {
  if (current.value) updateTarget({ [basis.value]: toHundred(current.value.amounts) })
}
// Liste « Partir d'un modèle » : toujours affichée sur son invite (valeur ''), le choix s'applique puis s'efface
const modelPick = ref(0) // nouvelle clé : la liste revient sur son invite
function startFromModel(key) {
  const model = MODELS.find((m) => m.key === key)
  modelPick.value += 1
  if (!model) return
  const values = {}
  for (const [cls, value] of model.allocation) values[cls] = (values[cls] ?? 0) + value
  updateTarget({ classes: toHundred(values) })
}

// 2. Anneaux et écarts : une part par catégorie, dans l'ordre des catégories (le même sur les deux anneaux)
/** Parts d'un anneau : `amountOf(key)` montant de la catégorie, `total` base des parts ; les parts nulles sont ignorées. */
function ringParts(amountOf, total) {
  return keys.value
    .map((key, slot) => ({ name: labelOf(key), value: amountOf(key), share: total > 0 ? amountOf(key) / total : 0, color: colors.value[key], slot }))
    .filter((part) => part.value > 0)
}
const todayParts = computed(() => (current.value ? ringParts((key) => start.value[key] ?? 0, total.value) : []))
// Cible : montant visé de chaque part (part visée × somme finale à l'année visée), comme la colonne « Montant cible »
const targetParts = computed(() =>
  finalAmounts.value ? ringParts((key) => finalAmounts.value.rows[key]?.wanted ?? 0, finalAmounts.value.finalTotal) : [],
)

// Somme finale à la date de l'objectif (aujourd'hui + versements + rendement) et montant visé par catégorie :
// cible % × somme finale ; « À investir ou vendre » = montant visé − montant d'aujourd'hui (lib/target.js)
const finalAmounts = computed(() =>
  current.value
    ? targetAmounts({ amounts: start.value, target: shares.value, ...flows.value, ...span.value })
    : null,
)
const targetTotal = computed(() => targetSum(shares.value))

// Sous les anneaux : financier (les anneaux), usage (hors cible, sa valeur d'aujourd'hui aussi pour l'année visée), total
const ringsShown = computed(() => isChartVisible('models-target-pies'))
const sides = computed(() =>
  current.value
    ? wealthSides({
        financialToday: total.value,
        financialTarget: finalAmounts.value?.finalTotal ?? null,
        usage: usageSplit.value?.usage ?? 0,
        usageTarget: usageSet.value ? usageGoalView.value[planUnit.value === 'real' ? 'wanted' : 'inflated'] : null,
      })
    : null,
)

const gapRows = computed(() =>
  rows.value
    .filter((row) => row.today > 0.05 || row.target > 0)
    .map((row) => {
      const amounts = finalAmounts.value?.rows[row.key] ?? { today: 0, wanted: 0, diff: 0 }
      return { ...row, gap: row.target - row.today, todayAmount: amounts.today, targetAmount: amounts.wanted, move: amounts.diff }
    }),
)

const signedPoints = formatPoints
const signedAmount = (value) => (Math.abs(value) < 0.5 ? '–' : `${value > 0 ? '+' : '−'}${formatAmount(Math.abs(value))}`)

// 3. Plan d'actions
const actions = computed(() => {
  if (!current.value || !balanced.value) return null
  return buildPlan({ amounts: start.value, target: shares.value, ...flows.value, ...span.value })
})

// Une ligne par année où il y a quelque chose à faire ; dans chaque case, + (verser, acheter) ou − (vendre, retirer)
const OUT = '__retrait'
const planSteps = computed(() =>
  (actions.value?.steps ?? [])
    .map((step) => {
      const cells = {}
      const rebalance = Object.keys(step.sells).length > 0
      for (const [key, amount] of Object.entries(step.buys)) {
        if (amount < 1) continue
        cells[key] = {
          sell: false,
          short: `+${formatAmount(amount)}`,
          text: t(rebalance ? 'targetPage.plan.buyBack' : 'targetPage.plan.buy', { amount: formatAmount(amount), name: labelOf(key) }),
        }
      }
      for (const [key, amount] of Object.entries(step.sells)) {
        if (amount < 1) continue
        cells[key] = { sell: true, short: `−${formatAmount(amount)}`, text: t('targetPage.plan.sell', { amount: formatAmount(amount), name: labelOf(key) }) }
      }
      // Retrait de l'année : sa propre colonne, à la fin
      if (step.withdrawn >= 1) {
        cells[OUT] = { sell: true, short: `−${formatAmount(step.withdrawn)}`, text: t('targetPage.plan.withdrawalText', { amount: formatAmount(step.withdrawn) }) }
      }
      return { year: step.year, cells }
    })
    .filter((step) => Object.keys(step.cells).length),
)
const planColumns = computed(() => {
  const used = new Set(planSteps.value.flatMap((step) => Object.keys(step.cells)))
  const columns = keys.value.filter((key) => used.has(key)).map((key) => ({ key, label: labelOf(key), color: colors.value[key] ?? CONTEXT }))
  return used.has(OUT) ? [{ key: OUT, label: t('targetPage.plan.withdrawal'), color: NEGATIVE }, ...columns] : columns
})

const planSummary = computed(() => {
  const p = actions.value
  if (!p) return ''
  if (p.already) return t('targetPage.plan.already')
  if (p.reachedYear !== null) return t('targetPage.plan.reached', { year: p.reachedYear })
  return t('targetPage.plan.needSales', { year: year.value })
})
</script>
