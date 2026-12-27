// Tabs sort devices into separate workspaces, each working like a window of
// its own. A device is in exactly one tab; one that isn't listed in `members`
// is in the main tab, which always exists.

export const MAIN_TAB_ID = 'main'
export const MAX_TABS = 50
export const MAX_TAB_NAME = 40

export interface Tab {
  id: string
  name: string
}

export interface TabState {
  // The main tab is always there, and first.
  tabs: Tab[]
  // Device id -> tab id, for devices outside the main tab.
  members: Record<string, string>
}

export const DEFAULT_TABS: TabState = { tabs: [{ id: MAIN_TAB_ID, name: 'Devices' }], members: {} }

export function tabOf(state: TabState, deviceId: string): string {
  return (Object.hasOwn(state.members, deviceId) && state.members[deviceId]) || MAIN_TAB_ID
}
