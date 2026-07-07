import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Self-hosted Inter — bundled so typography works fully offline (on-site PWA)
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import '@fontsource/inter/800.css'
import './index.css'
import App from './App.tsx'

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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
