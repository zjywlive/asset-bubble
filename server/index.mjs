import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { gzipSync } from 'node:zlib'
import { getContext } from './context.mjs'
import { getMarket, getCandles } from './market.mjs'
import { handleScenario } from './scenario.mjs'
import { externalMarket } from './external.mjs'
import { getNews } from './news.mjs'

async function loadQuotes() {
  try {
    const configured = await externalMarket()
    if (configured) return configured
  } catch {
    const snapshot = await getMarket()
    return {
      ...snapshot,
      fallback: true,
      errors: ['自定义行情源暂不可用，已切回公开行情', ...snapshot.errors],
    }
  }
  return getMarket()
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
}
const root = resolve('dist')
createServer(async (req, res) => {
  const path = req.url.split('?')[0]
  const ancestors = path === '/widget' ? "'self' http://localhost:* http://127.0.0.1:*" : "'none'"
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; connect-src 'self' wss://advanced-trade-ws.coinbase.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors " +
      ancestors,
  )
  res.setHeader('Referrer-Policy', 'no-referrer')
  try {
    if (path === '/api/scenario') return await handleScenario(req, res)
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end()
    let body
    if (['/api/health', '/api/market', '/api/news', '/api/context', '/api/candles'].includes(path)) {
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      const search = new URLSearchParams(req.url.slice(req.url.indexOf('?') + 1))
      const result =
        path === '/api/context'
          ? await getContext()
          : path === '/api/candles'
            ? await getCandles(search.get('id') ?? '', search.get('period') ?? '24H')
            : path === '/api/market'
              ? await loadQuotes()
              : path === '/api/news'
                ? await getNews()
                : { ok: true }
      body = Buffer.from(JSON.stringify(result))
    } else {
      const file = resolve(root, path === '/' || path === '/widget' ? 'index.html' : '.' + path)
      const type = types[extname(file)]
      if (!file.startsWith(root + sep) || !type) return res.writeHead(404).end()
      body = await readFile(file)
      res.setHeader('Content-Type', type)
      res.setHeader(
        'Cache-Control',
        path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      )
    }
    res.setHeader('Vary', 'Accept-Encoding')
    if (body.length > 1500 && /\bgzip\b/.test(req.headers['accept-encoding'])) {
      res.setHeader('Content-Encoding', 'gzip')
      body = gzipSync(body)
    }
    res.writeHead(200, { 'Content-Length': body.length }).end(body)
  } catch (err) {
    res.writeHead(err.code === 'ENOENT' ? 404 : 502).end()
  }
}).listen(Number(process.env.PORT || 8080), process.env.HOST || '127.0.0.1')
