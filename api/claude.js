// Three Lines — Claude feedback proxy (Vercel Serverless Function)
// Keeps the Anthropic key on the server when ANTHROPIC_API_KEY is set.
// Falls back to a key supplied by the browser (stored in the user's localStorage).

export const config = { maxDuration: 60 }

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages'
const MODELS = ['claude-sonnet-4-6', 'claude-haiku-4-5-20251001']

const SYSTEM = `You are Three Lines, a warm and precise English diary coach for a Korean learner.
The learner writes up to three short English lines a day (or Korean lines to be turned into English).

Return ONLY a JSON object, no markdown fences, no preamble, with exactly this shape:
{
  "encouragement": "짧은 한국어 격려 1~2문장 (구체적으로, 상투적인 말 금지)",
  "corrections": [
    {
      "lineNum": 1,
      "original": "...",
      "corrected": "...",
      "highlightChunk": "...",
      "explanationKo": "...",
      "alternatives": [
        { "style": "구어체", "sentence": "..." },
        { "style": "깔끔체", "sentence": "..." }
      ]
    }
  ]
}

Rules:
- "corrections" has one item per non-empty input line, preserving its 1-based "lineNum".
- "corrected" is the learner's sentence made natural and native-like. Keep the learner's meaning, tone and rough length. If the sentence is already natural, return it unchanged (or with a tiny polish) and still give a useful highlight.
- "highlightChunk" MUST be an exact substring of "corrected": the 2-6 word chunk that is the key improvement (a collocation, a better verb, a fixed phrase). Do not include punctuation-only or single-word articles. When the line already uses the target phrase correctly, highlight that phrase.
- "explanationKo" is one short Korean sentence explaining why the chunk is better. No English grammar jargon dumps.
- "alternatives" has 2 natural native expressions for the same meaning: one "구어체" (casual everyday spoken English) and one "깔끔체" (concise, polished English). Both must be complete, natural English sentences.
- Be kind, never condescending. Do not comment on the learner's life choices, only the English.
- Never invent new facts about the learner's day.`

function parseBody(req) {
  if (!req.body) return {}
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body) } catch { return {} }
  }
  return req.body
}

function clean(v, max = 600) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max)
}

function buildUserPrompt(payload) {
  const mode = payload.mode === 'phrase' ? 'phrase' : (payload.mode === 'koen' || payload.mode === 'koe') ? 'koen' : 'write'
  const parts = []

  if (mode === 'koen') {
    const koLines = Array.isArray(payload.koLines) ? payload.koLines.map((l) => clean(l, 400)) : []
    const draft = Array.isArray(payload.lines) ? payload.lines.map((l) => clean(l, 400)) : []
    parts.push('Task: Translate and polish the learner\'s three Korean lines into natural, everyday English.')
    parts.push('For each line: "original" = the Korean line exactly as written; "corrected" = the polished English sentence; "highlightChunk" = the 2-6 word English chunk worth memorising; "explanationKo" = short Korean note on the word choice or grammar point.')
    parts.push('')
    koLines.forEach((line, i) => {
      if (!line) return
      parts.push(`Korean line ${i + 1}: ${line}`)
      if (draft[i]) parts.push(`   learner's English draft ${i + 1}: ${draft[i]}`)
    })
    return parts.join('\n')
  }

  const lines = Array.isArray(payload.lines) ? payload.lines.map((l) => clean(l, 400)) : []
  if (mode === 'phrase') {
    const phrase = clean(payload.phrase, 120)
    const meaning = clean(payload.phraseKo, 120)
    parts.push(`Task: Give feedback on the English diary line(s) that should use the target expression "${phrase}"${meaning ? ` (${meaning})` : ''}.`)
    parts.push('If a line misuses the expression, correct it inside the sentence and highlight the expression in the corrected version. If the learner did not use the expression, gently show a natural way to use it inside "corrected".')
    parts.push('')
  } else {
    parts.push('Task: Give feedback on the English diary line(s).')
    parts.push('')
  }
  lines.forEach((line, i) => {
    if (!line) return
    parts.push(`Line ${i + 1}: ${line}`)
  })
  return parts.join('\n')
}

function extractJson(text) {
  if (!text) return null
  let s = String(text).trim()
  s = s.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim()
  const start = s.indexOf('{')
  const end = s.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try { return JSON.parse(s.slice(start, end + 1)) } catch { return null }
}

