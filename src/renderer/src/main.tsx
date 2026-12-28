import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist-mono/wght.css'
import '@fontsource-variable/hanken-grotesk/wght.css'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/jetbrains-mono/wght.css'
import '@fontsource-variable/newsreader/wght.css'
import '@xterm/xterm/css/xterm.css'
import { BUILT_IN_PROFILES, DEFAULT_PROFILE_ID } from '@shared/profile'
import { App } from './App'
import { bridge } from './bridge'
import './styles.css'

// Loaded first, so the app never flashes up in another profile's look.
async function start(): Promise<void> {
  const profiles = await bridge?.profiles.get().catch(() => undefined)
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App initialProfiles={profiles ?? { activeId: DEFAULT_PROFILE_ID, mode: null, profiles: BUILT_IN_PROFILES }} />
    </StrictMode>
  )
}

void start()
