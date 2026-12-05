"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useChat } from "@ai-sdk/react"
import { DefaultChatTransport, type UIMessage } from "ai"
import { AnimatePresence, motion } from "motion/react"
import { ArrowDown, ChevronLeft, CloudOff, Mic, MoreHorizontal, RotateCcw, SendHorizontal, Sparkles } from "lucide-react"

import { BottleFill } from "@/components/game-visual"
import { PhoneFrame } from "@/components/phone-frame"
import { Button } from "@/components/ui/button"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import type { ProductsResponse, UIProduct } from "@/lib/contracts/api"
import type { CardAnswer, ChatCard } from "@/lib/contracts/chat-cards"
import type { GamePackage } from "@/lib/contracts/harness-types"
import type { SellerAction, StudioChatBody, StudioDataParts, StudioPhase } from "@/lib/contracts/studio"
import { formatPrice, products as mockProducts, templates as mockTemplates } from "@/lib/mock-data"

import { ChatCardView } from "./cards"
import { PreviewCard } from "./cards/preview"
import { PublishedCard } from "./cards/published"
import { Ai, Appear, Me, Typing } from "./chat-primitives"
import { DecisionTraceStrip } from "./decision-trace"
import { EngineBadge } from "./engine-badge"
import { planFromDraft } from "./plan"

export type StudioMessage = UIMessage<unknown, StudioDataParts>
type Part = StudioMessage["parts"][number]

const DEFAULT_GOAL = "Help me turn this product into a playable game."

