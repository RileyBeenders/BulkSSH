import type { Palette, UiProfile } from './profile'
import type { TerminalColors } from './terminalTheme'

// The creator theme: a hidden look for the app's maker, switched on and off by
// key (see creatorShortcut in keys.ts). It is not a profile: it is never
// listed, saved or exported, and it ends when the app closes. Colors and type
// follow .claude/design/welcome-rb-design.md.

export const CREATOR_GREETING = 'WELCOME RB'
const GOODBYES = ['SEE YOU LATER, RB', 'UNTIL NEXT TIME, RB']
// `random` from 0 up to 1.
export const creatorGoodbye = (random: number): string => GOODBYES[Math.floor(random * GOODBYES.length)]

const DAYLIGHT: Palette = { accent: '#0075de', background: '#f6f5f4', surface: '#ffffff', text: '#0d0d0d' }

// Warm charcoal with the sticker colors, lightened where they would be hard to
// read. The design has no red or yellow, so those two are matched to the rest.
const TERMINAL: TerminalColors = {
  foreground: '#f6f5f4',
  background: '#31302e',
  cursor: '#62aef0',
  ansi: [
    ...['#000000', '#ff8a70', '#4cc866', '#f2b84b', '#62aef0', '#ff7ed1', '#4fc4bf', '#e6e6e6'],
    ...['#a39e98', '#ffa994', '#7ddc90', '#ffd079', '#93c9f7', '#d6b6f6', '#86dcd8', '#ffffff']
  ]
}

// The user's own profile in the creator's colors and font. Where things sit,
// how the mouse works and the size of terminal text all stay as they are.
export function creatorLook(base: UiProfile): UiProfile {
  return {
    ...base,
    // Always daylight, whatever Windows is set to.
    appearance: 'light',
    light: DAYLIGHT,
    dark: DAYLIGHT,
    corners: 'round',
    font: 'Inter',
    terminal: { ...base.terminal, colors: TERMINAL }
  }
}
