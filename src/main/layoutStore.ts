import { randomUUID } from 'node:crypto'
import {
  DEFAULT_CHOICE,
  isTemplate,
  layoutName,
  MAX_LAYOUTS,
  normalizeChoice,
  normalizeNode,
  type CustomLayout,
  type LayoutChoice,
  type LayoutState
} from '@shared/layout'
import { uniqueName } from '@shared/names'
import { readJsonFile, writeJsonFile } from './jsonFile'

// The user's own terminal layouts and which layout each tab uses, in
// layouts.json.
export class LayoutStore {
  private custom: CustomLayout[] = []
  private tabs: Map<string, LayoutChoice>

  constructor(private readonly path: string) {
    const file = readJsonFile<Partial<LayoutState> | null>(path, null)
    for (const c of Array.isArray(file?.custom) ? file.custom : []) {
      const root = normalizeNode(c?.root)
      if (!root || typeof c.id !== 'string' || c.id === '' || isTemplate(c.id) || this.find(c.id)) continue
      if (this.custom.length < MAX_LAYOUTS) this.custom.push({ id: c.id, name: layoutName(c.name) || 'Layout', root })
    }
    const tabs = typeof file?.tabs === 'object' && file.tabs !== null ? file.tabs : {}
    this.tabs = new Map()
    for (const [tab, input] of Object.entries(tabs)) {
      const choice = normalizeChoice(input)
      if (choice && this.has(choice.layout)) this.tabs.set(tab, choice)
    }
  }

  state(): LayoutState {
    return structuredClone({ tabs: Object.fromEntries(this.tabs), custom: this.custom })
  }

  choose(tabIds: readonly string[], input: unknown): void {
    const choice = normalizeChoice(input)
    if (!choice || !this.has(choice.layout)) throw new Error('Layout not found')
    this.assign(tabIds, choice)
    this.persist()
  }

  // Changes one of the user's layouts, or adds a new one (no id) at the end, and
  // uses it in the given tab, if any.
  save(name: unknown, root: unknown, tabId: string | null, id?: string): void {
    const node = normalizeNode(root)
    if (!node) throw new Error('Invalid layout')
    const clean = layoutName(name)
    if (clean === '') throw new Error('Give the layout a name')
    const existing = id === undefined ? undefined : this.find(id)
    if (id !== undefined && !existing) throw new Error('Layout not found')
    if (!existing && this.custom.length >= MAX_LAYOUTS) throw new Error(`You can have up to ${MAX_LAYOUTS} layouts`)
    const saved: CustomLayout = {
      id: existing?.id ?? randomUUID(),
      name: uniqueName(clean, this.custom.filter((c) => c !== existing).map((c) => c.name)),
      root: node
    }
    this.custom = existing ? this.custom.map((c) => (c === existing ? saved : c)) : [...this.custom, saved]
    if (tabId !== null) this.assign([tabId], { layout: saved.id, count: null })
    this.persist()
  }

  // Tabs that used it go back to the automatic layout.
  delete(id: string): void {
    this.custom = this.custom.filter((c) => c.id !== id)
    for (const [tab, choice] of this.tabs) if (choice.layout === id) this.tabs.delete(tab)
    this.persist()
  }

  // For a closed tab.
  forgetTab(tabId: string): void {
    if (this.tabs.delete(tabId)) this.persist()
  }

  private assign(tabIds: readonly string[], choice: LayoutChoice): void {
    const standard = choice.layout === DEFAULT_CHOICE.layout && choice.count === DEFAULT_CHOICE.count
    for (const id of tabIds) {
      if (standard) this.tabs.delete(id)
      else this.tabs.set(id, { ...choice })
    }
  }

  private find(id: string): CustomLayout | undefined {
    return this.custom.find((c) => c.id === id)
  }

  private has(id: string): boolean {
    return isTemplate(id) || this.find(id) !== undefined
  }

  private persist(): void {
    writeJsonFile(this.path, { version: 1, ...this.state() })
  }
}