function useProduct(productId: string): UIProduct {
  const fallback = useMemo<UIProduct>(() => {
    const m = mockProducts.find((p) => p.productId === productId) ?? mockProducts[0]
    return { ...m, imageUrl: "", storefrontUrl: "" }
  }, [productId])
  const [product, setProduct] = useState<UIProduct>(fallback)
  useEffect(() => {
    let alive = true
    fetch("/api/products")
      .then((r) => (r.ok ? (r.json() as Promise<ProductsResponse>) : Promise.reject(r.status)))
      .then((list) => {
        const p = list.find((x) => x.productId === productId)
        if (alive && p) setProduct(p)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [productId])
  return product
}

export function StudioThread({ productId, goal }: { productId: string; goal?: string }) {
  const product = useProduct(productId)
  const [sessionId] = useState(() => crypto.randomUUID())
  const transport = useMemo(() => new DefaultChatTransport<StudioMessage>({ api: "/api/seller/chat" }), [])
  const { messages, sendMessage, setMessages, status, error, clearError } = useChat<StudioMessage>({
    id: sessionId,
    transport,
  })

  // Answered cards are tracked locally (server replays may also set card.answered).
  const [answers, setAnswers] = useState<Record<string, CardAnswer>>({})
  const [input, setInput] = useState("")
  const lastSend = useRef<{ text: string; action: SellerAction } | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const started = useRef(false)

  const send = (text: string, action: SellerAction) => {
    lastSend.current = { text, action }
    const body: StudioChatBody = { sessionId, action }
    void sendMessage({ text }, { body })
  }

  // Start the session once. A cancellable timeout (not a ref guard) because in dev StrictMode useChat's
  // effect cleanup calls chat.stop(), which would abort a request sent from the first effect run.
  useEffect(() => {
    if (started.current) return
    const t = setTimeout(() => {
      started.current = true
      send(goal?.trim() || DEFAULT_GOAL, { type: "start", productId, sellerGoal: goal?.trim() ?? "" })
    }, 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Follow new content only while the seller is at (or near) the bottom; otherwise offer a jump button.
  const [atBottom, setAtBottom] = useState(true)
  const atBottomRef = useRef(true)
  const onScroll = () => {
    const el = scroller.current
    if (!el) return
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    atBottomRef.current = near
    setAtBottom(near)
  }
  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const el = scroller.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior })
  }, [])
  useEffect(() => {
    if (atBottomRef.current) scrollToBottom()
  }, [messages, status, scrollToBottom])
  // Cards grow after mount (progress reveal, game host): keep pinned while at the bottom.
  useEffect(() => {
    const el = scroller.current?.firstElementChild
    if (!el || typeof ResizeObserver === "undefined") return
    const ro = new ResizeObserver(() => atBottomRef.current && scrollToBottom("auto"))
    ro.observe(el)
    return () => ro.disconnect()
  }, [scrollToBottom])

  // Derived state from the transcript.
  const lastAssistant = messages.findLastIndex((m) => m.role === "assistant")
  const latestDraft = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const parts = messages[i].parts
      for (let j = parts.length - 1; j >= 0; j--) {
        const p = parts[j]
        if (p.type === "data-draft") return p.data
      }
    }
    return undefined
  }, [messages])
  const latestPlan = useMemo(() => planFromDraft(latestDraft?.draft), [latestDraft])
  const phase: StudioPhase = latestDraft?.phase ?? "understand"
  const latestPackage = useMemo<GamePackage | undefined>(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      for (const p of [...messages[i].parts].reverse()) {
        if (p.type === "data-preview") return p.data
        if (p.type === "data-card" && p.data.kind === "preview") return p.data.gamePackage
      }
    }
    return undefined
  }, [messages])

  const busy = status === "submitted" || status === "streaming"
  const engineError = useMemo(() => parseChatError(error), [error])

  // Build-job progress cards are re-emitted with the same cardId (often in later turns): render only the newest
  // version, in place of the first one.
  const jobCards = useMemo(() => {
    const ids = new Set<string>()
    for (const m of messages)
      for (const p of m.parts) if (p.type === "data-card" && p.data.kind === "progress" && p.data.jobId) ids.add(p.data.cardId)
    const latest = new Map<string, ChatCard>()
    const owner = new Map<string, string>()
    for (const m of messages) {
      if (m.role !== "assistant") continue
      for (const p of m.parts) {
        if (p.type !== "data-card" || !ids.has(p.data.cardId)) continue
        if (!owner.has(p.data.cardId)) owner.set(p.data.cardId, m.id)
        latest.set(p.data.cardId, p.data)
      }
    }
    return { latest, owner }
  }, [messages])
  const isAnswered = (c: ChatCard) => answers[c.cardId] ?? c.answered
  const blockingCard =
    lastAssistant >= 0
      ? dedupeCards(messages[lastAssistant].parts).find((c) => c.required && !isAnswered(c))
      : undefined
  const composerLocked = busy || !!blockingCard
  // The engine's "Quick replies" (non-blocking single-pick mcq) render as chips above the composer, not as a card.
  const quickReplies =
    lastAssistant >= 0
      ? dedupeCards(messages[lastAssistant].parts).find(
          (c): c is Extract<ChatCard, { kind: "mcq" }> => isQuickReplies(c) && !isAnswered(c)
        )
      : undefined
  const trace = latestDraft?.draft?.decisionTrace

  const answerCard = (answer: CardAnswer, label: string) => {
    if (busy) return
    setAnswers((a) => ({ ...a, [answer.cardId]: answer }))
    send(label, { type: "card", answer })
  }

  const sendText = (raw: string) => {
    const text = raw.trim()
    if (!text || composerLocked) return
    setInput("")
    atBottomRef.current = true
    send(text, { type: "text", text })
  }

  // Quick replies and preview edit chips are structured nudges the engine always handles (it re-shows
  // any pending card), so they only wait for the current turn, not for a required card.
  const sendQuick = (text: string) => {
    if (busy) return
    atBottomRef.current = true
    send(text, { type: "text", text })
  }

  const retry = () => {
    const last = lastSend.current
    if (!last) return
    clearError()
    const cut = messages.findLastIndex((m) => m.role === "user")
    if (cut >= 0) setMessages(messages.slice(0, cut))
    send(last.text, last.action)
  }

  const showTyping =
    status === "submitted" ||
    (status === "streaming" && (messages.at(-1)?.role !== "assistant" || !hasVisibleParts(messages.at(-1)!)))

  const gameName = latestPackage ? mockTemplates.find((t) => t.id === latestPackage.gameTemplate)?.name : undefined
  const createAnotherHref = `/seller/studio?productId=${encodeURIComponent(productId)}&n=${messages.length}-${sessionId.slice(0, 6)}`
  const suggestions = suggestionsFor(phase, latestPlan)
  const typingLabel =
    phase === "generating" || (status === "submitted" && /^build it$/i.test(lastUserText(messages)))
      ? "Building..."
      : status === "submitted"
        ? "Thinking..."
        : undefined
  const hideFirstUser = goal?.trim() ? false : true

  return (
    <PhoneFrame className="bg-neutral-50">
      {/* Header: product context stays pinned */}
      <header className="border-b bg-background px-2 pt-3 pb-2">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" asChild className="text-primary hover:text-primary">
            <Link href="/seller/library" aria-label="Back to product library">
              <ChevronLeft className="size-5" />
            </Link>
          </Button>
          <div className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Sparkles className="size-4" />
          </div>
          <div className="ml-1 min-w-0 flex-1">
            <p className="text-sm font-semibold">Shopee Play</p>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="truncate">Seller Centre · {product.productName}</span>
              <EngineBadge />
            </p>
          </div>
          <Button variant="ghost" size="icon" aria-label="More">
            <MoreHorizontal className="size-5" />
          </Button>
        </div>
      </header>
      {trace && trace.answers.length > 0 && <DecisionTraceStrip trace={trace} />}

      <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scroller}
        onScroll={onScroll}
        className="no-scrollbar flex-1 overflow-y-auto overscroll-contain px-3 py-4"
        aria-live="polite"
      >
       <div className="space-y-4">
        {/* Product context chip */}
        <Appear from="up" className="mx-auto flex w-fit items-center gap-2 rounded-full border bg-background py-1 pr-3 pl-1 text-xs shadow-xs">
          <span className="flex size-7 items-center justify-center overflow-hidden rounded-full bg-sky-100">
            {product.productId === "bottle-001" || !product.emoji ? (
              <span className="scale-[0.45]">
                <BottleFill level={70} size="xs" />
              </span>
            ) : (
              <span className="text-sm">{product.emoji}</span>
            )}
          </span>
          <span className="font-medium">{product.productName}</span>
          <span className="font-semibold text-primary">{formatPrice(product.price)}</span>
        </Appear>

        {messages.map((m, mi) =>
          m.role === "user" ? (
            // The kickoff message with no seller goal is ours, not the seller's: keep it off the thread.
            mi === 0 && hideFirstUser ? null : <Me key={m.id}>{textOf(m)}</Me>
          ) : m.role === "assistant" ? (
            <AssistantParts
              key={m.id}
              message={m}
              stale={mi !== lastAssistant}
              busy={busy}
              isAnswered={isAnswered}
              onAnswer={answerCard}
              latestPlan={latestPlan}
              gameName={gameName}
              productName={product.productName}
              createAnotherHref={createAnotherHref}
              onEdit={sendQuick}
              latestPackage={latestPackage}
              jobCards={jobCards}
            />
          ) : null
        )}

        {showTyping && <Typing label={typingLabel} />}

        {error && (
          <Ai className="ring-destructive/30">
            <span className="flex items-center gap-1.5 font-medium">
              <CloudOff className="size-4 text-destructive" />{" "}
              {engineError?.code === "chat_engine_unreachable" ? "Chat engine unreachable" : "Connection hiccup"}
            </span>
            <span className="mt-1 block text-muted-foreground">
              {engineError?.error ?? "I couldn't reach Shopee Play just now."}
            </span>
            <span className="mt-1 block text-xs text-muted-foreground">Your plan is safe. Retry sends your last message again.</span>
            <span className="mt-2 flex gap-2">
              <Button size="sm" className="rounded-full" onClick={retry} disabled={busy}>
                <RotateCcw /> Retry
              </Button>
              <Button asChild size="sm" variant="outline" className="rounded-full">
                <Link href="/seller/library">Back to library</Link>
              </Button>
            </span>
          </Ai>
        )}
       </div>
      </div>

      <AnimatePresence>
        {!atBottom && (
          <motion.button
            type="button"
            onClick={() => scrollToBottom()}
            aria-label="Scroll to latest"
            initial={{ opacity: 0, y: 8, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.9 }}
            className="absolute bottom-3 left-1/2 z-10 flex size-9 -translate-x-1/2 items-center justify-center rounded-full border bg-background text-primary shadow-md"
          >
            <ArrowDown className="size-4" />
            {busy && <span className="absolute -top-0.5 -right-0.5 size-2.5 animate-pulse rounded-full bg-primary" />}
          </motion.button>
        )}
      </AnimatePresence>
      </div>

      {/* Composer: free text always works alongside the cards, unless a required card is waiting */}
      <footer className="space-y-2 border-t bg-background px-3 pt-2 pb-4">
        <div className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3">
          {phase === "published" ? (
            <>
              <Button asChild variant="outline" size="sm" className="shrink-0 rounded-full text-xs">
                <Link href={createAnotherHref}>Create another</Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="shrink-0 rounded-full text-xs">
                <Link href="/seller/library">Back to library</Link>
              </Button>
            </>
          ) : quickReplies ? (
            quickReplies.options.map((o) => (
              <Button
                key={o.value}
                size="sm"
                variant="secondary"
                className="shrink-0 rounded-full bg-accent text-xs text-primary active:scale-95"
                disabled={busy}
                onClick={() => answerCard({ cardId: quickReplies.cardId, kind: "mcq", values: [o.value] }, o.label)}
              >
                {o.label}
              </Button>
            ))
          ) : (
            suggestions.map((s) => (
              <Button
                key={s}
                variant="outline"
                size="sm"
                className="shrink-0 rounded-full text-xs active:scale-95"
                disabled={busy}
                onClick={() => sendQuick(s)}
              >
                {s}
              </Button>
            ))
          )}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            sendText(input)
          }}
        >
          <InputGroup className="h-11 rounded-full">
            <InputGroupInput
              placeholder={
                blockingCard ? "Answer the card above, or tap a chip" : busy ? "Shopee Play is replying..." : "Message Shopee Play..."
              }
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={!!blockingCard}
              aria-label="Message Shopee Play"
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton size="icon-xs" variant="ghost" aria-label="Speak" type="button" disabled={composerLocked}>
                <Mic />
              </InputGroupButton>
              <InputGroupButton
                size="icon-xs"
                type="submit"
                disabled={composerLocked || !input.trim()}
                className="rounded-full bg-primary text-primary-foreground transition-transform active:scale-90"
                aria-label="Send"
              >
                <SendHorizontal />
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        </form>
      </footer>
    </PhoneFrame>
  )
}

