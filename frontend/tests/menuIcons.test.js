// Menus de gauche : une icône pour chaque entrée (lib/menuIcons.js, components/SectionLayout.vue).
import { describe, expect, it } from 'vitest'
import sheetLayout from '../src/views/SheetLayout.vue?raw'
import { VISIBILITY_KINDS } from '../src/lib/access.js'
import { visibleMenu } from '../src/lib/charts/index.js'
import { EXPLORE_MENU } from '../src/lib/explore.js'
import { MENU_ICONS } from '../src/lib/menuIcons.js'
import { PLAN_PAGES } from '../src/lib/planMenu.js'

describe('icônes des menus de gauche', () => {
  it('chaque entrée a la sienne', () => {
    const sheet = [...sheetLayout.matchAll(/\{ key: '(\w+)'/g)].map((found) => found[1])
    expect(sheet.length).toBeGreaterThan(3)
    const keys = [...sheet, ...visibleMenu().map((item) => item.key), 'inputs', ...PLAN_PAGES.map((page) => page.key), ...EXPLORE_MENU.flatMap((item) => [item.key, ...item.children.map((page) => page.key)]), ...VISIBILITY_KINDS]
    expect(keys.filter((key) => !MENU_ICONS[key])).toEqual([])
  })

  it('deux entrées n’ont jamais la même', () => {
    const icons = Object.values(MENU_ICONS)
    expect(new Set(icons).size).toBe(icons.length)
  })
})
