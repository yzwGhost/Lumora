import { useState } from 'react'
import { Icon } from './Icon'
import { ConfirmDialog, FormDialog } from './Modal'
import type { Category, Stats } from '../lib/types'
import { api, thumbUrl } from '../lib/api'

export function CategoriesPage({
  categories, stats, onOpen, onRefresh, onCreate, notify,
}: {
  categories: Category[]
  stats: Stats | null
  onOpen: (id: number) => void
  onRefresh: () => void
  onCreate: () => void
  notify: (msg: string) => void
}) {
  const [renaming, setRenaming] = useState<Category | null>(null)
  const [removing, setRemoving] = useState<Category | null>(null)

  return (
    <>
      <div className="page-h">
        <h2>全部分类</h2>
        <span className="muted">点封面进入分类，拖动排序暂未开放</span>
        <span className="spacer">
          <button className="btn btn-sm" onClick={onCreate}>
            <Icon name="plus" className="s14" />新建分类
          </button>
        </span>
      </div>

      <div className="cat-grid">
        {categories.map(c => {
          const covers = c.covers.slice(0, 3)
          return (
            <div className="cat" key={c.id}>
              <div className="cat-cover" onClick={() => onOpen(c.id)}>
                {covers.length ? covers.map((id, i) => (
                  <img key={id} className={i === 0 ? 'big' : ''} src={thumbUrl(id)} alt="" />
                )) : <div className="none"><Icon name="folder" /></div>}
              </div>
              <div className="cat-meta">
                <b>{c.name}</b>
                <span className="count">{c.n} 张</span>
                <button className="mini" title="重命名" onClick={() => setRenaming(c)}><Icon name="pencil" /></button>
                <button className="mini" title="删除" onClick={() => setRemoving(c)}><Icon name="trash" /></button>
              </div>
            </div>
          )
        })}

        <div className="cat-new" onClick={onCreate}>
          <div className="di"><Icon name="plus" className="s16" /></div>
          <span>新建分类</span>
        </div>
      </div>

      <div className="hint">
        <Icon name="folder" className="s14" />
        一张图片可以同时属于多个分类；删除分类不会删除图片，只会移出该分类。
      </div>

      <FormDialog
        open={!!renaming}
        onOpenChange={(v) => { if (!v) setRenaming(null) }}
        title="重命名分类"
        label="分类名称"
        defaultValue={renaming?.name ?? ''}
        onSubmit={async (name) => {
          if (!renaming) return
          await api.renameCategory(renaming.id, name)
          onRefresh()
          notify('已重命名为「' + name + '」')
        }}
      />

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(v) => { if (!v) setRemoving(null) }}
        title={'删除分类「' + (removing?.name ?? '') + '」？'}
        description="图片不会被删除，只会从这个分类里移出。"
        confirmText="删除分类"
        onConfirm={async () => {
          if (!removing) return
          await api.deleteCategory(removing.id)
          setRemoving(null)
          onRefresh()
          notify('分类已删除')
        }}
      />
    </>
  )
}
