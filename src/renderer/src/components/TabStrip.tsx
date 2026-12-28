import { MAIN_TAB_ID, type Tab } from '@shared/tabs'
import { Icon } from './Icon'

interface Props {
  tabs: Tab[]
  activeId: string
  liveCount: (tabId: string) => number
  onSelect: (id: string) => void
  onNew: () => void
  onRename: (tab: Tab) => void
  onClose: (tab: Tab) => void
  dark: boolean
  // Missing where light or dark can't be chosen.
  onToggleDark?: () => void
  onProfiles: () => void
  onSettings: () => void
  onInfo: () => void
}

// The thin bar across the top: tabs on the left, what belongs to the whole app
// on the right (so it stays in reach with the device list hidden).
export function TabStrip(props: Props): React.JSX.Element {
  // Arrow keys move between tabs, as in any tab list.
  const onKeyDown = (e: React.KeyboardEvent, index: number): void => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (e.key === 'F2') props.onRename(props.tabs[index])
    if (step === 0) return
    e.preventDefault()
    const next = (index + step + props.tabs.length) % props.tabs.length
    props.onSelect(props.tabs[next].id)
    e.currentTarget.closest('[role=tablist]')?.querySelectorAll<HTMLElement>('[role=tab]')[next]?.focus()
  }

  return (
    <nav className="tab-strip" aria-label="Tabs">
      <div className="tabs" role="tablist">
        {props.tabs.map((t, i) => {
          const active = t.id === props.activeId
          const live = props.liveCount(t.id)
          return (
            <span
              key={t.id}
              className={`tab${active ? ' active' : ''}`}
              onAuxClick={(e) => e.button === 1 && t.id !== MAIN_TAB_ID && props.onClose(t)}
            >
              <button
                role="tab"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                onClick={() => props.onSelect(t.id)}
                onDoubleClick={() => props.onRename(t)}
                onKeyDown={(e) => onKeyDown(e, i)}
                title="Double-click to rename"
              >
                <span className="name">{t.name}</span>
                {live > 0 && (
                  <span className="live" aria-label={`${live} connected`} title={`${live} connected`}>
                    {live}
                  </span>
                )}
              </button>
              {t.id !== MAIN_TAB_ID && (
                <button className="close" onClick={() => props.onClose(t)} title="Close tab" aria-label={`Close tab ${t.name}`}>
                  <Icon name="close" />
                </button>
              )}
            </span>
          )
        })}
      </div>
      <button className="nav-button" onClick={props.onNew} title="New tab" aria-label="New tab">
        <Icon name="plus" />
      </button>
      <span className="grow" />
      <button
        className="nav-button"
        onClick={props.onToggleDark}
        disabled={!props.onToggleDark}
        title={props.dark ? 'Switch to light mode' : 'Switch to dark mode'}
        aria-label={props.dark ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        <Icon name={props.dark ? 'sun' : 'moon'} />
      </button>
      <button className="nav-button" onClick={props.onProfiles} title="Profiles: how BulkSSH looks" aria-label="Profiles">
        <Icon name="sliders" />
      </button>
      <button className="nav-button" onClick={props.onSettings} title="Settings" aria-label="Settings">
        <Icon name="settings" />
      </button>
      <button className="nav-button" onClick={props.onInfo} title="Shortcuts, copy and paste" aria-label="Shortcuts">
        <Icon name="info" />
      </button>
    </nav>
  )
}
