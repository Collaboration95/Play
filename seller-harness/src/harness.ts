import { randomUUID } from 'node:crypto'
import { decide } from './decisionsClient.js'
import { createCreative, createGuidance, discoverProduct, nonempty } from './responsesClient.js'
import { HttpError } from './openai.js'
import { sampleProducts } from './sampleProducts.js'
import { preset, recommendedTemplate, targetLabel } from './templates.js'
import { noReward, normalizeReward, validProduct, validate } from './validator.js'
import { templates, isStudioDuration, type SuggestRequest, type RefineRequest, type PublishRequest, type CompleteRequest, type CompleteResult, type DiscoveryPlan, type DiscoveryRequest, type FeedItem, type GenerationResult, type Creative, type DecisionTrace, type GamePackage, type GenerateRequest, type StudioSuggestion, type Overrides, type ProductItem, type SellerDraft } from './types.js'

function requireText(value: unknown, name: string): asserts value is string {
  if (!nonempty(value)) throw new HttpError(400, 'Expected ' + name + ' to be a nonempty string.')
}
function overrides(input: Overrides | undefined): Overrides {
  if (input === undefined) return {}
  const keys = ['gameTemplate', 'durationSeconds', 'difficulty', 'theme', 'templateParams', 'reward', 'editablePrompt']
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(k => !keys.includes(k)))
    throw new HttpError(400, 'Unsupported seller overrides.')
  if ('templateParams' in input && (!input.templateParams || typeof input.templateParams !== 'object' || Array.isArray(input.templateParams)))
    throw new HttpError(400, 'Expected templateParams to be an object.')
  if ('editablePrompt' in input) requireText(input.editablePrompt, 'editablePrompt')
  return input
}
function gate(trace: DecisionTrace, picked: boolean) {
  const errors: string[] = []
  if (!trace.policySafe) errors.push('Describe a safe, single-player, one-finger game.')
  if (!trace.fitsTemplate) errors.push('Revise the goal to fit a supported mini-game.')
  if (trace.needsClarification) errors.push('Which product feature should shoppers discover?')
  if (trace.requiresManualTemplatePick && !picked) errors.push('Choose perfect-fill, cap-toss or case-match and confirm any undecided difficulty or duration.')
  return errors
}

function configure(draft: SellerDraft, product: ProductItem, o: Overrides): SellerDraft {
  const template = o.gameTemplate === undefined ? draft.gameTemplate : o.gameTemplate
  const previous = draft.gameConfig
  const seconds = o.durationSeconds ?? previous?.durationSeconds ?? draft.decisionTrace.durationSeconds
  const difficulty = o.difficulty ?? previous?.difficulty ?? draft.decisionTrace.difficulty
  const reward = o.reward === undefined ? draft.reward : o.reward?.type === 'none' ? { ...noReward, ...o.reward } :
    { ...o.reward, isSimulated: true as const, displayLabel: '', maxSubsidy: 0 }
  const base = { ...draft, gameTemplate: template, reward: normalizeReward(reward, product.currency) ?? reward }
  if (!template || !templates.includes(template) || !isStudioDuration(seconds) || difficulty == null) return { ...base, gameConfig: null }
  const c = previous && template === draft.gameTemplate ? { ...draft, ...previous } : preset(product, template, seconds)
  const params = { ...c.templateParams, ...o.templateParams }
  const editablePrompt = previous && seconds !== previous.durationSeconds ?
    c.editablePrompt.replace(/\b(?:15|20|30)(?=[ -]seconds?\b)/gi, String(seconds)) : c.editablePrompt
  return { ...base, editablePrompt: o.editablePrompt ?? editablePrompt, rationale: c.rationale, acceptanceChecks: c.acceptanceChecks,
    gameConfig: { durationLabel: seconds + ' seconds', durationSeconds: seconds, difficulty, productHighlight: c.productHighlight, cueText: c.cueText,
      theme: o.theme ?? c.theme, templateParams: { ...params, targetLabel: targetLabel(template, params) } } }
}

interface Session { product: ProductItem; draft: SellerDraft; picked: boolean; validated?: GamePackage }

export class SellerHarness {
  private sessions = new Map<string, Session>()
  private published = new Map<string, GamePackage>()
  private claims = new Map<string, Map<string, string>>()
  private playCounts = new Map<string, number>()
  private get(id: string) {
    const session = this.sessions.get(id)
    if (!session) throw new HttpError(404, 'Unknown session.')
    return session
  }
  private save(id: string, previous: Session | undefined, next: Session) {
    if (this.sessions.get(id) !== previous) throw new HttpError(409, 'Session changed during this request.')
    this.sessions.set(id, structuredClone(next))
  }

