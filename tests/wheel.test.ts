import { describe, expect, it } from 'vitest'
import { PageWheel, pagingDelta, type WheelLike } from '@shared/wheel'

const wheel = (change: Partial<WheelLike>): WheelLike => ({
  deltaX: 0,
  deltaY: 0,
  deltaMode: 0,
  shiftKey: false,
  ctrlKey: false,
  altKey: false,
  metaKey: false,
  ...change
})

describe('pagingDelta', () => {
  it('leaves the plain wheel to a terminal, and takes it anywhere else', () => {
    expect(pagingDelta(wheel({ deltaY: 100 }), true)).toBe(0)
    expect(pagingDelta(wheel({ deltaY: 100 }), false)).toBe(100)
  })

  it('takes Shift+wheel and sideways swipes everywhere', () => {
    expect(pagingDelta(wheel({ deltaY: 100, shiftKey: true }), true)).toBe(100)
    expect(pagingDelta(wheel({ deltaX: -100, shiftKey: true }), true)).toBe(-100)
    expect(pagingDelta(wheel({ deltaX: 30, deltaY: 4 }), true)).toBe(30)
  })

  it('leaves other combinations alone', () => {
    for (const mod of ['ctrlKey', 'altKey', 'metaKey'] as const) expect(pagingDelta(wheel({ deltaY: 100, [mod]: true }), false)).toBe(0)
  })
})

describe('PageWheel', () => {
  it('turns one page per notch, both ways', () => {
    const w = new PageWheel()
    expect([0, 200, 400, 600].map((t, i) => w.push(i < 2 ? 100 : -100, t))).toEqual([1, 1, -1, -1])
  })

  it('turns one page per swipe, however long it glides', () => {
    const w = new PageWheel()
    const swipe = (start: number, delta: number): number =>
      Array.from({ length: 60 }, (_, i) => w.push(delta, start + i * 16)).reduce((a, b) => a + b, 0)
    expect(swipe(0, 20)).toBe(1)
    expect(swipe(2000, 20)).toBe(1)
    expect(swipe(4000, -20)).toBe(-1)
  })

  it('ignores a nudge', () => {
    const w = new PageWheel()
    expect([w.push(20, 0), w.push(20, 16), w.push(20, 1000), w.push(0, 1010)]).toEqual([0, 0, 0, 0])
  })
})
