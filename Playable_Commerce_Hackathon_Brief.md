# Playable Commerce — Hackathon Project & Submission Brief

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
| OSS / personal project declarations | [Complete Section 10 after inspecting actual source and assets] |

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

## 4. User experience and interaction

### Seller journey
1. Select or upload a product, image, product URL and relevant attributes.
2. Define promotion rules, campaign objective and optional brand style, by text or voice if implemented.
3. AI proposes a suitable reusable game template and configuration.
4. Codex generates or adapts game code and runs checks during development (or through a runtime agent only if actually implemented).
5. Seller previews and approves the experience. Add it to the playable feed.

### Shopper journey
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
| Responses API | Optional structured product understanding and campaign configuration | Real request/response or observed workflow |
| Agents API | Optional runtime orchestration of game generation/testing | Actual integrated agent run; otherwise describe as future |
| GPT-Live / voice | Optional seller voice-based campaign creation | Working voice interaction |
| Decisions API | Optional context-based template or interaction selection within explicit rules | Working decision call and output |
| ChatGPT plugin/app integration | Potential conversational product-discovery entry point | Confirm access and demonstrate actual integration before claiming |

Codex is the application builder and tester, not merely a chatbot. Distinguish Codex used by the hackathon team to build the app from a Codex-powered merchant creation workflow actually exposed within the app. Do not claim the latter unless demonstrated. Other APIs are proposed, not confirmed integrations.

**Commerce integration boundary:** Real Shopee product, voucher, Coins, Live and checkout APIs are not confirmed accessible. Use sample data and visibly simulated rewards where necessary. A normal storefront link is not a native integration. Shopee Coins and cross-platform rewards are future possibilities, not promises. No live financial transactions are required for the demo.

## 6. Workstreams and acceptance checks

| Workstream | Proposed owner | Deliverable |
|---|---|---|
| Product and experience | Frankie | Three product/game concepts, feed interaction, shared results and demo narrative |
| Game engine | [Confirm member] | Three interchangeable games, game completion events, reset and mobile input |
| AI and commerce | [Confirm member] | Seller creation/configuration, product/reward mapping, AI integration evidence |
| Integration / QA | Shared | End-to-end demo, actual tests, README, submission URLs and declarations |

Assign names and ownership based on the actual team agreement.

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

## 10. Declarations and provenance — complete at code freeze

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

## 11. Final submission checklist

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
