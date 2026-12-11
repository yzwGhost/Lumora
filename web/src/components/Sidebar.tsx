import { Icon } from './Icon'
import type { Boot, Route, View } from '../lib/types'
import { fmtBytes } from '../lib/utils'

const NAV: { view: View; label: string; icon: 'grid' | 'clock' | 'inbox' | 'star' | 'trash'; count: keyof Boot['stats'] }[] = [
  { view: 'all', label: '全部图片', icon: 'grid', count: 'total' },
  { view: 'recent', label: '最近导入', icon: 'clock', count: 'recent' },
  { view: 'untagged', label: '未分类', icon: 'inbox', count: 'untagged' },
  { view: 'favorites', label: '收藏', icon: 'star', count: 'favorites' },
  { view: 'trash', label: '回收站', icon: 'trash', count: 'trashed' },
]

const DOT_COLORS = ['#E08A5B', '#7FA08C', '#8C93B8', '#D9A65D', '#A79A8A', '#C98A9E', '#74A3A6']

export function Sidebar({
  boot, route, onNavigate, onNewCategory, onImport,
}: {
  boot: Boot | null
  route: Route | null
  onNavigate: (r: Route) => void
  onNewCategory: () => void
  onImport: () => void
}) {
  const stats = boot?.stats
  const categories = boot?.categories ?? []
  // 容量：已用来自库统计，总量来自配置的配额（S3_QUOTA_GB）
  const usedBytes = boot?.storage?.usedBytes ?? stats?.bytes ?? 0
  const quotaBytes = boot?.storage?.quotaBytes ?? 0
  const ratio = quotaBytes > 0 ? usedBytes / quotaBytes : 0
  const nearFull = quotaBytes > 0 && ratio >= 0.9
  const remaining = Math.max(0, quotaBytes - usedBytes)
  // 剩余量向下取一位小数，避免「已用 8 MB / 剩 10.0 GB」这种看着矛盾的显示
  const remainingLabel = remaining >= 1024 ** 3
    ? (Math.floor((remaining / 1024 ** 3) * 10) / 10).toFixed(1) + ' GB'
    : fmtBytes(remaining)
  return (
    <aside className="sidebar">
      <div className="brand">
        <img className="brand-logo" src="/logo-horizontal.svg" alt="Lumora" width={100} height={28} />
      </div>

      <button className="btn btn-primary btn-block" onClick={onImport}>
        <Icon name="upload" className="s16" />导入图片
      </button>

      <nav className="nav">
        {NAV.map(item => {
          const active = route?.kind === 'list' && route.view === item.view && !route.categoryId
          return (
            <button
              key={item.view}
              className={'nav-item' + (active ? ' active' : '')}
              onClick={() => onNavigate({ kind: 'list', view: item.view, categoryId: null })}
            >
              <Icon name={item.icon} className="s16" />
              {item.label}
              <span className="count">{Number(stats?.[item.count] ?? 0).toLocaleString()}</span>
            </button>
          )
        })}
      </nav>

      <div className="nav-head">
        <span>分类</span>
        <button onClick={onNewCategory} title="新建分类"><Icon name="plus" className="s14" /></button>
      </div>
      <nav className="nav" style={{ marginTop: 0 }}>
        {categories.length === 0 ? (
          <span className="muted" style={{ padding: '6px 9px' }}>还没有分类</span>
        ) : categories.map((c, i) => {
          const active = route?.kind === 'list' && route.categoryId === c.id
          return (
            <button
              key={c.id}
              className={'nav-item' + (active ? ' active' : '')}
              onClick={() => onNavigate({ kind: 'list', view: 'all', categoryId: c.id })}
            >
              <span className="dot" style={{ ['--c' as string]: DOT_COLORS[i % DOT_COLORS.length] }} />
              {c.name}
              <span className="count">{c.n}</span>
            </button>
          )
        })}
      </nav>

      <div className="sidebar-foot">
        <div className="storage">
          <div className="storage-row">
            <span>库存储</span>
            <span className="storage-num">
              <b>{fmtBytes(usedBytes)}</b>
              {quotaBytes > 0 ? <span>/ {fmtBytes(quotaBytes)}</span> : null}
            </span>
          </div>
          {quotaBytes > 0
            ? <div className="bar"><i style={{ width: Math.min(100, ratio * 100) + '%' }} /></div>
            : <div className="bar idle" />}
          <div className="storage-meta">
            <span className="src">
              <Icon name="cloud" className="s14" />
              {boot?.storage?.source ?? ''}
            </span>
            <span className={nearFull ? 'warn-txt' : undefined}>
              {quotaBytes > 0 ? '剩余 ' + remainingLabel : '总量未配置'}
            </span>
          </div>
        </div>
      </div>
    </aside>
  )
}
