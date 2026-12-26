import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { applyThemeImmediate, getInitialTheme } from './theme.ts'
import { initPwaInstallListener, registerServiceWorker } from './pwa.ts'

applyThemeImmediate(getInitialTheme())
initPwaInstallListener()
registerServiceWorker()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
