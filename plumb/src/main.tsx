import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Self-hosted brand type — bundled so typography works fully offline (on-site PWA).
// Albert Sans stands in for Mundial (display), Hanken Grotesk for Area (text).
import '@fontsource-variable/albert-sans'
import '@fontsource-variable/hanken-grotesk'
import './index.css'
import App from './App.tsx'
import { useSurveyStore } from '@/store/useSurveyStore'
import { startSync } from '@/lib/sync'

// Dev-only self-heal: a service worker from a previous production build can get
// stuck precaching an old JS bundle, so source changes never reach the browser.
// In development, unregister any lingering SW and clear its caches on load. This
// is a no-op in production, where the PWA offline cache is intentional.
if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then(regs => {
    if (regs.length) {
      Promise.all(regs.map(r => r.unregister()))
        .then(() => caches?.keys().then(keys => Promise.all(keys.map(k => caches.delete(k)))))
        .then(() => window.location.reload())
    }
  })
}

// Ask the browser to keep this device's projects even when storage runs low or
// the site goes unvisited for a while (Safari's 7-day rule). Browsers decide on
// their own whether to grant it; installed home-screen apps usually get it.
navigator.storage?.persist?.().catch(() => {})

// Read the projects saved on this device, then start syncing with the team.
useSurveyStore.getState().hydrate()
  .catch(err => { console.error('Could not read saved projects', err); useSurveyStore.setState({ hydrated: true }) })
  .then(startSync)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
