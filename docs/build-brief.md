# Playable Commerce

### Sea × OpenAI Regional Codex Hackathon — Malaysia

*5 December 2026 · TeamBridge*

**Turn every product into a playable experience.**

**Project name:** Playable Commerce  
**Event:** Sea × OpenAI Regional Codex Hackathon — Malaysia (5 December 2026)  
**Primary build direction:** AI-Native Products & Operations  
**Repository:** https://github.com/frankiekyt/Team_Bridge

---

## Quick Start

Requires **Node.js >= 20** (Node 22+ recommended).

```bash
# 1. Run the mobile-first Playable Commerce web app (Next.js 16)
cd prototypes/app
npm install
npm run dev        # http://localhost:3000
```

The app defaults to `CHAT_ENGINE=harness` (`HARNESS_URL=http://localhost:3001`) and falls back automatically to its built-in mock chat engine if the live AI harness is not running.

To run with live OpenAI calls (`gpt-6-luna` Decisions API + `gpt-6.1-terra` Responses API), start the seller harness alongside `prototypes/app/`:

```bash
# 2. Optional: run live AI Seller Harness (server-side OPENAI_API_KEY only)
cd prototypes/seller-harness
npm install
echo "OPENAI_API_KEY=sk-..." > .env
PORT=3001 npm start

# 3. Verify end-to-end flow (studio -> publish -> feed -> play -> voucher)
cd ../app
node scripts/smoke-harness.mjs http://localhost:3000
```

- App documentation & routes: [`prototypes/app/README.md`](../prototypes/app/README.md)
- Engine integration & MCP handoff: [`prototypes/app/HANDOFF.md`](../prototypes/app/HANDOFF.md)
- Architecture, HTTP API & MCP reference: [`prototypes/app/docs/architecture.md`](../prototypes/app/docs/architecture.md) · [`prototypes/app/docs/api.md`](../prototypes/app/docs/api.md) · [`prototypes/app/docs/mcp.md`](../prototypes/app/docs/mcp.md)

---

## 1. Submission details

