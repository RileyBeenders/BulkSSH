import { clamp, front, glyph, noise, smooth, type Direction, type Front, type Stage } from './front'
import type { TextPatch } from './textPatches'

// Everything the creator theme's arrival and exit draw over the app: the root
// shell, the message, the fog and the scrambled text in it.

const CODE_FONT = "'Cascadia Mono', Consolas, monospace"
const GREEN = '#4dff9a'
const LOG = ['$ ssh rb@bulkssh', 'key accepted', '$ ./welcome --theme creator']

// When things happen, in milliseconds from the key press.
export const TIMING = {
  on: { dim: 800, message: 2500, letter: 165, fog: 5600, cross: 3500 },
  off: { dim: 700, message: 650, letter: 75, fog: 3500, cross: 5000 }
} as const

// How dark the app gets behind the message. It stays in sight.
const VEIL_COLOR = [2, 6, 4]
const VEIL_ALPHA = { on: 0.6, off: 0.72 }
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
  private readonly dark = puff('3 18 11')
  private readonly green = puff('30 170 98')
  private readonly light = puff('150 255 196')
  // Text of the look being left, and of the one arriving.
  leaving: TextPatch[] = []
  arriving: TextPatch[] = []

  constructor(
    private readonly c: Context,
    private readonly stage: Stage,
    private readonly direction: Direction,
    private readonly message: string
  ) {}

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
    if (this.direction === 'on') this.shell(t)
    if (p < 1) this.letters(t, edge)
    if (this.direction === 'off' && p > 0.93) this.spark((p - 0.93) / 0.07)
    c.globalAlpha = 1
  }

  // The root shell in the top right corner.
  private shell(t: number): void {
    const { c, stage } = this
    const alpha = t < 2700 ? smooth((t - 250) / 300) : 1 - 0.45 * smooth((t - 2700) / 500) - 0.55 * smooth((t - 4700) / 700)
    if (alpha <= 0) return
    const [w, h, line] = [318, 100, 25]
    const [x, y] = [stage.width - w - 24, 116]
    c.globalAlpha = alpha
    c.fillStyle = '#020a06'
    c.strokeStyle = '#14603a'
    c.lineWidth = 1
    c.beginPath()
    c.roundRect(x + 0.5, y + 0.5, w, h, 11)
    c.fill()
    c.stroke()
    c.font = `14px ${CODE_FONT}`
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    c.fillStyle = GREEN
    let left = Math.floor((t - 500) / 30)
    LOG.forEach((text, i) => {
      if (left <= 0) return
      const typed = text.slice(0, left)
      const last = left < text.length + 9 || i === LOG.length - 1
      left -= text.length + 9
      const middle = y + 25 + i * line
      c.fillText(typed, x + 18, middle)
      const blinkOn = t < 2300 || Math.floor(t / 200) % 2 === 1
      if (last && t < 2700 && blinkOn) c.fillRect(x + 20 + c.measureText(typed).width, middle - 9, 8, 17)
    })
  }

  // The message: noise that settles into words, and is taken by the fog.
  private letters(t: number, edge: Front | null): void {
    const { c, stage, message } = this
    const { message: from, letter } = TIMING[this.direction]
    if (t < from) return
    const size = Math.min(104, stage.width / (message.length * 0.68))
    c.font = `${size}px ${CODE_FONT}`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const step = c.measureText('W').width
    const tick = Math.floor(t / 60)
    const y = stage.height / 2
    ;[...message].forEach((char, i) => {
      if (char === ' ' || t < from + noise(i) * 380) return
      const settles = from + 520 + i * letter
      let x = stage.width / 2 + (i - (message.length - 1) / 2) * step
      let [shown, color, alpha, scale] = [char, GREEN, 1, 1]
      if (t < settles) [shown, color] = [glyph(i * 17 + tick), '#1c9c57']
      else if (t < settles + 150) color = '#eafff2'
      if (edge) {
        const near = edge.passed(x, y) / stage.scale
        if (noise(i + tick * 0.7) < clamp((near + 150) / 90)) shown = glyph(i * 17 + tick)
        alpha = 1 - clamp((near + 62) / 60)
        if (this.direction === 'off') {
          const pull = smooth((near + 150) / 150)
          x += (stage.width / 2 - x) * pull * 0.25
          scale = 1 - pull * 0.35
        }
      }
      if (alpha <= 0) return
      c.globalAlpha = alpha
      c.fillStyle = color
      c.save()
      c.translate(x, y)
      c.scale(scale, scale)
      c.fillText(shown, 0, 0)
      c.restore()
    })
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
          c.fillStyle = r * 0.3 + g * 0.59 + b * 0.11 < 128 ? '#2fd982' : '#0e8a4d'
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
    puffs(this.green, 80, 300, -75, 95, 30, 72, 0.2)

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
        c.fillStyle = noise(i * 5.1) > 0.8 ? '#d6ffe6' : '#35e287'
        c.fillText(glyph(i * 7 + Math.floor(t / 90 + noise(i) * 9)), x, y)
      }
    }
  }

  // What is left of the cloud, going out.
  private spark(p: number): void {
    const { c, stage } = this
    const r = (30 + 50 * p) * stage.scale
    c.globalAlpha = Math.sin(clamp(p) * Math.PI) * 0.8
    c.drawImage(this.green, stage.width / 2 - r * 1.6, stage.height / 2 - r * 1.6, r * 3.2, r * 3.2)
    c.drawImage(this.light, stage.width / 2 - r / 2, stage.height / 2 - r / 2, r, r)
  }
}
