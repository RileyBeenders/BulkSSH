import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { CREATOR_BRAND, CREATOR_LAYOUT, creatorLook } from '@shared/creator'
import { dangerReasons, LineTracker } from '@shared/danger'
import {
  allExtras,
  extraSecrets,
  withExtras,
  type Device,
  type LoginSecrets,
  type ServerSecret
} from '@shared/device'
import { creatorShortcut } from '@shared/keys'
import { isTerminalReport, mirrorStatus, mirrorTargets } from '@shared/mirror'
import { arrange, choiceOf, NO_LAYOUTS, pageSizeOf, type LayoutChoice, type LayoutState } from '@shared/layout'
import { clampPage, pageCount, pageOf, pageSlice } from '@shared/paging'
import type { SessionStatusEvent } from '@shared/session'
import { DEFAULT_SETTINGS, type Settings } from '@shared/settings'
import type { ProfileState, SavedProfile, UiProfile } from '@shared/profile'
import { DEFAULT_TABS, MAIN_TAB_ID, tabOf, type Tab, type TabState } from '@shared/tabs'
import type { UpdateState } from '@shared/update'
import { displayVersion } from '@shared/version'
import type { ReleaseNotes } from '@shared/whatsNew'
import { bridge } from './bridge'
import { BrandMark } from './components/BrandMark'
import { ConfirmDanger, type DangerConfirmation } from './components/ConfirmDanger'
import { ConfirmDelete } from './components/ConfirmDelete'
import { CreatorTransition } from './components/CreatorTransition'
import { DeviceForm, type DeviceFormResult } from './components/DeviceForm'
import { DeviceList } from './components/DeviceList'
import { DeviceMenu, type MenuAction } from './components/DeviceMenu'
import { Icon } from './components/Icon'
import { InfoDialog } from './components/InfoDialog'
import { LayoutDialog } from './components/LayoutDialog'
import { Pager } from './components/Pager'
import { ProfileEditor } from './components/ProfileEditor'
import { ProfilesDialog } from './components/ProfilesDialog'
import { SecretPrompt } from './components/SecretPrompt'
import { SettingsDialog } from './components/SettingsDialog'
import { ConfirmCloseTab, TabName } from './components/TabDialogs'
import { Stage } from './components/Stage'
import { TabStrip } from './components/TabStrip'
import { Tile } from './components/Tile'
import { UpdatePrompt } from './components/UpdatePrompt'
import { WhatsNew } from './components/WhatsNew'
import { applyProfile, isDark, untilDarkIs, useDark } from './profileStyle'
import { loadCreatorFonts } from './creator/fonts'
import { usePageWheel } from './pageWheel'
import { EMPTY_VIEW, toggleMirror, withoutDevices, withoutTile, type TabView } from './tabView'
import {
  bufferText,
  disposeTerminal,
  focusTerminal,
  getTerminal,
  applyTerminalTheme,
  hasTerminal,
  isAppShortcut,
  setInputHandler
} from './terminals'

type Editing = { device: Device | null } | null
interface PromptEntry {
  key: number
  device: Device
  message?: string
  // Extras found out while signing in that the device's settings don't mention yet.
  wants?: ServerSecret[]
  // Queued by a bulk action (Connect to all, adding several devices): offer the
  // same password for the rest of the queue by default.
  bulk?: boolean
}

let promptKey = 0

