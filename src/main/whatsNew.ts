import { compareVersions } from '@shared/version'
import { notesBetween, type ReleaseNotes } from '@shared/whatsNew'
import type { AppStateStore } from './appState'

// The last version that didn't record its version; used when an existing user
// has none recorded.
const BEFORE_TRACKING = '1.0.0'

// Returns the notes to show on this start: only the first start after an
// update has any. The version is recorded straight away, so they never come
// back even if the app is closed with the box still open. A fresh install
// (`existingUser` false) has nothing new to report, and neither does going back
// to an older version or from a beta to its stable release.
export function takeWhatsNew(appState: AppStateStore, version: string, existingUser: boolean): ReleaseNotes[] {
  const last = appState.get().lastVersion
  if (last && compareVersions(version, last) <= 0) return []
  appState.update({ lastVersion: version })
  const from = last ?? (existingUser ? BEFORE_TRACKING : null)
  return from ? notesBetween(from, version) : []
}
