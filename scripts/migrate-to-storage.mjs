// 把本机 data/originals 里的原图上传到配置的存储（R2/OSS），并回写 storage_key
import fs from 'node:fs'
import { initDb, listForMigration, updateStorage } from '../server/db.mjs'
import { storage } from '../server/storage.mjs'

await initDb()

const rows = await listForMigration()
let uploaded = 0, skipped = 0, missing = 0, updated = 0

for (const row of rows) {
  const key = row.storage_key || storage.keyFor(row.sha256, row.ext)
  const src = storage.localPath(key)

  if (storage.isRemote && !(await storage.exists(key))) {
    if (!fs.existsSync(src)) {
      console.warn('缺少本地文件，跳过：', src)
      missing++
      continue
    }
    const buf = fs.readFileSync(src)
    await storage.put(key, buf, row.mime)
    uploaded++
  } else {
    skipped++
  }

  if (row.storage_key !== key || row.storage_provider !== storage.driver) {
    await updateStorage(row.id, key, storage.driver)
    updated++
  }
}

console.log(`共 ${rows.length} 张：上传 ${uploaded}，跳过 ${skipped}，缺文件 ${missing}，回写 ${updated}`)
console.log('当前存储：' + storage.driver)
