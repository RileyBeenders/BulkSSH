// A saved device. Secrets (passwords, key passphrases) are never part of this
// record; they are asked for at connect time and never written to disk.

// `password` and `passphrase` mark what the server asks for on top of the main
// login; they are only present when true.
export type DeviceAuth =
  | { type: 'password'; passphrase?: true }
  | { type: 'key'; keyPath: string; password?: true; passphrase?: true }

// Secrets that are sent to the server.
export type ServerSecret = 'password' | 'passphrase'
// ...and the one that only unlocks the key file on this computer.
export type SecretKind = 'keyPassphrase' | ServerSecret

export type LoginSecrets = Partial<Record<SecretKind, string>>

// The secret every device of this type has.
export const mainSecret = (auth: DeviceAuth): SecretKind => (auth.type === 'key' ? 'keyPassphrase' : 'password')

// What the server asks for on top of the main login.
export function extraSecrets(auth: DeviceAuth): ServerSecret[] {
  const extra: ServerSecret[] = []
  if (auth.type === 'key' && auth.password) extra.push('password')
  if (auth.passphrase) extra.push('passphrase')
  return extra
}

// Everything to ask for: what the device is known to need plus `more`, in a
// fixed order.
export const allExtras = (auth: DeviceAuth, more: readonly ServerSecret[]): ServerSecret[] =>
  possibleExtras(auth).filter((s) => more.includes(s) || extraSecrets(auth).includes(s))

// Extras this kind of device could have.
export const possibleExtras = (auth: DeviceAuth): ServerSecret[] =>
  auth.type === 'key' ? ['password', 'passphrase'] : ['passphrase']

export function withExtras(auth: DeviceAuth, extras: readonly ServerSecret[]): DeviceAuth {
  const passphrase = extras.includes('passphrase') && { passphrase: true as const }
  return auth.type === 'key'
    ? { type: 'key', keyPath: auth.keyPath, ...(extras.includes('password') && { password: true as const }), ...passphrase }
    : { type: 'password', ...passphrase }
}

export interface Device {
  id: string
  name: string
  host: string
  port: number
  username: string
  auth: DeviceAuth
}

// What the add/edit form submits. `id` is absent for a new device.
export type DeviceInput = Omit<Device, 'id'> & { id?: string }

export const DEFAULT_SSH_PORT = 22

// Returns a list of problems; empty means valid.
export function validateDevice(input: unknown): string[] {
  const errors: string[] = []
  if (typeof input !== 'object' || input === null) return ['Device must be an object']
  const d = input as Record<string, unknown>

  if (d.id !== undefined && (typeof d.id !== 'string' || d.id === '')) errors.push('Invalid id')
  if (!isNonEmptyString(d.name)) errors.push('Name is required')
  if (!isNonEmptyString(d.host)) errors.push('Host is required')
  else if (/\s/.test(d.host)) errors.push('Host must not contain spaces')
  if (!Number.isInteger(d.port) || (d.port as number) < 1 || (d.port as number) > 65535) {
    errors.push('Port must be a whole number from 1 to 65535')
  }
  if (!isNonEmptyString(d.username)) errors.push('Username is required')

  const auth = d.auth as Record<string, unknown> | undefined
  if (typeof auth !== 'object' || auth === null) errors.push('Auth method is required')
  else if (auth.type === 'key') {
    if (!isNonEmptyString(auth.keyPath)) errors.push('Key file path is required')
  } else if (auth.type !== 'password') errors.push('Unknown auth method')
  if (auth && [auth.password, auth.passphrase].some((v) => v !== undefined && typeof v !== 'boolean')) {
    errors.push('Invalid auth options')
  }

  return errors
}

// Copies only known fields, trimming strings, so extra or hostile fields
// coming over IPC are never persisted.
export function normalizeDevice(input: DeviceInput, id: string): Device {
  const auth = withExtras(
    input.auth.type === 'key' ? { type: 'key', keyPath: input.auth.keyPath.trim() } : { type: 'password' },
    extraSecrets(input.auth)
  )
  return {
    id,
    name: input.name.trim(),
    host: input.host.trim(),
    port: input.port,
    username: input.username.trim(),
    auth
  }
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim() !== ''
}
