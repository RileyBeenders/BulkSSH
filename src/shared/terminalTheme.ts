import { BUILT_IN_SCHEMES } from './terminalSchemes'

// How terminals look. By default this is copied from the PC's own Command
// Prompt, which keeps its theme in one of two places: Windows Terminal's
// settings file, or the classic console's registry key.

export interface TerminalColors {
  foreground: string
  background: string
  cursor: string
  // Black, red, green, yellow, blue, magenta, cyan, white, then the bright ones.
  ansi: string[]
}

export type CursorStyle = 'bar' | 'block' | 'underline'

export interface TerminalTheme extends TerminalColors {
  fontFamily: string
  cursorStyle: CursorStyle
}

const FALLBACK_FONTS = '"Cascadia Mono", Consolas, monospace'

export const DEFAULT_TERMINAL_THEME: TerminalTheme = {
  ...BUILT_IN_SCHEMES['Campbell'],
  fontFamily: FALLBACK_FONTS,
  cursorStyle: 'bar'
}

const CMD_PROFILE = '{0caa0dad-35be-5f56-a8ff-afceeeaa6101}'
// "Windows Console Host" chosen as the default terminal, instead of Windows
// Terminal or "Let Windows decide".
const CONHOST_DELEGATION = '{b23d10c0-e52e-411e-9d5b-c09fdf709c7d}'

export function usesClassicConsole(startupKey: RegistryValues): boolean {
  return String(startupKey['DelegationTerminal'] ?? '').toLowerCase() === CONHOST_DELEGATION
}

type Json = Record<string, unknown>
const obj = (v: unknown): Json => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Json) : {})
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v : undefined)
const hex = (v: unknown): string | undefined => {
  const s = str(v)?.toLowerCase()
  if (!s) return undefined
  if (/^#[0-9a-f]{6}$/.test(s)) return s
  return /^#[0-9a-f]{3}$/.test(s) ? `#${[...s.slice(1)].map((c) => c + c).join('')}` : undefined
}

const WT_COLORS = ['black', 'red', 'green', 'yellow', 'blue', 'purple', 'cyan', 'white']
const WT_ANSI = [...WT_COLORS, ...WT_COLORS.map((c) => `bright${c[0].toUpperCase()}${c.slice(1)}`)]
const WT_CURSORS: Record<string, CursorStyle> = {
  bar: 'bar',
  vintage: 'underline',
  underscore: 'underline',
  doubleUnderscore: 'underline',
  filledBox: 'block',
  emptyBox: 'block'
}

// The Command Prompt profile in Windows Terminal's settings.json: the
// profile's own values, then "defaults", then what Windows Terminal ships with.
export function themeFromWindowsTerminal(settings: unknown, dark: boolean): TerminalTheme {
  const root = obj(settings)
  const profiles = obj(root.profiles)
  const list = Array.isArray(profiles.list) ? profiles.list : Array.isArray(root.profiles) ? root.profiles : []
  const cmd = obj(
    list.find((p) => str(obj(p).guid)?.toLowerCase() === CMD_PROFILE) ??
      list.find((p) => /(^|[\\/])cmd(\.exe)?$/i.test(str(obj(p).commandline) ?? ''))
  )
  const defaults = obj(profiles.defaults)
  const pick = <T>(read: (profile: Json) => T | undefined): T | undefined => read(cmd) ?? read(defaults)

  const schemeName =
    pick((p) => str(p.colorScheme) ?? str(obj(p.colorScheme)[dark ? 'dark' : 'light'])) ?? 'Campbell'
  const own = (Array.isArray(root.schemes) ? root.schemes : []).map(obj).find((s) => s.name === schemeName)
  const base = own ? schemeColors(own) : (BUILT_IN_SCHEMES[schemeName] ?? DEFAULT_TERMINAL_THEME)

  return {
    ansi: base.ansi,
    foreground: pick((p) => hex(p.foreground)) ?? base.foreground,
    background: pick((p) => hex(p.background)) ?? base.background,
    cursor: pick((p) => hex(p.cursorColor)) ?? base.cursor,
    fontFamily: fontStack(pick((p) => str(obj(p.font).face) ?? str(p.fontFace)) ?? 'Cascadia Mono'),
    cursorStyle: WT_CURSORS[pick((p) => str(p.cursorShape)) ?? 'bar'] ?? 'bar'
  }
}

function schemeColors(scheme: Json): TerminalColors {
  const d = DEFAULT_TERMINAL_THEME
  return {
    foreground: hex(scheme.foreground) ?? d.foreground,
    background: hex(scheme.background) ?? d.background,
    cursor: hex(scheme.cursorColor) ?? d.cursor,
    ansi: WT_ANSI.map((name, i) => hex(scheme[name]) ?? d.ansi[i])
  }
}

export type RegistryValues = Record<string, string | number>

// `reg query` output for one key: "    Name    REG_DWORD    0x1f".
export function parseRegQuery(output: string): RegistryValues {
  const values: RegistryValues = {}
  for (const line of output.split(/\r?\n/)) {
    const m = /^\s+(.+?)\s{2,}REG_(\w+)\s{2,}(.*)$/.exec(line)
    if (m) values[m[1]] = m[2] === 'DWORD' ? Number(m[3]) : m[3].trim()
  }
  return values
}

// The classic console: colors are 0x00BBGGRR, and ColorTable is ordered blue
// before red, unlike the ANSI order.
const CONSOLE_TO_ANSI = [0, 4, 2, 6, 1, 5, 3, 7, 8, 12, 10, 14, 9, 13, 11, 15]
const UNSET = 0xffffffff

export function themeFromConsole(values: RegistryValues): TerminalTheme {
  const color = (name: string): string | undefined => {
    const v = values[name]
    if (typeof v !== 'number' || v === UNSET) return undefined
    const [r, g, b] = [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff]
    return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`
  }
  const d = DEFAULT_TERMINAL_THEME
  const ansi = CONSOLE_TO_ANSI.map((i, slot) => color(`ColorTable${String(i).padStart(2, '0')}`) ?? d.ansi[slot])
  const table = (i: number): string => ansi[CONSOLE_TO_ANSI.indexOf(i)]
  const screen = typeof values.ScreenColors === 'number' ? values.ScreenColors : 0x07
  const face = typeof values.FaceName === 'string' ? values.FaceName : ''
  const size = typeof values.CursorSize === 'number' ? values.CursorSize : 25
  const foreground = color('DefaultForeground') ?? table(screen & 0xf)
  return {
    ansi,
    foreground,
    background: color('DefaultBackground') ?? table((screen >> 4) & 0xf),
    cursor: color('CursorColor') ?? foreground,
    // "__DefaultTTFont__" stands for the system's default console font.
    fontFamily: fontStack(face === '' || face.startsWith('__') || face === 'Terminal' ? 'Consolas' : face),
    cursorStyle: size > 50 ? 'block' : 'underline'
  }
}

// A font list for CSS, with fallbacks in case the font isn't installed.
export function fontStack(names: string, fallback = FALLBACK_FONTS): string {
  const fonts = names
    .split(',')
    .map((n) => n.replace(/["'\\;{}<>]/g, '').trim())
    .filter(Boolean)
    .map((n) => `"${n}"`)
  return [...fonts, fallback].join(', ')
}
