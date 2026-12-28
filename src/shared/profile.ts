import { cleanName as text } from './names'
import type { CursorStyle, TerminalColors } from './terminalTheme'
import { MAX_PAGE_SIZE } from './settings'

// A UI profile: how the app looks and how you interact with it. It must never
// change what the app does (timeouts, reconnecting, updates) and never holds
// devices or secrets, so profiles are safe to share.
//
// Later, profiles may be for a task and also open devices or tabs. New fields need a default here; raise PROFILE_VERSION only when older
// apps would misread the file.

export const PROFILE_FORMAT = 'bulkssh-profile'
export const PROFILE_VERSION = 1
export const MAX_PROFILE_BYTES = 256 * 1024
export const MAX_PROFILES = 100

export interface Palette {
  // The seeds every other color is derived from.
  accent: string
  // The fill of the main buttons.
  action: string
  background: string
  surface: string
  text: string
}

export type Mode = 'light' | 'dark'
export type Appearance = 'system' | Mode
// The fonts and finish on top of the shared structure (see styles.css):
// calm: a quiet sans with serif titles. technical: outlines and small mono
// labels. retro: a coding font in Windows 7 clothes.
export type Style = 'calm' | 'technical' | 'retro'
export type Corners = 'round' | 'soft' | 'square'
export type SidebarPlace = 'left' | 'right' | 'hidden'
export type Density = 'spacious' | 'roomy' | 'compact'
export type RightClick = 'copy-paste' | 'nothing'

export interface UiProfile {
  name: string
  style: Style
  appearance: Appearance
  light: Palette
  dark: Palette
  corners: Corners
  // Font for the app itself; empty means the style's own.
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
  // Light or dark chosen with the button at the top right, instead of what the
  // active profile asks for. Not part of the profile itself.
  mode: Mode | null
  // Built-in ones first.
  profiles: SavedProfile[]
}

export const SIDEBAR_WIDTH = { min: 220, max: 480 }
export const TERMINAL_FONT_SIZE = { min: 8, max: 32 }

export const DEFAULT_PROFILE_ID = 'default'

const DEFAULT: UiProfile = {
  name: 'Default',
  style: 'calm',
  appearance: 'system',
  // After .claude/design/default-design.md: graphite acts, teal only marks.
  light: { accent: '#016a71', action: '#252525', background: '#fbfbfb', surface: '#ffffff', text: '#0b2833' },
  dark: { accent: '#4cc3cf', action: '#e6edee', background: '#101415', surface: '#191e20', text: '#e6edee' },
  corners: 'round',
  font: '',
  terminal: { colors: null, font: null, cursor: null, cursorBlink: true, fontSize: 15 },
  layout: { sidebar: 'left', sidebarWidth: 390, density: 'spacious', pageSize: null },
  interaction: { copyOnSelect: false, rightClick: 'copy-paste' }
}

export const BUILT_IN_PROFILES: SavedProfile[] = [
  { ...DEFAULT, id: DEFAULT_PROFILE_ID, builtIn: true },
  {
    // Minimal and condensed: the terminals get the room. Black and white, after
    // .claude/design/dev-design.md, which is meant to be dark only.
    ...DEFAULT,
    id: 'dev',
    builtIn: true,
    name: 'Dev',
    style: 'technical',
    appearance: 'dark',
    light: { accent: '#0a0a0a', action: '#0a0a0a', background: '#fafafa', surface: '#ffffff', text: '#0a0a0a' },
    dark: { accent: '#ffffff', action: '#ffffff', background: '#0a0a0a', surface: '#191919', text: '#ffffff' },
    terminal: { ...DEFAULT.terminal, fontSize: 13 },
    layout: { ...DEFAULT.layout, sidebarWidth: 270, density: 'compact' },
    interaction: { copyOnSelect: true, rightClick: 'copy-paste' }
  },
  {
    // Between the two: Default's colors, always light, in a coding font and
    // the shapes of Windows 7.
    ...DEFAULT,
    id: 'programmer',
    builtIn: true,
    name: 'Programmer',
    style: 'retro',
    appearance: 'light',
    corners: 'square',
    terminal: { ...DEFAULT.terminal, fontSize: 14 },
    layout: { ...DEFAULT.layout, sidebarWidth: 350, density: 'roomy' }
  },
  {
    // Many devices at a glance. Orange, as a reminder that
    // these are live systems.
    ...DEFAULT,
    id: 'deployment',
    builtIn: true,
    name: 'Deployment',
    light: { ...DEFAULT.light, accent: '#c2410c', action: '#c2410c' },
    dark: { ...DEFAULT.dark, accent: '#ff8a4c', action: '#b36135' },
    terminal: { ...DEFAULT.terminal, fontSize: 11 },
    layout: { sidebar: 'left', sidebarWidth: 280, density: 'compact', pageSize: 12 }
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
    style: oneOf(p.style, ['calm', 'technical', 'retro'], d.style),
    appearance: oneOf(p.appearance, ['system', 'light', 'dark'], d.appearance),
    light: palette(p.light, d.light, (accent) => accent),
    dark: palette(p.dark, d.dark, deepen),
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
      density: oneOf(l.density, ['spacious', 'roomy', 'compact'], d.layout.density),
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

// Black or white, whichever reads better on the color.
export function readableOn(hex: string): '#ffffff' | '#111318' {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  // Contrast with white against contrast with the near-black ink.
  return 1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.0565 ? '#ffffff' : '#111318'
}

// The accent as a surface in dark mode: 30% toward black.
export const deepen = (hex: string): string =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.7).toString(16).padStart(2, '0')).join('')}`

const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
const color = (v: unknown, fallback: string): string => (isHex(v) ? v.toLowerCase() : fallback)
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback)

function int<T extends number | null>(v: unknown, min: number, max: number, fallback: T): number | T {
  return Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? (v as number) : fallback
}

function oneOf<T extends string | null>(v: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(v as T) ? (v as T) : fallback
}

// Profiles from before 2.5.2 have no action color: their buttons were filled
// with the accent, and stay that way.
function palette(v: unknown, d: Palette, fill: (accent: string) => string): Palette {
  const p = obj(v)
  return {
    accent: color(p.accent, d.accent),
    action: color(p.action, isHex(p.accent) ? fill(p.accent) : d.action),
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
