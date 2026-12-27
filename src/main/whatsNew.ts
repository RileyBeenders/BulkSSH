import { compareVersions, isVersion } from '@shared/version'
import { notesBetween, type ReleaseNotes } from '@shared/whatsNew'
import { readJsonFile, writeJsonFile } from './jsonFile'

// The last version without this file; used when an existing user has none.
const BEFORE_TRACKING = '1.0.0'

// Returns the notes to show on this start: only the first start after an
// update has any. The version is recorded straight away, so they never come
// back even if the app is closed with the box still open. A fresh install
// (`existingUser` false) has nothing new to report, and neither does going back
// to an older version or from a beta to its stable release.
export function takeWhatsNew(path: string, version: string, existingUser: boolean): ReleaseNotes[] {
  const saved = readJsonFile<{ lastVersion?: unknown } | null>(path, null)?.lastVersion
  const last = isVersion(saved) ? saved : null
  if (last && compareVersions(version, last) <= 0) return []
  writeJsonFile(path, { lastVersion: version })
  const from = last ?? (existingUser ? BEFORE_TRACKING : null)
  return from ? notesBetween(from, version) : []
}
