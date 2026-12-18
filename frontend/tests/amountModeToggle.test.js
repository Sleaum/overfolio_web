// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import AmountModeToggle from '../src/components/AmountModeToggle.vue'
import { i18n } from '../src/i18n/index.js'

const render = (page) => mount(AmountModeToggle, { props: { page }, global: { plugins: [i18n] } })

describe('bouton Brut / Net de Charts', () => {
  it('se montre sur les pages qu’il change', () => {
    for (const page of ['flow', 'snapshot', 'envelopes', '']) {
      const wrapper = render(page)
      expect(wrapper.find('[role="group"]').exists(), page).toBe(true)
      expect(wrapper.find('[data-testid="amount-mode-fixed"]').exists(), page).toBe(false)
    }
  })

  it('laisse la place à une phrase sur les pages qu’il ne change pas', () => {
    const notes = {
      performance: 'Toujours en net',
      strategy: 'actions',
      volatility: 'prix',
      budget: 'flux',
    }
    for (const [page, words] of Object.entries(notes)) {
      const wrapper = render(page)
      expect(wrapper.find('[role="group"]').exists(), page).toBe(false)
      expect(wrapper.find('[data-testid="amount-mode-fixed"]').text(), page).toContain(words)
    }
  })
})
