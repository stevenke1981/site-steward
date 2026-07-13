import { useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import ConnectionsView from './ConnectionsView.jsx'
import { safeExternalUrl } from './api.js'
import './styles.css'

const platformCatalog = [
  { name: 'Cloudflare Pages', short: 'CF', tone: 'amber', type: '靜態網站、HTML、Vue、React' },
  { name: 'GitHub Pages', short: 'GH', tone: 'slate', type: 'GitHub 專案展示頁' },
  { name: 'Vercel', short: 'V', tone: 'violet', type: 'React / Next.js 前端' },
  { name: 'Netlify', short: 'N', tone: 'cyan', type: '一般前端網站、表單、Jamstack' },
  { name: 'Render', short: 'R', tone: 'blue', type: 'Node.js / Python / 後端 API' },
  { name: 'WordPress.com', short: 'W', tone: 'rose', type: 'WordPress 部落格' },
]

const initialSites = [
  {
    id: 1,
    name: '塔羅牌每日指引',
    owner: 'Mia Chen',
    platform: 'Cloudflare Pages',
    status: 'pending',
    kind: '內容更新',
    updated: '8 分鐘前',
    description: '新增每日占卜內容與牌義分類，預計本週上線。',
    url: 'tarot-daily.pages.dev',
  },
  {
    id: 2,
    name: '森林系攝影作品集',
    owner: 'Ethan Lin',
    platform: 'Vercel',
    status: 'published',
    kind: '網站',
    updated: '今天 09:42',
    description: '個人攝影作品集，使用 Next.js 建置。',
    url: 'ethan-forest.vercel.app',
  },
  {
    id: 3,
    name: 'Open Source Starter Kit',
    owner: 'Kevin Wu',
    platform: 'GitHub Pages',
    status: 'approved',
    kind: '網站',
    updated: '昨天 16:20',
    description: 'GitHub 專案說明與文件站，等待首次發布。',
    url: 'kevinwu.github.io/starter-kit',
  },
  {
    id: 4,
    name: '小島咖啡電子報',
    owner: 'Yuki Wang',
    platform: 'Netlify',
    status: 'published',
    kind: '內容更新',
    updated: '昨天 11:08',
    description: '每週咖啡豆與店內活動的內容專頁。',
    url: 'island-coffee.netlify.app',
  },
  {
    id: 5,
    name: '資料工程筆記',
    owner: 'Alex Kao',
    platform: 'Render',
    status: 'unpublished',
    kind: '網站',
    updated: '7 月 11 日',
    description: 'Python 技術文章與 API 範例，暫停公開維護。',
    url: 'data-notes.onrender.com',
  },
  {
    id: 6,
    name: '城市散步誌',
    owner: 'Nora Huang',
    platform: 'WordPress.com',
    status: 'rejected',
    kind: '內容更新',
    updated: '7 月 10 日',
    description: '需要補上圖片授權說明後重新送審。',
    url: 'citywalk.wordpress.com',
  },
  {
    id: 7,
    name: '工作室服務頁',
    owner: 'Aria Studio',
    platform: 'Cloudflare Pages',
    status: 'published',
    kind: '網站',
    updated: '7 月 9 日',
    description: '工作室服務與聯絡表單，已啟用自訂網域。',
    url: 'aria-studio.com',
  },
]

const initialActivity = [
  { id: 1, tone: 'green', title: '森林系攝影作品集已發布', detail: 'Ethan Lin · Vercel', time: '今天 09:42' },
  { id: 2, tone: 'amber', title: '收到新的內容更新申請', detail: '塔羅牌每日指引 · Mia Chen', time: '8 分鐘前' },
  { id: 3, tone: 'blue', title: '工作室服務頁完成同步', detail: 'Cloudflare Pages · 自訂網域', time: '昨天 18:16' },
  { id: 4, tone: 'red', title: '城市散步誌申請需要補件', detail: 'WordPress.com · Nora Huang', time: '7 月 10 日' },
]

const navItems = [
  { id: 'dashboard', label: '總覽', icon: 'grid' },
  { id: 'sites', label: '網站與內容', icon: 'globe' },
  { id: 'requests', label: '申請審核', icon: 'inbox', badge: true },
  { id: 'connections', label: '平台連線', icon: 'lock' },
  { id: 'activity', label: '活動紀錄', icon: 'pulse' },
]

const statusLabels = {
  pending: '待審核',
  approved: '已核准',
  published: '已發布',
  unpublished: '已下架',
  rejected: '需補件',
}

const actionLabels = {
  pending: '核准',
  approved: '發布',
  published: '下架',
  unpublished: '重新發布',
  rejected: '查看申請',
}

function Icon({ name, size = 18, stroke = 1.8 }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: stroke, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.2 2.5 3.2 5.5 3.2 9s-1 6.5-3.2 9c-2.2-2.5-3.2-5.5-3.2-9S9.8 5.5 12 3Z" /></>,
    inbox: <><path d="M4 4h16v12H4z" /><path d="m4 12 3 3h10l3-3M8 8h8" /><path d="M8 20h8" /></>,
    pulse: <><path d="M3 12h4l2-6 4 12 2-6h6" /><circle cx="3" cy="12" r="1" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></>,
    bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
    check: <path d="m5 12 4 4L19 6" />,
    close: <><path d="M6 6l12 12M18 6 6 18" /></>,
    menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
    more: <><circle cx="5" cy="12" r="1" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1" fill="currentColor" stroke="none" /></>,
    external: <><path d="M14 5h5v5M19 5l-8 8" /><path d="M19 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" /></>,
    filter: <><path d="M4 6h16M7 12h10M10 18h4" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    refresh: <><path d="M20 11a8 8 0 0 0-14.8-4L3 10" /><path d="M3 5v5h5M4 13a8 8 0 0 0 14.8 4L21 14" /><path d="M21 19v-5h-5" /></>,
    zap: <path d="m13 2-9 12h7l-1 8 9-12h-7l1-8Z" />,
    lock: <><rect x="5" y="10" width="14" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
  }
  return <svg {...common}>{paths[name] || paths.grid}</svg>
}

