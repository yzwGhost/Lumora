import { useRef, useState } from 'react'
import { Modal } from './Modal'
import { Icon } from './Icon'
import { Progress } from './ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'
import type { Category } from '../lib/types'
import { api, thumbUrl } from '../lib/api'
import { fmtBytes } from '../lib/utils'

type Row = {
  key: string
  name: string
  size: number
  status: 'pending' | 'added' | 'duplicate' | 'failed'
  id?: number
  text?: string
}

export function ImportDialog({
  open, onOpenChange, categories, onDone, notify,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  categories: Category[]
  onDone: () => void
  notify: (msg: string) => void
}) {
  const [rows, setRows] = useState<Row[]>([])
  const [busy, setBusy] = useState(false)
  const [percent, setPercent] = useState(0)
  const [progressText, setProgressText] = useState('')
  const [summary, setSummary] = useState('')
  const [categoryId, setCategoryId] = useState('none')
  const [pathValue, setPathValue] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const dirRef = useRef<HTMLInputElement>(null)
  const addedRef = useRef(0)

  const added = rows.filter(r => r.status === 'added').length
  const dup = rows.filter(r => r.status === 'duplicate').length
  const failed = rows.filter(r => r.status === 'failed').length

  function reset() {
    setRows([])
    setBusy(false)
    setPercent(0)
    setProgressText('')
    setSummary('')
    addedRef.current = 0
  }

  function close() {
    onOpenChange(false)
    if (addedRef.current > 0) onDone()
    reset()
  }

  async function importFiles(list: File[]) {
    const files = list.filter(f => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|tiff?|heic|heif)$/i.test(f.name))
    if (!files.length) return notify('没有可导入的图片')
    const base = Date.now()
    const initial: Row[] = files.map((f, i) => ({ key: base + '-' + i, name: f.name, size: f.size, status: 'pending' }))
    setRows(prev => [...prev, ...initial])
    setBusy(true)

    let cursor = 0
    let done = 0
    const total = initial.length
    const patch = (key: string, next: Partial<Row>) =>
      setRows(prev => prev.map(r => (r.key === key ? { ...r, ...next } : r)))

    const worker = async () => {
      while (cursor < files.length) {
        const i = cursor++
        const file = files[i]
        const row = initial[i]
        try {
          const res = await api.upload(file, categoryId === 'none' ? '' : categoryId)
          if (res.status === 'added') {
            addedRef.current += 1
            patch(row.key, { status: 'added', id: res.id, text: '新增' })
          } else if (res.status === 'duplicate') {
            patch(row.key, { status: 'duplicate', text: '已跳过' })
          } else {
            patch(row.key, { status: 'failed', text: res.reason || '失败' })
          }
        } catch {
          patch(row.key, { status: 'failed', text: '失败' })
        }
        done += 1
        setPercent(Math.round((done / total) * 100))
        setProgressText(`导入中 ${done} / ${total}`)
      }
    }
    await Promise.all([worker(), worker(), worker()])
    setBusy(false)
    setPercent(100)
    setProgressText(`处理完成，共 ${total} 个文件`)
    notify(`新增 ${addedRef.current} 张图片`)
  }

  async function runPathImport() {
    const p = pathValue.trim()
    if (!p) return notify('先填一个文件夹路径')
    setBusy(true)
    setProgressText('正在扫描并导入…')
    setPercent(40)
    try {
      const r = await api.importPath(p, categoryId === 'none' ? null : Number(categoryId))
      setPercent(100)
      setProgressText(`完成：新增 ${r.added} · 重复 ${r.duplicate} · 失败 ${r.failed}（共 ${r.total} 个文件）`)
      setSummary(`新增 ${r.added} 张`)
      addedRef.current += r.added
      if (r.added) onDone()
    } catch (err) {
      setProgressText('导入失败：' + (err as Error).message)
      notify('导入失败：' + (err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={(v) => { if (!v) close() }}
      title="导入图片"
      description="图片会复制进本机资料库，按内容指纹自动去重"
      footer={
        <>
          <span className="spacer">
            {rows.length ? `新增 ${added} · 跳过 ${dup} · 失败 ${failed}` : summary}
          </span>
          <button className="btn btn-primary" onClick={close}>完成</button>
        </>
      }
    >
      <div
        className={'drop' + (dragOver ? ' over' : '')}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); if (e.dataTransfer?.files?.length) importFiles(Array.from(e.dataTransfer.files)) }}
      >
        <div className="di"><Icon name="upload" /></div>
        <b>拖拽图片或文件夹到这里</b>
        <span>支持 JPG · PNG · WebP · GIF · AVIF · TIFF</span>
        <div className="row">
          <button className="btn btn-sm" onClick={() => fileRef.current?.click()}>选择文件</button>
          <button className="btn btn-sm" onClick={() => dirRef.current?.click()}>选择文件夹</button>
        </div>
        <div className="path-row">
          <input
            className="input"
            placeholder="或粘贴本机路径，例如 D:\\Photos\\2026-11"
            value={pathValue}
            onChange={(e) => setPathValue(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') runPathImport() }}
          />
          <button className="btn btn-sm" onClick={runPathImport} disabled={busy}>从路径导入</button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => { if (e.target.files) importFiles(Array.from(e.target.files)); e.target.value = '' }}
        />
        <input
          ref={dirRef}
          type="file"
          multiple
          hidden
          {...({ webkitdirectory: '' } as any)}
          onChange={(e) => { if (e.target.files) importFiles(Array.from(e.target.files)); e.target.value = '' }}
        />
      </div>

      <div className="opts">
        <div className="field">
          <label className="field-label">导入到分类</label>
          <Select value={categoryId} onValueChange={setCategoryId}>
            <SelectTrigger className="input"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">未分类</SelectItem>
              {categories.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      {rows.length ? (
        <div className="queue">
          {rows.map(r => (
            <div className="q-row" key={r.key}>
              {r.id ? <img className="q-ph" src={thumbUrl(r.id)} alt="" /> : <div className="q-ph" />}
              <div className="q-name">
                <b>{r.name}</b>
                <span>{fmtBytes(r.size)}</span>
              </div>
              <span className={'badge ' + (r.status === 'added' ? 'ok' : r.status === 'failed' ? 'err' : 'skip')}>
                {r.status === 'pending' ? '等待中' : r.text}
              </span>
            </div>
          ))}
        </div>
      ) : null}

      {progressText ? (
        <div className="prog">
          <span>{progressText}</span>
          <Progress value={percent} />
          <span className="muted">{busy ? '处理中…' : ''}</span>
        </div>
      ) : null}
    </Modal>
  )
}
