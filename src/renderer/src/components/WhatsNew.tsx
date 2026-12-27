import type { ReleaseNotes } from '@shared/whatsNew'
import { Modal } from './Modal'

interface Props {
  // Newest first; more than one when versions were skipped.
  notes: ReleaseNotes[]
  onClose: () => void
}

// Shown once, on the first start after an update.
export function WhatsNew({ notes, onClose }: Props): React.JSX.Element {
  return (
    <Modal title={`What's new in BulkSSH ${notes[0].version}`} onClose={onClose}>
      <div className="form">
        <div className="whats-new">
          {notes.map((n, i) => (
            <section key={n.version}>
              {i > 0 && <h4>{n.version}</h4>}
              <ul>
                {n.changes.map((change) => (
                  <li key={change}>{change}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <div className="actions">
          <button type="button" className="primary" onClick={onClose} autoFocus>
            Got it
          </button>
        </div>
      </div>
    </Modal>
  )
}
