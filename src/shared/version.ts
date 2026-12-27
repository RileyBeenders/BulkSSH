// Versions are x.y.z, or x.y.z-beta for a beta build of x.y.z. On GitHub they
// are tagged vX.Y.Z and beta-vX.Y.Z.
const VERSION = /^(\d+)\.(\d+)\.(\d+)(-beta)?$/
const TAG = /^(beta-)?v(\d+\.\d+\.\d+)$/

export function isVersion(v: unknown): v is string {
  return typeof v === 'string' && VERSION.test(v)
}

export function isBeta(version: string): boolean {
  return version.endsWith('-beta')
}

// The version without the beta marker.
export function baseVersion(version: string): string {
  return version.replace(/-beta$/, '')
}

// Negative if a is older than b, positive if newer, 0 if equal. A beta is
// older than the stable release of the same version.
export function compareVersions(a: string, b: string): number {
  const parts = (v: string): number[] => {
    const m = VERSION.exec(v)
    return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] ? 0 : 1] : [0, 0, 0, 0]
  }
  const [x, y] = [parts(a), parts(b)]
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || x[3] - y[3]
}

// beta-v2.1.0 -> 2.1.0-beta, v2.1.0 -> 2.1.0; null for any other tag.
export function versionOfTag(tag: unknown): string | null {
  const m = typeof tag === 'string' ? TAG.exec(tag) : null
  return m ? `${m[2]}${m[1] ? '-beta' : ''}` : null
}

export function tagOfVersion(version: string): string {
  return `${isBeta(version) ? 'beta-' : ''}v${baseVersion(version)}`
}

// For people: "2.1.0 beta".
export function displayVersion(version: string): string {
  return isBeta(version) ? `${baseVersion(version)} beta` : version
}
