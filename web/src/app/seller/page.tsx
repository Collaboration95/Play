"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import {
  ArrowLeft,
  Check,
  Loader2,
  Mic,
  Pencil,
  Play,
  Plus,
  Rocket,
  Sparkles,
  Wand2,
} from "lucide-react"

import { GameVisual } from "@/components/game-visual"
import { PhoneFrame } from "@/components/phone-frame"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  formatPrice,
  goalPresets,
  products,
  templateById,
  templates,
  type Difficulty,
  type TemplateId,
} from "@/lib/mock-data"
import { cn } from "@/lib/utils"

const STEPS = [
  "Product & goal",
  "Create with AI",
  "Choose & customise",
  "Generating",
  "Ready",
] as const

const themes = [
  { id: "ocean", className: "bg-gradient-to-br from-sky-400 to-cyan-600" },
  { id: "sunset", className: "bg-gradient-to-br from-amber-400 to-orange-600" },
  { id: "berry", className: "bg-gradient-to-br from-violet-500 to-fuchsia-600" },
  { id: "mint", className: "bg-gradient-to-br from-emerald-400 to-teal-600" },
]

const generationTasks = (templateName: string) => [
  "Reading product facts",
  `Configuring ${templateName} template`,
  "Applying product assets and theme",
  "Running gameplay tests (touch, timer, scoring)",
  "Packaging validated preview",
]

