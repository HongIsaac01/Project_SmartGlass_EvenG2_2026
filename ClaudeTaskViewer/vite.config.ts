import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // The relay URL is baked in at build time from .env (first CTV_RELAY_ORIGINS entry),
  // the same list that becomes app.local.json's whitelist. The pairing QR then only carries tokens.
  const env = loadEnv(mode, process.cwd(), 'CTV_')
  const first = (env.CTV_RELAY_ORIGINS || '').split(',').map(s => s.trim()).find(Boolean) ?? ''
  let relayUrl = ''
  try { relayUrl = first ? new URL(first).origin : '' } catch { throw new Error(`CTV_RELAY_ORIGINS: not a URL: ${first}`) }
  return {
    define: { __RELAY_URL__: JSON.stringify(relayUrl) },
    devtools: {
      // Remove this `apply` property to enable devtools for build as well
      apply: 'serve',
    },
  }
})
