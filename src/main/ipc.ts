import { readFile, stat, writeFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron'
import type { DeviceAuth, DeviceInput, LoginSecrets } from '@shared/device'
import { MAX_COMMAND_LENGTH, type ConnectRequest } from '@shared/session'
import { MAX_PROFILE_BYTES, parseProfile, serializeProfile, type Appearance } from '@shared/profile'
import type { CreatorFont } from '@shared/creator'
import type { TerminalTheme } from '@shared/terminalTheme'
import type { ReleaseNotes } from '@shared/whatsNew'
import type { CredentialStore } from './credentialStore'
import type { DeviceStore } from './deviceStore'
import type { LayoutStore } from './layoutStore'
import type { ProfileStore } from './profileStore'
import type { SessionManager } from './sessionManager'
import type { TabStore } from './tabStore'
import type { SettingsStore } from './settingsStore'
import type { Updater } from './updater'

// Every IPC message is validated here: the renderer is treated as untrusted input.
export interface IpcDeps {
  win: BrowserWindow
  devices: DeviceStore
  tabs: TabStore
  layouts: LayoutStore
  sessions: SessionManager
  settings: SettingsStore
  credentials: CredentialStore
  updater: Updater
  terminalTheme: () => Promise<TerminalTheme>
  profiles: ProfileStore
  setAppearance: (appearance: Appearance) => void
  isDark: () => boolean
  creatorFonts: () => Promise<CreatorFont[]>
  // Notes to show once after an update; empty on every other start.
  whatsNew: ReleaseNotes[]
}

const MAX_EXPORT_CHARS = 50 * 1024 * 1024

export function registerIpc(deps: IpcDeps): void {
  const { win, devices, sessions, settings, credentials, updater, whatsNew } = deps
  const fromWindow = (e: IpcMainEvent | IpcMainInvokeEvent): boolean => e.sender === win.webContents

  const handle = <A extends unknown[], R>(channel: string, fn: (...args: A) => R): void => {
    ipcMain.handle(channel, (e, ...args) => {
      if (!fromWindow(e)) throw new Error('Rejected IPC from unknown sender')
      return fn(...(args as A))
    })
  }

  handle('app:version', () => app.getVersion())

  // Kept until dismissed, so a reloaded window still shows the box.
  let pendingNotes = whatsNew
  handle('app:whatsNew', () => pendingNotes)
  handle('app:dismissWhatsNew', () => {
    pendingNotes = []
  })

  // The renderer can only ask for a check, or name a version that check found;
  // where it is downloaded from is fixed in the main process.
  handle('update:state', () => updater.getState())
  handle('update:check', () => updater.check())
  handle('update:later', () => updater.later())
  handle('update:skip', () => updater.skip())
  handle('update:install', (version: unknown) => updater.install(requireString(version, 'version')))

  handle('theme:terminal', () => deps.terminalTheme())
  handle('theme:creatorFonts', () => deps.creatorFonts())

  const { profiles, setAppearance } = deps
  const profileState = () => {
    setAppearance(profiles.appearance())
    return profiles.state()
  }
  handle('profiles:get', () => profiles.state())
  handle('profiles:select', (id: unknown) => {
    profiles.select(requireString(id, 'profile'))
    return profileState()
  })
  handle('profiles:save', (input: unknown, id: unknown) => {
    profiles.save(input, id === undefined ? undefined : requireString(id, 'profile'))
    return profileState()
  })
  handle('profiles:delete', (id: unknown) => {
    profiles.delete(requireString(id, 'profile'))
    return profileState()
  })
  handle('profiles:previewAppearance', (v: unknown) =>
    setAppearance(v === 'light' || v === 'dark' || v === 'system' ? v : profiles.appearance())
  )
  // Switches between light and dark. Back at what the profile asks for, the
  // choice is dropped, so that following Windows goes on by itself.
  handle('profiles:toggleMode', () => {
    const next = deps.isDark() ? 'light' : 'dark'
    setAppearance(profiles.active().appearance)
    profiles.setMode((deps.isDark() ? 'dark' : 'light') === next ? null : next)
    return profileState()
  })
  handle('profiles:import', async () => {
    const { filePaths } = await dialog.showOpenDialog(win, {
      title: 'Import profile',
      properties: ['openFile'],
      filters: PROFILE_FILES
    })
    if (!filePaths[0]) return null
    if ((await stat(filePaths[0])).size > MAX_PROFILE_BYTES) throw new Error('This file is not a BulkSSH profile')
    profiles.save(parseProfile(await readFile(filePaths[0], 'utf8')))
    return profileState()
  })
  handle('profiles:export', async (id: unknown) => {
    const profile = profiles.get(requireString(id, 'profile'))
    if (!profile) throw new Error('Profile not found')
    const { filePath } = await dialog.showSaveDialog(win, {
      title: 'Export profile',
      defaultPath: `${safeFileName(profile.name) || 'profile'}.bulkssh.json`,
      filters: PROFILE_FILES
    })
    if (!filePath) return false
    await writeFile(filePath, serializeProfile(profile), 'utf8')
    return true
  })

  handle('settings:get', () => settings.get())
  handle('settings:save', (input: unknown) => {
    const before = settings.get()
    const saved = settings.save(input)
    // The last check listed versions for the old choice; ask for a new one.
    if (saved.betaUpdates !== before.betaUpdates) updater.reset()
    return saved
  })

  handle('devices:list', () => devices.list())
  handle('devices:save', (input: DeviceInput) => {
    const before = typeof input?.id === 'string' ? devices.get(input.id) : undefined
    const saved = devices.save(input)
    // A saved password must never be used as a key passphrase or the other way round.
    if (before && loginIdentity(before.auth) !== loginIdentity(saved.auth)) credentials.delete(saved.id)
    return saved
  })
  handle('devices:delete', (id: unknown) => {
    const deviceId = requireString(id, 'id')
    sessions.close(deviceId)
    credentials.delete(deviceId)
    devices.delete(deviceId)
    tabs.forget([deviceId])
  })
  // Deleting a device also disconnects it and forgets its saved secret.
  handle('devices:deleteMany', (ids: unknown) => {
    if (!isIdList(ids)) throw new Error('Invalid device list')
    for (const id of ids) {
      sessions.close(id)
      credentials.delete(id)
    }
    devices.deleteMany(ids)
    tabs.forget(ids)
  })

  // Every change answers with the new state.
  const { tabs, layouts } = deps
  handle('tabs:get', () => tabs.state())
  handle('tabs:create', (name: unknown, ids: unknown) => {
    if (!isIdList(ids)) throw new Error('Invalid device list')
    tabs.create(name, ids)
    return tabs.state()
  })
  handle('tabs:rename', (id: unknown, name: unknown) => {
    tabs.rename(requireString(id, 'tab'), name)
    return tabs.state()
  })
  handle('tabs:close', (id: unknown) => {
    tabs.close(requireString(id, 'tab'))
    layouts.forgetTab(id as string)
    return tabs.state()
  })
  handle('tabs:move', (ids: unknown, tabId: unknown) => {
    if (!isIdList(ids)) throw new Error('Invalid device list')
    tabs.move(ids, requireString(tabId, 'tab'))
    return tabs.state()
  })

  // Terminal layouts, answering with the new state too.
  const tabExists = (id: unknown): id is string => tabs.state().tabs.some((t) => t.id === id)
  handle('layouts:get', () => layouts.state())
  handle('layouts:choose', (tabIds: unknown, choice: unknown) => {
    if (!isIdList(tabIds) || !tabIds.every(tabExists)) throw new Error('Tab not found')
    layouts.choose(tabIds, choice)
    return layouts.state()
  })
  handle('layouts:save', (name: unknown, root: unknown, tabId: unknown, id: unknown) => {
    if (tabId !== null && !tabExists(tabId)) throw new Error('Tab not found')
    layouts.save(name, root, tabId, id === undefined ? undefined : requireString(id, 'layout'))
    return layouts.state()
  })
  handle('layouts:delete', (id: unknown) => {
    layouts.delete(requireString(id, 'layout'))
    return layouts.state()
  })

  // The renderer only learns *whether* a secret is saved, never the secret.
  handle('credentials:status', () => ({ available: credentials.available(), saved: credentials.savedIds() }))
  handle('credentials:forget', (id: unknown) => credentials.delete(requireString(id, 'deviceId')))

  // Export: the user picks the file in a native dialog; the renderer only
  // supplies a suggested name and the text.
  handle('files:saveText', async (name: unknown, text: unknown) => {
    if (typeof name !== 'string' || typeof text !== 'string' || text.length > MAX_EXPORT_CHARS) {
      throw new Error('Invalid export')
    }
    const safeName = safeFileName(name) || 'bulkssh-output.txt'
    const result = await dialog.showSaveDialog(win, {
      title: 'Export output',
      defaultPath: safeName,
      filters: [
        { name: 'Text', extensions: ['txt', 'log'] },
        { name: 'All files', extensions: ['*'] }
      ]
    })
    if (result.canceled || !result.filePath) return null
    await writeFile(result.filePath, text, 'utf8')
    return result.filePath
  })
  handle('devices:pickKeyFile', async () => {
    const result = await dialog.showOpenDialog(win, {
      title: 'Choose private key',
      properties: ['openFile', 'showHiddenFiles']
    })
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })

  handle('session:connect', (req: unknown) => sessions.connect(parseConnect(req)))
  handle('session:close', (id: unknown) => sessions.close(requireString(id, 'deviceId')))
  handle('session:list', () => sessions.snapshot())
  handle('session:exec', (id: unknown, command: unknown) => {
    if (typeof command !== 'string' || command.trim() === '' || command.length > MAX_COMMAND_LENGTH) {
      throw new Error('Invalid command')
    }
    return sessions.exec(requireString(id, 'deviceId'), command, settings.get().broadcastTimeoutSec * 1000)
  })

  // High-frequency, fire-and-forget channels.
  ipcMain.on('session:write', (e, id: unknown, data: unknown) => {
    if (!fromWindow(e) || typeof id !== 'string' || typeof data !== 'string') return
    sessions.write(id, data)
  })
  ipcMain.on('session:writeMany', (e, ids: unknown, data: unknown) => {
    if (!fromWindow(e) || !isIdList(ids) || typeof data !== 'string') return
    sessions.writeMany(ids, data)
  })
  ipcMain.on('session:resize', (e, id: unknown, cols: unknown, rows: unknown) => {
    if (!fromWindow(e) || typeof id !== 'string' || !isDimension(cols) || !isDimension(rows)) return
    sessions.resize(id, cols, rows)
  })
}

const PROFILE_FILES = [{ name: 'BulkSSH profile', extensions: ['json'] }]

const safeFileName = (name: string): string => basename(name).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')

function parseConnect(req: unknown): ConnectRequest {
  if (typeof req !== 'object' || req === null) throw new Error('Invalid connect request')
  const r = req as Record<string, unknown>
  if (r.remember !== undefined && typeof r.remember !== 'boolean') throw new Error('Invalid remember flag')
  return {
    deviceId: requireString(r.deviceId, 'deviceId'),
    secrets: parseSecrets(r.secrets),
    remember: r.remember as boolean | undefined,
    cols: isDimension(r.cols) ? r.cols : 80,
    rows: isDimension(r.rows) ? r.rows : 24
  }
}

function parseSecrets(v: unknown): LoginSecrets | undefined {
  if (v === undefined) return undefined
  if (typeof v !== 'object' || v === null) throw new Error('Invalid secrets')
  const secrets: LoginSecrets = {}
  for (const kind of ['keyPassphrase', 'password', 'passphrase'] as const) {
    const secret = (v as Record<string, unknown>)[kind]
    if (secret === undefined) continue
    if (typeof secret !== 'string') throw new Error('Invalid secrets')
    secrets[kind] = secret
  }
  return secrets
}

const loginIdentity = (auth: DeviceAuth): string => (auth.type === 'key' ? `key:${auth.keyPath}` : 'password')

function requireString(v: unknown, name: string): string {
  if (typeof v !== 'string' || v === '') throw new Error(`Invalid ${name}`)
  return v
}

function isIdList(v: unknown): v is string[] {
  return Array.isArray(v) && v.length <= 1000 && v.every((id) => typeof id === 'string' && id !== '')
}

function isDimension(v: unknown): v is number {
  return Number.isInteger(v) && (v as number) > 0 && (v as number) <= 1000
}
