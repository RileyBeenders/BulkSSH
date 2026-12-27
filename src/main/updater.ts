import type { UpdateState } from '@shared/update'

// The part of electron-updater the app uses, so the logic below can be tested
// without Electron (see updateEngine.ts for the real one).
export interface UpdateEngine {
  // The newer version, or null when this is the newest.
  check(): Promise<string | null>
  // Downloads and verifies the version found by the last check.
  download(onPercent: (percent: number) => void): Promise<void>
  // Quits, runs the installer and reopens the app.
  installAndRestart(): void
  // Problems after installAndRestart, e.g. the installer could not be started.
  onError(listener: (err: Error) => void): void
}

export interface UpdaterDeps {
  engine: UpdateEngine
  // False when running from source: there is no installed app to update.
  packaged: boolean
  // The portable exe has no installer, so it can only point to the download.
  portable: boolean
  openDownloadPage: () => void
  onState: (state: UpdateState) => void
}

export class Updater {
  private state: UpdateState = { phase: 'idle' }

  constructor(private readonly deps: UpdaterDeps) {
    deps.engine.onError((err) => {
      if (this.state.phase !== 'installing') return
      this.fail('The installer could not be started. Try again, or download it from the releases page.', err)
    })
  }

  getState(): UpdateState {
    return this.state
  }

  async check(): Promise<void> {
    if (this.busy()) return
    if (!this.deps.packaged) {
      return this.set({ phase: 'error', message: 'Updates only work in the installed app, not when running from source.' })
    }
    this.set({ phase: 'checking' })
    try {
      const version = await this.deps.engine.check()
      this.set(version ? { phase: 'available', version, manual: this.deps.portable } : { phase: 'current' })
    } catch (err) {
      this.fail(
        errorCode(err) === 'ERR_UPDATER_CHANNEL_FILE_NOT_FOUND'
          ? "The latest release can't be installed from here. Download it from the releases page."
          : "Couldn't check for updates. Check your internet connection and try again.",
        err
      )
    }
  }

  // "Update Now": only does something once a check has found an update.
  async install(): Promise<void> {
    if (this.state.phase !== 'available') return
    const { version, manual } = this.state
    if (manual) return this.deps.openDownloadPage()
    this.set({ phase: 'downloading', version, percent: 0 })
    try {
      await this.deps.engine.download((percent) => {
        const whole = Math.min(100, Math.max(0, Math.floor(percent)))
        // Progress arrives many times a second; only pass on visible changes.
        if (this.state.phase === 'downloading' && this.state.percent !== whole) {
          this.set({ phase: 'downloading', version, percent: whole })
        }
      })
    } catch (err) {
      return this.fail(
        errorCode(err) === 'ERR_CHECKSUM_MISMATCH'
          ? 'The download was damaged, so nothing was installed. Try again.'
          : 'The download failed, so nothing was installed. Check your internet connection and try again.',
        err
      )
    }
    this.set({ phase: 'installing', version })
    this.deps.engine.installAndRestart()
  }

  private busy(): boolean {
    return ['checking', 'downloading', 'installing'].includes(this.state.phase)
  }

  private fail(message: string, err: unknown): void {
    console.error('Update failed:', err)
    this.set({ phase: 'error', message })
  }

  private set(state: UpdateState): void {
    this.state = state
    this.deps.onState(state)
  }
}

function errorCode(err: unknown): unknown {
  return typeof err === 'object' && err !== null ? (err as { code?: unknown }).code : undefined
}
