// Finds the text on the page so the fog can scramble it. The page itself is
// never changed: scrambled characters are painted over the real ones, so what
// a terminal or a device holds is not touched.

type Rgb = readonly [number, number, number]

export interface TextPatch {
  node: Text
  text: string
  x: number
  y: number
  width: number
  height: number
  font: string
  background: Rgb
  // Behind the same text in the other look.
  otherBackground: Rgb
  opacity: number
}

interface Layer {
  color: string
  alpha: number
}

interface Around {
  background: Rgb
  opacity: number
  clip: { left: number; top: number; right: number; bottom: number }
}

export function collectText(root: HTMLElement): TextPatch[] {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const paint = canvas.getContext('2d', { willReadFrequently: true })!
  const seen = new Map<Element, Around>()
  const mixed = new Map<string, Rgb>()

  // The color behind an element, through every see-through layer.
  const mix = (layers: Layer[]): Rgb => {
    const key = layers.map((l) => `${l.color} ${l.alpha}`).join('|')
    let result = mixed.get(key)
    if (!result) {
      for (const layer of layers) {
        paint.globalAlpha = layer.alpha
        paint.fillStyle = layer.color
        paint.fillRect(0, 0, 1, 1)
      }
      const [r, g, b] = paint.getImageData(0, 0, 1, 1).data
      mixed.set(key, (result = [r, g, b]))
    }
    return result
  }

  const around = (element: Element): Around => {
    const known = seen.get(element)
    if (known) return known
    const layers: Layer[] = []
    let opacity = 1
    const clip = { left: 0, top: 0, right: innerWidth, bottom: innerHeight }
    for (let e: Element | null = element; e; e = e.parentElement) {
      const style = getComputedStyle(e)
      if (style.backgroundColor !== 'rgba(0, 0, 0, 0)') layers.unshift({ color: style.backgroundColor, alpha: 1 })
      // Fades the element and everything in it.
      const fade = Number(style.opacity)
      if (fade < 1) {
        opacity *= fade
        for (const layer of layers) layer.alpha *= fade
      }
      if (style.overflowX !== 'visible' || style.overflowY !== 'visible') {
        const box = e.getBoundingClientRect()
        clip.left = Math.max(clip.left, box.left)
        clip.top = Math.max(clip.top, box.top)
        clip.right = Math.min(clip.right, box.right)
        clip.bottom = Math.min(clip.bottom, box.bottom)
      }
    }
    const result = { background: mix(layers), opacity, clip }
    seen.set(element, result)
    return result
  }

  const patches: TextPatch[] = []
  const range = document.createRange()
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    const parent = node.parentElement
    if (!parent || node.data.trim() === '') continue
    range.selectNodeContents(node)
    const lines = [...range.getClientRects()].filter((r) => r.width > 1)
    if (lines.length === 0) continue
    const { background, opacity, clip } = around(parent)
    if (opacity === 0) continue
    const style = getComputedStyle(parent)
    const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    const total = lines.reduce((sum, r) => sum + r.width, 0)
    let from = 0
    for (const r of lines) {
      const count = Math.round((r.width / total) * node.data.length)
      const text = node.data.slice(from, from + count)
      from += count
      if (r.top < clip.top - 2 || r.bottom > clip.bottom + 2 || r.left >= clip.right || r.right <= clip.left) continue
      // Only the part that isn't cut off.
      const step = r.width / Math.max(1, text.length)
      const shown = Math.min(text.length, Math.floor((clip.right - r.left) / step))
      patches.push({
        node,
        text: text.slice(0, shown),
        x: r.left,
        y: r.top,
        width: shown * step,
        height: r.height,
        font,
        background,
        otherBackground: background,
        opacity
      })
    }
  }
  return patches
}

// Tells each text what is behind it in the other look. Both looks have the same
// layout, so it is the same text in the same place.
export function pairBackgrounds(a: TextPatch[], b: TextPatch[]): void {
  const link = (from: TextPatch[], to: TextPatch[]): void => {
    const known = new Map(from.map((p) => [p.node, p.background]))
    for (const p of to) p.otherBackground = known.get(p.node) ?? p.background
  }
  link(a, b)
  link(b, a)
}
