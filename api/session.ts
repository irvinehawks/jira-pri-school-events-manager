import { createHmac, timingSafeEqual } from 'node:crypto'
import type { VercelRequest } from '@vercel/node'

const cookieName = 'jira_school_session'
const sessionDurationSeconds = 8 * 60 * 60

function signature(expiresAt: string, secret: string) {
  return createHmac('sha256', secret).update(expiresAt).digest('base64url')
}

export function hasValidSession(req: VercelRequest) {
  const secret = process.env.SESSION_SECRET
  if (!secret) return false

  const cookies = req.headers.cookie?.split(';') ?? []
  const sessionCookie = cookies.map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith(`${cookieName}=`))
  if (!sessionCookie) return false

  const value = sessionCookie.slice(cookieName.length + 1)
  const [expiresAt, suppliedSignature] = value.split('.')
  if (!expiresAt || !suppliedSignature || Number(expiresAt) <= Math.floor(Date.now() / 1000)) return false

  const expected = Buffer.from(signature(expiresAt, secret))
  const supplied = Buffer.from(suppliedSignature)
  return expected.length === supplied.length && timingSafeEqual(expected, supplied)
}

export function setSessionCookie(secret: string, secure: boolean) {
  const expiresAt = String(Math.floor(Date.now() / 1000) + sessionDurationSeconds)
  const value = `${expiresAt}.${signature(expiresAt, secret)}`
  return `${cookieName}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${sessionDurationSeconds}${secure ? '; Secure' : ''}`
}

export function clearSessionCookie(secure: boolean) {
  return `${cookieName}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`
}
