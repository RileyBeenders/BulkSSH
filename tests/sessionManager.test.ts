import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import type { DeviceAuth } from '@shared/device'
import type { SessionStatusEvent } from '@shared/session'
import { CredentialStore } from '../src/main/credentialStore'
import { DeviceStore } from '../src/main/deviceStore'
import { KnownHosts } from '../src/main/knownHosts'
import { SessionManager, type SessionManagerDeps } from '../src/main/sessionManager'
import { generateKeys, startTestServer, waitFor, type LoginStep, type TestServer } from './helpers/sshServer'
import { fakeCipher } from './stores.test'

let dir: string
let server: TestServer | null
let devices: DeviceStore
let knownHosts: KnownHosts
let statuses: SessionStatusEvent[]
let output: string
let confirmHostKey: Mock<SessionManagerDeps['confirmHostKey']>
let manager: SessionManager

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'bulkssh-session-'))
  server = null
  devices = new DeviceStore(join(dir, 'devices.json'))
  knownHosts = new KnownHosts(join(dir, 'known_hosts.json'))
  statuses = []
  output = ''
  confirmHostKey = vi.fn<SessionManagerDeps['confirmHostKey']>(async () => true)
  manager = new SessionManager({
    devices,
    knownHosts,
    confirmHostKey,
    onStatus: (e) => statuses.push(e),
    onData: (e) => (output += Buffer.from(e.data).toString())
  })
})

afterEach(async () => {
  manager.closeAll()
  await server?.close()
  rmSync(dir, { recursive: true, force: true })
})

function addDevice(port: number, auth: DeviceAuth = { type: 'password' }) {
  return devices.save({ name: 'test', host: '127.0.0.1', port, username: 'alice', auth })
}

const statusList = (id: string): string[] => statuses.filter((s) => s.deviceId === id).map((s) => s.status)

