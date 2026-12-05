# Playable Commerce web (UI mocks)

Next.js (App Router) + Tailwind v4 + shadcn/ui (new-york, Radix). Sample data only.

```bash
npm install
npm run dev   # http://localhost:3000
```

| Route | Screen |
|---|---|
| `/` | Index linking both mocks |
| `/seller` | Mobile Seller Game Studio: product & goal, create with AI, choose & customise, generating, ready/publish |
| `/buyer` | Vertical playable feed: swipe between games, play, result sheet with product reveal and sample voucher |

- Mock data: `src/lib/mock-data.ts` (follows the campaign schema in the root README).
- Game stand-ins: `src/components/game-visual.tsx`. Perfect Fill on `/buyer` is lightly playable; Cap Toss and Case Match are simulated. Swap in the real game engine modules here.
- Add more shadcn components with `npx shadcn@latest add <name>` (`components.json` is configured).
- No real AI calls, vouchers or commerce integrations. Everything labelled sample/simulated is fake.
