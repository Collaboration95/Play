import { readFileSync } from 'node:fs'
import { createServer, type IncomingMessage } from 'node:http'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { SellerHarness } from './harness.js'
import { DEFAULT_DECISION_MODEL, DEFAULT_RESPONSE_MODEL, HttpError, loadLocalEnv } from './openai.js'
import { sampleProducts } from './sampleProducts.js'

const PUBLIC_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public')
const STUDIO_ASSETS: Record<string, { file: string; type: string }> = {
  'GET /': { file: 'index.html', type: 'text/html; charset=utf-8' },
  'GET /studio': { file: 'index.html', type: 'text/html; charset=utf-8' },
  'GET /studio.css': { file: 'studio.css', type: 'text/css; charset=utf-8' },
  'GET /studio.js': { file: 'studio.js', type: 'text/javascript; charset=utf-8' },
}

async function readBody(req: IncomingMessage) {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 128 * 1024) throw new HttpError(413, 'Request body too large.')
    chunks.push(chunk)
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString())
    if (data && typeof data === 'object' && !Array.isArray(data)) return data
  } catch { /* Report malformed and non-object JSON consistently. */ }
  throw new HttpError(400, 'Expected a JSON object.')
}

export function createHarnessServer(h = new SellerHarness()) {
  return createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    res.setHeader('Content-Type', 'application/json')
    try {
      if (req.method === 'OPTIONS') { res.writeHead(204).end(); return }
      let data: unknown
      const path = req.url?.split('?')[0]
      const route = req.method + ' ' + path
      const asset = STUDIO_ASSETS[route]
      if (asset) {
        res.setHeader('Content-Type', asset.type)
        res.end(readFileSync(join(PUBLIC_DIR, asset.file), 'utf8'))
        return
      }
      switch (route) {
        case 'GET /health':
          data = {
            ok: true,
            mode: process.env.MOCK_OPENAI === 'true' ? 'mock' : 'live',
            decisionModel: process.env.OPENAI_DECISION_MODEL || DEFAULT_DECISION_MODEL,
            responseModel: process.env.OPENAI_RESPONSE_MODEL || DEFAULT_RESPONSE_MODEL,
            hasApiKey: Boolean(process.env.OPENAI_API_KEY),
          }
          break
        case 'GET /api/products': data = sampleProducts; break
        case 'GET /api/feed': data = h.feed(); break
        case 'POST /api/seller/discover': data = await h.discover(await readBody(req)); break
        case 'POST /api/seller/suggest': data = await h.suggest(await readBody(req)); break
        case 'POST /api/seller/refine': data = await h.refine(await readBody(req)); break
        case 'POST /api/seller/generate': data = await h.generate(await readBody(req)); break
        case 'POST /api/seller/publish': data = h.publish(await readBody(req)); break
        default: {
          const completeMatch = req.method === 'POST' ? path?.match(new RegExp('^/api/feed/([^/]+)/complete$')) : null
          if (completeMatch) {
            const body = await readBody(req)
            data = h.complete({ ...body, packageId: decodeURIComponent(completeMatch[1]) })
            break
          }
          throw new HttpError(404, 'Unknown route.')
        }
      }
      res.end(JSON.stringify(data))
    } catch (error) {
      const known = error instanceof HttpError
      res.writeHead(known ? error.status : 500).end(JSON.stringify({ error: known ? error.message : 'Internal server error.' }))
    }
  })
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  loadLocalEnv()
  const port = Number(process.env.PORT || 3001)
  createHarnessServer().listen(port, () => console.log('Seller harness listening on port ' + port))
}
