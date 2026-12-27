import { net } from 'electron'
import { autoUpdater } from 'electron-updater'
import { isBeta, tagOfVersion } from '@shared/version'
import { parseReleases, RELEASES_API, RELEASES_PAGE } from './releases'
import type { UpdateEngine } from './updater'

const LIST_TIMEOUT_MS = 20_000

// Versions come from the GitHub release list. electron-updater then installs
// the chosen one from that release's own files: latest.yml there holds the
// version and the SHA-512 the download must match.
export function createUpdateEngine(): UpdateEngine {
  // Nothing is downloaded or installed until the user asks for it.
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = false
  autoUpdater.disableWebInstaller = true
  // Going back to an older version is a choice the UI offers.
  autoUpdater.allowDowngrade = true

  return {
    async listVersions() {
      const res = await net.fetch(RELEASES_API, {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
        credentials: 'omit',
        signal: AbortSignal.timeout(LIST_TIMEOUT_MS)
      })
      if (!res.ok) throw Object.assign(new Error(`GitHub answered ${res.status}`), { status: res.status })
      return parseReleases(await res.json())
    },
    async download(version, onPercent) {
      autoUpdater.setFeedURL({
        provider: 'generic',
        url: `${RELEASES_PAGE}/download/${tagOfVersion(version)}`,
        // GitHub's file storage doesn't support several ranges per request.
        useMultipleRangeRequest: false
      })
      // Partial downloads find the old version's block list by swapping version
      // numbers in the URL, which can't work for a beta tag.
      autoUpdater.disableDifferentialDownload = isBeta(version)
      const result = await autoUpdater.checkForUpdates()
      if (!result?.isUpdateAvailable || result.updateInfo.version !== version) {
        throw new Error(`Release ${version} contains version ${result?.updateInfo.version ?? 'unknown'}`)
      }
      const listener = (p: { percent: number }): void => onPercent(p.percent)
      autoUpdater.on('download-progress', listener)
      try {
        await autoUpdater.downloadUpdate()
      } finally {
        autoUpdater.off('download-progress', listener)
      }
    },
    // Silent (the user already chose the folder when installing), then reopen.
    installAndRestart: () => autoUpdater.quitAndInstall(true, true),
    onError: (listener) => void autoUpdater.on('error', listener)
  }
}
