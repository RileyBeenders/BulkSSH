import type { UpdateState } from '@shared/update'
import { compareVersions, isBeta } from '@shared/version'

// The parts of GitHub and electron-updater the app uses, so the logic below
// can be tested without Electron (see updateEngine.ts for the real ones).
export interface UpdateEngine {
  // Every installable version, stable and beta, newest first.
  listVersions(): Promise<string[]>
  // Downloads and verifies one version's installer.
  download(version: string, onPercent: (percent: number) => void): Promise<void>
  // Quits, runs the installer and reopens the app.
  installAndRestart(): void
  // Problems after installAndRestart, e.g. the installer could not be started.
  onError(listener: (err: Error) => void): void
}

export interface UpdaterDeps {
  engine: UpdateEngine
  currentVersion: string
  // The "Opt into betas" setting.
  betas: () => boolean
  // The newest version the user doesn't want to be asked about at start.
  skipped: () => string | null
  setSkipped: (version: string) => void
  // False when running from source: there is no installed app to update.
  packaged: boolean
  // The portable exe has no installer, so it can only point to the download.
  portable: boolean
  openDownloadPage: (version: string) => void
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

  // `atStart`: the automatic check when the app opens. It may ask about what it
  // finds, and stays silent when it can't check (offline, for example).
  async check(atStart = false): Promise<void> {
    if (this.busy()) return
    if (!this.deps.packaged) {
      if (atStart) return
      return this.set({ phase: 'error', message: 'Updates only work in the installed app, not when running from source.' })
    }
    this.set({ phase: 'checking' })
    try {
      const all = await this.deps.engine.listVersions()
      const versions = this.deps.betas() ? all : all.filter((v) => !isBeta(v))
      const newest = versions[0]
      const latest = newest && compareVersions(newest, this.deps.currentVersion) > 0 ? newest : null
      const skipped = this.deps.skipped()
      this.set({
        phase: 'ready',
        latest,
        versions,
        manual: this.deps.portable,
        ask: atStart && latest !== null && (skipped === null || compareVersions(latest, skipped) > 0)
      })
    } catch (err) {
      if (atStart) {
        console.error('Update check at start failed:', err)
        return this.set({ phase: 'idle' })
      }
      const status = (err as { status?: unknown } | null)?.status
      this.fail(
        status === 403 || status === 429
          ? 'GitHub is limiting update checks from your network. Try again in an hour.'
          : "Couldn't check for updates. Check your internet connection and try again.",
        err
      )
    }
  }

  // "Later": stop asking until the next start.
  later(): void {
    if (this.state.phase === 'ready' && this.state.ask) this.set({ ...this.state, ask: false })
  }

  // "Skip this release": don't ask about it again; a newer one still asks.
  // It stays available in Settings.
  skip(): void {
    if (this.state.phase !== 'ready' || !this.state.latest) return
    this.deps.setSkipped(this.state.latest)
    this.later()
  }

  // Forgets the last check, e.g. because "Opt into betas" changed what it
  // should have listed.
  reset(): void {
    if (!this.busy()) this.set({ phase: 'idle' })
  }

  // Installs a version from the last check: a newer one, or an older one to
  // go back to. Anything else is ignored.
  async install(version: string): Promise<void> {
    if (this.state.phase !== 'ready') return
    if (!this.state.versions.includes(version) || version === this.deps.currentVersion) return
    // Going back is deliberate, so don't ask to undo it at the next start.
    const current = this.deps.currentVersion
    const newest = this.state.versions[0]
    const skip =
      compareVersions(version, current) < 0 ? (compareVersions(newest, current) > 0 ? newest : current) : null
    if (this.state.manual) {
      this.later()
      return this.deps.openDownloadPage(version)
    }
    this.set({ phase: 'downloading', version, percent: 0 })
    try {
      await this.deps.engine.download(version, (percent) => {
        const whole = Math.min(100, Math.max(0, Math.floor(percent)))
        // Progress arrives many times a second; only pass on visible changes.
        if (this.state.phase === 'downloading' && this.state.percent !== whole) {
          this.set({ phase: 'downloading', version, percent: whole })
        }
      })
    } catch (err) {
      return this.fail(
        (err as { code?: unknown } | null)?.code === 'ERR_CHECKSUM_MISMATCH'
          ? 'The download was damaged, so nothing was installed. Try again.'
          : 'The download failed, so nothing was installed. Check your internet connection and try again.',
        err
      )
    }
    if (skip) this.deps.setSkipped(skip)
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
