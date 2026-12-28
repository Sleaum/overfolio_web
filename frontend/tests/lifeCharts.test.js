// Your plan : les deux graphiques de la vie du plan ont le même axe (lib/charts/lifeWealth.js, lib/charts/targetGrowth.js).
import { describe, expect, it } from 'vitest'
import { lifeWealthOption } from '../src/lib/charts/lifeWealth.js'
import { targetGrowthOption } from '../src/lib/charts/targetGrowth.js'

const path = [2026, 2027].map((year) => ({ year, total: 100, contributions: 0, interest: 0, withdrawals: 0, contribution: 0, withdrawal: 0, pension: 0, need: 0 }))
const axis = [2026, 2027, 2028]

describe('axe des graphiques de Your plan', () => {
  it('mêmes années, mêmes marges et mêmes libellés', () => {
    const wealth = lifeWealthOption({ path, axis, birthYear: 1990 })
    const growth = targetGrowthOption(path, 100, undefined, { axis, birthYear: 1990 })
    expect(growth.xAxis.data).toEqual(wealth.xAxis[1].data)
    expect([growth.grid.left, growth.grid.right]).toEqual([wealth.grid[0].left, wealth.grid[0].right])
    expect(growth.xAxis.axisLabel.formatter('2027')).toBe(wealth.xAxis[1].axisLabel.formatter('2027'))
  })

  it('l’infobulle d’une année après le décès ne donne que l’année', () => {
    for (const option of [lifeWealthOption({ path, axis, birthYear: 1990 }), targetGrowthOption(path, 100, undefined, { axis, birthYear: 1990 })]) {
      expect(option.tooltip.formatter([{ dataIndex: 2 }])).toContain('2028')
    }
  })
})