describe('SessionManager with password auth', () => {
  it('connects, streams output, sends input and resizes', async () => {
    server = await startTestServer({ username: 'alice', password: 's3cret' })
    const device = addDevice(server.port)

    const result = await manager.connect({ deviceId: device.id, secrets: { password: 's3cret' }, cols: 100, rows: 30 })
    expect(result).toEqual({ ok: true })
    expect(statusList(device.id)).toEqual(['connecting', 'connected'])
    expect(server.ptys[0]).toMatchObject({ cols: 100, rows: 30, term: 'xterm-256color' })

    await waitFor(() => output.includes('welcome'))
    manager.write(device.id, 'ls')
    await waitFor(() => output.includes('echo:ls'))

    manager.resize(device.id, 120, 40)
    await waitFor(() => server!.resizes.length === 1)
    expect(server.resizes[0]).toMatchObject({ cols: 120, rows: 40 })

    manager.close(device.id)
    await waitFor(() => statusList(device.id).at(-1) === 'closed')
  })

  it('asks to trust an unknown host key once, then remembers it', async () => {
    server = await startTestServer({ username: 'alice', password: 'pw' })
    const device = addDevice(server.port)

    await manager.connect({ deviceId: device.id, secrets: { password: 'pw' }, cols: 80, rows: 24 })
    expect(confirmHostKey).toHaveBeenCalledTimes(1)
    const [info, check] = confirmHostKey.mock.calls[0]
    expect(check).toEqual({ result: 'unknown' })
    expect(info).toMatchObject({ host: '127.0.0.1', port: server.port, algorithm: 'ssh-ed25519' })
    expect(info.fingerprint).toMatch(/^SHA256:[A-Za-z0-9+/]{43}$/)

    manager.close(device.id)
    await waitFor(() => statusList(device.id).at(-1) === 'closed')
    expect(await manager.connect({ deviceId: device.id, secrets: { password: 'pw' }, cols: 80, rows: 24 })).toEqual({ ok: true })
    expect(confirmHostKey).toHaveBeenCalledTimes(1)
  })

  it('refuses to connect when the host key is not trusted', async () => {
    server = await startTestServer({ username: 'alice', password: 'pw' })
    const device = addDevice(server.port)
    confirmHostKey.mockResolvedValueOnce(false)

    const result = await manager.connect({ deviceId: device.id, secrets: { password: 'pw' }, cols: 80, rows: 24 })
    expect(result).toMatchObject({ ok: false, message: 'Host key was not trusted' })
    expect(knownHosts.check({ host: '127.0.0.1', port: server.port, algorithm: '', fingerprint: '' }).result).toBe(
      'unknown'
    )
  })

  it('reports a changed host key to the user', async () => {
    server = await startTestServer({ username: 'alice', password: 'pw' })
    const device = addDevice(server.port)
    knownHosts.trust({ host: '127.0.0.1', port: server.port, algorithm: 'ssh-ed25519', fingerprint: 'SHA256:old' })
    confirmHostKey.mockResolvedValueOnce(false)

    const result = await manager.connect({ deviceId: device.id, secrets: { password: 'pw' }, cols: 80, rows: 24 })
    expect(result.ok).toBe(false)
    expect(confirmHostKey.mock.calls[0][1]).toMatchObject({ result: 'changed', previous: { fingerprint: 'SHA256:old' } })
  })

  it('reports a wrong password and asks for it again', async () => {
    server = await startTestServer({ username: 'alice', password: 'right' })
    const device = addDevice(server.port)

    const result = await manager.connect({ deviceId: device.id, secrets: { password: 'wrong' }, cols: 80, rows: 24 })
    expect(result).toEqual({ ok: false, message: 'Authentication failed', needsSecret: true })
    expect(statusList(device.id)).toEqual(['connecting', 'error'])
  })

  it('asks for a password before connecting when none is given', async () => {
    const device = addDevice(1)
    const result = await manager.connect({ deviceId: device.id, cols: 80, rows: 24 })
    expect(result).toEqual({ ok: false, message: 'Password required', needsSecret: true })
  })

  it('rejects a second connect while connected', async () => {
    server = await startTestServer({ username: 'alice', password: 'pw' })
    const device = addDevice(server.port)
    await manager.connect({ deviceId: device.id, secrets: { password: 'pw' }, cols: 80, rows: 24 })
    const again = await manager.connect({ deviceId: device.id, secrets: { password: 'pw' }, cols: 80, rows: 24 })
    expect(again).toEqual({ ok: false, message: 'Already connected' })
  })

  it('gives a readable error when nothing is listening', async () => {
    server = await startTestServer({ username: 'alice', password: 'pw' })
    const port = server.port
    await server.close()
    server = null
    const device = addDevice(port)

    const result = await manager.connect({ deviceId: device.id, secrets: { password: 'pw' }, cols: 80, rows: 24 })
    expect(result).toMatchObject({ ok: false, message: `Connection refused by 127.0.0.1:${port}` })
  })
})

describe('SessionManager with key auth', () => {
  it('connects with an unencrypted key', async () => {
    const keys = generateKeys()
    server = await startTestServer({ username: 'alice', publicKey: keys.public })
    const keyPath = join(dir, 'id_test')
    writeFileSync(keyPath, keys.private)
    const device = addDevice(server.port, { type: 'key', keyPath })

    expect(await manager.connect({ deviceId: device.id, cols: 80, rows: 24 })).toEqual({ ok: true })
  })

  it('asks for a passphrase for an encrypted key and checks it', async () => {
    const keys = generateKeys({ passphrase: 'open sesame', cipher: 'aes256-ctr', rounds: 16 })
    server = await startTestServer({ username: 'alice', publicKey: keys.public })
    const keyPath = join(dir, 'id_test_enc')
    writeFileSync(keyPath, keys.private)
    const device = addDevice(server.port, { type: 'key', keyPath })

    expect(await manager.connect({ deviceId: device.id, cols: 80, rows: 24 })).toEqual({
      ok: false,
      message: 'This key needs a passphrase',
      needsSecret: true
    })
    expect(await manager.connect({ deviceId: device.id, secrets: { keyPassphrase: 'nope' }, cols: 80, rows: 24 })).toEqual({
      ok: false,
      message: 'Wrong key passphrase',
      needsSecret: true
    })
    expect(await manager.connect({ deviceId: device.id, secrets: { keyPassphrase: 'open sesame' }, cols: 80, rows: 24 })).toEqual({
      ok: true
    })
  })

  it('reports a missing key file', async () => {
    const device = addDevice(22, { type: 'key', keyPath: join(dir, 'missing') })
    const result = await manager.connect({ deviceId: device.id, cols: 80, rows: 24 })
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining('Cannot read key file') })
  })
})

