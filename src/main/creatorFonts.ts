import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { CreatorFont } from '@shared/creator'

// The creator theme's fonts are free for personal use, but may not be
// published: they are read from a folder on this PC, and are never part of the
// app. Without them the theme uses the fonts named after them in its CSS.
const FONTS = [
  { family: 'Terminal Vision', weight: '400', folder: 'terminal-vision', file: 'TerminalVision.otf' },
  { family: 'NV Monobreach Demo', weight: '400', folder: 'nv-monobreach-demo', file: 'NVMonobreachDemo-Regular.ttf' },
  { family: 'NV Monobreach Demo', weight: '700', folder: 'nv-monobreach-demo', file: 'NVMonobreachDemo-Bold.ttf' }
]
const MAX_BYTES = 4 * 1024 * 1024

// Looks for each font in the given folders, in order, loose or in its own folder.
export async function readCreatorFonts(folders: readonly string[]): Promise<CreatorFont[]> {
  const found = await Promise.all(
    FONTS.map(async ({ family, weight, folder, file }): Promise<CreatorFont | null> => {
      for (const path of folders.flatMap((f) => [join(f, folder, file), join(f, file)])) {
        try {
          if ((await stat(path)).size <= MAX_BYTES) return { family, weight, data: new Uint8Array(await readFile(path)) }
        } catch {
          // Not here.
        }
      }
      return null
    })
  )
  return found.filter((f) => f !== null)
}
