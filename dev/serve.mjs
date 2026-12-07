// Static server of the local preview: no dependencies, 127.0.0.1 only.
//   dev/preview.html (as /), dev/tokens.css, dev/.out/preview.js (npm run preview:build) and the built bundle.
import { createServer } from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const port = Number(process.env.PORT ?? 8781)
const files = {
  '/': ['dev/preview.html', 'text/html; charset=utf-8'],
  '/tokens.css': ['dev/tokens.css', 'text/css; charset=utf-8'],
  '/preview.js': ['dev/.out/preview.js', 'text/javascript; charset=utf-8'],
  '/ui_bundle.js': ['app/ui/static/ui_bundle.js', 'text/javascript; charset=utf-8'],
}

createServer((req, res) => {
  const entry = files[new URL(req.url ?? '/', 'http://localhost').pathname]
  const path = entry && join(root, entry[0])
  if (!entry || !existsSync(path)) {
    res.writeHead(entry ? 503 : 404, { 'content-type': 'text/plain' })
    res.end(entry ? `${entry[0]} is missing - run npm run build and npm run preview:build` : 'not found')
    return
  }
  res.writeHead(200, { 'content-type': entry[1], 'cache-control': 'no-store' })
  res.end(readFileSync(path))
}).listen(port, '127.0.0.1', () => console.log(`preview on http://127.0.0.1:${port}/`))
