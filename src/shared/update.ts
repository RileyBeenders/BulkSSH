// What the updater is doing. The main process owns this; the UI only shows it.
export type UpdateState =
  | { phase: 'idle' }
  | { phase: 'checking' }
  // Already on the newest version.
  | { phase: 'current' }
  // `manual`: this copy can't replace itself (portable exe), so "Update Now"
  // opens the download page instead.
  | { phase: 'available'; version: string; manual: boolean }
  | { phase: 'downloading'; version: string; percent: number }
  // Downloaded; the app is about to close and run the installer.
  | { phase: 'installing'; version: string }
  | { phase: 'error'; message: string }
