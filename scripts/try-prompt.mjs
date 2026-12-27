// Dev only, never shipped: runs forge-generate's prompt and schema against a local Ollama model.
// OLLAMA_URL=http://host:11434 [OLLAMA_MODEL=qwen3.5:9b] node scripts/try-prompt.mjs
import { runnerImport } from 'vite'

const url = process.env.OLLAMA_URL
if (!url) {
  console.error('OLLAMA_URL gerekli')
  process.exit(1)
}
const model = process.env.OLLAMA_MODEL ?? 'qwen3.5:9b'
const load = async (path) => (await runnerImport(path)).module
const { generate, mapOutput } = await load('./supabase/functions/forge-generate/core.ts')

const PROMPTS = [
  'Vize yüzde 40, final yüzde 60 olacak şekilde öğrenci not takibi, 60 altı kalır, sınıf ortalamasını da göster',
  'Halı saha maçı için iki takımlı skor tablosu, sıfırlama düğmesi olsun',
  'Aylık harcamalarımı kategori ve tutarla yazayım, toplamı göreyim, 500 TL üstü harcamalar uyarı versin',
  'Günde kaç bardak su içtiğimi sayan koyu temalı bir sayaç, hedefim 8',
  'Kitap okuma listesi: kitap adı, toplam sayfa, okuduğum sayfa ve yüzde kaçını bitirdiğim',
  'Arkadaşlarımla çevrimiçi satranç oynayacağımız bir uygulama yap',
]

// Stands in for the Gemini endpoint, so validation and the single repair retry are the production code.
let calls = 0
let lastText = ''
async function ollama(_url, init) {
  calls++
  const body = JSON.parse(init.body)
  const messages = [
    { role: 'system', content: body.systemInstruction.parts[0].text },
    ...body.contents.map((c) => ({ role: c.role === 'model' ? 'assistant' : 'user', content: c.parts.map((p) => p.text ?? '').join('') })),
  ]
  const response = await fetch(`${url}/api/chat`, {
    method: 'POST',
    signal: init.signal,
    body: JSON.stringify({ model, messages, stream: false, think: false, format: body.generationConfig.responseJsonSchema, options: { temperature: 0.2, num_ctx: 8192 } }),
  })
  if (!response.ok) throw new Error(`Ollama ${response.status}: ${await response.text()}`)
  const { message } = await response.json()
  lastText = message.content
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: message.content }] } }] }))
}

let accepted = 0
for (const prompt of PROMPTS) {
  const started = Date.now()
  calls = 0
  let outcome
  try {
    outcome = await generate({ task: 'create', prompt }, { apiKey: 'local', models: [model], fetch: ollama, signal: AbortSignal.timeout(300_000) })
    accepted++
  } catch (error) {
    if (error.code !== 'invalid_output') throw error
  }
  const seconds = ((Date.now() - started) / 1000).toFixed(1)
  console.log(`\n${outcome ? 'PASS' : 'FAIL'} ${seconds}s ${calls > 1 ? '(onarım) ' : ''}${prompt}`)
  console.log(outcome ? JSON.stringify(outcome) : mapOutput(lastText, { task: 'create', prompt }).errors.join(' | '))
}
console.log(`\n${accepted}/${PROMPTS.length} kabul edildi (${model})`)
