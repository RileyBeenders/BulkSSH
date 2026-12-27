import type { BroadcastRun } from './broadcast'

// What a tab remembers while you are in another one. Tabs work like separate
// windows, so nothing here is shared between them.
export interface TabView {
  page: number
  activeId: string | null
  // A device whose page should be shown once it is in the open list.
  revealId: string | null
  // Devices that receive mirrored keystrokes and broadcast commands.
  checked: ReadonlySet<string>
  mirrorOn: boolean
  // Focus view: one device full size instead of the grid.
  focusId: string | null
  mirrorBeforeFocus: boolean
  broadcast: BroadcastRun | null
  // "Edit list" mode: pick several devices to delete or move at once.
  selecting: boolean
  selected: ReadonlySet<string>
}

export const EMPTY_VIEW: TabView = {
  page: 0,
  activeId: null,
  revealId: null,
  checked: new Set(),
  mirrorOn: false,
  focusId: null,
  mirrorBeforeFocus: false,
  broadcast: null,
  selecting: false,
  selected: new Set()
}

// The tile was closed: it can't be active or focused any more. Leaving focus
// view restores the mirroring it turned off.
export function withoutTile(view: TabView, deviceId: string): TabView {
  const wasFocused = view.focusId === deviceId
  return {
    ...view,
    activeId: view.activeId === deviceId ? null : view.activeId,
    focusId: wasFocused ? null : view.focusId,
    mirrorOn: view.mirrorOn || (wasFocused && view.mirrorBeforeFocus)
  }
}

// The devices left the tab: deleted, or moved to another one.
export function withoutDevices(view: TabView, ids: ReadonlySet<string>): TabView {
  const keep = (id: string): boolean => !ids.has(id)
  return {
    ...[...ids].reduce(withoutTile, view),
    checked: new Set([...view.checked].filter(keep)),
    selected: new Set([...view.selected].filter(keep))
  }
}

// The text in the broadcast bar and the commands run from it. In memory only,
// since commands can contain secrets.
export interface BarMemory {
  command: string
  history: string[]
}
