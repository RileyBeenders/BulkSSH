import { autoUpdater } from 'electron-updater'
import type { UpdateEngine } from './updater'

// Updates come from the GitHub releases of the repo named in
// electron-builder.yml (`publish`). Each release needs latest.yml next to the
// installer: it holds the version and the SHA-512 the download must match.
export function createUpdateEngine(): UpdateEngine {
  // Nothing is downloaded or installed until the user asks for it.
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = false
  autoUpdater.disableWebInstaller = true

  return {
    async check() {
      const result = await autoUpdater.checkForUpdates()
      return result?.isUpdateAvailable ? result.updateInfo.version : null
    },
    async download(onPercent) {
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