describe('SessionManager with more than one login step', () => {
  const size = { cols: 80, rows: 24 }
  const passwordThenPassphrase: LoginStep[] = [
    { method: 'keyboard-interactive', questions: [{ prompt: 'Password: ', answer: 'pw' }] },
    { method: 'keyboard-interactive', questions: [{ prompt: 'Passphrase: ', answer: 'phrase' }] }
  ]

  // A key device whose key file has the passphrase "unlock".
  function addKeyDevice(port: number, extras: Partial<Extract<DeviceAuth, { type: 'key' }>> = {}) {
    const keyPath = join(dir, 'id_multi')
    writeFileSync(keyPath, keys.private)
    return addDevice(port, { type: 'key', keyPath, ...extras })
  }
  const keys = generateKeys({ passphrase: 'unlock', cipher: 'aes256-ctr', rounds: 16 })

  it('signs in with a key passphrase and then a password', async () => {
    const steps: LoginStep[] = [{ method: 'publickey' }, { method: 'password' }]
    server = await startTestServer({ username: 'alice', publicKey: keys.public, password: 'pw', steps })
    const device = addKeyDevice(server.port, { password: true })
    const secrets = { keyPassphrase: 'unlock', password: 'pw' }
    expect(await manager.connect({ deviceId: device.id, secrets, ...size })).toEqual({ ok: true })
    // The key passphrase only unlocks the file; it must never reach the server.
    expect(server.received).toEqual(['pw'])
  })

  it('answers a password and a passphrase question, in separate steps or one', async () => {
    const both: LoginStep[] = [
      {
        method: 'keyboard-interactive',
        questions: [
          { prompt: 'Passphrase: ', answer: 'phrase' },
          { prompt: 'Password: ', answer: 'pw' }
        ]
      }
    ]
    for (const steps of [passwordThenPassphrase, both]) {
      const s = (server = await startTestServer({ username: 'alice', steps }))
      const device = addDevice(s.port, { type: 'password', passphrase: true })
      const secrets = { password: 'pw', passphrase: 'phrase' }
      expect(await manager.connect({ deviceId: device.id, secrets, ...size })).toEqual({ ok: true })
      manager.close(device.id)
      await s.close()
    }
    server = null
  })

  it('signs in with a password and then a passphrase question', async () => {
    const steps: LoginStep[] = [
      { method: 'password' },
      { method: 'keyboard-interactive', questions: [{ prompt: 'Enter pass phrase:', answer: 'phrase' }] }
    ]
    server = await startTestServer({ username: 'alice', password: 'pw', steps })
    const device = addDevice(server.port, { type: 'password', passphrase: true })
    const secrets = { password: 'pw', passphrase: 'phrase' }
    expect(await manager.connect({ deviceId: device.id, secrets, ...size })).toEqual({ ok: true })
  })

  it('signs in with a key, a password and a passphrase', async () => {
    const steps: LoginStep[] = [{ method: 'publickey' }, ...passwordThenPassphrase]
    server = await startTestServer({ username: 'alice', publicKey: keys.public, steps })
    const device = addKeyDevice(server.port, { password: true, passphrase: true })
    const secrets = { keyPassphrase: 'unlock', password: 'pw', passphrase: 'phrase' }
    expect(await manager.connect({ deviceId: device.id, secrets, ...size })).toEqual({ ok: true })
    expect(server.received).toEqual(['pw', 'phrase'])
  })

  it('says what else the server asks for when it was not given', async () => {
    server = await startTestServer({ username: 'alice', steps: passwordThenPassphrase })
    const device = addDevice(server.port)
    expect(await manager.connect({ deviceId: device.id, secrets: { password: 'pw' }, ...size })).toEqual({
      ok: false,
      message: 'This device also asks for a passphrase',
      needsSecret: true,
      wants: 'passphrase'
    })
    await server.close()

    const steps: LoginStep[] = [{ method: 'publickey' }, { method: 'password' }]
    server = await startTestServer({ username: 'alice', publicKey: keys.public, password: 'pw', steps })
    const keyDevice = addKeyDevice(server.port)
    expect(await manager.connect({ deviceId: keyDevice.id, secrets: { keyPassphrase: 'unlock' }, ...size })).toEqual({
      ok: false,
      message: 'This device also asks for a password',
      needsSecret: true,
      wants: 'password'
    })
  })

  it('uses a single password for a question the server calls a passphrase', async () => {
    const steps: LoginStep[] = [
      { method: 'keyboard-interactive', questions: [{ prompt: 'Passphrase: ', answer: 'pw' }] }
    ]
    server = await startTestServer({ username: 'alice', steps })
    const device = addDevice(server.port)
    expect(await manager.connect({ deviceId: device.id, secrets: { password: 'pw' }, ...size })).toEqual({ ok: true })
  })

  it('quotes an unusual question without its control characters', async () => {
    const steps: LoginStep[] = [
      { method: 'password' },
      { method: 'keyboard-interactive', questions: [{ prompt: '\x1b[31mVerification\x07 code: ', answer: '1' }] }
    ]
    server = await startTestServer({ username: 'alice', password: 'pw', steps })
    const device = addDevice(server.port)
    const result = await manager.connect({ deviceId: device.id, secrets: { password: 'pw' }, ...size })
    expect(result).toMatchObject({ message: 'This device also asks for “[31mVerification code”', wants: 'passphrase' })
  })

  it('asks again when one of the secrets is wrong', async () => {
    server = await startTestServer({ username: 'alice', steps: passwordThenPassphrase })
    const device = addDevice(server.port, { type: 'password', passphrase: true })
    for (const secrets of [
      { password: 'nope', passphrase: 'phrase' },
      { password: 'pw', passphrase: 'nope' }
    ]) {
      expect(await manager.connect({ deviceId: device.id, secrets, ...size })).toEqual({
        ok: false,
        message: 'Authentication failed',
        needsSecret: true
      })
    }
  })

  it('explains that a private key is missing', async () => {
    const steps: LoginStep[] = [{ method: 'password' }, { method: 'publickey' }]
    server = await startTestServer({ username: 'alice', publicKey: keys.public, password: 'pw', steps })
    const device = addDevice(server.port)
    const result = await manager.connect({ deviceId: device.id, secrets: { password: 'pw' }, ...size })
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining('needs a private key'), needsSecret: false })
  })

  it('does not ask for a password when a key alone is refused', async () => {
    server = await startTestServer({ username: 'alice', publicKey: generateKeys().public, password: 'pw' })
    const device = addKeyDevice(server.port)
    const result = await manager.connect({ deviceId: device.id, secrets: { keyPassphrase: 'unlock' }, ...size })
    expect(result).toEqual({ ok: false, message: 'Authentication failed', needsSecret: false })
  })

  it('saves both secrets, reuses them, and forgets both when refused', async () => {
    const credentials = new CredentialStore(join(dir, 'credentials.json'), fakeCipher())
    manager = new SessionManager({
      devices,
      knownHosts,
      confirmHostKey,
      credentials,
      onStatus: (e) => statuses.push(e),
      onData: () => {}
    })
    server = await startTestServer({ username: 'alice', steps: passwordThenPassphrase })
    const device = addDevice(server.port, { type: 'password', passphrase: true })
    const secrets = { password: 'pw', passphrase: 'phrase' }
    expect(await manager.connect({ deviceId: device.id, secrets, remember: true, ...size })).toEqual({ ok: true })
    manager.close(device.id)
    await waitFor(() => statusList(device.id).at(-1) === 'closed')
    expect(await manager.connect({ deviceId: device.id, ...size })).toEqual({ ok: true })
    manager.close(device.id)
    await waitFor(() => statusList(device.id).at(-1) === 'closed')

    credentials.set(device.id, { ...secrets, passphrase: 'old' }, 'password')
    expect(await manager.connect({ deviceId: device.id, ...size })).toMatchObject({
      message: 'The saved sign-in details were rejected; enter them again',
      needsSecret: true
    })
    expect(credentials.has(device.id)).toBe(false)
  })

  it('keeps a saved password when the server only asks for more', async () => {
    const credentials = new CredentialStore(join(dir, 'credentials.json'), fakeCipher())
    manager = new SessionManager({ devices, knownHosts, confirmHostKey, credentials, onStatus: () => {}, onData: () => {} })
    server = await startTestServer({ username: 'alice', steps: passwordThenPassphrase })
    const device = addDevice(server.port)
    credentials.set(device.id, { password: 'pw' }, 'password')
    expect(await manager.connect({ deviceId: device.id, ...size })).toMatchObject({ wants: 'passphrase' })
    expect(credentials.has(device.id)).toBe(true)
  })

  it('reconnects with both secrets after a drop', async () => {
    manager = new SessionManager({
      devices,
      knownHosts,
      confirmHostKey,
      autoReconnect: () => true,
      reconnectDelaysMs: [50],
      onStatus: (e) => statuses.push(e),
      onData: () => {}
    })
    server = await startTestServer({ username: 'alice', steps: passwordThenPassphrase })
    const device = addDevice(server.port, { type: 'password', passphrase: true })
    await manager.connect({ deviceId: device.id, secrets: { password: 'pw', passphrase: 'phrase' }, ...size })
    server.dropAll()
    await waitFor(() => statusList(device.id).filter((s) => s === 'connected').length === 2)
  })
})

