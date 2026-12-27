// What the updater is doing. The main process owns this; the UI only shows it.
export type UpdateState =
  // Not checked yet.
  | { phase: 'idle' }
  | { phase: 'checking' }
  | {
      phase: 'ready'
      // The version to move to when staying up to date; null when already there.
      latest: string | null
      // Everything that can be installed, newest first. Betas only if opted in.
      versions: string[]
      // This copy can't replace itself (portable exe): installing opens the
      // version's download page instead.
      manual: boolean
      // Found by the check at start, and not skipped: ask about `latest` now.
      ask: boolean
    }
  | { phase: 'downloading'; version: string; percent: number }
  // Downloaded; the app is about to close and run the installer.
  | { phase: 'installing'; version: string }
  | { phase: 'error'; message: string }
