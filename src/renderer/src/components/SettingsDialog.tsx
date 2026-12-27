import { useState, type FormEvent } from 'react'
import { MAX_BROADCAST_TIMEOUT_SEC, MAX_PAGE_SIZE, validateSettings, type Settings } from '@shared/settings'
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
  const [timeout, setTimeoutSec] = useState(String(settings.broadcastTimeoutSec))
  const [autoReconnect, setAutoReconnect] = useState(settings.autoReconnect)
  const [errors, setErrors] = useState<string[]>([])

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    const next: Settings = {
      pageSize: Number(pageSize),
      broadcastTimeoutSec: Number(timeout),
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
            ? 'When more devices are open than fit on one page, use the pager or Ctrl+PageUp / Ctrl+PageDown.'
            : `The profile in use sets its own number: ${profilePageSize}.`}
        </p>
        <label>
          Broadcast timeout per device, seconds (1–{MAX_BROADCAST_TIMEOUT_SEC})
          <input value={timeout} onChange={(e) => setTimeoutSec(e.target.value)} inputMode="numeric" />
        </label>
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
