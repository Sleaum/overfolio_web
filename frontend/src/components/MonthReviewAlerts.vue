<!--
  Month review : les alertes du mois choisi (lib/monthReviewAlerts.js), dans la même liste que celles d'Annual review
  (components/AlertList.vue). Une alerte fix: mène à Sheet. Dessous, « Ce qui est vérifié », replié, dit les règles et les
  seuils, comme sur Snapshot.
-->
<template>
  <AlertList
    :title="t('monthReview.alerts.title')"
    :lead="t('monthReview.alerts.lead')"
    :none="t('monthReview.alerts.none')"
    :alerts="alerts"
    title-id="titre-mois-alertes"
    testid="review-alert"
  >
    <details class="border-t border-line px-4 py-3 text-sm text-ink-3 sm:px-6" data-testid="review-alerts-checks">
      <summary class="cursor-pointer select-none hover:text-ink">{{ t('monthAlerts.checksTitle') }}</summary>
      <dl class="mt-2 space-y-2">
        <div v-for="tag in ['fix', 'warn', 'info']" :key="tag">
          <dt><code class="font-mono font-semibold text-ink-2">{{ tag }}:</code> {{ t(`monthAlerts.tags.${tag}`) }}</dt>
          <dd>
            <ul class="mt-0.5 list-disc space-y-0.5 pl-5">
              <li v-for="check in tList(`monthReview.alerts.checks.${tag}`, LIMITS)" :key="check">{{ check }}</li>
            </ul>
          </dd>
        </div>
      </dl>
      <p class="mt-2">{{ t('monthReview.alerts.checksNote', LIMITS) }}</p>
    </details>
  </AlertList>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AlertList from './AlertList.vue'
import { tList } from '../i18n/index.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { formatAmount, formatAmountChange, formatChange, formatDateLong, formatDecimal, formatMonthKey, percent, percentPrecise } from '../lib/format.js'
import { REVIEW_LIMITS, reviewAlerts } from '../lib/monthReviewAlerts.js'

const { t } = useI18n()

const props = defineProps({
  review: { type: Object, required: true }, // bilan du mois (lib/monthReview.js)
  history: { type: Object, required: true },
  inout: { type: Object, default: null },
  today: { type: String, required: true }, // AAAA-MM-JJ : le versement du mois en cours peut encore arriver
})

const LIMITS = {
  ...REVIEW_LIMITS.contributions,
  ratio: REVIEW_LIMITS.ratio,
  drop: percent(REVIEW_LIMITS.drop),
  minimum: percentPrecise(REVIEW_LIMITS.minimum),
}
const SHEET = { to: '/googlesheet', link: MENU_NAMES.sheet }

/** Pire ou meilleur mois : depuis le dernier qui a fait pire ou mieux, sinon depuis le début des relevés. */
const extreme = (key, { rate, since, count }) =>
  since
    ? t(`monthReview.alerts.${key}`, { since: formatMonthKey(since), rate: formatChange(rate) })
    : t(`monthReview.alerts.${key}Ever`, { count, rate: formatChange(rate) })

const TEXTS = {
  gap: ({ count }) => t('monthReview.alerts.gap', { count }),
  suspect: ({ line }) =>
    t(line.kind === 'price' ? 'monthReview.alerts.price' : `monthAlerts.suspect.${line.kind}`, {
      name: line.name,
      since: formatDateLong(props.review.start.iso),
      amount: line.kind === 'gone' ? formatAmount(Math.abs(line.amount)) : formatAmountChange(line.amount),
      change: line.ratio === null ? '' : formatChange(line.ratio - 1),
    }),
  contribution: () => t('monthReview.alerts.contribution', { month: formatMonthKey(props.review.key) }),
  frozen: ({ names }) => t('monthReview.alerts.frozen', { names: names.join(', '), since: formatDateLong(props.review.start.iso) }),
  move: ({ move }) => t('monthReview.alerts.move', { name: move.label, change: formatChange(move.change), ratio: formatDecimal(move.ratio), usual: percentPrecise(move.usual) }),
  drop: ({ drop }) => t('monthReview.alerts.drop', { name: drop.label, limit: percent(REVIEW_LIMITS.drop), change: formatChange(drop.change), date: formatDateLong(drop.high) }),
  worst: (alert) => extreme('worst', alert),
  best: (alert) => extreme('best', alert),
  milestone: ({ amount }) => t('monthReview.alerts.milestone', { amount: formatAmount(amount) }),
}

const alerts = computed(() =>
  reviewAlerts(props.review, props.history, props.inout, props.today).map((alert) => ({
    ...alert,
    ...(alert.tag === 'fix' ? SHEET : {}),
    text: TEXTS[alert.key](alert),
  })),
)
</script>
