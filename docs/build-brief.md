# Playable Commerce — Updated Build Brief

### Sea × OpenAI Regional Codex Hackathon — Malaysia

*5 December 2026 · Main team build reference*

**Turning every seller into an interactive experience creator.**

**Working project name:** Playable Commerce (confirm final name)  
**Tagline:** Turn every product into a playable experience.  
**Event:** Sea × OpenAI Regional Codex Hackathon — Malaysia, 5 December 2026  
**Primary build direction:** AI-Native Products & Operations  
**Status:** Submission draft; implementation, links, team roster and declarations must be verified at code freeze.

## 1. Submission details

| Required field | Information |
|---|---|
| Project name | Playable Commerce (working name) |
| Registered team name | TeamBridge |
| Team members | Frankie Kok, Guru Prasath, Xavier Loo, Syafiq Daniel (Ibn Ahmad ar-Raqmi) |
| Complete submission document | [Upload this document to an approved shareable location and insert URL] |
| Public GitHub repository | [Insert verified public repository URL] |
| Deployed prototype / live demo | [Insert verified URL, if available] |
| Screenshot / recording | [Insert actual screenshot or demo recording link] |
| Code assets | [Link repository, README, game templates, assets, tests and build evidence as applicable] |
| Build direction | AI-Native Products & Operations |
| OSS / personal project declarations | [Complete Section 9 after inspecting actual source and assets] |

## 2. What are we building?

An AI-powered playable shopping feed: like Reels, but each swipe reveals a short product-based mini-game. Sellers can turn product listings into branded interactive experiences instead of commissioning a separate game for each campaign. Shoppers can play, see their score, discover the product, receive an available reward, visit the storefront or swipe to the next experience.

The initial distribution is a vertical playable feed. The same game components could later be embedded into Shopee Live as host-triggered interactive moments. Live integration is not required for today's core demo.

## 3. Problem, opportunity and impact

- **Buyers:** Product browsing can feel repetitive. Generic reward games can demand time without providing useful product discovery or worthwhile offers. Buyers should be able to skip or shop directly.
- **Sellers:** Creating engaging product content and promotions can require significant preparation and specialist design/development skills. Small merchants need a lower-cost, repeatable way to create interactive product campaigns.
- **Shopee:** Many shopping journeys begin with purchase intent. A playable product feed could create additional reasons to visit, discover products and return, while connecting engagement to actual shopping.
- **Sea:** The concept explores the intersection of commerce and gaming expertise. Reusing existing gaming know-how, licensed content and distribution is a future opportunity, subject to approval and integration access.

**Hypothesis:** Short, enjoyable product-specific experiences can increase qualified discovery and purchase interest while reducing seller content creation effort. This is a hypothesis, not a demonstrated impact claim.

**Difference from generic shopping games:** The seller's product is part of the game, the seller can define the campaign, and every experience has a product/storefront destination. The distinguishing capability is scalable AI-assisted creation and testing of product experiences, not a new generic arcade game.

### Sea ecosystem and strategic opportunity

| Ecosystem | Contribution and opportunity |
|---|---|
| Shopee | Seller catalogue, product discovery, storefronts, content and Live distribution. Start with a standalone playable feed; later embed the same experiences in seller-hosted livestreams. |
| Garena | Gaming expertise and reusable mechanics; licensed assets only if authorised. |
| Monee | Potential payment infrastructure and merchant incentives; no real payment integration in today's prototype. |
| OpenAI | Product understanding, campaign decisions, Codex generation/testing and optional conversational creation. ChatGPT commerce integration is an extension, not a confirmed integration. |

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

Small sellers need affordable creative production and reach; livestream sellers need easier preparation and meaningful audience interaction; shoppers need product understanding and worthwhile, transparent offers. The strategic shift is from seeing products in listings, to watching products in live content, to experiencing products through interaction. These are working hypotheses, not validated findings. Existing platform games and seller content tools are complementary rather than replaced.

## 4. User experience and interaction

### Seller journey

![Shopee Playable Commerce seller game studio journey](../assets/seller-game-studio.webp)

1. Select or upload a product, image, product URL and relevant attributes.
2. Define promotion rules, campaign objective and optional brand style, by text or voice if implemented.
3. AI proposes a suitable reusable game template and configuration.
4. Codex generates or adapts game code and runs checks during development (or through a runtime agent only if actually implemented).
5. Seller previews and approves the experience. Add it to the playable feed.


### Mobile-first Seller Game Studio — creation experience

