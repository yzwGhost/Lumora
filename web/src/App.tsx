import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Sidebar } from './components/Sidebar'
import { Topbar } from './components/Topbar'
import { Grid } from './components/Grid'
import { SelectionBar } from './components/SelectionBar'
import { Viewer } from './components/Viewer'
import { ImportDialog } from './components/ImportDialog'
import { LogoLoader } from './components/LogoLoader'
import { CategoriesPage } from './components/CategoriesPage'
import { ConfirmDialog, FormDialog } from './components/Modal'
import { api } from './lib/api'
import type { Boot, ImageDetail, ImageRow, Route, View } from './lib/types'

const VIEW_TITLES: Record<View, string> = {
  all: '全部图片', recent: '最近导入', untagged: '未分类', favorites: '收藏', trash: '回收站',
}

function parseHash(): Route {
  const raw = location.hash.replace(/^#\/?/, '')
  const parts = raw.split('/').filter(Boolean)
  if (!parts.length) return { kind: 'list', view: 'all', categoryId: null }
  if (parts[0] === 'categories') return { kind: 'categories' }
  if (parts[0] === 'category' && parts[1]) return { kind: 'list', view: 'all', categoryId: Number(parts[1]) }
  if (['all', 'recent', 'untagged', 'favorites', 'trash'].includes(parts[0])) {
    return { kind: 'list', view: parts[0] as View, categoryId: null }
  }
  return { kind: 'list', view: 'all', categoryId: null }
}

type PendingConfirm = null | { title: string; description?: string; confirmText?: string; onConfirm: () => void | Promise<void> }

export default function App() {
  const [boot, setBoot] = useState<Boot | null>(null)
  const [route, setRoute] = useState<Route>(parseHash)
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [year, setYear] = useState('')
  const [images, setImages] = useState<ImageRow[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [viewerIndex, setViewerIndex] = useState<number | null>(null)
  const [detail, setDetail] = useState<ImageDetail | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [createCategoryOpen, setCreateCategoryOpen] = useState(false)
  const [confirm, setConfirm] = useState<PendingConfirm>(null)
  const tokenRef = useRef(0)

  const listView: View = route.kind === 'list' ? route.view : 'all'
  const categoryId = route.kind === 'list' ? route.categoryId : null
  const category = boot?.categories.find(c => c.id === categoryId) ?? null

  const refreshBoot = useCallback(async () => {
    try { setBoot(await api.boot()) } catch (err) { toast('读取资料库失败：' + (err as Error).message) }
  }, [])

  useEffect(() => { refreshBoot() }, [refreshBoot])

  useEffect(() => {
    const onHash = () => setRoute(parseHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 260)
    return () => clearTimeout(t)
  }, [query])

  const routeKey = route.kind === 'categories' ? 'categories' : `list:${route.view}:${route.categoryId ?? ''}`

  const loadFirst = useCallback(async () => {
    if (route.kind === 'categories') return
    const token = ++tokenRef.current
    setLoading(true)
    try {
      const data = await api.images({
        view: route.view,
        category: route.categoryId ?? undefined,
        q: debouncedQuery,
        year,
        limit: 60,
      })
      if (token !== tokenRef.current) return
      setImages(data.items)
      setCursor(data.nextCursor)
    } catch (err) {
      if (token === tokenRef.current) toast('加载失败：' + (err as Error).message)
    } finally {
      if (token === tokenRef.current) setLoading(false)
    }
  }, [route, debouncedQuery, year])

  useEffect(() => {
    setSelected(new Set())
    setImages([])
    setCursor(null)
    loadFirst()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey, debouncedQuery, year])

  const loadMore = useCallback(async () => {
    if (loading || !cursor || route.kind === 'categories') return
    const token = tokenRef.current
    setLoading(true)
    try {
      const data = await api.images({
        view: route.view,
        category: route.categoryId ?? undefined,
        q: debouncedQuery,
        year,
        cursor,
        limit: 60,
      })
      if (token !== tokenRef.current) return
      setImages(prev => [...prev, ...data.items])
      setCursor(data.nextCursor)
    } catch (err) {
      toast('加载失败：' + (err as Error).message)
    } finally {
      if (token === tokenRef.current) setLoading(false)
    }
  }, [loading, cursor, route, debouncedQuery, year])

  useEffect(() => {
    if (route.kind !== 'categories') refreshBoot()
  }, [routeKey, refreshBoot, route.kind])

  /* 详情 */
  const currentImage = viewerIndex === null ? null : images[viewerIndex] ?? null
  useEffect(() => {
    if (!currentImage) { setDetail(null); return }
    let alive = true
    api.image(currentImage.id).then(d => { if (alive) setDetail(d) }).catch(() => {})
    return () => { alive = false }
  }, [currentImage?.id])

  const replaceInList = (img: ImageDetail) => {
    setImages(prev => prev.map(r => (r.id === img.id ? { ...r, ...img } : r)))
  }

  const afterMutation = () => { refreshBoot(); loadFirst() }

  /* 选择 */
  const toggleSelect = (id: number, additive: boolean) => {
    setSelected(prev => {
      const next = additive ? new Set(prev) : new Set<number>()
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const bulk = async (action: string, categoryIdToSet?: number) => {
    const ids = [...selected]
    if (!ids.length) return
    await api.bulk({ ids, action, categoryId: categoryIdToSet })
    setSelected(new Set())
    afterMutation()
    toast(
      action === 'trash' ? `已移入回收站 ${ids.length} 张`
        : action === 'restore' ? `已恢复 ${ids.length} 张`
        : action === 'category' ? `已归类 ${ids.length} 张`
        : `已收藏 ${ids.length} 张`,
    )
  }

  /* 观看器操作 */
  const toggleFavorite = async () => {
    if (!detail) return
    const updated = await api.patchImage(detail.id, { favorite: !detail.favorite })
    setDetail(updated)
    replaceInList(updated)
    refreshBoot()
    toast(updated.favorite ? '已收藏' : '已取消收藏')
  }

  const trashCurrent = () => {
    if (!detail) return
    const restoring = detail.status === 'trashed'
    if (restoring) {
      api.bulk({ ids: [detail.id], action: 'restore' }).then(() => {
        setViewerIndex(null)
        afterMutation()
        toast('已恢复')
      })
      return
    }
    setConfirm({
      title: '把这张图片移入回收站？',
      description: '之后可以在回收站里恢复。',
      confirmText: '移入回收站',
      onConfirm: async () => {
        await api.bulk({ ids: [detail.id], action: 'trash' })
        setViewerIndex(null)
        afterMutation()
        toast('已移入回收站')
      },
    })
  }

  const addCategoryToImage = async (cid: number) => {
    if (!detail || detail.id !== currentImage?.id) return
    const updated = await api.imageCategories(detail.id, { add: [cid] })
    setDetail(prev => prev?.id === updated.id ? updated : prev)
    replaceInList(updated)
    refreshBoot()
  }

  const removeCategoryFromImage = async (cid: number) => {
    if (!detail || detail.id !== currentImage?.id) return
    const updated = await api.imageCategories(detail.id, { remove: [cid] })
    setDetail(prev => prev?.id === updated.id ? updated : prev)
    replaceInList(updated)
    refreshBoot()
  }

  const addTag = async (name: string) => {
    if (!detail || detail.id !== currentImage?.id) return
    const updated = await api.addTag(detail.id, name)
    setDetail(prev => prev?.id === updated.id ? updated : prev)
  }

  const removeTag = async (tagId: number) => {
    if (!detail || detail.id !== currentImage?.id) return
    const updated = await api.removeTag(detail.id, tagId)
    setDetail(prev => prev?.id === updated.id ? updated : prev)
  }

  /* 空状态 */
  const empty = useMemo(() => {
    if (images.length) return null
    if (debouncedQuery) return { title: '没有找到匹配的图片', hint: `试试别的关键词，或清空搜索「${debouncedQuery}」` }
    if (category) return { title: `「${category.name}」还没有图片`, hint: '在网格里勾选图片，用底部「移动到分类」归类' }
    switch (listView) {
      case 'trash': return { title: '回收站是空的', hint: '删除的图片会先放在这里' }
      case 'favorites': return { title: '还没有收藏', hint: '在图片详情里点「收藏」' }
      case 'untagged': return { title: '所有图片都有分类了', hint: '继续给别的图片挑分类吧' }
      case 'recent': return { title: '最近 7 天没有新导入', hint: '导入新图片后会出现在这里' }
      default: return { title: '图库还是空的', hint: '点击左侧「导入图片」，把第一批照片收进来', action: true }
    }
  }, [images.length, debouncedQuery, category, listView])

  const title = route.kind === 'categories' ? '分类管理' : category ? category.name : VIEW_TITLES[listView]
  const subtitle = route.kind === 'categories'
    ? `${boot?.categories.length ?? 0} 个分类 · ${boot?.stats.untagged ?? 0} 张未归类`
    : loading && !images.length ? '加载中…' : `${images.length}${cursor ? '+' : ''} 张`

  if (!boot) {
    return (
      <div className="boot-splash">
        <LogoLoader size={96} variant="sunrise" label="正在载入图库" />
        <span className="hint">正在载入图库…</span>
      </div>
    )
  }

  return (
    <>
      <div className="app">
        <Sidebar
          boot={boot}
          route={route}
          onNavigate={(r) => { location.hash = r.kind === 'categories' ? '#/categories' : r.categoryId ? '#/category/' + r.categoryId : '#/' + r.view }}
          onNewCategory={() => { setCreateCategoryOpen(true) }}
          onImport={() => { setImportOpen(true) }}
        />

        <main className="main">
          <Topbar
            title={title}
            subtitle={subtitle}
            query={query}
            onQuery={setQuery}
            inTrash={route.kind === 'list' && route.view === 'trash'}
            onEmptyTrash={() => setConfirm({
              title: '彻底删除回收站里的所有图片？',
              description: '此操作不可恢复，原图文件会一并删除。',
              confirmText: '彻底删除',
              onConfirm: async () => {
                const r = await api.emptyTrash()
                afterMutation()
                toast(`已彻底删除 ${r.removed} 张`)
              },
            })}
          />

          <div className="content">
            {route.kind === 'categories' ? (
              <CategoriesPage
                categories={boot?.categories ?? []}
                stats={boot?.stats ?? null}
                onOpen={(id) => { location.hash = '#/category/' + id }}
                onRefresh={refreshBoot}
                onCreate={() => setCreateCategoryOpen(true)}
                notify={(m) => toast(m)}
              />
            ) : (
              <>
                {boot && boot.years.length && listView !== 'trash' ? (
                  <div className="chips">
                    <span className={'chip' + (year ? '' : ' on')} onClick={() => setYear('')}>全部年份</span>
                    {boot.years.map(y => (
                      <span key={y.y} className={'chip' + (year === y.y ? ' on' : '')} onClick={() => setYear(y.y)}>
                        {y.y} 年 <span className="muted">{y.n}</span>
                      </span>
                    ))}
                  </div>
                ) : null}

                <Grid
                  images={images}
                  selected={selected}
                  onToggle={toggleSelect}
                  onOpen={(i) => setViewerIndex(i)}
                  onLoadMore={loadMore}
                  canLoadMore={!!cursor && !loading}
                  loading={loading}
                  empty={empty}
                  onImport={() => setImportOpen(true)}
                />
              </>
            )}
          </div>
        </main>
      </div>

      <SelectionBar
        count={selected.size}
        trashMode={listView === 'trash'}
        categories={boot?.categories ?? []}
        onMove={(cid) => bulk('category', cid)}
        onFavorite={() => bulk('favorite')}
        onTrash={() => {
          if (listView !== 'trash') {
            setConfirm({
              title: `将 ${selected.size} 张图片移入回收站？`,
              description: '之后可以在回收站里恢复。',
              confirmText: '移入回收站',
              onConfirm: () => bulk('trash'),
            })
            return
          }
          bulk('restore')
        }}
        onClear={() => setSelected(new Set())}
      />

      {viewerIndex !== null && currentImage ? (
        <Viewer
          images={images}
          index={viewerIndex}
          detail={detail?.id === currentImage.id ? detail : null}
          categories={boot?.categories ?? []}
          onClose={() => setViewerIndex(null)}
          onStep={(d) => setViewerIndex(i => (i === null ? i : Math.min(images.length - 1, Math.max(0, i + d))))}
          onSelect={(i) => setViewerIndex(i)}
          onToggleFavorite={toggleFavorite}
          onTrash={trashCurrent}
          onAddCategory={addCategoryToImage}
          onRemoveCategory={removeCategoryFromImage}
          onAddTag={addTag}
          onRemoveTag={removeTag}
        />
      ) : null}

      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        categories={boot?.categories ?? []}
        onDone={() => { refreshBoot() ; loadFirst() }}
        notify={(m) => toast(m)}
      />

      <FormDialog
        open={createCategoryOpen}
        onOpenChange={setCreateCategoryOpen}
        title="新建分类"
        label="分类名称"
        confirmText="创建"
        onSubmit={async (name) => {
          try {
            await api.createCategory(name)
            refreshBoot()
            toast('已创建分类「' + name + '」')
          } catch (err) {
            toast((err as Error).message === 'exists' ? '这个分类已存在' : '创建失败')
          }
        }}
      />

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(v) => { if (!v) setConfirm(null) }}
        title={confirm?.title ?? ''}
        description={confirm?.description}
        confirmText={confirm?.confirmText}
        onConfirm={async () => { await confirm?.onConfirm() }}
      />
    </>
  )
}
