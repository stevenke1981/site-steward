let csrfToken = ''

async function parseResponse(response) {
  const payload = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) {
    const error = new Error(payload?.error?.message || '操作失敗，請稍後再試。')
    error.code = payload?.error?.code || 'request_failed'
    error.status = response.status
    throw error
  }
  return payload
}

async function request(path, options = {}) {
  const headers = new Headers(options.headers)
  if (options.body !== undefined) headers.set('Content-Type', 'application/json')
  if (options.method && options.method !== 'GET') headers.set('X-CSRF-Token', csrfToken)
  const response = await fetch(path, {
    ...options,
    headers,
    credentials: 'same-origin',
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
  return parseResponse(response)
}

export async function initializeSession() {
  const session = await request('/api/session')
  csrfToken = session.csrfToken
  return session
}

export function listConnections() {
  return request('/api/connections')
}

export function connectPlatform(credentials) {
  return request('/api/connections', { method: 'POST', body: credentials })
}

export function disconnectPlatform(platform) {
  return request(`/api/connections/${encodeURIComponent(platform)}`, { method: 'DELETE' })
}

export function listResources(platform) {
  return request(`/api/platforms/${encodeURIComponent(platform)}/resources`)
}

export function runPlatformAction(platform, action, target, confirmed = false) {
  return request('/api/platform-actions', { method: 'POST', body: { platform, action, target, confirmed } })
}

export function safeExternalUrl(value) {
  if (!value || typeof value !== 'string') return null
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`)
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null
  } catch {
    return null
  }
}
