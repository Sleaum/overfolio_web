// Your plan : les deux graphiques de la vie du plan ont le même axe (lib/charts/lifeWealth.js, lib/charts/targetGrowth.js).
import { describe, expect, it } from 'vitest'
import { lifeWealthOption } from '../src/lib/charts/lifeWealth.js'
import { targetGrowthOption } from '../src/lib/charts/targetGrowth.js'

const path = [2026, 2027].map((year) => ({ year, total: 100, contributions: 0, interest: 0, withdrawals: 0, contribution: 0, withdrawal: 0, pension: 0, need: 0 }))

describe('axe des graphiques de Your plan', () => {
  it('mêmes années, mêmes marges et mêmes libellés', () => {
    const wealth = lifeWealthOption({ path, birthYear: 1990 })
    const growth = targetGrowthOption(path, 100, undefined, { birthYear: 1990 })
    expect(growth.xAxis.data).toEqual(wealth.xAxis[1].data)
    expect([growth.grid.left, growth.grid.right]).toEqual([wealth.grid[0].left, wealth.grid[0].right])
    expect(growth.xAxis.axisLabel.formatter('2027')).toBe(wealth.xAxis[1].axisLabel.formatter('2027'))
  })

  it('finissent à la dernière année du plan, celle du décès', () => {
    const wealth = lifeWealthOption({ path, birthYear: 1990 })
    const growth = targetGrowthOption(path, 100, undefined, { birthYear: 1990 })
    for (const axis of [...wealth.xAxis, growth.xAxis]) expect(axis.data).toEqual(['2026', '2027'])
    for (const option of [wealth, growth]) expect(option.tooltip.formatter([{ dataIndex: 1 }])).toContain('2027')
  })
})
