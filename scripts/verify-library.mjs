#!/usr/bin/env node
// 校验库里的每条记录在对象存储中都存在原图，列出丢失的条目
import { initDb, all } from '../server/db.mjs'
import { storage } from '../server/storage.mjs'
import { describeTarget } from '../server/config.mjs'

await initDb()

const rows = await all("SELECT id, filename, ext, sha256, status, storage_key FROM images ORDER BY id")
console.log('目标：' + describeTarget().storage)
console.log('共 ' + rows.length + ' 条记录')
console.log('')

let missing = 0
for (const r of rows) {
  const key = r.storage_key || storage.keyFor(r.sha256, r.ext)
  let ok = false
  try {
    ok = storage.isRemote ? await storage.exists(key) : true
  } catch (err) {
    console.log('  ? #' + r.id + ' ' + r.filename + ' — 无法访问存储：' + (err?.message || err))
    missing++
    continue
  }
  if (!ok) {
    missing++
    console.log('  ✖ #' + r.id + ' ' + r.filename + ' — 对象缺失：' + key)
  }
}

console.log('')
if (!missing) {
  console.log('全部原图都在 ✅')
  process.exit(0)
}
console.log('缺失 ' + missing + ' 张。修复：把原文件再导入一次（同一张图会触发补传自愈），或从备份恢复该对象。')
process.exit(1)
