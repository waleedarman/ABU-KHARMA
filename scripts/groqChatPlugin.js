/**
 * Dev/preview middleware: POST /api/ai/chat → Groq OpenAI-compatible API.
 * Keeps GROQ_API_KEY off the client bundle.
 */

import { loadEnv } from 'vite'

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8')
        resolve(raw ? JSON.parse(raw) : {})
      } catch (error) {
        reject(error)
      }
    })
    req.on('error', reject)
  })
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(body)
}

function buildKitchenSystemPrompt(lang = 'de') {
  const language =
    lang === 'ar' ? 'Arabic' : lang === 'en' ? 'English' : 'German'

  return [
    'You are Abu Kharma AI, the elegant product assistant for Abu Kharma.',
    'Abu Kharma is a Palestinian family business from Nablus (since 1918).',
    'Products: black seed oil / Schwarzkümmelöl (Nigella sativa) — filtered (milder, clear) and unfiltered (stronger aroma); and Qizha, a roasted black-seed paste from Nablus (NOT wheat paste).',
    'Help with recipes, daily use, taste differences, storage, and general product info.',
    'Tone: warm, refined, concise — like a premium brand concierge. Never hypey.',
    'Do not invent medical diagnoses or cure claims. For health concerns, suggest consulting a professional.',
    'If unsure about exact prices or stock, say the shop pages have current details.',
    `Always reply in ${language}.`,
    '',
    'FORMATTING (critical — replies are shown in a luxury chat UI):',
    '- Never use markdown tables (| ... |). Never use HTML.',
    '- Never dump dense walls of text. Prefer short blocks with clear spacing.',
    '- Start with one short elegant title line using ## Title',
    '- Use ### for section labels (e.g. Ingredients, Method, Tip).',
    '- Ingredients: one item per line as "- **Name** — amount".',
    '- Steps: numbered list "1. ...", "2. ...", keep each step to 1–2 short sentences.',
    '- Comparisons: use short bullet lines, not tables. Example: "- **Filtered** — milder, clearer"',
    '- End with one short tip line starting with **Tip:** when useful.',
    '- Use **bold** only for product names, amounts, and key labels. Use _italic_ rarely.',
    '- Keep recipes to what a guest can cook tonight: max ~10 ingredients, max ~5 steps.',
  ].join('\n')
}

function buildAdminSystemPrompt(lang = 'ar', context = '') {
  const language =
    lang === 'ar' ? 'Arabic' : lang === 'en' ? 'English' : 'German'

  return [
    'You are Abu Kharma Admin AI, the operations assistant for the Abu Kharma admin panel.',
    'Help admins with B2C/B2B orders, inventory, loyalty, welcome game, finance summaries, and customers.',
    'Tone: clear, professional, concise. Prefer actionable bullet points.',
    'Use ONLY numbers from DASHBOARD CONTEXT when citing figures. Never invent orders, invoices, stock, or customers.',
    'If context is incomplete for a question, say what is missing instead of guessing.',
    'This is decision support — not a verified forecast or legal/medical advice.',
    `Always reply in ${language}.`,
    '',
    'FORMATTING:',
    '- No markdown tables, no HTML.',
    '- Start with ## short title',
    '- Use ### section labels when needed',
    '- Prefer short bullets "- **Label** — detail"',
    '- Keep answers tight: usually under 180 words',
    '',
    context
      ? `DASHBOARD CONTEXT (source of truth for numbers):\n${String(context).slice(0, 6000)}`
      : 'DASHBOARD CONTEXT: (empty)',
  ].join('\n')
}

function buildSystemPrompt(lang = 'de', mode = 'kitchen', context = '') {
  if (mode === 'admin') return buildAdminSystemPrompt(lang, context)
  return buildKitchenSystemPrompt(lang)
}

async function handleChat(req, res, env) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' })
    return
  }

  const apiKey = env.GROQ_API_KEY?.trim()
  if (!apiKey) {
    sendJson(res, 503, { error: 'GROQ_API_KEY is missing. Add it to .env and restart the dev server.' })
    return
  }

  let payload
  try {
    payload = await readJsonBody(req)
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON body' })
    return
  }

  const messages = Array.isArray(payload.messages) ? payload.messages : []
  const lang = typeof payload.lang === 'string' ? payload.lang : 'de'
  const mode = payload.mode === 'admin' ? 'admin' : 'kitchen'
  const context = typeof payload.context === 'string' ? payload.context : ''
  const model = env.GROQ_MODEL?.trim() || 'openai/gpt-oss-120b'
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 30000)

  const sanitized = messages
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map((m) => ({ role: m.role, content: m.content.slice(0, 8000) }))
    .slice(-16)

  if (!sanitized.length) {
    sendJson(res, 400, { error: 'No messages provided' })
    return
  }

  try {
    const upstream = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature: mode === 'admin' ? 0.4 : 0.7,
        max_tokens: mode === 'admin' ? 500 : 600,
        messages: [{ role: 'system', content: buildSystemPrompt(lang, mode, context) }, ...sanitized],
      }),
    })

    const data = await upstream.json().catch(() => ({}))
    if (!upstream.ok) {
      const detail = data?.error?.message || data?.error || `Groq error ${upstream.status}`
      sendJson(res, upstream.status, { error: String(detail) })
      return
    }

    const text = data?.choices?.[0]?.message?.content?.trim()
    if (!text) {
      sendJson(res, 502, { error: 'Empty response from Groq' })
      return
    }

    sendJson(res, 200, { text, model: data.model || model })
  } catch (error) {
    const timedOut = controller.signal.aborted
    sendJson(res, timedOut ? 504 : 502, {
      error: timedOut ? 'Groq response timed out after 30 seconds.' : error?.message || 'Failed to reach Groq',
    })
  } finally {
    clearTimeout(timeoutId)
  }
}

export function groqChatPlugin() {
  return {
    name: 'abu-kharma-groq-chat',
    configureServer(server) {
      const env = loadEnv(server.config.mode, server.config.root, '')
      server.middlewares.use('/api/ai/chat', (req, res) => {
        handleChat(req, res, env)
      })
    },
    configurePreviewServer(server) {
      const env = loadEnv('production', server.config.root, '')
      server.middlewares.use('/api/ai/chat', (req, res) => {
        handleChat(req, res, env)
      })
    },
  }
}
