import './lib/storageGuard'
import { Capacitor } from '@capacitor/core'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { WidgetWall } from './widgets/WidgetSettings'
import { PROUD, STILL } from './components/lumo/poses'
import { LumoFace } from './components/lumo/LumoFace'
import { LumoWall, PoseWall } from './components/lumo/LumoWall'
import { BODY_NAMES } from './store/lumoStore'
import { dehydrateOptions, persistMaxAge, persister, queryClient } from './api/queries'
import './index.css'
import { initTheme } from './theme/themes'
import { loadSecret } from './native/secret'
import { ErrorBoundary } from './components/ErrorBoundary'

// Fehler außerhalb von React sichtbar machen (landen in logcat als Capacitor/Console)
window.addEventListener('error', (e) => console.error('FH-ERROR', e.message, e.filename, e.lineno))
window.addEventListener('unhandledrejection', (e) => console.error('FH-REJECT', String((e.reason as Error)?.stack ?? e.reason)))

initTheme()

const render = () => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
    <PersistQueryClientProvider client={queryClient} persistOptions={{ persister, maxAge: persistMaxAge, dehydrateOptions }}>
      {location.search.includes('poses') ? <PoseWall stage={Number(new URLSearchParams(location.search).get('poses') || 4) - 1} /> : location.search.includes('lumoextras') ? <LumoWall /> : location.search.includes('appicon') ? <div id="appicon" style={{ width: 1024, height: 1024, display: 'grid', placeItems: 'center' }}><LumoFace size={Number(new URLSearchParams(location.search).get('appicon')) || 600} stage={Number(new URLSearchParams(location.search).get('stage') ?? 6)} mood="happy" outfit="headband" extra="none" pose={PROUD} /></div> : location.search.includes('wall') ? <WidgetWall /> : location.search.includes('lumos') ? <div className="grid grid-cols-6 gap-2 bg-bg p-4">{BODY_NAMES.map((n, i) => <div key={n} className="flex flex-col items-center gap-1"><LumoFace size={140} stage={i} pose={i >= 5 ? PROUD : STILL} /><span className="text-center text-sm text-text">{i + 1}. {n}</span></div>)}</div> : <App />}
    </PersistQueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
)
// der API-Key muss vor den Abfragen da sein; antwortet das Gerät nicht, startet die App nach 3 s trotzdem
void Promise.race([loadSecret(), new Promise((ok) => setTimeout(ok, 3000))]).finally(render)

// Service Worker nur im Browser (https), nicht in der Capacitor-App
if ('serviceWorker' in navigator && location.protocol === 'https:' && !Capacitor.isNativePlatform()) {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}
