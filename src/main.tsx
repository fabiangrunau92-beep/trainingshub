import { Capacitor } from '@capacitor/core'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { WidgetWall } from './widgets/WidgetSettings'
import { persistMaxAge, persister, queryClient } from './api/queries'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PersistQueryClientProvider client={queryClient} persistOptions={{ persister, maxAge: persistMaxAge }}>
      {location.search.includes('wall') ? <WidgetWall /> : <App />}
    </PersistQueryClientProvider>
  </StrictMode>,
)

// Service Worker nur im Browser (https), nicht in der Capacitor-App
if ('serviceWorker' in navigator && location.protocol === 'https:' && !Capacitor.isNativePlatform()) {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}
