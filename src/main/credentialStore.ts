import type { LoginSecrets, SecretKind } from '@shared/device'
import { readJsonFile, writeJsonFile } from './jsonFile'

// Encrypts with a key held by the operating system (Electron safeStorage:
// DPAPI on Windows, Keychain on macOS, libsecret on Linux). Injected so the
// store can be tested without Electron.
export interface Cipher {
  available(): boolean
  encrypt(plain: string): Buffer
  decrypt(encrypted: Buffer): string
}

interface CredentialFile {
  version: 1
  // deviceId -> base64 of the OS-encrypted main secret (the password, or the
  // key passphrase for key devices). Versions before 2.1 only know this one,
  // and people can go back to them, so its meaning must not change.
  secrets: Record<string, string>
  // deviceId -> anything else the server asks for, encrypted the same way.
  extras?: Record<string, LoginSecrets>
}

// Passwords and key passphrases the user chose to remember. Only ciphertext
// is written to disk, and secrets never leave the main process.
export class CredentialStore {
  private secrets: Record<string, string>
  private extras: Record<string, LoginSecrets>

  constructor(
    private readonly path: string,
    private readonly cipher: Cipher
  ) {
    const file = readJsonFile<CredentialFile>(path, { version: 1, secrets: {} })
    this.secrets = typeof file.secrets === 'object' && file.secrets !== null ? { ...file.secrets } : {}
    this.extras = typeof file.extras === 'object' && file.extras !== null ? { ...file.extras } : {}
  }

  available(): boolean {
    return this.cipher.available()
  }

  savedIds(): string[] {
    return [...new Set([...Object.keys(this.secrets), ...Object.keys(this.extras)])]
  }

  has(deviceId: string): boolean {
    return deviceId in this.secrets || deviceId in this.extras
  }

  // Undefined when nothing is saved or it can no longer be decrypted (e.g.
  // the file was copied from another Windows account); such entries are dropped.
  // `main` is which secret the device's main one is.
  get(deviceId: string, main: SecretKind): LoginSecrets | undefined {
    if (!this.has(deviceId) || !this.cipher.available()) return undefined
    const stored: LoginSecrets = { ...this.extras[deviceId] }
    if (deviceId in this.secrets) stored[main] = this.secrets[deviceId]
    try {
      return mapSecrets(stored, (s) => this.cipher.decrypt(Buffer.from(s, 'base64')))
    } catch {
      this.delete(deviceId)
      return undefined
    }
  }

  // Replaces everything saved for the device.
  set(deviceId: string, secrets: LoginSecrets, main: SecretKind): void {
    if (!this.cipher.available()) throw new Error('Secure storage is not available on this system')
    const { [main]: mainValue, ...extras } = mapSecrets(secrets, (s) => this.cipher.encrypt(s).toString('base64'))
    delete this.secrets[deviceId]
    delete this.extras[deviceId]
    if (mainValue !== undefined) this.secrets[deviceId] = mainValue
    if (Object.keys(extras).length > 0) this.extras[deviceId] = extras
    this.persist()
  }

  delete(deviceId: string): void {
    if (!this.has(deviceId)) return
    delete this.secrets[deviceId]
    delete this.extras[deviceId]
    this.persist()
  }

  private persist(): void {
    writeJsonFile(this.path, { version: 1, secrets: this.secrets, extras: this.extras } satisfies CredentialFile)
  }
}

function mapSecrets(secrets: LoginSecrets, fn: (secret: string) => string): LoginSecrets {
  return Object.fromEntries(
    Object.entries(secrets)
      .filter(([, s]) => s !== undefined)
      .map(([kind, s]) => [kind, fn(s)])
  )
}
