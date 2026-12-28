import type { ReactNode } from 'react'
import type { UiProfile } from '@shared/profile'
import { Modal } from './Modal'

interface Props {
  // The profile decides what the mouse does in terminals.
  interaction: UiProfile['interaction']
  onClose: () => void
}

// 'Ctrl+Shift+V' as keys; anything else, such as 'Right-click', is one key too.
const Keys = ({ of }: { of: string }): React.JSX.Element => (
  <span className="keys">
    {of.split('+').map((key) => (
      <kbd key={key}>{key}</kbd>
    ))}
  </span>
)

// One line per shortcut: what it does, and the keys for it.
function Shortcuts({ title, rows, children }: { title: string; rows: [does: string, keys: string, or?: string][]; children?: ReactNode }): React.JSX.Element {
  return (
    <fieldset>
      <legend>{title}</legend>
      <dl className="shortcuts">
        {rows.map(([does, keys, or]) => (
          <div key={does}>
            <dt>{does}</dt>
            <dd>
              <Keys of={keys} />
              {or && (
                <>
                  <span className="or">or</span>
                  <Keys of={or} />
                </>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {children}
    </fieldset>
  )
}

// Shortcuts, and how to copy and paste in a terminal. Keep it in step with
// keys.ts and wheel.ts.
export function InfoDialog({ interaction, onClose }: Props): React.JSX.Element {
  const mouse = interaction.rightClick === 'copy-paste'
  return (
    <Modal title="Shortcuts" onClose={onClose}>
      <div className="form">
        <Shortcuts
          title="Copy and paste in a terminal"
          rows={[
            mouse ? ['Paste', 'Right-click', 'Ctrl+Shift+V'] : ['Paste', 'Ctrl+Shift+V'],
            mouse ? ['Copy selected text', 'Right-click', 'Ctrl+Shift+C'] : ['Copy selected text', 'Ctrl+Shift+C']
          ]}
        >
          <p className="hint">
            {interaction.copyOnSelect && 'Selecting text copies it straight away. '}
            Plain Ctrl+V doesn’t paste: it goes to the device, as in any Linux terminal.
          </p>
        </Shortcuts>
        <Shortcuts
          title="All devices"
          rows={[
            ['Connect to all', 'Ctrl+Shift+A'],
            ['Disconnect from all', 'Ctrl+Shift+E'],
            ['Mirror on or off', 'Ctrl+Shift+M']
          ]}
        >
          <p className="hint">Mirror types into every ticked device, or all of them if none is ticked.</p>
        </Shortcuts>
        <Shortcuts
          title="Moving around"
          rows={[
            ['Turn the page', 'Shift+Scroll'],
            ['Next page', 'Ctrl+PageDown'],
            ['Previous page', 'Ctrl+PageUp'],
            ['Next tab', 'Ctrl+Tab'],
            ['Previous tab', 'Ctrl+Shift+Tab'],
            ['One terminal at full size', 'Ctrl+Shift+F']
          ]}
        />
        <div className="actions">
          <button type="button" className="primary" onClick={onClose} autoFocus>
            Done
          </button>
        </div>
      </div>
    </Modal>
  )
}
