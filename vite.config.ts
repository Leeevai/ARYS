import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// The site is served from the root of arys-lb.pages.dev; /api/* is the Rust Worker.
// Locally, run `npm run dev:api` (Worker on :8787) and Vite forwards /api to it,
// so the site, the API and the login cookie share one origin like in production.
const api = { '/api': { target: 'http://127.0.0.1:8787', changeOrigin: false } }

export default defineConfig({
  base: '/',
  plugins: [react(), tailwindcss()],
  server: { host: true, proxy: api },
  preview: { proxy: api },
})
