import { useEffect, useRef, useState } from 'react'
import { CREATOR_GREETING } from '@shared/creator'
import { creatorShortcut } from '@shared/keys'
import { Icon, type IconName } from './Icon'

const START_MS = 450
const LETTER_MS = 95
const HOLD_MS = 1300
const LEAVE_MS = 350

// One sticker per letter; each lights up as its letter is typed. Positions are
// percentages of the window, kept clear of the text in the middle.
const STICKERS: { icon: IconName; color: string; x: number; y: number; turn: number }[] = [
  { icon: 'terminal', color: '#62aef0', x: 9, y: 24, turn: -8 },
  { icon: 'key', color: '#ff64c8', x: 21, y: 13, turn: 6 },
  { icon: 'mirror', color: '#2a9d99', x: 34, y: 23, turn: -5 },
  { icon: 'play', color: '#1aae39', x: 50, y: 12, turn: 8 },
  { icon: 'sidebar', color: '#d6b6f6', x: 66, y: 22, turn: -6 },
  { icon: 'expand', color: '#dd5b00', x: 81, y: 14, turn: 7 },
  { icon: 'plus', color: '#62aef0', x: 91, y: 29, turn: -9 },
  { icon: 'settings', color: '#ff64c8', x: 84, y: 76, turn: 5 },
  { icon: 'prompt', color: '#1aae39', x: 58, y: 86, turn: -6 },
  { icon: 'sliders', color: '#d6b6f6', x: 17, y: 79, turn: 8 }
]
const LINKS = STICKERS.slice(0, 7).map((s) => `${s.x},${s.y}`).join(' ')

const MODIFIERS = new Set(['Control', 'Alt', 'Shift', 'Meta', 'AltGraph'])

// The greeting typed over the app when the creator theme comes on. It goes by
// itself; a key or click ends it sooner. That key is kept from the terminals,
// which can't be seen behind it.
export function CreatorWelcome({ onDone }: { onDone: () => void }): React.JSX.Element {
  const [typed, setTyped] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const done = useRef(onDone)
  done.current = onDone

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) setTyped(CREATOR_GREETING.length)
    const typing = reduced
      ? []
      : [...CREATOR_GREETING].map((_, i) => setTimeout(() => setTyped(i + 1), START_MS + i * LETTER_MS))
    const typedBy = reduced ? 0 : START_MS + CREATOR_GREETING.length * LETTER_MS
    const leave = setTimeout(() => setLeaving(true), typedBy + HOLD_MS)
    const onKey = (e: KeyboardEvent): void => {
      if (creatorShortcut(e) || MODIFIERS.has(e.key)) return
      e.preventDefault()
      e.stopPropagation()
      if (!e.repeat) setLeaving(true)
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      typing.forEach(clearTimeout)
      clearTimeout(leave)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [])

  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => done.current(), LEAVE_MS)
    return () => clearTimeout(timer)
  }, [leaving])

  return (
    <div
      className={`creator-welcome${leaving ? ' leaving' : ''}`}
      // The terminal keeps the focus.
      onMouseDown={(e) => {
        e.preventDefault()
        setLeaving(true)
      }}
    >
      <svg className="links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polyline points={LINKS} />
      </svg>
      {STICKERS.map((s, i) => (
        <span
          key={i}
          className={`sticker${i < typed ? ' lit' : ''}`}
          style={{ left: `${s.x}%`, top: `${s.y}%`, rotate: `${s.turn}deg`, '--sticker': s.color } as React.CSSProperties}
          aria-hidden="true"
        >
          <Icon name={s.icon} />
        </span>
      ))}
      <p role="status" aria-label={CREATOR_GREETING}>
        {/* Letters still to come take up their room, so the line never shifts. */}
        <span aria-hidden="true">
          {CREATOR_GREETING.slice(0, typed)}
          <i className={typed > 0 && typed < CREATOR_GREETING.length ? 'typing' : undefined} />
          <span className="untyped">{CREATOR_GREETING.slice(typed)}</span>
        </span>
      </p>
    </div>
  )
}
