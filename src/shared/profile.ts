import type { CursorStyle, TerminalColors } from './terminalTheme'
import { MAX_PAGE_SIZE } from './settings'

// A UI profile: how the app looks and how you interact with it. It must never
// change what the app does (timeouts, reconnecting, updates) and never holds
// devices or secrets, so profiles are safe to share.
//
// In v3.0 profiles are meant to be for a task and may also open devices or
// tabs. New fields need a default here; raise PROFILE_VERSION only when older
// apps would misread the file.

export const PROFILE_FORMAT = 'bulkssh-profile'
export const PROFILE_VERSION = 1
export const MAX_PROFILE_BYTES = 256 * 1024
export const MAX_PROFILES = 100

export interface Palette {
  // The four seeds every other color is derived from.
  accent: string
  background: string
  surface: string
  text: string
}

export type Appearance = 'system' | 'light' | 'dark'
export type Corners = 'round' | 'soft' | 'square'
export type SidebarPlace = 'left' | 'right' | 'hidden'
export type Density = 'roomy' | 'compact'
export type BarPlace = 'bottom' | 'top' | 'hidden'
export type RightClick = 'copy-paste' | 'nothing'

export interface UiProfile {
  name: string
  appearance: Appearance
  light: Palette
  dark: Palette
  corners: Corners
  // Font for the app itself; empty means the built-in one.
  font: string
  terminal: {
    // null: the PC's own Command Prompt colors, font and cursor.
    colors: TerminalColors | null
    font: string | null
    cursor: CursorStyle | null
    cursorBlink: boolean
    fontSize: number
  }
  layout: {
    sidebar: SidebarPlace
    sidebarWidth: number
    density: Density
    broadcastBar: BarPlace
    // Tiles per page; null uses the number from Settings.
    pageSize: number | null
  }
  interaction: {
    copyOnSelect: boolean
    rightClick: RightClick
  }
}

export interface SavedProfile extends UiProfile {
  id: string
  builtIn: boolean
}

export interface ProfileState {
  activeId: string
  // Built-in ones first.
  profiles: SavedProfile[]
}

export const SIDEBAR_WIDTH = { min: 220, max: 480 }
export const TERMINAL_FONT_SIZE = { min: 8, max: 32 }

export const DEFAULT_PROFILE_ID = 'default'

const DEFAULT: UiProfile = {
  name: 'Default',
  appearance: 'system',
  light: { accent: '#2457e6', background: '#f4f5f8', surface: '#ffffff', text: '#111318' },
  dark: { accent: '#6a93ff', background: '#0f1115', surface: '#181b22', text: '#eceef2' },
  corners: 'round',
  font: '',
  terminal: { colors: null, font: null, cursor: null, cursorBlink: true, fontSize: 13 },
  layout: { sidebar: 'left', sidebarWidth: 300, density: 'roomy', broadcastBar: 'bottom', pageSize: null },
  interaction: { copyOnSelect: false, rightClick: 'copy-paste' }
}

export const BUILT_IN_PROFILES: SavedProfile[] = [
  { ...DEFAULT, id: DEFAULT_PROFILE_ID, builtIn: true },
  {
    // A few large terminals, with the rest kept out of the way.
    ...DEFAULT,
    id: 'dev',
    builtIn: true,
    name: 'Dev',
    corners: 'soft',
    terminal: { ...DEFAULT.terminal, fontSize: 15 },
    layout: { sidebar: 'left', sidebarWidth: 240, density: 'compact', broadcastBar: 'bottom', pageSize: 2 },
    interaction: { copyOnSelect: true, rightClick: 'copy-paste' }
  },
  {
    // Many devices at a glance, commands first. Orange, as a reminder that
    // these are live systems.
    ...DEFAULT,
    id: 'deployment',
    builtIn: true,
    name: 'Deployment',
    light: { ...DEFAULT.light, accent: '#c2410c' },
    dark: { ...DEFAULT.dark, accent: '#ff8a4c' },
    terminal: { ...DEFAULT.terminal, fontSize: 11 },
    layout: { sidebar: 'left', sidebarWidth: 260, density: 'compact', broadcastBar: 'top', pageSize: 12 }
  }
]

type Json = Record<string, unknown>
const obj = (v: unknown): Json => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Json) : {})

