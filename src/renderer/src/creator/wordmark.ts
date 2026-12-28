// The creator theme's messages, lettered like a corporate mark of the early
// eighties: heavy, tightly set capitals, held by one thick line that runs
// around them and stays open at the top right. Drawn for this app; no font and
// no existing logo is used.

// Capitals are 100 units tall. A letter is the middle line of its strokes; the
// ends of slanted ones run past the box they are clipped to, so they are cut
// level with the others.
export interface Letter {
  width: number
  path: string
  weight?: number
  // Hangs below the line.
  tail?: true
}

const LETTERS: Record<string, Letter> = {
  A: { width: 92, path: 'M7 112L46 6L85 112M24 71H68', weight: 24 },
  B: { width: 80, path: 'M12.5 0V100M0 12.5H46Q64 12.5 64 31T46 50H12M46 50H48Q67.5 50 67.5 69T48 87.5H0' },
  C: { width: 80, path: 'M67.5 36V32Q67.5 12.5 48 12.5H32Q12.5 12.5 12.5 32V68Q12.5 87.5 32 87.5H48Q67.5 87.5 67.5 68V64' },
  D: { width: 82, path: 'M12.5 0V100M0 12.5H46Q69.5 12.5 69.5 36V64Q69.5 87.5 46 87.5H0' },
  E: { width: 72, path: 'M72 12.5H12.5V87.5H72M12.5 50H67' },
  I: { width: 25, path: 'M12.5 0V100' },
  K: { width: 86, path: 'M12.5 0V100M84 -12L22 60M40 40L82 112' },
  L: { width: 68, path: 'M12.5 0V87.5H68' },
  M: { width: 108, path: 'M12.5 100V0M95.5 100V0M10 -14L54 72L98 -14' },
  N: { width: 86, path: 'M12.5 100V0M73.5 0V100M8 -10L78 110' },
  O: { width: 82, path: 'M32 12.5H50Q69.5 12.5 69.5 32V68Q69.5 87.5 50 87.5H32Q12.5 87.5 12.5 68V32Q12.5 12.5 32 12.5Z' },
  R: { width: 83, path: 'M12.5 0V100M0 12.5H46Q67 12.5 67 34T46 55.5H12M42 54L74 112' },
  S: { width: 78, path: 'M65.5 34V31Q65.5 12.5 47 12.5H31Q12.5 12.5 12.5 31T31 50H47Q65.5 50 65.5 69T47 87.5H31Q12.5 87.5 12.5 69V66' },
  T: { width: 76, path: 'M0 12.5H76M38 0V100' },
  U: { width: 80, path: 'M12.5 0V68Q12.5 87.5 32 87.5H48Q67.5 87.5 67.5 68V0' },
  W: { width: 124, path: 'M8 -14L35 78L62 22L89 78L116 -14', weight: 22 },
  X: { width: 90, path: 'M5 -12L85 112M85 -12L5 112' },
  Y: { width: 90, path: 'M4 -14L45 52L86 -14M45 48V100' },
  ',': { width: 32, path: 'M19 74V92L15 104', weight: 24, tail: true }
}

const WEIGHT = 25
const BETWEEN = 6
const SPACE = 40
// The line around the letters: how far out its middle runs, and how thick it is.
const FRAME = 21
export const FRAME_WEIGHT = 12
const CORNER = 26

export const letterOf = (char: string): Letter | undefined => LETTERS[char.toUpperCase()]
export const weightOf = (letter: Letter): number => letter.weight ?? WEIGHT
// Any letter but the narrow ones, for noise.
const NOISE = [...'ABCEKLNORSTUXY']
export const noiseLetter = (n: number): Letter => LETTERS[NOISE[Math.abs(Math.floor(n * 7.13)) % NOISE.length]]

export interface Placed {
  // Left edge, in units from the left of the first letter.
  x: number
  letter: Letter
}

export interface Wordmark {
  letters: Placed[]
  // Of the letters alone.
  width: number
  // With the line around them.
  outer: { width: number; height: number }
}

export function wordmark(text: string): Wordmark {
  const letters: Placed[] = []
  let x = 0
  for (const char of text) {
    const letter = letterOf(char)
    if (letter) letters.push({ x, letter })
    x += letter ? letter.width + BETWEEN : SPACE
  }
  const width = Math.max(0, x - BETWEEN)
  const around = 2 * FRAME + FRAME_WEIGHT
  return { letters, width, outer: { width: width + around, height: 100 + around } }
}

// Points along the line, evenly spaced: from the open end at the top right,
// left over the letters, around them, and up the right side to where it stops.
export function framePoints(width: number): [number, number][] {
  const [left, top, right, bottom] = [-FRAME, -FRAME, width + FRAME, 100 + FRAME]
  const points: [number, number][] = []
  const line = (x1: number, y1: number, x2: number, y2: number): void => {
    const steps = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / 8))
    for (let i = 0; i < steps; i++) points.push([x1 + ((x2 - x1) * i) / steps, y1 + ((y2 - y1) * i) / steps])
  }
  const corner = (cx: number, cy: number, from: number): void => {
    for (let i = 0; i < 6; i++) {
      const a = ((from - (i / 6) * 90) * Math.PI) / 180
      points.push([cx + CORNER * Math.cos(a), cy + CORNER * Math.sin(a)])
    }
  }
  line(right + FRAME_WEIGHT / 2, top, left + CORNER, top)
  corner(left + CORNER, top + CORNER, 270)
  line(left, top + CORNER, left, bottom - CORNER)
  corner(left + CORNER, bottom - CORNER, 180)
  line(left + CORNER, bottom, right - CORNER, bottom)
  corner(right - CORNER, bottom - CORNER, 90)
  line(right, bottom - CORNER, right, 0)
  points.push([right, 0])
  return points
}
