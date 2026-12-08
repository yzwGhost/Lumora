import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(here, 'mockups')
const port = Number(process.env.PORT || 4311)
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
}

http.createServer((req, res) => {
  const raw = decodeURIComponent((req.url || '/').split('?')[0])
  const rel = raw === '/' ? 'index.html' : raw.slice(1)
  const file = path.join(root, rel)
  if (!file.startsWith(root)) { res.writeHead(403); res.end('forbidden'); return }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end('404 ' + rel); return }
    res.writeHead(200, {
      'content-type': types[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-store',
    })
    res.end(buf)
  })
}).listen(port, '127.0.0.1', () => console.log('design preview: http://127.0.0.1:' + port + '/'))
