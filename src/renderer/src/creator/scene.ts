import { clamp, front, glyph, markScale, noise, smooth, type Direction, type Front, type Stage } from './front'
import type { TextPatch } from './textPatches'
import { FRAME_WEIGHT, framePoints, noiseLetter, weightOf, wordmark, type Letter, type Placed, type Wordmark } from './wordmark'

// Everything the creator theme's arrival and exit draw over the app: the
// message, the fog and the scrambled text in it.

const CODE_FONT = "'Cascadia Mono', Consolas, monospace"

// Ice-blue light. `glyphs` are the bits of code in the fog, dim and bright;
// `scramble` is for text on dark and on light.
const LIGHT = {
  mark: '#c4f3ff',
  glow: '#22c3f3',
  raw: '#2791b4',
  dark: '3 11 18',
  haze: '26 128 170',
  core: '170 236 255',
  glyphs: ['#4fcdf2', '#e4faff'],
  scramble: ['#5cd3f6', '#08749b']
}

// When things happen, in milliseconds from the key press.
export const TIMING = {
  on: { dim: 800, message: 650, letter: 110, fog: 4000, cross: 3500 },
  off: { dim: 700, message: 650, letter: 75, fog: 3500, cross: 5000 }
} as const

// How dark the app gets behind the message. It stays in sight.
const VEIL_COLOR = [2, 5, 9]
const VEIL_ALPHA = { on: 0.72, off: 0.72 }
export const veilColor = (direction: Direction): string => `rgb(${VEIL_COLOR.join(' ')} / ${VEIL_ALPHA[direction]})`

type Context = CanvasRenderingContext2D

function puff(rgb: string): HTMLCanvasElement {
  const sprite = document.createElement('canvas')
  sprite.width = sprite.height = 128
  const c = sprite.getContext('2d')!
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [stop, alpha] of [[0, 1], [0.35, 0.62], [0.7, 0.17], [1, 0]]) g.addColorStop(stop, `rgb(${rgb} / ${alpha})`)
  c.fillStyle = g
  c.fillRect(0, 0, 128, 128)
  return sprite
}

export class Scene {
  private readonly dark = puff(LIGHT.dark)
  private readonly haze = puff(LIGHT.haze)
  private readonly core = puff(LIGHT.core)
  private readonly mark: Wordmark
  private readonly line: [number, number][]
  // Text of the look being left, and of the one arriving.
  leaving: TextPatch[] = []
  arriving: TextPatch[] = []

  constructor(
    private readonly c: Context,
    // Follows the window until the fog sets off.
    public stage: Stage,
    private readonly direction: Direction,
    message: string
  ) {
    this.mark = wordmark(message)
    this.line = framePoints(this.mark.width)
  }

  // `t` is the time since the start, `p` how far the fog has crossed (0 to 1).
  draw(t: number, p: number): void {
    const { c, stage } = this
    c.clearRect(0, 0, stage.width, stage.height)
    const crossing = p > 0 && p < 1
    const edge = crossing ? front(this.direction, stage, p, t) : null
    if (edge) {
      this.scramble(edge, t)
      this.fog(edge, t)
    }
    if (p < 1) this.message(t, edge)
    if (this.direction === 'off' && p > 0.93) this.spark((p - 0.93) / 0.07)
    c.globalAlpha = 1
  }

