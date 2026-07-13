const API_TIMEOUT_MS = 15_000

export const PLATFORM_IDS = ['cloudflare', 'github', 'vercel', 'netlify', 'render', 'wordpress']

export class ProviderError extends Error {
  constructor(message, { status = 502, code = 'provider_error' } = {}) {
    super(message)
    this.name = 'ProviderError'
    this.status = status
    this.code = code
  }
}

function encode(value) {
  return encodeURIComponent(String(value))
}

function titleText(value) {
  if (typeof value === 'string') return value.replace(/<[^>]*>/g, '').trim()
  if (value && typeof value === 'object') return String(value.rendered || value.raw || '').replace(/<[^>]*>/g, '').trim()
  return ''
}

function providerMessage(payload, fallback) {
  if (!payload || typeof payload !== 'object') return fallback
  const candidate = payload.message || payload.error_description || payload.error?.message || payload.errors?.[0]?.message
  return typeof candidate === 'string' && candidate.length < 400 ? candidate : fallback
}

function buildQuery(values) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(values || {})) {
    if (typeof value === 'string' && value.trim()) query.set(key, value.trim())
    if (typeof value === 'number' || typeof value === 'boolean') query.set(key, String(value))
  }
  const text = query.toString()
  return text ? `?${text}` : ''
}

