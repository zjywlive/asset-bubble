import test from 'node:test'
import assert from 'node:assert/strict'
import { parseScenario } from '../src/stressModel.ts'

test('scenario text maps English factors, signed intensity and multiple clauses', () => {
  assert.deepEqual(parseScenario('A stronger dollar, AI demand falls').values, [0, 0, -60, 0, 0, 60])
  assert.deepEqual(
    parseScenario(
      'Liquidity tightens sharply, geopolitical tensions ease while AI demand grows slightly. The Fed cuts rates, ETF inflows increase and USD weakens',
    ).values,
    [-90, -60, 25, -60, 60, -60],
  )
  assert.deepEqual(
    parseScenario('Monetary policy eases; interest rates go up, fund outflows rise').values,
    [60, 0, 0, 60, -60, 0],
  )
  assert.deepEqual(
    parseScenario('Fed funds rate rises, U.S. dollar gains, tensions de-escalate').values,
    [0, -60, 0, 60, 0, 60],
  )
  assert.deepEqual(parseScenario('rate hikes and ETF outflows').values, [0, 0, 0, 60, -60, 0])
})

test('scenario text preserves Chinese syntax and skips ambiguous or negated changes', () => {
  assert.deepEqual(parseScenario('美元走强，AI 需求下降').values, [0, 0, -60, 0, 0, 60])
  assert.deepEqual(parseScenario('流动性大幅收紧，AI需求上升，利率小幅下降').values, [-90, 0, 60, -25, 0, 0])
  const result = parseScenario(
    'The dollar is not rising, rates may rise or fall, liquidity, AI demand grows, interest rates will not fall, chain rises',
  )
  assert.deepEqual(result.understood, [2])
  assert.deepEqual(result.values, [0, 0, 60, 0, 0, 0])
  assert.equal(result.ignored.length, 5)
})

test('local scenario endpoint requests and validates an English explanation', async (t) => {
  const { createServer } = await import('node:http')
  const { once } = await import('node:events')
  const { handleScenario } = await import('../server/scenario.mjs')
  const old = { ...process.env }
  t.after(() => {
    for (const name of ['OLLAMA_URL', 'OLLAMA_MODEL']) {
      if (old[name] === undefined) delete process.env[name]
      else process.env[name] = old[name]
    }
  })
  const response = { values: [0, 0, 0, 0, 0, 60], explanation: 'The dollar strengthens.' }
  const model = createServer(async (req, res) => {
    if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'test', size: 1 }] }))
    let body = ''
    for await (const chunk of req) body += chunk
    const { messages } = JSON.parse(body)
    assert.match(messages[0].content, /in English/)
    assert.equal(messages[1].content, 'USD rises')
    res.end(JSON.stringify({ message: { content: JSON.stringify(response) } }))
  })
  const server = createServer(handleScenario)
  async function listen(app: typeof server) {
    app.listen(0, '127.0.0.1')
    await once(app, 'listening')
    t.after(() => app.close())
    return 'http://127.0.0.1:' + app.address().port
  }
  process.env.OLLAMA_URL = await listen(model)
  process.env.OLLAMA_MODEL = 'test'
  const origin = await listen(server)
  const post = (text: string) =>
    fetch(origin + '/api/scenario', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json', 'accept-language': 'en-US' },
      body: JSON.stringify({ text }),
    })
  assert.deepEqual(await (await post('USD rises')).json(), response)
  assert.equal((await (await post('')).json()).error, 'Enter 1 to 500 characters.')
  response.explanation = '美元走强'
  assert.equal((await post('USD rises')).status, 502)
})
