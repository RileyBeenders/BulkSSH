import { randomUUID } from 'node:crypto'
import {
  BUILT_IN_PROFILES,
  DEFAULT_PROFILE_ID,
  MAX_PROFILES,
  normalizeProfile,
  type Appearance,
  type Mode,
  type ProfileState,
  type SavedProfile,
  type UiProfile
} from '@shared/profile'
import { uniqueName } from '@shared/names'
import { readJsonFile, writeJsonFile } from './jsonFile'

interface ProfileFile {
  version: 1
  activeId: string
  // Profile id -> light or dark, where that differs from the profile's own.
  modes: Record<string, Mode>
  // Only the user's own; the built-in ones come with the app.
  profiles: Array<UiProfile & { id: string }>
}

// UI profiles and which one is in use, in profiles.json.
export class ProfileStore {
  private activeId: string
  private own: SavedProfile[]
  private modes: Map<string, Mode>

  constructor(private readonly path: string) {
    const file = readJsonFile<Partial<ProfileFile>>(path, {})
    this.own = (Array.isArray(file.profiles) ? file.profiles : [])
      .filter((p) => typeof p?.id === 'string' && p.id !== '' && !isBuiltIn(p.id))
      .slice(0, MAX_PROFILES)
      .map((p) => ({ ...normalizeProfile(p), id: p.id, builtIn: false }))
    this.activeId = typeof file.activeId === 'string' && this.find(file.activeId) ? file.activeId : DEFAULT_PROFILE_ID
    const modes = typeof file.modes === 'object' && file.modes !== null ? file.modes : {}
    this.modes = new Map(Object.entries(modes).filter(([id, mode]) => (mode === 'light' || mode === 'dark') && this.find(id)))
  }

  state(): ProfileState {
    return structuredClone({ activeId: this.activeId, mode: this.modes.get(this.activeId) ?? null, profiles: [...BUILT_IN_PROFILES, ...this.own] })
  }

  active(): SavedProfile {
    return structuredClone(this.find(this.activeId) ?? BUILT_IN_PROFILES[0])
  }

  // Light, dark or follow Windows: the button's choice, or else the profile's.
  appearance(): Appearance {
    return this.modes.get(this.activeId) ?? this.active().appearance
  }

  // Remembered for the active profile; null goes back to what it asks for.
  setMode(mode: Mode | null): void {
    if (mode) this.modes.set(this.activeId, mode)
    else this.modes.delete(this.activeId)
    this.persist()
  }

  get(id: string): SavedProfile | undefined {
    return structuredClone(this.find(id))
  }

  select(id: string): void {
    if (!this.find(id)) throw new Error('Profile not found')
    this.activeId = id
    this.persist()
  }

  // Saves one of the user's profiles, or adds a new one (no id, or a built-in
  // one's id: those can't be changed). The saved profile becomes the active one.
  save(input: unknown, id?: string): SavedProfile {
    const existing = this.own.find((p) => p.id === id)
    if (!existing && this.own.length >= MAX_PROFILES) throw new Error(`You can have up to ${MAX_PROFILES} profiles`)
    const profile = normalizeProfile(input)
    const taken = [...BUILT_IN_PROFILES, ...this.own].filter((p) => p !== existing).map((p) => p.name)
    const saved: SavedProfile = {
      ...profile,
      name: uniqueName(profile.name, taken),
      id: existing?.id ?? randomUUID(),
      builtIn: false
    }
    this.own = existing ? this.own.map((p) => (p === existing ? saved : p)) : [...this.own, saved]
    this.activeId = saved.id
    // The editor sets the mode in the profile itself.
    this.modes.delete(saved.id)
    this.persist()
    return structuredClone(saved)
  }

  delete(id: string): void {
    if (!this.own.some((p) => p.id === id)) return
    this.own = this.own.filter((p) => p.id !== id)
    this.modes.delete(id)
    if (this.activeId === id) this.activeId = DEFAULT_PROFILE_ID
    this.persist()
  }

  private find(id: string): SavedProfile | undefined {
    return BUILT_IN_PROFILES.find((p) => p.id === id) ?? this.own.find((p) => p.id === id)
  }

  private persist(): void {
    const profiles = this.own.map(({ builtIn: _builtIn, ...p }) => p)
    writeJsonFile(this.path, { version: 1, activeId: this.activeId, modes: Object.fromEntries(this.modes), profiles } satisfies ProfileFile)
  }
}

const isBuiltIn = (id: string): boolean => BUILT_IN_PROFILES.some((p) => p.id === id)
