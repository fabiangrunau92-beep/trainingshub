/// <reference types="@capacitor/local-notifications" />
/// <reference types="@capacitor/splash-screen" />
/// <reference types="@capacitor/keyboard" />
import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'io.github.fabiangrunau92.fitnesshub',
  appName: 'Fitness Hub',
  webDir: 'dist',
  backgroundColor: '#0A1120',
  android: { webContentsDebuggingEnabled: true,
    backgroundColor: '#0A1120',
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_fh',
      iconColor: '#4CC38A',
    },
    SplashScreen: {
      launchShowDuration: 600,
      backgroundColor: '#0A1120',
      showSpinner: false,
    },
    Keyboard: {
      resizeOnFullScreen: true,
    },
    // Live-Update im manuellen Modus (eigene Bundles aus GitHub-Releases, keine Capgo-Cloud)
    CapacitorUpdater: {
      autoUpdate: false,
      statsUrl: '',
      appReadyTimeout: 10000,
    },
    // Android 15 Edge-to-Edge: Insets als CSS env(safe-area-inset-*) bereitstellen
    SystemBars: {
      insetsHandling: 'css',
      style: 'DARK',
      initialViewportFitValueHint: 'cover',
    },
  },
}

export default config
