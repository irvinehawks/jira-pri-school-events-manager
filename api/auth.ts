import { timingSafeEqual } from 'node:crypto'
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { clearSessionCookie, hasValidSession, setSessionCookie } from './session.js'

function matchesPassword(provided: unknown, configured: string) {
  if (typeof provided !== 'string') return false
  const providedBuffer = Buffer.from(provided)
  const configuredBuffer = Buffer.from(configured)
  return providedBuffer.length === configuredBuffer.length && timingSafeEqual(providedBuffer, configuredBuffer)
}

export default function handler(req: VercelRequest, res: VercelResponse) {
  const password = process.env.APP_PASSWORD
  const secret = process.env.SESSION_SECRET
  if (!password || !secret || secret.length < 32) {
    return res.status(500).json({ error: 'Set APP_PASSWORD and a SESSION_SECRET of at least 32 characters.' })
  }

  if (req.method === 'GET') {
    return res.status(200).json({ authenticated: hasValidSession(req) })
  }

  if (req.method === 'POST') {
    const body = req.body as { password?: unknown } | undefined
    if (!matchesPassword(body?.password, password)) {
      return res.status(401).json({ error: 'That access password is incorrect.' })
    }
    res.setHeader('Set-Cookie', setSessionCookie(secret, process.env.NODE_ENV === 'production'))
    return res.status(200).json({ authenticated: true })
  }

  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', clearSessionCookie(process.env.NODE_ENV === 'production'))
    return res.status(200).json({ authenticated: false })
  }

  res.setHeader('Allow', 'GET, POST, DELETE')
  return res.status(405).json({ error: 'Method not allowed.' })
}
