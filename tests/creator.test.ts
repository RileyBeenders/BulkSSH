import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CREATOR_BRAND, CREATOR_LAYOUT, creatorGoodbye, creatorGreeting, creatorLook } from '@shared/creator'
import { RELEASE_NOTES } from '@shared/whatsNew'
import { arrange, NO_LAYOUTS, pageSizeOf, zoneRects } from '@shared/layout'
import { BUILT_IN_PROFILES, normalizeProfile, readableOn } from '@shared/profile'
import { readCreatorFonts } from '../src/main/creatorFonts'
import { front, markScale, maskFrames, stage } from '../src/renderer/src/creator/front'
import { framePoints, letterOf, wordmark } from '../src/renderer/src/creator/wordmark'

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

  it('shares no color with a profile people can pick', () => {
    const taken = new Set(BUILT_IN_PROFILES.flatMap((p) => [p.light, p.dark]).flatMap((c) => Object.values(c)))
    for (const color of Object.values(creatorLook(BUILT_IN_PROFILES[0]).dark)) expect(taken).not.toContain(color)
  })

  it('has text that can be read, and buttons that stand out', () => {
    const { text, background, surface, accent, action } = creatorLook(BUILT_IN_PROFILES[0]).dark
    for (const on of [background, surface]) for (const c of [text, accent]) expect(contrast(c, on)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(readableOn(action), action)).toBeGreaterThanOrEqual(4.5)
  })

  it('uses only values a profile may hold', () => {
    const look = creatorLook(BUILT_IN_PROFILES[0])
    expect(normalizeProfile(look)).toMatchObject({ terminal: look.terminal, light: look.light, font: look.font })
  })

  it('is not among the profiles people can pick', () => {
    expect(BUILT_IN_PROFILES.map((p) => p.name)).toEqual(['Default', 'Dev', 'Programmer', 'Deployment'])
  })

  it('has terminal colors that can be read', () => {
    const { background, foreground, ansi } = creatorLook(BUILT_IN_PROFILES[0]).terminal.colors!
    for (const color of [foreground, ...ansi.slice(1)]) expect(contrast(color, background)).toBeGreaterThanOrEqual(4.5)
  })
})

it('is kept out of the documentation and the update notes', () => {
  const docs = ['README.md', 'CLAUDE.md', '.projectPlan/PLAN.md', '.gitignore'].map((f) => readFileSync(join(import.meta.dirname, '..', f), 'utf8'))
  for (const text of [...docs, JSON.stringify(RELEASE_NOTES)]) {
    expect(text).not.toMatch(/creator|easter egg|encom|monobreach|terminal vision|\bTRON\b|\bRB\b|Alt\+Shift/i)
  }
})

it('starts with at most four terminals side by side', () => {
  expect(pageSizeOf(NO_LAYOUTS, CREATOR_LAYOUT, 6)).toBe(4)
  for (const n of [1, 2, 3, 4]) {
    const rects = zoneRects(arrange(NO_LAYOUTS, CREATOR_LAYOUT, n, { width: 800, height: 900 }, 15))
    expect(rects.map((r) => r.h)).toEqual(Array(n).fill(1))
  }
})

it('says hello and goodbye in more than one way', () => {
  expect(creatorGreeting(0)).toBe('Welcome, RB')
  expect(creatorGreeting(0.999)).toBe('Welcome back, RB')
  expect(creatorGoodbye(0)).toBe('SEE YOU LATER, RB')
  expect(creatorGoodbye(0.999)).toBe('UNTIL NEXT TIME, RB')
})

const messages = [creatorGreeting(0), creatorGreeting(0.999), creatorGoodbye(0), creatorGoodbye(0.999)]

it('has a letter for everything the messages and the brand say', () => {
  for (const char of [...messages, CREATOR_BRAND].join('').replaceAll(' ', '')) expect(letterOf(char), char).toBeDefined()
})

it('sets letters in order, without touching, inside the line around them', () => {
  for (const text of messages) {
    const { letters, width, outer } = wordmark(text)
    letters.slice(1).forEach(({ x }, i) => expect(x).toBeGreaterThan(letters[i].x + letters[i].letter.width))
    const last = letters[letters.length - 1]
    expect(last.x + last.letter.width).toBeCloseTo(width)
    const xs = framePoints(width).map(([x]) => x)
    expect(Math.min(...xs)).toBeLessThan(0)
    expect(Math.max(...xs)).toBeGreaterThan(width)
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(outer.width)
  }
})

it.each([[800, 500], [500, 1400], [1600, 950], [3840, 1080], [3840, 2160]])('fits every message in a %ix%i window', (width, height) => {
  for (const text of messages) {
    const { outer } = wordmark(text)
    const scale = markScale({ width, height }, outer)
    const [w, h] = [(outer.width * scale) / width, (outer.height * scale) / height]
    expect(w).toBeLessThanOrEqual(0.781)
    expect(h).toBeLessThanOrEqual(0.261)
    // As large as it can be: one of the two is the limit.
    expect(Math.max(w / 0.78, h / 0.26)).toBeCloseTo(1)
  }
})

it('reads the fonts it finds, loose or in their folders, and does without the rest', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bulkssh-fonts-'))
  try {
    expect(await readCreatorFonts([join(dir, 'missing'), dir])).toEqual([])
    mkdirSync(join(dir, 'terminal-vision'))
    writeFileSync(join(dir, 'terminal-vision', 'TerminalVision.otf'), 'dots')
    writeFileSync(join(dir, 'NVMonobreachDemo-Bold.ttf'), 'bold')
    writeFileSync(join(dir, 'other.ttf'), 'x')
    const fonts = await readCreatorFonts([join(dir, 'missing'), dir])
    expect(fonts.map((f) => [f.family, f.weight, Buffer.from(f.data).toString()])).toEqual([
      ['Terminal Vision', '400', 'dots'],
      ['NV Monobreach Demo', '700', 'bold']
    ])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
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
