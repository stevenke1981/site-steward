import { useEffect, useMemo, useState } from 'react'
import {
  connectPlatform,
  disconnectPlatform,
  initializeSession,
  listConnections,
  listResources,
  runPlatformAction,
  safeExternalUrl,
} from './api.js'

const platforms = [
  { id: 'cloudflare', name: 'Cloudflare Pages', mark: 'CF', tone: 'amber', help: '需要 Pages Read；發布與移除部署需 Pages Write。', docs: 'https://developers.cloudflare.com/pages/configuration/api/', extra: 'accountId' },
  { id: 'github', name: 'GitHub Pages', mark: 'GH', tone: 'slate', help: '建議使用 Fine-grained token，授予 Pages 與必要的 Repository 權限。', docs: 'https://docs.github.com/en/rest/pages' },
  { id: 'vercel', name: 'Vercel', mark: 'V', tone: 'violet', help: '個人專案使用 Access Token；團隊專案另填 Team ID。', docs: 'https://vercel.com/docs/rest-api', extra: 'teamId' },
  { id: 'netlify', name: 'Netlify', mark: 'N', tone: 'cyan', help: '使用 Personal Access Token 或 OAuth access token。', docs: 'https://docs.netlify.com/api-and-cli-guides/api-guides/get-started-with-api/' },
  { id: 'render', name: 'Render', mark: 'R', tone: 'blue', help: 'API Key 可存取所屬工作區，請視為高權限憑證。', docs: 'https://api-docs.render.com/reference/authentication' },
  { id: 'wordpress', name: 'WordPress.com', mark: 'W', tone: 'rose', help: '輸入 OAuth2 access token；下架會把文章改回草稿。', docs: 'https://developer.wordpress.com/docs/api/oauth2/' },
]

