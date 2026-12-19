import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' damit dieselbe Build-Ausgabe auf GitHub Pages (/trainingshub/) und in Capacitor läuft
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
})
