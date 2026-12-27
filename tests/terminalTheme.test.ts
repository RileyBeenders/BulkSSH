import { describe, expect, it } from 'vitest'
import { parseJsonc } from '@shared/jsonc'
import { BUILT_IN_SCHEMES } from '@shared/terminalSchemes'
import {
  fontStack,
  parseRegQuery,
  themeFromConsole,
  themeFromWindowsTerminal,
  usesClassicConsole
} from '@shared/terminalTheme'

const CMD = { guid: '{0caa0dad-35be-5f56-a8ff-afceeeaa6101}', name: 'Command Prompt' }

describe('parseJsonc', () => {
  it('accepts comments and trailing commas but leaves strings alone', () => {
    const text = '\uFEFF{ // note\n "url": "https://x/*y*/,}", /* a\n b */ "list": [1, 2,], }'
    expect(parseJsonc(text)).toEqual({ url: 'https://x/*y*/,}', list: [1, 2] })
  })
})

describe('built-in schemes', () => {
  it('have 16 colors each, all six-digit hex', () => {
    for (const s of Object.values(BUILT_IN_SCHEMES)) {
      expect(s.ansi).toHaveLength(16)
      for (const c of [...s.ansi, s.foreground, s.background, s.cursor]) expect(c).toMatch(/^#[0-9a-f]{6}$/)
    }
  })
})

describe('themeFromWindowsTerminal', () => {
  it('uses Campbell and Cascadia Mono when nothing is set', () => {
    const theme = themeFromWindowsTerminal({ profiles: { defaults: {}, list: [CMD] } }, true)
    expect(theme).toMatchObject({ background: '#0c0c0c', foreground: '#cccccc', cursorStyle: 'bar' })
    expect(theme.fontFamily).toMatch(/^"Cascadia Mono"/)
    expect(themeFromWindowsTerminal(null, true)).toEqual(theme)
  })

  it('prefers the Command Prompt profile over the defaults', () => {
    const theme = themeFromWindowsTerminal(
      {
        profiles: {
          defaults: { colorScheme: 'Vintage', font: { face: 'Consolas' }, cursorShape: 'filledBox' },
          list: [{ guid: '{other}', colorScheme: 'CGA' }, { ...CMD, colorScheme: 'One Half Dark', background: '#123' }]
        }
      },
      true
    )
    expect(theme.ansi).toEqual(BUILT_IN_SCHEMES['One Half Dark'].ansi)
    expect(theme).toMatchObject({ background: '#112233', cursorStyle: 'block' })
    expect(theme.fontFamily).toMatch(/^"Consolas"/)
  })

  it('picks the scheme for light or dark, and reads custom schemes', () => {
    const settings = {
      profiles: { list: [{ ...CMD, colorScheme: { light: 'Mine', dark: 'Campbell' } }] },
      schemes: [{ name: 'Mine', background: '#FAFAFA', foreground: '#111111', brightPurple: '#abcdef' }]
    }
    expect(themeFromWindowsTerminal(settings, false)).toMatchObject({ background: '#fafafa', foreground: '#111111' })
    expect(themeFromWindowsTerminal(settings, false).ansi[13]).toBe('#abcdef')
    expect(themeFromWindowsTerminal(settings, true).background).toBe('#0c0c0c')
  })
})

describe('themeFromConsole', () => {
  const output = [
    '',
    'HKEY_CURRENT_USER\\Console',
    '    ColorTable00    REG_DWORD    0xc0c0c',
    '    ColorTable01    REG_DWORD    0xda3700',
    '    ColorTable04    REG_DWORD    0x1f0fc5',
    '    ColorTable15    REG_DWORD    0xf2f2f2',
    '    CursorColor    REG_DWORD    0xffffffff',
    '    CursorSize    REG_DWORD    0x64',
    '    FaceName    REG_SZ    Lucida Console',
    '    ScreenColors    REG_DWORD    0x1f',
    ''
  ].join('\r\n')

  it('reads colors, swapping blue and red into ANSI order', () => {
    const theme = themeFromConsole(parseRegQuery(output))
    expect(theme.ansi[1]).toBe('#c50f1f')
    expect(theme.ansi[4]).toBe('#0037da')
    // 0x1f: bright white on blue.
    expect(theme).toMatchObject({ foreground: '#f2f2f2', background: '#0037da', cursor: '#f2f2f2', cursorStyle: 'block' })
    expect(theme.fontFamily).toMatch(/^"Lucida Console"/)
  })

  it('falls back to the Windows defaults', () => {
    expect(themeFromConsole({})).toMatchObject({ foreground: '#cccccc', background: '#0c0c0c' })
    expect(themeFromConsole({ FaceName: '__DefaultTTFont__' }).fontFamily).toMatch(/^"Consolas"/)
  })
})

it('knows when the classic console is the default terminal', () => {
  expect(usesClassicConsole({ DelegationTerminal: '{B23D10C0-E52E-411E-9D5B-C09FDF709C7D}' })).toBe(true)
  expect(usesClassicConsole({})).toBe(false)
})

it('keeps font names from breaking out of the font list', () => {
  expect(fontStack('Fira Code, A"; } x')).toBe('"Fira Code", "A  x", "Cascadia Mono", Consolas, monospace')
})
