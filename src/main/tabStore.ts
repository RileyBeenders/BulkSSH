import { randomUUID } from 'node:crypto'
import { cleanName, uniqueName } from '@shared/names'
import { DEFAULT_TABS, MAIN_TAB_ID, MAX_TAB_NAME, MAX_TABS, type Tab, type TabState } from '@shared/tabs'
import { readJsonFile, writeJsonFile } from './jsonFile'

// The tabs and which devices are in them, in tabs.json. Kept apart from
// devices.json so versions before 2.5 can still read and write that file.
export class TabStore {
  private tabs: Tab[]
  private members: Map<string, string>

  constructor(private readonly path: string) {
    const file = readJsonFile<Partial<TabState>>(path, {})
    const saved = (Array.isArray(file.tabs) ? file.tabs : [])
      .filter((t) => typeof t?.id === 'string' && t.id !== '')
      .map((t) => ({ id: t.id, name: cleanName(t.name, MAX_TAB_NAME) || 'Tab' }))
    const main = saved.find((t) => t.id === MAIN_TAB_ID) ?? DEFAULT_TABS.tabs[0]
    this.tabs = [main]
    for (const t of saved) {
      if (this.tabs.length < MAX_TABS && !this.has(t.id)) this.tabs.push(t)
    }
    const members = typeof file.members === 'object' && file.members !== null ? file.members : {}
    this.members = new Map(Object.entries(members).filter(([, tab]) => tab !== MAIN_TAB_ID && this.has(tab)))
  }

  state(): TabState {
    return { tabs: this.tabs.map((t) => ({ ...t })), members: Object.fromEntries(this.members) }
  }

  // Adds a tab at the end, optionally moving devices into it.
  create(name: unknown, deviceIds: readonly string[] = []): void {
    if (this.tabs.length >= MAX_TABS) throw new Error(`You can have up to ${MAX_TABS} tabs`)
    const tab = { id: randomUUID(), name: this.checkName(name) }
    this.tabs.push(tab)
    this.assign(deviceIds, tab.id)
    this.persist()
  }

  rename(id: string, name: unknown): void {
    const tab = this.find(id)
    tab.name = this.checkName(name, id)
    this.persist()
  }

  // Closes a tab. Its devices go back to the main tab, which can't be closed.
  close(id: string): void {
    if (id === MAIN_TAB_ID) throw new Error("The first tab can't be closed")
    this.find(id)
    this.tabs = this.tabs.filter((t) => t.id !== id)
    for (const [device, tab] of this.members) if (tab === id) this.members.delete(device)
    this.persist()
  }

  move(deviceIds: readonly string[], tabId: string): void {
    this.find(tabId)
    this.assign(deviceIds, tabId)
    this.persist()
  }

  // For deleted devices.
  forget(deviceIds: readonly string[]): void {
    if (deviceIds.filter((id) => this.members.delete(id)).length > 0) this.persist()
  }

  private assign(deviceIds: readonly string[], tabId: string): void {
    for (const id of deviceIds) {
      if (tabId === MAIN_TAB_ID) this.members.delete(id)
      else this.members.set(id, tabId)
    }
  }

  private checkName(name: unknown, self?: string): string {
    const clean = cleanName(name, MAX_TAB_NAME)
    if (clean === '') throw new Error('Give the tab a name')
    return uniqueName(clean, this.tabs.filter((t) => t.id !== self).map((t) => t.name))
  }

  private has(id: string): boolean {
    return this.tabs.some((t) => t.id === id)
  }

  private find(id: string): Tab {
    const tab = this.tabs.find((t) => t.id === id)
    if (!tab) throw new Error('Tab not found')
    return tab
  }

  private persist(): void {
    writeJsonFile(this.path, { version: 1, ...this.state() })
  }
}
