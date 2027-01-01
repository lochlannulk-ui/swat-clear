import { defineConfig } from 'vite'

export default defineConfig({
  base: '/swat-clear/', // Required for GitHub Pages
  server: {
    host: true,
    port: 5173
  },
  build: {
    outDir: 'dist',
    sourcemap: true
  }
})
