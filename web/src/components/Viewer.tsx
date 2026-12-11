import * as DialogPrimitive from '@radix-ui/react-dialog'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Icon } from './Icon'
import { FormDialog } from './Modal'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import type { Category, ImageDetail, ImageRow } from '../lib/types'
import { originalUrl, previewUrl, thumbUrl } from '../lib/api'
import { LogoLoader } from './LogoLoader'
import { fmtBytes, fmtTime } from '../lib/utils'

type Props = {
  images: ImageRow[]
  index: number
  detail: ImageDetail | null
  categories: Category[]
  onClose: () => void
  onStep: (delta: number) => void
  onSelect: (index: number) => void
  onToggleFavorite: () => void
  onTrash: () => void
  onAddCategory: (categoryId: number) => Promise<void>
  onRemoveCategory: (categoryId: number) => Promise<void>
  onAddTag: (name: string) => Promise<void>
  onRemoveTag: (tagId: number) => Promise<void>
}

function PreviewPhoto({ id, alt }: { id: number; alt: string }) {
  const [state, setState] = useState<'loading' | 'loaded' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const photoRef = useRef<HTMLImageElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ pointerId: number; x: number; y: number; panX: number; panY: number } | null>(null)

  const clampPan = (x: number, y: number, scale: number) => {
    const photo = photoRef.current
    const frame = frameRef.current
    if (!photo || !frame) return { x: 0, y: 0 }
    const maxX = Math.max(0, (photo.offsetWidth * scale - frame.clientWidth) / 2)
    const maxY = Math.max(0, (photo.offsetHeight * scale - frame.clientHeight) / 2)
    return { x: Math.max(-maxX, Math.min(maxX, x)), y: Math.max(-maxY, Math.min(maxY, y)) }
  }
  const changeZoom = (step: number) => {
    const next = Math.max(0.5, Math.min(4, zoom + step))
    setZoom(next)
    setPan(prev => clampPan(prev.x, prev.y, next))
  }
  const stopDrag = (pointerId: number) => {
    if (dragRef.current?.pointerId !== pointerId) return
    dragRef.current = null
    setDragging(false)
    if (frameRef.current?.hasPointerCapture(pointerId)) frameRef.current.releasePointerCapture(pointerId)
  }

  return (
    <>
      <div
        className={'v-photo-frame' + (zoom > 1 && state === 'loaded' ? ' can-pan' : '') + (dragging ? ' dragging' : '')}
        ref={frameRef}
        onPointerDown={(e) => {
          if (zoom <= 1 || state !== 'loaded' || e.button !== 0) return
          e.preventDefault()
          e.currentTarget.setPointerCapture(e.pointerId)
          dragRef.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y }
          setDragging(true)
        }}
        onPointerMove={(e) => {
          const drag = dragRef.current
          if (drag?.pointerId !== e.pointerId) return
          setPan(clampPan(drag.panX + e.clientX - drag.x, drag.panY + e.clientY - drag.y, zoom))
        }}
        onPointerUp={(e) => stopDrag(e.pointerId)}
        onPointerCancel={(e) => stopDrag(e.pointerId)}
      >
        {state === 'loading' ? <LogoLoader size={48} variant="sunrise" label="正在加载图片" /> : null}
        {state === 'error' ? (
          <div className="v-photo-error" role="alert">
            <span>图片加载失败</span>
            <button type="button" onClick={() => { setState('loading'); setAttempt(n => n + 1) }}>重试</button>
          </div>
        ) : null}
        <img
          ref={photoRef}
          className="v-photo"
          src={previewUrl(id) + (attempt ? `&retry=${attempt}` : '')}
          alt={alt}
          draggable={false}
          style={{ visibility: state === 'loaded' ? 'visible' : 'hidden', transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
          onLoad={() => setState('loaded')}
          onError={() => setState('error')}
        />
      </div>
      <div className="v-zoom" role="group" aria-label="图片缩放">
        <button type="button" title="缩小" aria-label="缩小图片" disabled={state !== 'loaded' || zoom <= 0.5} onClick={() => changeZoom(-0.25)}>−</button>
        <button type="button" className="v-zoom-level" title="适合窗口" aria-label="重置缩放为适合窗口" disabled={state !== 'loaded'} onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }) }}>{Math.round(zoom * 100)}%</button>
        <button type="button" title="放大" aria-label="放大图片" disabled={state !== 'loaded' || zoom >= 4} onClick={() => changeZoom(0.25)}>+</button>
      </div>
    </>
  )
}

