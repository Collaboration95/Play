// Chat-first Seller Studio: typed card protocol between the chat UI and the chat layer
// (seller-harness). Proposed for Raqmi; lives next to prototypes/seller-harness/src/types.ts.
//
// Principle: the harness decides WHICH card to show and WHAT the legal options are
// (from DecisionTrace and the template library). The LLM only writes copy.
// So every option a seller can tap is already valid, and card answers map 1:1 onto
// the existing Overrides / sellerGoal fields.
import type {
  Difficulty, GameTemplate, GamePackage, GenerationStep, SellerDraft, StudioDuration,
} from './harness-types'
import type { BuildStage, GamePlan } from './game-plan'

// ---------- Cards (harness -> UI) ----------

interface CardBase {
  cardId: string            // unique per turn; echoed back in CardAnswer
  kind: ChatCard['kind']
  title: string
  body?: string
  required: boolean         // true = chat input is locked until answered (blocking question)
  answered?: CardAnswer     // set when replayed in history, so the UI renders it collapsed
}

export interface Option<V extends string = string> {
  value: V
  label: string
  hint?: string
  imageUrl?: string
  recommended?: boolean
}

/** Survey: only when the goal is vague. Answer amends sellerGoal. */
export interface SurveyCard extends CardBase {
  kind: 'survey'
  field: 'productHighlight'
  mode: 'single' | 'multi'
  options: Option[]         // e.g. productFeatures for productHighlight
  allowOther: boolean       // free-text "Other" -> sent as CardAnswer.other
}

/** Template picker: options come only from the template library. */
export interface TemplatePickerCard extends CardBase {
  kind: 'template_picker'
  options: (Option<GameTemplate> & { previewBadge: string; mechanic: string })[]
}

/** Customise: only fields the template/validator accepts, with their legal ranges. */
export interface CustomiseCard extends CardBase {
  kind: 'customise'
  template: GameTemplate
  fields: CustomiseField[]
}
export type CustomiseField =
  | { key: 'durationSeconds'; label: string; type: 'segmented'; options: StudioDuration[]; value: StudioDuration }
  | { key: 'difficulty'; label: string; type: 'segmented'; options: Difficulty[]; value: Difficulty }
  | { key: 'reward'; label: string; type: 'reward'; currency: string;
      value: { type: 'none' } | { type: 'voucher'; value: number; quantity: number; minScoreToWin: number } }
// Template params (e.g. target 500ml) are changed by chatting, not by form fields.

/** Decision: one-line summary + buttons. Publish is just this card -> existing POST /api/seller/publish. */
export interface DecisionCard extends CardBase {
  kind: 'decision'
  action: 'generate' | 'publish'
  options: (Option<'confirm' | 'cancel' | 'edit'> & { style?: 'primary' | 'secondary' })[]
}

/** Read-only: generation progress (screen 4) and playable preview (screen 5) shown inline.
 *  A build-progress card for a GenerationJob carries jobId/stage/pct and is re-emitted with the SAME cardId on every
 *  update: the UI must replace the card in place, not append a new one. */
export interface ProgressCard extends CardBase {
  kind: 'progress'
  steps: GenerationStep[]
  jobId?: string
  stage?: BuildStage
  pct?: number            // 0-100
  message?: string
  status?: 'running' | 'ready' | 'failed' | 'needs_changes'
}
export interface PreviewCard extends CardBase { kind: 'preview'; gamePackage: GamePackage }

// ---------- Two-way question cards (chat MCP ask_* tools) ----------

/** One multiple-choice question. ask_mcq. */
export interface McqCard extends CardBase {
  kind: 'mcq'
  mode: 'single' | 'multi'
  options: Option[]
  allowOther: boolean       // show a free-text "Other" field -> CardAnswer.other
  minSelect?: number        // multi only
  maxSelect?: number        // multi only
}