/* ---------- assistant message: parts in order ---------- */

function AssistantParts({
  message,
  stale,
  busy,
  isAnswered,
  onAnswer,
  latestPlan,
  gameName,
  productName,
  createAnotherHref,
  onEdit,
  latestPackage,
  jobCards,
}: {
  message: StudioMessage
  stale: boolean
  busy: boolean
  isAnswered: (c: ChatCard) => CardAnswer | undefined
  onAnswer: (a: CardAnswer, label: string) => void
  latestPlan: ReturnType<typeof planFromDraft>
  gameName?: string
  productName?: string
  createAnotherHref: string
  onEdit: (text: string) => void
  /** The newest preview in the whole thread; any other preview renders collapsed. */
  latestPackage?: GamePackage
  jobCards: { latest: Map<string, ChatCard>; owner: Map<string, string> }
}) {
  // If the server streams several versions of one card (e.g. progress updates) without a part id,
  // render only the newest version, at the position of the first one.
  const parts = orderParts(message.parts)
  const published = parts.some((p) => p.type === "data-published")
  const lastIdxOfCard = new Map<string, number>()
  parts.forEach((p, i) => {
    if (p.type === "data-card") lastIdxOfCard.set(p.data.cardId, i)
  })
  const seen = new Set<string>()

  return (
    <>
      {parts.map((p, i) => {
        switch (p.type) {
          case "text":
            // The published card already says it is live and links the feed; drop the raw URL line.
            if (published && /\/games\?start=/.test(p.text)) return null
            return p.text.trim() ? (
              <Ai key={i}>
                <span className="whitespace-pre-wrap">{p.text}</span>
              </Ai>
            ) : null
          case "data-card": {
            const id = p.data.cardId
            if (seen.has(id)) return null
            seen.add(id)
            const owner = jobCards.owner.get(id)
            if (owner && owner !== message.id) return null
            const card =
              jobCards.latest.get(id) ?? (parts[lastIdxOfCard.get(id)!] as Extract<Part, { type: "data-card" }>).data
            if (isQuickReplies(card)) return null // shown as composer chips
            return (
              <ChatCardView
                key={`card-${id}`}
                card={card}
                answered={isAnswered(card)}
                disabled={stale || busy}
                onAnswer={onAnswer}
                latestPlan={latestPlan}
                onEdit={stale ? undefined : onEdit}
                stale={card.kind === "preview" && card.gamePackage !== latestPackage}
              />
            )
          }
          case "data-preview":
            return (
              <PreviewCard
                key={`preview-${p.data.id}-${i}`}
                gamePackage={p.data}
                onEdit={stale ? undefined : onEdit}
                editDisabled={busy}
                stale={p.data !== latestPackage}
              />
            )
          case "data-published":
            return (
              <PublishedCard
                key={i}
                {...p.data}
                gameName={gameName}
                productName={productName}
                createAnotherHref={createAnotherHref}
              />
            )
          default:
            return null
        }
      })}
    </>
  )
}

