import type { LayoutChoice } from './layout'
import type { Palette, UiProfile } from './profile'
import type { TerminalColors } from './terminalTheme'

// The creator theme: a hidden look for the app's maker, switched on and off by
// key (see creatorShortcut in keys.ts). It is not a profile: it is never
// listed, saved or exported, and it ends when the app closes. Its look is that
// of the ENCOM screens in the TRON films.

// Stands where the app's name is in the other looks.
export const CREATOR_BRAND = 'RB INDUSTRIES'

// A font file from this PC.
export interface CreatorFont {
  family: string
  weight: string
  data: Uint8Array
}

const GREETINGS = ['Welcome, RB', 'Welcome back, RB']
const GOODBYES = ['SEE YOU LATER, RB', 'UNTIL NEXT TIME, RB']
// `random` from 0 up to 1.
export const creatorGreeting = (random: number): string => GREETINGS[Math.floor(random * GREETINGS.length)]
export const creatorGoodbye = (random: number): string => GOODBYES[Math.floor(random * GOODBYES.length)]

// At most four terminals per page, side by side. Where every tab starts in this
// theme; changes last until the app closes, and the saved layouts aren't touched.
export const CREATOR_LAYOUT: LayoutChoice = { layout: 'columns', count: 4 }

// Ice-blue light on near-black. Orange only marks mirroring. Red and green are left to disconnect and connect.
const ICE: Palette = { accent: '#7be5ff', action: '#7be5ff', background: '#02070b', surface: '#06121a', text: '#d5f2fb' }

const TERMINAL: TerminalColors = {
  foreground: '#d0eef7',
  background: '#030a0f',
  cursor: '#7be5ff',
  ansi: [
    ...['#10222c', '#ff6f6f', '#5fe0a0', '#ffc45c', '#5aaeff', '#c69bff', '#63dcf5', '#d0eef7'],
    ...['#7fa3b1', '#ff9d97', '#93f0c0', '#ffdb96', '#93cbff', '#dcc0ff', '#a9efff', '#ffffff']
  ]
}

// The interface font. It and the one for titles (in styles.css) may not be
// published: they are read from this PC (creatorFonts.ts) and never bundled.
// This one has no symbols; those come from the next in the list.
const FONT = 'NV Monobreach Demo, Geist Mono Variable'

// The user's own profile in the creator's colors and font. Where the list
// sits, how the mouse works and the size of terminal text all stay as they are.
export function creatorLook(base: UiProfile): UiProfile {
  return {
    ...base,
    style: 'calm',
    // Always dark, whatever Windows is set to.
    appearance: 'dark',
    light: ICE,
    dark: ICE,
    corners: 'soft',
    font: FONT,
    terminal: { ...base.terminal, colors: TERMINAL }
  }
}
