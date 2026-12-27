import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Tab } from '@shared/tabs'
import { Icon } from './Icon'

export interface MenuAction {
  label: string
  run: () => void
  danger?: boolean
}

interface Props {
  // Where it was opened, in window coordinates.
  x: number
  y: number
  // Without actions the menu is just the list of tabs.
  actions: MenuAction[]
  tabs: Tab[]
  currentTab: string
  onMove: (tabId: string) => void
  onNewTab: () => void
  onClose: () => void
}

// Right-click menu of a device: its actions, and "Move to" with the tabs.
export function DeviceMenu(props: Props): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: props.x, top: props.y, flip: false })
  const [open, setOpen] = useState(false)

  // Keep the menu, and the submenu beside it, inside the window.
  useLayoutEffect(() => {
    const box = ref.current?.getBoundingClientRect()
    if (!box) return
    setPos({
      left: Math.max(4, Math.min(props.x, window.innerWidth - box.width - 4)),
      top: Math.max(4, Math.min(props.y, window.innerHeight - box.height - 4)),
      flip: props.x + box.width + 200 > window.innerWidth
    })
    ref.current?.querySelector<HTMLElement>('[role=menuitem]:not(:disabled)')?.focus()
  }, [props.x, props.y])

  // The submenu opens beside "Move to", but moves up when the window ends.
  useLayoutEffect(() => {
    const sub = ref.current?.querySelector<HTMLElement>('.sub')
    if (!sub) return
    const over = sub.getBoundingClientRect().bottom - (window.innerHeight - 4)
    if (over > 0) sub.style.top = `${-6 - over}px`
  }, [open])

  useEffect(() => {
    const away = (e: Event): void => {
      if (!ref.current?.contains(e.target as Node)) props.onClose()
    }
    window.addEventListener('mousedown', away, true)
    window.addEventListener('blur', props.onClose)
    window.addEventListener('resize', props.onClose)
    return () => {
      window.removeEventListener('mousedown', away, true)
      window.removeEventListener('blur', props.onClose)
      window.removeEventListener('resize', props.onClose)
    }
  }, [])

  const onKeyDown = (e: React.KeyboardEvent): void => {
    e.stopPropagation()
    const item = e.target as HTMLElement
    const menu = item.closest('[role=menu]')
    const items = [...(menu?.querySelectorAll<HTMLElement>(':scope > li > [role=menuitem]:not(:disabled)') ?? [])]
    const go = (step: number): void => items[(items.indexOf(item) + step + items.length) % items.length]?.focus()
    if (e.key === 'ArrowDown') go(1)
    else if (e.key === 'ArrowUp') go(-1)
    else if (e.key === 'ArrowRight' && item.ariaHasPopup) openSub()
    else if (e.key === 'ArrowLeft' && menu?.classList.contains('sub')) {
      setOpen(false)
      menu.parentElement?.querySelector<HTMLElement>('[role=menuitem]')?.focus()
    } else if (e.key === 'Escape' || e.key === 'Tab') props.onClose()
    else return
    e.preventDefault()
  }
  const openSub = (): void => {
    setOpen(true)
    requestAnimationFrame(() =>
      ref.current?.querySelector<HTMLElement>('.sub [role=menuitem]:not(:disabled)')?.focus()
    )
  }
  const choose = (action: () => void) => (): void => {
    props.onClose()
    action()
  }

  const item = (a: MenuAction): React.JSX.Element => (
    <li key={a.label} role="none" onMouseEnter={() => setOpen(false)}>
      <button role="menuitem" className={a.danger ? 'danger' : undefined} onClick={choose(a.run)}>
        {a.label}
      </button>
    </li>
  )

  const tabItems = (
    <>
      {props.tabs.map((t) => (
        <li key={t.id} role="none">
          <button role="menuitem" disabled={t.id === props.currentTab} onClick={choose(() => props.onMove(t.id))}>
            {t.name}
            {t.id === props.currentTab && <span className="hint">here</span>}
          </button>
        </li>
      ))}
      <li role="separator" />
      <li role="none">
        <button role="menuitem" onClick={choose(props.onNewTab)}>
          New tab…
        </button>
      </li>
    </>
  )

  return (
    <div
      className="menu-root"
      ref={ref}
      style={{ left: pos.left, top: pos.top }}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
    >
      {props.actions.length === 0 ? (
        <ul className="menu" role="menu" aria-label="Move to">
          {tabItems}
        </ul>
      ) : (
        <ul className="menu" role="menu" aria-label="Device">
          {props.actions.filter((a) => !a.danger).map(item)}
          <li role="none" className="has-sub" onMouseEnter={() => setOpen(true)}>
            <button role="menuitem" aria-haspopup="menu" aria-expanded={open} onClick={openSub}>
              Move to
              <Icon name="right" />
            </button>
            {open && (
              <ul className={`menu sub${pos.flip ? ' flip' : ''}`} role="menu" aria-label="Move to">
                {tabItems}
              </ul>
            )}
          </li>
          {props.actions.some((a) => a.danger) && <li role="separator" />}
          {props.actions.filter((a) => a.danger).map(item)}
        </ul>
      )}
    </div>
  )
}
