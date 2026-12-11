import * as DialogPrimitive from '@radix-ui/react-dialog'
import { useState } from 'react'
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
  onAddCategory: (categoryId: number) => void
  onRemoveCategory: (categoryId: number) => void
  onAddTag: (name: string) => void
  onRemoveTag: (tagId: number) => void
}

export function Viewer(props: Props) {
  const { images, index, detail, categories, onClose, onStep, onSelect } = props
  const [tagOpen, setTagOpen] = useState(false)
  const img = images[index]
  if (!img) return null

  const from = Math.max(0, index - 6)
  const to = Math.min(images.length, index + 7)
  const strip = images.slice(from, to)
  const remaining = categories.filter(c => !detail?.categories.some(x => x.id === c.id))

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
                <LogoLoader size={48} variant="sunrise" label="正在加载图片" />
                <span className="v-count">{index + 1} / {images.length}</span>
                <button className="v-nav prev" onClick={() => onStep(-1)} title="上一张"><Icon name="left" /></button>
                <img className="v-photo" src={previewUrl(img.id)} alt={img.filename} />
                <button className="v-nav next" onClick={() => onStep(1)} title="下一张"><Icon name="right" /></button>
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
                <div className="tags">
                  {detail?.categories.map(c => (
                    <span className="tagx" key={c.id}>
                      {c.name}
                      <button onClick={() => props.onRemoveCategory(c.id)} title="移出分类"><Icon name="x" /></button>
                    </span>
                  ))}
                  <Popover>
                    <PopoverTrigger asChild>
                      <button className="tagx add"><Icon name="plus" />添加</button>
                    </PopoverTrigger>
                    <PopoverContent side="bottom" align="start">
                      {remaining.length === 0 ? (
                        <div className="pop-empty">没有可添加的分类</div>
                      ) : remaining.map(c => (
                        <button key={c.id} className="pop-row" onClick={() => props.onAddCategory(c.id)}>{c.name}</button>
                      ))}
                    </PopoverContent>
                  </Popover>
                </div>

                <h3 className="side-h sp">标签</h3>
                <div className="tags">
                  {detail?.tags.map(t => (
                    <span className="tagx" key={t.id}>
                      {t.name}
                      <button onClick={() => props.onRemoveTag(t.id)} title="删除标签"><Icon name="x" /></button>
                    </span>
                  ))}
                  <button className="tagx add" onClick={() => setTagOpen(true)}><Icon name="plus" />添加</button>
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
        onSubmit={props.onAddTag}
      />
    </>
  )
}
