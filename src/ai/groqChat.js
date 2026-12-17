/**
 * Client helper for Abu Kharma AI.
 * Prefers Supabase Edge Function `ai-chat` when configured; falls back to Vite `/api/ai/chat`.
 * mode: 'kitchen' (default) | 'admin'
 */

import { supabase } from '../lib/supabaseClient'

async function postChat(url, body, headers = {}) {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 20000)
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      const message = data?.error || `Request failed (${response.status})`
      throw new Error(message)
    }
    return {
      text: data.text,
      model: data.model,
      isDemo: false,
    }
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error('AI response timed out after 30 seconds. Try a shorter message.')
    }
    throw error
  } finally {
    clearTimeout(timeoutId)
  }
}

async function getAccessTokenFast() {
  try {
    const result = await Promise.race([
      supabase.auth.getSession(),
      new Promise((resolve) => setTimeout(() => resolve({ data: { session: null } }), 2500)),
    ])
    return result?.data?.session?.access_token || null
  } catch {
    return null
  }
}

export async function getGroqReply({ messages, lang = 'de', mode = 'kitchen', context = '' } = {}) {
  const payload = { messages, lang, mode, context }
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL

  if (supabaseUrl) {
    try {
      const accessToken = await getAccessTokenFast()
      const anon =
        import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
      const headers = {
        apikey: anon,
        Authorization: `Bearer ${accessToken || anon}`,
      }
      return await postChat(`${supabaseUrl}/functions/v1/ai-chat`, payload, headers)
    } catch (edgeError) {
      // Dev fallback: Vite middleware keeps working when Edge secret/JWT is not ready
      if (import.meta.env.DEV) {
        console.warn('[groqChat] edge failed, falling back to /api/ai/chat', edgeError.message)
        return postChat('/api/ai/chat', payload)
      }
      throw edgeError
    }
  }

  return postChat('/api/ai/chat', payload)
}
