import { randomUUID } from 'node:crypto'
import { decide } from './decisionsClient.js'
import { createCreative, nonempty } from './responsesClient.js'
import { HttpError } from './openai.js'
import { sampleProducts } from './sampleProducts.js'
import { preset } from './templates.js'
import { noReward, normalizeReward, validProduct, validate } from './validator.js'
import { templates, type Creative, type DecisionTrace, type GamePackage, type Overrides, type ProductItem, type SellerDraft } from './types.js'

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
  const reward = o.reward === undefined ? draft.reward : { ...o.reward, maxSubsidy: 0, isSimulated: true as const }
  const base = { ...draft, gameTemplate: template, reward: normalizeReward(reward) ?? reward }
  if (!template || !templates.includes(template) || seconds == null || difficulty == null) return { ...base, gameConfig: null }
  const c = previous && template === draft.gameTemplate ? { ...draft, ...previous } : preset(product, template, seconds)
  return { ...base, editablePrompt: o.editablePrompt ?? c.editablePrompt, rationale: c.rationale, acceptanceChecks: c.acceptanceChecks,
    gameConfig: { durationSeconds: seconds, difficulty, productHighlight: c.productHighlight, cueText: c.cueText,
      theme: o.theme ?? c.theme, templateParams: { ...c.templateParams, ...o.templateParams } } }
}

interface Session { product: ProductItem; draft: SellerDraft; picked: boolean; validated?: GamePackage }
type Suggest = { sessionId?: string; productId?: string; product?: ProductItem; sellerGoal: string; userPrompt?: string }
type Refine = { sessionId: string; message?: string; editedPrompt?: string; overrides?: Overrides }

export class SellerHarness {
  private sessions = new Map<string, Session>()
  private published = new Map<string, GamePackage>()
  private get(id: string) {
    const session = this.sessions.get(id)
    if (!session) throw new HttpError(404, 'Unknown session.')
    return session
  }
  private save(id: string, previous: Session | undefined, next: Session) {
    if (this.sessions.get(id) !== previous) throw new HttpError(409, 'Session changed during this request.')
    this.sessions.set(id, structuredClone(next))
  }

  private async compose(id: string, before: Session | undefined, product: ProductItem, goal: string, prompt: string, o: Overrides, refining: boolean) {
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
    if (template && templates.includes(template) && seconds && difficulty && trace.policySafe && trace.fitsTemplate) {
      const previous = prior?.gameTemplate === template && prior.gameConfig ? { ...prior.gameConfig, editablePrompt: prior.editablePrompt, rationale: prior.rationale, acceptanceChecks: prior.acceptanceChecks } : undefined
      creative = await createCreative(product, goal, prompt, template, difficulty, seconds, question, previous)
    }
    let draft: SellerDraft = { ...product, id: randomUUID(), createdAt: new Date().toISOString(), status: 'draft', sellerGoal: goal,
      editablePrompt: creative?.editablePrompt ?? prompt, gameTemplate: template, reward: prior?.reward ?? noReward,
      decisionTrace: trace, approvedBySeller: false, generationSteps: [], rationale: creative?.rationale ?? '',
      acceptanceChecks: creative?.acceptanceChecks ?? [], gameConfig: creative && seconds && difficulty ? {
        durationSeconds: seconds, difficulty, theme: creative.theme, templateParams: creative.templateParams,
        cueText: creative.cueText, productHighlight: creative.productHighlight } : null }
    if (creative) {
      draft = configure(draft, product, o)
      const result = validate(draft, product, draft.reward)
      if (!result.gamePackage) throw new HttpError(400, result.errors.join(' '))
      draft.gameConfig = result.gamePackage.gameConfig
    }
    this.save(id, before, { product, draft, picked })
    return structuredClone({ sessionId: id, decisionTrace: trace, requiresManualTemplatePick: trace.requiresManualTemplatePick && !picked,
      clarifyingQuestion: question && (creative?.clarifyingQuestion || question), draft })
  }

  async suggest(input: Suggest) {
    requireText(input.sellerGoal, 'sellerGoal')
    if (input.sessionId !== undefined) requireText(input.sessionId, 'sessionId')
    if (input.userPrompt !== undefined) requireText(input.userPrompt, 'userPrompt')
    const p = input.product ?? sampleProducts.find(p => p.productId === input.productId)
    if (!p || !validProduct(p)) throw new HttpError(400, 'Choose a known product or supply a complete listing.')
    const { productId, productName, imageUrl, price, currency, productFeatures, storefrontUrl } = p
    const product = structuredClone({ productId, productName, imageUrl, price, currency, productFeatures, storefrontUrl })
    const id = input.sessionId ?? randomUUID()
    return this.compose(id, this.sessions.get(id), product, input.sellerGoal, input.userPrompt ?? '', {}, false)
  }
  async refine(input: Refine) {
    const s = this.get(input.sessionId)
    const o = overrides(input.overrides)
    const prompt = o.editablePrompt ?? input.editedPrompt ?? input.message
    requireText(prompt, 'message or editedPrompt')
    return this.compose(input.sessionId, s, s.product, s.draft.sellerGoal, prompt,
      { ...o, editablePrompt: o.editablePrompt ?? input.editedPrompt }, true)
  }
  async generate(input: { sessionId: string; overrides?: Overrides }) {
    const s = this.get(input.sessionId)
    const o = overrides(input.overrides)
    let trace = s.draft.decisionTrace
    if (o.editablePrompt && o.editablePrompt !== s.draft.editablePrompt)
      trace = await decide(s.product, s.draft.sellerGoal, o.editablePrompt, s.draft)
    const picked = s.picked || (!!o.gameTemplate && templates.includes(o.gameTemplate))
    const draft = configure({ ...s.draft, id: randomUUID(), status: 'draft', approvedBySeller: false, decisionTrace: trace }, s.product, o)
    const result = validate(draft, s.product, draft.reward, gate(trace, picked))
    this.save(input.sessionId, s, result.gamePackage ? { ...s, picked, draft: result.gamePackage, validated: result.gamePackage } :
      { ...s, validated: undefined, draft: { ...s.draft, status: 'draft', approvedBySeller: false, generationSteps: result.generationSteps } })
    return result
  }
  publish(input: { sessionId: string; packageId: string }) {
    const s = this.get(input.sessionId)
    if (!s.validated || s.validated.id !== input.packageId) throw new HttpError(409, 'Generate and approve the current validated package.')
    const pkg: GamePackage = { ...s.validated, status: 'published', approvedBySeller: true }
    this.published.set(pkg.id, pkg)
    this.save(input.sessionId, s, { ...s, draft: pkg, validated: pkg })
    return structuredClone(pkg)
  }
  feed() { return structuredClone([...this.published.values()]) }
}
