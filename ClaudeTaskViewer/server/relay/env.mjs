import { fileURLToPath } from 'node:url'

export const ENV_PATH = fileURLToPath(new URL('../.env', import.meta.url))

// Loads ClaudeTaskViewer/.env regardless of cwd; real env vars win.
export function loadEnv() {
  try { process.loadEnvFile(ENV_PATH) } catch (e) { if (e.code !== 'ENOENT') throw e }
}
