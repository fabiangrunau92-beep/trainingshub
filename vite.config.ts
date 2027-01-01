import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' damit dieselbe Build-Ausgabe auf GitHub Pages (/trainingshub/) und in Capacitor läuft
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  // Version fürs Live-Update: Commit-SHA und Branch aus GitHub Actions, lokal 'dev'
  define: {
    __BUILD__: JSON.stringify((process.env.GITHUB_SHA ?? 'dev').slice(0, 7)),
    __CHANNEL__: JSON.stringify(process.env.FH_CHANNEL ?? process.env.GITHUB_REF_NAME ?? 'fitness-hub-v3'),
  },
})
