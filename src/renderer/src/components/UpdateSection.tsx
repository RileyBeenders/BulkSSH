import { useEffect, useState } from 'react'
import type { Settings } from '@shared/settings'
import type { UpdateState } from '@shared/update'
import { compareVersions, displayVersion, isBeta } from '@shared/version'
import { bridge } from '../bridge'

interface Props {
  version: string
  settings: Settings
  // Saved straight away, not with the dialog's Save button: installing closes
  // the app before Save could be pressed.
  onChange: (change: Partial<Settings>) => void
  // Devices that would be disconnected by restarting.
  liveCount: number
}

const LATEST = 'latest'

// "Check for updates" in Settings, then a version to move to: the newest
// ("Stay up to date") or an earlier one. The state lives in the main process,
// so closing Settings doesn't lose it.
export function UpdateSection({ version, settings, onChange, liveCount }: Props): React.JSX.Element {
  const betas = settings.betaUpdates
  const [state, setState] = useState<UpdateState>({ phase: 'idle' })
  const [choice, setChoice] = useState(LATEST)

  useEffect(() => {
    if (!bridge) return
    const unsubscribe = bridge.update.onChange(setState)
    void bridge.update.state().then(setState)
    return unsubscribe
  }, [])

  const busy = state.phase === 'checking' || state.phase === 'downloading' || state.phase === 'installing'
  const versions = state.phase === 'ready' ? state.versions : []
  // A choice that is no longer listed falls back to staying up to date.
  const chosen = versions.includes(choice) ? choice : LATEST
  const target = state.phase !== 'ready' ? null : chosen === LATEST ? state.latest : chosen === version ? null : chosen
  const goingBack = target !== null && compareVersions(target, version) < 0

  return (
    <fieldset className="updates">
      <legend>Updates</legend>
      <label className="inline">
        <input
          type="checkbox"
          checked={settings.askUpdatesOnStart}
          onChange={(e) => onChange({ askUpdatesOnStart: e.target.checked })}
        />
        Ask about updates when BulkSSH starts
      </label>
      <label className="inline">
        <input
          type="checkbox"
          checked={betas}
          disabled={busy}
          onChange={(e) => onChange({ betaUpdates: e.target.checked })}
        />
        Opt into betas (early versions that may have problems)
      </label>
      <div className="update-row">
        <span className="grow" role="status">
          {statusText(state, version, betas)}
        </span>
        <button type="button" onClick={() => void bridge?.update.check()} disabled={!bridge || busy}>
          Check for updates
        </button>
      </div>
      {state.phase === 'downloading' && <progress value={state.percent} max={100} aria-label="Download progress" />}
      {state.phase === 'error' && <p className="errors">{state.message}</p>}
      <div className="update-row">
        <select
          className="grow"
          aria-label="Version to use"
          value={chosen}
          disabled={busy}
          onChange={(e) => setChoice(e.target.value)}
        >
          <option value={LATEST}>Stay up to date</option>
          {state.phase === 'ready' ? (
            versions.map((v) => (
              <option key={v} value={v}>
                {displayVersion(v)}
                {v === version && ' (installed)'}
              </option>
            ))
          ) : (
            <option disabled>Check for updates to list other versions</option>
          )}
        </select>
        {target && (
          <button type="button" className="primary" onClick={() => void bridge?.update.install(target)}>
            {goingBack ? `Go back to ${displayVersion(target)}` : 'Update Now'}
          </button>
        )}
      </div>
      {state.phase === 'ready' && target && (
        <p className="muted">
          {state.manual
            ? `This is the portable version, so this opens the download page for ${displayVersion(target)}.`
            : `BulkSSH will close, install ${displayVersion(target)} and reopen. Your devices and settings are kept.${
                liveCount > 0 ? ` This disconnects ${liveCount} device${liveCount === 1 ? '' : 's'}.` : ''
              }`}
        </p>
      )}
    </fieldset>
  )
}

function statusText(state: UpdateState, version: string, betas: boolean): string {
  switch (state.phase) {
    case 'checking':
      return 'Checking…'
    case 'ready':
      if (state.latest) return `Version ${displayVersion(state.latest)} is available.`
      if (isBeta(version) && !betas) return `You have a beta (${displayVersion(version)}) newer than the stable version.`
      return `You have the latest version (${displayVersion(version)}).`
    case 'downloading':
      return `Downloading ${displayVersion(state.version)}… ${state.percent}%`
    case 'installing':
      return `Installing ${displayVersion(state.version)}…`
    default:
      return version ? `Version ${displayVersion(version)}` : 'BulkSSH'
  }
}