  // The message: letters that settle out of noise while a line of light runs
  // around them, until the fog takes both.
  private message(t: number, edge: Front | null): void {
    const { c, stage, mark } = this
    const { message: from, letter: pace } = TIMING[this.direction]
    if (t < from) return
    const scale = markScale(stage, mark.outer)
    const [left, top] = [(stage.width - mark.width * scale) / 2, stage.height / 2 - 50 * scale]
    const tick = Math.floor(t / 60)
    c.lineJoin = 'miter'
    c.miterLimit = 12
    c.lineCap = 'butt'
    c.shadowColor = LIGHT.glow
    // How much of the message is left at a point, and how far the fog has come.
    const near = (x: number, y: number): number => (edge ? edge.passed(x, y) / stage.scale : -Infinity)
    const remains = (d: number): number => 1 - clamp((d + 62) / 60)

    this.frame(clamp((t - from) / (520 + mark.letters.length * pace)), left, top, scale, (x, y) => remains(near(x, y)))

    // On top of all the glows, or each letter would be tinted by the next.
    const solid: (() => void)[] = []
    mark.letters.forEach((own, i) => {
      if (t < from + noise(i) * 380) return
      const settles = from + 520 + i * pace
      const middle = left + (own.x + own.letter.width / 2) * scale
      const d = near(middle, stage.height / 2)
      const alpha = remains(d)
      if (alpha <= 0) return
      const raw = t < settles || noise(i + tick * 0.7) < clamp((d + 150) / 90)
      c.globalAlpha = alpha
      c.strokeStyle = t < settles ? LIGHT.raw : t < settles + 150 ? '#ffffff' : LIGHT.mark
      c.shadowBlur = (t < settles ? 6 : t < settles + 150 ? 42 : 20) * Math.max(0.6, scale)
      // Noise is squeezed or stretched to the room of the letter it stands for.
      const letter = raw && !own.letter.tail ? noiseLetter(i * 17 + tick) : own.letter
      this.stroke(own, letter, left, top, scale)
      const color = c.strokeStyle
      if (alpha === 1) {
        solid.push(() => {
          c.strokeStyle = color
          this.stroke(own, letter, left, top, scale)
        })
      }
    })
    c.shadowBlur = 0
    c.globalAlpha = 1
    for (const draw of solid) draw()
  }

  private stroke({ x, letter: { width } }: Placed, letter: Letter, left: number, top: number, scale: number): void {
    const { c } = this
    // Clipping would cut the glow off, so the letter is made apart from it.
    const [w, h] = [Math.ceil(width * scale), Math.ceil(106 * scale)]
    const ratio = c.getTransform().a
    const own = (this.scratch ??= document.createElement('canvas'))
    own.width = w * ratio
    own.height = h * ratio
    const o = own.getContext('2d')!
    o.scale((ratio * scale * width) / letter.width, ratio * scale)
    o.beginPath()
    o.rect(0, 0, letter.width, letter.tail ? 106 : 100)
    o.clip()
    o.lineWidth = weightOf(letter)
    o.lineJoin = 'miter'
    o.miterLimit = 12
    o.strokeStyle = c.strokeStyle
    o.stroke(new Path2D(letter.path))
    c.drawImage(own, left + x * scale, top, w, h)
  }
  private scratch?: HTMLCanvasElement

  // The line around the message, drawn from its open end like a trail of light.
  private frame(drawn: number, left: number, top: number, scale: number, alphaAt: (x: number, y: number) => number): void {
    const { c, line } = this
    const end = Math.floor(smooth(drawn) * (line.length - 1))
    if (end < 1) return
    const at = (i: number): [number, number] => [left + line[i][0] * scale, top + line[i][1] * scale]
    c.lineWidth = FRAME_WEIGHT * scale
    c.strokeStyle = LIGHT.mark
    // Stretches of the same strength are drawn as one, so no seams show.
    let start = 0
    let alpha = alphaAt(...at(0))
    for (let i = 1; i <= end; i++) {
      const next = alphaAt(...at(i))
      if (i < end && Math.abs(next - alpha) < 0.02) continue
      if (alpha > 0) {
        c.globalAlpha = alpha
        // Where it fades, glows would pile up at every joint.
        c.shadowBlur = alpha > 0.98 ? 20 * Math.max(0.6, scale) : 0
        c.beginPath()
        c.moveTo(...at(start))
        for (let k = start + 1; k <= i; k++) c.lineTo(...at(k))
        c.stroke()
      }
      start = i
      alpha = next
    }
    if (drawn < 1) {
      const [x, y] = at(end)
      const r = 34 * scale
      c.shadowBlur = 0
      c.globalAlpha = 0.95 * alphaAt(x, y)
      c.drawImage(this.core, x - r, y - r, r * 2, r * 2)
    }
  }