export function App({ initialProfiles }: { initialProfiles: ProfileState }): React.JSX.Element {
  const [version, setVersion] = useState('')
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [profiles, setProfiles] = useState(initialProfiles)
  const [showProfiles, setShowProfiles] = useState(false)
  // The profile being edited, and its unsaved changes shown as a preview.
  const [customizing, setCustomizing] = useState<SavedProfile | null>(null)
  const [draft, setDraft] = useState<UiProfile | null>(null)
  // The hidden creator theme. Kept here only, so it never outlives the window.
  const [creatorOn, setCreatorOn] = useState(false)
  // The way in or out, while it plays.
  const [creatorMove, setCreatorMove] = useState<'on' | 'off' | null>(null)
  const darkBefore = useRef(false)
  const ownLook = profiles.profiles.find((p) => p.id === profiles.activeId) ?? profiles.profiles[0]
  const creator = useMemo(() => (creatorOn ? creatorLook(ownLook) : null), [creatorOn, ownLook])
  const look: UiProfile = draft ?? creator ?? ownLook
  // The list shown or hidden by hand, until the profile changes.
  const dark = useDark()
  const [listShown, setListShown] = useState<boolean | null>(null)
  const [devices, setDevices] = useState<Device[]>([])
  const [statuses, setStatuses] = useState<Record<string, SessionStatusEvent>>({})
  // Devices with a tile in the grid. Tiles stay after a disconnect until closed.
  const [openIds, setOpenIds] = useState<string[]>([])

  // Tabs. Each has its own view state, so they behave like separate windows.
  const [tabs, setTabs] = useState<TabState>(DEFAULT_TABS)
  const tabsRef = useRef(tabs)
  const applyTabs = (next: TabState): void => {
    tabsRef.current = next
    setTabs(next)
  }
  const [savedLayouts, setSavedLayouts] = useState<LayoutState>(NO_LAYOUTS)
  // The creator theme has layouts of its own, never saved.
  const [creatorLayouts, setCreatorLayouts] = useState<Record<string, LayoutChoice>>({})
  const layouts = creatorOn
    ? { ...savedLayouts, tabs: Object.fromEntries(tabs.tabs.map((t) => [t.id, creatorLayouts[t.id] ?? CREATOR_LAYOUT])) }
    : savedLayouts
  const [showLayouts, setShowLayouts] = useState(false)
  const [chosenTab, setChosenTab] = useState(MAIN_TAB_ID)
  const tabId = tabs.tabs.some((t) => t.id === chosenTab) ? chosenTab : MAIN_TAB_ID
  const [views, setViews] = useState<Record<string, TabView>>({})
  const viewOf = (id: string): TabView => views[id] ?? EMPTY_VIEW
  const changeView = (id: string, change: (view: TabView) => TabView): void =>
    setViews((all) => ({ ...all, [id]: change(all[id] ?? EMPTY_VIEW) }))
  // A setter for one field, in the current tab unless another is given.
  const setter =
    <K extends keyof TabView>(key: K) =>
    (value: TabView[K] | ((old: TabView[K]) => TabView[K]), tab = tabId): void =>
      changeView(tab, (v) => ({ ...v, [key]: typeof value === 'function' ? value(v[key]) : value }))
  const { page, activeId, revealId, checked, mirrorOn, focusId, selecting, selected } = viewOf(tabId)
  const setPage = setter('page')
  const setActiveId = setter('activeId')
  const setRevealId = setter('revealId')
  const setChecked = setter('checked')
  const setMirrorOn = setter('mirrorOn')
  const setFocusId = setter('focusId')
  const setMirrorBeforeFocus = setter('mirrorBeforeFocus')
  const setSelecting = setter('selecting')
  const setSelected = setter('selected')
  // Makes a device the active one in its own tab.
  const reveal = (deviceId: string): void =>
    changeView(tabOf(tabsRef.current, deviceId), (v) => ({ ...v, activeId: deviceId, revealId: deviceId }))
  const [menu, setMenu] = useState<{ device: Device; ids: string[]; x: number; y: number } | null>(null)
  // The name box: for a new tab (with devices to move into it) or an existing one.
  const [naming, setNaming] = useState<{ tab: Tab } | { moving: string[] } | null>(null)
  const [closingTab, setClosingTab] = useState<Tab | null>(null)

  const [editing, setEditing] = useState<Editing>(null)
  const [showSettings, setShowSettings] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  // Non-empty only on the first start after an update.
  const [whatsNew, setWhatsNew] = useState<ReleaseNotes[]>([])
  // The question at start about a newer version. `updating` keeps the box open
  // for progress and errors once Update Now was pressed in it.
  const [update, setUpdate] = useState<UpdateState>({ phase: 'idle' })
  const [updating, setUpdating] = useState(false)
  const [prompts, setPrompts] = useState<PromptEntry[]>([])
  const [confirmDelete, setConfirmDelete] = useState(false)
  // A risky command waiting for confirmation, and what to do if confirmed.
  const [confirmation, setConfirmation] = useState<(DangerConfirmation & { run: () => void }) | null>(null)
  // Saved-password state; the secrets themselves stay in the main process.
  const [savedSecrets, setSavedSecrets] = useState<ReadonlySet<string>>(new Set())
  const [canRemember, setCanRemember] = useState(false)
  // One command-line tracker per device, to check lines typed while mirroring.
  const trackers = useRef(new Map<string, LineTracker>())

  const devicesRef = useRef(devices)
  devicesRef.current = devices

  useEffect(() => {
    if (!bridge) return
    void bridge.getVersion().then(setVersion)
    void bridge.whatsNew.get().then(setWhatsNew)
    void bridge.settings.get().then(setSettings)
    void bridge.devices.list().then(setDevices)
    void bridge.tabs.get().then(applyTabs)
    void bridge.layouts.get().then(setSavedLayouts)
    void refreshCredentials()
    // After a reload (e.g. the page crashed) sessions may still be live in the
    // main process: show them again.
    void bridge.session.list().then((live) => {
      if (live.length === 0) return
      setStatuses((s) => ({ ...s, ...Object.fromEntries(live.map((e) => [e.deviceId, e])) }))
      setOpenIds((ids) => [...new Set([...ids, ...live.map((e) => e.deviceId)])])
    })
    return bridge.session.onStatus((event) => {
      setStatuses((s) => ({ ...s, [event.deviceId]: event }))
      writeStatusLine(devicesRef.current.find((d) => d.id === event.deviceId), event)
    })
  }, [])

  useEffect(() => {
    if (!bridge) return
    const unsubscribe = bridge.update.onChange(setUpdate)
    void bridge.update.state().then(setUpdate)
    return unsubscribe
  }, [])

  useEffect(() => {
    if (!bridge) return
    void bridge.terminalTheme.get().then(applyTerminalTheme)
    return bridge.terminalTheme.onChange(applyTerminalTheme)
  }, [])

  useLayoutEffect(() => applyProfile(look, look === creator), [look])
  useEffect(() => setListShown(null), [look.layout.sidebar])
  // Light or dark for a look that isn't saved; null goes back to the profile's.
  const unsavedAppearance = (draft ?? creator)?.appearance ?? null
  useEffect(() => void bridge?.profiles.previewAppearance(unsavedAppearance), [unsavedAppearance])
  const showList = listShown ?? look.layout.sidebar !== 'hidden'

  // Grid paging. Open tiles are ordered by device number, not by open order.
  // Each tab can have its own layout and number of terminals per page.
  const layoutChoice = choiceOf(layouts, tabId)
  const usualPageSize = look.layout.pageSize ?? settings.pageSize
  const pageSize = pageSizeOf(layouts, layoutChoice, usualPageSize)
  const openSet = new Set(openIds)
  const devicesIn = (tab: string): Device[] => devices.filter((d) => tabOf(tabs, d.id) === tab)
  const tabDevices = devicesIn(tabId)
  const openDevices = tabDevices.filter((d) => openSet.has(d.id))
  const pages = pageCount(openDevices.length, pageSize)
  const currentPage = clampPage(page, openDevices.length, pageSize)
  const pageLists = Array.from({ length: pages }, (_, i) => pageSlice(openDevices, i, pageSize))
  // Devices are numbered within their tab.
  const numberOf = (id: string): number => devicesIn(tabOf(tabs, id)).findIndex((d) => d.id === id) + 1
  const statusOf = (id: string) => statuses[id]?.status
  const isLive = (id: string): boolean => {
    const s = statusOf(id)
    return s === 'connecting' || s === 'connected' || s === 'reconnecting'
  }
  const isConnected = (id: string): boolean => statusOf(id) === 'connected'
  const otherModalOpen =
    editing !== null ||
    showSettings ||
    showInfo ||
    showProfiles ||
    showLayouts ||
    customizing !== null ||
    prompts.length > 0 ||
    confirmation !== null ||
    confirmDelete ||
    naming !== null ||
    closingTab !== null ||
    menu !== null ||
    whatsNew.length > 0
  // Waits for any other box to close instead of covering it.
  const showUpdatePrompt = !otherModalOpen && (updating || (update.phase === 'ready' && update.ask))
  const modalOpen = otherModalOpen || showUpdatePrompt

  useEffect(() => {
    if (!revealId) return
    const index = openDevices.findIndex((d) => d.id === revealId)
    if (index >= 0) setPage(pageOf(index, pageSize))
    setRevealId(null)
  }, [revealId, openDevices, pageSize])

  const focusDevice = focusId && openSet.has(focusId) ? (devices.find((d) => d.id === focusId) ?? null) : null

  useEffect(() => {
    if (!activeId || modalOpen) return
    const frame = requestAnimationFrame(() => focusTerminal(activeId))
    return () => cancelAnimationFrame(frame)
  }, [tabId, activeId, currentPage, modalOpen, focusDevice])

  const goToPage = (target: number): void => {
    const next = clampPage(target, openDevices.length, pageSize)
    setPage(next)
    setActiveId(pageSlice(openDevices, next, pageSize)[0]?.id ?? null)
  }

  // Entering focus view turns mirroring off so typing reaches only the focused
  // device. Leaving restores the previous setting, unless mirroring was
  // switched on again while in focus view.
  const enterFocus = (deviceId: string): void => {
    if (!focusDevice) {
      setMirrorBeforeFocus(mirrorOn)
      setMirrorOn(false)
    }
    setFocusId(deviceId)
    setActiveId(deviceId)
  }
  const exitFocus = (): void => {
    if (!focusDevice) return
    if (!mirrorOn) setMirrorOn(viewOf(tabId).mirrorBeforeFocus)
    setFocusId(null)
    setActiveId(focusDevice.id)
    setRevealId(focusDevice.id)
  }
  // In focus view, step to the previous/next open device.
  const stepFocus = (delta: number): void => {
    if (!focusDevice || openDevices.length === 0) return
    const index = openDevices.findIndex((d) => d.id === focusDevice.id)
    const next = openDevices[(index + delta + openDevices.length) % openDevices.length]
    setFocusId(next.id)
    setActiveId(next.id)
  }

  // The wheel over the terminals: the next page, or device in focus view.
  const terminalsRef = usePageWheel((delta) => {
    if (focusDevice ? openDevices.length < 2 : pages < 2) return false
    if (focusDevice) stepFocus(delta)
    else if (clampPage(currentPage + delta, openDevices.length, pageSize) !== currentPage) goToPage(currentPage + delta)
    return true
  })

  const stepTab = (delta: number): void => {
    const index = tabs.tabs.findIndex((t) => t.id === tabId)
    setChosenTab(tabs.tabs[(index + delta + tabs.tabs.length) % tabs.tabs.length].id)
  }

  // Another layout puts terminals on other pages: show the one with the terminal in use.
  const stayWithActive = (): void => {
    if (activeId && openSet.has(activeId)) setRevealId(activeId)
  }

  // Puts the creator theme on or off the page, and waits until it shows.
  const switchCreator = async (on: boolean): Promise<void> => {
    if (on) darkBefore.current = isDark()
    flushSync(() => {
      setCreatorOn(on)
      stayWithActive()
    })
    // The main process decides light or dark, a moment later.
    if (bridge) await untilDarkIs(on || darkBefore.current)
  }
  const endCreator = (): void => {
    setCreatorMove(null)
    if (creatorOn) stayWithActive()
    setCreatorOn(false)
  }
  const creatorKey = (want: 'on' | 'off'): void => {
    if (want === 'on') void loadCreatorFonts()
    if (creatorMove && want !== creatorMove) {
      // The other key while it plays: straight there.
      setCreatorMove(null)
      void switchCreator(want === 'on')
    } else if (!creatorMove && (want === 'on') !== creatorOn) setCreatorMove(want)
  }

  const handleShortcut = (e: KeyboardEvent): void => {
    const creatorWant = creatorShortcut(e)
    if (creatorWant) {
      if (!e.repeat) creatorKey(creatorWant)
    } else if (e.key === 'Tab') stepTab(e.shiftKey ? -1 : 1)
    else if (e.code === 'KeyA' || e.code === 'KeyE') {
      // Held down, it must not run again and again.
      if (e.repeat || selecting || !bridge) return
      if (e.code === 'KeyA') connectAll()
      else disconnectAll()
    } else if (e.code === 'KeyM') {
      if (!e.repeat) switchMirror()
    } else if (e.code === 'KeyF') {
      if (focusDevice) exitFocus()
      else if (activeId && openSet.has(activeId)) enterFocus(activeId)
    } else {
      const delta = e.key === 'PageDown' ? 1 : -1
      if (focusDevice) stepFocus(delta)
      else goToPage(currentPage + delta)
    }
  }
  const shortcutRef = useRef(handleShortcut)
  shortcutRef.current = handleShortcut
  const modalOpenRef = useRef(modalOpen)
  modalOpenRef.current = modalOpen

  // Mirror routing. Typed input always goes to the tile it was typed in (the
  // driver); with mirroring on it also goes to every other checked, connected
  // device in the same tab. Terminal replies (cursor reports, mouse events…)
  // are never mirrored.
  const mirrorTargetsOf = (deviceId: string): string[] => {
    const tab = tabOf(tabs, deviceId)
    const view = viewOf(tab)
    if (!view.mirrorOn) return []
    return mirrorTargets(deviceId, view.checked, (id) => isConnected(id) && tabOf(tabs, id) === tab)
  }
  const mirrorState = useRef({ mirrorTargetsOf, numberOf })
  mirrorState.current = { mirrorTargetsOf, numberOf }
  useEffect(() => {
    setInputHandler((deviceId, data) => {
      if (!bridge) return
      const m = mirrorState.current
      if (isTerminalReport(data)) return bridge.session.write(deviceId, data)

      let tracker = trackers.current.get(deviceId)
      if (!tracker) trackers.current.set(deviceId, (tracker = new LineTracker()))
      const targets = m.mirrorTargetsOf(deviceId)
      const send = (): void => {
        tracker.commit(data)
        if (targets.length > 0) bridge?.session.writeMany([deviceId, ...targets], data)
        else bridge?.session.write(deviceId, data)
      }
      if (targets.length === 0) return send()

      // Mirrored: hold an Enter that would run a risky line on several devices.
      const risky = tracker.preview(data).map((l) => ({ ...l, reasons: dangerReasons(l.line) })).filter((l) => l.reasons.length > 0)
      if (risky.length === 0) return send()
      const all = devicesRef.current
      setConfirmation({
        command: risky.map((l) => l.line).join('\n'),
        reasons: [...new Set(risky.flatMap((l) => l.reasons))],
        uncertain: risky.some((l) => !l.known),
        targets: [deviceId, ...targets].map((id) => ({
          number: m.numberOf(id),
          name: all.find((d) => d.id === id)?.name ?? id
        })),
        run: send
      })
    })
  }, [])

  const refreshCredentials = async (): Promise<void> => {
    if (!bridge) return
    const status = await bridge.credentials.status()
    setCanRemember(status.available)
    setSavedSecrets(new Set(status.saved))
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!isAppShortcut(e) || modalOpenRef.current) return
      e.preventDefault()
      shortcutRef.current(e)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const enqueuePrompt = useCallback((device: Device, message?: string, bulk = false, wants?: ServerSecret[]) => {
    setPrompts((q) =>
      q.some((p) => p.device.id === device.id) ? q : [...q, { key: ++promptKey, device, message, bulk, wants }]
    )
  }, [])

  // A login that took an extra password or passphrase: note that on the device,
  // so the next prompt asks for everything at once.
  const rememberExtras = async (deviceId: string, used: LoginSecrets): Promise<void> => {
    const device = devicesRef.current.find((d) => d.id === deviceId)
    if (!bridge || !device) return
    const extras = allExtras(device.auth, givenExtras(used))
    if (extras.length === extraSecrets(device.auth).length) return
    const saved = await bridge.devices.save({ ...device, auth: withExtras(device.auth, extras) })
    setDevices((ds) => ds.map((d) => (d.id === saved.id ? saved : d)))
  }

  const connect = useCallback(
    async (device: Device, secrets?: LoginSecrets, show = true, remember?: boolean) => {
      if (!bridge) return
      setOpenIds((ids) => (ids.includes(device.id) ? ids : [...ids, device.id]))
      if (show) reveal(device.id)
      const term = getTerminal(device.id)
      const result = await bridge.session.connect({ deviceId: device.id, secrets, remember, cols: term.cols, rows: term.rows })
      if (remember !== undefined || !result.ok) void refreshCredentials()
      if (result.ok) {
        // The tile was usually fitted while connecting; send the final size.
        bridge.session.resize(device.id, term.cols, term.rows)
        if (secrets) await rememberExtras(device.id, secrets)
      } else if (result.needsSecret) {
        // Keep asking for what was needed so far, plus what the server asked for now.
        const wants = allExtras(device.auth, [...givenExtras(secrets), ...(result.wants ? [result.wants] : [])])
        enqueuePrompt(device, secrets || result.wants ? result.message : undefined, false, wants)
      }
    },
    [enqueuePrompt]
  )

  // Devices that need more than a key are prompted for, unless it is saved.
  // (Whether a key has a passphrase only shows when connecting.)
  const needsPrompt = (device: Device): boolean =>
    (device.auth.type === 'password' || extraSecrets(device.auth).length > 0) && !savedSecrets.has(device.id)

  const onConnect = (device: Device): void => {
    if (needsPrompt(device)) enqueuePrompt(device)
    else void connect(device)
  }

  // Connects several devices: key-based and saved-password ones straight
  // away, the rest through one queue of password prompts.
  const connectMany = (list: Device[]): void => {
    const targets = list.filter((d) => !isLive(d.id))
    if (targets.length === 0) return
    for (const d of targets) {
      if (needsPrompt(d)) enqueuePrompt(d, undefined, targets.length > 1)
      else void connect(d, undefined, false)
    }
    reveal(targets[0].id)
  }

  const connectAll = (): void => connectMany(tabDevices)

  const disconnectAll = (): void => {
    for (const d of tabDevices) if (isLive(d.id)) void bridge?.session.close(d.id)
  }

  const closeTile = (device: Device): void => {
    if (isLive(device.id)) void bridge?.session.close(device.id)
    setOpenIds((ids) => ids.filter((id) => id !== device.id))
    disposeTerminal(device.id)
    changeView(tabOf(tabsRef.current, device.id), (v) => withoutTile(v, device.id))
  }

  const toggleChecked = (device: Device): void => {
    setChecked((set) => {
      const next = new Set(set)
      if (next.has(device.id)) next.delete(device.id)
      else next.add(device.id)
      return next
    })
  }
  const switchMirror = (): void => changeView(tabId, (v) => toggleMirror(v, tabDevices.map((d) => d.id)))
  const checkAll = (): void => setChecked(new Set(tabDevices.map((d) => d.id)))
  const checkNone = (): void => setChecked(new Set())
  const checkInvert = (): void => setChecked((set) => new Set(tabDevices.filter((d) => !set.has(d.id)).map((d) => d.id)))

  const driver = openDevices.find((d) => d.id === activeId) ?? null
  const liveMirrorTargets = driver ? mirrorTargetsOf(driver.id) : []
  const mirrorRole = (id: string): 'driver' | 'target' | null => {
    if (liveMirrorTargets.length === 0) return null
    if (id === driver?.id) return 'driver'
    return liveMirrorTargets.includes(id) ? 'target' : null
  }

  const onSelect = (device: Device): void => {
    setActiveId(device.id)
    if (openSet.has(device.id)) setRevealId(device.id)
  }

  const onDelete = async (device: Device): Promise<void> => {
    if (!bridge || !window.confirm(`Delete "${device.name}"? This cannot be undone.`)) return
    await bridge.devices.remove(device.id)
    forgetDevices([device])
  }

  // Deletes the devices selected in "Edit list" mode (after confirmation).
  const deleteSelected = async (): Promise<void> => {
    if (!bridge) return
    const doomed = devices.filter((d) => selected.has(d.id))
    setConfirmDelete(false)
    await bridge.devices.removeMany(doomed.map((d) => d.id))
    forgetDevices(doomed)
    setSelected(new Set())
    if (doomed.length === tabDevices.length) setSelecting(false)
  }

  // Drops deleted devices from every piece of UI state. (The main process
  // has already disconnected them and forgotten their saved secrets.)
  const forgetDevices = (gone: Device[]): void => {
    const ids = new Set(gone.map((d) => d.id))
    for (const d of gone) {
      closeTile(d)
      trackers.current.delete(d.id)
    }
    const keep = (id: string): boolean => !ids.has(id)
    setPrompts((q) => q.filter((p) => keep(p.device.id)))
    setViews((all) => Object.fromEntries(Object.entries(all).map(([tab, v]) => [tab, withoutDevices(v, ids)])))
    setDevices((ds) => ds.filter((d) => keep(d.id)))
    void refreshCredentials()
  }

  const toggleSelected = (device: Device): void => {
    setSelected((set) => {
      const next = new Set(set)
      if (next.has(device.id)) next.delete(device.id)
      else next.add(device.id)
      return next
    })
  }

  // Moves devices to another tab, still connected. Their send-to ticks stay
  // behind, so a moved device never joins mirroring there by surprise.
  const leaveTab = (ids: readonly string[]): void => {
    const gone = new Set(ids)
    setViews((all) => Object.fromEntries(Object.entries(all).map(([tab, v]) => [tab, withoutDevices(v, gone)])))
  }
  const moveTo = async (ids: string[], tab: string): Promise<void> => {
    if (!bridge) return
    const next = await bridge.tabs.move(ids, tab)
    leaveTab(ids)
    applyTabs(next)
  }
  const submitTabName = async (name: string): Promise<void> => {
    if (!bridge || !naming) return
    if ('tab' in naming) applyTabs(await bridge.tabs.rename(naming.tab.id, name))
    else {
      const next = await bridge.tabs.create(name, naming.moving)
      leaveTab(naming.moving)
      applyTabs(next)
      // An empty tab is opened to be filled; moving devices keeps you here.
      if (naming.moving.length === 0) setChosenTab(next.tabs[next.tabs.length - 1].id)
    }
    setNaming(null)
  }
  const closeTab = async (tab: Tab): Promise<void> => {
    if (!bridge) return
    const ids = devicesIn(tab.id).map((d) => d.id)
    const next = await bridge.tabs.close(tab.id)
    leaveTab(ids)
    applyTabs(next)
    setViews(({ [tab.id]: _closed, ...rest }) => rest)
    setClosingTab(null)
  }
  const requestCloseTab = (tab: Tab): void => {
    if (devicesIn(tab.id).length > 0) setClosingTab(tab)
    else void closeTab(tab)
  }
  const openMenu = (device: Device, x: number, y: number): void =>
    setMenu({ device, x, y, ids: selecting && selected.has(device.id) ? [...selected] : [device.id] })

  const stopSelecting = (): void => {
    setSelecting(false)
    setSelected(new Set())
  }

  const onSaved = async ({ devices: saved, connect: connectNow }: DeviceFormResult): Promise<void> => {
    // New devices belong to the tab they were added in.
    const added = saved.filter((s) => !devices.some((d) => d.id === s.id)).map((d) => d.id)
    if (bridge && added.length > 0 && tabId !== MAIN_TAB_ID) applyTabs(await bridge.tabs.move(added, tabId))
    setDevices((ds) => {
      const next = ds.map((d) => saved.find((s) => s.id === d.id) ?? d)
      return [...next, ...saved.filter((s) => !ds.some((d) => d.id === s.id))]
    })
    setEditing(null)
    if (saved.length > 0) {
      // Devices that were saved before may be in another tab: go there.
      const homes = saved.map((d) => tabOf(tabsRef.current, d.id))
      if (!homes.includes(tabId)) setChosenTab(homes[0])
      setActiveId(saved[0].id, homes[0])
    }
    if (connectNow) connectMany(saved)
    // Changing how a device signs in forgets what was saved for it.
    void refreshCredentials()
  }

  // Sign-in prompts are handled one at a time, in the order requested.
  const prompt = prompts[0]
  const sameLoginPrompts = prompt ? prompts.slice(1).filter((p) => loginShape(p) === loginShape(prompt)) : []

  const submitPrompt = (secrets: LoginSecrets, useForOthers: boolean, remember: boolean): void => {
    const reuse = useForOthers ? sameLoginPrompts : []
    setPrompts((q) => q.filter((p) => p !== prompt && !reuse.includes(p)))
    void connect(prompt.device, secrets, true, remember)
    for (const p of reuse) void connect(p.device, secrets, false, remember)
  }

  const liveCount = devices.filter((d) => isLive(d.id)).length
  const liveIn = (tab: string): number => devicesIn(tab).filter((d) => isLive(d.id)).length
  const tabLive = liveIn(tabId)

  const exportTerminal = async (d: Device): Promise<void> => {
    if (!bridge || !hasTerminal(d.id)) return
    await bridge.files.saveText(`${fileSafe(d.name)}-${timestamp()}.txt`, bufferText(d.id))
  }

  const renderTile = (d: Device, focused: boolean): React.JSX.Element => (
    <Tile
      key={d.id}
      device={d}
      number={numberOf(d.id)}
      status={statusOf(d.id)}
      active={d.id === activeId}
      focused={focused}
      mirror={mirrorRole(d.id)}
      onActivate={() => setActiveId(d.id)}
      onToggleFocus={() => (focused ? exitFocus() : enterFocus(d.id))}
      onConnect={() => onConnect(d)}
      onDisconnect={() => void bridge?.session.close(d.id)}
      onClose={() => closeTile(d)}
      onExport={() => void exportTerminal(d)}
    />
  )

  const deviceActions = (d: Device): MenuAction[] => [
    isLive(d.id)
      ? { label: 'Disconnect', run: () => void bridge?.session.close(d.id) }
      : { label: 'Connect', run: () => onConnect(d) },
    { label: 'Edit', run: () => setEditing({ device: d }) },
    { label: 'Delete', run: () => void onDelete(d), danger: true }
  ]

  // Devices that also get what is typed in the active terminal.
  const mirrorCount = driver ? liveMirrorTargets.length : mirrorTargets('', checked, isConnected).length
  const othersTicked = [...checked].filter((id) => id !== driver?.id).length
  const mirrorNote = mirrorStatus(driver?.name ?? null, mirrorCount, othersTicked)
  const mirrorButton = (
    <button
      // On, but with nobody listening, it must not look as if it works.
      className={`mirror-toggle${mirrorOn ? (mirrorCount > 0 ? ' on' : ' on waiting') : ''}`}
      aria-pressed={mirrorOn}
      onClick={switchMirror}
      title={mirrorOn ? `${mirrorNote} (Ctrl+Shift+M turns it off)` : 'Type into every ticked device at once, or into all of them if none is ticked (Ctrl+Shift+M)'}
    >
      <Icon name="mirror" /> Mirror
    </button>
  )

  // One button for the whole tab. While only some devices are connected, a small
  // one next to it still disconnects those: a device that is down must not take
  // that away.
  const allConnected = tabDevices.length > 0 && tabDevices.every((d) => isConnected(d.id))
  const connectButtons = allConnected ? (
    <button className="connect-all" onClick={disconnectAll} disabled={selecting} title="Disconnect every device in this tab (Ctrl+Shift+E)">
      <Icon name="stop" /> Disconnect from all
    </button>
  ) : (
    <>
      <button
        className="connect-all"
        onClick={connectAll}
        disabled={!bridge || selecting || tabLive === tabDevices.length}
        title="Connect every device in this tab (Ctrl+Shift+A)"
      >
        <Icon name="play" /> Connect to all
      </button>
      {tabLive > 0 && (
        <button
          className="disconnect-some"
          onClick={disconnectAll}
          disabled={selecting}
          title={`Disconnect the ${tabLive} connected (Ctrl+Shift+E)`}
          aria-label="Disconnect from all"
        >
          <Icon name="stop" />
        </button>
      )}
    </>
  )

  const listToggle = (
    <button
      className="list-toggle"
      onClick={() => setListShown(!showList)}
      aria-pressed={showList}
      title={showList ? 'Hide the device list' : 'Show the device list'}
      aria-label="Device list"
    >
      <Icon name="sidebar" />
    </button>
  )

  return (
    <div className="shell" data-list={showList ? (look.layout.sidebar === 'right' ? 'right' : 'left') : 'hidden'}>
      <TabStrip
        tabs={tabs.tabs}
        activeId={tabId}
        liveCount={liveIn}
        onSelect={setChosenTab}
        onNew={() => setNaming({ moving: [] })}
        onRename={(tab) => setNaming({ tab })}
        onClose={requestCloseTab}
        dark={dark}
        // The creator theme is always dark, and must not change a setting.
        onToggleDark={bridge && !creatorOn && !creatorMove ? () => void bridge?.profiles.toggleMode().then(setProfiles) : undefined}
        onProfiles={() => setShowProfiles(true)}
        onSettings={() => setShowSettings(true)}
        onInfo={() => setShowInfo(true)}
      />
      <div className="sub-nav">
        {listToggle}
        <h2>{tabs.tabs.find((t) => t.id === tabId)?.name}</h2>
        {focusDevice ? (
          <>
            <button onClick={exitFocus} title="Back to the grid (Ctrl+Shift+F)">
              <Icon name="left" /> Grid
            </button>
            <span className="muted where" title="Ctrl+PageUp/PageDown for the previous/next one">
              {openDevices.findIndex((d) => d.id === focusDevice.id) + 1} of {openDevices.length} open
            </span>
          </>
        ) : (
          <>
            <Pager page={currentPage} pages={pages} onPage={goToPage} />
            <button className="layout-button" onClick={() => setShowLayouts(true)} title="How terminals share the screen" aria-label="Layout">
              <Icon name="layout" /> <span>Layout</span>
            </button>
          </>
        )}
        <span className="grow" />
        {/* Never out of sight while keystrokes go to several devices. */}
        {mirrorOn && !showList && mirrorButton}
        {look !== creator && (
          <span className="muted counts">
            {focusDevice
              ? `${tabLive} connected`
              : `${tabLive} connected · ${openDevices.length} open · ${pageSize} per page`}
          </span>
        )}
        {!showList && connectButtons}
        <button className="primary" onClick={() => setEditing({ device: null })} disabled={!bridge || selecting}>
          <Icon name="plus" /> Add
        </button>
      </div>
      <aside className="devices" hidden={!showList}>
        {selecting ? (
          <>
            <div className="devices-header">
              <h2>Edit list</h2>
            </div>
            <div className="send-to-actions">
              <span className="muted">{selected.size} selected</span>
              <button className="link" onClick={() => setSelected(new Set(tabDevices.map((d) => d.id)))} disabled={tabDevices.length === 0}>
                All
              </button>
              <button className="link" onClick={() => setSelected(new Set())} disabled={selected.size === 0}>
                None
              </button>
              <button
                className="link"
                onClick={() => setSelected((set) => new Set(tabDevices.filter((d) => !set.has(d.id)).map((d) => d.id)))}
                disabled={tabDevices.length === 0}
              >
                Invert
              </button>
            </div>
          </>
        ) : (
          <div className="send-to-actions">
            <span className="muted">Send to {checked.size}</span>
            <button className="link" onClick={checkAll} disabled={tabDevices.length === 0}>
              All
            </button>
            <button className="link" onClick={checkNone} disabled={checked.size === 0}>
              None
            </button>
            <button className="link" onClick={checkInvert} disabled={tabDevices.length === 0}>
              Invert
            </button>
          </div>
        )}
        <DeviceList
          devices={tabDevices}
          activeId={activeId}
          openIds={openSet}
          checked={checked}
          onToggleChecked={toggleChecked}
          savedSecrets={savedSecrets}
          selecting={selecting}
          selected={selected}
          onToggleSelected={toggleSelected}
          statusOf={statusOf}
          onSelect={onSelect}
          onConnect={onConnect}
          onDisconnect={(d) => void bridge?.session.close(d.id)}
          onEdit={(d) => setEditing({ device: d })}
          onDelete={(d) => void onDelete(d)}
          onMenu={openMenu}
        />
        <div className="mirror-row">
          <div className="connect-row">{connectButtons}</div>
          {mirrorButton}
          {mirrorOn && (
            <p className={mirrorCount > 0 ? 'live' : 'waiting'} role="status">
              {mirrorNote}
              {othersTicked === 0 && tabDevices.length > 1 && <button onClick={checkAll}>Tick all</button>}
            </p>
          )}
        </div>
        <footer className="sidebar-footer">
          {selecting ? (
            <>
              <button
                className="danger-button grow"
                onClick={() => setConfirmDelete(true)}
                disabled={selected.size === 0}
              >
                Delete {selected.size > 0 ? selected.size : ''}
              </button>
              <button
                className="grow"
                disabled={selected.size === 0}
                aria-haspopup="menu"
                onClick={(e) => {
                  const first = tabDevices.find((d) => selected.has(d.id))
                  const box = e.currentTarget.getBoundingClientRect()
                  if (first) openMenu(first, box.left, box.top)
                }}
              >
                Move {selected.size > 0 ? selected.size : ''}
              </button>
              <button className="primary" onClick={stopSelecting}>
                Done
              </button>
            </>
          ) : (
            <>
              {look === creator ? (
                <span className="brand grow">
                  <BrandMark name={CREATOR_BRAND} />
                  <span className="version">{displayVersion(version)}</span>
                </span>
              ) : (
                <span className="muted grow">
                  {bridge ? `BulkSSH ${displayVersion(version)}` : 'Browser preview: SSH is only available in the BulkSSH app'}
                </span>
              )}
              <button
                onClick={() => setSelecting(true)}
                disabled={tabDevices.length === 0}
                title="Select several devices to move or delete them at once"
              >
                Edit list
              </button>
            </>
          )}
        </footer>
      </aside>

      <main className="workspace">
        {focusDevice || openDevices.length > 0 ? (
          <div className="terminals" ref={terminalsRef}>
            {focusDevice ? (
              <div className="focus-view">{renderTile(focusDevice, true)}</div>
            ) : (
              <Stage
                key={tabId}
                pages={pageLists}
                page={currentPage}
                onPage={goToPage}
                onStay={() => activeId && focusTerminal(activeId)}
                arrange={(count, box) => arrange(layouts, layoutChoice, count, box, look.terminal.fontSize)}
                renderTile={(d) => renderTile(d, false)}
              />
            )}
          </div>
        ) : (
          <div className="empty">
            <Icon name="terminal" />
            {tabDevices.length > 0 ? (
              <>
                <h3>Nothing open yet</h3>
                <p>Connect a device to open it here.</p>
                <button className="primary" onClick={connectAll} disabled={!bridge || selecting}>
                  Connect to all
                </button>
              </>
            ) : (
              <>
                <h3>{devices.length === 0 ? 'Add your first device' : 'This tab is empty'}</h3>
                <p>
                  {devices.length === 0
                    ? 'Type one address, or many at once.'
                    : 'Add a device here, or right-click one in another tab and choose Move to.'}
                </p>
                <button className="primary" onClick={() => setEditing({ device: null })} disabled={!bridge || selecting}>
                  Add devices
                </button>
              </>
            )}
          </div>
        )}
      </main>

      {editing && (
        <DeviceForm
          device={editing.device}
          existing={devices}
          hasSavedSecret={!!editing.device && savedSecrets.has(editing.device.id)}
          onForgetSecret={async (id) => {
            await bridge?.credentials.forget(id)
            await refreshCredentials()
          }}
          onSaved={(r) => void onSaved(r)}
          onClose={() => setEditing(null)}
        />
      )}
      {menu && (
        <DeviceMenu
          x={menu.x}
          y={menu.y}
          tabs={tabs.tabs}
          currentTab={tabId}
          actions={menu.ids.length > 1 || selecting ? [] : deviceActions(menu.device)}
          onMove={(tab) => void moveTo(menu.ids, tab)}
          onNewTab={() => setNaming({ moving: menu.ids })}
          onClose={() => setMenu(null)}
        />
      )}
      {naming && (
        <TabName
          title={'tab' in naming ? 'Rename tab' : 'New tab'}
          initial={'tab' in naming ? naming.tab.name : ''}
          note={'moving' in naming ? movingNote(naming.moving.map((id) => devices.find((d) => d.id === id)?.name ?? id)) : undefined}
          submitLabel={'tab' in naming ? 'Rename' : 'Create tab'}
          onSubmit={submitTabName}
          onClose={() => setNaming(null)}
        />
      )}
      {closingTab && (
        <ConfirmCloseTab
          name={closingTab.name}
          mainName={tabs.tabs[0].name}
          deviceCount={devicesIn(closingTab.id).length}
          onConfirm={() => void closeTab(closingTab)}
          onClose={() => setClosingTab(null)}
        />
      )}
      {confirmDelete && (
        <ConfirmDelete
          devices={devices
            .filter((d) => selected.has(d.id))
            .map((d) => ({ device: d, number: numberOf(d.id), live: isLive(d.id), savedSecret: savedSecrets.has(d.id) }))}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => void deleteSelected()}
        />
      )}
      {confirmation && (
        <ConfirmDanger
          confirmation={confirmation}
          onCancel={() => setConfirmation(null)}
          onConfirm={() => {
            setConfirmation(null)
            confirmation.run()
          }}
        />
      )}
      {showSettings && (
        <SettingsDialog
          settings={settings}
          version={version}
          liveCount={liveCount}
          profilePageSize={look.layout.pageSize}
          onClose={() => setShowSettings(false)}
          onChanged={setSettings}
          onSaved={(s) => {
            setSettings(s)
            setShowSettings(false)
            if (activeId && openSet.has(activeId)) setRevealId(activeId)
          }}
        />
      )}
      {showInfo && <InfoDialog interaction={look.interaction} onClose={() => setShowInfo(false)} />}
      {showLayouts && (
        <LayoutDialog
          state={layouts}
          tab={tabs.tabs.find((t) => t.id === tabId) ?? tabs.tabs[0]}
          allTabs={tabs.tabs.map((t) => t.id)}
          usualCount={usualPageSize}
          onChange={(next) => {
            setSavedLayouts(next)
            stayWithActive()
          }}
          onChoose={
            creatorOn
              ? (ids, choice) => {
                  setCreatorLayouts((all) => ({ ...all, ...Object.fromEntries(ids.map((id) => [id, choice])) }))
                  stayWithActive()
                }
              : undefined
          }
          onClose={() => setShowLayouts(false)}
        />
      )}
      {showProfiles && (
        <ProfilesDialog
          state={profiles}
          onChange={(next) => {
            // Choosing a profile means wanting to see it.
            endCreator()
            setProfiles(next)
          }}
          onCustomize={(p) => {
            endCreator()
            setShowProfiles(false)
            // Starts from what is on screen, also when that was set with the button.
            setCustomizing({ ...p, appearance: profiles.mode ?? p.appearance })
          }}
          onClose={() => setShowProfiles(false)}
        />
      )}
      {customizing && (
        <ProfileEditor
          profile={customizing}
          settingsPageSize={settings.pageSize}
          onPreview={setDraft}
          onSaved={setProfiles}
          onClose={() => {
            setDraft(null)
            setCustomizing(null)
          }}
        />
      )}
      {showUpdatePrompt && (
        <UpdatePrompt
          state={update}
          liveCount={liveCount}
          onUpdate={(v) => {
            // The portable version only opens a web page: nothing to follow.
            if (update.phase === 'ready' && !update.manual) setUpdating(true)
            void bridge?.update.install(v)
          }}
          onClose={() => setUpdating(false)}
        />
      )}
      {whatsNew.length > 0 && (
        <WhatsNew
          notes={whatsNew}
          onClose={() => {
            setWhatsNew([])
            void bridge?.whatsNew.dismiss()
          }}
        />
      )}
      {prompt && (
        <SecretPrompt
          key={prompt.key}
          device={prompt.device}
          message={prompt.message}
          wants={prompt.wants}
          othersWaiting={sameLoginPrompts.length}
          defaultUseForOthers={!!prompt.bulk}
          onClose={() => setPrompts((q) => q.filter((p) => p !== prompt))}
          onSubmit={submitPrompt}
          canRemember={canRemember}
        />
      )}
      {creatorMove && (
        <CreatorTransition
          key={creatorMove}
          direction={creatorMove}
          onSwitch={() => switchCreator(creatorMove === 'on')}
          onDone={() => setCreatorMove(null)}
        />
      )}
    </div>
  )
}

