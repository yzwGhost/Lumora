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
  return (
    <aside className="sidebar">
      <div className="brand">
        <img className="brand-logo" src="/logo-horizontal.png" alt="Lumora" width={82} height={28} />
        <span className="brand-sub">本地图库</span>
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
          <div className="storage-row"><span>库存储</span><span>{fmtBytes(stats?.bytes)}</span></div>
          <div className="bar"><i style={{ width: Math.min(100, ((stats?.bytes ?? 0) / (50 * 1024 ** 3)) * 100) + '%' }} /></div>
        </div>
      </div>
    </aside>
  )
}