| Field | Details |
|---|---|
| Project name | Playable Commerce |
| Registered team name | TeamBridge |
| Team members | Frankie Kok, Guru Prasath, Xavier Loo, Syafiq Daniel (Ibn Ahmad ar-Raqmi) |
| Public GitHub repository | https://github.com/frankiekyt/Team_Bridge |
| Build direction | AI-Native Products & Operations |
| Screenshots | [`docs/screenshots/`](screenshots/) (mobile buyer feed & Seller Game Studio captures) |
| Code assets | [`prototypes/app/`](../prototypes/app/) (Next.js 16 hub, HTTP APIs, MCP servers, `perfect-fill@0.2.0.js` game module & smoke tests), [`prototypes/seller-harness/`](https://github.com/frankiekyt/Team_Bridge/tree/feat/seller-studio-integration-rebased/seller-harness) (live OpenAI Decisions + Responses engine), [`playables/`](https://github.com/frankiekyt/Team_Bridge/tree/feat/playables/playables) (game engine branch) |
| OSS & provenance declarations | Completed in [Section 9](#9-declarations-and-provenance) |

---

## 2. What are we building?

An AI-powered, **mobile-first** playable shopping feed: like Reels, where every swipe reveals a short 15–30 second product-based mini-game. Sellers turn product listings into branded interactive experiences instead of commissioning custom games per campaign. Shoppers play with one finger, see their score, discover the product, unlock an eligible simulated voucher, visit the product page, or swipe to the next game.

The initial distribution is a vertical playable feed. The same reusable game modules could later be embedded into Shopee Live as host-triggered interactive moments (future extension; not claimed as live in today's prototype).

---

## 3. Problem, opportunity and impact

- **Buyers:** Product browsing can feel repetitive, and generic reward games rarely teach anything about a product. Buyers can play in seconds, skip freely, or shop directly.
- **Sellers:** Creating interactive campaigns normally requires specialist design and engineering. Small merchants need a low-cost, repeatable way to generate product-specific mini-games without writing code.
- **Shopee:** A playable product feed turns passive scrolling into active product discovery tied directly to product detail pages and transparent offers.
- **Sea ecosystem:** Connects commerce (Shopee), reusable gaming mechanics (Garena), future merchant incentives/payments (Monee), and AI creation/decisioning (OpenAI).

**Hypothesis:** Short, product-specific playable experiences can increase qualified discovery and purchase intent while reducing seller creative effort. *(Working hypothesis, not a measured production claim.)*

| Ecosystem | Contribution and opportunity |
|---|---|
| Shopee | Seller catalogue, product discovery, storefronts, playable feed today, and potential Shopee Live embedding later. |
| Garena | Gaming expertise and reusable mechanics; licensed assets only if authorised. |
| Monee | Potential payment infrastructure and merchant incentives (no live payment integration in today's prototype). |
| OpenAI | Live Decisions API (`gpt-6-luna`) and Responses API (`gpt-6.1-terra`) for seller campaign intelligence, Codex for multi-track development and testing, and `gpt-6.2-sol` in the playable generator. ChatGPT commerce integration is a future extension, not live today. |

```mermaid
flowchart LR
 A[Garena: entertainment] --> E[Playable Commerce]
 B[Shopee: products and sellers] --> E
 C[Monee: financial infrastructure] --> E
 O[OpenAI: creation and decisions] --> E
 E --> F[Playable feed today]
 E --> L[Live future]
 E --> P[ChatGPT extension]
 F --> R[Product discovery and purchase]
 L --> R
 P --> R
```

---

## 4. User experience and interaction (Mobile-first)

### 4.1 Seller journey

![Shopee Playable Commerce seller game studio journey](../assets/seller-game-studio.webp)

1. Open **Seller Centre → Game Studio** (`/seller/library` → `/seller/studio`) and pick a product (or enter a custom product listing).
2. Answer AI-generated product discovery questions and state a campaign objective.
3. Review the AI's **Decision Trace** (policy safety, template fit, recommended template, difficulty, duration, reward cap) and refine via chat.
4. Configure parameters and optional sample voucher budget, run validation, and preview the playable.
5. Approve and publish directly to the live buyer feed (`/games`).

### 4.2 Mobile-first Seller Game Studio

The seller shares product facts and commercial intent; AI translates that intent into a validated playable configuration while the seller keeps approval control.

| Step | Mobile screen | Seller interaction | Output |
|---|---|---|---|
| 1 | Product & goal | Select a product or enter custom product details and campaign goal. | Authoritative product facts + objective |
| 2 | Create with AI | Answer dynamic AI discovery questions and refine by chat; inspect live Decisions API trace. | Editable prompt + recommended template |
| 3 | Choose & customise | Confirm template, duration (15–30s), difficulty, and optional sample voucher rule. | Approved game configuration |
| 4 | Generating & validating | Run deterministic schema, safety, and dry-run gameplay checks. | Validated playable game package |
| 5 | Preview & publish | Preview on mobile, edit if needed, and publish to the buyer feed. | Live game entry in `/games` |

### 4.3 Behind the scenes (AI + Game Engine + Deterministic Guards)

```mermaid
flowchart TD
 S[Mobile Seller Studio: product, goal, chat] --> AI[AI Seller Harness: Responses + Decisions API]
 AI --> C[Seller confirms template and configuration]
 C --> E[Reusable Game Engine / GameModule]
 subgraph GE[Bounded Templates]
 T[Cap Toss]
 F[Perfect Fill]
 M[Case Match]
 R[Shared runtime: one-finger touch, timing, scoring, completion, server replay]
 T --> R
 F --> R
 M --> R
 end
 E --> T
 E --> F
 E --> M
 B[Codex: build-time scaffolding, contracts, tests] --> E
 R --> V[Validated mobile preview]
 V -->|Refine in chat| AI
 V -->|Seller approval| P[Vertical playable feed]
 P --> Q[Play, server verdict, product reveal, simulated voucher, shop]
```

Product facts (`price`, `currency`, `storefrontUrl`) and reward/try limits remain strictly server-authoritative. Generated game code never accesses API secrets and cannot self-issue vouchers.

### 4.4 Buyer journey

![Shopee Playable Commerce buyer journey from discovery to purchase](../assets/shopee-buyer-journey.webp)

1. Open `/games` on a phone-sized viewport; the first game is immediately visible and playable.
2. Play with one-finger touch (15–30 seconds) or swipe vertically to skip to the next product.
3. Complete the round; the server validates timing, single-use play reservation, replay determinism, and try limits.
4. Reveal the product, score, and eligible simulated voucher (or consolation product link).
5. Claim the voucher, open the product detail page (`/product/[productId]`), or swipe to the next game.

**Game design rules:** 3-second comprehension · one-finger touch · 15–30s rounds · product is core to gameplay · non-colour-only cues · immediate feedback · skip freely · no hidden reward conditions.

### 4.5 Implemented game templates

| Template ID | Sample product | Mechanic | Implementation status |
|---|---|---|---|
| `perfect-fill` | 750ml Water Bottle | Tap/hold to stop water at the 750ml target line | Built-in module + external `prototypes/app/public/games/perfect-fill@0.2.0.js` with pure server `replay()` |
| `cap-toss` | Baseball Cap | Tap to toss cap onto moving target | Built-in template module in `prototypes/app/` + generator target on `feat/playables` |
| `case-match` | Phone Case | Select the matching case before the phone drops | Built-in template module in `prototypes/app/` + generator target on `feat/playables` |

---

## 5. Architecture & implemented APIs

### Local-first deployment (mobile-first UI)

The user interface is **mobile-first** (designed for phone-sized vertical viewports across Seller Studio and Buyer Feed), packaged as a **local-first** web application so the full demo runs cleanly on a single machine with no external cloud infrastructure required. All API credentials (`OPENAI_API_KEY`) stay strictly server-side in local `.env` files (never committed to GitHub or exposed to client/game bundles).

### Implemented HTTP & MCP APIs

**App hub (`prototypes/app/src/app/api/`):**

| Endpoint | Purpose |
|---|---|
| `GET /api/products` | Authoritative sample product catalogue |
| `POST /api/seller/chat` | Seller Game Studio chat turn (dispatches to `seller-harness`, MCP engine, or mock fallback) |
| `GET /api/feed` | Published playable campaigns for the buyer vertical feed |
| `POST /api/play` & `POST /api/play/:playId/events` | Reserves a single-use play try and records gameplay events |
| `POST /api/complete` & `POST /api/consolation` | Deterministic server verdict, replay validation, and simulated voucher issuance |
| `GET /api/vouchers` | Buyer's claimed simulated vouchers |
| `POST /api/mcp/chat` & `POST /api/mcp/game` | Streamable HTTP MCP servers for pluggable chat and game engines |
| `GET /api/demo/status` & `POST /api/demo/reset` | Live engine health status and demo state reset |

**AI Seller Harness (`prototypes/seller-harness/src/server.ts`, default `http://localhost:3001`):**

| Endpoint | Purpose |
|---|---|
| `GET /health` | Live/mock mode, configured OpenAI models, API key presence (never prints key) |
| `POST /api/seller/discover` | Dynamic `gpt-6.1-terra` product discovery questions and starter chips for any product |
| `POST /api/seller/suggest` | 6-gate `gpt-6-luna` Decisions API routing + `gpt-6.1-terra` initial creative draft |
| `POST /api/seller/refine` | Conversational refinement with live safety/policy guardrails & AI recovery guidance |
| `POST /api/seller/generate` | Deterministic 3-step dry-run package validation and voucher budget calculation (`BigInt`) |
| `POST /api/seller/publish` & `GET /api/feed` | Publishes approved packages to the live feed |

### Decisions API & deterministic split

| Stage | Component | Status today | Role |
|---|---|---|---|
| Campaign creation & refinement | **OpenAI Decisions API (`gpt-6-luna`)** | **Live** | Evaluates 6 bounded gates (`policySafe`, `fitsTemplate`, `game_template`, `difficulty`, `duration_seconds`, `rewardSafe`) with fail-closed manual template pick on refusal/`other`/low confidence (`< 0.65`). |
| Discovery & creative config | **OpenAI Responses API (`gpt-6.1-terra`)** | **Live** | Strict JSON Schema structured outputs for product discovery questions, game copy/config, quick-reply chips, and guardrail recovery advice. |
| Play verdicts & rewards | **Deterministic server (`prototypes/app/` + `prototypes/seller-harness/`)** | **Live** | Enforces product prices/URLs, `BigInt` subsidy math, single-use play reservations, replay verification, and try/voucher caps. AI never validates money or stock. |
| Mid-game runtime hints | Decisions API runtime checkpoints | **Future** | Planned extension for contextual mid-round hints; not called per-frame and not live today. |

### OpenAI technologies used

| Capability | Status | Concrete role in this project |
|---|---|---|
| **Codex** | **Used (build-time)** | Parallel multi-track development guided by `AGENTS.md`, `prototypes/app/HANDOFF.md`, and `prototypes/app/skills/*/SKILL.md` (with MCP contract resources); TypeScript scaffolding, test authoring, and automated smoke/replay checks. *(Not claimed as an untrusted runtime browser sandbox.)* |
| **OpenAI Decisions API (`gpt-6-luna`)** | **Live at runtime** | `POST /v1/decisions` in `prototypes/seller-harness/src/decisionsClient.ts` for fail-closed policy safety and template/parameter routing. |
| **OpenAI Responses API (`gpt-6.1-terra`)** | **Live at runtime** | `POST /v1/responses` (`strict: true` JSON Schema) in `prototypes/seller-harness/src/responsesClient.ts` for dynamic discovery, creative config, and guardrail guidance. |
| **Game generation (`gpt-6.2-sol`, optional `gpt-image-2.6-flare`)** | **In `feat/playables`** | Playable game generation pipeline in Guru's `submission/` module (was `playables/`). |
| **Agents API / GPT-Live voice / ChatGPT commerce** | **Future (not live)** | Documented roadmap extensions only; not implemented in today's demo. |

**Commerce integration boundary:** Real Shopee catalogue, voucher, Coins, Live, and checkout APIs are not connected. All products and vouchers in the demo are sample/simulated (`simulated: true`) with transparent labels and no real financial transactions.

---

## 6. Team workstreams & verification

| Team member | Workstream | Contribution |
|---|---|---|
| Xavier Loo | UI/UX & App Layer | Mobile-first Next.js 16 app (`prototypes/app/`), Seller Studio & Buyer Feed UI, HTTP API, server verdicts/replay loader, MCP servers, and harness bridge. |
| Frankie Kok | Product & Experience Strategy | Product strategy, Shopee/Sea ecosystem framing, buyer & seller journeys, design direction, and submission brief. |
| Guru Prasath | Concept & Game Engine | Original Playable Commerce concept, game engine architecture, reusable mini-game mechanics (`feat/playables`). |
| Syafiq Daniel (Ibn Ahmad ar-Raqmi) | AI & E-commerce | Live OpenAI Seller Harness (`gpt-6-luna` Decisions API + `gpt-6.1-terra` Responses API), dynamic product discovery, fail-closed safety guardrails, and deterministic voucher/budget validation. |

### Automated verification commands

```bash
# App layer end-to-end API, MCP, harness bridge & deterministic replay checks
cd prototypes/app
node scripts/test-replay.mjs
node scripts/smoke-api.mjs http://localhost:3000
node scripts/smoke-harness.mjs http://localhost:3000
node scripts/mcp-smoke.mjs http://localhost:3000
node scripts/register-sample-game.mjs http://localhost:3000

# AI Seller Harness typecheck & unit tests
cd ../seller-harness
npm run typecheck && npm test
```

---

## 7. Business value and measurement

| Stakeholder | Intended value | How to measure |
|---|---|---|
| Buyer | Enjoyable discovery, useful offers, voluntary participation | Time to understand game, product click-through, reward satisfaction, skip rate |
| Seller | Lower creation cost and interactive marketing without coding | Time/cost to create campaign, merchant adoption, attributable product visits and conversions |
| Shopee / Sea | Additional discovery channel and commercially meaningful engagement | Return visits, qualified discovery, purchase conversion, incremental revenue net of rewards |

Rewards are bounded by a merchant's approved campaign budget (for example, 100 × RM5 vouchers = RM500 maximum subsidy, calculated deterministically with `BigInt`), with eligibility shown before play and duplicate redemption prevented server-side.

---

## 8. Build direction and judging criteria

**Primary: AI-Native Products & Operations.** The merchant workflow shifts from manually commissioning ad creatives to AI-assisted configuration, validation, and publication of product-specific interactive software.

| Judging criterion | What we demonstrate |
|---|---|
| Problem & Solution Fit | Seller creative friction + passive buyer browsing solved by a single swipeable playable commerce loop. |
| Build Quality | Mobile-first Next.js 16 app, live OpenAI Decisions + Responses harness, deterministic server verdicts/replay, and automated smoke/unit tests. |
| Insight & Originality | Product-specific mini-games generated from seller intent in a vertical shopping feed, rather than generic arcade ads. |
| Real-World Value | Fast campaign setup, bounded merchant subsidy budgets, and clear path from play to product detail page. |
| Build Direction Alignment | AI-native merchant creation workflow with explicit safety guardrails and deterministic commerce boundaries. |
| Use of Codex | Shared `AGENTS.md` / `HANDOFF.md` / MCP skills, multi-branch parallel engineering, scaffolding, and automated verification scripts. |

---

## 9. Declarations and provenance

| Declaration | Verified details |
|---|---|
| Built exclusively during hackathon | Yes — all application code (`prototypes/app/`), AI seller harness (`prototypes/seller-harness/`), game engine (`submission/`), docs, tests, and journey diagrams were created on **5 December 2026** for the Sea × OpenAI Regional Codex Hackathon — Malaysia. |
| Existing personal projects or pre-built code | **None.** |
| Existing OSS libraries & frameworks (`prototypes/app/package.json`) | `next` (`16.5.0`, MIT), `react` / `react-dom` (`19.3.1`, MIT), `tailwindcss` (`4.3.3`, MIT), `radix-ui` (`1.8.2`, MIT), `ai` (`7.1.1`, Apache-2.0), `@ai-sdk/react` (`4.0.196`, Apache-2.0), `@assistant-ui/react` (`0.15.38`, MIT), `@assistant-ui/react-ai-sdk` (`1.4.25`, MIT), `@modelcontextprotocol/server` & `@modelcontextprotocol/client` (`2.4.0`, MIT), `mcp-handler` (`2.5.0`, Apache-2.0), `embla-carousel-react` (`8.6.0`, MIT), `motion` (`15.0.1`, MIT), `lucide-react` (`1.87.0`, ISC), `zod` (`4.6.7`, MIT), `class-variance-authority` (`0.7.1`, Apache-2.0), `clsx` (`2.1.1`, MIT), `tailwind-merge` (`3.7.3`, MIT). |
| Existing OSS libraries (`prototypes/seller-harness/`) | Zero third-party runtime dependencies (Node.js native `fetch` / `node:http`); dev/build uses `typescript` (`~5.9.3`, Apache-2.0) and `tsx` (MIT). |
| Images & media assets | Team-created journey diagrams (`assets/seller-game-studio.webp`, `assets/shopee-buyer-journey.webp`) and live prototype screenshots (`docs/screenshots/`). |
| AI / Codex usage | Build-time development via Codex/coding agents (`AGENTS.md`, `prototypes/app/HANDOFF.md`, `prototypes/app/skills/*/SKILL.md`, MCP contracts, automated tests); runtime OpenAI API calls to `gpt-6-luna` (Decisions API) and `gpt-6.1-terra` (Responses API) in `prototypes/seller-harness/`, and `gpt-6.2-sol` in `feat/playables`. |
| Mocked or simulated services | Sample product catalogue (`prototypes/app/src/lib/mock-data.ts`), in-memory persistence (resets via `/api/demo/reset`), simulated vouchers (`simulated: true`), built-in mock chat/game fallbacks when external engines are offline; no live Shopee checkout, Coins, or payment integration. |
| Tests performed | `seller-harness`: TypeScript check + 12/12 unit tests passing (`npm run typecheck && npm test`); live OpenAI Decisions + Responses browser E2E verified with 0 console errors; `app`: replay determinism (`test-replay.mjs`), API/MCP/harness smoke scripts (`smoke-api.mjs`, `smoke-harness.mjs`, `mcp-smoke.mjs`). |

**Declaration:** Our submitted project was built during the hackathon on 5 December 2026 by TeamBridge. We used only standard open-source frameworks/libraries listed above and OpenAI APIs; all commerce checkout and voucher issuance is clearly labelled as simulated (`simulated: true`).

---

## Sources and event rules

- Malaysia official event listing and build directions: https://luma.com/rugks7th
- Sea regional hackathon announcement: https://www.sea.com/news/407

## Final pitch

Today, sellers can create listings, advertisements, and videos, but few have the resources to build interactive product experiences. Using OpenAI Codex for rapid modular engineering alongside live Decisions and Responses APIs, Playable Commerce lets any merchant turn a product listing and campaign goal into a validated, mobile-first playable shopping experience in under a minute.

**From product listings to playable experiences. From passive attention to meaningful interaction.**
