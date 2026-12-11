import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { PORT, DATA_DIR, TEMP_DIR, describeTarget, isRemoteDb, STORAGE } from './config.mjs'
import {
  initDb, listImages, getImage, stats, categoryList, categoriesForCover, years,
  all, get, setFavorite, setImageCategories, addTag, removeTag, bulkUpdate,
  listTrashed, deleteImage, createCategory, renameCategory, deleteCategory,
  usingRemote,
} from './db.mjs'
import { ingestFile, thumbPath, ensureThumb, walk, IMAGE_EXT } from './library.mjs'
import { storage, assertStorageReady } from './storage.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const webDir = path.join(here, '..', 'web')

const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit: '1mb' }))

const num = v => (v === undefined || v === '' ? null : Number(v))

/**
 * 图片内容会随库变化（换库、重传、重命名），不能标 immutable 长期缓存。
 * 用 ETag 校验，没变就 304，变了一定会重新拉。
 */
function sendImageFile(req, res, file, contentType) {
  let stat
  try { stat = fs.statSync(file) } catch { return res.status(404).end() }
  const etag = '"' + stat.size.toString(16) + '-' + Math.floor(stat.mtimeMs).toString(16) + '"'
  res.setHeader('etag', etag)
  res.setHeader('cache-control', 'private, no-cache')
  if (req.headers['if-none-match'] === etag) return res.status(304).end()
  res.setHeader('content-type', contentType)
  fs.createReadStream(file).pipe(res)
}

/* ---------- 运行状态 ---------- */
app.get('/api/health', async (req, res) => {
  const s = await stats()
  res.json({
    ok: true,
    database: isRemoteDb ? 'remote' : 'local',
    storage: storage.driver,
    dataDir: DATA_DIR,
    target: describeTarget(),
    images: s.total,
  })
})

/* ---------- 读取 ---------- */
app.get('/api/bootstrap', async (req, res) => {
  const cats = await categoryList()
  const withCovers = await Promise.all(cats.map(async c => ({ ...c, covers: await categoriesForCover(c.id) })))
  const s = await stats()
  res.json({
    stats: s,
    categories: withCovers,
    years: await years(),
    mode: {
      database: isRemoteDb ? 'remote' : 'local',
      storage: storage.driver === 's3' ? 'remote' : 'local',
    },
    storage: {
      usedBytes: Number(s.bytes || 0),
      quotaBytes: STORAGE.quotaBytes,
      source: storage.driver === 's3' ? STORAGE.label : '本机磁盘',
    },
  })
})

app.get('/api/images', async (req, res) => {
  const { view = 'all', q = '', year = '', cursor = '' } = req.query
  res.json(await listImages({
    view: String(view), q: String(q), year: String(year),
    categoryId: num(req.query.category),
    cursor: cursor ? String(cursor) : null,
    limit: Math.min(Number(req.query.limit) || 60, 120),
  }))
})

app.get('/api/images/:id', async (req, res) => {
  const img = await getImage(Number(req.params.id))
  if (!img) return res.status(404).json({ error: 'not_found' })
  res.json(img)
})

app.get('/api/images/:id/file', async (req, res) => {
  const row = await get('SELECT sha256, ext, mime, storage_key FROM images WHERE id = ?', [Number(req.params.id)])
  if (!row) return res.status(404).end()
  const size = String(req.query.size || 'preview')

  if (size === 'original') {
    const key = row.storage_key || storage.keyFor(row.sha256, row.ext)
    if (storage.isRemote) {
      const url = await storage.presignGet(key)
      if (url) {
        res.setHeader('cache-control', 'private, max-age=60')
        return res.redirect(302, url)
      }
      // 预签名不可用时由服务端代理原图（七牛等兼容实现的兜底）
      try {
        const buf = await storage.readBuffer(key)
        res.setHeader('content-type', row.mime)
        res.setHeader('cache-control', 'private, max-age=60')
        return res.end(buf)
      } catch {
        return res.status(404).end()
      }
    }
    const file = storage.localPath(key)
    return sendImageFile(req, res, file, row.mime)
  }

  const width = size === 'thumb' ? 320 : 1280
  let file = thumbPath(row.sha256, width)
  if (!fs.existsSync(file)) {
    const key = row.storage_key || storage.keyFor(row.sha256, row.ext)
    try {
      const generated = await ensureThumb(row.sha256, width, () => storage.readBuffer(key))
      if (!generated) return res.status(404).end()
      file = generated
    } catch {
      return res.status(404).end()
    }
  }
  return sendImageFile(req, res, file, 'image/webp')
})

/* ---------- 单图操作 ---------- */
app.patch('/api/images/:id', async (req, res) => {
  const id = Number(req.params.id)
  if (typeof req.body.favorite === 'boolean') await setFavorite(id, req.body.favorite)
  res.json(await getImage(id))
})

app.patch('/api/images/:id/categories', async (req, res) => {
  const id = Number(req.params.id)
  const add = Array.isArray(req.body.add) ? req.body.add.map(Number).filter(Boolean) : []
  const remove = Array.isArray(req.body.remove) ? req.body.remove.map(Number).filter(Boolean) : []
  await setImageCategories(id, { add, remove })
  res.json(await getImage(id))
})

app.post('/api/images/:id/tags', async (req, res) => {
  const id = Number(req.params.id)
  const name = String(req.body.name || '').trim()
  if (!name) return res.status(400).json({ error: 'empty_tag' })
  await addTag(id, name)
  res.json(await getImage(id))
})

