import jsQR from 'jsqr'
import type { EvenAppBridge } from '@evenrealities/even_hub_sdk'

export interface Pairing { token: string; control: string }

// Payload printed by server/relay/qr.mjs: ctv://pair?token=...[&control=...]
// The relay URL is not in the QR: it is baked into the build (see vite.config.ts).
export function parsePairing(text: string): Pairing | null {
  if (!text.startsWith('ctv://pair?')) return null
  const q = new URLSearchParams(text.slice('ctv://pair?'.length))
  const token = q.get('token') ?? ''
  const control = q.get('control') ?? '' // present only when remote control is on
  return token ? { token, control } : null
}

// Phone photos are huge; jsQR is size-sensitive, so try a few downscales (small first: fast, ignores screen moire).
const SIDES = [800, 1200, 1800]

async function decode(base64: string, mimeType: string): Promise<string | null> {
  const src = base64.startsWith('data:') ? base64 : `data:${mimeType};base64,${base64}`
  const img = new Image()
  img.src = src
  await img.decode()
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  for (const side of SIDES) {
    const scale = Math.min(1, side / Math.max(img.width, img.height))
    canvas.width = Math.round(img.width * scale)
    canvas.height = Math.round(img.height * scale)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const hit = jsQR(data.data, data.width, data.height, { inversionAttempts: 'attemptBoth' })?.data
    if (hit) return hit
    if (scale === 1) break // already full size
  }
  return null
}

// Takes a photo with the phone camera and reads the pairing QR from it.
export async function scanPairing(bridge: EvenAppBridge): Promise<Pairing | 'cancel' | 'invalid'> {
  const photo = await bridge.captureImageFromCamera()
  if (!photo) return 'cancel'
  const text = await decode(photo.base64, photo.mimeType).catch(() => null)
  return (text && parsePairing(text)) || 'invalid'
}
