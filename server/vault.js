import { randomBytes, timingSafeEqual } from 'node:crypto'
import { parseCookie, stringifySetCookie } from 'cookie'

const DEFAULT_TTL_MS = 30 * 60 * 1000

function randomToken(bytes = 32) {
  return randomBytes(bytes).toString('base64url')
}

function safeEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  return a.length === b.length && timingSafeEqual(a, b)
}

export class EphemeralCredentialVault {
  constructor({ ttlMs = Number(process.env.SESSION_TTL_MS) || DEFAULT_TTL_MS, secureCookies = process.env.NODE_ENV === 'production' } = {}) {
    this.ttlMs = ttlMs
    this.secureCookies = secureCookies
    this.cookieName = secureCookies ? '__Host-site_steward' : 'site_steward_session'
    this.sessions = new Map()
    this.cleanupTimer = setInterval(() => this.cleanup(), Math.min(ttlMs, 60_000))
    this.cleanupTimer.unref()
  }

  createSession() {
    const id = randomToken()
    const session = {
      id,
      csrfToken: randomToken(24),
      connections: new Map(),
      expiresAt: Date.now() + this.ttlMs,
    }
    this.sessions.set(id, session)
    return session
  }

  getSession(request) {
    const cookies = parseCookie(request.headers.cookie || '')
    const id = cookies[this.cookieName]
    const session = id ? this.sessions.get(id) : undefined
    if (!session || session.expiresAt <= Date.now()) {
      if (id) this.sessions.delete(id)
      return null
    }
    session.expiresAt = Date.now() + this.ttlMs
    return session
  }

  middleware() {
    return (request, response, next) => {
      let session = this.getSession(request)
      if (!session) {
        session = this.createSession()
        response.append('Set-Cookie', stringifySetCookie({
          name: this.cookieName,
          value: session.id,
          httpOnly: true,
          sameSite: 'strict',
          secure: this.secureCookies,
          path: '/',
          maxAge: Math.floor(this.ttlMs / 1000),
        }))
      }
      request.credentialSession = session
      next()
    }
  }

  csrfProtection() {
    return (request, response, next) => {
      if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return next()
      const token = request.get('x-csrf-token')
      if (!safeEqual(token, request.credentialSession?.csrfToken)) {
        return response.status(403).json({ error: { code: 'csrf_failed', message: '安全驗證已失效，請重新整理後再試。' } })
      }
      const fetchSite = request.get('sec-fetch-site')
      if (fetchSite && !['same-origin', 'same-site', 'none'].includes(fetchSite)) {
        return response.status(403).json({ error: { code: 'cross_site_blocked', message: '拒絕跨網站操作。' } })
      }
      next()
    }
  }

  cleanup() {
    const now = Date.now()
    for (const [id, session] of this.sessions) {
      if (session.expiresAt <= now) this.sessions.delete(id)
    }
  }

  close() {
    clearInterval(this.cleanupTimer)
    this.sessions.clear()
  }
}
