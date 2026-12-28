import { useEffect, type ReactNode } from 'react'

interface Props {
  title: string
  onClose: () => void
  // A panel at the right edge that leaves the rest of the app visible.
  side?: boolean
  wide?: boolean
  children: ReactNode
}

export function Modal({ title, onClose, side, wide, children }: Props): React.JSX.Element {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className={`modal-backdrop${side ? ' side' : ''}`}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <h3>{title}</h3>
        {children}
      </div>
    </div>
  )
}
