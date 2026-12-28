// The moving edge between the two looks. Coming in, it crosses from left to
// right; leaving, it is an ellipse that closes in on the middle. The page's
// mask and the fog drawn over it both follow it, so they can't drift apart.
// No DOM here, so it can be tested.

export type Direction = 'on' | 'off'

export interface Stage {
  width: number
  height: number
  // Grows the fog with the window.
  scale: number
}

export const stage = (width: number, height: number): Stage => ({
  width,
  height,
  scale: clamp(Math.min(width, height) / 520, 0.8, 1.8)
})

export const clamp = (x: number, min = 0, max = 1): number => Math.min(max, Math.max(min, x))
export const smooth = (x: number): number => {
  const c = clamp(x)
  return c * c * (3 - 2 * c)
}
// Always the same number between 0 and 1 for the same n.
export const noise = (n: number): number => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return x - Math.floor(x)
}

const GLYPHS = '01<>/\\{}[]#$%&*+=?;:~^|ABCDEF'
export const glyph = (n: number): string => GLYPHS[Math.floor(noise(n) * GLYPHS.length)]

// Width of the soft change from one look to the other.
export const feather = (s: Stage): number => 120 * s.scale

// Coming in: where the edge is, from off screen to off screen. Mostly steady,
// a little softer at both ends.
export function edgeX(s: Stage, p: number): number {
  const margin = 170 * s.scale
  return -margin + (s.width + 2 * margin) * (0.8 * clamp(p) + 0.2 * smooth(p))
}

// Leaving: the size of the ellipse; at 1 it is 1.5 times the window.
const START = 1.3
export const edgeSize = (p: number): number => START * (1 - (0.6 * clamp(p) + 0.4 * smooth(p)))
// Its mask is solid up to here and gone at 1; the edge is halfway.
const SOLID = 0.6
const MIDDLE = (SOLID + 1) / 2
// Pixels for one unit of that size.
const reach = (s: Stage): number => (s.width + s.height) * 0.375

const wave = (turn: number, t: number): number => {
  const k = turn * Math.PI * 2
  return 24 * Math.sin(k * 2 + t / 620) + 15 * Math.sin(k * 5 - t / 430) + 7 * Math.sin(k * 9 + t / 280)
}

export interface Front {
  // How far the edge has passed this point, in pixels; negative ahead of it.
  passed(x: number, y: number): number
  // How much of the new look the mask shows at this point, from 0 to 1.
  shown(x: number, y: number): number
  // The point `along` (0 to 1) the edge, `behind` pixels after it.
  at(along: number, behind: number): { x: number; y: number }
  // Shrinks what is drawn as the ellipse closes.
  size: number
}

export function front(direction: Direction, s: Stage, p: number, t: number): Front {
  const { width: w, height: h, scale } = s
  if (direction === 'on') {
    const x0 = edgeX(s, p)
    const edge = (y: number): number => x0 + wave((y / h) * 0.7, t) * 0.8 * scale
    return {
      size: 1,
      passed: (x, y) => edge(y) - x,
      shown: (x) => clamp(0.5 + (x0 - x) / feather(s)),
      at: (along, behind) => {
        const y = along * (h + 120) - 60
        return { x: edge(y) - behind, y }
      }
    }
  }
  const q = edgeSize(p)
  const px = reach(s)
  const size = Math.min(1, 0.16 + q * 1.4)
  const ripple = 0.8 * scale * Math.min(1, q * 1.5)
  return {
    size,
    passed: (x, y) => {
      const [dx, dy] = [(x - w / 2) / (w * 0.75), (y - h / 2) / (h * 0.75)]
      return (Math.hypot(dx, dy) - q) * px - wave(Math.atan2(dy, dx) / (Math.PI * 2) + 0.5, t) * ripple
    },
    shown: (x, y) => {
      const r = Math.hypot((x - w / 2) / (w * 0.75), (y - h / 2) / (h * 0.75))
      return q <= 0 ? 1 : clamp(((r / q) * MIDDLE - SOLID) / (1 - SOLID))
    },
    at: (along, behind) => {
      const angle = (along - 0.5) * Math.PI * 2
      const r = Math.max(0, q + (wave(along, t) * ripple + behind * size) / px)
      return { x: w / 2 + Math.cos(angle) * r * w * 0.75, y: h / 2 + Math.sin(angle) * r * h * 0.75 }
    }
  }
}

const STEPS = 48

export type MaskFrame = Record<'maskImage' | 'maskSize' | 'maskPosition' | 'maskRepeat' | 'easing', string>

// The same edge as keyframes for a mask. `reveal` shows what it has passed;
// `cover` what is still ahead.
export function maskFrames(direction: Direction, s: Stage, part: 'reveal' | 'cover'): MaskFrame[] {
  const steps = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS)
  const base = { maskRepeat: 'no-repeat', easing: 'linear' }
  if (direction === 'on') {
    // Twice the window and one feather wide, with the soft edge in the middle.
    const f = feather(s)
    const wide = 2 * (s.width + 400 * s.scale) + f
    const [a, b] = part === 'reveal' ? ['#000', 'transparent'] : ['transparent', '#000']
    const maskImage = `linear-gradient(to right, ${a} calc(50% - ${f / 2}px), ${b} calc(50% + ${f / 2}px))`
    return steps.map((p) => ({
      ...base,
      maskImage,
      maskSize: `${wide}px 100%`,
      maskPosition: `${(edgeX(s, p) - wide / 2).toFixed(1)}px 0px`
    }))
  }
  // Only the look inside the ellipse is masked; the other lies beneath it.
  const maskImage = `radial-gradient(closest-side, #000 ${SOLID * 100}%, transparent 100%)`
  return steps.map((p) => {
    const q = (edgeSize(p) * 2 * 0.75) / MIDDLE
    return {
      ...base,
      maskImage,
      maskSize: `${(q * s.width).toFixed(1)}px ${(q * s.height).toFixed(1)}px`,
      maskPosition: '50% 50%'
    }
  })
}

// The scale at which a mark of this size fills the middle of the window and
// always fits.
export const markScale = (window: { width: number; height: number }, mark: { width: number; height: number }): number =>
  Math.min((window.width * 0.78) / mark.width, (window.height * 0.26) / mark.height)
