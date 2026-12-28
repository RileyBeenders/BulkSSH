import { describe, expect, it } from 'vitest'
import { creatorGoodbye, creatorLook } from '@shared/creator'
import { BUILT_IN_PROFILES, normalizeProfile } from '@shared/profile'
import { front, maskFrames, stage } from '../src/renderer/src/creator/front'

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

it('says goodbye in more than one way', () => {
  expect(creatorGoodbye(0)).toBe('SEE YOU LATER, RB')
  expect(creatorGoodbye(0.999)).toBe('UNTIL NEXT TIME, RB')
})

describe('the fog', () => {
  const corners = (w: number, h: number): [number, number][] => [[0, 0], [w, 0], [0, h], [w, h], [w / 2, h / 2]]

  it.each([[800, 500], [1280, 800], [3840, 2160], [900, 1600]])('starts and ends with one look everywhere at %ix%i', (w, h) => {
    const s = stage(w, h)
    for (const direction of ['on', 'off'] as const) {
      for (const [x, y] of corners(w, h)) {
        expect(front(direction, s, 0, 0).shown(x, y)).toBe(0)
        expect(front(direction, s, 1, 0).shown(x, y)).toBe(1)
      }
    }
  })

  it('crosses from the left coming in, and closes in on the middle leaving', () => {
    const s = stage(1280, 800)
    const coming = front('on', s, 0.5, 0)
    expect(coming.shown(100, 400)).toBe(1)
    expect(coming.shown(1180, 400)).toBe(0)
    const leaving = front('off', s, 0.5, 0)
    expect(leaving.shown(0, 0)).toBe(1)
    expect(leaving.shown(640, 400)).toBe(0)
  })

  it('puts points where the edge says they are', () => {
    const s = stage(1280, 800)
    for (const direction of ['on', 'off'] as const) {
      const f = front(direction, s, 0.4, 1234)
      const { x, y } = f.at(0.3, 0)
      expect(f.passed(x, y)).toBeCloseTo(0, 5)
    }
  })

  it('never gives a mask a negative size', () => {
    for (const frame of maskFrames('off', stage(1280, 800), 'cover')) {
      expect(frame.maskSize).not.toContain('-')
    }
  })
})
