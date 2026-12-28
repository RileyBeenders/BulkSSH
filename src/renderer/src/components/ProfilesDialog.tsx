import { useState } from 'react'
import type { ProfileState, SavedProfile } from '@shared/profile'
import { bridge, errorMessage } from '../bridge'
import { Modal } from './Modal'

interface Props {
  state: ProfileState
  onChange: (state: ProfileState) => void
  onCustomize: (profile: SavedProfile) => void
  onClose: () => void
}

// Picks a UI profile (applied at once), and imports, exports or deletes them.
export function ProfilesDialog({ state, onChange, onCustomize, onClose }: Props): React.JSX.Element {
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const active = state.profiles.find((p) => p.id === state.activeId) ?? state.profiles[0]

  const run = async (action: () => Promise<string | void>): Promise<void> => {
    setError('')
    setNotice('')
    setConfirmDelete(false)
    try {
      setNotice((await action()) ?? '')
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  const select = (p: SavedProfile): Promise<void> =>
    run(async () => {
      if (bridge) onChange(await bridge.profiles.select(p.id))
    })
  const importFile = (): Promise<void> =>
    run(async () => {
      const next = await bridge?.profiles.import()
      if (!next) return
      onChange(next)
      return `Imported “${next.profiles.find((p) => p.id === next.activeId)?.name}”.`
    })
  const exportFile = (): Promise<void> =>
    run(async () => ((await bridge?.profiles.export(active.id)) ? `Exported “${active.name}”.` : ''))
  const remove = (): Promise<void> =>
    run(async () => {
      if (bridge) onChange(await bridge.profiles.remove(active.id))
    })

  return (
    <Modal title="Profiles" onClose={onClose}>
      <div className="form">
        <p className="muted">
          A profile changes how BulkSSH looks and how you work with it. It never holds devices or passwords, so it is safe
          to share.
        </p>
        <div className="profile-list" role="radiogroup" aria-label="Profile">
          {state.profiles.map((p) => (
            <label key={p.id} className={`profile-card${p.id === active.id ? ' current' : ''}`}>
              <input type="radio" name="profile" checked={p.id === active.id} onChange={() => void select(p)} />
              <Swatch profile={p} />
              <span className="name">{p.name}</span>
              {p.builtIn && <span className="tag">built in</span>}
            </label>
          ))}
        </div>
        {error && <p className="errors">{error}</p>}
        <p className="muted" role="status">
          {notice}
        </p>
        <div className="row wrap">
          <button type="button" onClick={() => onCustomize(active)} disabled={!bridge}>
            Customize
          </button>
          <button type="button" onClick={() => void importFile()} disabled={!bridge}>
            Import profile
          </button>
          <button type="button" onClick={() => void exportFile()} disabled={!bridge}>
            Export profile
          </button>
          {!active.builtIn &&
            (confirmDelete ? (
              <button type="button" className="danger-button" onClick={() => void remove()}>
                Delete “{active.name}”
              </button>
            ) : (
              <button type="button" onClick={() => setConfirmDelete(true)}>
                Delete
              </button>
            ))}
        </div>
        <div className="actions">
          <button type="button" className="primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </Modal>
  )
}

// A tiny picture of the profile: its colors, and where the list and bar sit.
function Swatch({ profile }: { profile: SavedProfile }): React.JSX.Element {
  const { layout } = profile
  const half = (p: SavedProfile['light']): React.JSX.Element => (
    <span className="half" style={{ background: p.background }}>
      {layout.sidebar !== 'hidden' && (
        <span className="side" style={{ background: p.accent, order: layout.sidebar === 'right' ? 2 : 0 }} />
      )}
      <span className="body" style={{ background: p.surface, order: 1 }} />
    </span>
  )
  return (
    <span className="swatch" aria-hidden="true">
      {profile.appearance !== 'dark' && half(profile.light)}
      {profile.appearance !== 'light' && half(profile.dark)}
    </span>
  )
}
