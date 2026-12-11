import { createClient } from '@libsql/client'
import { DATA_DIR, DB_URL, DB_TOKEN, isRemoteDb } from './config.mjs'

export { DATA_DIR, isRemoteDb }

export const db = createClient({ url: DB_URL, authToken: DB_TOKEN || undefined })

export const stmt = (sql, args = []) => ({ sql, args })
export const usingRemote = isRemoteDb

export async function all(sql, args = []) {
  const res = await db.execute({ sql, args })
  return res.rows
}

export async function get(sql, args = []) {
  const res = await db.execute({ sql, args })
  return res.rows[0] ?? null
}

export async function run(sql, args = []) {
  const res = await db.execute({ sql, args })
  return { changes: Number(res.rowsAffected || 0), lastId: Number(res.lastInsertRowid || 0) }
}

export async function batch(stmts) {
  if (!stmts.length) return
  await db.batch(stmts, 'write')
}

const placeholders = (n) => Array.from({ length: n }, () => '?').join(',')

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS images (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    sha256      TEXT    NOT NULL UNIQUE,
    filename    TEXT    NOT NULL,
    ext         TEXT    NOT NULL,
    mime        TEXT    NOT NULL,
    bytes       INTEGER NOT NULL,
    width       INTEGER,
    height      INTEGER,
    taken_at    TEXT,
    camera      TEXT,
    lens        TEXT,
    source_path TEXT,
    imported_at TEXT    NOT NULL,
    favorite    INTEGER NOT NULL DEFAULT 0,
    status      TEXT    NOT NULL DEFAULT 'active',
    storage_key TEXT,
    storage_provider TEXT
  )`,
  "CREATE INDEX IF NOT EXISTS idx_images_id ON images(id DESC)",
  "CREATE INDEX IF NOT EXISTS idx_images_status ON images(status)",
  `CREATE TABLE IF NOT EXISTS categories (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT    NOT NULL UNIQUE,
    sort       INTEGER NOT NULL DEFAULT 0,
    created_at TEXT    NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS image_categories (
    image_id    INTEGER NOT NULL REFERENCES images(id) ON DELETE CASCADE,
    category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    PRIMARY KEY (image_id, category_id)
  )`,
  "CREATE INDEX IF NOT EXISTS idx_ic_cat ON image_categories(category_id)",
  "CREATE TABLE IF NOT EXISTS tags (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE)",
  `CREATE TABLE IF NOT EXISTS image_tags (
    image_id INTEGER NOT NULL REFERENCES images(id) ON DELETE CASCADE,
    tag_id   INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (image_id, tag_id)
  )`,
]

let initialized = false
export async function initDb() {
  if (initialized) return
  await batch(SCHEMA)
  const cols = await all('PRAGMA table_info(images)')
  const names = new Set(cols.map(c => c.name))
  if (!names.has('storage_key')) await db.execute('ALTER TABLE images ADD COLUMN storage_key TEXT')
  if (!names.has('storage_provider')) await db.execute('ALTER TABLE images ADD COLUMN storage_provider TEXT')
  initialized = true
}

export const nowISO = () => new Date().toISOString()

const baseSelect = `
  SELECT i.id, i.filename, i.ext, i.mime, i.bytes, i.width, i.height,
         i.taken_at, i.camera, i.lens, i.imported_at, i.favorite, i.status,
         i.source_path, i.storage_key, i.storage_provider
  FROM images i
`

export async function categoriesOf(imageIds) {
  if (!imageIds.length) return new Map()
  const rows = await all(
    `SELECT ic.image_id AS id, c.id AS cid, c.name FROM image_categories ic
     JOIN categories c ON c.id = ic.category_id
     WHERE ic.image_id IN (${placeholders(imageIds.length)}) ORDER BY c.sort, c.id`,
    imageIds,
  )
  const map = new Map()
  for (const row of rows) {
    if (!map.has(row.id)) map.set(row.id, [])
    map.get(row.id).push({ id: row.cid, name: row.name })
  }
  return map
}

export async function listImages({ view = 'all', categoryId = null, q = '', year = '', cursor = null, limit = 60 } = {}) {
  const where = []
  const params = []
  where.push(view === 'trash' ? "i.status = 'trashed'" : "i.status = 'active'")
  if (view === 'recent') where.push("i.imported_at >= datetime('now', '-7 days')")
  if (view === 'favorites') where.push('i.favorite = 1')
  if (view === 'untagged') where.push('NOT EXISTS (SELECT 1 FROM image_categories ic WHERE ic.image_id = i.id)')
  if (categoryId) { where.push('EXISTS (SELECT 1 FROM image_categories ic WHERE ic.image_id = i.id AND ic.category_id = ?)'); params.push(categoryId) }
  if (q) { where.push('i.filename LIKE ?'); params.push('%' + q + '%') }
  if (year) { where.push("substr(COALESCE(i.taken_at, i.imported_at), 1, 4) = ?"); params.push(String(year)) }
  if (cursor) { where.push('i.id < ?'); params.push(Number(cursor)) }

  const rows = await all(`${baseSelect} WHERE ${where.join(' AND ')} ORDER BY i.id DESC LIMIT ?`, [...params, limit + 1])
  const hasMore = rows.length > limit
  const items = hasMore ? rows.slice(0, limit) : rows
  const cats = await categoriesOf(items.map(r => r.id))
  return {
    items: items.map(r => ({ ...r, favorite: !!r.favorite, categories: cats.get(r.id) || [] })),
    nextCursor: hasMore ? String(items[items.length - 1].id) : null,
  }
}

export async function getImage(id) {
  const row = await get(`${baseSelect} WHERE i.id = ?`, [id])
  if (!row) return null
  const cats = await all(
    `SELECT c.id, c.name FROM image_categories ic JOIN categories c ON c.id = ic.category_id
     WHERE ic.image_id = ? ORDER BY c.sort, c.id`, [id])
  const tags = await all(
    `SELECT t.id, t.name FROM image_tags it JOIN tags t ON t.id = it.tag_id
     WHERE it.image_id = ? ORDER BY t.name`, [id])
  return { ...row, favorite: !!row.favorite, categories: cats, tags }
}

export async function years() {
  return all(`SELECT substr(COALESCE(taken_at, imported_at), 1, 4) AS y, COUNT(*) AS n
    FROM images WHERE status = 'active' GROUP BY y ORDER BY y DESC`)
}

export async function categoryList() {
  return all(`SELECT c.id, c.name, c.sort,
      (SELECT COUNT(*) FROM image_categories ic JOIN images i ON i.id = ic.image_id
        WHERE ic.category_id = c.id AND i.status = 'active') AS n
    FROM categories c ORDER BY c.sort, c.id`)
}

export async function stats() {
  const [active, recent, favorites, untagged, trashed] = await Promise.all([
    get("SELECT COUNT(*) AS n, COALESCE(SUM(bytes),0) AS bytes FROM images WHERE status = 'active'"),
    get("SELECT COUNT(*) AS n FROM images WHERE status='active' AND imported_at >= datetime('now','-7 days')"),
    get("SELECT COUNT(*) AS n FROM images WHERE status='active' AND favorite=1"),
    get("SELECT COUNT(*) AS n FROM images WHERE status='active' AND NOT EXISTS (SELECT 1 FROM image_categories ic WHERE ic.image_id = images.id)"),
    get("SELECT COUNT(*) AS n FROM images WHERE status='trashed'"),
  ])
  return {
    total: Number(active.n), bytes: Number(active.bytes),
    recent: Number(recent.n), favorites: Number(favorites.n),
    untagged: Number(untagged.n), trashed: Number(trashed.n),
  }
}

export async function categoriesForCover(categoryId) {
  const rows = await all(`SELECT i.id FROM image_categories ic JOIN images i ON i.id = ic.image_id
    WHERE ic.category_id = ? AND i.status='active' ORDER BY i.id DESC LIMIT 3`, [categoryId])
  return rows.map(r => r.id)
}

/* ---------- 写操作 ---------- */
export async function setFavorite(id, favorite) {
  await run('UPDATE images SET favorite = ? WHERE id = ?', [favorite ? 1 : 0, id])
}

export async function setImageCategories(id, { add = [], remove = [] } = {}) {
  const stmts = []
  for (const cid of add) stmts.push(stmt('INSERT OR IGNORE INTO image_categories (image_id, category_id) VALUES (?, ?)', [id, cid]))
  for (const cid of remove) stmts.push(stmt('DELETE FROM image_categories WHERE image_id = ? AND category_id = ?', [id, cid]))
  await batch(stmts)
}

export async function addTag(id, name) {
  await run('INSERT OR IGNORE INTO tags (name) VALUES (?)', [name])
  const tag = await get('SELECT id FROM tags WHERE name = ?', [name])
  if (!tag) return
  await run('INSERT OR IGNORE INTO image_tags (image_id, tag_id) VALUES (?, ?)', [id, tag.id])
}

export async function removeTag(id, tagId) {
  await run('DELETE FROM image_tags WHERE image_id = ? AND tag_id = ?', [id, tagId])
}

export async function bulkUpdate({ ids, action, categoryId }) {
  if (!ids.length) return 0
  const marks = placeholders(ids.length)
  if (action === 'trash') return (await run(`UPDATE images SET status='trashed' WHERE id IN (${marks}) AND status='active'`, ids)).changes
  if (action === 'restore') return (await run(`UPDATE images SET status='active' WHERE id IN (${marks}) AND status='trashed'`, ids)).changes
  if (action === 'favorite') return (await run(`UPDATE images SET favorite=1 WHERE id IN (${marks})`, ids)).changes
  if (action === 'unfavorite') return (await run(`UPDATE images SET favorite=0 WHERE id IN (${marks})`, ids)).changes
  if (action === 'category') {
    await batch(ids.map(id => stmt('INSERT OR IGNORE INTO image_categories (image_id, category_id) VALUES (?, ?)', [id, categoryId])))
    return ids.length
  }
  if (action === 'uncategory') {
    return (await run(`DELETE FROM image_categories WHERE category_id = ? AND image_id IN (${marks})`, [categoryId, ...ids])).changes
  }
  return 0
}

export async function listTrashed() {
  return all("SELECT id, sha256, ext, storage_key FROM images WHERE status='trashed'")
}

export async function deleteImage(id) {
  await run('DELETE FROM images WHERE id = ?', [id])
}

export async function createCategory(name) {
  const exists = await get('SELECT id FROM categories WHERE name = ?', [name])
  if (exists) return { error: 'exists' }
  const maxSort = await get('SELECT COALESCE(MAX(sort), 0) + 1 AS s FROM categories')
  const info = await run('INSERT INTO categories (name, sort, created_at) VALUES (?, ?, ?)', [name, Number(maxSort.s), nowISO()])
  return { id: info.lastId, name, sort: Number(maxSort.s) }
}

export async function renameCategory(id, name) {
  await run('UPDATE categories SET name = ? WHERE id = ?', [name, id])
}

export async function deleteCategory(id) {
  await run('DELETE FROM categories WHERE id = ?', [id])
}

export async function findByHash(sha) {
  return get('SELECT id, filename, ext, mime, storage_key, storage_provider FROM images WHERE sha256 = ?', [sha])
}

export async function insertImage(row) {
  const info = await run(`INSERT INTO images
    (sha256, filename, ext, mime, bytes, width, height, taken_at, camera, lens, source_path, imported_at, storage_key, storage_provider)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
    row.sha256, row.filename, row.ext, row.mime, row.bytes, row.width, row.height,
    row.taken_at, row.camera, row.lens, row.source_path, row.imported_at, row.storage_key, row.storage_provider,
  ])
  return info.lastId
}

export async function linkCategory(imageId, categoryId) {
  await run('INSERT OR IGNORE INTO image_categories (image_id, category_id) VALUES (?, ?)', [imageId, categoryId])
}

export async function listForMigration() {
  return all(`SELECT id, sha256, ext, mime, storage_key, storage_provider FROM images ORDER BY id`)
}

export async function updateStorage(id, key, provider) {
  await run('UPDATE images SET storage_key = ?, storage_provider = ? WHERE id = ?', [key, provider, id])
}