  private async compose(id: string, before: Session | undefined, product: ProductItem, goal: string, prompt: string, o: Overrides, refining: boolean): Promise<StudioSuggestion> {
    const prior = refining ? before?.draft : undefined
    const trace = await decide(product, goal, prompt, prior)
    if (o.gameTemplate !== undefined && !templates.includes(o.gameTemplate))
      throw new HttpError(400, 'Choose a supported template.')
    const picked = !!o.gameTemplate || Boolean(prior && before?.picked && !trace.requiresManualTemplatePick && trace.gameTemplate === prior.gameTemplate)
    const template = o.gameTemplate ?? (trace.requiresManualTemplatePick ? null : trace.gameTemplate)
    const seconds = o.durationSeconds ?? trace.durationSeconds
    const difficulty = o.difficulty ?? trace.difficulty
    const problems = gate(trace, picked)
    const question = problems.length ? problems.join(' ') : undefined
    let creative: Creative | undefined
    let guidance: { assistantReply: string; suggestedReplies: string[] } | undefined
    if (template && templates.includes(template) && isStudioDuration(seconds) && difficulty && trace.policySafe && trace.fitsTemplate) {
      const previous = prior?.gameTemplate === template && prior.gameConfig ? { ...prior.gameConfig, editablePrompt: prior.editablePrompt, rationale: prior.rationale, acceptanceChecks: prior.acceptanceChecks } : undefined
      creative = await createCreative(product, goal, prompt, template, difficulty, seconds, question, previous)
    } else if (problems.length) {
      guidance = await createGuidance(product, goal, prompt, trace, problems)
    }
    let draft: SellerDraft = { ...product, id: randomUUID(), createdAt: new Date().toISOString(), status: 'draft', sellerGoal: goal,
      editablePrompt: creative?.editablePrompt ?? prompt, gameTemplate: template, reward: prior?.reward ?? noReward,
      decisionTrace: trace, approvedBySeller: false, generationSteps: [], rationale: creative?.rationale ?? '',
      acceptanceChecks: creative?.acceptanceChecks ?? [], gameConfig: creative && template && isStudioDuration(seconds) && difficulty ? {
        durationLabel: seconds + ' seconds', durationSeconds: seconds, difficulty, theme: creative.theme, templateParams: { ...creative.templateParams, targetLabel: targetLabel(template, creative.templateParams) },
        cueText: creative.cueText, productHighlight: creative.productHighlight } : null }
    if (creative) {
      draft = configure(draft, product, o)
      const result = validate(draft, product, draft.reward)
      if (!result.gamePackage) throw new HttpError(400, result.errors.join(' '))
      draft.gameConfig = result.gamePackage.gameConfig
    }
    this.save(id, before, { product, draft, picked })
    const assistantReply = creative?.rationale || guidance?.assistantReply
    const suggestedReplies = creative?.suggestedReplies ?? guidance?.suggestedReplies
    return structuredClone({ sessionId: id, decisionTrace: trace, requiresManualTemplatePick: trace.requiresManualTemplatePick && !picked,
      clarifyingQuestion: question && (creative?.clarifyingQuestion || guidance?.assistantReply || question),
      assistantReply, suggestedReplies, gameTemplate: draft.gameTemplate,
      recommendedTemplate: recommendedTemplate(draft), assistantIntro: 'Here is a game idea for you:', editablePrompt: draft.editablePrompt, draft })
  }

