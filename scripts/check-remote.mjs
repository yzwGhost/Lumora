#!/usr/bin/env node
// 远程存储端到端自检：Turso 连库 + 七牛 Kodo 写读签删
// 用法：pnpm check:remote（会读取 .env）
import crypto from 'node:crypto'
import { db, initDb, all } from '../server/db.mjs'
import { storage } from '../server/storage.mjs'
import { describeTarget, isRemoteDb, DB_URL, STORAGE } from '../server/config.mjs'

const results = []
const ok = (name, detail = '') => results.push({ name, pass: true, detail })
const bad = (name, detail) => results.push({ name, pass: false, detail })
const step = async (name, fn) => {
  try {
    const detail = await fn()
    ok(name, detail ?? '')
  } catch (err) {
    bad(name, err?.message || String(err))
  }
}

console.log('配置：')
console.log('  数据库：' + describeTarget().db + (isRemoteDb ? '  [远程]' : '  [本地]'))
console.log('  原图：  ' + describeTarget().storage + (storage.isRemote ? '  [远程]' : '  [本地]'))
console.log('')

// 预检：占位符和漏填是最常见的失败原因，先点出来再跑探测
const problems = []
if (STORAGE.driver === 's3') {
  if (/[<>]/.test(STORAGE.endpoint)) problems.push('S3_ENDPOINT 还是占位符，换成七牛 S3 兼容域名，如 https://s3.cn-east-1.qiniucs.com')
  if (!STORAGE.endpoint) problems.push('S3_ENDPOINT 为空')
  if (!STORAGE.bucket) problems.push('S3_BUCKET 为空')
  if (!STORAGE.accessKeyId || !STORAGE.secretAccessKey) problems.push('S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY 为空')
}
if (problems.length) {
  console.log('配置问题：')
  for (const p of problems) console.log('  ✖ ' + p)
  console.log('  → 按 docs/remote-setup-turso-kodo.md 第 3、4 节补齐后重跑')
  console.log('')
}

await step('Turso 连接', async () => {
  const row = (await all('SELECT 1 AS ok'))[0]
  if (!row || Number(row.ok) !== 1) throw new Error('SELECT 1 未返回')
  return DB_URL.replace(/\?.*$/, '')
})

await step('建表 / 迁移', async () => {
  await initDb()
  const cols = await all('PRAGMA table_info(images)')
  const names = cols.map(c => c.name)
  for (const need of ['id', 'sha256', 'storage_key', 'storage_provider', 'status']) {
    if (!names.includes(need)) throw new Error('images 表缺少列 ' + need)
  }
  return 'schema OK'
})

await step('读取元数据', async () => {
  const row = (await all('SELECT COUNT(*) AS n FROM images'))[0]
  return '现有图片 ' + Number(row.n) + ' 张'
})

const probeKey = storage.keyFor(crypto.randomBytes(32).toString('hex'), 'txt')
const probeBody = Buffer.from('lumora-remote-check ' + new Date().toISOString())

await step('对象写入 (PutObject)', async () => {
  await storage.put(probeKey, probeBody, 'text/plain')
  return probeKey
})

await step('对象存在性 (HeadObject)', async () => {
  if (!(await storage.exists(probeKey))) throw new Error('put 成功但 head 不到')
  return 'exists'
})

await step('对象读取 (GetObject)', async () => {
  const buf = await storage.readBuffer(probeKey)
  if (!buf.equals(probeBody)) throw new Error('内容与写入不一致')
  return buf.length + ' bytes 一致'
})

await step('预签名直链 (presign)', async () => {
  if (!storage.isRemote) return '本地模式，跳过'
  const url = await storage.presignGet(probeKey)
  if (!url) throw new Error('未返回签名地址')
  const res = await fetch(url, { method: 'GET' })
  if (!res.ok) throw new Error('签名地址返回 HTTP ' + res.status)
  const text = await res.text()
  if (text !== probeBody.toString()) throw new Error('签名地址内容不符')
  return new URL(url).origin + ' → 200'
})

await step('对象删除 (DeleteObject)', async () => {
  await storage.delete(probeKey)
  if (await storage.exists(probeKey)) throw new Error('删除后仍存在')
  return '已清理探针对象'
})

console.log('自检结果：')
let failed = 0
for (const r of results) {
  if (!r.pass) failed++
  console.log('  ' + (r.pass ? '✔' : '✖') + ' ' + r.name + (r.detail ? ' — ' + r.detail : ''))
}
console.log('')

if (!isRemoteDb) console.warn('⚠ 数据库仍是本地模式：设置 TURSO_DATABASE_URL 后才算远程')
if (!storage.isRemote) console.warn('⚠ 原图仍是本地模式：设置 STORAGE_DRIVER=s3 后才算远程')

if (failed) {
  console.error('自检失败 ' + failed + ' 项，按 docs/remote-setup-turso-kodo.md 第 9 节排查')
  process.exit(1)
}
console.log('全部通过 ✅')
process.exit(0)
