// Serve only the build artifact, with the same subpath and cross-origin asset access expected on Pages.
import { createServer } from 'node:http'
import { extname, join, relative, resolve } from 'node:path'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
const prefix = '/open-mechanics/'
const types: Record<string, string> = {
  '.html': 'text/html',
  '.ts': 'text/plain',
  '.txt': 'text/plain',
  '.md': 'text/plain',
  '.json': 'application/json',
  '.js': 'application/javascript',
  '.woff2': 'font/woff2',
  '.css': 'text/css',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
}
export function serve(port: number) {
  const root = resolve('dist')
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url!, 'http://127.0.0.1')
      const file = join(root, decodeURIComponent(url.pathname.slice(prefix.length)) || 'index.html')
      const type = types[extname(file)]
      if (!url.pathname.startsWith(prefix) || relative(root, file).startsWith('..') || !type)
        throw Error()
      const content = await readFile(file)
      res.writeHead(200, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*' })
      res.end(content)
    } catch {
      res.writeHead(404)
      res.end()
    }
  })
  return new Promise<{ base: string; close: () => void }>((success, fail) => {
    server.once('error', fail)
    server.listen(port, '127.0.0.1', () => {
      const address = server.address()
      if (!address || typeof address === 'string') throw Error('No address')
      success({
        base: 'http://127.0.0.1:' + address.port + prefix,
        close() {
          server.closeAllConnections()
          server.close()
        },
      })
    })
  })
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await serve(42817)
