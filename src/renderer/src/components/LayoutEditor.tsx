import { useRef, useState, type FormEvent } from 'react'
import {
  dividers,
  MAX_LAYOUT_NAME,
  moveDivider,
  removeZone,
  splitZone,
  zoneCount,
  zoneRects,
  type Divider,
  type LayoutNode
} from '@shared/layout'
import { MAX_PAGE_SIZE } from '@shared/settings'
import { errorMessage } from '../bridge'
import { Icon } from './Icon'
import { Modal } from './Modal'
import { placed } from './Stage'

interface Props {
  name: string
  root: LayoutNode
  onSave: (name: string, root: LayoutNode) => Promise<void>
  onClose: () => void
}

// Draws a layout: split a zone in two, remove one, or drag the lines between
// them. The numbers are the order in which terminals fill the zones.
export function LayoutEditor(props: Props): React.JSX.Element {
  const [name, setName] = useState(props.name)
  const [root, setRoot] = useState(props.root)
  const [error, setError] = useState('')
  const canvas = useRef<HTMLDivElement>(null)
  // The layout and the pointer when a drag began, so that it never drifts.
  const drag = useRef<{ from: number; root: LayoutNode } | null>(null)
  const zones = zoneRects(root)
  const full = zones.length >= MAX_PAGE_SIZE

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (name.trim() === '') return setError('Give the layout a name')
    try {
      await props.onSave(name, root)
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  const pointer = (e: React.PointerEvent, dir: Divider['dir']): number => (dir === 'row' ? e.clientX : e.clientY)
  const onMove = (e: React.PointerEvent, d: Divider): void => {
    if (!drag.current || !canvas.current) return
    const length = d.dir === 'row' ? canvas.current.clientWidth * d.within.w : canvas.current.clientHeight * d.within.h
    setRoot(moveDivider(drag.current.root, d, (pointer(e, d.dir) - drag.current.from) / length))
  }
  const onKey = (e: React.KeyboardEvent, d: Divider): void => {
    const [back, forward] = d.dir === 'row' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown']
    if (e.key !== back && e.key !== forward) return
    e.preventDefault()
    setRoot((r) => moveDivider(r, d, e.key === back ? -0.02 : 0.02))
  }

  return (
    <Modal title={props.name ? 'Edit layout' : 'New layout'} onClose={props.onClose} wide>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <label>
          Name
          <input value={name} maxLength={MAX_LAYOUT_NAME} onChange={(e) => setName(e.target.value)} autoFocus spellCheck={false} />
        </label>
        <div className="layout-canvas" ref={canvas}>
          {zones.map((r, i) => (
            <div key={i} className="layout-zone" style={placed(r)}>
              <div>
                <span className="number">{i + 1}</span>
                <span className="tools">
                  <button type="button" onClick={() => setRoot(splitZone(root, i, 'row'))} disabled={full} title="Split side by side" aria-label={`Split ${i + 1} side by side`}>
                    <Icon name="sideBySide" />
                  </button>
                  <button type="button" onClick={() => setRoot(splitZone(root, i, 'column'))} disabled={full} title="Split top and bottom" aria-label={`Split ${i + 1} top and bottom`}>
                    <Icon name="stacked" />
                  </button>
                  <button type="button" onClick={() => setRoot(removeZone(root, i))} disabled={zones.length === 1} title="Remove" aria-label={`Remove ${i + 1}`}>
                    <Icon name="close" />
                  </button>
                </span>
              </div>
            </div>
          ))}
          {dividers(root).map((d) => (
            <div
              key={[...d.path, d.index].join('.')}
              className={`layout-divider ${d.dir}`}
              style={placed(d.at)}
              role="separator"
              aria-orientation={d.dir === 'row' ? 'vertical' : 'horizontal'}
              aria-label="Resize"
              tabIndex={0}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                drag.current = { from: pointer(e, d.dir), root }
              }}
              onPointerMove={(e) => onMove(e, d)}
              onLostPointerCapture={() => (drag.current = null)}
              onKeyDown={(e) => onKey(e, d)}
            />
          ))}
        </div>
        <p className="muted">
          {zoneCount(root)} per page. Split a zone with its buttons, and drag the lines to resize. A page with fewer terminals leaves out
          the last zones and fills their space.
        </p>
        {error && <p className="errors">{error}</p>}
        <div className="actions">
          <button type="button" onClick={props.onClose}>
            Cancel
          </button>
          <button type="submit" className="primary">
            Save
          </button>
        </div>
      </form>
    </Modal>
  )
}