export function createProviderClient(fetchImpl = globalThis.fetch) {
  async function request(baseUrl, path, { token, method = 'GET', body, query, headers = {} } = {}) {
    const url = new URL(`${path}${buildQuery(query)}`, baseUrl)
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), API_TIMEOUT_MS)
    try {
      const response = await fetchImpl(url, {
        method,
        redirect: 'error',
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      const contentType = response.headers.get('content-type') || ''
      const payload = contentType.includes('json') ? await response.json() : await response.text()
      if (!response.ok) {
        const status = [401, 403].includes(response.status) ? 401 : response.status === 404 ? 404 : 502
        throw new ProviderError(providerMessage(payload, `平台回應 ${response.status}`), {
          status,
          code: response.status === 401 || response.status === 403 ? 'invalid_credentials' : 'provider_request_failed',
        })
      }
      return payload
    } catch (error) {
      if (error instanceof ProviderError) throw error
      if (error?.name === 'AbortError') throw new ProviderError('平台回應逾時，請稍後重試。', { code: 'provider_timeout' })
      throw new ProviderError('無法連線到平台 API。', { code: 'provider_unavailable' })
    } finally {
      clearTimeout(timeout)
    }
  }

  const cloudflare = {
    async verify(credentials) {
      const data = await request('https://api.cloudflare.com/client/v4/', `accounts/${encode(credentials.accountId)}/pages/projects`, { token: credentials.token, query: { per_page: 1 } })
      return { accountLabel: `Account ${credentials.accountId.slice(0, 6)}…`, resourceCount: data.result_info?.total_count ?? data.result?.length ?? 0 }
    },
    async list(credentials) {
      const data = await request('https://api.cloudflare.com/client/v4/', `accounts/${encode(credentials.accountId)}/pages/projects`, { token: credentials.token, query: { per_page: 50 } })
      return (data.result || []).map((project) => {
        const deployment = project.canonical_deployment
        return {
          id: project.name,
          name: project.name,
          url: project.domains?.[0] ? `https://${project.domains[0]}` : `https://${project.subdomain || `${project.name}.pages.dev`}`,
          status: deployment ? 'published' : 'unpublished',
          detail: project.production_branch ? `production: ${project.production_branch}` : 'Cloudflare Pages',
          updatedAt: deployment?.modified_on || project.created_on,
          target: { projectName: project.name, deploymentId: deployment?.id || '' },
          actions: {
            publish: { label: deployment ? '重新部署' : '尚無可重試部署', enabled: Boolean(deployment?.id) },
            unpublish: { label: '刪除目前部署', enabled: Boolean(deployment?.id), destructive: true },
          },
        }
      })
    },
    async action(credentials, action, target) {
      const base = `accounts/${encode(credentials.accountId)}/pages/projects/${encode(target.projectName)}/deployments/${encode(target.deploymentId)}`
      if (action === 'publish') return request('https://api.cloudflare.com/client/v4/', `${base}/retry`, { token: credentials.token, method: 'POST', body: {} })
      return request('https://api.cloudflare.com/client/v4/', base, { token: credentials.token, method: 'DELETE' })
    },
  }

  const githubHeaders = { 'X-GitHub-Api-Version': '2026-03-10', 'User-Agent': 'site-steward' }
  const github = {
    async verify(credentials) {
      const user = await request('https://api.github.com/', 'user', { token: credentials.token, headers: githubHeaders })
      return { accountLabel: user.login, accountAvatar: user.avatar_url }
    },
    async list(credentials) {
      const repos = await request('https://api.github.com/', 'user/repos', { token: credentials.token, headers: githubHeaders, query: { per_page: 50, sort: 'updated', affiliation: 'owner,collaborator' } })
      return repos.map((repo) => ({
        id: String(repo.id),
        name: repo.full_name,
        url: repo.has_pages ? `https://${repo.owner.login}.github.io/${repo.name}` : repo.html_url,
        status: repo.has_pages ? 'published' : 'unpublished',
        detail: `${repo.private ? 'Private' : 'Public'} · ${repo.default_branch}`,
        updatedAt: repo.updated_at,
        target: { owner: repo.owner.login, repo: repo.name, branch: repo.default_branch, hasPages: Boolean(repo.has_pages) },
        actions: {
          publish: { label: repo.has_pages ? '重新建置' : '啟用 Pages', enabled: true },
          unpublish: { label: '停用 Pages', enabled: Boolean(repo.has_pages), destructive: true },
        },
      }))
    },
    async action(credentials, action, target) {
      const path = `repos/${encode(target.owner)}/${encode(target.repo)}/pages`
      if (action === 'unpublish') return request('https://api.github.com/', path, { token: credentials.token, method: 'DELETE', headers: githubHeaders })
      if (target.hasPages) return request('https://api.github.com/', `${path}/builds`, { token: credentials.token, method: 'POST', body: {}, headers: githubHeaders })
      return request('https://api.github.com/', path, { token: credentials.token, method: 'POST', body: { build_type: 'legacy', source: { branch: target.branch, path: '/' } }, headers: githubHeaders })
    },
  }

  function vercelQuery(credentials) {
    return credentials.teamId ? { teamId: credentials.teamId } : {}
  }
  const vercel = {
    async verify(credentials) {
      const data = await request('https://api.vercel.com/', 'v2/user', { token: credentials.token })
      return { accountLabel: data.user?.username || data.user?.email || 'Vercel account' }
    },
    async list(credentials) {
      const data = await request('https://api.vercel.com/', 'v10/projects', { token: credentials.token, query: { limit: 50, ...vercelQuery(credentials) } })
      return (data.projects || []).map((project) => ({
        id: project.id,
        name: project.name,
        url: project.targets?.production?.alias?.[0] ? `https://${project.targets.production.alias[0]}` : '',
        status: project.paused ? 'unpublished' : 'published',
        detail: project.framework || 'Vercel project',
        updatedAt: project.updatedAt ? new Date(project.updatedAt).toISOString() : undefined,
        target: { projectId: project.id },
        actions: {
          publish: { label: '恢復服務', enabled: Boolean(project.paused) },
          unpublish: { label: '暫停服務', enabled: !project.paused, destructive: true },
        },
      }))
    },
    async action(credentials, action, target) {
      const operation = action === 'publish' ? 'unpause' : 'pause'
      return request('https://api.vercel.com/', `v1/projects/${encode(target.projectId)}/${operation}`, { token: credentials.token, method: 'POST', query: vercelQuery(credentials) })
    },
  }

  const netlify = {
    async verify(credentials) {
      const sites = await request('https://api.netlify.com/api/v1/', 'sites', { token: credentials.token, query: { per_page: 1 } })
      return { accountLabel: 'Netlify account', resourceCount: sites.length }
    },
    async list(credentials) {
      const sites = await request('https://api.netlify.com/api/v1/', 'sites', { token: credentials.token, query: { per_page: 50 } })
      return sites.map((site) => {
        const disabled = site.state === 'disabled'
        return {
          id: site.id,
          name: site.name,
          url: site.ssl_url || site.url,
          status: disabled ? 'unpublished' : 'published',
          detail: site.custom_domain || 'Netlify site',
          updatedAt: site.updated_at,
          target: { siteId: site.id },
          actions: {
            publish: { label: '重新啟用', enabled: disabled },
            unpublish: { label: '停用網站', enabled: !disabled, destructive: true },
          },
        }
      })
    },
    async action(credentials, action, target) {
      const operation = action === 'publish' ? 'enable' : 'disable'
      return request('https://api.netlify.com/api/v1/', `sites/${encode(target.siteId)}/${operation}`, {
        token: credentials.token,
        method: 'PUT',
        query: action === 'unpublish' ? { reason: 'Temporarily unpublished from Site Steward' } : undefined,
      })
    },
  }

  const render = {
    async verify(credentials) {
      const data = await request('https://api.render.com/v1/', 'services', { token: credentials.token, query: { limit: 1 } })
      return { accountLabel: 'Render account', resourceCount: data.length }
    },
    async list(credentials) {
      const data = await request('https://api.render.com/v1/', 'services', { token: credentials.token, query: { limit: 50 } })
      return data.map((entry) => entry.service || entry).map((service) => {
        const suspended = service.suspended === 'suspended'
        return {
          id: service.id,
          name: service.name,
          url: service.serviceDetails?.url || service.url || '',
          status: suspended ? 'unpublished' : 'published',
          detail: service.type?.replaceAll('_', ' ') || 'Render service',
          updatedAt: service.updatedAt,
          target: { serviceId: service.id, suspended },
          actions: {
            publish: { label: suspended ? '恢復服務' : '重新部署', enabled: true },
            unpublish: { label: '暫停服務', enabled: !suspended, destructive: true },
          },
        }
      })
    },
    async action(credentials, action, target) {
      if (action === 'unpublish') return request('https://api.render.com/v1/', `services/${encode(target.serviceId)}/suspend`, { token: credentials.token, method: 'POST' })
      const operation = target.suspended ? 'resume' : 'deploys'
      return request('https://api.render.com/v1/', `services/${encode(target.serviceId)}/${operation}`, { token: credentials.token, method: 'POST', ...(operation === 'deploys' ? { body: { clearCache: 'do_not_clear' } } : {}) })
    },
  }

  const wordpress = {
    async verify(credentials) {
      const me = await request('https://public-api.wordpress.com/', 'rest/v1.1/me', { token: credentials.token })
      return { accountLabel: me.username || me.display_name || 'WordPress.com user' }
    },
    async list(credentials) {
      const data = await request('https://public-api.wordpress.com/', 'rest/v1.1/me/posts', { token: credentials.token, query: { number: 50 } })
      return (data.posts || []).map((post) => ({
        id: String(post.ID),
        name: titleText(post.title) || `文章 #${post.ID}`,
        url: post.URL || post.short_URL || '',
        status: post.status === 'publish' ? 'published' : 'unpublished',
        detail: `${post.site_name || post.site_title || `Site ${post.site_ID}`} · ${post.status}`,
        updatedAt: post.modified || post.date,
        target: { siteId: String(post.site_ID), postId: String(post.ID) },
        actions: {
          publish: { label: '發布文章', enabled: post.status !== 'publish' },
          unpublish: { label: '改為草稿', enabled: post.status === 'publish', destructive: true },
        },
      }))
    },
    async action(credentials, action, target) {
      return request('https://public-api.wordpress.com/', `rest/v1.1/sites/${encode(target.siteId)}/posts/${encode(target.postId)}`, {
        token: credentials.token,
        method: 'POST',
        body: { status: action === 'publish' ? 'publish' : 'draft' },
      })
    },
  }

  const providers = { cloudflare, github, vercel, netlify, render, wordpress }
  return {
    get(platform) {
      const provider = providers[platform]
      if (!provider) throw new ProviderError('不支援的平台。', { status: 400, code: 'unsupported_platform' })
      return provider
    },
  }
}
