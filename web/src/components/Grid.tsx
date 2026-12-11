import { useEffect, useRef } from 'react'
import { Icon } from './Icon'
import type { ImageRow } from '../lib/types'
import { thumbUrl } from '../lib/api'
import { LogoLoader } from './LogoLoader'

export function Grid({
  images, selected, onToggle, onOpen, onLoadMore, canLoadMore, loading, empty, onImport,
}: {
  images: ImageRow[]
  selected: Set<number>
  onToggle: (id: number, additive: boolean) => void
  onOpen: (index: number) => void
  onLoadMore: () => void
  canLoadMore: boolean
  loading: boolean
  empty: { title: string; hint: string; action?: boolean } | null
  onImport: () => void
}) {
  const sentinel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => { if (entries.some(e => e.isIntersecting) && canLoadMore) onLoadMore() },
      { rootMargin: '900px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [canLoadMore, onLoadMore])

  return (
    <>
      <div className="grid">
        {loading && images.length === 0 ? (
          <div className="grid-skel"><LogoLoader size={26} variant="shimmer" label="加载中" /></div>
        ) : null}
        {images.map((img, index) => {
          const cat = img.categories[0]
          const isSel = selected.has(img.id)
          return (
            <div
              key={img.id}
              className={'tile' + (isSel ? ' sel' : '')}
              onClick={(e) => {
                if ((e.target as HTMLElement).closest('.check')) {
                  e.preventDefault()
                  onToggle(img.id, true)
                } else if (selected.size > 0) {
                  onToggle(img.id, true)
                } else {
                  onOpen(index)
                }
              }}
            >
              <img className="ph" loading="lazy" decoding="async" src={thumbUrl(img.id)} alt={img.filename} />
              <div className="check"><Icon name="check" /></div>
              {img.favorite ? <div className="tile-fav"><Icon name="star" className="i" /></div> : null}
              {cat ? <div className="tile-badge">{cat.name}</div> : null}
            </div>
          )
        })}
        {loading && images.length === 0 ? Array.from({ length: 12 }, (_, i) => <div key={'sk' + i} className="skel" />) : null}
      </div>

      {empty && images.length === 0 && !loading ? (
        <div className="empty">
          <b>{empty.title}</b>
          <span>{empty.hint}</span>
          {empty.action ? <button className="btn btn-sm" onClick={onImport}>导入图片</button> : null}
        </div>
      ) : null}

      <div ref={sentinel} className="sentinel" />
    </>
  )
}
