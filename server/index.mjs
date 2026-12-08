import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import {
  db, DATA, TEMP, listImages, getImage, stats, categoryList, categoriesForCover, years,
} from './db.mjs'
import { ingestFile, originalPath, thumbPath, walk, IMAGE_EXT } from './library.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const webDir = path.join(here, '..', 'web')
const PORT = Number(process.env.PORT || 4312)

const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit: '1mb' }))

const num = v => (v === undefined || v === '' ? null : Number(v))

/* ---------- 读取 ---------- */
app.get('/api/bootstrap', (req, res) => {
  res.json({
    stats: stats(),
    categories: categoryList().map(c => ({ ...c, covers: categoriesForCover(c.id) })),
    years: years(),
  })
})

app.get('/api/images', (req, res) => {
  const { view = 'all', q = '', year = '', cursor = '' } = req.query
  res.json(listImages({
    view: String(view), q: String(q), year: String(year),
    categoryId: num(req.query.category),
    cursor: cursor ? String(cursor) : null,
    limit: Math.min(Number(req.query.limit) || 60, 120),
  }))
})

app.get('/api/images/:id', (req, res) => {
  const img = getImage(Number(req.params.id))
  if (!img) return res.status(404).json({ error: 'not_found' })
  res.json(img)
})

app.get('/api/images/:id/file', (req, res) => {
  const img = db.prepare('SELECT sha256, ext, mime, filename FROM images WHERE id = ?').get(Number(req.params.id))
  if (!img) return res.status(404).end()
  const size = String(req.query.size || 'preview')
  if (size === 'original') {
    const file = originalPath(img.sha256, img.ext)
    if (!fs.existsSync(file)) return res.status(404).end()
    res.setHeader('content-type', img.mime)
    res.setHeader('cache-control', 'public, max-age=31536000, immutable')
    return fs.createReadStream(file).pipe(res)
  }
  const width = size === 'thumb' ? 320 : 1280
  const file = thumbPath(img.sha256, width)
  if (!fs.existsSync(file)) return res.status(404).end()
  res.setHeader('content-type', 'image/webp')
  res.setHeader('cache-control', 'public, max-age=31536000, immutable')
  return fs.createReadStream(file).pipe(res)
})

/* ---------- 单图操作 ---------- */
app.patch('/api/images/:id', (req, res) => {
  const id = Number(req.params.id)
  if (typeof req.body.favorite === 'boolean') {
    db.prepare('UPDATE images SET favorite = ? WHERE id = ?').run(req.body.favorite ? 1 : 0, id)
  }
  res.json(getImage(id))
})

app.patch('/api/images/:id/categories', (req, res) => {
  const id = Number(req.params.id)
  const add = Array.isArray(req.body.add) ? req.body.add.map(Number).filter(Boolean) : []
  const remove = Array.isArray(req.body.remove) ? req.body.remove.map(Number).filter(Boolean) : []
  const tx = db.transaction(() => {
    for (const cid of add) db.prepare('INSERT OR IGNORE INTO image_categories (image_id, category_id) VALUES (?, ?)').run(id, cid)
    for (const cid of remove) db.prepare('DELETE FROM image_categories WHERE image_id = ? AND category_id = ?').run(id, cid)
  })
  tx()
  res.json(getImage(id))
})

app.post('/api/images/:id/tags', (req, res) => {
  const id = Number(req.params.id)
  const name = String(req.body.name || '').trim()
  if (!name) return res.status(400).json({ error: 'empty_tag' })
  db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)').run(name)
  const tag = db.prepare('SELECT id, name FROM tags WHERE name = ?').get(name)
  db.prepare('INSERT OR IGNORE INTO image_tags (image_id, tag_id) VALUES (?, ?)').run(id, tag.id)
  res.json(getImage(id))
})

app.delete('/api/images/:id/tags/:tagId', (req, res) => {
  db.prepare('DELETE FROM image_tags WHERE image_id = ? AND tag_id = ?').run(Number(req.params.id), Number(req.params.tagId))
  res.json(getImage(Number(req.params.id)))
})