describe('SessionManager mirroring and broadcast', () => {
  async function connectTwo() {
    server = await startTestServer({ username: 'alice', password: 'pw' })
    const a = addDevice(server.port)
    const b = addDevice(server.port)
    await manager.connect({ deviceId: a.id, secrets: { password: 'pw' }, cols: 80, rows: 24 })
    await manager.connect({ deviceId: b.id, secrets: { password: 'pw' }, cols: 80, rows: 24 })
    return { a, b }
  }

  it('writes the same input to several devices and skips unknown ones', async () => {
    const outputs: Record<string, string> = {}
    manager = new SessionManager({
      devices,
      knownHosts,
      confirmHostKey,
      onStatus: () => {},
      onData: (e) => (outputs[e.deviceId] = (outputs[e.deviceId] ?? '') + Buffer.from(e.data).toString())
    })
    const { a, b } = await connectTwo()
    manager.writeMany([a.id, b.id, 'not-a-device', a.id], 'pwd')
    await waitFor(() => !!outputs[a.id]?.includes('echo:pwd') && !!outputs[b.id]?.includes('echo:pwd'))
    // Duplicate ids are written once.
    expect(outputs[a.id].match(/echo:pwd/g)).toHaveLength(1)
  })

  it('runs a command and returns output and exit code', async () => {
    const { a } = await connectTwo()
    const result = await manager.exec(a.id, 'uptime', 5000)
    expect(result).toMatchObject({ ok: true, code: 0, output: 'ran:uptime', truncated: false })
  })

  it('reports non-zero exit codes and includes stderr', async () => {
    const { a } = await connectTwo()
    const result = await manager.exec(a.id, 'exit 3', 5000)
    expect(result).toMatchObject({ ok: true, code: 3 })
    expect(result.ok && result.output).toContain('bye')
    expect(result.ok && result.output).toContain('oops')
  })

  it('truncates very large output', async () => {
    const { a } = await connectTwo()
    const result = await manager.exec(a.id, 'big 100000', 5000)
    expect(result.ok && result.output.length).toBe(64 * 1024)
    expect(result.ok && result.truncated).toBe(true)
  })

  it('times out one device without affecting the others', async () => {
    const { a, b } = await connectTwo()
    const [slow, fast] = await Promise.all([manager.exec(a.id, 'hang', 300), manager.exec(b.id, 'uptime', 5000)])
    expect(slow).toMatchObject({ ok: false, message: 'Timed out after 0 s' })
    expect(fast).toMatchObject({ ok: true, code: 0 })
    // The interactive shell of the timed-out device still works.
    manager.write(a.id, 'still-here')
    await waitFor(() => output.includes('echo:still-here'))
  })

  it('reports devices that are not connected', async () => {
    const device = addDevice(1)
    expect(await manager.exec(device.id, 'uptime', 5000)).toEqual({ ok: false, message: 'Not connected', durationMs: 0 })
  })
})

