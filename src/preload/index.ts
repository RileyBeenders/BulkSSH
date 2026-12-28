import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { Device, DeviceInput } from '@shared/device'
import type { CreatorFont } from '@shared/creator'
import type { TerminalTheme } from '@shared/terminalTheme'
import type { Appearance, ProfileState, UiProfile } from '@shared/profile'
import type { LayoutChoice, LayoutNode, LayoutState } from '@shared/layout'
import type { TabState } from '@shared/tabs'
import type { Settings } from '@shared/settings'
import type { UpdateState } from '@shared/update'
import type { ReleaseNotes } from '@shared/whatsNew'
import type {
  ConnectRequest,
  ConnectResult,
  ExecResult,
  SessionDataEvent,
  SessionStatusEvent
} from '@shared/session'

// The only bridge between the renderer and the main process.
// Expose narrow, typed functions here; never expose ipcRenderer itself.

function subscribe<T>(channel: string, listener: (payload: T) => void): () => void {
  const wrapped = (_e: IpcRendererEvent, payload: T): void => listener(payload)
  ipcRenderer.on(channel, wrapped)
  return () => ipcRenderer.removeListener(channel, wrapped)
}

const api = {
  getVersion: (): Promise<string> => ipcRenderer.invoke('app:version'),

  // Notes to show once after an update; empty on every other start.
  whatsNew: {
    get: (): Promise<ReleaseNotes[]> => ipcRenderer.invoke('app:whatsNew'),
    dismiss: (): Promise<void> => ipcRenderer.invoke('app:dismissWhatsNew')
  },

  update: {
    state: (): Promise<UpdateState> => ipcRenderer.invoke('update:state'),
    check: (): Promise<void> => ipcRenderer.invoke('update:check'),
    // Answers to the question at start: ask next time, or not about this one.
    later: (): Promise<void> => ipcRenderer.invoke('update:later'),
    skip: (): Promise<void> => ipcRenderer.invoke('update:skip'),
    // A version from the last check, newer or older than this one.
    install: (version: string): Promise<void> => ipcRenderer.invoke('update:install', version),
    onChange: (listener: (state: UpdateState) => void) => subscribe('update:changed', listener)
  },

  // The look of this PC's Command Prompt, for the terminals. Sent again when
  // Windows switches between light and dark.
  terminalTheme: {
    get: (): Promise<TerminalTheme> => ipcRenderer.invoke('theme:terminal'),
    onChange: (listener: (theme: TerminalTheme) => void) => subscribe('theme:terminalChanged', listener)
  },

  // Fonts for the creator theme that are on this PC; none is fine.
  creatorFonts: (): Promise<CreatorFont[]> => ipcRenderer.invoke('theme:creatorFonts'),

  // UI profiles. Every change answers with the new state.
  profiles: {
    get: (): Promise<ProfileState> => ipcRenderer.invoke('profiles:get'),
    select: (id: string): Promise<ProfileState> => ipcRenderer.invoke('profiles:select', id),
    // Without an id the profile is added as a new one. It becomes the active one.
    save: (profile: UiProfile, id?: string): Promise<ProfileState> => ipcRenderer.invoke('profiles:save', profile, id),
    remove: (id: string): Promise<ProfileState> => ipcRenderer.invoke('profiles:delete', id),
    // Light or dark while editing; null goes back to the active profile's.
    previewAppearance: (appearance: Appearance | null): Promise<void> =>
      ipcRenderer.invoke('profiles:previewAppearance', appearance),
    // Light to dark or back, remembered for the active profile.
    toggleMode: (): Promise<ProfileState> => ipcRenderer.invoke('profiles:toggleMode'),
    // Both show a native file dialog; null or false if it was cancelled.
    import: (): Promise<ProfileState | null> => ipcRenderer.invoke('profiles:import'),
    export: (id: string): Promise<boolean> => ipcRenderer.invoke('profiles:export', id)
  },

  settings: {
    get: (): Promise<Settings> => ipcRenderer.invoke('settings:get'),
    save: (settings: Settings): Promise<Settings> => ipcRenderer.invoke('settings:save', settings)
  },

  credentials: {
    status: (): Promise<{ available: boolean; saved: string[] }> => ipcRenderer.invoke('credentials:status'),
    forget: (deviceId: string): Promise<void> => ipcRenderer.invoke('credentials:forget', deviceId)
  },

  files: {
    // Asks where to save (native dialog); resolves to the path, or null if cancelled.
    saveText: (suggestedName: string, text: string): Promise<string | null> =>
      ipcRenderer.invoke('files:saveText', suggestedName, text)
  },

  devices: {
    list: (): Promise<Device[]> => ipcRenderer.invoke('devices:list'),
    save: (input: DeviceInput): Promise<Device> => ipcRenderer.invoke('devices:save', input),
    remove: (id: string): Promise<void> => ipcRenderer.invoke('devices:delete', id),
    removeMany: (ids: string[]): Promise<void> => ipcRenderer.invoke('devices:deleteMany', ids),
    pickKeyFile: (): Promise<string | null> => ipcRenderer.invoke('devices:pickKeyFile')
  },

  // Tabs and which devices are in them. Every change answers with the new state.
  tabs: {
    get: (): Promise<TabState> => ipcRenderer.invoke('tabs:get'),
    // The new tab is the last one; the given devices move into it.
    create: (name: string, deviceIds: string[]): Promise<TabState> => ipcRenderer.invoke('tabs:create', name, deviceIds),
    rename: (id: string, name: string): Promise<TabState> => ipcRenderer.invoke('tabs:rename', id, name),
    // Its devices go back to the first tab.
    close: (id: string): Promise<TabState> => ipcRenderer.invoke('tabs:close', id),
    move: (deviceIds: string[], tabId: string): Promise<TabState> => ipcRenderer.invoke('tabs:move', deviceIds, tabId)
  },

  // How terminals share the screen, per tab. Every change answers with the new state.
  layouts: {
    get: (): Promise<LayoutState> => ipcRenderer.invoke('layouts:get'),
    choose: (tabIds: string[], choice: LayoutChoice): Promise<LayoutState> =>
      ipcRenderer.invoke('layouts:choose', tabIds, choice),
    // Without an id the layout is added as a new one, the last. The tab starts using it.
    save: (name: string, root: LayoutNode, tabId: string | null, id?: string): Promise<LayoutState> =>
      ipcRenderer.invoke('layouts:save', name, root, tabId, id),
    remove: (id: string): Promise<LayoutState> => ipcRenderer.invoke('layouts:delete', id)
  },

  session: {
    connect: (req: ConnectRequest): Promise<ConnectResult> => ipcRenderer.invoke('session:connect', req),
    close: (deviceId: string): Promise<void> => ipcRenderer.invoke('session:close', deviceId),
    // Sessions that are already live, e.g. after the window was reloaded.
    list: (): Promise<SessionStatusEvent[]> => ipcRenderer.invoke('session:list'),
    write: (deviceId: string, data: string): void => ipcRenderer.send('session:write', deviceId, data),
    writeMany: (deviceIds: string[], data: string): void => ipcRenderer.send('session:writeMany', deviceIds, data),
    exec: (deviceId: string, command: string): Promise<ExecResult> =>
      ipcRenderer.invoke('session:exec', deviceId, command),
    resize: (deviceId: string, cols: number, rows: number): void =>
      ipcRenderer.send('session:resize', deviceId, cols, rows),
    onData: (listener: (e: SessionDataEvent) => void) => subscribe('session:data', listener),
    onStatus: (listener: (e: SessionStatusEvent) => void) => subscribe('session:status', listener)
  }
}

export type BulkSshApi = typeof api

contextBridge.exposeInMainWorld('bulkssh', api)
