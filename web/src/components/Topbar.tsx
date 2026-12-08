import { useEffect, useRef } from 'react'
import { Icon } from './Icon'

export function Topbar({
  title, subtitle, query, onQuery, inTrash, onEmptyTrash,
}: {
  title: string
  subtitle: string
  query: string
  onQuery: (v: string) => void
  inTrash: boolean
  onEmptyTrash: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  return (
    <header className="topbar">
      <div className="crumb">
        <h1>{title}</h1>
        <span className="sub">{subtitle}</span>
      </div>
      <div className="topbar-right">
        <div className="search">
          <Icon name="search" className="s16" />
          <input
            ref={inputRef}
            value={query}
            placeholder="搜索图片文件名"
            onChange={(e) => onQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') onQuery('') }}
          />
          <kbd>Ctrl K</kbd>
        </div>
        {inTrash ? (
          <button className="icon-btn bordered" onClick={onEmptyTrash} title="清空回收站">
            <Icon name="trash" className="s16" />
          </button>
        ) : null}
        <a className="icon-btn bordered" href="#/categories" title="分类管理">
          <Icon name="folder" className="s16" />
        </a>
      </div>
    </header>
  )
}
