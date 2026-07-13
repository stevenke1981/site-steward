import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createApp } from '../server/app.js'

let server
let baseUrl
let vault

before(async () => {
  const created = await createApp({ production: true })
  vault = created.vault
  await new Promise((resolve) => {
    server = created.app.listen(0, '127.0.0.1', resolve)
  })
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  await new Promise((resolve) => server.close(resolve))
  vault.close()
})

test('session uses an HttpOnly cookie and CSRF token', async () => {
  const response = await fetch(`${baseUrl}/api/session`)
  const payload = await response.json()
  assert.equal(response.status, 200)
  assert.match(response.headers.get('set-cookie'), /HttpOnly/)
  assert.match(response.headers.get('set-cookie'), /SameSite=Strict/)
  assert.ok(payload.csrfToken.length >= 24)
  assert.ok(response.headers.get('content-security-policy'))
})

test('mutation without CSRF token is rejected before validation', async () => {
  const response = await fetch(`${baseUrl}/api/connections`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ platform: 'invalid' }),
  })
  const payload = await response.json()
  assert.equal(response.status, 403)
  assert.equal(payload.error.code, 'csrf_failed')
})

test('unknown API paths return JSON instead of the SPA shell', async () => {
  const response = await fetch(`${baseUrl}/api/not-a-route`)
  const payload = await response.json()
  assert.equal(response.status, 404)
  assert.equal(payload.error.code, 'not_found')
})
