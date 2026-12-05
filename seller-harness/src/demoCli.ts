import { SellerHarness } from './harness.js'
import { loadLocalEnv } from './openai.js'

loadLocalEnv()

const studio = new SellerHarness()
const { sessionId, draft, recommendedTemplate, assistantIntro, editablePrompt } = await studio.suggest({ productId: 'bottle-001', sellerGoal: 'Show shoppers the 750ml capacity.' })
console.log('1. Product & goal', draft.productName, draft.sellerGoal)
console.log('2. Suggested prompt', assistantIntro, editablePrompt, recommendedTemplate)
const refined = await studio.refine({ sessionId, message: 'Give the fill game a calm ocean theme.' })
console.log('   Refined theme', refined.draft.gameConfig?.theme)
const reward = { type: 'voucher' as const, value: 5, quantity: 100, minScoreToWin: 80 }
console.log('3. Choose & customise', refined.draft.gameTemplate, reward)
const result = await studio.generate({ sessionId, durationSeconds: 20, difficulty: 'easy', productId: draft.productId, reward })
console.log('4. Generation checks', result.generationSteps)
if (!result.gamePackage) throw new Error(result.errors.join(' '))
const published = studio.publish({ sessionId, packageId: result.gamePackage.id })
console.log('5. Approved for feed', published.id, 'Feed size', studio.feed().length)
console.log(JSON.stringify(result.gamePackage, null, 2))
