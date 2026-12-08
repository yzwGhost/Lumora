import { Icon } from './Icon'
import type { Category } from '../lib/types'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'

export function SelectionBar({
  count, trashMode, categories, onMove, onFavorite, onTrash, onClear,
}: {
  count: number
  trashMode: boolean
  categories: Category[]
  onMove: (categoryId: number) => void
  onFavorite: () => void
  onTrash: () => void
  onClear: () => void
}) {
  if (!count) return null
  return (
    <div className="selbar">
      <strong>已选 {count} 张</strong>

      <Popover>
        <PopoverTrigger asChild>
          <button className="sb-btn"><Icon name="folder" />移动到分类</button>
        </PopoverTrigger>
        <PopoverContent side="top" align="start">
          {categories.length === 0 ? (
            <div className="pop-empty">还没有分类，先去「分类管理」建一个</div>
          ) : categories.map(c => (
            <button key={c.id} className="pop-row" onClick={() => onMove(c.id)}>
              {c.name}
              <span className="muted" style={{ marginLeft: 'auto' }}>{c.n}</span>
            </button>
          ))}
        </PopoverContent>
      </Popover>

      <button className="sb-btn" onClick={onFavorite}><Icon name="star" />收藏</button>
      <button className="sb-btn" onClick={onTrash}><Icon name="trash" />{trashMode ? '恢复' : '删除'}</button>
      <span className="sb-sep" />
      <button className="sb-x" onClick={onClear} aria-label="取消选择"><Icon name="x" /></button>
    </div>
  )
}