/** Several questions in one card. ask_survey. */
export interface QuestionnaireQuestion {
  id: string
  label: string
  type: 'single' | 'multi' | 'text'
  options?: Option[]        // single / multi
  allowOther?: boolean
  required?: boolean        // default true
  placeholder?: string      // text
}
export interface QuestionnaireCard extends CardBase {
  kind: 'questionnaire'
  questions: QuestionnaireQuestion[]
  submitLabel?: string
}

/** Generic form. ask_customise. */
export type FormField =
  | { key: string; label: string; type: 'text'; value?: string; placeholder?: string; maxLength?: number }
  | { key: string; label: string; type: 'number'; value?: number; min?: number; max?: number; step?: number; unit?: string }
  | { key: string; label: string; type: 'slider'; value?: number; min: number; max: number; step?: number; unit?: string }
  | { key: string; label: string; type: 'segmented'; value?: string; options: Option[] }
  | { key: string; label: string; type: 'color'; value?: string }
  | { key: string; label: string; type: 'product'; value?: string[]; multi?: boolean; productIds?: string[] } // ids to choose from; default: seller's shop
  | { key: string; label: string; type: 'toggle'; value?: boolean }
export interface FormCard extends CardBase {
  kind: 'form'
  fields: (FormField & { required?: boolean; hint?: string })[]
  submitLabel?: string
}

/** Plan confirmation: plan chips + approve / edit. confirm_plan. */
export interface PlanCard extends CardBase {
  kind: 'plan'
  plan: GamePlan
  chips: { label: string; value: string; field?: string }[]   // e.g. {label:'Reward', value:'RM5 off x 50', field:'reward'}
  options: (Option<'approve' | 'edit'> & { style?: 'primary' | 'secondary' })[]
}

export type ChatCard =
  | SurveyCard | TemplatePickerCard | CustomiseCard | DecisionCard | ProgressCard | PreviewCard
  | McqCard | QuestionnaireCard | FormCard | PlanCard

/** Cards the seller answers (the UI shows an input for these). */
export const ANSWERABLE_CARD_KINDS = ['survey', 'template_picker', 'customise', 'decision', 'mcq', 'questionnaire', 'form', 'plan'] as const

// ---------- Seller input (UI -> harness) ----------

export type CardAnswer =
  | { cardId: string; kind: 'survey'; values: string[]; other?: string }
  | { cardId: string; kind: 'template_picker'; value: GameTemplate }
  | { cardId: string; kind: 'customise'; values: Partial<Record<CustomiseField['key'], unknown>> }
  | { cardId: string; kind: 'decision'; value: 'confirm' | 'cancel' | 'edit' }
  | { cardId: string; kind: 'mcq'; values: string[]; other?: string }
  | { cardId: string; kind: 'questionnaire'; answers: Record<string, { values?: string[]; other?: string; text?: string }> }
  | { cardId: string; kind: 'form'; values: Record<string, string | number | boolean | string[]> }
  | { cardId: string; kind: 'plan'; value: 'approve' | 'edit'; note?: string }

export type ChatInput =
  | { type: 'text'; text: string }                 // typed or voice transcript
  | { type: 'card'; answer: CardAnswer }

// ---------- Endpoint: POST /api/seller/chat ----------

export interface ChatRequest {
  sessionId?: string                               // omit on first turn
  productId?: string                               // required on first turn
  sellerGoal?: string                              // first turn, or amended by a survey answer
  input: ChatInput
}

export interface ChatMessage { role: 'assistant' | 'seller'; text: string; turnId: string }

export interface ChatResponse {
  sessionId: string
  turnId: string
  messages: ChatMessage[]                          // assistant text for this turn
  cards: ChatCard[]                                // 0..n; at most one with required=true
  draft: SellerDraft                               // always current, so UI can render a summary chip
  phase: 'understand' | 'choose_template' | 'customise' | 'confirm' | 'generating' | 'preview' | 'published'
  gamePackage?: GamePackage                        // present from 'preview' on
}

// The UI keeps the transcript; the harness keeps only the draft + phase.