// Prompts with the same shape can share one answer: the same key file (or none)
// and the same questions.
function loginShape({ device, wants }: PromptEntry): string {
  return JSON.stringify([device.auth.type === 'key' ? device.auth.keyPath : null, allExtras(device.auth, wants ?? [])])
}

const movingNote = (names: string[]): string | undefined =>
  names.length === 0 ? undefined : names.length === 1 ? `${names[0]} moves into it.` : `${names.length} devices move into it.`

const givenExtras = (secrets: LoginSecrets = {}): ServerSecret[] =>
  (['password', 'passphrase'] as const).filter((s) => secrets[s] !== undefined)

// Status changes are also written into the device's terminal so the history
// of connects/disconnects stays visible in the scrollback. Tiles that were
// closed have no terminal any more and are skipped.
function writeStatusLine(device: Device | undefined, event: SessionStatusEvent): void {
  if (!device || !hasTerminal(device.id)) return
  const term = getTerminal(device.id)
  const target = `${device.username}@${device.host}:${device.port}`
  switch (event.status) {
    case 'connecting':
      term.write(`\x1b[2mConnecting to ${target}…\x1b[0m\r\n`)
      break
    case 'error':
      term.write(`\x1b[31m${event.message ?? 'Connection failed'}\x1b[0m\r\n`)
      break
    case 'reconnecting':
      term.write(`\r\n\x1b[33m${event.message ?? 'Reconnecting…'}\x1b[0m\r\n`)
      break
    case 'closed':
      term.write(`\r\n\x1b[2m[Disconnected${event.message ? `: ${event.message}` : ''}]\x1b[0m\r\n`)
      break
  }
}

function timestamp(): string {
  return new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')
}

function fileSafe(name: string): string {
  return name.replace(/[^\w.-]+/g, '_') || 'device'
}
