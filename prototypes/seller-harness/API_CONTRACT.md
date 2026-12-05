# Mobile Seller Game Studio API

From `prototypes/seller-harness/`, run `npm ci` and `MOCK_OPENAI=true npm start`. The default base URL is `http://localhost:3001`. Send JSON with `Content-Type: application/json`. The server supports CORS.

Import the frontend contracts with `import type` from `src/types.ts`. The examples below follow one mock session. Keep the returned session ID across screens and use the most recent validated package ID for approval. IDs and timestamps vary per run. Restarting the server clears sessions and the feed.

## 1. Product & Goal

Render each `ShopProduct` using `imageUrl`, `productName`, `priceFormatted`, and `shopBadge`. Bind the product picker to `productId`. Bind the goal counter to `sellerGoal.length` and use `maxLength={200}`. The API rejects whitespace-only goals and counts UTF-16 units, matching the browser text input.

### `GET /api/products`

Send an empty request body.

<details>
<summary>HTTP 200 response JSON</summary>

```json
[
  {
    "productId": "bottle-001",
    "productName": "750ml Water Bottle",
    "price": 30,
    "priceFormatted": "RM30.00",
    "shopBadge": "In my shop",
    "currency": "MYR",
    "productFeatures": ["750ml capacity","Reusable bottle"],
    "imageUrl": "https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=600",
    "storefrontUrl": "https://example.com/products/bottle-001"
  },
  {
    "productId": "cap-001",
    "productName": "Classic Baseball Cap",
    "price": 45,
    "priceFormatted": "RM45.00",
    "shopBadge": "In my shop",
    "currency": "MYR",
    "productFeatures": ["Adjustable strap","Curved brim"],
    "imageUrl": "https://images.unsplash.com/photo-1588850561407-ed78c282e89b?w=600",
    "storefrontUrl": "https://example.com/products/cap-001"
  },
  {
    "productId": "case-001",
    "productName": "Shockproof Phone Case",
    "price": 35,
    "priceFormatted": "RM35.00",
    "shopBadge": "In my shop",
    "currency": "MYR",
    "productFeatures": ["Shockproof corners","Fitted phone case"],
    "imageUrl": "https://images.unsplash.com/photo-1601593346740-925612772716?w=600",
    "storefrontUrl": "https://example.com/products/case-001"
  }
]
```

</details>

### `POST /api/seller/suggest`

```json
{"productId":"bottle-001","sellerGoal":""}
```

<details>
<summary>HTTP 400 response JSON</summary>

```json
{"error":"Expected sellerGoal to be a nonempty string."}
```

</details>

### Optional `sellerProfile`