function formatDate(value) {
  if (!value) return '未提供'
  const date = new Date(value)
  return Number.isNaN(date.valueOf()) ? '未提供' : new Intl.DateTimeFormat('zh-TW', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

export default function ConnectionsView({ notify }) {
  const [connections, setConnections] = useState([])
  const [selected, setSelected] = useState(null)
  const [resources, setResources] = useState([])
  const [sessionExpiresAt, setSessionExpiresAt] = useState('')
  const [modalPlatform, setModalPlatform] = useState(null)
  const [pendingAction, setPendingAction] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const connectedIds = useMemo(() => new Set(connections.map((item) => item.platform)), [connections])

  async function refreshConnections() {
    const data = await listConnections()
    setConnections(data.connections)
    setSessionExpiresAt(data.sessionExpiresAt)
    if (selected && !data.connections.some((item) => item.platform === selected)) {
      setSelected(null)
      setResources([])
    }
  }

  async function loadResources(platform) {
    setSelected(platform)
    setResources([])
    setError('')
    setBusy(`list:${platform}`)
    try {
      const data = await listResources(platform)
      setResources(data.resources)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
    }
  }

  useEffect(() => {
    let active = true
    initializeSession()
      .then(() => listConnections())
      .then((data) => {
        if (!active) return
        setConnections(data.connections)
        setSessionExpiresAt(data.sessionExpiresAt)
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [])

  async function handleConnect(values) {
    setBusy(`connect:${values.platform}`)
    setError('')
    try {
      await connectPlatform(values)
      await refreshConnections()
      setModalPlatform(null)
      notify?.(`${platforms.find((item) => item.id === values.platform)?.name} 已安全連線`)
      await loadResources(values.platform)
    } catch (err) {
      setError(err.message)
      throw err
    } finally {
      setBusy('')
    }
  }

  async function handleDisconnect(platform) {
    setBusy(`disconnect:${platform}`)
    setError('')
    try {
      await disconnectPlatform(platform)
      await refreshConnections()
      notify?.('憑證已從這個工作階段移除', 'info')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
    }
  }

  async function executeAction(actionInfo) {
    const key = `${actionInfo.action}:${actionInfo.resource.id}`
    setBusy(key)
    setError('')
    try {
      await runPlatformAction(selected, actionInfo.action, actionInfo.resource.target, actionInfo.action === 'unpublish')
      setPendingAction(null)
      notify?.(`${actionInfo.resource.name}：操作已送出`)
      await loadResources(selected)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
    }
  }

  return <>
    <div className="page-header connection-header">
      <div><span className="page-eyebrow">安全連線</span><h1>平台與發布權限</h1><p>憑證只在你使用時輸入，保留於伺服器記憶體，工作階段到期即自動清除。</p></div>
      {sessionExpiresAt && <span className="session-expiry">憑證到期：{formatDate(sessionExpiresAt)}</span>}
    </div>

    {error && <div className="connection-alert" role="alert">{error}</div>}
    {loading ? <div className="panel loading-panel">正在準備安全工作階段…</div> : <section className="connection-grid" aria-label="發布平台">
      {platforms.map((platform) => {
        const connection = connections.find((item) => item.platform === platform.id)
        return <article className={`panel connection-card ${connection ? 'connected' : ''}`} key={platform.id}>
          <div className="connection-card-top"><span className={`platform-mark ${platform.tone} lg`}>{platform.mark}</span><span className={`connection-state ${connection ? 'online' : ''}`}><i />{connection ? '已連線' : '未連線'}</span></div>
          <h2>{platform.name}</h2>
          <p>{platform.help}</p>
          {connection && <div className="connection-account"><strong>{connection.accountLabel}</strong><span>連線於 {formatDate(connection.connectedAt)}</span></div>}
          <div className="connection-actions">
            {connection ? <>
              <button className="button secondary" disabled={busy.startsWith('disconnect:')} onClick={() => handleDisconnect(platform.id)}>移除憑證</button>
              <button className="button primary" disabled={busy === `list:${platform.id}`} onClick={() => loadResources(platform.id)}>管理內容</button>
            </> : <button className="button primary" onClick={() => { setError(''); setModalPlatform(platform) }}>輸入憑證連線</button>}
          </div>
        </article>
      })}
    </section>}

    {selected && connectedIds.has(selected) && <ResourcesPanel platform={platforms.find((item) => item.id === selected)} resources={resources} busy={busy} onRefresh={() => loadResources(selected)} onAction={(action, resource) => action === 'unpublish' ? setPendingAction({ action, resource }) : executeAction({ action, resource })} />}

    {modalPlatform && <ConnectionModal platform={modalPlatform} busy={busy === `connect:${modalPlatform.id}`} onClose={() => setModalPlatform(null)} onSubmit={handleConnect} />}
    {pendingAction && <ConfirmModal platform={platforms.find((item) => item.id === selected)} resource={pendingAction.resource} onClose={() => setPendingAction(null)} onConfirm={() => executeAction(pendingAction)} busy={busy === `unpublish:${pendingAction.resource.id}`} />}
  </>
}

function ResourcesPanel({ platform, resources, busy, onRefresh, onAction }) {
  return <section className="panel resources-panel">
    <div className="panel-heading"><div><span className="panel-kicker">{platform.name}</span><h2>可管理的網站與內容</h2></div><button className="button secondary" onClick={onRefresh} disabled={busy === `list:${platform.id}`}>重新整理</button></div>
    {resources.length === 0 ? <div className="resource-empty">目前沒有可管理的資源，或帳號尚未授予存取權。</div> : <div className="resource-list">{resources.map((resource) => {
      const href = safeExternalUrl(resource.url)
      return <article className="resource-row" key={resource.id}>
        <div className="resource-copy"><div><strong>{resource.name}</strong><span className={`resource-status ${resource.status}`}>{resource.status === 'published' ? '公開中' : '未公開'}</span></div><span>{resource.detail}</span><small>更新：{formatDate(resource.updatedAt)}</small></div>
        <div className="resource-actions">
          {href && <a className="button secondary" href={href} target="_blank" rel="noopener noreferrer">開啟</a>}
          {resource.actions?.publish?.enabled && <button className="button primary" disabled={busy === `publish:${resource.id}`} onClick={() => onAction('publish', resource)}>{resource.actions.publish.label}</button>}
          {resource.actions?.unpublish?.enabled && <button className="button danger" disabled={busy === `unpublish:${resource.id}`} onClick={() => onAction('unpublish', resource)}>{resource.actions.unpublish.label}</button>}
        </div>
      </article>
    })}</div>}
  </section>
}

function ConnectionModal({ platform, busy, onClose, onSubmit }) {
  const [token, setToken] = useState('')
  const [extra, setExtra] = useState('')
  const [localError, setLocalError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setLocalError('')
    const values = { platform: platform.id, token: token.trim() }
    if (platform.extra === 'accountId') values.accountId = extra.trim()
    if (platform.extra === 'teamId' && extra.trim()) values.teamId = extra.trim()
    try { await onSubmit(values) } catch (err) { setLocalError(err.message) }
  }

  return <div className="modal-layer" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !busy && onClose()}><section className="modal connection-modal" role="dialog" aria-modal="true" aria-labelledby="connect-title">
    <div className="modal-header"><div><span className="page-eyebrow">連接平台</span><h2 id="connect-title">{platform.name}</h2><p>系統會先向官方 API 驗證；憑證不會寫入資料庫、瀏覽器或紀錄檔。</p></div><button className="icon-button" type="button" disabled={busy} onClick={onClose} aria-label="關閉">×</button></div>
    <form onSubmit={submit}>
      {localError && <div className="connection-alert" role="alert">{localError}</div>}
      <div className="form-grid">
        {platform.extra === 'accountId' && <label className="form-field full"><span>Cloudflare Account ID <em>*</em></span><input autoComplete="off" value={extra} onChange={(event) => setExtra(event.target.value)} required maxLength="200" /></label>}
        {platform.extra === 'teamId' && <label className="form-field full"><span>Vercel Team ID（選填）</span><input autoComplete="off" value={extra} onChange={(event) => setExtra(event.target.value)} maxLength="200" placeholder="個人專案可留白" /></label>}
        <label className="form-field full"><span>Access Token / API Key <em>*</em></span><input autoFocus={platform.extra !== 'accountId'} type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} required minLength="8" maxLength="2048" /></label>
      </div>
      <a className="credential-doc-link" href={platform.docs} target="_blank" rel="noopener noreferrer">查看官方憑證與權限說明 ↗</a>
      <div className="modal-footer"><span>關閉瀏覽器或閒置逾時後自動清除</span><div><button className="button secondary" type="button" disabled={busy} onClick={onClose}>取消</button><button className="button primary" type="submit" disabled={busy || token.trim().length < 8}>{busy ? '驗證中…' : '驗證並連線'}</button></div></div>
    </form>
  </section></div>
}

function ConfirmModal({ platform, resource, busy, onClose, onConfirm }) {
  const irreversible = ['cloudflare', 'github'].includes(platform.id)
  return <div className="modal-layer"><section className="modal confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
    <div className="modal-header"><div><span className="page-eyebrow">確認下架</span><h2 id="confirm-title">{resource.name}</h2><p>{irreversible ? `${platform.name} 沒有可逆的暫停 API；此操作會移除目前部署或 Pages 設定。` : '內容將停止公開，但可稍後從此處重新發布。'}</p></div></div>
    <div className="confirm-body"><strong>{irreversible ? '這不是一般暫停，恢復時可能需要重新部署或設定。' : '確定要暫時下架嗎？'}</strong><div><button className="button secondary" disabled={busy} onClick={onClose}>取消</button><button className="button danger" disabled={busy} onClick={onConfirm}>{busy ? '處理中…' : '確認下架'}</button></div></div>
  </section></div>
}