  private resolveProduct(input: { productId?: string; product?: ProductItem }): ProductItem {
    const p = input.product ?? sampleProducts.find(item => item.productId === input.productId)
    if (!p || !validProduct(p)) throw new HttpError(400, 'Choose a known product or supply a complete listing.')
    const { productId, productName, imageUrl, price, currency, productFeatures, storefrontUrl } = p
    return structuredClone({ productId, productName, imageUrl, price, currency, productFeatures, storefrontUrl })
  }
  async discover(input: DiscoveryRequest): Promise<DiscoveryPlan> {
    const product = this.resolveProduct(input)
    return discoverProduct(product)
  }
  async suggest(input: SuggestRequest) {
    requireText(input.sellerGoal, 'sellerGoal')
    if (input.sellerGoal.length > 200) throw new HttpError(400, 'sellerGoal must be 200 characters or fewer.')
    if (input.sessionId !== undefined) requireText(input.sessionId, 'sessionId')
    if (input.userPrompt !== undefined) requireText(input.userPrompt, 'userPrompt')
    const product = this.resolveProduct(input)
    const id = input.sessionId ?? randomUUID()
    return this.compose(id, this.sessions.get(id), product, input.sellerGoal, input.userPrompt ?? '', {}, false)
  }
  async refine(input: RefineRequest) {
    const s = this.get(input.sessionId)
    const o = overrides(input.overrides)
    if (o.durationSeconds !== undefined && !isStudioDuration(o.durationSeconds)) throw new HttpError(400, 'Choose 15, 20 or 30 seconds.')
    const prompt = o.editablePrompt ?? input.editedPrompt ?? input.message
    requireText(prompt, 'message or editedPrompt')
    return this.compose(input.sessionId, s, s.product, s.draft.sellerGoal, prompt,
      { ...o, editablePrompt: o.editablePrompt ?? input.editedPrompt }, true)
  }
  async generate(input: GenerateRequest): Promise<GenerationResult> {
    const s = this.get(input.sessionId)
    const { sessionId, overrides: nested, ...fields } = input
    if (nested !== undefined && (!nested || typeof nested !== 'object' || Array.isArray(nested)))
      throw new HttpError(400, 'Expected overrides to be an object.')
    const { productId, ...settings } = { ...nested, ...fields }
    const o = overrides(settings)
    const product = productId === undefined || productId === s.product.productId ? s.product :
      sampleProducts.find(item => item.productId === productId)
    if (!product) throw new HttpError(400, 'Unknown productId.')
    const changedProduct = product.productId !== s.product.productId
    let trace = s.draft.decisionTrace
    if (changedProduct || (o.editablePrompt && o.editablePrompt !== s.draft.editablePrompt))
      trace = await decide(product, s.draft.sellerGoal, o.editablePrompt ?? '', changedProduct ? undefined : s.draft)
    const picked = (!changedProduct && s.picked) || (!!o.gameTemplate && templates.includes(o.gameTemplate))
    const base = { ...s.draft, id: randomUUID(), status: 'draft' as const, approvedBySeller: false, decisionTrace: trace }
    if (changedProduct) {
      base.gameTemplate = trace.requiresManualTemplatePick ? null : trace.gameTemplate
      base.gameConfig = null
      o.durationSeconds ??= s.draft.gameConfig?.durationSeconds
      o.difficulty ??= s.draft.gameConfig?.difficulty
      o.theme ??= s.draft.gameConfig?.theme
    }
    const draft = configure(base, product, o)
    const errors = gate(trace, picked)
    if (changedProduct && !s.draft.decisionTrace.policySafe) errors.push('Refine the blocked prompt before changing products.')
    if (settings.durationSeconds !== undefined && !isStudioDuration(settings.durationSeconds)) errors.push('Choose 15, 20 or 30 seconds.')
    if (settings.difficulty !== undefined && !['easy', 'medium', 'hard'].includes(settings.difficulty)) errors.push('Choose easy, medium or hard.')
    const result = validate(draft, product, draft.reward, errors)
    this.save(input.sessionId, s, result.gamePackage ? { product, picked, draft: result.gamePackage, validated: result.gamePackage } :
      { ...s, validated: undefined, draft: { ...s.draft, status: 'draft', approvedBySeller: false, generationSteps: result.generationSteps } })
    return result
  }
  private toFeedItem(pkg: GamePackage): FeedItem {
    return {
      ...pkg,
      remainingQuantity: Math.max(0, pkg.reward.quantity - (this.claims.get(pkg.id)?.size ?? 0)),
      plays: this.playCounts.get(pkg.id) ?? 0,
    }
  }
  publish(input: PublishRequest): FeedItem {
    const s = this.get(input.sessionId)
    if (!s.validated || s.validated.id !== input.packageId) throw new HttpError(409, 'Generate and approve the current validated package.')
    const pkg: GamePackage = { ...s.validated, status: 'published', approvedBySeller: true }
    this.published.set(pkg.id, pkg)
    if (!this.claims.has(pkg.id)) this.claims.set(pkg.id, new Map())
    if (!this.playCounts.has(pkg.id)) this.playCounts.set(pkg.id, 0)
    this.save(input.sessionId, s, { ...s, draft: pkg, validated: pkg })
    return structuredClone(this.toFeedItem(pkg))
  }
  complete(input: CompleteRequest): CompleteResult {
    requireText(input.packageId, 'packageId')
    requireText(input.playerId, 'playerId')
    if (typeof input.score !== 'number' || !Number.isFinite(input.score) || input.score < 0 || input.score > 100)
      throw new HttpError(400, 'Expected score to be a number between 0 and 100.')
    const pkg = this.published.get(input.packageId)
    if (!pkg) throw new HttpError(404, 'Unknown published game package.')
    this.playCounts.set(pkg.id, (this.playCounts.get(pkg.id) ?? 0) + 1)
    const claimed = this.claims.get(pkg.id) ?? new Map<string, string>()
    this.claims.set(pkg.id, claimed)
    const existingCode = claimed.get(input.playerId)
    const remaining = () => Math.max(0, pkg.reward.quantity - claimed.size)
    if (existingCode) {
      return { packageId: pkg.id, playerId: input.playerId, score: input.score, won: true, alreadyClaimed: true,
        voucherCode: existingCode, remainingQuantity: remaining(), maxSubsidy: pkg.reward.maxSubsidy, isSimulated: true }
    }
    const won = pkg.reward.type === 'voucher' && input.score >= pkg.reward.minScoreToWin && remaining() > 0
    let voucherCode: string | null = null
    if (won) {
      voucherCode = 'PLAY-' + pkg.id.slice(0, 6).toUpperCase() + '-' + String(claimed.size + 1).padStart(3, '0')
      claimed.set(input.playerId, voucherCode)
    }
    return { packageId: pkg.id, playerId: input.playerId, score: input.score, won, alreadyClaimed: false,
      voucherCode, remainingQuantity: remaining(), maxSubsidy: pkg.reward.maxSubsidy, isSimulated: true }
  }
  feed(): FeedItem[] {
    return structuredClone([...this.published.values()].reverse().map(pkg => this.toFeedItem(pkg)))
  }
}
