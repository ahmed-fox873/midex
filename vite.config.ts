import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Every build stamps its own id into the bundle, and the data files are fetched with it as a query
// string. GitHub Pages serves /data/* from a CDN cache that can outlive a deploy, and a fresh page
// with yesterday's data is exactly the failure this prevents.
const BUILD_ID = Date.now().toString(36)

export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  // GitHub Pages serves a project site from /<repo>/, so the base is a build input, not a constant.
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  build: {
    target: 'es2020',
    cssCodeSplit: true,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          // the map engine is only needed once someone opens a map, and it is big
          maplibre: ['maplibre-gl'],
        },
      },
    },
  },
})
