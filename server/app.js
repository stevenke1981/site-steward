import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { EphemeralCredentialVault } from './vault.js'
import { createProviderClient, PLATFORM_IDS, ProviderError } from './providers.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const platformEnum = z.enum(PLATFORM_IDS)
const secret = z.string().trim().min(8).max(2048)
const id = z.string().trim().min(1).max(200).regex(/^[A-Za-z0-9._:-]+$/)

const connectionSchema = z.discriminatedUnion('platform', [
  z.object({ platform: z.literal('cloudflare'), token: secret, accountId: id }),
  z.object({ platform: z.literal('github'), token: secret }),
  z.object({ platform: z.literal('vercel'), token: secret, teamId: id.optional().or(z.literal('')) }),
  z.object({ platform: z.literal('netlify'), token: secret }),
  z.object({ platform: z.literal('render'), token: secret }),
  z.object({ platform: z.literal('wordpress'), token: secret }),
])

const actionSchema = z.object({
  platform: platformEnum,
  action: z.enum(['publish', 'unpublish']),
  target: z.record(z.string(), z.union([z.string().max(300), z.boolean()])),
  confirmed: z.boolean().optional(),
})

function publicConnection(platform, connection) {
  return {
    platform,
    connectedAt: connection.connectedAt,
    accountLabel: connection.accountLabel,
    accountAvatar: connection.accountAvatar,
    resourceCount: connection.resourceCount,
  }
}

function validationError(response, error) {
  return response.status(400).json({
    error: {
      code: 'invalid_request',
      message: '輸入資料不完整或格式不正確。',
      fields: error.issues?.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    },
  })
}

export async function createApp({ fetchImpl = globalThis.fetch, production = process.env.NODE_ENV === 'production', vault = new EphemeralCredentialVault({ secureCookies: production }) } = {}) {
  const app = express()
  const providers = createProviderClient(fetchImpl)
  app.disable('x-powered-by')
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'"],
        frameAncestors: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'self'"],
      },
    },
    referrerPolicy: { policy: 'no-referrer' },
  }))
  app.use(express.json({ limit: '32kb' }))
  app.use(vault.middleware())
  app.use('/api', vault.csrfProtection())

  const credentialLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: { code: 'rate_limited', message: '操作過於頻繁，請稍後再試。' } },
  })

  app.get('/api/health', (_request, response) => response.json({ ok: true }))
  app.get('/api/session', (request, response) => response.json({
    csrfToken: request.credentialSession.csrfToken,
    expiresAt: new Date(request.credentialSession.expiresAt).toISOString(),
  }))

  app.get('/api/connections', (request, response) => {
    const items = [...request.credentialSession.connections.entries()].map(([platform, connection]) => publicConnection(platform, connection))
    response.json({ connections: items, sessionExpiresAt: new Date(request.credentialSession.expiresAt).toISOString() })
  })

  app.post('/api/connections', credentialLimiter, async (request, response, next) => {
    const parsed = connectionSchema.safeParse(request.body)
    if (!parsed.success) return validationError(response, parsed.error)
    try {
      const credentials = parsed.data
      const provider = providers.get(credentials.platform)
      const identity = await provider.verify(credentials)
      request.credentialSession.connections.set(credentials.platform, {
        credentials,
        ...identity,
        connectedAt: new Date().toISOString(),
      })
      response.status(201).json({ connection: publicConnection(credentials.platform, request.credentialSession.connections.get(credentials.platform)) })
    } catch (error) {
      next(error)
    }
  })

  app.delete('/api/connections/:platform', (request, response) => {
    const parsed = platformEnum.safeParse(request.params.platform)
    if (!parsed.success) return validationError(response, parsed.error)
    request.credentialSession.connections.delete(parsed.data)
    response.status(204).end()
  })

  app.get('/api/platforms/:platform/resources', async (request, response, next) => {
    const parsed = platformEnum.safeParse(request.params.platform)
    if (!parsed.success) return validationError(response, parsed.error)
    const connection = request.credentialSession.connections.get(parsed.data)
    if (!connection) return response.status(401).json({ error: { code: 'not_connected', message: '請先連接此平台。' } })
    try {
      const resources = await providers.get(parsed.data).list(connection.credentials)
      response.json({ resources })
    } catch (error) {
      next(error)
    }
  })

  app.post('/api/platform-actions', credentialLimiter, async (request, response, next) => {
    const parsed = actionSchema.safeParse(request.body)
    if (!parsed.success) return validationError(response, parsed.error)
    const { platform, action, target, confirmed } = parsed.data
    if (action === 'unpublish' && confirmed !== true) {
      return response.status(409).json({ error: { code: 'confirmation_required', message: '下架操作需要再次確認。' } })
    }
    const connection = request.credentialSession.connections.get(platform)
    if (!connection) return response.status(401).json({ error: { code: 'not_connected', message: '請先連接此平台。' } })
    try {
      await providers.get(platform).action(connection.credentials, action, target)
      response.status(202).json({ ok: true, action, platform })
    } catch (error) {
      next(error)
    }
  })

  app.use('/api/{*path}', (_request, response) => response.status(404).json({ error: { code: 'not_found', message: '找不到指定的 API。' } }))

  if (production) {
    app.use(express.static(path.join(rootDir, 'dist'), { dotfiles: 'deny', index: false }))
    app.get('/{*path}', (_request, response) => response.sendFile('index.html', { root: path.join(rootDir, 'dist'), dotfiles: 'deny' }))
  } else {
    const { createServer } = await import('vite')
    const vite = await createServer({ root: rootDir, server: { middlewareMode: true }, appType: 'spa' })
    app.use(vite.middlewares)
  }

  app.use((error, _request, response, _next) => {
    if (error instanceof ProviderError) {
      return response.status(error.status).json({ error: { code: error.code, message: error.message } })
    }
    if (error instanceof SyntaxError && 'body' in error) {
      return response.status(400).json({ error: { code: 'invalid_json', message: 'JSON 格式不正確。' } })
    }
    console.error('Unhandled server error:', error?.name || 'Error')
    response.status(500).json({ error: { code: 'internal_error', message: '伺服器發生錯誤，請稍後再試。' } })
  })

  return { app, vault }
}
