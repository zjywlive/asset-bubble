import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { handleScenario } from './scenario.mjs'

async function listen(t, handler) {
  const server = createServer(handler)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  return 'http://127.0.0.1:' + server.address().port
}

test('optional local scenario model validates configuration, input, and output', async (t) => {
  const old = { ...process.env }
  t.after(() => {
    for (const name of ['OLLAMA_URL', 'OLLAMA_MODEL']) {
      if (old[name] === undefined) delete process.env[name]
      else process.env[name] = old[name]
    }
  })
  let requests = 0,
    remote = false
  const output = { values: [0, 0, -35, 0, 0, 60], explanation: '美元走强，算力需求减弱。' }
  const base = await listen(t, async (req, res) => {
    requests++
    if (req.url === '/api/tags')
      return res.end(JSON.stringify({ models: [{ name: 'test:latest', size: 200, remote_host: remote }] }))
    assert.equal(req.url, '/api/chat')
    let data = ''
    for await (const chunk of req) data += chunk
    const body = JSON.parse(data)
    assert.equal(body.model, 'test:latest')
    assert.equal(body.stream, false)
    assert.equal(body.messages[1].content, '美元走强，AI 需求下降')
    assert.equal(body.format.properties.values.maxItems, 6)
    res.end(JSON.stringify({ message: { content: JSON.stringify(output) } }))
  })
  const origin = await listen(t, handleScenario)
  const endpoint = origin + '/api/scenario'
  const post = (text = '美元走强，AI 需求下降', from = origin) =>
    fetch(endpoint, {
      method: 'POST',
      headers: { origin: from, 'content-type': 'application/json' },
      body: JSON.stringify({ text, url: 'https://example.org/ignored', model: 'untrusted' }),
    })
  process.env.OLLAMA_URL = base
  delete process.env.OLLAMA_MODEL
  assert.deepEqual(await (await fetch(endpoint)).json(), { enabled: false })
  assert.equal((await post()).status, 503)
  process.env.OLLAMA_MODEL = 'cloud:cloud'
  assert.equal((await post()).status, 503)
  process.env.OLLAMA_MODEL = 'test'
  process.env.OLLAMA_URL = 'https://example.org'
  assert.equal((await post()).status, 503)
  process.env.OLLAMA_URL = base
  assert.deepEqual(await (await fetch(endpoint)).json(), { enabled: true })
  assert.equal((await post('', 'http://example.org')).status, 403)
  assert.equal((await post(' ')).status, 400)
  assert.equal((await post('a'.repeat(5000))).status, 413)
  assert.equal(requests, 0)
  assert.deepEqual(await (await post()).json(), output)
  output.values[0] = 200
  assert.equal((await post()).status, 502)
  remote = true
  assert.equal((await post()).status, 502)
  assert.equal(requests, 5)
})
