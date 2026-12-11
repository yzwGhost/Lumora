import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import exifr from 'exifr'
import { THUMBS_DIR } from './config.mjs'
import { storage } from './storage.mjs'
import { findByHash, insertImage, linkCategory, nowISO, updateStorage } from './db.mjs'

export const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.tif', '.tiff', '.heic', '.heif'])
const MIME = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
  avif: 'image/avif', tif: 'image/tiff', tiff: 'image/tiff', heic: 'image/heic', heif: 'image/heif',
}

export const thumbPath = (sha, w) => path.join(THUMBS_DIR, sha.slice(0, 2), sha + '.w' + w + '.webp')

function exifSummary(meta) {
  if (!meta) return {}
  return {
    taken_at: meta.DateTimeOriginal ? new Date(meta.DateTimeOriginal).toISOString() : null,
    camera: [meta.Make, meta.Model].filter(Boolean).join(' ') || null,
    lens: meta.LensModel ? String(meta.LensModel) : null,
  }
}

export async function ingestFile(filePath, { filename, sourcePath = null, categoryId = null } = {}) {
  const name = filename || path.basename(filePath)
  const buf = await fs.promises.readFile(filePath)
  const sha = crypto.createHash('sha256').update(buf).digest('hex')

  const dup = await findByHash(sha)
  if (dup) {
    // 自愈：记录还在但对象丢了（控制台手工删过、上传中断），重新导入同一张就补传
    if (storage.isRemote) {
      const key = dup.storage_key || storage.keyFor(sha, dup.ext)
      if (!(await storage.exists(key))) {
        await storage.put(key, buf, dup.mime || MIME[dup.ext] || 'application/octet-stream')
        await updateStorage(dup.id, key, storage.driver)
        return { status: 'added', id: dup.id, filename: name, repaired: true, existing: dup.filename }
      }
    }
    return { status: 'duplicate', id: dup.id, filename: name, existing: dup.filename }
  }

  let meta
  let exif = {}
  try {
    meta = await sharp(buf).metadata()
    exif = exifSummary(await exifr.parse(buf, { pick: ['Make', 'Model', 'LensModel', 'Lens', 'DateTimeOriginal'] }).catch(() => null))
  } catch {
    return { status: 'failed', filename: name, reason: '无法解码的图片' }
  }

  const format = (meta.format || '').toLowerCase()
  const ext = format === 'jpeg' ? 'jpg' : format || path.extname(name).slice(1).toLowerCase() || 'bin'
  const mime = MIME[ext] || 'application/octet-stream'

  // 原图进对象存储 / 本地库
  const key = storage.keyFor(sha, ext)
  await storage.put(key, buf, mime)

  // 缩略图始终留在本机（可再生）
  fs.mkdirSync(path.dirname(thumbPath(sha, 320)), { recursive: true })
  await Promise.all([
    sharp(buf).rotate().resize({ width: 320, height: 320, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toFile(thumbPath(sha, 320)),
    sharp(buf).rotate().resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true }).webp({ quality: 84 }).toFile(thumbPath(sha, 1280)),
  ])

  const id = await insertImage({
    sha256: sha,
    filename: name,
    ext,
    mime,
    bytes: buf.length,
    width: meta.width || null,
    height: meta.height || null,
    taken_at: exif.taken_at || null,
    camera: exif.camera || null,
    lens: exif.lens || null,
    source_path: sourcePath || (path.isAbsolute(filePath) ? filePath : null),
    imported_at: nowISO(),
    storage_key: key,
    storage_provider: storage.driver,
  })
  if (categoryId) await linkCategory(id, categoryId)
  return { status: 'added', id, filename: name, width: meta.width || null, height: meta.height || null, bytes: buf.length, storageKey: key }
}

/** 缩略图缺失时按需生成（第二台电脑首次浏览时用） */
export async function ensureThumb(sha, width, readOriginal) {
  const file = thumbPath(sha, width)
  if (fs.existsSync(file)) return file
  const buf = await readOriginal()
  if (!buf) return null
  fs.mkdirSync(path.dirname(file), { recursive: true })
  await sharp(buf).rotate().resize({ width, height: width, fit: 'inside', withoutEnlargement: true }).webp({ quality: width === 320 ? 78 : 84 }).toFile(file)
  return file
}

export function* walk(dir) {
  let entries
  try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue
      yield* walk(full)
    } else if (entry.isFile() && IMAGE_EXT.has(path.extname(entry.name).toLowerCase())) {
      yield full
    }
  }
}
