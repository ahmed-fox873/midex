// Serves the built dist/ the way a static host does: exact files, and index.html for any unknown route.
// Used to prove the production build works outside the dev server.
import http from 'node:http'
import { gzipSync } from 'node:zlib'
import { readFile, stat } from 'node:fs/promises'
import { join, extname, normalize } from 'node:path'

const ROOT = process.argv[2] ?? 'dist'
const PORT = Number(process.argv[3] ?? 4180)
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.toml': 'text/plain',
}

http.createServer(async (req, res) => {
  const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0])
  const rel = normalize(urlPath).replace(/^(\.\.[/\\])+/, '')
  let file = join(ROOT, rel)
  try {
    const s = await stat(file)
    if (s.isDirectory()) file = join(file, 'index.html')
  } catch {
    file = join(ROOT, 'index.html') // single page app fallback, like the host
  }
  try {
    let body = await readFile(file)
    const headers = { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }
    // compress text the way a host does, so weight measurements are real transfer sizes
    if (/\.(html|js|css|json|svg|txt)$/.test(file) && /gzip/.test(req.headers['accept-encoding'] ?? '')) {
      body = gzipSync(body); headers['content-encoding'] = 'gzip'
    }
    res.writeHead(200, headers)
    res.end(body)
  } catch {
    res.writeHead(404); res.end('not found')
  }
}).listen(PORT, '127.0.0.1', () => console.log(`static server on :${PORT} serving ${ROOT}`))
