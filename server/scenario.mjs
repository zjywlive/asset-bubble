// https://docs.ollama.com/api/tags and https://docs.ollama.com/api/chat
const localHosts = new Set(['127.0.0.1', 'localhost', '[::1]', 'host.docker.internal', 'host.lima.internal'])
const schema = {
  type: 'object',
  required: ['values', 'explanation'],
  additionalProperties: false,
  properties: {
    values: {
      type: 'array',
      minItems: 6,
      maxItems: 6,
      items: { type: 'integer', minimum: -100, maximum: 100 },
    },
    explanation: { type: 'string', minLength: 1, maxLength: 240 },
  },
}
const instruction =
  '将用户的假设转换为六项强度，顺序固定为流动性、地缘冲突、AI 算力需求、利率、基金净流入、美元强度。每项取 -100 至 100 整数，正值表示增加，负值表示减少。未涉及取零。只输出 values 数组和 explanation 中文简述，解释数值含义，不提供预测或交易建议。'

const englishInstruction =
  'Map the hypothetical scenario to six integer strengths in this order: liquidity, geopolitical risk, AI compute demand, interest rates, net fund flows and USD strength. Use -100 to 100, positive for increases and negative for decreases. Assign zero to unmentioned factors. Return only the values array and a short explanation in English of what the inputs mean. Do not make predictions or give trading advice.'

function settings() {
  const url = URL.parse(process.env.OLLAMA_URL || '')
  const model = process.env.OLLAMA_MODEL?.trim()
  if (
    !url ||
    url.protocol !== 'http:' ||
    !localHosts.has(url.hostname) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  )
    return
  if (!model || /cloud/i.test(model) || !/^[A-Za-z0-9_.\-/:]+$/.test(model)) return
  return { base: url.origin, model }
}

async function infer({ base, model }, text, english, signal) {
  const options = { signal, redirect: 'error' }
  const tags = await fetch(base + '/api/tags', options)
  if (!tags.ok) throw Error()
  const installed = (await tags.json()).models.find(
    (item) => item.name === model || item.name === model + ':latest',
  )
  if (!installed || installed.remote_model || installed.remote_host || !installed.size) throw Error()
  const response = await fetch(base + '/api/chat', {
    ...options,
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: installed.name,
      messages: [
        { role: 'system', content: english ? englishInstruction : instruction },
        { role: 'user', content: text },
      ],
      stream: false,
      format: schema,
      options: { temperature: 0, num_predict: 640 },
    }),
  })
  if (!response.ok) throw Error()
  const { values, explanation } = JSON.parse((await response.json()).message.content)
  if (
    !Array.isArray(values) ||
    values.length !== 6 ||
    !values.every((v) => Number.isInteger(v) && Math.abs(v) <= 100)
  )
    throw Error()
  if (typeof explanation !== 'string' || !explanation.trim() || explanation.length > 240) throw Error()
  if (english && /\p{Script=Han}/u.test(explanation)) throw Error()
  return { values, explanation: explanation.trim() }
}

export async function handleScenario(req, res) {
  const send = (status, data) =>
    res
      .writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      })
      .end(JSON.stringify(data))
  const english = /^en\b/i.test(req.headers['accept-language'] || '')
  const error = (status, zh, en) => send(status, { error: english ? en : zh })
  const config = settings()
  if (req.method === 'GET') return send(200, { enabled: !!config })
  if (req.method !== 'POST') return error(405, '仅支持 GET 或 POST', 'Use GET or POST.')
  if (!config) return error(503, '本机模型未启用', 'Local model disabled.')
  if (
    req.headers.origin !== 'http://' + req.headers.host ||
    (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')
  )
    return error(403, '仅支持本页请求', 'Only same-origin requests are allowed.')
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json')
    return error(415, '需要 JSON', 'Expected a JSON request.')
  let text
  try {
    const chunks = []
    let bytes = 0
    for await (const chunk of req) {
      bytes += chunk.length
      if (bytes > 4096) return error(413, '情景过长', 'Scenario too long.')
      chunks.push(chunk)
    }
    text = JSON.parse(Buffer.concat(chunks).toString()).text.trim()
    if (!text || text.length > 500) throw Error()
  } catch {
    return error(400, '请输入 1 到 500 个字符', 'Enter 1 to 500 characters.')
  }
  const controller = new AbortController()
  res.once('close', () => controller.abort())
  try {
    const result = await infer(
      config,
      text,
      english,
      AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]),
    )
    return send(200, result)
  } catch {
    if (!res.destroyed)
      return error(
        502,
        '本机模型未响应或返回格式无效',
        'The local model did not respond or returned invalid output.',
      )
  }
}
