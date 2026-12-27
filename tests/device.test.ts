import { describe, expect, it } from 'vitest'
import { allExtras, normalizeDevice, validateDevice, type DeviceInput } from '@shared/device'

const valid: DeviceInput = {
  name: 'router-1',
  host: '192.168.1.1',
  port: 22,
  username: 'admin',
  auth: { type: 'password' }
}

describe('validateDevice', () => {
  it('accepts a valid password device', () => {
    expect(validateDevice(valid)).toEqual([])
  })

  it('accepts a valid key device', () => {
    expect(validateDevice({ ...valid, auth: { type: 'key', keyPath: 'C:\\keys\\id_ed25519' } })).toEqual([])
  })

  it('reports each missing field', () => {
    const errors = validateDevice({ ...valid, name: ' ', host: '', username: '' })
    expect(errors).toEqual(['Name is required', 'Host is required', 'Username is required'])
  })

  it.each([0, 65536, 22.5, NaN])('rejects port %s', (port) => {
    expect(validateDevice({ ...valid, port })).toContain('Port must be a whole number from 1 to 65535')
  })

  it('rejects hosts with spaces', () => {
    expect(validateDevice({ ...valid, host: 'a b' })).toContain('Host must not contain spaces')
  })

  it('requires a key path for key auth', () => {
    expect(validateDevice({ ...valid, auth: { type: 'key', keyPath: '' } })).toContain(
      'Key file path is required'
    )
  })

  it('rejects unknown auth and non-objects', () => {
    expect(validateDevice({ ...valid, auth: { type: 'telepathy' } })).toContain('Unknown auth method')
    expect(validateDevice(null)).toEqual(['Device must be an object'])
  })
})

describe('normalizeDevice', () => {
  it('trims strings and drops unknown fields', () => {
    const input = { ...valid, name: '  r1 ', password: 'leak', auth: { type: 'password', extra: 1 } }
    expect(normalizeDevice(input as DeviceInput, 'id-1')).toEqual({
      id: 'id-1',
      name: 'r1',
      host: '192.168.1.1',
      port: 22,
      username: 'admin',
      auth: { type: 'password' }
    })
  })

  it('keeps extra login steps that are on, and drops the rest', () => {
    const auth = (a: unknown) => normalizeDevice({ ...valid, auth: a } as DeviceInput, 'x').auth
    expect(auth({ type: 'password', passphrase: true, password: true })).toEqual({ type: 'password', passphrase: true })
    expect(auth({ type: 'key', keyPath: 'k', password: true, passphrase: false })).toEqual({
      type: 'key',
      keyPath: 'k',
      password: true
    })
  })

  it('adds newly found login steps to the known ones', () => {
    expect(allExtras({ type: 'key', keyPath: 'k', passphrase: true }, ['password'])).toEqual(['password', 'passphrase'])
    // A password is a password device's main login, never an extra.
    expect(allExtras({ type: 'password' }, ['password', 'passphrase'])).toEqual(['passphrase'])
  })

  it('never accepts a secret in place of an on/off option', () => {
    const auth = { type: 'password', passphrase: 'open sesame' }
    expect(validateDevice({ ...valid, auth })).toEqual(['Invalid auth options'])
  })
})
