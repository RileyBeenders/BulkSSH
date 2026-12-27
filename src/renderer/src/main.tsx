import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/azeret-mono/wght.css'
import '@fontsource-variable/instrument-sans/wght.css'
import '@xterm/xterm/css/xterm.css'
import { App } from './App'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
