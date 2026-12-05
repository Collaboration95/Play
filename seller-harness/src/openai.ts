import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const DEFAULT_DECISION_MODEL = 'gpt-6-luna'
export const DEFAULT_RESPONSE_MODEL = 'gpt-6.1-terra'

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

export function loadLocalEnv() {
  const envPath = resolve(dirname(fileURLToPath(import.meta.url)), '..', '.env')
  if (!existsSync(envPath)) return
  for (const rawLine of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    const name = line.slice(0, eq).trim()
    if (process.env[name] !== undefined) continue
    const value = line.slice(eq + 1).trim().replace(/^(['"])(.*)\1$/, '$2')
    process.env[name] = value
  }
}

function extractErrorDetail(bodyText: string, apiKey: string) {
  let detail = bodyText.trim()
  try {
    const parsed = JSON.parse(bodyText) as { error?: { message?: unknown } }
    if (typeof parsed?.error?.message === 'string' && parsed.error.message.trim()) detail = parsed.error.message.trim()
  } catch { /* Keep raw text snippet when OpenAI does not return JSON. */ }
  if (!detail) return ''
  const redacted = apiKey ? detail.split(apiKey).join('[redacted]') : detail
  return redacted.length > 240 ? redacted.slice(0, 237) + '...' : redacted
}

export async function callOpenAI(endpoint: 'decisions' | 'responses', body: object) {
  const key = process.env.OPENAI_API_KEY
  if (!key) throw new HttpError(503, 'Set OPENAI_API_KEY or enable MOCK_OPENAI.')
  const response = await fetch('https://api.openai.com/v1/' + endpoint, {
    method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(30000),
  }).catch(() => { throw new HttpError(502, 'Could not reach OpenAI ' + endpoint) })
  if (!response.ok) {
    const detail = extractErrorDetail(await response.text().catch(() => ''), key)
    const suffix = detail ? ': ' + detail : ''
    throw new HttpError(502, 'OpenAI ' + endpoint + ' returned HTTP ' + response.status + suffix)
  }
  return response.json()
}
