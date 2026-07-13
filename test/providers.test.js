import test from 'node:test'
import assert from 'node:assert/strict'
import { createProviderClient, ProviderError } from '../server/providers.js'

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json' } })
}

test('Cloudflare resources are normalized without exposing credentials', async () => {
  const calls = []
  const fetchMock = async (url, options) => {
    calls.push({ url: String(url), options })
    return jsonResponse({ result: [{ name: 'docs', domains: ['docs.example.com'], canonical_deployment: { id: 'dep-1', modified_on: '2026-07-13T00:00:00Z' } }] })
  }
  const client = createProviderClient(fetchMock)
  const resources = await client.get('cloudflare').list({ token: 'secret-token', accountId: 'acc-1' })
  assert.equal(resources[0].name, 'docs')
  assert.equal(resources[0].status, 'published')
  assert.equal(resources[0].actions.unpublish.destructive, true)
  assert.match(calls[0].options.headers.Authorization, /^Bearer /)
  assert.doesNotMatch(JSON.stringify(resources), /secret-token/)
})

test('GitHub enables Pages for a repository that is not published', async () => {
  const calls = []
  const fetchMock = async (url, options) => {
    calls.push({ url: String(url), options })
    return jsonResponse({}, 201)
  }
  const client = createProviderClient(fetchMock)
  await client.get('github').action({ token: 'github-token' }, 'publish', { owner: 'owner', repo: 'docs', branch: 'main', hasPages: false })
  assert.equal(calls[0].options.method, 'POST')
  assert.equal(JSON.parse(calls[0].options.body).source.branch, 'main')
  assert.match(calls[0].url, /repos\/owner\/docs\/pages$/)
})

test('Netlify unpublish uses the reversible disable endpoint', async () => {
  let call
  const fetchMock = async (url, options) => {
    call = { url: String(url), options }
    return new Response(null, { status: 204 })
  }
  const client = createProviderClient(fetchMock)
  await client.get('netlify').action({ token: 'netlify-token' }, 'unpublish', { siteId: 'site-1' })
  assert.equal(call.options.method, 'PUT')
  assert.match(call.url, /sites\/site-1\/disable\?reason=/)
})

test('Render resumes suspended services and deploys active services', async () => {
  const calls = []
  const fetchMock = async (url, options) => {
    calls.push({ url: String(url), options })
    return jsonResponse({ id: 'event-1' }, 201)
  }
  const client = createProviderClient(fetchMock)
  await client.get('render').action({ token: 'render-token' }, 'publish', { serviceId: 'srv-1', suspended: true })
  await client.get('render').action({ token: 'render-token' }, 'publish', { serviceId: 'srv-2', suspended: false })
  assert.match(calls[0].url, /srv-1\/resume$/)
  assert.match(calls[1].url, /srv-2\/deploys$/)
})

test('Vercel restores a paused project with the official unpause endpoint', async () => {
  const calls = []
  const fetchMock = async (url, options) => {
    calls.push({ url: String(url), options })
    return jsonResponse({}, 200)
  }
  const client = createProviderClient(fetchMock)
  await client.get('vercel').action({ token: 'vercel-token' }, 'publish', { projectId: 'prj-1' })
  assert.match(calls[0].url, /v1\/projects\/prj-1\/unpause$/)
})

test('Provider errors are redacted and normalized', async () => {
  const fetchMock = async () => jsonResponse({ error: { message: 'Bad token' } }, 401)
  const client = createProviderClient(fetchMock)
  await assert.rejects(
    () => client.get('vercel').verify({ token: 'invalid-secret' }),
    (error) => error instanceof ProviderError && error.status === 401 && error.code === 'invalid_credentials' && !error.message.includes('invalid-secret'),
  )
})
