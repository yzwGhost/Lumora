import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'

export const DATA = path.resolve(process.env.LUMORA_DATA || 'data')
export const ORIGINALS = path.join(DATA, 'originals')
export const THUMBS = path.join(DATA, 'thumbs')
export const TEMP = path.join(DATA, 'tmp')
for (const dir of [DATA, ORIGINALS, THUMBS, TEMP]) fs.mkdirSync(dir, { recursive: true })

export const db = new Database(path.join(DATA, 'library.db'))
db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')

db.exec(`
CREATE TABLE IF NOT EXISTS images (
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
  status      TEXT    NOT NULL DEFAULT 'active'
);
CREATE INDEX IF NOT EXISTS idx_images_id ON images(id DESC);
CREATE INDEX IF NOT EXISTS idx_images_status ON images(status);

CREATE TABLE IF NOT EXISTS categories (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL UNIQUE,
  sort       INTEGER NOT NULL DEFAULT 0,
  created_at TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS image_categories (
  image_id    INTEGER NOT NULL REFERENCES images(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  PRIMARY KEY (image_id, category_id)
);
CREATE INDEX IF NOT EXISTS idx_ic_cat ON image_categories(category_id);

CREATE TABLE IF NOT EXISTS tags (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT    NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS image_tags (
  image_id INTEGER NOT NULL REFERENCES images(id) ON DELETE CASCADE,
  tag_id   INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (image_id, tag_id)
);
`)

export const nowISO = () => new Date().toISOString()

const baseSelect = `
  SELECT i.id, i.filename, i.ext, i.mime, i.bytes, i.width, i.height,
         i.taken_at, i.camera, i.lens, i.imported_at, i.favorite, i.status, i.source_path
  FROM images i
`

export function categoriesOf(imageIds) {
  if (!imageIds.length) return new Map()
  const marks = imageIds.map(() => '?').join(',')
  const rows = db.prepare(
    `SELECT ic.image_id AS id, c.id AS cid, c.name FROM image_categories ic
     JOIN categories c ON c.id = ic.category_id
     WHERE ic.image_id IN (${marks}) ORDER BY c.sort, c.id`).all(...imageIds)
  const map = new Map()
  for (const r of rows) {
    if (!map.has(r.id)) map.set(r.id, [])
    map.get(r.id).push({ id: r.cid, name: r.name })
  }
  return map
}

const ORDER = 'ORDER BY i.id DESC'

export function listImages({ view = 'all', categoryId = null, q = '', year = '', cursor = null, limit = 60 } = {}) {
  const where = []
  const params = []
  if (view === 'trash') where.push("i.status = 'trashed'")
  else where.push("i.status = 'active'")
  if (view === 'recent') where.push("i.imported_at >= datetime('now', '-7 days')")
  if (view === 'favorites') where.push('i.favorite = 1')
  if (view === 'untagged') where.push('NOT EXISTS (SELECT 1 FROM image_categories ic WHERE ic.image_id = i.id)')
  if (categoryId) { where.push('EXISTS (SELECT 1 FROM image_categories ic WHERE ic.image_id = i.id AND ic.category_id = ?)'); params.push(categoryId) }
  if (q) { where.push('i.filename LIKE ?'); params.push('%' + q + '%') }
  if (year) { where.push("substr(COALESCE(i.taken_at, i.imported_at), 1, 4) = ?"); params.push(String(year)) }
  if (cursor) { where.push('i.id < ?'); params.push(Number(cursor)) }
  const sql = `${baseSelect} WHERE ${where.join(' AND ')} ${ORDER} LIMIT ?`
  const rows = db.prepare(sql).all(...params, limit + 1)
  const hasMore = rows.length > limit
  const items = hasMore ? rows.slice(0, limit) : rows
  const cats = categoriesOf(items.map(r => r.id))
  return {
    items: items.map(r => ({ ...r, favorite: !!r.favorite, categories: cats.get(r.id) || [] })),
    nextCursor: hasMore ? String(items[items.length - 1].id) : null,
  }
}

export function getImage(id) {
  const row = db.prepare(`${baseSelect} WHERE i.id = ?`).get(id)
  if (!row) return null
  const cats = db.prepare(`SELECT c.id, c.name FROM image_categories ic JOIN categories c ON c.id = ic.category_id
    WHERE ic.image_id = ? ORDER BY c.sort, c.id`).all(id)
  const tags = db.prepare(`SELECT t.id, t.name FROM image_tags it JOIN tags t ON t.id = it.tag_id
    WHERE it.image_id = ? ORDER BY t.name`).all(id)
  return { ...row, favorite: !!row.favorite, categories: cats, tags }
}

export function years() {
  return db.prepare(`SELECT substr(COALESCE(taken_at, imported_at), 1, 4) AS y, COUNT(*) AS n
    FROM images WHERE status = 'active' GROUP BY y ORDER BY y DESC`).all()
}

export function categoryList() {
  return db.prepare(`SELECT c.id, c.name, c.sort,
      (SELECT COUNT(*) FROM image_categories ic JOIN images i ON i.id = ic.image_id
        WHERE ic.category_id = c.id AND i.status = 'active') AS n
    FROM categories c ORDER BY c.sort, c.id`).all()
}

export function stats() {
  const one = (sql, ...p) => db.prepare(sql).get(...p)
  const active = one("SELECT COUNT(*) AS n, COALESCE(SUM(bytes),0) AS bytes FROM images WHERE status = 'active'")
  return {
    total: active.n,
    bytes: active.bytes,
    recent: one("SELECT COUNT(*) AS n FROM images WHERE status='active' AND imported_at >= datetime('now','-7 days')").n,
    favorites: one("SELECT COUNT(*) AS n FROM images WHERE status='active' AND favorite=1").n,
    untagged: one("SELECT COUNT(*) AS n FROM images WHERE status='active' AND NOT EXISTS (SELECT 1 FROM image_categories ic WHERE ic.image_id = images.id)").n,
    trashed: one("SELECT COUNT(*) AS n FROM images WHERE status='trashed'").n,
  }
}

export function categoriesForCover(categoryId) {
  return db.prepare(`SELECT i.id FROM image_categories ic JOIN images i ON i.id = ic.image_id
    WHERE ic.category_id = ? AND i.status='active' ORDER BY i.id DESC LIMIT 3`).all(categoryId).map(r => r.id)
}
