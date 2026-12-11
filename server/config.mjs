import fs from 'node:fs'
import path from 'node:path'

const env = process.env

export const PORT = Number(env.PORT || 4312)
export const DATA_DIR = path.resolve(env.LUMORA_DATA || 'data')
export const THUMBS_DIR = path.join(DATA_DIR, 'thumbs')
export const TEMP_DIR = path.join(DATA_DIR, 'tmp')

/** 元数据库：默认本地 SQLite；设置 TURSO_DATABASE_URL 即切到云端 libSQL */
export const DB_URL = env.TURSO_DATABASE_URL || 'file:' + path.join(DATA_DIR, 'library.db')
export const DB_TOKEN = env.TURSO_AUTH_TOKEN || ''
export const isRemoteDb = !DB_URL.startsWith('file:')

/** S3 兼容存储的服务商显示名，按 endpoint 猜一个，可用 S3_PROVIDER_LABEL 覆盖 */
function providerLabel(endpoint = '') {
  if (/qiniu/i.test(endpoint)) return '七牛 Kodo'
  if (/r2\.cloudflarestorage/i.test(endpoint)) return 'Cloudflare R2'
  if (/aliyuncs/i.test(endpoint)) return '阿里云 OSS'
  if (/myqcloud/i.test(endpoint)) return '腾讯云 COS'
  if (/backblazeb2/i.test(endpoint)) return 'Backblaze B2'
  return '对象存储'
}

const quotaGb = Number(env.S3_QUOTA_GB || 10)

/** 原图存储：local 放 data/originals；s3 放对象存储（R2 / OSS / S3 均可） */
export const STORAGE = {
  driver: String(env.STORAGE_DRIVER || 'local').toLowerCase(),
  bucket: env.S3_BUCKET || '',
  region: env.S3_REGION || 'auto',
  endpoint: env.S3_ENDPOINT || '',
  accessKeyId: env.S3_ACCESS_KEY_ID || '',
  secretAccessKey: env.S3_SECRET_ACCESS_KEY || '',
  forcePathStyle: env.S3_FORCE_PATH_STYLE !== '0',
  presignExpires: Number(env.S3_PRESIGN_EXPIRES || 3600),
  publicBase: env.S3_PUBLIC_BASE || '',
  /** 可存储总量（字节）：侧栏容量条的刻度，0 表示未配置 */
  quotaBytes: Number.isFinite(quotaGb) && quotaGb > 0 ? Math.round(quotaGb * 1024 ** 3) : 0,
  label: env.S3_PROVIDER_LABEL || providerLabel(env.S3_ENDPOINT || ''),
}

for (const dir of [DATA_DIR, THUMBS_DIR, TEMP_DIR]) fs.mkdirSync(dir, { recursive: true })

export function describeTarget() {
  return {
    db: isRemoteDb ? DB_URL.replace(/^libsql:\/\//, 'libsql://').replace(/\?.*$/, '') : 'local SQLite (' + DB_URL + ')',
    storage: STORAGE.driver === 's3' ? 'S3 兼容存储 (' + (STORAGE.endpoint || STORAGE.region) + '/' + STORAGE.bucket + ')' : 'local disk (' + path.join(DATA_DIR, 'originals') + ')',
  }
}
