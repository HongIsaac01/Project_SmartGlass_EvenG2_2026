import type { EvenAppBridge } from '@evenrealities/even_hub_sdk'
import type { Session } from './session'

// Persisted via the bridge so state survives Android killing the WebView.
export function createStorage(bridge: EvenAppBridge) {
  const parse = (raw: string): Session[] => { try { return JSON.parse(raw) || [] } catch { return [] } }
  return {
    async load() {
      return {
        token: (await bridge.getLocalStorage('relayToken')) || '',
        control: (await bridge.getLocalStorage('relayControl')) || '',
        sttEnabled: (await bridge.getLocalStorage('sttEnabled')) === '1',
        sessions: parse(await bridge.getLocalStorage('sessions')),
      }
    },
    saveRelay(token: string, control: string) {
      bridge.setLocalStorage('relayToken', token)
      bridge.setLocalStorage('relayControl', control)
    },
    saveStt(on: boolean) {
      bridge.setLocalStorage('sttEnabled', on ? '1' : '0')
    },
    saveSessions(sessions: Session[]) {
      bridge.setLocalStorage('sessions', JSON.stringify(sessions))
    },
  }
}

export type Storage = ReturnType<typeof createStorage>
