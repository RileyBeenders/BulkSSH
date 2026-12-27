export interface ReleaseNotes {
  version: string
  changes: string[]
}

// Shown once in the "What's new" box after an update. Every released version
// needs an entry (a test checks the one in package.json). Newest first.
export const RELEASE_NOTES: ReleaseNotes[] = [
  {
    version: '2.0.0',
    changes: [
      'Update from inside the app: open Settings (⚙), choose Check for updates, then Update Now.',
      "After an update, this box shows what's new. It appears only once per version."
    ]
  },
  { version: '1.0.0', changes: ['First release.'] }
]

const VERSION = /^(\d+)\.(\d+)\.(\d+)/

export function isVersion(v: unknown): v is string {
  return typeof v === 'string' && VERSION.test(v)
}

// Negative if a is older than b, positive if newer, 0 if equal. Only the
// x.y.z part counts.
export function compareVersions(a: string, b: string): number {
  const [x, y] = [a, b].map((v) => (VERSION.exec(v) ?? ['', '0', '0', '0']).slice(1).map(Number))
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]
}

// Notes for every version after `from`, up to and including `to`, so skipping
// a version doesn't hide its changes.
export function notesBetween(from: string, to: string, notes = RELEASE_NOTES): ReleaseNotes[] {
  return notes.filter((n) => compareVersions(n.version, from) > 0 && compareVersions(n.version, to) <= 0)
}
