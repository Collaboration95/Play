export const templates = ['perfect-fill', 'cap-toss', 'case-match'] as const
export type GameTemplate = typeof templates[number]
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
export interface RewardRule {
  type: 'voucher' | 'none'
  value: number
  quantity: number
  maxSubsidy: number
  minScoreToWin: number
  isSimulated: true
}
export interface GameConfig {
  durationSeconds: number
  difficulty: Difficulty
  cueText: string
  productHighlight: string
  theme: { accentColor: string; mood: string }
  templateParams: Record<string, string | number | boolean>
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
  name: 'configure_template' | 'apply_product_assets' | 'test_gameplay_contract'
  status: 'pass' | 'fail'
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
export interface Overrides extends Partial<Pick<GameConfig, 'durationSeconds' | 'difficulty' | 'theme' | 'templateParams'>> {
  gameTemplate?: GameTemplate
  editablePrompt?: string
  reward?: Pick<RewardRule, 'type' | 'value' | 'quantity' | 'minScoreToWin'>
}
export interface Creative extends Pick<GameConfig, 'cueText' | 'productHighlight' | 'theme' | 'templateParams'> {
  editablePrompt: string
  rationale: string
  acceptanceChecks: string[]
  clarifyingQuestion?: string | null
}

