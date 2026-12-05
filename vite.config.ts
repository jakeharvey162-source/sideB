import { cloudflare } from '@cloudflare/vite-plugin'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

declare const process: { env: Record<string, string | undefined> }

// Vercel serves the SPA plus its own serverless functions; Sites bundles the
// Cloudflare worker. Same source, two build shapes.
const onVercel = Boolean(process.env.VERCEL)

export default defineConfig({
  plugins: [react(), ...(onVercel ? [] : [cloudflare()])],
  ...(onVercel ? { build: { outDir: 'dist/client', emptyOutDir: true } } : {}),
})