describe('SessionManager saved credentials', () => {
  let credentials: CredentialStore
  beforeEach(() => {
    credentials = new CredentialStore(join(dir, 'credentials.json'), fakeCipher())
    manager = new SessionManager({
      devices,
      knownHosts,
      confirmHostKey,
      credentials,
      onStatus: (e) => statuses.push(e),
      onData: (e) => (output += Buffer.from(e.data).toString())
    })
  })

  it('saves the password only after a successful login when asked to', async () => {
    server = await startTestServer({ username: 'alice', password: 'pw' })
    const device = addDevice(server.port)
    await manager.connect({ deviceId: device.id, secrets: { password: 'wrong' }, remember: true, cols: 80, rows: 24 })
    expect(credentials.has(device.id)).toBe(false)
    await manager.connect({ deviceId: device.id, secrets: { password: 'pw' }, remember: true, cols: 80, rows: 24 })
    expect(credentials.get(device.id, 'password')).toEqual({ password: 'pw' })
  })

  it('connects with the saved password when none is given', async () => {
    server = await startTestServer({ username: 'alice', password: 'pw' })
    const device = addDevice(server.port)
    credentials.set(device.id, { password: 'pw' }, 'password')
    expect(await manager.connect({ deviceId: device.id, cols: 80, rows: 24 })).toEqual({ ok: true })
  })

  it('forgets a saved password the device rejects and asks again', async () => {
    server = await startTestServer({ username: 'alice', password: 'new-pw' })
    const device = addDevice(server.port)
    credentials.set(device.id, { password: 'old-pw' }, 'password')
    expect(await manager.connect({ deviceId: device.id, cols: 80, rows: 24 })).toEqual({
      ok: false,
      message: 'The saved password was rejected; enter it again',
      needsSecret: true
    })
    expect(credentials.has(device.id)).toBe(false)
  })

  it('forgets the saved secret when remember is turned off', async () => {
    server = await startTestServer({ username: 'alice', password: 'pw' })
    const device = addDevice(server.port)
    credentials.set(device.id, { password: 'pw' }, 'password')
    await manager.connect({ deviceId: device.id, secrets: { password: 'pw' }, remember: false, cols: 80, rows: 24 })
    expect(credentials.has(device.id)).toBe(false)
  })

  it('saves and reuses an encrypted key passphrase', async () => {
    const keys = generateKeys({ passphrase: 'phrase', cipher: 'aes256-ctr', rounds: 16 })
    server = await startTestServer({ username: 'alice', publicKey: keys.public })
    const keyPath = join(dir, 'id_enc')
    writeFileSync(keyPath, keys.private)
    const device = addDevice(server.port, { type: 'key', keyPath })
    await manager.connect({ deviceId: device.id, secrets: { keyPassphrase: 'phrase' }, remember: true, cols: 80, rows: 24 })
    manager.close(device.id)
    await waitFor(() => statusList(device.id).at(-1) === 'closed')
    expect(await manager.connect({ deviceId: device.id, cols: 80, rows: 24 })).toEqual({ ok: true })
  })
})

