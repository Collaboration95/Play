export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

export async function callOpenAI(endpoint: 'decisions' | 'responses', body: object) {
  const key = process.env.OPENAI_API_KEY
  if (!key) throw new HttpError(503, 'Set OPENAI_API_KEY or enable MOCK_OPENAI.')
  const response = await fetch('https://api.openai.com/v1/' + endpoint, {
    method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(30000),
  }).catch(() => { throw new HttpError(502, 'Could not reach OpenAI ' + endpoint) })
  if (!response.ok) throw new HttpError(502, 'OpenAI ' + endpoint + ' returned HTTP ' + response.status)
  return response.json()
}
