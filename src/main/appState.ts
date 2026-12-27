import { isVersion } from '@shared/version'
import { readJsonFile, writeJsonFile } from './jsonFile'

// What the app remembers between starts that isn't a setting.
export interface AppState {
  // The newest version whose "What's new" notes were handled.
  lastVersion: string | null
  // Don't ask at start about this version or older ones.
  skippedVersion: string | null
}

export class AppStateStore {
  private state: AppState

  constructor(private readonly path: string) {
    const saved = readJsonFile<Partial<Record<keyof AppState, unknown>> | null>(path, null)
    this.state = {
      lastVersion: isVersion(saved?.lastVersion) ? saved.lastVersion : null,
      skippedVersion: isVersion(saved?.skippedVersion) ? saved.skippedVersion : null
    }
  }

  get(): AppState {
    return { ...this.state }
  }

  update(change: Partial<AppState>): void {
    this.state = { ...this.state, ...change }
    writeJsonFile(this.path, this.state)
  }
}
