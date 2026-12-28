import type { Device } from '@shared/device'
import type { SessionStatus } from '@shared/session'
import { Icon } from './Icon'

interface Props {
  devices: Device[]
  activeId: string | null
  openIds: ReadonlySet<string>
  checked: ReadonlySet<string>
  onToggleChecked: (device: Device) => void
  savedSecrets: ReadonlySet<string>
  // "Edit list" mode: rows show a selection checkbox instead of the send-to
  // checkbox and buttons, and clicking a row toggles its selection.
  selecting: boolean
  selected: ReadonlySet<string>
  onToggleSelected: (device: Device) => void
  statusOf: (id: string) => SessionStatus | undefined
  onSelect: (device: Device) => void
  onConnect: (device: Device) => void
  onDisconnect: (device: Device) => void
  onEdit: (device: Device) => void
  onDelete: (device: Device) => void
  // Right-click, at a point in the window.
  onMenu: (device: Device, x: number, y: number) => void
}

export function DeviceList(props: Props): React.JSX.Element {
  const { devices, activeId, openIds, checked, statusOf, selecting, selected } = props
  if (devices.length === 0) return <p className="muted">No devices in this tab yet.</p>

  return (
    <ul className="device-list">
      {devices.map((d, i) => {
        const status = statusOf(d.id)
        const classes = [
          !selecting && d.id === activeId && 'selected',
          openIds.has(d.id) && 'open',
          selecting && selected.has(d.id) && 'marked'
        ]
          .filter(Boolean)
          .join(' ')
        return (
          <li
            key={d.id}
            className={classes || undefined}
            onClick={() => (selecting ? props.onToggleSelected(d) : props.onSelect(d))}
            onContextMenu={(e) => {
              e.preventDefault()
              // The menu key on the keyboard has no position: open at the row.
              const row = e.currentTarget.getBoundingClientRect()
              if (e.clientX === 0 && e.clientY === 0) props.onMenu(d, row.left + 40, row.bottom)
              else props.onMenu(d, e.clientX, e.clientY)
            }}
          >
            {selecting ? (
              <input
                type="checkbox"
                className="select"
                checked={selected.has(d.id)}
                onChange={() => props.onToggleSelected(d)}
                onClick={(e) => e.stopPropagation()}
                aria-label={`Select ${d.name}`}
              />
            ) : (
              <input
                type="checkbox"
                className="send-to"
                checked={checked.has(d.id)}
                onChange={() => props.onToggleChecked(d)}
                onClick={(e) => e.stopPropagation()}
                title="Send mirrored keystrokes to this device"
                aria-label={`Send to ${d.name}`}
              />
            )}
            <span className="num">{i + 1}</span>
            <span className={`dot ${status ?? 'idle'}`} title={status ?? 'not connected'} />
            <span className="label" title={`${d.username}@${d.host}:${d.port}`}>
              <span className="name">
                {d.name}
                {props.savedSecrets.has(d.id) && (
                  <span className="saved-secret" title="Password or passphrase saved (encrypted by Windows)">
                    <Icon name="key" />
                  </span>
                )}
              </span>
              <span className="addr">
                {d.username}@{d.host}
                {d.port !== 22 && `:${d.port}`}
              </span>
            </span>
            {!selecting && (
              <span className="row-end" onClick={(e) => e.stopPropagation()}>
                <span className="row-actions">
                  <button onClick={() => props.onEdit(d)} title="Edit" aria-label={`Edit ${d.name}`}>
                    <Icon name="edit" />
                  </button>
                  <button onClick={() => props.onDelete(d)} title="Delete" aria-label={`Delete ${d.name}`}>
                    <Icon name="trash" />
                  </button>
                </span>
                <ConnectButton name={d.name} status={status} onConnect={() => props.onConnect(d)} onDisconnect={() => props.onDisconnect(d)} />
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

interface ConnectProps {
  name: string
  status: SessionStatus | undefined
  onConnect: () => void
  onDisconnect: () => void
}

// Green to connect, red to disconnect, and amber in between, when there is
// nothing to press.
function ConnectButton({ name, status, onConnect, onDisconnect }: ConnectProps): React.JSX.Element {
  if (status === 'connecting' || status === 'reconnecting') {
    return (
      <button className="row-connect busy" disabled aria-label={`Connecting ${name}`}>
        <span>
          Connecting
          <span className="dots" aria-hidden="true">
            <i>.</i>
            <i>.</i>
            <i>.</i>
          </span>
        </span>
      </button>
    )
  }
  return status === 'connected' ? (
    <button className="row-connect off" onClick={onDisconnect} aria-label={`Disconnect ${name}`}>
      Disconnect
    </button>
  ) : (
    <button className="row-connect on" onClick={onConnect} aria-label={`Connect ${name}`}>
      Connect
    </button>
  )
}
