import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  BUILT_IN_PROFILES,
  deepen,
  normalizeProfile,
  parseProfile,
  readableOn,
  serializeProfile
} from '@shared/profile'
import { uniqueName } from '@shared/names'
import { BUILT_IN_SCHEMES } from '@shared/terminalSchemes'
import { ProfileStore } from '../src/main/profileStore'

const [standard, dev] = BUILT_IN_PROFILES
const plain = ({ id: _id, builtIn: _builtIn, ...p }: (typeof BUILT_IN_PROFILES)[number]) => p

describe('built-in profiles', () => {
  it('are valid, and Default, Dev and Deployment', () => {
    expect(BUILT_IN_PROFILES.map((p) => p.name)).toEqual(['Default', 'Dev', 'Deployment'])
    for (const p of BUILT_IN_PROFILES) expect(normalizeProfile(p)).toEqual(plain(p))
  })
})

describe('profile files', () => {
  it('survive export and import', () => {
    const mine = { ...plain(dev), name: 'Mine', terminal: { ...dev.terminal, colors: BUILT_IN_SCHEMES['Vintage'] } }
    expect(parseProfile(serializeProfile(mine))).toEqual(mine)
  })

  it('drop anything that is not part of a profile', () => {
    const file = serializeProfile({ ...dev, devices: ['10.0.0.1'], autoReconnect: false } as never)
    expect(file).not.toContain('10.0.0.1')
    expect(file).not.toContain('autoReconnect')
    expect(file).not.toContain('"id"')
  })

  it('fall back to the default for missing or bad values', () => {
    const text = JSON.stringify({
      format: 'bulkssh-profile',
      version: 1,
      light: { accent: 'url(https://evil)' },
      terminal: { fontSize: 900, colors: { foreground: '#ffffff' } },
      layout: { sidebar: 'middle', pageSize: 0 }
    })
    expect(parseProfile(text)).toEqual({ ...plain(standard), name: 'Unnamed profile' })
  })

  it('refuse other files and newer formats', () => {
    for (const text of ['', '{', '[]', '{"name":"x"}', '{"format":"bulkssh-profile"}']) {
      expect(() => parseProfile(text)).toThrow('not a BulkSSH profile')
    }
    expect(() => parseProfile('{"format":"bulkssh-profile","version":2}')).toThrow('newer version')
  })
})

describe('colors', () => {
  it('picks text that reads on the accent', () => {
    expect(readableOn('#2457e6')).toBe('#ffffff')
    expect(readableOn('#ffd84d')).toBe('#111318')
    expect(deepen('#6a93ff')).toBe('#4a67b3')
  })
})

it('numbers names that are taken', () => {
  expect(uniqueName('Dev', ['dev', 'Dev 2'])).toBe('Dev 3')
  expect(uniqueName('Ops', ['Dev'])).toBe('Ops')
})

describe('ProfileStore', () => {
  let dir: string
  let path: string
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'bulkssh-profiles-'))
    path = join(dir, 'profiles.json')
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  it('starts on Default and remembers the choice', () => {
    const store = new ProfileStore(path)
    expect(store.active().name).toBe('Default')
    store.select('dev')
    expect(new ProfileStore(path).active().name).toBe('Dev')
    expect(() => store.select('nope')).toThrow('Profile not found')
  })

  it('saves a changed built-in profile as a new one', () => {
    const store = new ProfileStore(path)
    const saved = store.save({ ...dev, corners: 'square' }, 'dev')
    expect(saved).toMatchObject({ name: 'Dev 2', corners: 'square', builtIn: false })
    expect(store.get('dev')).toEqual(dev)
    expect(new ProfileStore(path).active()).toEqual(saved)
    expect(readFileSync(path, 'utf8')).not.toContain('builtIn')
  })

  it('updates in place, and falls back to Default when the active one is deleted', () => {
    const store = new ProfileStore(path)
    const { id } = store.save({ ...dev, name: 'Mine' })
    store.save({ ...dev, name: 'Mine', corners: 'round' }, id)
    expect(store.state().profiles).toHaveLength(BUILT_IN_PROFILES.length + 1)
    store.delete('dev')
    store.delete(id)
    expect(store.state()).toEqual({ activeId: 'default', profiles: BUILT_IN_PROFILES })
  })
})
