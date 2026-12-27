import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { parseJsonc } from '@shared/jsonc'
import {
  DEFAULT_TERMINAL_THEME,
  parseRegQuery,
  themeFromConsole,
  themeFromWindowsTerminal,
  usesClassicConsole,
  type RegistryValues,
  type TerminalTheme
} from '@shared/terminalTheme'

const run = promisify(execFile)

// Where Windows Terminal keeps its settings: Store, Store preview, and the
// unpackaged version.
const TERMINAL_SETTINGS = [
  ['Packages', 'Microsoft.WindowsTerminal_8wekyb3d8bbwe', 'LocalState', 'settings.json'],
  ['Packages', 'Microsoft.WindowsTerminalPreview_8wekyb3d8bbwe', 'LocalState', 'settings.json'],
  ['Microsoft', 'Windows Terminal', 'settings.json']
]

// The look of this PC's Command Prompt. Reads only; anything missing or
// unreadable falls back to the Windows defaults.
export async function readConsoleTheme(dark: boolean): Promise<TerminalTheme> {
  if (process.platform !== 'win32') return DEFAULT_TERMINAL_THEME
  if (!usesClassicConsole(await readKey('HKCU\\Console\\%%Startup'))) {
    const settings = await readTerminalSettings()
    if (settings !== undefined) return themeFromWindowsTerminal(settings, dark)
  }
  // Command Prompt's own properties override the console defaults.
  const [defaults, cmd] = await Promise.all([
    readKey('HKCU\\Console'),
    readKey('HKCU\\Console\\%SystemRoot%_System32_cmd.exe')
  ])
  return themeFromConsole({ ...defaults, ...cmd })
}

async function readTerminalSettings(): Promise<unknown> {
  const base = process.env['LOCALAPPDATA']
  if (!base) return undefined
  for (const path of TERMINAL_SETTINGS) {
    try {
      return parseJsonc(await readFile(join(base, ...path), 'utf8'))
    } catch {
      // Not installed here, or not readable: try the next place.
    }
  }
  return undefined
}

async function readKey(key: string): Promise<RegistryValues> {
  try {
    const reg = join(process.env['SystemRoot'] ?? 'C:\\Windows', 'System32', 'reg.exe')
    const { stdout } = await run(reg, ['query', key], { windowsHide: true, timeout: 5000 })
    return parseRegQuery(stdout)
  } catch {
    return {}
  }
}
