// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import SideFigures from '../src/components/SideFigures.vue'
import { i18n } from '../src/i18n/index.js'
import { gapRow, sideFigures, useSideFigures } from '../src/lib/sideFigures.js'

const page = (value) =>
  mount(
    defineComponent({
      setup() {
        useSideFigures(() => ({ period: 'mai 2026', rows: [{ key: 'total', label: 'Total', value: value.value }] }))
        return () => h('div')
      },
    }),
  )

describe('panneau « Chiffres » du menu', () => {
  afterEach(() => {
    sideFigures.value = null
  })

  it('montre les chiffres de la page ouverte, puis ceux de la suivante', async () => {
    const panel = mount(SideFigures, { global: { plugins: [i18n] } })
    const first = ref('12')
    const one = page(first)
    await nextTick()
    expect(panel.get('[data-testid="side-total"]').text()).toContain('12')
    first.value = '13'
    await nextTick()
    await nextTick()
    expect(panel.get('[data-testid="side-total"]').text()).toContain('13')
    const two = page(ref('99'))
    one.unmount()
    await nextTick()
    expect(panel.get('[data-testid="side-total"]').text()).toContain('99')
    two.unmount()
    await nextTick()
    expect(panel.find('[data-testid="side-figures"]').exists()).toBe(false)
  })

  it('écrit l’écart avec un ETF en points, rien s’il en manque un', () => {
    expect(gapRow(0.05, 0.08, 'MSCI World')).toMatchObject({ negative: true, value: '−3 pts' })
    expect(gapRow(0.05, null, 'MSCI World')).toBeNull()
  })
})
