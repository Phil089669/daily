import './data/authCallback.ts'
import './index.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerServiceWorker } from './app/pwa'
import { Root } from './app/Root.tsx'
import { SessionProvider } from './app/session.tsx'

registerServiceWorker()
// iOS Safari only applies :active styles when the page listens for touches; the press feedback depends on it.
document.addEventListener('touchstart', () => {}, { passive: true })
// Ask the browser to keep the local database when storage runs low; it may hold changes not yet uploaded.
void navigator.storage?.persist?.()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SessionProvider>
      <Root />
    </SessionProvider>
  </StrictMode>,
)