app.delete('/api/images/:id/tags/:tagId', async (req, res) => {
  await removeTag(Number(req.params.id), Number(req.params.tagId))
  res.json(await getImage(Number(req.params.id)))
})

/* ---------- 批量 ---------- */
app.post('/api/bulk', async (req, res) => {
  const ids = (Array.isArray(req.body.ids) ? req.body.ids : []).map(Number).filter(Boolean)
  const action = String(req.body.action || '')
  if (!ids.length) return res.json({ changed: 0 })
  const changed = await bulkUpdate({ ids, action, categoryId: req.body.categoryId ? Number(req.body.categoryId) : null })
  res.json({ changed })
})

app.post('/api/trash/empty', async (req, res) => {
  const rows = await listTrashed()
  for (const row of rows) {
    const key = row.storage_key || storage.keyFor(row.sha256, row.ext)
    await storage.delete(key)
    for (const width of [320, 1280]) {
      try { fs.unlinkSync(thumbPath(row.sha256, width)) } catch {}
    }
    await deleteImage(row.id)
  }
  res.json({ removed: rows.length })
})

/* ---------- 分类 ---------- */
app.get('/api/categories', async (req, res) => {
  const cats = await categoryList()
  const withCovers = await Promise.all(cats.map(async c => ({ ...c, covers: await categoriesForCover(c.id) })))
  res.json(withCovers)
})

app.post('/api/categories', async (req, res) => {
  const name = String(req.body.name || '').trim()
  if (!name) return res.status(400).json({ error: 'empty_name' })
  const created = await createCategory(name)
  if (created.error) return res.status(409).json({ error: created.error })
  res.json({ ...created, n: 0, covers: [] })
})

app.patch('/api/categories/:id', async (req, res) => {
  const name = String(req.body.name || '').trim()
  if (!name) return res.status(400).json({ error: 'empty_name' })
  await renameCategory(Number(req.params.id), name)
  res.json(await categoryList())
})

app.delete('/api/categories/:id', async (req, res) => {
  await deleteCategory(Number(req.params.id))
  res.json({ ok: true })
})

/* ---------- 导入 ---------- */
app.post('/api/import/upload', async (req, res) => {
  const filename = path.basename(String(req.query.filename || req.get('x-filename') || 'upload.bin'))
  const categoryId = num(req.query.category)
  const tmp = path.join(TEMP_DIR, crypto.randomUUID() + path.extname(filename))
  await new Promise((resolve, reject) => {
    const out = fs.createWriteStream(tmp)
    req.pipe(out)
    out.on('finish', resolve)
    out.on('error', reject)
  })
  try {
    res.json(await ingestFile(tmp, { filename, categoryId }))
  } finally {
    fs.promises.unlink(tmp).catch(() => {})
  }
})

app.post('/api/import/path', async (req, res) => {
  const target = String(req.body.path || '').trim()
  const categoryId = req.body.categoryId ? Number(req.body.categoryId) : null
  if (!target) return res.status(400).json({ error: 'empty_path' })
  const abs = path.resolve(target)
  if (!fs.existsSync(abs)) return res.status(400).json({ error: 'not_found', path: abs })

  const files = []
  const fileStat = fs.statSync(abs)
  if (fileStat.isFile()) { if (IMAGE_EXT.has(path.extname(abs).toLowerCase())) files.push(abs) }
  else for (const file of walk(abs)) files.push(file)

  const result = { added: 0, duplicate: 0, failed: 0, total: files.length, items: [] }
  for (const file of files) {
    try {
      const r = await ingestFile(file, { filename: path.basename(file), sourcePath: file, categoryId })
      if (r.status === 'added') result.added++
      else if (r.status === 'duplicate') result.duplicate++
      else result.failed++
      if (result.items.length < 40) result.items.push({ ...r, path: file })
    } catch (err) {
      console.error('[import]', file, err?.message || err)
      result.failed++
    }
  }
  res.json(result)
})

/* ---------- 静态页面（Vite 构建产物） ---------- */
const distDir = path.join(webDir, 'dist')
const hasBuild = fs.existsSync(path.join(distDir, 'index.html'))

if (hasBuild) {
  app.use(express.static(distDir, {
    index: 'index.html',
    setHeaders(res, filePath) {
      if (filePath.endsWith('index.html')) res.setHeader('cache-control', 'no-store')
      else res.setHeader('cache-control', 'public, max-age=31536000, immutable')
    },
  }))
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next()
    res.sendFile(path.join(distDir, 'index.html'))
  })
} else {
  app.get('/', (req, res) => {
    res.status(503).type('text/plain; charset=utf-8')
      .send('前端尚未构建。开发模式：pnpm dev（Vite 在 http://127.0.0.1:5173）。生产模式：pnpm build 后重启。')
  })
}

app.use((err, req, res, next) => {
  console.error('[api]', err)
  res.status(500).json({ error: 'internal', message: String(err?.message || err) })
})

try {
  assertStorageReady()
} catch (err) {
  console.error('\n[配置错误] ' + err.message + '\n')
  process.exit(1)
}

await initDb()
const target = describeTarget()
app.listen(PORT, '127.0.0.1', () => {
  console.log('Lumora running on http://127.0.0.1:' + PORT)
  console.log('  数据库：' + target.db + (usingRemote ? '  ← 云端' : ''))
  console.log('  原图：  ' + target.storage)
  console.log('  数据目录：' + DATA_DIR)
})
