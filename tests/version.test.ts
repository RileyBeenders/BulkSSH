import { describe, expect, it } from 'vitest'
import { parseReleases } from '../src/main/releases'
import { compareVersions, displayVersion, isVersion, tagOfVersion, versionOfTag } from '../src/shared/version'

describe('versions', () => {
  it('orders versions as numbers, with a beta just before its stable release', () => {
    const sorted = ['2.1.0', '2.0.9', '2.10.0-beta', '2.1.0-beta', '2.9.9'].sort(compareVersions)
    expect(sorted).toEqual(['2.0.9', '2.1.0-beta', '2.1.0', '2.9.9', '2.10.0-beta'])
    expect(compareVersions('2.0.0', '2.0.0')).toBe(0)
  })

  it('maps tags to versions and back', () => {
    for (const [tag, version] of [['v2.1.0', '2.1.0'], ['beta-v2.1.0', '2.1.0-beta']]) {
      expect(versionOfTag(tag)).toBe(version)
      expect(tagOfVersion(version)).toBe(tag)
      expect(isVersion(version)).toBe(true)
    }
    for (const tag of ['2.1.0', 'beta-2.1.0', 'v2.1', 'v2.1.0-rc1', 'v2.1.0/../x', 'nightly', null, 3]) {
      expect(versionOfTag(tag)).toBeNull()
    }
    expect(displayVersion('2.1.0-beta')).toBe('2.1.0 beta')
  })
})

describe('parseReleases', () => {
  const release = (tag_name: string, extra: object = {}): object => ({
    tag_name,
    draft: false,
    assets: [{ name: `${tag_name}.exe` }, { name: 'latest.yml' }],
    ...extra
  })

  it('lists installable releases, newest first', () => {
    const list = [
      release('v2.0.0'),
      release('beta-v2.1.0', { prerelease: true }),
      release('v2.0.1'),
      release('v3.0.0', { draft: true }),
      release('v1.0.0', { assets: [{ name: 'BulkSSH-Setup-1.0.0.exe' }] }),
      release('docs-1'),
      null
    ]
    expect(parseReleases(list)).toEqual(['2.1.0-beta', '2.0.1', '2.0.0'])
  })

  it('rejects anything that is not a list', () => {
    expect(() => parseReleases({ message: 'rate limited' })).toThrow()
  })
})
