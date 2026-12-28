import { bridge } from '../bridge'

let loading: Promise<void> | null = null

// Makes the creator theme's fonts available to the page, once.
export function loadCreatorFonts(): Promise<void> {
  return (loading ??= load())
}

async function load(): Promise<void> {
  for (const { family, weight, data } of (await bridge?.creatorFonts().catch(() => [])) ?? []) {
    try {
      // Copied: the bytes may come as a view of a larger buffer.
      document.fonts.add(await new FontFace(family, new Uint8Array(data), { weight }).load())
    } catch (err) {
      console.warn(`Could not use the font ${family}:`, err)
    }
  }
}