// 本地请求很快时避免加载动效闪烁到看不见。
async function withMutationFeedback(task: Promise<void>) {
  await Promise.all([task, new Promise<void>(resolve => setTimeout(resolve, 320))])
}

export function Viewer(props: Props) {
  const { images, index, detail, categories, onClose, onStep, onSelect } = props
  const [tagOpen, setTagOpen] = useState(false)
  const [categoryOpen, setCategoryOpen] = useState(false)
  const [pendingCategory, setPendingCategory] = useState<{ imageId: number; action: '添加' | '移出' } | null>(null)
  const [pendingRemoval, setPendingRemoval] = useState<{ imageId: number; tagId: number } | null>(null)
  const img = images[index]
  if (!img) return null

  const from = Math.max(0, index - 6)
  const to = Math.min(images.length, index + 7)
  const strip = images.slice(from, to)
  const remaining = categories.filter(c => !detail?.categories.some(x => x.id === c.id))
  const removingTag = pendingRemoval?.imageId === img.id ? pendingRemoval.tagId : null
  const categoryAction = pendingCategory?.imageId === img.id ? pendingCategory.action : null

  const mutateCategory = async (categoryId: number, action: '添加' | '移出') => {
    if (pendingCategory || pendingRemoval || !detail || detail.id !== img.id) return
    setCategoryOpen(false)
    setPendingCategory({ imageId: img.id, action })
    try {
      await withMutationFeedback(action === '添加' ? props.onAddCategory(categoryId) : props.onRemoveCategory(categoryId))
    } catch (err) {
      toast.error(`${action}分类失败：` + (err as Error).message)
    } finally {
      setPendingCategory(null)
    }
  }

  const removeTag = async (tagId: number) => {
    if (pendingCategory || pendingRemoval || !detail || detail.id !== img.id) return
    setPendingRemoval({ imageId: img.id, tagId })
    try {
      await withMutationFeedback(props.onRemoveTag(tagId))
    } catch (err) {
      toast.error('删除标签失败：' + (err as Error).message)
    } finally {
      setPendingRemoval(null)
    }
  }

  return (
    <>
      <DialogPrimitive.Root open onOpenChange={(o) => { if (!o) onClose() }}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay style={{ display: 'none' }} />
          <DialogPrimitive.Content
            className="viewer"
            aria-describedby={undefined}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') onStep(-1)
              if (e.key === 'ArrowRight') onStep(1)
            }}
          >
            <DialogPrimitive.Title className="sr-only">{img.filename}</DialogPrimitive.Title>

            <header className="v-top">
              <div className="v-head">
                <div className="v-title">{img.filename}</div>
                <div className="v-path">{img.source_path ? '来源 ' + img.source_path : ''}</div>
              </div>
              <div className="v-actions">
                <button className={'v-btn' + (detail?.favorite ? ' on' : '')} onClick={props.onToggleFavorite}>
                  {detail?.favorite ? '已收藏' : '收藏'}
                </button>
                <button className="v-btn" onClick={() => window.open(originalUrl(img.id), '_blank')}>打开原图</button>
                <button className="v-btn" onClick={props.onTrash}>{detail?.status === 'trashed' ? '恢复' : '删除'}</button>
                <button className="v-btn strong" onClick={onClose}>关闭</button>
              </div>
            </header>

            <div className="v-body">
              <section className="v-stage">
                <div className="v-canvas">
                  <PreviewPhoto key={img.id} id={img.id} alt={img.filename} />
                  <span className="v-count">{index + 1} / {images.length}</span>
                  <button className="v-nav prev" onClick={() => onStep(-1)} title="上一张"><Icon name="left" /></button>
                  <button className="v-nav next" onClick={() => onStep(1)} title="下一张"><Icon name="right" /></button>
                </div>
                <div className="v-strip">
                  {strip.map((it, i) => {
                    const idx = from + i
                    return (
                      <button
                        key={it.id}
                        className={'thumbn' + (idx === index ? ' on' : '')}
                        onClick={() => { if (idx !== index) onSelect(idx) }}
                      >
                        <img loading="lazy" src={thumbUrl(it.id)} alt="" />
                      </button>
                    )
                  })}
                </div>
              </section>

              <aside className="v-side">
                <h3 className="side-h">文件信息</h3>
                <div className="kv"><span>尺寸</span><b>{detail?.width || '?'} × {detail?.height || '?'}</b></div>
                <div className="kv"><span>大小</span><b>{fmtBytes(detail?.bytes ?? img.bytes)}</b></div>
                <div className="kv"><span>格式</span><b>{(detail?.ext || img.ext || '').toUpperCase()}</b></div>
                <div className="kv"><span>拍摄时间</span><b>{detail?.taken_at ? fmtTime(detail.taken_at) : '未知'}</b></div>
                <div className="kv"><span>设备</span><b>{detail?.camera || '—'}</b></div>
                <div className="kv"><span>镜头</span><b>{detail?.lens || '—'}</b></div>
                <div className="kv"><span>导入时间</span><b>{fmtTime(detail?.imported_at || img.imported_at)}</b></div>

                <h3 className="side-h sp">分类</h3>
                <div className="tags" aria-busy={categoryAction !== null}>
                  {detail?.categories.map(c => (
                    <span className="tagx" key={c.id}>
                      {c.name}
                      <button type="button" onClick={() => void mutateCategory(c.id, '移出')} disabled={categoryAction !== null || removingTag !== null} title="移出分类" aria-label={`从分类 ${c.name} 移出`}><Icon name="x" /></button>
                    </span>
                  ))}
                  <Popover open={categoryOpen} onOpenChange={setCategoryOpen}>
                    <PopoverTrigger asChild>
                      <button className="tagx add" disabled={categoryAction !== null || removingTag !== null || !detail || detail.id !== img.id}><Icon name="plus" />添加</button>
                    </PopoverTrigger>
                    <PopoverContent side="bottom" align="start">
                      {remaining.length === 0 ? (
                        <div className="pop-empty">没有可添加的分类</div>
                      ) : remaining.map(c => (
                        <button key={c.id} className="pop-row" onClick={() => void mutateCategory(c.id, '添加')}>{c.name}</button>
                      ))}
                    </PopoverContent>
                  </Popover>
                  {categoryAction !== null ? (
                    <span className="tag-pending" role="status"><LogoLoader size={18} variant="shimmer" label="" />正在{categoryAction}分类…</span>
                  ) : null}
                </div>

                <h3 className="side-h sp">标签</h3>
                <div className="tags" aria-busy={removingTag !== null}>
                  {detail?.tags.map(t => (
                    <span className="tagx" key={t.id}>
                      {t.name}
                      <button type="button" onClick={() => void removeTag(t.id)} disabled={removingTag !== null || categoryAction !== null} title="删除标签" aria-label={`删除标签 ${t.name}`}><Icon name="x" /></button>
                    </span>
                  ))}
                  <button className="tagx add" onClick={() => setTagOpen(true)} disabled={removingTag !== null || categoryAction !== null || !detail || detail.id !== img.id}><Icon name="plus" />添加</button>
                  {removingTag !== null ? (
                    <span className="tag-pending" role="status"><LogoLoader size={18} variant="shimmer" label="" />正在删除标签…</span>
                  ) : null}
                </div>

                {img.source_path ? (
                  <>
                    <h3 className="side-h sp">来源</h3>
                    <div className="kv"><span>原始路径</span><b>{img.source_path}</b></div>
                  </>
                ) : null}
              </aside>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <FormDialog
        open={tagOpen}
        onOpenChange={setTagOpen}
        title="添加标签"
        label="标签名"
        confirmText="添加"
        onSubmit={(name) => withMutationFeedback(props.onAddTag(name))}
      />
    </>
  )
}
