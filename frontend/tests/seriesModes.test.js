import { describe, expect, it } from 'vitest'
import { COLORS, SERIES_COLORS } from '../src/lib/theme.js'
import {
  ASSET_DEFAULTS,
  BLUE,
  BLUES,
  CONTEXT,
  NAVY,
  NEGATIVE,
  NEGATIVE_2,
  PALE_BLUE,
  REDS,
  contrast,
  familyShade,
  forMode,
  seriesColor,
  shade,
  seriesText,
  textOn,
  withAlpha,
} from '../src/lib/palette.js'
import { swatch } from '../src/lib/chartTheme.js'

const PAPER = { light: COLORS.paper.light, dark: COLORS.paper.dark }

describe('couleurs des séries, une par mode', () => {
  it('chaque couleur claire a sa jumelle sombre, au même rang', () => {
    for (const [name, pair] of Object.entries(SERIES_COLORS)) expect(pair.dark, name).toHaveLength(pair.light.length)
    expect(BLUES).toEqual(SERIES_COLORS.blues.light)
    expect(REDS).toEqual(SERIES_COLORS.reds.light)
    for (const color of [BLUE, NAVY, PALE_BLUE]) expect(BLUES).toContain(color)
    expect(REDS).toContain(NEGATIVE)
    expect(SERIES_COLORS.orange.light).toContain(NEGATIVE_2)
  })

  it('toute forme pleine atteint 3:1 sur le fond de son mode', () => {
    for (const [name, pair] of Object.entries(SERIES_COLORS)) {
      for (const mode of ['light', 'dark']) {
        for (const color of pair[mode]) expect(contrast(color, PAPER[mode]), `${name} ${mode} ${color}`).toBeGreaterThanOrEqual(3)
      }
    }
    for (const mode of ['light', 'dark']) expect(contrast(CONTEXT, PAPER[mode])).toBeGreaterThanOrEqual(3)
  })

  it('les anciennes couleurs trop pâles ou trop sombres ont disparu (audit : 2,2:1 et 1,7:1)', () => {
    expect(BLUES).not.toContain('#aecbfa')
    expect(seriesColor(NAVY, 'dark')).not.toBe('#174ea6')
    expect(contrast(seriesColor(NAVY, 'dark'), PAPER.dark)).toBeGreaterThan(8)
  })
})

describe('conversion vers le sombre', () => {
  it('ne touche à rien en clair', () => {
    const option = { series: [{ itemStyle: { color: BLUE } }] }
    expect(forMode(option, 'light')).toBe(option)
    expect(seriesColor(BLUE, 'light')).toBe(BLUE)
  })

  it('remplace chaque couleur de série, où qu’elle soit, et laisse les autres', () => {
    const green = ASSET_DEFAULTS.fiat
    const option = {
      color: [BLUE, green],
      series: [{ data: [{ value: 1, itemStyle: { color: NEGATIVE } }, 2, null], areaStyle: { color: withAlpha(BLUE, 0.14) } }],
      visualMap: { inRange: { color: [BLUES[7], BLUES[0]] } },
      tooltip: { formatter: () => `<b>x</b>${swatch(NAVY)}` },
    }
    const dark = forMode(option, 'dark')
    expect(dark.color).toEqual([SERIES_COLORS.blues.dark[4], green])
    expect(dark.series[0].data[0].itemStyle.color).toBe(SERIES_COLORS.reds.dark[5])
    expect(dark.series[0].data.slice(1)).toEqual([2, null])
    expect(dark.series[0].areaStyle.color).toBe(withAlpha(SERIES_COLORS.blues.dark[4], 0.14))
    expect(dark.visualMap.inRange.color).toEqual([SERIES_COLORS.blues.dark[7], SERIES_COLORS.blues.dark[0]])
    expect(dark.tooltip.formatter()).toContain(SERIES_COLORS.blues.dark[2])
    expect(dark.tooltip.formatter()).not.toContain(NAVY)
    // L'option d'origine n'est pas modifiée
    expect(option.color[0]).toBe(BLUE)
  })

  it('convertit aussi le HTML écrit à la main (rgb, majuscules)', () => {
    expect(seriesText(`a ${BLUE.toUpperCase()} b rgb(26, 115, 232)`, 'dark')).not.toMatch(/1a73e8|26, 115, 232/i)
  })
})

describe('texte posé sur une couleur', () => {
  it('prend l’encre ou le blanc, celui qui contraste le plus avec la couleur dessinée dans le mode', () => {
    for (const mode of ['light', 'dark']) {
      for (const color of [...BLUES, ...REDS]) {
        const fill = seriesColor(color, mode)
        const text = textOn(color, mode)
        const other = text === COLORS.ink.light ? '#ffffff' : COLORS.ink.light
        expect(contrast(text, fill), `${mode} ${color}`).toBeGreaterThanOrEqual(contrast(other, fill))
      }
    }
    // Le bleu le plus marqué : texte blanc en clair, encre en sombre (sa jumelle est très claire)
    expect(textOn(BLUES[0], 'light')).toBe('#ffffff')
    expect(textOn(BLUES[0], 'dark')).toBe(COLORS.ink.light)
  })
})

describe('nuances des sous-types (familyShade)', () => {
  it('la première est la couleur du type ; les suivantes ont leur jumelle sombre, nuancée de la même façon', () => {
    const base = ASSET_DEFAULTS['public equity']
    expect(familyShade(base, 0)).toBe(base)
    const darker = familyShade(base, 1)
    const lighter = familyShade(base, 2)
    expect(new Set([base, lighter, darker]).size).toBe(3)
    expect(seriesColor(lighter, 'light')).toBe(lighter)
    expect(darker < base).toBe(true) // plus foncée d'abord : jamais une teinte claire d'un autre type
    expect(seriesColor(darker, 'dark')).toBe(shade(seriesColor(base, 'dark'), -0.35))
    expect(seriesColor(lighter, 'dark')).toBe(shade(seriesColor(base, 'dark'), 0.45))
    expect(seriesText(`<span style="color:${darker}">`, 'dark')).toContain(seriesColor(darker, 'dark'))
  })
})
