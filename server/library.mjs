import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import exifr from 'exifr'
import { db, ORIGINALS, THUMBS, nowISO } from './db.mjs'

export const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.tif', '.tiff', '.heic', '.heif'])
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', tif: 'image/tiff', tiff: 'image/tiff', heic: 'image/heic', heif: 'image/heif' }

export const originalPath = (sha, ext) => path.join(ORIGINALS, sha.slice(0, 2), sha + '.' + ext)
export const thumbPath = (sha, w) => path.join(THUMBS, sha.slice(0, 2), sha + '.w' + w + '.webp')

export function findByHash(sha) {
  return db.prepare('SELECT id, filename FROM images WHERE sha256 = ?').get(sha) || null
}

function exifSummary(meta) {
  if (!meta) return {}
  const fmt = v => (v === undefined || v === null ? null : String(v))
  return {
    taken_at: meta.DateTimeOriginal ? new Date(meta.DateTimeOriginal).toISOString() : null,
    camera: [meta.Make, meta.Model].filter(Boolean).join(' ') || null,
    lens: fmt(meta.LensModel || meta.Lens),
  }
}

const insertImage = db.prepare(`INSERT INTO images
  (sha256, filename, ext, mime, bytes, width, height, taken_at, camera, lens, source_path, imported_at)
  VALUES (@sha256, @filename, @ext, @mime, @bytes, @width, @height, @taken_at, @camera, @lens, @source_path, @imported_at)`)
const linkCategory = db.prepare('INSERT OR IGNORE INTO image_categories (image_id, category_id) VALUES (?, ?)')

export async function ingestFile(filePath, { filename, sourcePath = null, categoryId = null } = {}) {
  const name = filename || path.basename(filePath)
  const buf = await fs.promises.readFile(filePath)
  const sha = crypto.createHash('sha256').update(buf).digest('hex')

  const dup = findByHash(sha)
  if (dup) return { status: 'duplicate', id: dup.id, filename: name, existing: dup.filename }

  let meta, exif = {}
  try {
    meta = await sharp(buf).metadata()
    exif = exifSummary(await exifr.parse(buf, { pick: ['Make', 'Model', 'LensModel', 'Lens', 'DateTimeOriginal'] }).catch(() => null))
  } catch {
    return { status: 'failed', filename: name, reason: '无法解码的图片' }
  }

  const format = (meta.format || '').toLowerCase()
  const ext = format === 'jpeg' ? 'jpg' : format || path.extname(name).slice(1).toLowerCase() || 'bin'
  const mime = MIME[ext] || 'application/octet-stream'
  const target = originalPath(sha, ext)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  await fs.promises.writeFile(target, buf)

  const thumbDir = path.dirname(thumbPath(sha, 320))
  fs.mkdirSync(thumbDir, { recursive: true })
  await Promise.all([
    sharp(buf).rotate().resize({ width: 320, height: 320, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toFile(thumbPath(sha, 320)),
    sharp(buf).rotate().resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true }).webp({ quality: 84 }).toFile(thumbPath(sha, 1280)),
  ])

  const row = {
    sha256: sha, filename: name, ext, mime, bytes: buf.length,
    width: meta.width || null, height: meta.height || null,
    taken_at: exif.taken_at || null, camera: exif.camera || null, lens: exif.lens || null,
    source_path: sourcePath || (path.isAbsolute(filePath) ? filePath : null), imported_at: nowISO(),
  }
  const info = insertImage.run(row)
  if (categoryId) linkCategory.run(info.lastInsertRowid, categoryId)
  return { status: 'added', id: Number(info.lastInsertRowid), filename: name, width: row.width, height: row.height, bytes: row.bytes }
}

export function* walk(dir) {
  let entries
  try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
  for (const e of entries) {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue
      yield* walk(full)
    } else if (e.isFile() && IMAGE_EXT.has(path.extname(e.name).toLowerCase())) {
      yield full
    }
  }
}