function PlatformMark({ platform, size = 'md' }) {
  const item = platformCatalog.find((entry) => entry.name === platform) || platformCatalog[0]
  return <span className={`platform-mark ${item.tone} ${size}`} aria-hidden="true">{item.short}</span>
}

function StatusBadge({ status }) {
  return <span className={`status-badge ${status}`}><span className="status-dot" />{statusLabels[status]}</span>
}

function Button({ children, variant = 'secondary', icon, className = '', ...props }) {
  return <button className={`button ${variant} ${className}`} {...props}>{icon && <Icon name={icon} size={16} />}{children}</button>
}

function App() {
  const [activeView, setActiveView] = useState('dashboard')
  const [sites, setSites] = useState(initialSites)
  const [activity, setActivity] = useState(initialActivity)
  const [selectedId, setSelectedId] = useState(1)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [showModal, setShowModal] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [toast, setToast] = useState(null)

  const pendingCount = sites.filter((site) => site.status === 'pending').length
  const publishedCount = sites.filter((site) => site.status === 'published').length
  const selectedSite = sites.find((site) => site.id === selectedId) || sites[0]

  const filteredSites = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    return sites.filter((site) => {
      const matchesQuery = !normalizedQuery || [site.name, site.owner, site.platform, site.url].some((value) => value.toLowerCase().includes(normalizedQuery))
      const matchesStatus = statusFilter === 'all' || site.status === statusFilter
      return matchesQuery && matchesStatus
    })
  }, [query, sites, statusFilter])

  function notify(message, tone = 'success') {
    setToast({ message, tone })
    window.setTimeout(() => setToast(null), 3200)
  }

  function addActivity(title, detail, tone = 'green') {
    setActivity((items) => [{ id: Date.now(), title, detail, tone, time: '剛剛' }, ...items])
  }

  function transitionSite(id, forcedAction) {
    const site = sites.find((item) => item.id === id)
    if (!site) return
    const nextStatus = forcedAction || ({ pending: 'approved', approved: 'published', published: 'unpublished', unpublished: 'published' }[site.status])
    if (!nextStatus) {
      setSelectedId(id)
      setActiveView('requests')
      notify('已開啟申請詳情', 'info')
      return
    }
    setSites((items) => items.map((item) => item.id === id ? { ...item, status: nextStatus, updated: '剛剛' } : item))
    const actionName = nextStatus === 'published' ? '發布' : nextStatus === 'unpublished' ? '下架' : nextStatus === 'approved' ? '核准' : '更新'
    addActivity(`${site.name}已${actionName}`, `${site.owner} · ${site.platform}`, nextStatus === 'unpublished' ? 'amber' : 'green')
    notify(`${site.name}已${actionName}`)
  }

  function createRequest(form) {
    const newSite = {
      id: Date.now(),
      name: form.name,
      owner: form.owner,
      platform: form.platform,
      status: 'pending',
      kind: form.kind,
      updated: '剛剛',
      description: form.description || '等待審核的網站申請。',
      url: form.url || '尚未設定網址',
    }
    setSites((items) => [newSite, ...items])
    setSelectedId(newSite.id)
    addActivity('收到新的網站申請', `${form.name} · ${form.owner}`, 'amber')
    setShowModal(false)
    setActiveView('requests')
    notify('申請已送出，等待審核')
  }

  function navigate(view) {
    setActiveView(view)
    setMobileNavOpen(false)
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNavOpen ? 'open' : ''}`}>
        <div className="sidebar-top">
          <div className="brand-lockup"><span className="brand-mark"><span /></span><span>site steward</span></div>
          <button className="icon-button mobile-close" onClick={() => setMobileNavOpen(false)} aria-label="關閉導覽"><Icon name="close" /></button>
        </div>

        <div className="workspace-switcher">
          <div className="workspace-avatar">SS</div>
          <div><span className="eyebrow">工作區</span><strong>盛達的內容中心</strong></div>
          <Icon name="chevron" size={15} />
        </div>

        <nav className="primary-nav" aria-label="主要導覽">
          <span className="nav-label">工作台</span>
          {navItems.map((item) => <button key={item.id} className={`nav-item ${activeView === item.id ? 'active' : ''}`} onClick={() => navigate(item.id)}><Icon name={item.icon} /><span>{item.label}</span>{item.badge && pendingCount > 0 && <span className="nav-badge">{pendingCount}</span>}</button>)}
        </nav>

        <div className="sidebar-rule" />
        <div className="sidebar-section">
          <span className="nav-label">快速操作</span>
          <button className="nav-item" onClick={() => setShowModal(true)}><Icon name="plus" /><span>申請新網站</span></button>
          <button className="nav-item" onClick={() => { setActiveView('sites'); setStatusFilter('published'); setMobileNavOpen(false) }}><Icon name="globe" /><span>查看已發布</span></button>
        </div>

        <div className="sidebar-footer">
          <div className="secure-note"><Icon name="lock" size={15} /><span>所有變更都有操作紀錄</span></div>
          <div className="user-row"><div className="user-avatar">盛</div><div><strong>盛達</strong><span>管理員</span></div><button className="icon-button" aria-label="更多帳號選項"><Icon name="more" /></button></div>
        </div>
      </aside>
      {mobileNavOpen && <button className="sidebar-scrim" aria-label="關閉導覽" onClick={() => setMobileNavOpen(false)} />}

      <main className="main-content">
        <header className="topbar">
          <div className="topbar-left"><button className="icon-button mobile-menu" onClick={() => setMobileNavOpen(true)} aria-label="開啟導覽"><Icon name="menu" /></button><span className="breadcrumb">工作台 <span>/</span> {navItems.find((item) => item.id === activeView)?.label}</span></div>
          <div className="topbar-actions"><div className="sync-status"><span className="sync-dot" />剛剛同步</div><button className="icon-button notification-button" aria-label="通知"><Icon name="bell" /><span /></button><div className="top-avatar">盛</div></div>
        </header>

        <div className="page-content">
          {activeView === 'dashboard' && <Dashboard sites={sites} pendingCount={pendingCount} publishedCount={publishedCount} selectedSite={selectedSite} onSelect={setSelectedId} onAction={transitionSite} onNavigate={navigate} onCreate={() => setShowModal(true)} />}
          {activeView === 'sites' && <SitesView sites={filteredSites} query={query} setQuery={setQuery} statusFilter={statusFilter} setStatusFilter={setStatusFilter} onSelect={setSelectedId} onAction={transitionSite} onCreate={() => setShowModal(true)} />}
          {activeView === 'requests' && <RequestsView sites={filteredSites} query={query} setQuery={setQuery} statusFilter={statusFilter} setStatusFilter={setStatusFilter} onSelect={setSelectedId} onAction={transitionSite} onCreate={() => setShowModal(true)} />}
          {activeView === 'connections' && <ConnectionsView notify={notify} />}
          {activeView === 'activity' && <ActivityView activity={activity} onNavigate={navigate} />}
        </div>
      </main>

      {showModal && <RequestModal onClose={() => setShowModal(false)} onSubmit={createRequest} />}
      {toast && <div className={`toast ${toast.tone}`} role="status"><span className="toast-icon"><Icon name={toast.tone === 'info' ? 'pulse' : 'check'} size={15} /></span>{toast.message}</div>}
    </div>
  )
}

function PageHeader({ eyebrow, title, description, action }) {
  return <div className="page-header"><div><span className="page-eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{action}</div>
}

function Dashboard({ sites, pendingCount, publishedCount, selectedSite, onSelect, onAction, onNavigate, onCreate }) {
  const reviewItems = sites.filter((site) => site.status === 'pending' || site.status === 'rejected')
  const platformCounts = platformCatalog.map((platform) => ({ ...platform, count: sites.filter((site) => site.platform === platform.name).length, live: sites.filter((site) => site.platform === platform.name && site.status === 'published').length })).filter((platform) => platform.count > 0)
  return <>
    <PageHeader eyebrow="週一 · 7 月 13 日" title="早安，盛達" description={`這裡是所有網站內容的控制中心。今天有 ${pendingCount} 個申請需要你的決定。`} action={<Button variant="primary" icon="plus" onClick={onCreate}>申請新網站</Button>} />

    <section className="metric-grid" aria-label="核心指標">
      <Metric label="管理中的網站" value={sites.length} suffix="個" detail="較上週" trend="+2" trendTone="positive" icon="globe" />
      <Metric label="已發布" value={publishedCount} suffix="個" detail="目前公開中" trend="穩定" trendTone="neutral" icon="zap" />
      <Metric label="待處理申請" value={pendingCount} suffix="件" detail="最早 8 分鐘前" trend={pendingCount > 0 ? '需處理' : '已清空'} trendTone={pendingCount > 0 ? 'warning' : 'positive'} icon="inbox" />
      <Metric label="本週發布次數" value="08" suffix="次" detail="最近 7 天" trend="+14%" trendTone="positive" icon="pulse" />
    </section>

    <section className="dashboard-grid">
      <div className="panel review-panel">
        <div className="panel-heading"><div><span className="panel-kicker">需要你的注意</span><h2>申請審核佇列</h2></div><button className="text-link" onClick={() => onNavigate('requests')}>查看全部 <Icon name="arrow" size={15} /></button></div>
        {reviewItems.length > 0 ? <div className="review-list">{reviewItems.slice(0, 3).map((site) => <ReviewRow key={site.id} site={site} onSelect={onSelect} onAction={onAction} />)}</div> : <EmptyState title="目前沒有待審申請" description="新的申請會出現在這裡。" />}
        <div className="review-footer"><span><span className="live-dot" /> 審核規則已更新</span><button onClick={() => onNavigate('requests')}>進入申請審核 <Icon name="arrow" size={14} /></button></div>
      </div>

      <div className="panel selected-panel">
        <div className="panel-heading"><div><span className="panel-kicker">快速檢視</span><h2>選取的網站</h2></div><button className="icon-button" aria-label="更多網站選項"><Icon name="more" /></button></div>
        <SiteInspector site={selectedSite} onAction={onAction} onNavigate={onNavigate} />
      </div>
    </section>

    <section className="lower-grid">
      <div className="panel platform-panel"><div className="panel-heading"><div><span className="panel-kicker">平台分布</span><h2>連線中的平台</h2></div><button className="icon-button" aria-label="重新整理平台狀態"><Icon name="refresh" size={17} /></button></div><div className="platform-list">{platformCounts.map((platform) => <PlatformRow key={platform.name} platform={platform} />)}</div><button className="panel-link" onClick={() => onNavigate('sites')}>管理所有平台 <Icon name="arrow" size={14} /></button></div>
      <div className="panel activity-panel"><div className="panel-heading"><div><span className="panel-kicker">最近 7 天</span><h2>發布活動</h2></div><button className="text-link" onClick={() => onNavigate('activity')}>活動紀錄 <Icon name="arrow" size={15} /></button></div><PublishChart /></div>
    </section>
  </>
}

function Metric({ label, value, suffix, detail, trend, trendTone, icon }) {
  return <div className="metric"><div className="metric-top"><span>{label}</span><span className="metric-icon"><Icon name={icon} size={16} /></span></div><div className="metric-value">{value}<small>{suffix}</small></div><div className="metric-foot"><span>{detail}</span><b className={trendTone}>{trend}</b></div></div>
}

function ReviewRow({ site, onSelect, onAction }) {
  return <div className="review-row" onClick={() => onSelect(site.id)}><PlatformMark platform={site.platform} /><div className="review-info"><div className="review-title"><strong>{site.name}</strong><StatusBadge status={site.status} /></div><span>{site.owner} · {site.platform}</span><small>{site.updated}</small></div><div className="row-actions"><Button variant="quiet" onClick={(event) => { event.stopPropagation(); onAction(site.id, site.status === 'rejected' ? undefined : 'approved') }}>{site.status === 'rejected' ? '查看' : '核准'}</Button><button className="icon-button" aria-label={`查看 ${site.name}`} onClick={() => onSelect(site.id)}><Icon name="chevron" size={17} /></button></div></div>
}

function SiteInspector({ site, onAction, onNavigate }) {
  if (!site) return <EmptyState title="尚無選取網站" description="從網站清單中選取一個項目。" />
  const href = safeExternalUrl(site.url)
  return <div className="inspector"><div className="inspector-hero"><PlatformMark platform={site.platform} size="lg" /><div><h3>{site.name}</h3><span>{site.url}</span></div>{href && <a className="icon-button" aria-label="開啟網站" href={href} target="_blank" rel="noopener noreferrer"><Icon name="external" size={16} /></a>}</div><div className="inspector-status"><StatusBadge status={site.status} /><span>最後更新 {site.updated}</span></div><p className="inspector-description">{site.description}</p><div className="inspector-meta"><div><span>負責人</span><strong>{site.owner}</strong></div><div><span>用途</span><strong>{site.kind}</strong></div></div><div className="inspector-actions">{site.status === 'pending' && <Button variant="primary" onClick={() => onAction(site.id)}>核准申請</Button>}{site.status === 'approved' && <Button variant="primary" icon="zap" onClick={() => onAction(site.id)}>立即發布</Button>}{site.status === 'published' && <Button variant="danger" onClick={() => onAction(site.id)}>下架網站</Button>}{site.status === 'unpublished' && <Button variant="primary" icon="zap" onClick={() => onAction(site.id)}>重新發布</Button>}{site.status === 'rejected' && <Button variant="secondary" onClick={() => onNavigate('requests')}>查看補件要求</Button>}<button className="quiet-link" onClick={() => onNavigate('sites')}>查看完整資料 <Icon name="arrow" size={14} /></button></div></div>
}

function PlatformRow({ platform }) {
  const percent = platform.count ? Math.round((platform.live / platform.count) * 100) : 0
  return <div className="platform-row"><PlatformMark platform={platform.name} /><div className="platform-info"><div><strong>{platform.name}</strong><span>{platform.live}/{platform.count} 已發布</span></div><div className="progress"><span style={{ width: `${Math.max(percent, 12)}%` }} /></div></div><span className="platform-percent">{percent}%</span></div>
}

function PublishChart() {
  return <div className="chart-wrap"><div className="chart-header"><div><strong>+32%</strong><span>較前一週</span></div><span className="chart-legend"><i />發布 <i className="draft" />下架</span></div><div className="chart"><div className="chart-y"><span>8</span><span>6</span><span>4</span><span>2</span><span>0</span></div><svg viewBox="0 0 560 170" preserveAspectRatio="none" role="img" aria-label="最近七天的發布活動趨勢圖"><defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#efb36c" stopOpacity=".28" /><stop offset="1" stopColor="#efb36c" stopOpacity="0" /></linearGradient></defs><path className="chart-area" d="M0 132 C48 122 62 125 95 105 S150 118 180 98 S235 98 268 80 S328 94 355 66 S410 76 445 50 S490 54 560 20 V170 H0Z" /><path className="chart-line" d="M0 132 C48 122 62 125 95 105 S150 118 180 98 S235 98 268 80 S328 94 355 66 S410 76 445 50 S490 54 560 20" /><circle cx="445" cy="50" r="4" /><circle cx="560" cy="20" r="4" /></svg><div className="chart-x"><span>7/7</span><span>7/8</span><span>7/9</span><span>7/10</span><span>7/11</span><span>7/12</span><span>今天</span></div></div></div>
}

function SitesView({ sites, query, setQuery, statusFilter, setStatusFilter, onSelect, onAction, onCreate }) {
  return <><PageHeader eyebrow="內容資產" title="網站與內容" description="管理所有平台的網站狀態、擁有者與發布內容。" action={<Button variant="primary" icon="plus" onClick={onCreate}>申請新網站</Button>} /><ListToolbar query={query} setQuery={setQuery} statusFilter={statusFilter} setStatusFilter={setStatusFilter} count={sites.length} /><div className="panel table-panel"><div className="table-wrap"><SiteTable sites={sites} onSelect={onSelect} onAction={onAction} /></div></div></>
}

function RequestsView({ sites, query, setQuery, statusFilter, setStatusFilter, onSelect, onAction, onCreate }) {
  const requests = sites.filter((site) => site.status === 'pending' || site.status === 'rejected')
  const visible = requests.filter((site) => !query.trim() || [site.name, site.owner, site.platform].some((value) => value.toLowerCase().includes(query.trim().toLowerCase())))
  return <><PageHeader eyebrow="工作佇列" title="申請審核" description="檢查新的網站與內容更新申請，決定是否核准發布。" action={<Button variant="secondary" icon="plus" onClick={onCreate}>申請新網站</Button>} /><div className="request-summary"><div><span className="summary-number">{requests.filter((site) => site.status === 'pending').length}</span><span>等待你的決定</span></div><div><span className="summary-number amber-text">{requests.filter((site) => site.status === 'rejected').length}</span><span>需要補件</span></div><div className="summary-note"><Icon name="lock" size={14} /> 審核後才可發布到公開網域</div></div><ListToolbar query={query} setQuery={setQuery} statusFilter={statusFilter} setStatusFilter={setStatusFilter} count={visible.length} requestMode /><div className="panel table-panel"><div className="table-wrap"><SiteTable sites={visible} onSelect={onSelect} onAction={onAction} requestMode /></div>{visible.length === 0 && <EmptyState title="沒有符合的申請" description="調整搜尋條件，或建立一個新的網站申請。" action={<Button variant="secondary" onClick={onCreate}>建立申請</Button>} />}</div></>
}

function ListToolbar({ query, setQuery, statusFilter, setStatusFilter, count, requestMode = false }) {
  return <div className="list-toolbar"><label className="search-field"><Icon name="search" size={17} /><span className="sr-only">搜尋網站</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={requestMode ? '搜尋申請名稱、負責人…' : '搜尋網站、平台或負責人…'} /></label><div className="toolbar-right"><label className="filter-select"><Icon name="filter" size={15} /><span className="sr-only">狀態篩選</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">全部狀態</option><option value="pending">待審核</option><option value="approved">已核准</option><option value="published">已發布</option><option value="unpublished">已下架</option><option value="rejected">需補件</option></select></label><span className="result-count">{count} 個項目</span></div></div>
}

function SiteTable({ sites, onSelect, onAction, requestMode = false }) {
  return <table className="sites-table"><caption className="sr-only">{requestMode ? '申請審核清單' : '網站與內容清單'}</caption><thead><tr><th>網站／內容</th><th>平台</th><th>負責人</th><th>狀態</th><th>最後更新</th><th><span className="sr-only">操作</span></th></tr></thead><tbody>{sites.map((site) => <tr key={site.id} onClick={() => onSelect(site.id)}><td data-label="網站／內容"><div className="site-cell"><PlatformMark platform={site.platform} /><div><strong>{site.name}</strong><span>{site.kind} · {site.url}</span></div></div></td><td data-label="平台"><span className="platform-name"><PlatformMark platform={site.platform} size="sm" />{site.platform}</span></td><td data-label="負責人">{site.owner}</td><td data-label="狀態"><StatusBadge status={site.status} /></td><td data-label="最後更新"><span className="updated-cell"><Icon name="calendar" size={14} />{site.updated}</span></td><td data-label="操作"><div className="table-actions">{site.status !== 'rejected' && <Button variant={site.status === 'published' ? 'danger-quiet' : 'quiet'} onClick={(event) => { event.stopPropagation(); onAction(site.id) }}>{actionLabels[site.status]}</Button>}{site.status === 'rejected' && <Button variant="quiet" onClick={(event) => { event.stopPropagation(); onAction(site.id) }}>查看補件</Button>}<button className="icon-button" aria-label={`查看 ${site.name}`} onClick={(event) => { event.stopPropagation(); onSelect(site.id) }}><Icon name="chevron" size={16} /></button></div></td></tr>)}</tbody></table>
}

function ActivityView({ activity, onNavigate }) {
  return <><PageHeader eyebrow="可追溯性" title="活動紀錄" description="所有申請、發布、下架與平台同步都會在這裡留下紀錄。" action={<Button variant="secondary" icon="refresh">重新整理</Button>} /><div className="activity-layout"><div className="panel activity-feed-panel"><div className="panel-heading"><div><span className="panel-kicker">即時更新</span><h2>所有活動</h2></div><span className="live-pill"><span className="live-dot" />即時</span></div><div className="activity-feed">{activity.map((item) => <div className="activity-item" key={item.id}><div className={`activity-marker ${item.tone}`}><Icon name={item.tone === 'red' ? 'inbox' : item.tone === 'amber' ? 'pulse' : 'check'} size={15} /></div><div className="activity-copy"><strong>{item.title}</strong><span>{item.detail}</span></div><time>{item.time}</time></div>)}</div></div><div className="panel log-panel"><span className="panel-kicker">權限與安全</span><h2>操作原則</h2><p>Site Steward 將每次狀態變更與發布動作記錄在同一條時間線，方便團隊追蹤與回溯。</p><div className="principle"><Icon name="lock" size={16} /><span>僅管理員可發布或下架公開內容</span></div><div className="principle"><Icon name="check" size={16} /><span>審核通過後才開放發布動作</span></div><button className="panel-link" onClick={() => onNavigate('requests')}>查看待審申請 <Icon name="arrow" size={14} /></button></div></div></>
}

function EmptyState({ title, description, action }) {
  return <div className="empty-state"><div className="empty-icon"><Icon name="inbox" size={19} /></div><strong>{title}</strong><span>{description}</span>{action}</div>
}

function RequestModal({ onClose, onSubmit }) {
  const [form, setForm] = useState({ name: '', owner: '', platform: 'Cloudflare Pages', kind: '新網站', url: '', description: '' })
  const canSubmit = form.name.trim() && form.owner.trim()
  function update(field, value) { setForm((current) => ({ ...current, [field]: value })) }
  function submit(event) { event.preventDefault(); if (canSubmit) onSubmit(form) }
  return <div className="modal-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="request-title"><div className="modal-header"><div><span className="page-eyebrow">新申請</span><h2 id="request-title">申請新網站</h2><p>填寫基本資料，送出後會進入審核佇列。</p></div><button className="icon-button" onClick={onClose} aria-label="關閉申請視窗"><Icon name="close" /></button></div><form onSubmit={submit}><div className="form-grid"><label className="form-field full"><span>網站／內容名稱 <em>*</em></span><input autoFocus value={form.name} onChange={(event) => update('name', event.target.value)} placeholder="例如：品牌電子報" required /></label><label className="form-field"><span>負責人 <em>*</em></span><input value={form.owner} onChange={(event) => update('owner', event.target.value)} placeholder="姓名或團隊名稱" required /></label><label className="form-field"><span>用途類型</span><select value={form.kind} onChange={(event) => update('kind', event.target.value)}><option>新網站</option><option>內容更新</option><option>活動頁</option><option>技術文件</option></select></label><label className="form-field full"><span>發布平台 <em>*</em></span><select value={form.platform} onChange={(event) => update('platform', event.target.value)}>{platformCatalog.map((platform) => <option key={platform.name}>{platform.name}</option>)}</select><small>{platformCatalog.find((platform) => platform.name === form.platform)?.type}</small></label><label className="form-field full"><span>預計網址</span><input value={form.url} onChange={(event) => update('url', event.target.value)} placeholder="可稍後補上" /></label><label className="form-field full"><span>申請說明</span><textarea value={form.description} onChange={(event) => update('description', event.target.value)} placeholder="簡單說明這次申請要發布的內容…" rows="3" /></label></div><div className="modal-footer"><span><Icon name="lock" size={14} /> 送出後會通知審核管理員</span><div><Button variant="secondary" type="button" onClick={onClose}>取消</Button><Button variant="primary" type="submit" disabled={!canSubmit}>送出申請 <Icon name="arrow" size={15} /></Button></div></div></form></section></div>
}

createRoot(document.getElementById('root')).render(<App />)
