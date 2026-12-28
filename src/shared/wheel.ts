// Turning pages with the mouse wheel or a touchpad.

export interface WheelLike {
  deltaX: number
  deltaY: number
  // 0: pixels, 1: lines.
  deltaMode: number
  shiftKey: boolean
  ctrlKey: boolean
  altKey: boolean
  metaKey: boolean
}

// How far a wheel event moves the pages, or 0 when it isn't meant for them.
// Shift+wheel and a sideways swipe always are, as in browsers and Office; the
// plain wheel only outside a terminal, where it scrolls the text.
export function pagingDelta(e: WheelLike, inTerminal: boolean): number {
  if (e.ctrlKey || e.altKey || e.metaKey) return 0
  const scale = e.deltaMode === 0 ? 1 : 40
  // Browsers turn Shift+wheel into a sideways one themselves.
  if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return e.deltaX * scale
  return e.shiftKey || !inTerminal ? e.deltaY * scale : 0
}

const NOTCH = 80
const STEP_MS = 90
const PAUSE_MS = 150

// Counts wheel movement into whole pages: one per notch of a mouse wheel, and
// one per swipe on a touchpad, however long it glides on.
export class PageWheel {
  private sum = 0
  private spent = false
  private last = -Infinity
  private stepped = -Infinity

  // Returns -1, 0 or 1. `time` is in milliseconds.
  push(delta: number, time: number): number {
    if (delta === 0) return 0
    if (time - this.last > PAUSE_MS || Math.sign(delta) !== Math.sign(this.sum)) {
      this.sum = 0
      this.spent = false
    }
    this.last = time
    this.sum += delta
    const notch = Math.abs(delta) >= NOTCH
    if (notch ? time - this.stepped < STEP_MS : this.spent || Math.abs(this.sum) < NOTCH) return 0
    this.spent = true
    this.stepped = time
    return Math.sign(delta)
  }
}