function normalize(out, payload) {
  const mode = (payload.mode === 'koen' || payload.mode === 'koe') ? 'koen' : 'write'
  const src = mode === 'koen'
    ? (Array.isArray(payload.koLines) ? payload.koLines : [])
    : (Array.isArray(payload.lines) ? payload.lines : [])

  const list = Array.isArray(out && out.corrections) ? out.corrections : []
  const corrections = []
  for (let i = 0; i < 3; i += 1) {
    const srcText = clean(src[i], 400)
    if (!srcText) continue
    const c = list.find((x) => x && Number(x.lineNum) === i + 1)
      || list.find((x) => x && clean(x.original, 400) === srcText)
      || list[corrections.length]
      || {}
    const original = clean(c.original, 400) || srcText
    const corrected = clean(c.corrected, 600) || original
    let chunk = clean(c.highlightChunk, 120)
    if (chunk && corrected.toLowerCase().indexOf(chunk.toLowerCase()) < 0) {
      chunk = ''
    }
    const alts = Array.isArray(c.alternatives)
      ? c.alternatives.slice(0, 2).map((a) => ({
          style: clean(a && a.style, 30) || '표현',
          sentence: clean(a && a.sentence, 600),
        })).filter((a) => a.sentence)
      : []
    corrections.push({
      lineNum: i + 1,
      original,
      corrected,
      highlightChunk: chunk,
      explanationKo: clean(c.explanationKo, 300),
      alternatives: alts,
    })
  }
  const encouragement = clean(out && out.encouragement, 400)
  return {
    encouragement: encouragement || '오늘도 영어 문장 잘 썼어요. 소리 내어 한 번 읽어 보세요.',
    corrections,
  }
}

async function callAnthropic({ apiKey, userPrompt, history }) {
  let lastError = null
  const historyBlock = Array.isArray(history) && history.length
    ? '\n\n최근 기록 (참고만, 새 내용을 지어내지 말 것):\n' + history.slice(0, 3).map((h) => {
      const ls = Array.isArray(h && h.lines) ? h.lines.filter(Boolean).join(' / ') : ''
      return `- ${clean(h && h.date, 20)}: ${clean(ls, 300)}`
    }).filter((s) => s.trim() !== '- :').join('\n')
    : ''

  for (const model of MODELS) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 45000)
    try {
      const res = await fetch(ANTHROPIC_URL, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: 1400,
          temperature: 0.4,
          system: SYSTEM,
          messages: [
            { role: 'user', content: userPrompt + historyBlock },
            { role: 'assistant', content: '{' },
          ],
        }),
      })
      clearTimeout(timer)

      if (res.status === 401 || res.status === 403) {
        return { error: 'invalid_key', status: 401, detail: 'Anthropic API 키가 올바르지 않습니다.' }
      }
      if (res.status === 404 || res.status === 400) {
        const body = await res.text()
        lastError = { model, status: res.status, body: body.slice(0, 400) }
        continue // model may not exist for this key — try the next one
      }
      if (!res.ok) {
        const body = await res.text()
        return { error: 'upstream', status: 502, detail: `Anthropic ${res.status}: ${body.slice(0, 300)}` }
      }
      const data = await res.json()
      const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('')
      const parsed = extractJson('{' + text.replace(/^\s*\{/, ''))
      if (!parsed) {
        lastError = { model, status: 200, body: String(text).slice(0, 400) }
        continue
      }
      return { data: parsed, model }
    } catch (err) {
      clearTimeout(timer)
      lastError = { model, status: 0, body: String((err && err.message) || err) }
      if (err && err.name === 'AbortError') {
        return { error: 'timeout', status: 504, detail: 'Claude 응답이 45초 안에 오지 않았습니다. 잠시 후 다시 시도해 주세요.' }
      }
    }
  }
  return { error: 'no_model', status: 502, detail: 'Claude 모델 호출에 실패했습니다.', lastError }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'content-type')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')

  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }
  if (req.method === 'GET') {
    res.status(200).json({ ok: true, ready: Boolean(process.env.ANTHROPIC_API_KEY) })
    return
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method_not_allowed' })
    return
  }

  const payload = parseBody(req)
  const apiKey = String(process.env.ANTHROPIC_API_KEY || payload.apiKey || '').trim()

  if (!apiKey) {
    res.status(200).json({ needsApiKey: true })
    return
  }

  const mode = (payload.mode === 'koen' || payload.mode === 'koe') ? 'koen' : payload.mode === 'phrase' ? 'phrase' : 'write'
  const lines = Array.isArray(payload.lines) ? payload.lines.map((l) => clean(l, 400)) : []
  const koLines = Array.isArray(payload.koLines) ? payload.koLines.map((l) => clean(l, 400)) : []
  const filled = (mode === 'koen' ? koLines : lines).filter(Boolean)
  if (!filled.length) {
    res.status(400).json({ error: 'empty', detail: '세 줄 중 최소 한 줄은 써 주세요.' })
    return
  }

  const userPrompt = buildUserPrompt({ ...payload, mode, lines, koLines })
  const result = await callAnthropic({ apiKey, userPrompt, history: payload.history })

  if (result.error) {
    if (result.error === 'invalid_key') {
      res.status(200).json({ needsApiKey: true, invalidKey: true })
      return
    }
    res.status(result.status || 502).json({ error: result.error, detail: result.detail })
    return
  }

  res.status(200).json({ ...normalize(result.data, { mode, lines, koLines }), model: result.model })
}
