import { Capacitor } from '@capacitor/core'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { WidgetWall } from './widgets/WidgetSettings'
import { LumoFace } from './components/lumo/LumoFace'
import { persistMaxAge, persister, queryClient } from './api/queries'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PersistQueryClientProvider client={queryClient} persistOptions={{ persister, maxAge: persistMaxAge }}>
      {location.search.includes('wall') ? <WidgetWall /> : location.search.includes('lumos') ? <div className="flex flex-wrap gap-2 p-3">{Array.from({ length: 12 }, (_, i) => <LumoFace key={i} size={110} stage={i} lively={false} />)}</div> : <App />}
    </PersistQueryClientProvider>
  </StrictMode>,
)

// Service Worker nur im Browser (https), nicht in der Capacitor-App
if ('serviceWorker' in navigator && location.protocol === 'https:' && !Capacitor.isNativePlatform()) {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}
