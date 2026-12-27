import { useState, type FormEvent } from 'react'
import { MAX_TAB_NAME } from '@shared/tabs'
import { errorMessage } from '../bridge'
import { Modal } from './Modal'

interface NameProps {
  title: string
  // Shown under the name, e.g. what will move into the new tab.
  note?: string
  initial?: string
  submitLabel: string
  onSubmit: (name: string) => Promise<void>
  onClose: () => void
}

// Asks for the name of a new or existing tab.
export function TabName({ title, note, initial = '', submitLabel, onSubmit, onClose }: NameProps): React.JSX.Element {
  const [name, setName] = useState(initial)
  const [error, setError] = useState('')
  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    try {
      await onSubmit(name)
    } catch (err) {
      setError(errorMessage(err))
    }
  }
  return (
    <Modal title={title} onClose={onClose}>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <label>
          Name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onFocus={(e) => e.target.select()}
            maxLength={MAX_TAB_NAME}
            placeholder="R&D, Servers, Misc…"
            autoFocus
          />
        </label>
        {note && <p className="muted">{note}</p>}
        {error && <p className="errors">{error}</p>}
        <div className="actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={name.trim() === ''}>
            {submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  )
}

interface CloseProps {
  name: string
  mainName: string
  deviceCount: number
  onConfirm: () => void
  onClose: () => void
}

// Only asked when the tab still has devices.
export function ConfirmCloseTab({ name, mainName, deviceCount, onConfirm, onClose }: CloseProps): React.JSX.Element {
  return (
    <Modal title={`Close “${name}”?`} onClose={onClose}>
      <div className="form">
        <p>
          {deviceCount === 1 ? 'Its device moves' : `Its ${deviceCount} devices move`} to “{mainName}”. Nothing is deleted or
          disconnected.
        </p>
        <div className="actions">
          <button type="button" onClick={onClose} autoFocus>
            Cancel
          </button>
          <button type="button" className="primary" onClick={onConfirm}>
            Close tab
          </button>
        </div>
      </div>
    </Modal>
  )
}