describe('SessionManager auto-reconnect', () => {
  let reconnect = true
  beforeEach(() => {
    reconnect = true
    manager = new SessionManager({
      devices,
      knownHosts,
      confirmHostKey,
      autoReconnect: () => reconnect,
      reconnectDelaysMs: [50, 50, 50],
      onStatus: (e) => statuses.push(e),
      onData: (e) => (output += Buffer.from(e.data).toString())
    })
  })

  it('reconnects with the same password after the connection drops', async () => {
    server = await startTestServer({ username: 'alice', password: 'pw' })
    const device = addDevice(server.port)
    await manager.connect({ deviceId: device.id, secrets: { password: 'pw' }, cols: 80, rows: 24 })
    server.dropAll()
    await waitFor(() => statusList(device.id).filter((s) => s === 'connected').length === 2)
    expect(statusList(device.id)).toEqual(['connecting', 'connected', 'reconnecting', 'connecting', 'connected'])
    expect(statuses.at(-1)?.message).toBe('Reconnected after 1 attempt')
    manager.write(device.id, 'back')
    await waitFor(() => output.includes('echo:back'))
  })

  it('gives up after the last attempt and says why', async () => {
    server = await startTestServer({ username: 'alice', password: 'pw' })
    const device = addDevice(server.port)
    await manager.connect({ deviceId: device.id, secrets: { password: 'pw' }, cols: 80, rows: 24 })
    // Stop listening (retries are refused), then drop the open connection.
    const closed = server.close()
    server.dropAll()
    await closed
    server = null
    await waitFor(() => statusList(device.id).at(-1) === 'error', 5000)
    expect(statuses.at(-1)?.message).toMatch(/^Could not reconnect after 3 attempts: Connection refused/)
    expect(statusList(device.id).filter((s) => s === 'reconnecting')).toHaveLength(3)
  })

  it('does not reconnect after a user disconnect, or when turned off', async () => {
    server = await startTestServer({ username: 'alice', password: 'pw' })
    const device = addDevice(server.port)
    await manager.connect({ deviceId: device.id, secrets: { password: 'pw' }, cols: 80, rows: 24 })
    manager.close(device.id)
    await waitFor(() => statusList(device.id).at(-1) === 'closed')

    reconnect = false
    await manager.connect({ deviceId: device.id, secrets: { password: 'pw' }, cols: 80, rows: 24 })
    server.dropAll()
    await waitFor(() => statusList(device.id).at(-1) === 'closed')
    await new Promise((r) => setTimeout(r, 200))
    expect(statusList(device.id)).not.toContain('reconnecting')
  })

  it('cancels a pending reconnect on disconnect', async () => {
    manager = new SessionManager({
      devices,
      knownHosts,
      confirmHostKey,
      autoReconnect: () => true,
      reconnectDelaysMs: [300],
      onStatus: (e) => statuses.push(e),
      onData: () => {}
    })
    server = await startTestServer({ username: 'alice', password: 'pw' })
    const device = addDevice(server.port)
    await manager.connect({ deviceId: device.id, secrets: { password: 'pw' }, cols: 80, rows: 24 })
    server.dropAll()
    await waitFor(() => statusList(device.id).at(-1) === 'reconnecting')
    manager.close(device.id)
    expect(statuses.at(-1)).toMatchObject({ status: 'closed', message: 'Reconnect cancelled' })
    await new Promise((r) => setTimeout(r, 450))
    expect(statusList(device.id).at(-1)).toBe('closed')
  })
})

describe('SessionManager snapshot', () => {
  it('lists live sessions so a reloaded window can show them', async () => {
    server = await startTestServer({ username: 'alice', password: 'pw' })
    const a = addDevice(server.port)
    const b = addDevice(server.port)
    await manager.connect({ deviceId: a.id, secrets: { password: 'pw' }, cols: 80, rows: 24 })
    expect(manager.snapshot()).toEqual([{ deviceId: a.id, status: 'connected' }])
    expect(manager.snapshot().some((e) => e.deviceId === b.id)).toBe(false)
  })
})
