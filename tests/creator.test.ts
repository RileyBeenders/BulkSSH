import { describe, expect, it } from 'vitest'
import { creatorLook } from '@shared/creator'
import { BUILT_IN_PROFILES, normalizeProfile } from '@shared/profile'

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe('creator theme', () => {
  it('changes only how the profile in use looks', () => {
    for (const base of BUILT_IN_PROFILES) {
      const before = structuredClone(base)
      const look = creatorLook(base)
      expect(look.layout).toEqual(base.layout)
      expect(look.interaction).toEqual(base.interaction)
      expect({ ...look.terminal, colors: null }).toEqual({ ...base.terminal, colors: null })
      expect(look.light).not.toEqual(base.light)
      expect(base).toEqual(before)
    }
  })

  it('uses only values a profile may hold', () => {
    const look = creatorLook(BUILT_IN_PROFILES[0])
    expect(normalizeProfile(look)).toMatchObject({ terminal: look.terminal, light: look.light, font: look.font })
  })

  it('is not among the profiles people can pick', () => {
    expect(BUILT_IN_PROFILES.map((p) => p.name)).toEqual(['Default', 'Dev', 'Deployment'])
  })

  it('has terminal colors that can be read', () => {
    const { background, foreground, ansi } = creatorLook(BUILT_IN_PROFILES[0]).terminal.colors!
    for (const color of [foreground, ...ansi.slice(1)]) expect(contrast(color, background)).toBeGreaterThanOrEqual(4.5)
  })
})