// Reads a profile from untrusted input, copying only known fields. A missing
// or invalid value falls back to the default, so a hand-edited file still works.
export function normalizeProfile(input: unknown): UiProfile {
  const p = obj(input)
  const [t, l, i] = [obj(p.terminal), obj(p.layout), obj(p.interaction)]
  const d = DEFAULT
  return {
    name: text(p.name, 60) || 'Unnamed profile',
    appearance: oneOf(p.appearance, ['system', 'light', 'dark'], d.appearance),
    light: palette(p.light, d.light),
    dark: palette(p.dark, d.dark),
    corners: oneOf(p.corners, ['round', 'soft', 'square'], d.corners),
    font: text(p.font, 200),
    terminal: {
      colors: terminalColors(t.colors),
      font: text(t.font, 200) || null,
      cursor: oneOf<CursorStyle | null>(t.cursor, ['bar', 'block', 'underline'], null),
      cursorBlink: bool(t.cursorBlink, d.terminal.cursorBlink),
      fontSize: int(t.fontSize, TERMINAL_FONT_SIZE.min, TERMINAL_FONT_SIZE.max, d.terminal.fontSize)
    },
    layout: {
      sidebar: oneOf(l.sidebar, ['left', 'right', 'hidden'], d.layout.sidebar),
      sidebarWidth: int(l.sidebarWidth, SIDEBAR_WIDTH.min, SIDEBAR_WIDTH.max, d.layout.sidebarWidth),
      density: oneOf(l.density, ['roomy', 'compact'], d.layout.density),
      broadcastBar: oneOf(l.broadcastBar, ['bottom', 'top', 'hidden'], d.layout.broadcastBar),
      pageSize: int<number | null>(l.pageSize, 1, MAX_PAGE_SIZE, null)
    },
    interaction: {
      copyOnSelect: bool(i.copyOnSelect, d.interaction.copyOnSelect),
      rightClick: oneOf(i.rightClick, ['copy-paste', 'nothing'], d.interaction.rightClick)
    }
  }
}

// The text of an exported file.
export function serializeProfile(profile: UiProfile): string {
  return JSON.stringify({ format: PROFILE_FORMAT, version: PROFILE_VERSION, ...normalizeProfile(profile) }, null, 2) + '\n'
}

// Reads an exported file. Throws a user-facing Error if it isn't a profile.
export function parseProfile(fileText: string): UiProfile {
  let file: Json
  try {
    file = obj(JSON.parse(fileText.replace(/^\uFEFF/, '')))
  } catch {
    throw new Error('This file is not a BulkSSH profile')
  }
  if (file.format !== PROFILE_FORMAT || !Number.isInteger(file.version)) {
    throw new Error('This file is not a BulkSSH profile')
  }
  if ((file.version as number) > PROFILE_VERSION) {
    throw new Error('This profile was made with a newer version of BulkSSH; update to use it')
  }
  return normalizeProfile(file)
}

// "Dev" -> "Dev 2" when the name is taken.
export function uniqueName(name: string, taken: readonly string[]): string {
  const used = new Set(taken.map((n) => n.toLowerCase()))
  if (!used.has(name.toLowerCase())) return name
  for (let n = 2; ; n++) if (!used.has(`${name} ${n}`.toLowerCase())) return `${name} ${n}`
}

// Black or white, whichever reads better on the color.
export function readableOn(hex: string): '#ffffff' | '#111318' {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  // Contrast with white against contrast with the near-black ink.
  return 1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.0565 ? '#ffffff' : '#111318'
}

// The accent as a surface in dark mode: 30% toward black (see styles.css).
export const deepen = (hex: string): string =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.7).toString(16).padStart(2, '0')).join('')}`

const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
const color = (v: unknown, fallback: string): string => (isHex(v) ? v.toLowerCase() : fallback)
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback)
const text = (v: unknown, max: number): string =>
  typeof v === 'string'
    ? v
        .replace(/[\x00-\x1f\x7f-\x9f]+/g, ' ')
        .trim()
        .slice(0, max)
    : ''

function int<T extends number | null>(v: unknown, min: number, max: number, fallback: T): number | T {
  return Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? (v as number) : fallback
}

function oneOf<T extends string | null>(v: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(v as T) ? (v as T) : fallback
}

function palette(v: unknown, d: Palette): Palette {
  const p = obj(v)
  return {
    accent: color(p.accent, d.accent),
    background: color(p.background, d.background),
    surface: color(p.surface, d.surface),
    text: color(p.text, d.text)
  }
}

// All or nothing: half a color scheme would be unreadable.
function terminalColors(v: unknown): TerminalColors | null {
  const c = obj(v)
  if (!isHex(c.foreground) || !isHex(c.background) || !isHex(c.cursor)) return null
  if (!Array.isArray(c.ansi) || c.ansi.length !== 16 || !c.ansi.every(isHex)) return null
  return { foreground: c.foreground, background: c.background, cursor: c.cursor, ansi: [...c.ansi] }
}
