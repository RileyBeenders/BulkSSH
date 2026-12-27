import { useEffect, useState } from 'react'
import type { UpdateState } from '@shared/update'
import { bridge } from '../bridge'

interface Props {
  version: string
  // Devices that would be disconnected by restarting.
  liveCount: number
}

// "Check for updates" in Settings; "Update Now" appears once one is found.
// The state lives in the main process, so closing Settings doesn't lose it.
export function UpdateSection({ version, liveCount }: Props): React.JSX.Element {
  const [state, setState] = useState<UpdateState>({ phase: 'idle' })

  useEffect(() => {
    if (!bridge) return
    const unsubscribe = bridge.update.onChange(setState)
    void bridge.update.state().then(setState)
    return unsubscribe
  }, [])

  const busy = state.phase === 'checking' || state.phase === 'downloading' || state.phase === 'installing'

  return (
    <fieldset className="updates">
      <legend>Updates</legend>
      <div className="update-row">
        <span className="grow" role="status">
          {statusText(state, version)}
        </span>
        <button type="button" onClick={() => void bridge?.update.check()} disabled={!bridge || busy}>
          Check for updates
        </button>
        {state.phase === 'available' && (
          <button type="button" className="primary" onClick={() => void bridge?.update.install()}>
            Update Now
          </button>
        )}
      </div>
      {state.phase === 'downloading' && <progress value={state.percent} max={100} aria-label="Download progress" />}
      {state.phase === 'available' && (
        <p className="muted">
          {state.manual
            ? 'This is the portable version, so Update Now opens the download page.'
            : `BulkSSH will close, install the update and reopen.${
                liveCount > 0 ? ` This disconnects ${liveCount} device${liveCount === 1 ? '' : 's'}.` : ''
              }`}
        </p>
      )}
      {state.phase === 'error' && <p className="errors">{state.message}</p>}
    </fieldset>
  )
}

function statusText(state: UpdateState, version: string): string {
  switch (state.phase) {
    case 'checking':
      return 'Checking…'
    case 'current':
      return `You have the latest version (${version}).`
    case 'available':
      return `Version ${state.version} is available.`
    case 'downloading':
      return `Downloading ${state.version}… ${state.percent}%`
    case 'installing':
      return `Installing ${state.version}…`
    default:
      return version ? `Version ${version}` : 'BulkSSH'
  }
}