export default function SellerStudioPage() {
  const [step, setStep] = useState(0)
  const [productId, setProductId] = useState(products[0].productId)
  const [goal, setGoal] = useState("Help shoppers discover its 750ml capacity")
  const [prompt, setPrompt] = useState(
    "Create a 20-second timing game. Tap to stop the water at 750ml."
  )
  const [template, setTemplate] = useState<TemplateId>("perfect-fill")
  const [duration, setDuration] = useState([20])
  const [difficulty, setDifficulty] = useState<Difficulty>("easy")
  const [theme, setTheme] = useState("ocean")
  const [rewardOn, setRewardOn] = useState(true)
  const [rewardValue, setRewardValue] = useState("5")
  const [rewardQty, setRewardQty] = useState("100")
  const [published, setPublished] = useState(false)

  const product = products.find((p) => p.productId === productId)!
  const tpl = templateById(template)

  return (
    <PhoneFrame>
      {/* Header */}
      <header className="flex items-center gap-2 border-b px-3 py-3">
        {step === 0 ? (
          <Button variant="ghost" size="icon" asChild>
            <Link href="/" aria-label="Home">
              <ArrowLeft />
            </Link>
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Back"
            disabled={step === 3}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            <ArrowLeft />
          </Button>
        )}
        <div className="flex-1">
          <p className="text-xs text-muted-foreground">
            Game Studio · Step {step + 1} of {STEPS.length}
          </p>
          <h1 className="text-sm font-semibold">{STEPS[step]}</h1>
        </div>
        <Badge variant="outline" className="gap-1">
          <Sparkles className="size-3" /> AI
        </Badge>
      </header>
      <div className="flex gap-1 px-4 pt-3">
        {STEPS.map((s, i) => (
          <div
            key={s}
            className={cn(
              "h-1 flex-1 rounded-full",
              i <= step ? "bg-primary" : "bg-muted"
            )}
          />
        ))}
      </div>

      {/* Body */}
      <main className="no-scrollbar flex-1 overflow-y-auto px-4 py-4">
        {step === 0 && (
          <div className="space-y-6">
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-base">Select a product</Label>
                <Button variant="ghost" size="sm" className="text-primary">
                  <Plus /> Upload
                </Button>
              </div>
              <RadioGroup value={productId} onValueChange={setProductId} className="gap-2">
                {products.map((p) => (
                  <Label
                    key={p.productId}
                    htmlFor={p.productId}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-xl border p-3 font-normal transition-colors",
                      productId === p.productId && "border-primary bg-accent/50"
                    )}
                  >
                    <div
                      className={cn(
                        "flex size-12 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br text-2xl",
                        p.gradient
                      )}
                    >
                      {p.emoji}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{p.productName}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatPrice(p.price)} · {p.stock} in stock
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {p.productFeatures.slice(0, 2).map((f) => (
                          <Badge key={f} variant="secondary" className="px-1.5 text-[10px]">
                            {f}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <RadioGroupItem value={p.productId} id={p.productId} />
                  </Label>
                ))}
              </RadioGroup>
            </section>

            <section className="space-y-3">
              <Label htmlFor="goal" className="text-base">
                What should this campaign achieve?
              </Label>
              <Textarea
                id="goal"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                className="min-h-20"
              />
              <div className="flex flex-wrap gap-2">
                {goalPresets.map((g) => (
                  <Badge
                    key={g}
                    variant={goal === g ? "default" : "outline"}
                    className="cursor-pointer"
                    onClick={() => setGoal(g)}
                  >
                    {g}
                  </Badge>
                ))}
              </div>
            </section>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl bg-muted p-3">
              <div
                className={cn(
                  "flex size-10 items-center justify-center rounded-lg bg-gradient-to-br text-xl",
                  product.gradient
                )}
              >
                {product.emoji}
              </div>
              <div className="min-w-0 text-sm">
                <p className="truncate font-medium">{product.productName}</p>
                <p className="truncate text-xs text-muted-foreground">{goal}</p>
              </div>
            </div>

            <Card className="gap-3 border-primary/40 bg-accent/40 py-4">
              <CardContent className="space-y-3 px-4">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Wand2 className="size-4 text-primary" /> AI suggestion
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-3xl">{templateById("perfect-fill").emoji}</div>
                  <div>
                    <p className="font-semibold">Perfect Fill</p>
                    <p className="text-xs text-muted-foreground">
                      Your goal is about capacity. A timing game makes shoppers
                      notice the 750ml mark while they play.
                    </p>
                  </div>
                </div>
                <div className="flex gap-2 text-xs">
                  <Badge variant="secondary">Fit 92%</Badge>
                  <Badge variant="secondary">~20s</Badge>
                  <Badge variant="secondary">One tap</Badge>
                </div>
              </CardContent>
            </Card>

            <div className="space-y-2">
              <Label htmlFor="prompt">Game prompt</Label>
              <div className="relative">
                <Textarea
                  id="prompt"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  className="min-h-28 pr-12"
                />
                <Button
                  size="icon"
                  variant="secondary"
                  className="absolute right-2 bottom-2 rounded-full"
                  aria-label="Speak prompt"
                >
                  <Mic />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Type or speak to refine. Product facts and price stay locked to your listing.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Try</p>
              {[
                "Make it harder for repeat players",
                "Add a 3-second countdown",
                "Use my brand colours",
              ].map((s) => (
                <Button
                  key={s}
                  variant="outline"
                  size="sm"
                  className="mr-2 mb-2 rounded-full"
                  onClick={() => setPrompt((p) => `${p} ${s}.`)}
                >
                  {s}
                </Button>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <section className="space-y-2">
              <Label className="text-base">Template</Label>
              <div className="grid grid-cols-3 gap-2">
                {templates.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setTemplate(t.id)}
                    className={cn(
                      "relative flex flex-col items-center gap-1 rounded-xl border p-3 text-center transition-colors",
                      template === t.id && "border-primary bg-accent/50"
                    )}
                  >
                    {t.id === "perfect-fill" && (
                      <Badge className="absolute -top-2 px-1.5 text-[9px]">AI pick</Badge>
                    )}
                    <span className="text-2xl">{t.emoji}</span>
                    <span className="text-xs font-medium">{t.name}</span>
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">{tpl.mechanic}</p>
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <Label>Duration</Label>
                <span className="text-sm font-medium">{duration[0]}s</span>
              </div>
              <Slider value={duration} onValueChange={setDuration} min={10} max={30} step={5} />
            </section>

            <section className="space-y-2">
              <Label>Difficulty</Label>
              <ToggleGroup
                type="single"
                variant="outline"
                value={difficulty}
                onValueChange={(v) => v && setDifficulty(v as Difficulty)}
                className="w-full"
              >
                <ToggleGroupItem value="easy" className="flex-1">Easy</ToggleGroupItem>
                <ToggleGroupItem value="medium" className="flex-1">Medium</ToggleGroupItem>
                <ToggleGroupItem value="hard" className="flex-1">Hard</ToggleGroupItem>
              </ToggleGroup>
            </section>

            <section className="space-y-2">
              <Label>Theme</Label>
              <div className="flex gap-3">
                {themes.map((t) => (
                  <button
                    key={t.id}
                    aria-label={t.id}
                    onClick={() => setTheme(t.id)}
                    className={cn(
                      "size-10 rounded-full ring-offset-2 ring-offset-background",
                      t.className,
                      theme === t.id && "ring-2 ring-primary"
                    )}
                  />
                ))}
              </div>
            </section>

            <Separator />

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="reward">Attach a reward</Label>
                  <p className="text-xs text-muted-foreground">Optional. Shown to shoppers before they play.</p>
                </div>
                <Switch id="reward" checked={rewardOn} onCheckedChange={setRewardOn} />
              </div>
              {rewardOn && (
                <Card className="gap-3 py-4">
                  <CardContent className="space-y-3 px-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Voucher</Label>
                        <Select value={rewardValue} onValueChange={setRewardValue}>
                          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {["3", "5", "10"].map((v) => (
                              <SelectItem key={v} value={v}>RM{v} off</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Quantity</Label>
                        <Select value={rewardQty} onValueChange={setRewardQty}>
                          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {["50", "100", "200"].map((v) => (
                              <SelectItem key={v} value={v}>{v}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-muted px-3 py-2 text-xs">
                      <span className="text-muted-foreground">Max budget</span>
                      <span className="font-semibold">
                        RM{Number(rewardValue) * Number(rewardQty)}
                      </span>
                    </div>
                    <Badge variant="outline" className="text-[10px]">Simulated voucher · demo only</Badge>
                  </CardContent>
                </Card>
              )}
            </section>
          </div>
        )}

        {step === 3 && <Generating templateName={tpl.name} onDone={() => setStep(4)} />}

        {step === 4 && (
          <div className="space-y-4">
            <div
              className={cn(
                "relative flex aspect-[9/14] flex-col items-center justify-end overflow-hidden rounded-2xl p-4 text-white",
                themes.find((t) => t.id === theme)!.className
              )}
            >
              <Badge className="absolute top-3 left-3 bg-black/30 text-white">Preview</Badge>
              <Badge className="absolute top-3 right-3 bg-black/30 text-white">{duration[0]}s</Badge>
              <div className="flex flex-1 items-center">
                <GameVisual template={template} level={62} />
              </div>
              <p className="mt-4 text-lg font-semibold drop-shadow">{tpl.mechanic}</p>
              <Button size="lg" variant="secondary" className="mt-3 w-full rounded-full">
                <Play /> Play preview
              </Button>
            </div>

            <Card className="gap-2 py-4">
              <CardContent className="space-y-2 px-4 text-sm">
                <Row k="Product" v={product.productName} />
                <Row k="Template" v={`${tpl.name} · ${difficulty}`} />
                <Row k="Reward" v={rewardOn ? `RM${rewardValue} voucher × ${rewardQty} (sample)` : "None"} />
                <Row k="Tests" v={<span className="flex items-center gap-1 text-success"><Check className="size-3.5" /> 12/12 passed</span>} />
              </CardContent>
            </Card>

            {published && (
              <div className="rounded-xl border border-success/40 bg-success/10 p-3 text-sm">
                <p className="font-medium">Published to the playable feed</p>
                <Link href="/buyer" className="text-primary underline underline-offset-4">
                  Open buyer feed
                </Link>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Footer CTA */}
      {step !== 3 && (
        <footer className="flex gap-2 border-t bg-background p-4">
          {step === 4 ? (
            <>
              <Button variant="outline" className="flex-1" onClick={() => setStep(1)}>
                <Pencil /> Edit prompt
              </Button>
              <Button className="flex-1" onClick={() => setPublished(true)} disabled={published}>
                {published ? <Check /> : <Rocket />}
                {published ? "Published" : "Approve & publish"}
              </Button>
            </>
          ) : (
            <Button className="w-full" size="lg" onClick={() => setStep((s) => s + 1)}>
              {step === 0 && "Continue"}
              {step === 1 && "Use this concept"}
              {step === 2 && (
                <>
                  <Sparkles /> Generate game
                </>
              )}
            </Button>
          )}
        </footer>
      )}
    </PhoneFrame>
  )
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-muted-foreground">{k}</span>
      <span className="text-right font-medium">{v}</span>
    </div>
  )
}

function Generating({ templateName, onDone }: { templateName: string; onDone: () => void }) {
  const [done, setDone] = useState(0)
  const tasks = generationTasks(templateName)

  useEffect(() => {
    if (done >= tasks.length) {
      const t = setTimeout(onDone, 600)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => setDone((d) => d + 1), 900)
    return () => clearTimeout(t)
  }, [done, onDone, tasks.length])

  const pct = Math.round((done / tasks.length) * 100)

  return (
    <div className="flex h-full flex-col items-center gap-6 pt-6">
      <div className="relative flex size-28 items-center justify-center">
        <div className="absolute inset-0 animate-ping rounded-full bg-primary/20" />
        <div className="flex size-24 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Wand2 className="size-10" />
        </div>
      </div>
      <div className="text-center">
        <p className="text-lg font-semibold">Generating your game</p>
        <p className="text-sm text-muted-foreground">{templateName} · Codex build and test</p>
      </div>
      <div className="w-full space-y-1">
        <Progress value={pct} />
        <p className="text-right text-xs text-muted-foreground">{pct}%</p>
      </div>
      <ul className="w-full space-y-3">
        {tasks.map((task, i) => (
          <li key={task} className="flex items-center gap-3 text-sm">
            {i < done ? (
              <Check className="size-4 text-success" />
            ) : i === done ? (
              <Loader2 className="size-4 animate-spin text-primary" />
            ) : (
              <div className="size-4 rounded-full border" />
            )}
            <span className={cn(i > done && "text-muted-foreground")}>{task}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
