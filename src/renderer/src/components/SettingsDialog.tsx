import { useState, type FormEvent } from 'react'
import { MAX_PAGE_SIZE, validateSettings, type Settings } from '@shared/settings'
import { bridge } from '../bridge'
import { Modal } from './Modal'
import { UpdateSection } from './UpdateSection'

interface Props {
  settings: Settings
  version: string
  liveCount: number
  // Devices per page set by the UI profile, if it has its own.
  profilePageSize: number | null
  onSaved: (settings: Settings) => void
  // Settings that apply at once, without closing the dialog.
  onChanged: (settings: Settings) => void
  onClose: () => void
}

export function SettingsDialog(props: Props): React.JSX.Element {
  const { settings, version, liveCount, profilePageSize, onSaved, onChanged, onClose } = props
  const [pageSize, setPageSize] = useState(String(settings.pageSize))
  const [autoReconnect, setAutoReconnect] = useState(settings.autoReconnect)
  const [errors, setErrors] = useState<string[]>([])

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    const next: Settings = {
      pageSize: Number(pageSize),
      broadcastTimeoutSec: settings.broadcastTimeoutSec,
      autoReconnect,
      betaUpdates: settings.betaUpdates,
      askUpdatesOnStart: settings.askUpdatesOnStart
    }
    const problems = validateSettings(next)
    if (problems.length > 0) return setErrors(problems)
    try {
      onSaved(bridge ? await bridge.settings.save(next) : next)
    } catch (err) {
      setErrors([err instanceof Error ? err.message : String(err)])
    }
  }

  const changeUpdates = async (change: Partial<Settings>): Promise<void> => {
    const next = { ...settings, ...change }
    try {
      onChanged(bridge ? await bridge.settings.save(next) : next)
    } catch (err) {
      setErrors([err instanceof Error ? err.message : String(err)])
    }
  }

  return (
    <Modal title="Settings" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>
          Devices per page (1–{MAX_PAGE_SIZE})
          <input value={pageSize} onChange={(e) => setPageSize(e.target.value)} inputMode="numeric" autoFocus />
        </label>
        <p className="muted">
          {profilePageSize === null
            ? 'For tabs that have no number of their own; set one with Layout, above the terminals.'
            : `The profile in use sets its own number: ${profilePageSize}. Layout, above the terminals, sets one per tab.`}
        </p>
        <label className="inline">
          <input type="checkbox" checked={autoReconnect} onChange={(e) => setAutoReconnect(e.target.checked)} />
          Reconnect automatically when a connection drops (up to 5 tries)
        </label>
        <UpdateSection
          version={version}
          settings={settings}
          onChange={(change) => void changeUpdates(change)}
          liveCount={liveCount}
        />
        {errors.length > 0 && (
          <ul className="errors">
            {errors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        )}
        <div className="actions">
          <button type="button" onClick={onClose}>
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
