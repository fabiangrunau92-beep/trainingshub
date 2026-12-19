import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'io.github.fabiangrunau92.fitnesshub',
  appName: 'Fitness Hub',
  webDir: 'dist',
  backgroundColor: '#000000',
  android: {
    backgroundColor: '#000000',
  },
  plugins: {
    // Android 15 Edge-to-Edge: Insets als CSS env(safe-area-inset-*) bereitstellen
    SystemBars: {
      insetsHandling: 'css',
      style: 'DARK',
      initialViewportFitValueHint: 'cover',
    },
  },
}

export default config