/** POST /api/seller/chat errors carry a JSON body, e.g. 503 {error, code:'chat_engine_unreachable', retryable}. */
function parseChatError(error: Error | undefined): { error?: string; code?: string; retryable?: boolean } | undefined {
  if (!error) return undefined
  const raw = (error as Error & { responseBody?: string }).responseBody ?? error.message
  try {
    const j = JSON.parse(raw) as unknown
    if (j && typeof j === "object") {
      const o = j as Record<string, unknown>
      return {
        error: typeof o.error === "string" ? o.error : undefined,
        code: typeof o.code === "string" ? o.code : undefined,
        retryable: typeof o.retryable === "boolean" ? o.retryable : undefined,
      }
    }
  } catch {}
  return undefined
}

function textOf(m: StudioMessage) {
  return m.parts.map((p) => (p.type === "text" ? p.text : "")).join("")
}

function hasVisibleParts(m: StudioMessage) {
  return m.parts.some(
    (p) =>
      (p.type === "text" && p.text.trim()) ||
      p.type === "data-card" ||
      p.type === "data-preview" ||
      p.type === "data-published"
  )
}

function isQuickReplies(c: ChatCard): boolean {
  return c.kind === "mcq" && !c.required && c.mode === "single" && !c.allowOther && c.title === "Quick replies"
}