`POST /api/seller/discover` and `POST /api/seller/suggest` accept an optional `sellerProfile` (`SellerProfile` in `src/types.ts`, mirroring the app's `seller-context.ts`). Every field is optional. Unknown or mistyped fields are dropped and a non-object profile is ignored; neither causes a 400. The profile is kept on the session for later `refine` and `generate` calls. A later `suggest` on the same session without a profile keeps the stored one.

```json
{"product":{"productId":"bottle-001","...":"..."},"sellerGoal":"Push the 750ml bottle","sellerProfile":{"shopId":"shop-demo","shopName":"HydroMei Official Store","ownerName":"Mei","audience":"students and office workers","pastCampaigns":[],"voucherNorms":{"typicalValue":5,"maxValue":15,"typicalQuantity":100,"monthlyBudget":1500,"currency":"MYR"}}}
```

- `ownerName` (else `shopName`) personalises the discover `greeting` (`Hi <ownerName>!`); `assistantIntro` becomes `Here is a game idea for <shopName>:` (defaults: no prefix, `Here is a game idea for you:`). Live mode also passes `shopName`, `audience` and `pastCampaigns` to the OpenAI prompts as tone and audience context.
- `voucherNorms` sets the default draft reward on a new suggestion: a voucher of `min(typicalValue, maxValue)` with `quantity: typicalQuantity` and `minScoreToWin: 80`. Without usable norms, or when `voucherNorms.currency` differs from the product currency, the default stays `{"type":"none"}`. Seller-sent `reward` overrides are not capped by the norms.
- Product facts still come only from `product` / `productId`; the profile is never used as product data.

## 2. Create with AI

Submit `SuggestRequest` on Continue. Both AI actions return `StudioSuggestion`. Render the bubble from `assistantIntro` and `editablePrompt` and bind the card to `recommendedTemplate`. When the card is null, render `clarifyingQuestion`. If `requiresManualTemplatePick` is true, ask the seller to choose a supported template. Pass the choice as `overrides.gameTemplate`. A blocked policy decision requires a revised prompt.

### `POST /api/seller/suggest`

```json
{"productId":"bottle-001","sellerGoal":"Show shoppers the bottle capacity."}
```

<details>
<summary>HTTP 200 response JSON</summary>

```json
{
  "sessionId": "d2fe5b76-7aee-402a-ab35-338544fce83f",
  "decisionTrace": {
    "answers": [
      {"type":"predicate","name":"policy_safe","probability":1},
      {"type":"predicate","name":"fits_template","probability":1},
      {"type":"predicate","name":"needs_clarification","probability":0},
      {"type":"choice","name":"game_template","choice":"perfect-fill","confidence":1},
      {"type":"choice","name":"difficulty","choice":"easy","confidence":1},
      {"type":"choice","name":"duration_seconds","choice":"20","confidence":1}
    ],
    "gameTemplate": "perfect-fill",
    "difficulty": "easy",
    "durationSeconds": 20,
    "policySafe": true,
    "fitsTemplate": true,
    "needsClarification": false,
    "requiresManualTemplatePick": false
  },
  "requiresManualTemplatePick": false,
  "gameTemplate": "perfect-fill",
  "recommendedTemplate": {
    "id": "perfect-fill",
    "title": "Perfect Fill",
    "description": "A simple timing challenge to showcase capacity.",
    "previewBadge": "750ml"
  },
  "assistantIntro": "Here is a game idea for you:",
  "editablePrompt": "Create a 20-second timing game. Tap to stop the water at 750ml.",
  "draft": {
    "productId": "bottle-001",
    "productName": "750ml Water Bottle",
    "imageUrl": "https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=600",
    "price": 30,
    "currency": "MYR",
    "productFeatures": ["750ml capacity","Reusable bottle"],
    "storefrontUrl": "https://example.com/products/bottle-001",
    "id": "8cd16371-7588-4228-9d86-961e60849806",
    "createdAt": "2026-12-05T05:08:44.195Z",
    "status": "draft",
    "sellerGoal": "Show shoppers the bottle capacity.",
    "editablePrompt": "Create a 20-second timing game. Tap to stop the water at 750ml.",
    "gameTemplate": "perfect-fill",
    "reward": {
      "type": "none",
      "displayLabel": "No reward",
      "value": 0,
      "quantity": 0,
      "maxSubsidy": 0,
      "minScoreToWin": 0,
      "isSimulated": true
    },
    "decisionTrace": {
      "answers": [
        {"type":"predicate","name":"policy_safe","probability":1},
        {"type":"predicate","name":"fits_template","probability":1},
        {"type":"predicate","name":"needs_clarification","probability":0},
        {"type":"choice","name":"game_template","choice":"perfect-fill","confidence":1},
        {"type":"choice","name":"difficulty","choice":"easy","confidence":1},
        {"type":"choice","name":"duration_seconds","choice":"20","confidence":1}
      ],
      "gameTemplate": "perfect-fill",
      "difficulty": "easy",
      "durationSeconds": 20,
      "policySafe": true,
      "fitsTemplate": true,
      "needsClarification": false,
      "requiresManualTemplatePick": false
    },
    "approvedBySeller": false,
    "generationSteps": [],
    "rationale": "The perfect-fill interaction draws attention to 750ml capacity.",
    "acceptanceChecks": [
      "Show the cue before the first tap.",
      "Tap to stop the water at 750ml.",
      "Emit one completion with a score from 0 to 100."
    ],
    "gameConfig": {
      "durationLabel": "20 seconds",
      "durationSeconds": 20,
      "difficulty": "easy",
      "productHighlight": "750ml capacity",
      "cueText": "Tap to stop!",
      "theme": {"accentColor":"#247BA0","mood":"playful"},
      "templateParams": {"targetValue":750,"targetUnit":"ml","tolerancePct":5,"targetLabel":"750ml"}
    }
  }
}
```

</details>

Send the contents of “Modify or add details…” as `message`. For example, the seller can say “Switch to Cap Toss” or request a target, duration, or difficulty.

### `POST /api/seller/refine`

```json
{
  "sessionId": "d2fe5b76-7aee-402a-ab35-338544fce83f",
  "message": "Aim for 500ml and make it medium difficulty."
}
```

<details>
<summary>HTTP 200 response JSON</summary>

```json
{
  "sessionId": "d2fe5b76-7aee-402a-ab35-338544fce83f",
  "decisionTrace": {
    "answers": [
      {"type":"predicate","name":"policy_safe","probability":1},
      {"type":"predicate","name":"fits_template","probability":1},
      {"type":"predicate","name":"needs_clarification","probability":0},
      {"type":"choice","name":"game_template","choice":"perfect-fill","confidence":1},
      {"type":"choice","name":"difficulty","choice":"medium","confidence":1},
      {"type":"choice","name":"duration_seconds","choice":"20","confidence":1}
    ],
    "gameTemplate": "perfect-fill",
    "difficulty": "medium",
    "durationSeconds": 20,
    "policySafe": true,
    "fitsTemplate": true,
    "needsClarification": false,
    "requiresManualTemplatePick": false
  },
  "requiresManualTemplatePick": false,
  "gameTemplate": "perfect-fill",
  "recommendedTemplate": {
    "id": "perfect-fill",
    "title": "Perfect Fill",
    "description": "A simple timing challenge to showcase capacity.",
    "previewBadge": "500ml"
  },
  "assistantIntro": "Here is a game idea for you:",
  "editablePrompt": "Create a 20-second timing game. Tap to stop the water at 500ml.",
  "draft": {
    "productId": "bottle-001",
    "productName": "750ml Water Bottle",
    "imageUrl": "https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=600",
    "price": 30,
    "currency": "MYR",
    "productFeatures": ["750ml capacity","Reusable bottle"],
    "storefrontUrl": "https://example.com/products/bottle-001",
    "id": "1163c3ab-e475-4984-a082-4487b5fbc95a",
    "createdAt": "2026-12-05T05:08:44.197Z",
    "status": "draft",
    "sellerGoal": "Show shoppers the bottle capacity.",
    "editablePrompt": "Create a 20-second timing game. Tap to stop the water at 500ml.",
    "gameTemplate": "perfect-fill",
    "reward": {
      "type": "none",
      "displayLabel": "No reward",
      "value": 0,
      "quantity": 0,
      "maxSubsidy": 0,
      "minScoreToWin": 0,
      "isSimulated": true
    },
    "decisionTrace": {
      "answers": [
        {"type":"predicate","name":"policy_safe","probability":1},
        {"type":"predicate","name":"fits_template","probability":1},
        {"type":"predicate","name":"needs_clarification","probability":0},
        {"type":"choice","name":"game_template","choice":"perfect-fill","confidence":1},
        {"type":"choice","name":"difficulty","choice":"medium","confidence":1},
        {"type":"choice","name":"duration_seconds","choice":"20","confidence":1}
      ],
      "gameTemplate": "perfect-fill",
      "difficulty": "medium",
      "durationSeconds": 20,
      "policySafe": true,
      "fitsTemplate": true,
      "needsClarification": false,
      "requiresManualTemplatePick": false
    },
    "approvedBySeller": false,
    "generationSteps": [],
    "rationale": "The perfect-fill interaction draws attention to 750ml capacity.",
    "acceptanceChecks": [
      "Show the cue before the first tap.",
      "Tap to stop the water at 500ml.",
      "Emit one completion with a score from 0 to 100."
    ],
    "gameConfig": {
      "durationLabel": "20 seconds",
      "durationSeconds": 20,
      "difficulty": "medium",
      "productHighlight": "750ml capacity",
      "cueText": "Tap to stop!",
      "theme": {"accentColor":"#247BA0","mood":"playful"},
      "templateParams": {"targetValue":500,"targetUnit":"ml","tolerancePct":5,"targetLabel":"500ml"}
    }
  }
}
```

</details>

## 3. Choose & Customise

Initialize the duration and difficulty controls from `draft.gameConfig`, the product selector from `draft.productId`, and the reward control from `draft.reward`. The selected labels are `gameConfig.durationLabel` and `reward.displayLabel`. Submit the four controls as the top-level fields of `GenerateRequest`.

Duration accepts 15, 20, or 30. Difficulty accepts `easy`, `medium`, or `hard`. Changing product ID reloads listing facts and evaluates a template for the new product. Omitting the reward retains the session reward. Send `{"type":"none"}` to clear it. The server calculates the voucher budget.

## 4. Generating your game

The Screen 3 submission returns a single `GenerationResult` after the checks finish. While waiting, show the generating screen. Render the returned rows in order using `step.id` as the key and `title`, `subtitle`, `status`, and `detail` for display. Open the preview when `valid` is true.

### `POST /api/seller/generate`

```json
{
  "sessionId": "d2fe5b76-7aee-402a-ab35-338544fce83f",
  "durationSeconds": 20,
  "difficulty": "medium",
  "productId": "bottle-001",
  "reward": {"type":"voucher","value":5,"quantity":100,"minScoreToWin":80}
}
```

<details>
<summary>HTTP 200 response JSON</summary>

```json
{
  "valid": true,
  "errors": [],
  "generationSteps": [
    {
      "id": "configure_template",
      "title": "Configure template",
      "subtitle": "Set duration, difficulty and rules",
      "status": "passed",
      "detail": "Configured single-tap controls."
    },
    {
      "id": "apply_product_assets",
      "title": "Apply product assets",
      "subtitle": "Use your product image and branding",
      "status": "passed",
      "detail": "Applied seller listing and calculated reward budget."
    },
    {
      "id": "test_gameplay",
      "title": "Test gameplay",
      "subtitle": "Ensure it is fun and ready to publish",
      "status": "passed",
      "detail": "Simulated a perfect score, a miss and a repeated completion. Reward eligibility and duplicate guard passed."
    }
  ],
  "gamePackage": {
    "productId": "bottle-001",
    "productName": "750ml Water Bottle",
    "imageUrl": "https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=600",
    "price": 30,
    "currency": "MYR",
    "productFeatures": ["750ml capacity","Reusable bottle"],
    "storefrontUrl": "https://example.com/products/bottle-001",
    "id": "a8879df2-5ec4-408b-9b2c-050024311c47",
    "createdAt": "2026-12-05T05:08:44.197Z",
    "status": "validated",
    "sellerGoal": "Show shoppers the bottle capacity.",
    "editablePrompt": "Create a 20-second timing game. Tap to stop the water at 500ml.",
    "gameTemplate": "perfect-fill",
    "reward": {
      "type": "voucher",
      "displayLabel": "RM5 off voucher",
      "value": 5,
      "quantity": 100,
      "minScoreToWin": 80,
      "maxSubsidy": 500,
      "isSimulated": true
    },
    "decisionTrace": {
      "answers": [
        {"type":"predicate","name":"policy_safe","probability":1},
        {"type":"predicate","name":"fits_template","probability":1},
        {"type":"predicate","name":"needs_clarification","probability":0},
        {"type":"choice","name":"game_template","choice":"perfect-fill","confidence":1},
        {"type":"choice","name":"difficulty","choice":"medium","confidence":1},
        {"type":"choice","name":"duration_seconds","choice":"20","confidence":1}
      ],
      "gameTemplate": "perfect-fill",
      "difficulty": "medium",
      "durationSeconds": 20,
      "policySafe": true,
      "fitsTemplate": true,
      "needsClarification": false,
      "requiresManualTemplatePick": false
    },
    "approvedBySeller": false,
    "generationSteps": [
      {
        "id": "configure_template",
        "title": "Configure template",
        "subtitle": "Set duration, difficulty and rules",
        "status": "passed",
        "detail": "Configured single-tap controls."
      },
      {
        "id": "apply_product_assets",
        "title": "Apply product assets",
        "subtitle": "Use your product image and branding",
        "status": "passed",
        "detail": "Applied seller listing and calculated reward budget."
      },
      {
        "id": "test_gameplay",
        "title": "Test gameplay",
        "subtitle": "Ensure it is fun and ready to publish",
        "status": "passed",
        "detail": "Simulated a perfect score, a miss and a repeated completion. Reward eligibility and duplicate guard passed."
      }
    ],
    "rationale": "The perfect-fill interaction draws attention to 750ml capacity.",
    "acceptanceChecks": [
      "Show the cue before the first tap.",
      "Tap to stop the water at 500ml.",
      "Emit one completion with a score from 0 to 100."
    ],
    "gameConfig": {
      "durationLabel": "20 seconds",
      "durationSeconds": 20,
      "difficulty": "medium",
      "productHighlight": "750ml capacity",
      "cueText": "Tap to stop!",
      "theme": {"accentColor":"#247BA0","mood":"playful"},
      "templateParams": {"targetValue":500,"targetUnit":"ml","tolerancePct":5,"targetLabel":"500ml"}
    }
  }
}
```

</details>

## 5. Your game is ready!

Use `gamePackage.imageUrl`, `gameConfig.durationSeconds`, `gameConfig.cueText`, `gameConfig.templateParams.targetLabel`, and `reward.displayLabel` to render the preview. “Publish to playable feed” takes the validated package ID and returns the published `GamePackage`. Repeating approval of that package keeps a single feed entry.

### `POST /api/seller/publish`

```json
{
  "sessionId": "d2fe5b76-7aee-402a-ab35-338544fce83f",
  "packageId": "a8879df2-5ec4-408b-9b2c-050024311c47"
}
```

<details>
<summary>HTTP 200 response JSON</summary>

```json
{
  "productId": "bottle-001",
  "productName": "750ml Water Bottle",
  "imageUrl": "https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=600",
  "price": 30,
  "currency": "MYR",
  "productFeatures": ["750ml capacity","Reusable bottle"],
  "storefrontUrl": "https://example.com/products/bottle-001",
  "id": "a8879df2-5ec4-408b-9b2c-050024311c47",
  "createdAt": "2026-12-05T05:08:44.197Z",
  "status": "published",
  "sellerGoal": "Show shoppers the bottle capacity.",
  "editablePrompt": "Create a 20-second timing game. Tap to stop the water at 500ml.",
  "gameTemplate": "perfect-fill",
  "reward": {
    "type": "voucher",
    "displayLabel": "RM5 off voucher",
    "value": 5,
    "quantity": 100,
    "minScoreToWin": 80,
    "maxSubsidy": 500,
    "isSimulated": true
  },
  "decisionTrace": {
    "answers": [
      {"type":"predicate","name":"policy_safe","probability":1},
      {"type":"predicate","name":"fits_template","probability":1},
      {"type":"predicate","name":"needs_clarification","probability":0},
      {"type":"choice","name":"game_template","choice":"perfect-fill","confidence":1},
      {"type":"choice","name":"difficulty","choice":"medium","confidence":1},
      {"type":"choice","name":"duration_seconds","choice":"20","confidence":1}
    ],
    "gameTemplate": "perfect-fill",
    "difficulty": "medium",
    "durationSeconds": 20,
    "policySafe": true,
    "fitsTemplate": true,
    "needsClarification": false,
    "requiresManualTemplatePick": false
  },
  "approvedBySeller": true,
  "generationSteps": [
    {
      "id": "configure_template",
      "title": "Configure template",
      "subtitle": "Set duration, difficulty and rules",
      "status": "passed",
      "detail": "Configured single-tap controls."
    },
    {
      "id": "apply_product_assets",
      "title": "Apply product assets",
      "subtitle": "Use your product image and branding",
      "status": "passed",
      "detail": "Applied seller listing and calculated reward budget."
    },
    {
      "id": "test_gameplay",
      "title": "Test gameplay",
      "subtitle": "Ensure it is fun and ready to publish",
      "status": "passed",
      "detail": "Simulated a perfect score, a miss and a repeated completion. Reward eligibility and duplicate guard passed."
    }
  ],
  "rationale": "The perfect-fill interaction draws attention to 750ml capacity.",
  "acceptanceChecks": [
    "Show the cue before the first tap.",
    "Tap to stop the water at 500ml.",
    "Emit one completion with a score from 0 to 100."
  ],
  "gameConfig": {
    "durationLabel": "20 seconds",
    "durationSeconds": 20,
    "difficulty": "medium",
    "productHighlight": "750ml capacity",
    "cueText": "Tap to stop!",
    "theme": {"accentColor":"#247BA0","mood":"playful"},
    "templateParams": {"targetValue":500,"targetUnit":"ml","tolerancePct":5,"targetLabel":"500ml"}
  }
}
```

</details>

“Edit prompt” uses the same session and returns the Screen 2 payload. Use `editedPrompt` for replacement text or `message` for an instruction. Generate again before approving the revision. An already published preview stays in the feed.

### `POST /api/seller/refine`

```json
{
  "sessionId": "d2fe5b76-7aee-402a-ab35-338544fce83f",
  "editedPrompt": "Tap to stop the water at 500ml."
}
```

<details>
<summary>HTTP 200 response JSON</summary>

```json
{
  "sessionId": "d2fe5b76-7aee-402a-ab35-338544fce83f",
  "decisionTrace": {
    "answers": [
      {"type":"predicate","name":"policy_safe","probability":1},
      {"type":"predicate","name":"fits_template","probability":1},
      {"type":"predicate","name":"needs_clarification","probability":0},
      {"type":"choice","name":"game_template","choice":"perfect-fill","confidence":1},
      {"type":"choice","name":"difficulty","choice":"medium","confidence":1},
      {"type":"choice","name":"duration_seconds","choice":"20","confidence":1}
    ],
    "gameTemplate": "perfect-fill",
    "difficulty": "medium",
    "durationSeconds": 20,
    "policySafe": true,
    "fitsTemplate": true,
    "needsClarification": false,
    "requiresManualTemplatePick": false
  },
  "requiresManualTemplatePick": false,
  "gameTemplate": "perfect-fill",
  "recommendedTemplate": {
    "id": "perfect-fill",
    "title": "Perfect Fill",
    "description": "A simple timing challenge to showcase capacity.",
    "previewBadge": "500ml"
  },
  "assistantIntro": "Here is a game idea for you:",
  "editablePrompt": "Tap to stop the water at 500ml.",
  "draft": {
    "productId": "bottle-001",
    "productName": "750ml Water Bottle",
    "imageUrl": "https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=600",
    "price": 30,
    "currency": "MYR",
    "productFeatures": ["750ml capacity","Reusable bottle"],
    "storefrontUrl": "https://example.com/products/bottle-001",
    "id": "05f706e0-37f4-43d8-8d04-dc9cea13e52c",
    "createdAt": "2026-12-05T05:08:44.200Z",
    "status": "draft",
    "sellerGoal": "Show shoppers the bottle capacity.",
    "editablePrompt": "Tap to stop the water at 500ml.",
    "gameTemplate": "perfect-fill",
    "reward": {
      "type": "voucher",
      "displayLabel": "RM5 off voucher",
      "value": 5,
      "quantity": 100,
      "minScoreToWin": 80,
      "maxSubsidy": 500,
      "isSimulated": true
    },
    "decisionTrace": {
      "answers": [
        {"type":"predicate","name":"policy_safe","probability":1},
        {"type":"predicate","name":"fits_template","probability":1},
        {"type":"predicate","name":"needs_clarification","probability":0},
        {"type":"choice","name":"game_template","choice":"perfect-fill","confidence":1},
        {"type":"choice","name":"difficulty","choice":"medium","confidence":1},
        {"type":"choice","name":"duration_seconds","choice":"20","confidence":1}
      ],
      "gameTemplate": "perfect-fill",
      "difficulty": "medium",
      "durationSeconds": 20,
      "policySafe": true,
      "fitsTemplate": true,
      "needsClarification": false,
      "requiresManualTemplatePick": false
    },
    "approvedBySeller": false,
    "generationSteps": [],
    "rationale": "The perfect-fill interaction draws attention to 750ml capacity.",
    "acceptanceChecks": [
      "Show the cue before the first tap.",
      "Tap to stop the water at 500ml.",
      "Emit one completion with a score from 0 to 100."
    ],
    "gameConfig": {
      "durationLabel": "20 seconds",
      "durationSeconds": 20,
      "difficulty": "medium",
      "productHighlight": "750ml capacity",
      "cueText": "Tap to stop!",
      "theme": {"accentColor":"#247BA0","mood":"playful"},
      "templateParams": {"targetValue":500,"targetUnit":"ml","tolerancePct":5,"targetLabel":"500ml"}
    }
  }
}
```

</details>

## Failed checks and requests

A completed generation can return HTTP 200 with `valid: false`, diagnostic rows, and a null package. Keep the seller on the customisation flow and show the errors.

### `POST /api/seller/generate`

```json
{
  "sessionId": "d2fe5b76-7aee-402a-ab35-338544fce83f",
  "reward": {"type":"voucher","value":0,"quantity":100,"minScoreToWin":80}
}
```

<details>
<summary>HTTP 200 response JSON</summary>

```json
{
  "valid": false,
  "errors": ["Invalid simulated reward value, quantity or score threshold."],
  "generationSteps": [
    {
      "id": "configure_template",
      "title": "Configure template",
      "subtitle": "Set duration, difficulty and rules",
      "status": "passed",
      "detail": "Configured single-tap controls."
    },
    {
      "id": "apply_product_assets",
      "title": "Apply product assets",
      "subtitle": "Use your product image and branding",
      "status": "failed",
      "detail": "Invalid simulated reward value, quantity or score threshold."
    },
    {
      "id": "test_gameplay",
      "title": "Test gameplay",
      "subtitle": "Ensure it is fun and ready to publish",
      "status": "failed",
      "detail": "Blocked by failed configuration or asset checks."
    }
  ],
  "gamePackage": null
}
```

</details>

Other endpoints return `{"error":"…"}` for request errors. HTTP 400 covers malformed JSON, invalid goals, and unknown products. HTTP 404 covers an unknown session. HTTP 409 covers stale approval or a concurrent edit. HTTP 502 or 503 indicates an upstream AI or configuration problem.

## Feed

Fetch published packages as `GamePackage[]`.

### `GET /api/feed`

Send an empty request body.

<details>
<summary>HTTP 200 response JSON</summary>

```json
[
  {
    "productId": "bottle-001",
    "productName": "750ml Water Bottle",
    "imageUrl": "https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=600",
    "price": 30,
    "currency": "MYR",
    "productFeatures": ["750ml capacity","Reusable bottle"],
    "storefrontUrl": "https://example.com/products/bottle-001",
    "id": "a8879df2-5ec4-408b-9b2c-050024311c47",
    "createdAt": "2026-12-05T05:08:44.197Z",
    "status": "published",
    "sellerGoal": "Show shoppers the bottle capacity.",
    "editablePrompt": "Create a 20-second timing game. Tap to stop the water at 500ml.",
    "gameTemplate": "perfect-fill",
    "reward": {
      "type": "voucher",
      "displayLabel": "RM5 off voucher",
      "value": 5,
      "quantity": 100,
      "minScoreToWin": 80,
      "maxSubsidy": 500,
      "isSimulated": true
    },
    "decisionTrace": {
      "answers": [
        {"type":"predicate","name":"policy_safe","probability":1},
        {"type":"predicate","name":"fits_template","probability":1},
        {"type":"predicate","name":"needs_clarification","probability":0},
        {"type":"choice","name":"game_template","choice":"perfect-fill","confidence":1},
        {"type":"choice","name":"difficulty","choice":"medium","confidence":1},
        {"type":"choice","name":"duration_seconds","choice":"20","confidence":1}
      ],
      "gameTemplate": "perfect-fill",
      "difficulty": "medium",
      "durationSeconds": 20,
      "policySafe": true,
      "fitsTemplate": true,
      "needsClarification": false,
      "requiresManualTemplatePick": false
    },
    "approvedBySeller": true,
    "generationSteps": [
      {
        "id": "configure_template",
        "title": "Configure template",
        "subtitle": "Set duration, difficulty and rules",
        "status": "passed",
        "detail": "Configured single-tap controls."
      },
      {
        "id": "apply_product_assets",
        "title": "Apply product assets",
        "subtitle": "Use your product image and branding",
        "status": "passed",
        "detail": "Applied seller listing and calculated reward budget."
      },
      {
        "id": "test_gameplay",
        "title": "Test gameplay",
        "subtitle": "Ensure it is fun and ready to publish",
        "status": "passed",
        "detail": "Simulated a perfect score, a miss and a repeated completion. Reward eligibility and duplicate guard passed."
      }
    ],
    "rationale": "The perfect-fill interaction draws attention to 750ml capacity.",
    "acceptanceChecks": [
      "Show the cue before the first tap.",
      "Tap to stop the water at 500ml.",
      "Emit one completion with a score from 0 to 100."
    ],
    "gameConfig": {
      "durationLabel": "20 seconds",
      "durationSeconds": 20,
      "difficulty": "medium",
      "productHighlight": "750ml capacity",
      "cueText": "Tap to stop!",
      "theme": {"accentColor":"#247BA0","mood":"playful"},
      "templateParams": {"targetValue":500,"targetUnit":"ml","tolerancePct":5,"targetLabel":"500ml"}
    }
  }
]
```

</details>
