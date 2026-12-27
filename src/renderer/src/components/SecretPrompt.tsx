import { useState, type FormEvent } from 'react'
import {
  allExtras,
  extraSecrets,
  mainSecret,
  possibleExtras,
  type Device,
  type LoginSecrets,
  type SecretKind,
  type ServerSecret
} from '@shared/device'
import { Modal } from './Modal'

interface Props {
  device: Device
  message?: string
  // Extras found out while signing in that aren't in the device's settings yet.
  wants?: ServerSecret[]
  // Other devices waiting for the same kind of login; offers to reuse this one for them.
  othersWaiting: number
  // Tick "Also use for the other devices" to start with.
  defaultUseForOthers?: boolean
  // OS encryption is available, so the secrets can be remembered.
  canRemember: boolean
  onSubmit: (secrets: LoginSecrets, useForOthers: boolean, remember: boolean) => void
  onClose: () => void
}

const LABELS: Record<SecretKind, string> = {
  keyPassphrase: 'Key passphrase',
  password: 'Password',
  passphrase: 'Passphrase'
}

// Asks for whatever the device needs to sign in: a password, a passphrase, the
// key's passphrase, or several of them. The values go straight to the connect
// call and are not kept anywhere in the UI state afterwards.
export function SecretPrompt(props: Props): React.JSX.Element {
  const { device, message, wants, othersWaiting, defaultUseForOthers, canRemember, onSubmit, onClose } = props
  const main = mainSecret(device.auth)
  const known = extraSecrets(device.auth)
  const [values, setValues] = useState<LoginSecrets>({})
  const [extras, setExtras] = useState<ServerSecret[]>(allExtras(device.auth, wants ?? []))
  const [useForOthers, setUseForOthers] = useState(!!defaultUseForOthers)
  const [remember, setRemember] = useState(false)
  const fields: SecretKind[] = [main, ...possibleExtras(device.auth).filter((s) => extras.includes(s))]
  const optional = possibleExtras(device.auth).filter((s) => !known.includes(s))

  const submit = (e: FormEvent): void => {
    e.preventDefault()
    const secrets: LoginSecrets = {}
    for (const kind of fields) {
      const value = values[kind] ?? ''
      // Only a password login may really have an empty secret.
      if (value !== '' || (kind === main && main === 'password')) secrets[kind] = value
    }
    onSubmit(secrets, useForOthers, remember)
  }

  return (
    <Modal title="Sign in" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <p className="muted">
          Sign in to{' '}
          <strong>
            {device.username}@{device.host}
          </strong>{' '}
          ({device.name})
        </p>
        {message && <p className="errors">{message}</p>}
        {fields.map((kind, i) => (
          <label key={kind}>
            {LABELS[kind]}
            <input
              type="password"
              value={values[kind] ?? ''}
              onChange={(e) => setValues((v) => ({ ...v, [kind]: e.target.value }))}
              placeholder={kind === 'keyPassphrase' && fields.length > 1 ? 'Leave empty if the key has none' : undefined}
              autoFocus={i === 0}
            />
          </label>
        ))}
        {optional.map((kind) => (
          <label key={kind} className="inline">
            <input
              type="checkbox"
              checked={extras.includes(kind)}
              onChange={(e) => setExtras((x) => (e.target.checked ? [...x, kind] : x.filter((k) => k !== kind)))}
            />
            This server also asks for a {kind}
          </label>
        ))}
        {othersWaiting > 0 && (
          <label className="inline">
            <input type="checkbox" checked={useForOthers} onChange={(e) => setUseForOthers(e.target.checked)} />
            Also use for the other {othersWaiting === 1 ? 'device' : `${othersWaiting} devices`} waiting for the same login
          </label>
        )}
        <label className="inline" title={canRemember ? undefined : 'Secure storage is not available on this system'}>
          <input type="checkbox" checked={remember} disabled={!canRemember} onChange={(e) => setRemember(e.target.checked)} />
          Remember{useForOthers ? ' for each of these devices' : ''} (encrypted with your Windows account)
        </label>
        <div className="actions">
          <button type="button" onClick={onClose}>
            {othersWaiting > 0 ? 'Skip' : 'Cancel'}
          </button>
          <button type="submit" className="primary">
            Connect
          </button>
        </div>
      </form>
    </Modal>
  )
}
