export const templates = ['perfect-fill', 'cap-toss', 'case-match'] as const
export type GameTemplate = typeof templates[number]
export type StudioDuration = 15 | 20 | 30
export function isStudioDuration(value: unknown): value is StudioDuration {
  return value === 15 || value === 20 || value === 30
}
export type Difficulty = 'easy' | 'medium' | 'hard'
export interface ProductItem {
  productId: string
  productName: string
  imageUrl: string
  productFeatures: string[]
  price: number
  currency: string
  storefrontUrl: string
}
export interface ShopProduct extends ProductItem {
  priceFormatted: string
  shopBadge: 'In my shop'
}
export interface RecommendedTemplate {
  id: GameTemplate
  title: 'Perfect Fill' | 'Cap Toss' | 'Case Match'
  description: string
  previewBadge: string
}
export interface RewardRule {
  type: 'voucher' | 'none'
  value: number
  quantity: number
  maxSubsidy: number
  minScoreToWin: number
  displayLabel: string
  isSimulated: true
}
export interface GameConfig {
  durationLabel: string
  durationSeconds: StudioDuration
  difficulty: Difficulty
  cueText: string
  productHighlight: string
  theme: { accentColor: string; mood: string }
  templateParams: Record<string, string | number | boolean> & { targetLabel: string }
}
export interface Answer {
  name: string
  type: 'refusal' | 'predicate' | 'choice'
  choice?: string
  confidence?: number
  probability?: number
  probabilities?: { value: string | boolean; probability: number }[]
}
export interface DecisionTrace {
  answers: Answer[]
  policySafe: boolean
  fitsTemplate: boolean
  needsClarification: boolean
  requiresManualTemplatePick: boolean
  gameTemplate: GameTemplate | null
  difficulty: Difficulty | null
  durationSeconds: number | null
}
export interface GenerationStep {
  id: 'configure_template' | 'apply_product_assets' | 'test_gameplay'
  title: string
  subtitle: string
  status: 'passed' | 'failed'
  detail: string
}
export interface GamePackage extends ProductItem {
  id: string
  status: 'draft' | 'validated' | 'published'
  sellerGoal: string
  editablePrompt: string
  gameTemplate: GameTemplate
  gameConfig: GameConfig
  reward: RewardRule
  acceptanceChecks: string[]
  approvedBySeller: boolean
  decisionTrace: DecisionTrace
  generationSteps: GenerationStep[]
  createdAt: string
  rationale: string
}
// Pending decisions have no playable configuration until the seller chooses.
export type SellerDraft = Omit<GamePackage, 'gameTemplate' | 'gameConfig'> & {
  gameTemplate: GameTemplate | null
  gameConfig: GameConfig | null
}
export interface Overrides extends Partial<Pick<GameConfig, 'difficulty' | 'theme'>> {
  durationSeconds?: number
  templateParams?: Creative['templateParams']
  gameTemplate?: GameTemplate
  editablePrompt?: string
  reward?: { type: 'none' } | ({ type: 'voucher' } & Pick<RewardRule, 'value' | 'quantity' | 'minScoreToWin'>)
}
export interface DiscoveryQuestion {
  id: string
  question: string
  options: string[]
}
// Mirrors prototypes/app/src/lib/contracts/seller-context.ts. Every field is optional: the harness ignores missing or malformed
// values and uses the profile only for tone, audience context and default voucher sizing, never as product facts.
export interface SellerCampaign {
  name?: string
  kind?: 'voucher' | 'flash_sale' | 'game' | 'bundle'
  startedAt?: string
  voucherValue?: number
  redemptions?: number
  ctrLiftPct?: number
  conversionLiftPct?: number
}
export interface SellerProfile {
  shopId?: string
  shopName?: string
  ownerName?: string
  tier?: 'Mall' | 'Preferred' | 'Standard'
  mainCategory?: string
  region?: string
  audience?: string
  followers?: number
  rating?: number
  pastCampaigns?: SellerCampaign[]
  voucherNorms?: { typicalValue?: number; maxValue?: number; typicalQuantity?: number; monthlyBudget?: number; currency?: string }
}
export interface DiscoveryRequest {
  productId?: string
  product?: ProductItem
  sellerProfile?: SellerProfile
}
export interface DiscoveryPlan {
  greeting: string
  questions: DiscoveryQuestion[]
  quickPrompts: string[]
}
export interface Creative extends Pick<GameConfig, 'cueText' | 'productHighlight' | 'theme'> {
  templateParams: Record<string, string | number | boolean>
  editablePrompt: string
  rationale: string
  acceptanceChecks: string[]
  suggestedReplies?: string[]
  clarifyingQuestion?: string | null
}

export interface GenerateRequest {
  sessionId: string
  productId?: string
  durationSeconds?: StudioDuration
  difficulty?: Difficulty
  reward?: Overrides['reward']
  overrides?: Overrides & { productId?: string }
}
export interface StudioSuggestion {
  sessionId: string
  decisionTrace: DecisionTrace
  requiresManualTemplatePick: boolean
  clarifyingQuestion?: string
  assistantReply?: string
  suggestedReplies?: string[]
  gameTemplate: GameTemplate | null
  recommendedTemplate: RecommendedTemplate | null
  editablePrompt: string
  assistantIntro: string
  draft: SellerDraft
}
export interface GenerationResult {
  valid: boolean
  errors: string[]
  generationSteps: GenerationStep[]
  gamePackage: GamePackage | null
}

export interface SuggestRequest {
  sessionId?: string
  productId?: string
  product?: ProductItem
  sellerProfile?: SellerProfile
  sellerGoal: string
  userPrompt?: string
}
export interface RefineRequest {
  sessionId: string
  message?: string
  editedPrompt?: string
  overrides?: Overrides
}
export interface PublishRequest {
  sessionId: string
  packageId: string
}
// Reference only: POST /api/feed/:packageId/complete now returns 410; vouchers are issued by app /api/complete.
export interface CompleteRequest {
  packageId: string
  playerId: string
  score: number
}
export interface CompleteResult {
  packageId: string
  playerId: string
  score: number
  won: boolean
  alreadyClaimed: boolean
  voucherCode: string | null
  remainingQuantity: number
  maxSubsidy: number
  isSimulated: true
}
export interface FeedItem extends GamePackage {
  remainingQuantity: number
  plays: number
}
