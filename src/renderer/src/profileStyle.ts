import { useSyncExternalStore } from 'react'
import { readableOn, type Corners, type Palette, type UiProfile } from '@shared/profile'
import { fontStack } from '@shared/terminalTheme'
import { applyTerminalOptions } from './terminals'

const CORNERS: Record<Corners, Record<string, string>> = {
  round: { '--r-sm': '8px', '--r': '11px', '--r-lg': '18px', '--pill': '999px' },
  soft: { '--r-sm': '6px', '--r': '7px', '--r-lg': '10px', '--pill': '7px' },
  square: { '--r-sm': '2px', '--r': '2px', '--r-lg': '3px', '--pill': '2px' }
}

// Technical keeps its cards tight next to round buttons.
const TIGHT_CARDS = { '--r-sm': '5px', '--r': '8px', '--r-lg': '8px' }

const sheet = new CSSStyleSheet()

const seeds = (p: Palette): Record<string, string> => ({
  '--accent': p.accent,
  '--action': p.action,
  '--paper': p.background,
  '--white': p.surface,
  '--ink': p.text,
  '--on-action': readableOn(p.action)
})

const block = (vars: Record<string, string>): string =>
  `:root[data-style]{${Object.entries(vars)
    .map(([k, v]) => `${k}:${v}`)
    .join(';')}}`

// Puts a profile's look on the page and the terminals. Everything here is
// CSS variables and attributes that styles.css reads; nothing changes what the
// app does. `creator` adds the touches only the creator theme has.
export function applyProfile(profile: UiProfile, creator = false): void {
  const { light, dark, layout } = profile
  const own = profile.font && fontStack(profile.font, 'system-ui, sans-serif')
  const font: Record<string, string> = own ? { '--font': own, '--display': own } : {}
  const corners = {
    ...CORNERS[profile.corners],
    ...(profile.style === 'technical' && profile.corners === 'round' ? TIGHT_CARDS : {})
  }
  sheet.replaceSync(
    block({ ...seeds(light), ...corners, ...font, '--sidebar': `${layout.sidebarWidth}px` }) +
      `@media (prefers-color-scheme: dark){${block(seeds(dark))}}`
  )
  if (!document.adoptedStyleSheets.includes(sheet)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]

  const root = document.documentElement
  root.dataset.style = profile.style
  root.dataset.density = layout.density
  root.toggleAttribute('data-creator', creator)
  applyTerminalOptions(profile.terminal, profile.interaction)
}

const dark = window.matchMedia('(prefers-color-scheme: dark)')

export const isDark = (): boolean => dark.matches

// Whether the page is dark now, kept up to date.
export const useDark = (): boolean =>
  useSyncExternalStore((changed) => {
    dark.addEventListener('change', changed)
    return () => dark.removeEventListener('change', changed)
  }, isDark)

// Waits until the page is dark, or isn't. It asks again and again because no
// change event comes during a view transition. Never for long: Windows may have
// been switched in the meantime, and then it won't happen.
export async function untilDarkIs(wanted: boolean): Promise<void> {
  const giveUp = performance.now() + 400
  while (dark.matches !== wanted && performance.now() < giveUp) await new Promise((resolve) => setTimeout(resolve, 4))
}
