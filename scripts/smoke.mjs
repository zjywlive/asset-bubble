import assert from 'node:assert/strict'

// Only exercise the local HTTP server. Do not execute the app or request live feeds.
const port = Number(process.env.ASSET_BUBBLE_PORT || 8787)
assert(Number.isInteger(port) && port > 0 && port <= 65535, 'Invalid ASSET_BUBBLE_PORT')
const origin = `http://127.0.0.1:${port}`

async function read(path, mime) {
  const response = await fetch(origin + path, { redirect: 'error', signal: AbortSignal.timeout(5000) })
  assert.equal(response.status, 200, `GET ${path} returned ${response.status}`)
  assert.equal(response.headers.get('content-type')?.split(';')[0], mime, `Wrong MIME type for ${path}`)
  const body = await response.text()
  assert(body.trim(), `Empty response for ${path}`)
  return body
}

assert.equal(JSON.parse(await read('/api/health', 'application/json')).ok, true)
const html = await read('/', 'text/html')
assert.match(html, /<div id="root">/)
assert.equal(await read('/widget?demo=1', 'text/html'), html, 'Widget must serve the same app shell')
await read('/asset.svg', 'image/svg+xml')

const assets = new Set(
  Array.from(html.matchAll(/(?:src|href)="(\/assets\/[\w.-]+\.(?:css|js))"/g), (match) => match[1]),
)
assert.match(html, /<script [^>]*src="\/assets\/[\w.-]+\.js"/, 'Missing production entry point')
assert([...assets].some((path) => path.endsWith('.css')), 'Missing production stylesheet')
for (const path of assets) {
  await read(path, path.endsWith('.css') ? 'text/css' : 'text/javascript')
}

console.log(`Passed at ${origin} · health, dashboard, widget, icon and ${assets.size} bundled assets`)
