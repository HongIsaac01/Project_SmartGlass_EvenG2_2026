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

const MAX_SIDE = 1200 // phone photos are huge; QR stays readable when downscaled

async function decode(base64: string, mimeType: string): Promise<string | null> {
  const src = base64.startsWith('data:') ? base64 : `data:${mimeType};base64,${base64}`
  const img = new Image()
  img.src = src
  await img.decode()
  const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.width * scale)
  canvas.height = Math.round(img.height * scale)
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
  return jsQR(data.data, data.width, data.height)?.data ?? null
}

// Takes a photo with the phone camera and reads the pairing QR from it.
export async function scanPairing(bridge: EvenAppBridge): Promise<Pairing | 'cancel' | 'invalid'> {
  const photo = await bridge.captureImageFromCamera()
  if (!photo) return 'cancel'
  const text = await decode(photo.base64, photo.mimeType).catch(() => null)
  return (text && parsePairing(text)) || 'invalid'
}
