import { compareVersions, versionOfTag } from '@shared/version'

export const RELEASES_API = 'https://api.github.com/repos/RileyBeenders/BulkSSH/releases?per_page=100'
export const RELEASES_PAGE = 'https://github.com/RileyBeenders/BulkSSH/releases'

// Picks the installable versions out of GitHub's release list, newest first.
// The tag decides what a release is: v2.1.0 is stable, beta-v2.1.0 is a beta,
// anything else is ignored. So are drafts and releases without latest.yml
// (such as 1.0.0), which the updater couldn't verify.
export function parseReleases(json: unknown): string[] {
  if (!Array.isArray(json)) throw new Error('Unexpected release list from GitHub')
  const versions = new Set<string>()
  for (const item of json) {
    if (typeof item !== 'object' || item === null) continue
    const { tag_name, draft, assets } = item as Record<string, unknown>
    const version = versionOfTag(tag_name)
    if (!version || draft === true || !Array.isArray(assets)) continue
    if (assets.some((a: { name?: unknown } | null) => a?.name === 'latest.yml')) versions.add(version)
  }
  return [...versions].sort((a, b) => compareVersions(b, a))
}
