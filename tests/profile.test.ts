import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
  it('are valid, and Default, Dev, Programmer and Deployment', () => {
    expect(BUILT_IN_PROFILES.map((p) => p.name)).toEqual(['Default', 'Dev', 'Programmer', 'Deployment'])
    for (const p of BUILT_IN_PROFILES) expect(normalizeProfile(p)).toEqual(plain(p))
  })
})

it('gives Programmer the colors of Default', () => {
  const programmer = BUILT_IN_PROFILES.find((p) => p.id === 'programmer')!
  expect([programmer.light, programmer.dark]).toEqual([standard.light, standard.dark])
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

  it('keep their button color when they are from before there was one', () => {
    const colors = { background: '#ffffff', surface: '#ffffff', text: '#000000' }
    const old = normalizeProfile({ name: 'Old', light: { accent: '#2457e6', ...colors }, dark: { accent: '#6a93ff', ...colors } })
    expect(old.light.action).toBe('#2457e6')
    expect(old.dark.action).toBe('#4a67b3')
    expect(old.style).toBe('calm')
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
    expect(store.state()).toEqual({ activeId: 'default', mode: null, profiles: BUILT_IN_PROFILES })
  })

  it('remembers light or dark per profile, apart from the profile itself', () => {
    const store = new ProfileStore(path)
    expect(store.appearance()).toBe('system')
    store.setMode('light')
    expect(store.active()).toEqual(standard)
    store.select('dev')
    expect([store.state().mode, store.appearance()]).toEqual([null, 'dark'])
    store.select('default')
    expect(new ProfileStore(path).appearance()).toBe('light')
    store.setMode(null)
    expect(new ProfileStore(path).appearance()).toBe('system')
  })

  it('lets the editor and deleting overrule that choice', () => {
    const store = new ProfileStore(path)
    const { id } = store.save({ ...dev, name: 'Mine' })
    store.setMode('light')
    store.save({ ...dev, name: 'Mine' }, id)
    expect(store.appearance()).toBe('dark')
    store.setMode('light')
    store.delete(id)
    expect(readFileSync(path, 'utf8')).not.toContain(id)
  })

  it('ignores damaged light and dark choices', () => {
    writeFileSync(path, JSON.stringify({ activeId: 'dev', modes: { dev: 'pink', gone: 'dark' } }))
    expect(new ProfileStore(path).state().mode).toBeNull()
  })
})
