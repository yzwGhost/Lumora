import fs from 'node:fs'
import path from 'node:path'
import { S3Client, PutObjectCommand, DeleteObjectCommand, HeadObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { DATA_DIR, STORAGE } from './config.mjs'

const useS3 = STORAGE.driver === 's3'
let missing = []
if (useS3) {
  for (const [key, value] of Object.entries({
    S3_BUCKET: STORAGE.bucket,
    S3_ACCESS_KEY_ID: STORAGE.accessKeyId,
    S3_SECRET_ACCESS_KEY: STORAGE.secretAccessKey,
  })) {
    if (!value) missing.push(key)
  }
}

export function assertStorageReady() {
  if (missing.length) {
    throw new Error('STORAGE_DRIVER=s3 但缺少配置：' + missing.join(', ') + '（见 .env.example）')
  }
}

const s3 = useS3
  ? new S3Client({
      region: STORAGE.region || 'auto',
      endpoint: STORAGE.endpoint || undefined,
      forcePathStyle: STORAGE.forcePathStyle,
      credentials: { accessKeyId: STORAGE.accessKeyId, secretAccessKey: STORAGE.secretAccessKey },
    })
  : null

const localFile = (key) => path.join(DATA_DIR, key)

export const storage = {
  driver: STORAGE.driver,
  isRemote: useS3,

  keyFor(sha, ext) {
    return `originals/${sha.slice(0, 2)}/${sha}.${ext}`
  },

  async put(key, body, contentType = 'application/octet-stream') {
    if (s3) {
      await s3.send(new PutObjectCommand({ Bucket: STORAGE.bucket, Key: key, Body: body, ContentType: contentType }))
      return key
    }
    const file = localFile(key)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    await fs.promises.writeFile(file, body)
    return key
  },

  async exists(key) {
    if (!key) return false
    if (s3) {
      try {
        await s3.send(new HeadObjectCommand({ Bucket: STORAGE.bucket, Key: key }))
        return true
      } catch {
        return false
      }
    }
    return fs.existsSync(localFile(key))
  },

  async delete(key) {
    if (!key) return
    if (s3) {
      try { await s3.send(new DeleteObjectCommand({ Bucket: STORAGE.bucket, Key: key })) } catch {}
      return
    }
    try { await fs.promises.unlink(localFile(key)) } catch {}
  },

  async readBuffer(key) {
    if (s3) {
      const out = await s3.send(new GetObjectCommand({ Bucket: STORAGE.bucket, Key: key }))
      const chunks = []
      for await (const chunk of out.Body) chunks.push(chunk)
      return Buffer.concat(chunks)
    }
    return fs.promises.readFile(localFile(key))
  },

  /** 云端返回可直接给浏览器的签名地址；本地返回 null（由服务端流式响应） */
  async presignGet(key) {
    if (!s3) return null
    if (STORAGE.publicBase) return STORAGE.publicBase.replace(/\/$/, '') + '/' + key
    return getSignedUrl(s3, new GetObjectCommand({ Bucket: STORAGE.bucket, Key: key }), {
      expiresIn: STORAGE.presignExpires,
    })
  },

  localPath(key) {
    return localFile(key)
  },
}
