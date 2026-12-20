<!--
  Page « Calendar » de la rubrique Macro (/macro/calendar, menu à gauche : MacroLayout.vue) : quand les banques
  centrales décident de leurs taux.
  - la prochaine décision de la BCE, de la Réserve fédérale et de la Banque de Thaïlande : date, jours restants,
    nouvelles projections, taux directeur actuel et son dernier mouvement (GET /api/macro/, policy_rate) ;
  - toutes les décisions mois par mois, celles déjà passées en retrait ; la règle de la Chine (LPR le 20 du mois) ;
  - les calendriers officiels, la date de vérification, et un avertissement quand toutes les dates sont passées.
  Dates : lib/macroCalendar.js (recopiées des calendriers officiels).
-->
<template>
  <MacroPage :menu="MENU_NAMES.mac_calendar" :title="t('macroBoard.calendar.title')" :lead="t('macroBoard.calendar.lead')" :state="state" :sources="['bis']" :limits="tList('macroBoard.calendar.limits')" :spans="false">
    <p v-if="outdated" role="status" class="mt-6 rounded-lg border border-line bg-wash px-4 py-3 text-ink-2">{{ t('macroBoard.calendar.outdated', { date: formatDateLong(CALENDAR_CHECKED) }) }}</p>

    <section class="mt-8" aria-labelledby="titre-prochaines">
      <h2 id="titre-prochaines" class="text-h3 text-ink">{{ t('macroBoard.calendar.nextTitle') }}</h2>
      <ul class="mt-4 grid gap-4 sm:grid-cols-3">
        <li v-for="card in cards" :key="card.bank" class="rounded-xl border border-line bg-paper p-5 shadow-soft" :data-testid="`macro-next-${card.bank}`">
          <h3 class="font-semibold text-ink">{{ t(`macroBoard.calendar.banks.${card.bank}`) }}</h3>
          <template v-if="card.next">
            <p class="mt-2 text-2xl font-bold text-ink">{{ formatDateLong(card.next.date) }}</p>
            <p class="mt-1 text-sm text-ink-2">
              {{ card.days === 0 ? t('macroBoard.calendar.today') : t('macroBoard.calendar.inDays', { days: formatNumber(card.days) }, card.days) }}
              <span v-if="card.next.projections"> · {{ t('macroBoard.calendar.projections') }}</span>
            </p>
          </template>
          <p v-else class="mt-2 text-ink-2">{{ t('macroBoard.calendar.noDate') }}</p>
          <p v-if="card.rate" class="mt-3 border-t border-line pt-3 text-sm text-ink-2">
            {{ t('macroBoard.calendar.currentRate', { rate: formatRate(card.rate[1]), month: periodLabel(card.rate[0]) }) }}
            <span v-if="card.move"> {{ t(`macroBoard.calendar.${card.move.to > card.move.from ? 'lastUp' : 'lastDown'}`, { month: periodLabel(card.move.period) }) }}</span>
          </p>
        </li>
      </ul>
    </section>

    <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-calendrier">
      <header class="border-b border-line px-4 py-4 sm:px-6">
        <h2 id="titre-calendrier" class="text-h3 text-ink">{{ t('macroBoard.calendar.listTitle') }}</h2>
        <p class="mt-1 max-w-3xl text-ink-2">{{ t('macroBoard.calendar.listNote', { date: formatDateLong(CALENDAR_CHECKED) }) }}</p>
      </header>
      <div class="p-4 sm:p-6">
        <div v-for="group in months" :key="group.month" class="mb-5 last:mb-0">
          <h3 class="text-sm font-semibold uppercase tracking-wide text-ink-3">{{ formatMonthYear(`${group.month}-01`) }}</h3>
          <ul class="mt-2 divide-y divide-line">
            <li v-for="item in group.items" :key="`${item.bank}-${item.date}`" class="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2" :class="item.date < today ? 'text-ink-3' : 'text-ink'">
              <span class="w-44 shrink-0 tabular-nums">{{ formatDateLong(item.date) }}</span>
              <span class="flex items-center gap-2 font-medium">
                <span class="h-2.5 w-2.5 rounded-full" :style="{ background: seriesColor(ZONE_COLORS[CENTRAL_BANKS[item.bank].zone]) }" aria-hidden="true"></span>
                {{ t(`macroBoard.calendar.banks.${item.bank}`) }}
              </span>
              <span v-if="item.noDecision" class="text-sm text-ink-3">{{ t('macroBoard.calendar.noDecision') }}</span>
              <span v-else-if="item.projections" class="text-sm text-ink-2">{{ t('macroBoard.calendar.projections') }}</span>
              <span v-if="item.date < today" class="ml-auto text-xs text-ink-3">{{ t('macroBoard.calendar.past') }}</span>
            </li>
          </ul>
        </div>
        <p class="mt-6 text-sm text-ink-3">{{ t('macroBoard.calendar.china') }}</p>
      </div>
    </section>

    <section class="mt-8 max-w-3xl text-ink-2" aria-labelledby="titre-officiels">
      <h2 id="titre-officiels" class="text-h3 text-ink">{{ t('macroBoard.calendar.officialTitle') }}</h2>
      <ul class="mt-3 space-y-1">
        <li v-for="(bank, key) in CENTRAL_BANKS" :key="key">
          <a :href="bank.url" target="_blank" rel="noopener" class="font-semibold text-accent underline-offset-4 hover:underline">{{ t(`macroBoard.calendar.banks.${key}`) }}</a>
        </li>
      </ul>
    </section>
  </MacroPage>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import MacroPage from '../components/macro/MacroPage.vue'
import { tList } from '../i18n/index.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { formatDateLong, formatMonthYear, formatNumber } from '../lib/format.js'
import { CALENDAR_CHECKED, CENTRAL_BANKS, calendarOutdated, daysUntil, decisionsByMonth, nextDecisions, todayIso } from '../lib/macroCalendar.js'
import { formatRate, lastMove, latestPoint, periodLabel, useMacroSeries, ZONE_COLORS } from '../lib/macroBoard.js'
import { seriesColor } from '../lib/palette.js'

const { t } = useI18n()

const state = useMacroSeries(['policy_rate'])
const today = todayIso()
const outdated = calendarOutdated(today)
const months = decisionsByMonth(today)

const cards = computed(() => {
  const next = nextDecisions(today)
  return Object.entries(CENTRAL_BANKS).map(([bank, info]) => {
    const points = state.series.policy_rate?.points?.[info.zone] ?? []
    return {
      bank,
      next: next[bank],
      days: next[bank] ? daysUntil(next[bank].date, today) : null,
      rate: latestPoint(points),
      move: lastMove(points),
    }
  })
})
</script>