/* ---------- 批量 ---------- */
app.post('/api/bulk', (req, res) => {
  const ids = (Array.isArray(req.body.ids) ? req.body.ids : []).map(Number).filter(Boolean)
  const action = String(req.body.action || '')
  const marks = ids.map(() => '?').join(',')
  if (!ids.length) return res.json({ changed: 0 })
  let changed = 0
  const tx = db.transaction(() => {
    if (action === 'trash') changed = db.prepare(`UPDATE images SET status='trashed' WHERE id IN (${marks}) AND status='active'`).run(...ids).changes
    else if (action === 'restore') changed = db.prepare(`UPDATE images SET status='active' WHERE id IN (${marks}) AND status='trashed'`).run(...ids).changes
    else if (action === 'favorite') changed = db.prepare(`UPDATE images SET favorite=1 WHERE id IN (${marks})`).run(...ids).changes
    else if (action === 'unfavorite') changed = db.prepare(`UPDATE images SET favorite=0 WHERE id IN (${marks})`).run(...ids).changes
    else if (action === 'category') {
      const cid = Number(req.body.categoryId)
      for (const id of ids) db.prepare('INSERT OR IGNORE INTO image_categories (image_id, category_id) VALUES (?, ?)').run(id, cid)
      changed = ids.length
    } else if (action === 'uncategory') {
      const cid = Number(req.body.categoryId)
      changed = db.prepare(`DELETE FROM image_categories WHERE category_id = ? AND image_id IN (${marks})`).run(cid, ...ids).changes
    }
  })
  tx()
  res.json({ changed })
})

app.post('/api/trash/empty', (req, res) => {
  const rows = db.prepare("SELECT id, sha256, ext FROM images WHERE status='trashed'").all()
  for (const r of rows) {
    for (const file of [originalPath(r.sha256, r.ext), thumbPath(r.sha256, 320), thumbPath(r.sha256, 1280)]) {
      try { fs.unlinkSync(file) } catch {}
    }
    db.prepare('DELETE FROM images WHERE id = ?').run(r.id)
  }
  res.json({ removed: rows.length })
})

/* ---------- 分类 ---------- */
app.get('/api/categories', (req, res) => {
  res.json(categoryList().map(c => ({ ...c, covers: categoriesForCover(c.id) })))
})

app.post('/api/categories', (req, res) => {
  const name = String(req.body.name || '').trim()
  if (!name) return res.status(400).json({ error: 'empty_name' })
  const exists = db.prepare('SELECT id FROM categories WHERE name = ?').get(name)
  if (exists) return res.status(409).json({ error: 'exists' })
  const sort = db.prepare('SELECT COALESCE(MAX(sort), 0) + 1 AS s FROM categories').get().s
  const info = db.prepare('INSERT INTO categories (name, sort, created_at) VALUES (?, ?, ?)').run(name, sort, new Date().toISOString())
  res.json({ id: Number(info.lastInsertRowid), name, sort, n: 0, covers: [] })
})

app.patch('/api/categories/:id', (req, res) => {
  const name = String(req.body.name || '').trim()
  if (!name) return res.status(400).json({ error: 'empty_name' })
  db.prepare('UPDATE categories SET name = ? WHERE id = ?').run(name, Number(req.params.id))
  res.json(categoryList())
})

app.delete('/api/categories/:id', (req, res) => {
  db.prepare('DELETE FROM categories WHERE id = ?').run(Number(req.params.id))
  res.json({ ok: true })
})

/* ---------- 导入 ---------- */
app.post('/api/import/upload', async (req, res) => {
  const filename = path.basename(String(req.query.filename || req.get('x-filename') || 'upload.bin'))
  const categoryId = num(req.query.category)
  const tmp = path.join(TEMP, crypto.randomUUID() + path.extname(filename))
  await new Promise((resolve, reject) => {
    const out = fs.createWriteStream(tmp)
    req.pipe(out)
    out.on('finish', resolve)
    out.on('error', reject)
  })
  try {
    const result = await ingestFile(tmp, { filename, categoryId })
    res.json(result)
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
  const st = fs.statSync(abs)
  if (st.isFile()) { if (IMAGE_EXT.has(path.extname(abs).toLowerCase())) files.push(abs) }
  else for (const f of walk(abs)) files.push(f)

  const result = { added: 0, duplicate: 0, failed: 0, total: files.length, items: [] }
  for (const file of files) {
    try {
      const r = await ingestFile(file, { filename: path.basename(file), sourcePath: file, categoryId })
      if (r.status === 'added') result.added++
      else if (r.status === 'duplicate') result.duplicate++
      else result.failed++
      if (result.items.length < 40) result.items.push({ ...r, path: file })
    } catch (err) {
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

app.listen(PORT, '127.0.0.1', () => {
  console.log('Lumora running on http://127.0.0.1:' + PORT + '  (data: ' + DATA + ')')
})
