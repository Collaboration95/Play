// POST /api/seller/chat: pushes the seller action onto the bus and streams the engine's StudioEvents
// back as one AI SDK UI message (text parts + data-card/draft/preview/published parts).
import { createUIMessageStream, createUIMessageStreamResponse, type UIMessage } from 'ai'
import { store } from '@/lib/server'
import { pushAction, subscribe } from '@/lib/server/bus'
import { ensureMockChatEngine } from '@/lib/server/engines/mock-chat'
import { ensureHarnessBridge } from '@/lib/server/engines/harness-bridge'
import { ensureMockGameEngine } from '@/lib/server/engines/mock-game'
import { chatEngineError, selectChatEngine } from '@/lib/server/engines/select'
import type { StudioChatBody, StudioDataParts, StudioEvent } from '@/lib/contracts/studio'

type StudioUIMessage = UIMessage<never, StudioDataParts>

const TURN_TIMEOUT_MS = 60_000

/** The session's chat engine is unavailable. No mock fallback: the seller retries once the engine is up. */
const engineUnavailable = (error: string) =>
  Response.json({ error, code: 'chat_engine_unreachable', retryable: true }, { status: 503 })

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Partial<StudioChatBody> & { messages?: unknown[] }
  const { sessionId } = body
  // Rebuild start actions from their known fields: extra seller-sent fields (e.g. a fake `product`) never reach the engine.
  const action = body.action?.type === 'start'
    ? { type: 'start' as const, productId: body.action.productId, sellerGoal: body.action.sellerGoal }
    : body.action
  if (!sessionId || !action) return Response.json({ error: 'sessionId and action are required' }, { status: 400 })
  if (action.type === 'engine') return Response.json({ error: 'engine actions come from the game layer, not the browser' }, { status: 400 })

  const st = store()
  let s = st.sessions.get(sessionId)
  if (!s) {
    if (action.type !== 'start') return Response.json({ error: `Unknown sessionId ${sessionId}; send a start action first` }, { status: 404 })
    if (!st.products.has(action.productId)) return Response.json({ error: `Unknown productId ${action.productId}` }, { status: 404 })
    const picked = await selectChatEngine()
    if (picked.engine === null) return engineUnavailable(picked.error)
    s = {
      sessionId, productId: action.productId, sellerGoal: action.sellerGoal, draft: null, phase: 'understand',
      transcript: [], engine: picked.engine, createdAt: Date.now(),
    }
    st.sessions.set(sessionId, s)
  } else {
    const error = await chatEngineError(s.engine)
    if (error) return engineUnavailable(error)
  }

  const said = action.type === 'start' ? action.sellerGoal
    : action.type === 'text' ? action.text
    : `[${action.answer.kind}] ${JSON.stringify(action.answer)}`
  s.transcript.push({ role: 'seller', text: said, at: Date.now() })

  ensureMockChatEngine()
  ensureHarnessBridge()
  ensureMockGameEngine()

  const stream = createUIMessageStream<StudioUIMessage>({
    execute: ({ writer }) => new Promise<void>((resolve) => {
      let closed = false
      let textN = 0
      let unsubscribe = () => {}
      let timer: ReturnType<typeof setTimeout> | undefined
      const close = (note?: string) => {
        if (closed) return
        closed = true
        clearTimeout(timer)
        unsubscribe()
        req.signal.removeEventListener('abort', onAbort)
        if (note) writeText(note)
        writer.write({ type: 'finish' })
        resolve()
      }
      const writeText = (text: string) => {
        const id = `t${Date.now().toString(36)}${textN++}`
        writer.write({ type: 'text-start', id })
        writer.write({ type: 'text-delta', id, delta: text })
        writer.write({ type: 'text-end', id })
      }
      const onEvent = (e: StudioEvent) => {
        if (closed) return
        switch (e.type) {
          case 'text': return writeText(e.text)
          case 'card': return writer.write({ type: 'data-card', id: e.card.cardId, data: e.card })
          case 'draft': return writer.write({ type: 'data-draft', id: 'draft', data: { draft: e.draft, phase: e.phase } })
          case 'preview': return writer.write({ type: 'data-preview', id: 'preview', data: e.gamePackage })
          case 'published': return writer.write({ type: 'data-published', data: { packageId: e.packageId, feedPosition: e.feedPosition } })
          case 'end': return close()
        }
      }
      const onAbort = () => close()
      writer.write({ type: 'start' })
      // Subscribe before pushing, so nothing the engine emits is missed.
      unsubscribe = subscribe(sessionId, onEvent)
      timer = setTimeout(() => close("Still working, I'll continue on your next message."), TURN_TIMEOUT_MS)
      req.signal.addEventListener('abort', onAbort)
      if (!closed) pushAction(sessionId, action)
    }),
  })
  return createUIMessageStreamResponse({ stream })
}
