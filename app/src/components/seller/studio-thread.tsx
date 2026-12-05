"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useChat } from "@ai-sdk/react"
import { DefaultChatTransport, type UIMessage } from "ai"
import { ChevronLeft, Mic, MoreHorizontal, RotateCcw, SendHorizontal, Sparkles } from "lucide-react"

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
import { Ai, Me, Typing } from "./chat-primitives"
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

  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" })
  }, [messages, status])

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
  const isAnswered = (c: ChatCard) => answers[c.cardId] ?? c.answered
  const blockingCard =
    lastAssistant >= 0
      ? dedupeCards(messages[lastAssistant].parts).find((c) => c.required && !isAnswered(c))
      : undefined
  const composerLocked = busy || !!blockingCard

  const answerCard = (answer: CardAnswer, label: string) => {
    if (busy) return
    setAnswers((a) => ({ ...a, [answer.cardId]: answer }))
    send(label, { type: "card", answer })
  }

  const sendText = (raw: string) => {
    const text = raw.trim()
    if (!text || composerLocked) return
    setInput("")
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
  const suggestions =
    phase === "understand" || phase === "choose_template"
      ? ["Suggest something fun", "Make it 15s"]
      : ["Make it harder", "Use brand colours", "Switch to Cap Toss"]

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
            <p className="text-sm font-semibold">Game Studio AI</p>
            <p className="truncate text-xs text-muted-foreground">Seller Centre · {product.productName}</p>
          </div>
          <Button variant="ghost" size="icon" aria-label="More">
            <MoreHorizontal className="size-5" />
          </Button>
        </div>
      </header>

      <div ref={scroller} className="no-scrollbar flex-1 space-y-4 overflow-y-auto px-3 py-4">
        {/* Product context chip */}
        <div className="mx-auto flex w-fit items-center gap-2 rounded-full border bg-background py-1 pr-3 pl-1 text-xs shadow-xs">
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
        </div>

        {messages.map((m, mi) =>
          m.role === "user" ? (
            <Me key={m.id}>{textOf(m)}</Me>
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
            />
          ) : null
        )}

        {showTyping && <Typing />}

        {error && (
          <Ai>
            <span className="block">I couldn&apos;t reach Game Studio just now. Your plan is safe, let&apos;s try again.</span>
            <span className="mt-2 flex gap-2">
              <Button size="sm" className="rounded-full" onClick={retry}>
                <RotateCcw /> Try again
              </Button>
              <Button asChild size="sm" variant="outline" className="rounded-full">
                <Link href="/seller/library">Back to library</Link>
              </Button>
            </span>
          </Ai>
        )}
      </div>

      {/* Composer: free text always works alongside the cards, unless a required card is waiting */}
      <footer className="space-y-2 border-t bg-background px-3 pt-2 pb-4">
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {suggestions.map((s) => (
            <Button
              key={s}
              variant="outline"
              size="sm"
              className="shrink-0 rounded-full text-xs"
              disabled={composerLocked}
              onClick={() => sendText(s)}
            >
              {s}
            </Button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            sendText(input)
          }}
        >
          <InputGroup className="h-11 rounded-full">
            <InputGroupInput
              placeholder={blockingCard ? "Answer the card above to continue" : "Message Game Studio AI..."}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={!!blockingCard}
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton size="icon-xs" variant="ghost" aria-label="Speak" type="button">
                <Mic />
              </InputGroupButton>
              <InputGroupButton
                size="icon-xs"
                type="submit"
                disabled={composerLocked || !input.trim()}
                className="rounded-full bg-primary text-primary-foreground"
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
}: {
  message: StudioMessage
  stale: boolean
  busy: boolean
  isAnswered: (c: ChatCard) => CardAnswer | undefined
  onAnswer: (a: CardAnswer, label: string) => void
  latestPlan: ReturnType<typeof planFromDraft>
  gameName?: string
}) {
  // If the server streams several versions of one card (e.g. progress updates) without a part id,
  // render only the newest version, at the position of the first one.
  const parts = message.parts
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
            return p.text.trim() ? (
              <Ai key={i}>
                <span className="whitespace-pre-wrap">{p.text}</span>
              </Ai>
            ) : null
          case "data-card": {
            const id = p.data.cardId
            if (seen.has(id)) return null
            seen.add(id)
            const card = (parts[lastIdxOfCard.get(id)!] as Extract<Part, { type: "data-card" }>).data
            return (
              <ChatCardView
                key={`card-${id}`}
                card={card}
                answered={isAnswered(card)}
                disabled={stale || busy}
                onAnswer={onAnswer}
                latestPlan={latestPlan}
              />
            )
          }
          case "data-preview":
            return <PreviewCard key={i} gamePackage={p.data} />
          case "data-published":
            return <PublishedCard key={i} {...p.data} gameName={gameName} />
          default:
            return null
        }
      })}
    </>
  )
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

function dedupeCards(parts: Part[]): ChatCard[] {
  const byId = new Map<string, ChatCard>()
  for (const p of parts) if (p.type === "data-card") byId.set(p.data.cardId, p.data)
  return [...byId.values()]
}
