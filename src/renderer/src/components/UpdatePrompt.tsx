import type { UpdateState } from '@shared/update'
import { displayVersion } from '@shared/version'
import { bridge } from '../bridge'
import { Modal } from './Modal'

interface Props {
  state: UpdateState
  // Devices that would be disconnected by restarting.
  liveCount: number
  onUpdate: (version: string) => void
  // Closes the box after a failed update.
  onClose: () => void
}

// Asked at start when there is a newer version, then shows the update's
// progress. "Later" has the focus: the box can appear while someone is typing,
// and a stray Enter must not restart the app.
export function UpdatePrompt({ state, liveCount, onUpdate, onClose }: Props): React.JSX.Element | null {
  if (state.phase === 'ready' && state.latest) {
    const version = state.latest
    const later = (): void => void bridge?.update.later()
    return (
      <Modal title={`BulkSSH ${displayVersion(version)} is available`} onClose={later}>
        <div className="form">
          <p className="muted">
            {state.manual
              ? 'This is the portable version, so Update Now opens the download page.'
              : `BulkSSH will close, install it and reopen. Your devices and settings are kept.${
                  liveCount > 0 ? ` This disconnects ${liveCount} device${liveCount === 1 ? '' : 's'}.` : ''
                }`}
          </p>
          <p className="muted">You can turn this question off in Settings.</p>
          <div className="actions">
            <button type="button" onClick={() => void bridge?.update.skip()}>
              Skip this release
            </button>
            <button type="button" onClick={later} autoFocus>
              Later
            </button>
            <button type="button" className="primary" onClick={() => onUpdate(version)}>
              Update Now
            </button>
          </div>
        </div>
      </Modal>
    )
  }
  if (state.phase === 'downloading' || state.phase === 'installing') {
    const percent = state.phase === 'downloading' ? state.percent : 100
    return (
      <Modal title={`Updating to ${displayVersion(state.version)}`} onClose={() => undefined}>
        <div className="form updates">
          <p role="status">{state.phase === 'downloading' ? `Downloading… ${percent}%` : 'Installing…'}</p>
          <progress value={percent} max={100} aria-label="Download progress" />
          <p className="muted">BulkSSH closes and reopens by itself. No window is shown for a few seconds in between.</p>
        </div>
      </Modal>
    )
  }
  if (state.phase === 'error') {
    return (
      <Modal title="Update failed" onClose={onClose}>
        <div className="form">
          <p className="errors">{state.message}</p>
          <div className="actions">
            <button type="button" onClick={onClose} autoFocus>
              Close
            </button>
          </div>
        </div>
      </Modal>
    )
  }
  return null
}