  // Near the edge, characters turn to noise in the old look and settle out of
  // it in the new one.
  private scramble(edge: Front, t: number): void {
    const { c, stage } = this
    const tick = Math.floor(t / 80)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const run = (patches: TextPatch[], arriving: boolean): void => {
      patches.forEach((patch, n) => {
        const cell = patch.width / patch.text.length
        const middle = patch.y + patch.height / 2
        let ready = false
        for (let i = 0; i < patch.text.length; i++) {
          if (patch.text[i] === ' ') continue
          const x = patch.x + (i + 0.5) * cell
          const d = edge.passed(x, middle) / stage.scale
          const own = noise(n * 13 + i)
          const shown = edge.shown(x, middle)
          const share = arriving ? shown : 1 - shown
          // Whichever look shows more writes here; the old one also makes room,
          // so the new one can't settle before the old is gone.
          if (arriving ? share < 0.5 || (share === 1 && d > 40 + own * 130) : share === 0 || d < -130 + own * 100) continue
          if (!ready) {
            c.font = patch.font
            ready = true
          }
          // What is really there: the two looks as the masks mix them, under a
          // veil that goes with the old one.
          const veil = VEIL_ALPHA[this.direction] * (1 - shown)
          const [r, g, b] = patch.background.map(
            (v, k) => (v * share + patch.otherBackground[k] * (1 - share)) * (1 - veil) + VEIL_COLOR[k] * veil
          )
          c.globalAlpha = 1
          c.fillStyle = `rgb(${r} ${g} ${b})`
          c.fillRect(x - cell / 2 - 0.5, patch.y, cell + 1, patch.height)
          if (share < 0.5) continue
          c.fillStyle = r * 0.3 + g * 0.59 + b * 0.11 < 128 ? LIGHT.scramble[0] : LIGHT.scramble[1]
          c.globalAlpha = patch.opacity
          c.fillText(glyph(n * 31 + i * 7 + tick), x, middle)
        }
      })
    }
    run(this.leaving, false)
    run(this.arriving, true)
  }

  // Thin on purpose: a haze to see the app through, carried by the code in it.
  private fog(edge: Front, t: number): void {
    const { c, stage } = this
    const around = this.direction === 'on' ? stage.height / 420 / stage.scale : 1.7
    // The ellipse gets shorter as it closes, so it needs less to look the same.
    const amount = around * (this.direction === 'on' ? 1 : clamp(edge.size))
    const strength = this.direction === 'on' ? 1 : clamp(1.6 - edge.size * 0.6)
    const puffs = (sprite: HTMLCanvasElement, count: number, seed: number, from: number, to: number, min: number, max: number, alpha: number): void => {
      for (let i = 0; i < count * amount; i++) {
        const depth = noise(seed + i + 0.37)
        const along = (i * 0.618034 + noise(seed + i) * 0.03 + 0.018 * Math.sin(t / 800 + i) + 1) % 1
        const behind = (from + (to - from) * depth + 13 * Math.sin(t / 560 + i * 2.1)) * stage.scale
        const { x, y } = edge.at(along, behind)
        const r = (min + (max - min) * noise(seed + i + 0.71)) * stage.scale * edge.size
        c.globalAlpha = alpha * strength * (1 - Math.abs(2 * depth - 1) ** 2.2) * (0.65 + 0.35 * Math.sin(t / 390 + i * 1.7))
        c.drawImage(sprite, x - r, y - r, r * 2, r * 2)
      }
    }
    puffs(this.dark, 95, 1, -60, 100, 38, 76, 0.36)
    puffs(this.haze, 80, 300, -75, 95, 30, 72, 0.2)

    c.textAlign = 'center'
    c.textBaseline = 'middle'
    // A few sizes only: setting a font is slow.
    for (let size = 0; size < 4; size++) {
      c.font = `${Math.max(7, (10 + size * 2) * Math.sqrt(stage.scale) * edge.size)}px ${CODE_FONT}`
      for (let i = size; i < 430 * amount; i += 4) {
        const depth = noise(900 + i * 1.3)
        const along = (noise(500 + i * 2.9) + 0.01 * Math.sin(t / 700 + i) + 1) % 1
        const { x, y } = edge.at(along, (-95 + 225 * depth) * stage.scale)
        c.globalAlpha = strength * (0.25 + 0.65 * (1 - Math.abs(2 * depth - 1))) * (0.5 + 0.5 * noise(i + Math.floor(t / 110)))
        c.fillStyle = LIGHT.glyphs[noise(i * 5.1) > 0.8 ? 1 : 0]
        c.fillText(glyph(i * 7 + Math.floor(t / 90 + noise(i) * 9)), x, y)
      }
    }
  }

  // What is left of the cloud, going out.
  private spark(p: number): void {
    const { c, stage } = this
    const r = (30 + 50 * p) * stage.scale
    c.globalAlpha = Math.sin(clamp(p) * Math.PI) * 0.8
    c.drawImage(this.haze, stage.width / 2 - r * 1.6, stage.height / 2 - r * 1.6, r * 3.2, r * 3.2)
    c.drawImage(this.core, stage.width / 2 - r / 2, stage.height / 2 - r / 2, r, r)
  }
}