function dedupeCards(parts: Part[]): ChatCard[] {
  const byId = new Map<string, ChatCard>()
  for (const p of parts) if (p.type === "data-card") byId.set(p.data.cardId, p.data)
  return [...byId.values()]
}

/** The engine sends the preview before its "Try it:" line; show the line first so the game follows it. */
function orderParts(parts: Part[]): Part[] {
  const out = [...parts]
  for (let i = 0; i < out.length - 1; i++) {
    if (out[i].type !== "data-preview") continue
    let j = i + 1
    while (j < out.length && (out[j].type === "data-draft" || out[j].type.startsWith("step-"))) j++
    const next = out[j]
    if (next && next.type === "text") {
      const [pv] = out.splice(i, 1)
      out.splice(j, 0, pv)
      i = j
    }
  }
  return out
}

function suggestionsFor(phase: StudioPhase, plan: ReturnType<typeof planFromDraft>): string[] {
  const harder = plan?.difficulty === "hard" ? "Make it easier" : "Make it harder"
  const length = plan?.durationSeconds === 30 ? "Make it 15s" : "Make it 30s"
  const reward = plan?.reward?.type === "voucher" ? ["RM10 voucher"] : []
  switch (phase) {
    case "understand":
    case "choose_template":
      return ["Suggest something fun", "Make it 15s"]
    case "customise":
    case "confirm":
      return [harder, length, ...reward]
    case "generating":
      return []
    case "preview":
      return [harder, length, "No reward"]
    default:
      return []
  }
}

function lastUserText(messages: StudioMessage[]) {
  const m = messages.findLast((x) => x.role === "user")
  return m ? textOf(m).trim() : ""
}
