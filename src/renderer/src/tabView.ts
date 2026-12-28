// What a tab remembers while you are in another one. Tabs work like separate
// windows, so nothing here is shared between them.
export interface TabView {
  page: number
  activeId: string | null
  // A device whose page should be shown once it is in the open list.
  revealId: string | null
  // Devices that receive mirrored keystrokes.
  checked: ReadonlySet<string>
  mirrorOn: boolean
  // Focus view: one device full size instead of the grid.
  focusId: string | null
  mirrorBeforeFocus: boolean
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
  selecting: false,
  selected: new Set()
}

// Turns mirroring on or off. Turning it on with nothing ticked means all of the
// tab's devices, and ticks them, so the list always shows who receives.
export function toggleMirror(view: TabView, deviceIds: readonly string[]): TabView {
  const mirrorOn = !view.mirrorOn
  return { ...view, mirrorOn, checked: mirrorOn && view.checked.size === 0 ? new Set(deviceIds) : view.checked }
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
