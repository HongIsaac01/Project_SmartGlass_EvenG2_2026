// Adds the ClaudeTaskViewer hooks to Claude Code's user settings (~/.claude/settings.json),
// filling in this folder's absolute path. Keeps every other setting and hook. Safe to re-run.
// Usage: node relay/hooks-install.mjs          (remove: node relay/hooks-install.mjs --remove)
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HOOK = fileURLToPath(new URL('hook.mjs', import.meta.url)).replaceAll('\\', '/')
const isOurs = h => h.command?.includes('relay/hook.mjs')

// Merges our hooks into a settings object (pure, for the self-check below).
export function merge(settings, template, hookPath, remove = false) {
  const hooks = { ...settings.hooks }
  for (const [event, groups] of Object.entries(template.hooks)) {
    const kept = (hooks[event] ?? [])
      .map(g => ({ ...g, hooks: (g.hooks ?? []).filter(h => !isOurs(h)) }))
      .filter(g => g.hooks.length)
    const ours = remove ? [] : groups.map(g => ({ ...g, hooks: g.hooks.map(h => ({ ...h, command: `node "${hookPath}"` })) }))
    if (kept.length || ours.length) hooks[event] = [...kept, ...ours]
    else delete hooks[event]
  }
  const { hooks: _, ...rest } = settings
  return Object.keys(hooks).length ? { ...rest, hooks } : rest
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const remove = process.argv.includes('--remove')
  const dir = join(homedir(), '.claude')
  const file = join(dir, 'settings.json')
  const template = JSON.parse(readFileSync(new URL('claude-settings.example.json', import.meta.url), 'utf8'))
  let settings = {}
  if (existsSync(file)) {
    try { settings = JSON.parse(readFileSync(file, 'utf8')) }
    catch { console.error(`${file} is not valid JSON. Fix it, then re-run.`); process.exit(1) }
    copyFileSync(file, file + '.bak') // one-step undo
  } else mkdirSync(dir, { recursive: true })
  writeFileSync(file, JSON.stringify(merge(settings, template, HOOK, remove), null, 2) + '\n')
  console.log(remove ? `Hooks removed from ${file}` : `Hooks added to ${file}\n  -> ${HOOK}`)
}
