// Browser fetch helpers for the buyer + game host. Shapes come from contracts/api.ts.
import type {
  ConsolationRequest,
  ConsolationResponse,
  FeedResponse,
  PlayEventsRequest,
  PlayEventsResponse,
  PlayRequest,
  PlayResponse,
  PlayStatusResponse,
  ProductsResponse,
  TemplatesResponse,
  VouchersResponse,
} from "@/lib/contracts/api"
import type { CompleteRequest, CompleteResponse } from "@/lib/contracts/game-context"

const BASE = "/api"

export class ApiError extends Error {
  constructor(public status: number, public body: unknown) {
    super(`API ${status}`)
  }
}

async function call<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {}
  const res = await fetch(`${BASE}${path}`, {
    ...rest,
    method: rest.method ?? (json !== undefined ? "POST" : "GET"),
    headers: json !== undefined ? { "content-type": "application/json", ...rest.headers } : rest.headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
    cache: "no-store",
  })
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, body)
  return body as T
}

export const api = {
  feed: () => call<FeedResponse>("/feed"),
  templates: () => call<TemplatesResponse>("/templates"),
  products: () => call<ProductsResponse>("/products"),
  play: (req: PlayRequest) => call<PlayResponse>("/play", { json: req }),
  playEvents: (playId: string, req: PlayEventsRequest) =>
    call<PlayEventsResponse>(`/play/${encodeURIComponent(playId)}/events`, { json: req }),
  complete: (req: CompleteRequest) => call<CompleteResponse>("/complete", { json: req }),
  playStatus: (packageId: string) => call<PlayStatusResponse>(`/play/status?packageId=${encodeURIComponent(packageId)}`),
  consolation: (req: ConsolationRequest) => call<ConsolationResponse>("/consolation", { json: req }),
  vouchers: (productId: string) =>
    call<VouchersResponse>(`/vouchers?productId=${encodeURIComponent(productId)}`),
}