**Design reference:** [Snapchat — Creating an AI picture (5-screen mobile flow)](https://mobbin.com/flows/af0e48b1-9fc3-44f2-92b7-3e0b4bddb5c9?tab=screens). Use the AI-assisted creation concept, not a copy of Snapchat's interface. The individual reference screenshots have not been independently inspected.

**2. Proposed mobile seller experience**

The seller shares the product and commercial intention; AI translates that intention into a playable campaign. The seller retains creative control and approves the game before publishing.

| Step | Mobile screen | Seller interaction | Output |
|---|---|---|---|
| 1 | Product & goal | Select an existing product or upload product information; describe the campaign goal. | Product facts and campaign objective |
| 2 | Create with AI | Describe or refine the game prompt by text or optional voice; review AI's suggested mechanic. | Editable game prompt and recommended template |
| 3 | Choose & customise | Select the template, product assets, duration, target, difficulty, theme and optional reward. | Approved game configuration |
| 4 | Generating your game | Show actual progress: configure template, apply product assets and test gameplay. | Validated playable game package |
| 5 | Your game is ready | Play the preview, edit the prompt if needed, then approve and publish. | Published game in the buyer feed |

Example: select a 750ml Water Bottle (RM30 sample price), enter "Help shoppers discover its 750ml capacity", then refine the suggested prompt: "Create a 20-second timing game. Tap to stop the water at 750ml." Choose Perfect Fill, set difficulty to Easy and optionally attach a clearly labelled sample RM5 voucher. Test the resulting game on mobile before publication.

**3. What the game engine does behind the scenes**

```mermaid
flowchart TD
 S[Mobile Seller Studio: product, goal, game prompt] --> AI[AI Campaign Intelligence: Responses and Decisions]
 AI --> C[Seller confirms template and configuration]
 C --> E[Reusable Game Engine]
 subgraph GE[Game Engine modules]
 T[Cap Toss]
 F[Perfect Fill]
 M[Case Match]
 R[Shared runtime: touch, animation, timing, scoring, product assets, completion]
 T --> R
 F --> R
 M --> R
 end
 E --> T
 E --> F
 E --> M
 B[Codex: build, adapt, test] --> E
 R --> V[Validated mobile preview]
 V -->|Edit prompt| AI
 V -->|Seller approval| P[Playable shopping feed]
 P --> Q[Play, score, product reveal, eligible reward, shop]
```

The game engine handles reusable mechanics and real-time gameplay; AI selects and configures the game from product facts and seller goals. Codex creates, adapts and tests modules during development, or through an in-app agent only if that workflow is actually implemented. The seller never needs to write code. Product facts and reward rules remain authoritative; generated games cannot issue rewards or access secrets.

**Demo:** Create a game from a seller's product and goal, refine the prompt, configure the template, preview it and publish it to the buyer feed. Show actual generation and testing evidence, and distinguish simulated data and proposed integrations from working functionality.


### Buyer journey

![Shopee Playable Commerce buyer journey from discovery to purchase](../assets/shopee-buyer-journey.webp)

1. Open playable feed; the first game is immediately visible and playable.
2. Tap, drag, swipe or hold to play; swipe vertically to skip or move between games.
3. Complete the round and see a score, result or achievement.
4. Reveal the product (a mystery-box-style reveal is an optional presentation), and display the real offer or clearly labelled simulated reward, including eligibility.
5. Claim an available voucher, view the product or storefront, buy through the commerce platform, or swipe to the next game.

**Game design rules:** Three-second comprehension; ideally no text or one short cue; one-finger interaction; approximately 15–30 seconds; product is part of gameplay; accessible visual cues beyond colour alone; immediate feedback; no compulsory replay; no hidden reward requirements.

### Proposed game set
| Game | Product | Mechanic | Success |
|---|---|---|---|
| Cap Toss | Baseball cap | Tap to throw onto a matching moving character | Correct matches |
| Perfect Fill | Water bottle | Tap to stop water at the target line | Fill accuracy |
| Case Match | Phone case | Select the compatible case before the phone drops | Correct fit |

All games share the same result, reward and product-link interface. These are candidate games; update with the actual games built.

## 5. Build scope and architecture

### What we build together

```mermaid
flowchart TD
 S[Seller Studio: product catalogue and goals] --> C[Campaign intelligence: Responses and Decisions]
 V[Optional GPT-Live voice] --> C
 C --> A[Seller selects concept]
 A --> B[Codex creation agent: generate, customise, test]
 T[Reusable mini-game templates] --> B
 B --> P[Seller preview and approval]
 P --> F[Vertical playable feed]
 F --> G[Game runtime: controls, animation, scoring]
 G --> D[Decisions API: allowed contextual actions]
 D --> G
 G --> R[Result, product reveal, eligible reward]
 R --> H[Storefront or next game]
 R --> M[Campaign metrics]
```

### Agent creation and deployment

1. Seller chooses a product from the sample catalogue and describes a business goal through text or optional GPT-Live.
2. Responses API produces a structured campaign brief and several concepts; Decisions API selects or ranks allowed mechanics against product features and seller objectives.
3. Seller confirms the concept. A reusable Codex creation workflow receives product data, template files, allowed mechanics, visual requirements, reward constraints and acceptance tests.
4. Codex customises the template and tests the resulting game. If Agents API access is available, the backend starts a separate managed coding session and retrieves its output. Otherwise demonstrate the actual Codex development workflow directly, without claiming automated in-app generation.
5. Validate the generated configuration and game package. Preview it in an isolated player; seller approves before registration in the feed. Generated code must not have access to API secrets or reward issuance.
6. Shopper plays the approved experience. Local JavaScript handles real-time controls, timing and score; Decisions API selects allowed hints, challenge variants or product information at meaningful checkpoints. The backend alone validates rewards and limits.

### Laptop-first implementation

Use one shared web application with separate seller UI, server-side AI/commerce adapters, shared campaign schema and game modules. Reuse existing team code and templates; do not replace working modules. Run locally with the project's existing development commands once established. Keep API credentials server-side in local environment variables, never in GitHub or game packages. Each teammate owns a module and integrates through the common schema. Use separate feature branches and coordinate shared-file changes. No additional infrastructure is required for today's demo.

### Shared API contract (proposed)

| Endpoint | Purpose |
|---|---|
| GET /api/products | Sample product catalogue |
| POST /api/concepts | Product-grounded campaign concepts |
| POST /api/generate | Generate or customise approved game; return status and output |
| POST /api/decide | Select an allowed campaign or runtime action |
| GET /api/feed | Approved playable campaigns |
| POST /api/complete | Validate result and simulated reward eligibility |

```json
{
  "productId": "bottle-001",
  "productName": "750ml Water Bottle",
  "imageUrl": "",
  "productFeatures": ["750ml", "Leakproof"],
  "price": 30,
  "currency": "MYR",
  "storefrontUrl": "",
  "sellerGoal": "Increase product awareness",
  "gameTemplate": "perfect-fill",
  "gameConfig": {"durationSeconds": 20, "difficulty": "easy"},
  "reward": {"type": "voucher", "value": 5, "quantity": 100}
}
```

Sample data only; endpoints are proposed, not implemented. Preserve existing interfaces if the team has already established them.

### Decisions API — two roles

| Stage | Input | Allowed decision |
|---|---|---|
| Campaign creation | Product attributes, seller goal, approved template library | Select a relevant mechanic and campaign configuration |
| Runtime | Game progress, campaign goal, permitted actions | Select a hint, difficulty variant or product feature to reveal |
| Completion | Validated result and eligible offers | Select relevant product messaging or eligible offer; backend enforces budget |

Example: a seller wants to communicate 750ml capacity; select Perfect Fill. During play, an allowed hint may highlight the target line. On completion reveal the capacity and applicable offer. Do not call AI on every frame or delegate financial validation to AI.

### OpenAI references to reuse

- [Tempo](https://tempo-chess-api.openai.chatgpt.site): contextual gameplay hints and review.
- [Signal](https://signal-traffic-api.openai.chatgpt.site): decisions in a running simulation.
- [Loupe](https://loupe-design-api.openai.chatgpt.site): agentic implementation and visual testing.
- [OpenAI developer showcase](https://developers.openai.com/showcase/api): reference implementations; confirm availability and hackathon reuse eligibility before incorporating source.



**MVP:** Mobile-first scrollable feed, three short product games, a shared completion/reveal screen, product/storefront links, clearly labelled sample offers, and a seller creation flow capable of configuring or generating at least one additional product experience if feasible. One complete working loop is more important than three incomplete games.

```text
Seller product + campaign rules
            ↓
AI product understanding / template selection
            ↓
Reusable game templates + Codex generation and testing
            ↓
Preview and seller approval
            ↓
Vertical playable shopping feed
            ↓
Play → Score → Product/reward reveal → Shop or swipe
```

**Shared game contract (proposed):** product ID, title, image, variants/attributes, game template ID, game configuration, seller/storefront URL, reward rules, completion event and score. Keep reward validation separate from game code. Prevent duplicate redemption and enforce inventory/budget limits if reward issuance is implemented. Do not let AI invent product facts, prices or rewards.

### OpenAI technologies
| Capability | Role | Evidence required for submission |
|---|---|---|
| Codex | Generate application and game templates; integrate feed and result components; debug and test | Actual Codex session examples, commits, test outputs or before/after fixes |
| Responses API | High priority: structured product understanding and campaign configuration | Real request/response or observed workflow |
| Agents API | High priority if accessible: in-app orchestration of Codex game generation/testing | Actual integrated agent run; otherwise describe as future |
| GPT-Live / voice | Optional seller voice-based campaign creation | Working voice interaction |
| Decisions API | High priority: campaign template selection and contextual gameplay decisions within explicit rules | Working decision call and output |
| ChatGPT plugin/app integration | Potential conversational product-discovery entry point | Confirm access and demonstrate actual integration before claiming |

Codex is the application builder and tester, not merely a chatbot. Distinguish Codex used by the hackathon team to build the app from a Codex-powered merchant creation workflow actually exposed within the app. Do not claim the latter unless demonstrated. Other APIs are proposed, not confirmed integrations.

**Commerce integration boundary:** Real Shopee product, voucher, Coins, Live and checkout APIs are not confirmed accessible. Use sample data and visibly simulated rewards where necessary. A normal storefront link is not a native integration. Shopee Coins and cross-platform rewards are future possibilities, not promises. No live financial transactions are required for the demo.

## 6. Workstreams and acceptance checks

| Team member | Workstream | Contribution |
|---|---|---|
| Xavier | UI/UX Design | User interface design, interaction design, mobile experience and usability. |
| Frankie | Product & Experience Strategy | Product strategy, Shopee ecosystem, visual direction, buyer and seller journeys, and product experience architecture. |
| Guru | Concept & Game Engine | Original Playable Commerce concept, game engine architecture, reusable game mechanics and interactive gameplay. |
| Raqmi | AI & E-commerce | AI integration, seller creation and configuration, product and reward mapping, and e-commerce functionality. |
| Everyone | Collaboration & Delivery | Product development, integration, testing, documentation and final demonstration. |

Assign names and ownership based on the actual team agreement. Frankie owns seller product data and campaign API per the latest discussion; coordinate overall experience and architecture with the team. The game owner builds the three interchangeable templates and feed. The AI owner connects campaign intelligence and the Codex creation workflow. Integration and QA are shared across the four registered members.

### Three-hour execution

| Time | Outcome |
|---|---|
| 0–10 min | Agree shared campaign schema, ownership, existing stack and API access. |
| 10–90 min | Build seller studio/sample catalogue, AI creation path and three tiny games in parallel. |
| 90–150 min | Connect one seller-created campaign to the feed, completion, reward reveal and storefront; add remaining templates. |
| 150–180 min | Test on laptop and phone-sized viewport, record actual evidence and rehearse. |

### Essential three-minute demo

1. Explain seller creation friction (20s).
2. Select a water bottle, enter a campaign objective via text or optional voice (30s).
3. Show actual AI concept/decision and Codex generation or testing evidence (30s).
4. Swipe through games and play the customised campaign (45s).
5. Reveal product, eligible simulated voucher and storefront (30s).
6. Explain Sea ecosystem, potential impact and future Live/ChatGPT channels (25s).

A changed seller objective or product should produce a different playable configuration. Show actual in-app agent generation only if implemented; otherwise label the Codex workflow accurately. Prioritise one complete loop over additional integrations.

### Minimum demo acceptance criteria
- Open the feed on a phone-sized viewport; the first game is immediately understandable.
- Swipe to another game and back; only the active game accepts input or runs its timer.
- Complete a game; show accurate score and the associated product/offer.
- Product/storefront link opens the intended destination; skip and replay work without duplicate rewards.
- Demonstrate a new seller/product configuration without editing unrelated games. If live AI generation is implemented, show a real request and generated/tested result.
- Verify touch interaction and basic error states. Record actual pass/fail results and device/browser used.

## 7. Business value and measurement

| Stakeholder | Intended value | How to measure |
|---|---|---|
| Buyer | Enjoyable discovery, useful offers, voluntary participation | Time to understand game, product click-through, reward satisfaction, skip rate |
| Seller | Lower creation cost and more interactive marketing | Time/cost to create campaign, merchant adoption, attributable product visits and conversions |
| Shopee / Sea | Additional discovery channel and commercially meaningful engagement | Return visits, qualified discovery, purchase conversion, incremental revenue net of rewards and cost |

A reward can be funded by a merchant's approved campaign budget or a future platform loyalty programme. For example, 100 RM5 vouchers imply a maximum RM500 discount subsidy, excluding other costs. Show eligibility and availability before play. Avoid requiring purchases, repeated attempts or misleading mystery rewards. Rankings must be real or labelled as demo data. Measure commercial value and user satisfaction, not just screen time.

## 8. Build direction and judging criteria

**Primary: AI-Native Products & Operations.** The core merchant workflow becomes AI-assisted creation, adaptation and testing of interactive software, not merely AI-generated advertising copy. AI enables product-specific experiences at scale.

**Secondary, only if demonstrated:** Autonomous & Adaptive AI — a runtime agent reliably selects, generates or validates product experiences under explicit constraints.

| Judging criterion | What to show judges |
|---|---|
| Problem & Solution Fit | Explain seller content-production friction and the shopper discovery problem. Show how the product-based game directly addresses both. |
| Build Quality | Live mobile feed, responsive gameplay, working completion and commerce flow, repeatable new-product configuration, actual tests. |
| Insight & Originality | Seller-generated, product-specific games delivered in a swipeable commerce feed; not generic platform games or static ads. |
| Real-World Value | Show seller creation time and meaningful product discovery. Present measured results if available; distinguish targets from evidence. |
| Build Direction Alignment | Demonstrate AI-native creation workflow and how it changes seller operations. |
| Use of Codex | Show actual generation, reusable architecture, debugging, integration and testing. Provide concrete evidence rather than listing tools. |

## 9. Declarations and provenance — complete at code freeze

The official Malaysia event rules require all building to take place during the event and prohibit submission of pre-built code or existing projects. Disclose any permitted third-party dependencies, assets and earlier work accurately; disclosure does not automatically make pre-built project code eligible. Confirm uncertain cases with organisers.

| Declaration | Actual details to complete |
|---|---|
| Existing OSS libraries/frameworks | [Name, version, source URL, licence, purpose] |
| Existing personal projects or code | [None if verified; otherwise name, origin, exact reused portion, organiser eligibility confirmation] |
| Third-party product images, art, sounds and other assets | [Source, licence or permission; note any generated assets] |
| Built exclusively during hackathon | [List actual files/features created on 5 December 2026] |
| AI/Codex usage | [Actual tasks performed, evidence links] |
| Mocked or simulated services | [List actual simulated products, vouchers, Coins, rankings, live/checkout or other data] |
| Tests performed | [Actual results and remaining known issues] |

**Final declaration template:** Our submitted project was built during the hackathon on 5 December 2026. [List actual original components.] We used [list permitted OSS dependencies and licences] and [list existing assets or prior code, if any, with provenance and eligibility]. [List mocked services and data.] Our Codex contributions include [actual evidence].

Do not sign this statement until verified against the repository and team contributions.

## 10. Final submission checklist

- [ ] Confirm project name, registered team name and all member names.
- [ ] Confirm final implemented scope and update write-up (maximum 1,500 characters).
- [ ] Verify public repository visibility and URL; publish only with team authorization.
- [ ] README: problem, solution, setup, configuration, architecture, actual Codex usage, tests and declarations.
- [ ] Check code and assets for secrets, credentials, private data, third-party licences and eligibility.
- [ ] Record actual screenshot or demo; verify deployed URL if provided.
- [ ] Complete declarations with OSS/personal work and hackathon-only build details.
- [ ] Put this submission document in an approved shareable location and verify access from a non-owner account.
- [ ] Insert the document URL and repository/demo links into the submission form before code freeze.

## Sources and event rules

- Malaysia official event listing and build directions: https://luma.com/rugks7th
- Sea regional hackathon announcement: https://www.sea.com/news/407
- Judging criteria and submission fields: provided event submission requirements.

## Final pitch

Today, sellers can create listings, advertisements and videos, but many lack resources to create interactive experiences. Using OpenAI Codex, agentic creation and contextual decisions, sellers can turn product and business objectives into playable shopping experiences. Sea can connect Garena's entertainment expertise, Shopee's commerce ecosystem and Monee's financial infrastructure to make product discovery more participatory.

**From product listings to playable experiences. From passive attention to meaningful interaction.**
