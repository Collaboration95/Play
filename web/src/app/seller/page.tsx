"use client"

import { Suspense, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import {
  ArrowRight,
  Check,
  ChevronLeft,
  Mic,
  MoreHorizontal,
  Pencil,
  Radio,
  Rocket,
  SendHorizontal,
  Sparkles,
  Store,
  Ticket,
  Play,
} from "lucide-react"

import { BottleFill, GameStage, GameVisual } from "@/components/game-visual"
import { PhoneFrame } from "@/components/phone-frame"
import { PlayablePreview } from "@/components/playable-preview"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { formatPrice, products, templates, type TemplateId } from "@/lib/mock-data"
import { cn } from "@/lib/utils"

/*
 * Chat-first Game Studio. The AI drives the flow and drops decision cards into the chat.
 * Stage -> harness call: survey answers -> POST /api/seller/suggest,
 * template pick / tweaks -> POST /api/seller/refine, setup card -> POST /api/seller/generate,
 * publish card -> POST /api/seller/publish.
 */
type Stage = 0 | 1 | 2 | 3 | 4 | 5

const survey = [
  {
    id: "goal",
    q: "What should this game do for you?",
    options: ["Show off a feature", "Drive sales this week", "Clear remaining stock", "Launch something new"],
  },
  {
    id: "audience",
    q: "Who are you trying to reach?",
    options: ["New shoppers", "My followers", "Bargain hunters"],
  },
]

const templateFit: Record<TemplateId, { fit: number; why: string }> = {
  "perfect-fill": { fit: 92, why: "Shoppers literally fill to 750ml." },
  "cap-toss": { fit: 41, why: "Better for colour variants." },
  "case-match": { fit: 28, why: "Better for compatibility." },
}

export default function SellerStudioPage() {
  return (
    <Suspense>
      <Studio />
    </Suspense>
  )
}

function Studio() {
  const params = useSearchParams()
  const initial = Math.min(5, Number(params.get("stage") ?? 0)) as Stage
  const [stage, setStage] = useState<Stage>(initial)
  const [answers, setAnswers] = useState<string[]>(initial > 0 ? ["Show off a feature", "New shoppers"] : [])
  const [template, setTemplate] = useState<TemplateId>("perfect-fill")
  const [cfg, setCfg] = useState({ duration: "20", difficulty: "easy", reward: true, value: "5", quantity: [100], win: [70] })
  const [run, setRun] = useState("7")
  const scroller = useRef<HTMLDivElement>(null)
  const product = products[0]

  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: initial === stage ? "auto" : "smooth" })
  }, [stage, initial])

  useEffect(() => {
    if (stage !== 3) return
    const t = setTimeout(() => setStage(4), 3600)
    return () => clearTimeout(t)
  }, [stage])

  return (
    <PhoneFrame className="bg-neutral-50">
      {/* Header: product context stays pinned */}
      <header className="border-b bg-background px-2 pt-3 pb-2">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" asChild className="text-primary hover:text-primary">
            <Link href="/seller/library" aria-label="Back to product library">
              <ChevronLeft className="size-5" />
            </Link>
          </Button>
          <div className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Sparkles className="size-4" />
          </div>
          <div className="ml-1 flex-1">
            <p className="text-sm font-semibold">Game Studio AI</p>
            <p className="text-xs text-muted-foreground">Seller Centre · {product.productName}</p>
          </div>
          <Button variant="ghost" size="icon" aria-label="More">
            <MoreHorizontal className="size-5" />
          </Button>
        </div>
      </header>

      <div ref={scroller} className="no-scrollbar flex-1 space-y-4 overflow-y-auto px-3 py-4">
        {/* Product context card */}
        <div className="mx-auto flex w-fit items-center gap-2 rounded-full border bg-background py-1 pr-3 pl-1 text-xs shadow-xs">
          <span className="flex size-7 items-center justify-center overflow-hidden rounded-full bg-sky-100">
            <span className="scale-[0.45]">
              <BottleFill level={70} size="xs" />
            </span>
          </span>
          <span className="font-medium">{product.productName}</span>
          <span className="font-semibold text-primary">{formatPrice(product.price)}</span>
        </div>

        <Ai>
          Hi! Let&apos;s turn your <b>{product.productName}</b> into a playable game. Two quick questions first.
        </Ai>

        <SurveyCard
          done={stage > 0}
          answers={answers}
          onDone={(a) => {
            setAnswers(a)
            setStage(1)
          }}
        />

        {stage >= 1 && (
          <>
            <Me>
              {answers[0]} · {answers[1]}
            </Me>
            <Ai>
              Your listing says <b>750ml capacity</b>, so I&apos;d make shoppers notice it. Here are games from your
              library that fit:
            </Ai>
            <TemplatePicker
              selected={stage > 1 ? template : null}
              onPick={(t) => {
                setTemplate(t)
                setStage(2)
              }}
            />
          </>
        )}

        {stage >= 2 && (
          <>
            <Me>Let&apos;s go with {templates.find((t) => t.id === template)!.name}</Me>
            <Ai>Great pick. I&apos;ve pre-filled the setup. Change anything, then I&apos;ll build it.</Ai>
            <SetupCard cfg={cfg} setCfg={setCfg} locked={stage > 2} onGenerate={() => setStage(3)} />
          </>
        )}

        {stage >= 3 && (
          <>
            {stage === 3 ? (
              <Ai>
                <GeneratingCard />
              </Ai>
            ) : (
              <Ai>
                <span className="flex items-center gap-1.5">
                  <Check className="size-4 text-success" /> Built and tested: 12/12 checks passed. Try it:
                </span>
              </Ai>
            )}
          </>
        )}

        {stage >= 4 && (
          <>
            <PlayablePreview duration={Number(cfg.duration)} className="ml-10 h-[300px]" />
            <PublishCard
              run={run}
              setRun={setRun}
              cfg={cfg}
              locked={stage > 4}
              onPublish={() => setStage(5)}
              onTweak={() => setStage(2)}
            />
          </>
        )}

        {stage >= 5 && (
          <>
            <Me>Publish it</Me>
            <Ai>
              <span className="block">
                🎉 <b>Perfect Fill</b> is live in the playable feed for {run} days.
              </span>
              <span className="mt-2 flex gap-2">
                <Button asChild size="sm" className="rounded-full">
                  <Link href="/buyer">
                    See it in the feed <ArrowRight />
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline" className="rounded-full">
                  <Link href="/seller/library">Back to library</Link>
                </Button>
              </span>
            </Ai>
          </>
        )}
      </div>

      {/* Composer: free text always works alongside the cards (POST /api/seller/refine) */}
      <footer className="space-y-2 border-t bg-background px-3 pt-2 pb-4">
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {(stage < 2
            ? ["Suggest something fun", "Make it 15s"]
            : ["Make it harder", "Use brand colours", "Switch to Cap Toss"]
          ).map((s) => (
            <Button key={s} variant="outline" size="sm" className="shrink-0 rounded-full text-xs">
              {s}
            </Button>
          ))}
        </div>
        <InputGroup className="h-11 rounded-full">
          <InputGroupInput placeholder="Message Game Studio AI..." />
          <InputGroupAddon align="inline-end">
            <InputGroupButton size="icon-xs" variant="ghost" aria-label="Speak">
              <Mic />
            </InputGroupButton>
            <InputGroupButton size="icon-xs" className="rounded-full bg-primary text-primary-foreground" aria-label="Send">
              <SendHorizontal />
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </footer>
    </PhoneFrame>
  )
}

/* ---------- chat primitives ---------- */

function Ai({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
        <Sparkles className="size-4" />
      </div>
      <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-background px-3 py-2 text-sm shadow-xs ring-1 ring-border">
        {children}
      </div>
    </div>
  )
}

function Me({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[80%] rounded-2xl rounded-tr-sm bg-primary px-3 py-2 text-sm text-primary-foreground">
        {children}
      </div>
    </div>
  )
}

function CardShell({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("ml-10", className)}>{children}</div>
}

/* ---------- survey card (-> /suggest) ---------- */

function SurveyCard({
  done,
  answers,
  onDone,
}: {
  done: boolean
  answers: string[]
  onDone: (a: string[]) => void
}) {
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<string[]>([])
  const q = survey[Math.min(i, survey.length - 1)]

  if (done) {
    return (
      <CardShell>
        <Card className="gap-1 rounded-2xl py-3 opacity-80">
          <CardContent className="space-y-1 px-4 text-xs">
            {survey.map((s, k) => (
              <p key={s.id} className="flex justify-between gap-2">
                <span className="text-muted-foreground">{s.q}</span>
                <span className="font-medium">{answers[k]}</span>
              </p>
            ))}
          </CardContent>
        </Card>
      </CardShell>
    )
  }

  return (
    <CardShell>
      <Card className="gap-3 rounded-2xl py-4">
        <CardHeader className="px-4">
          <div className="flex items-center justify-between">
            <Badge variant="secondary" className="text-[10px]">
              Quick survey · {i + 1} of {survey.length}
            </Badge>
            <div className="flex gap-1">
              {survey.map((s, k) => (
                <span key={s.id} className={cn("h-1.5 w-5 rounded-full", k <= i ? "bg-primary" : "bg-muted")} />
              ))}
            </div>
          </div>
          <CardTitle className="pt-1 text-base">{q.q}</CardTitle>
        </CardHeader>
        <CardContent className="px-4">
          <RadioGroup
            value={picked[i] ?? ""}
            onValueChange={(v) => {
              const next = [...picked]
              next[i] = v
              setPicked(next)
              if (i < survey.length - 1) setTimeout(() => setI(i + 1), 250)
              else setTimeout(() => onDone(next), 250)
            }}
            className="gap-2"
          >
            {q.options.map((o) => (
              <Label
                key={o}
                htmlFor={`${q.id}-${o}`}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 font-normal",
                  picked[i] === o && "border-primary bg-accent"
                )}
              >
                <RadioGroupItem value={o} id={`${q.id}-${o}`} />
                {o}
              </Label>
            ))}
          </RadioGroup>
        </CardContent>
        <CardFooter className="justify-between px-4 text-xs text-muted-foreground">
          <span>Or just type your answer below</span>
          <button className="font-medium text-primary" onClick={() => (i < survey.length - 1 ? setI(i + 1) : onDone(picked))}>
            Skip
          </button>
        </CardFooter>
      </Card>
    </CardShell>
  )
}

/* ---------- template options from the library (-> /refine overrides.gameTemplate) ---------- */

function TemplatePicker({ selected, onPick }: { selected: TemplateId | null; onPick: (t: TemplateId) => void }) {
  return (
    <div className="no-scrollbar -mr-3 ml-10 flex snap-x gap-2 overflow-x-auto pr-3 pb-1">
      {templates.map((t) => {
        const fit = templateFit[t.id]
        const best = t.id === "perfect-fill"
        const isSel = selected === t.id
        return (
          <Card
            key={t.id}
            className={cn(
              "w-44 shrink-0 snap-start gap-0 overflow-hidden rounded-2xl py-0",
              best && "border-primary",
              selected && !isSel && "opacity-50"
            )}
          >
            <GameStage
              tone={t.id === "perfect-fill" ? "sky" : t.id === "cap-toss" ? "sunset" : "lilac"}
              className="h-28"
            >
              {best && <Badge className="absolute top-2 left-2 z-10 text-[10px]">Best fit</Badge>}
              <div className="flex h-full items-center justify-center">
                {t.id === "perfect-fill" ? (
                  <BottleFill level={55} size="xs" />
                ) : (
                  <div className="origin-center scale-[0.4]">
                    <GameVisual template={t.id} />
                  </div>
                )}
              </div>
            </GameStage>
            <CardContent className="space-y-1 px-3 pt-2">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold">{t.name}</p>
                <span className={cn("text-xs font-semibold", best ? "text-primary" : "text-muted-foreground")}>
                  {fit.fit}% fit
                </span>
              </div>
              <p className="text-xs text-muted-foreground">{fit.why}</p>
            </CardContent>
            <CardFooter className="px-3 pt-2 pb-3">
              <Button
                size="sm"
                variant={best ? "default" : "outline"}
                className="w-full rounded-full"
                disabled={!!selected}
                onClick={() => onPick(t.id)}
              >
                {isSel ? (
                  <>
                    <Check /> Chosen
                  </>
                ) : (
                  "Choose"
                )}
              </Button>
            </CardFooter>
          </Card>
        )
      })}
    </div>
  )
}

/* ---------- setup decision card (-> /generate) ---------- */

type Cfg = { duration: string; difficulty: string; reward: boolean; value: string; quantity: number[]; win: number[] }

function SetupCard({
  cfg,
  setCfg,
  locked,
  onGenerate,
}: {
  cfg: Cfg
  setCfg: (c: Cfg) => void
  locked: boolean
  onGenerate: () => void
}) {
  const toggle = "flex-1 data-[state=on]:border-primary data-[state=on]:bg-accent data-[state=on]:text-primary"
  return (
    <CardShell>
      <Card className={cn("gap-4 rounded-2xl py-4", locked && "pointer-events-none opacity-70")}>
        <CardHeader className="px-4">
          <CardTitle className="flex items-center gap-2 text-base">
            <Pencil className="size-4 text-primary" /> Game setup
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 px-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Duration</Label>
            <ToggleGroup type="single" variant="outline" size="sm" value={cfg.duration} onValueChange={(v) => v && setCfg({ ...cfg, duration: v })} className="w-full">
              {["15", "20", "30"].map((d) => (
                <ToggleGroupItem key={d} value={d} className={toggle}>{d}s</ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Difficulty</Label>
            <ToggleGroup type="single" variant="outline" size="sm" value={cfg.difficulty} onValueChange={(v) => v && setCfg({ ...cfg, difficulty: v })} className="w-full">
              {["easy", "medium", "hard"].map((d) => (
                <ToggleGroupItem key={d} value={d} className={cn(toggle, "capitalize")}>{d}</ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <div className="space-y-3 rounded-xl bg-accent/50 p-3">
            <div className="flex items-center justify-between">
              <Label className="flex items-center gap-1.5"><Ticket className="size-4 text-primary" /> Voucher reward</Label>
              <Switch checked={cfg.reward} onCheckedChange={(reward) => setCfg({ ...cfg, reward })} aria-label="Voucher reward" />
            </div>
            {cfg.reward && (
              <>
                <div className="flex items-center gap-2">
                  <Select value={cfg.value} onValueChange={(value) => setCfg({ ...cfg, value })}>
                    <SelectTrigger size="sm" className="w-28 bg-background"><SelectValue /></SelectTrigger>
                    <SelectContent>{["3", "5", "10"].map((v) => <SelectItem key={v} value={v}>RM{v} off</SelectItem>)}</SelectContent>
                  </Select>
                  <span className="text-xs text-muted-foreground">× {cfg.quantity[0]} =</span>
                  <span className="ml-auto text-sm font-bold text-primary">RM{Number(cfg.value) * cfg.quantity[0]} max</span>
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs"><span>Quantity</span><span className="font-semibold">{cfg.quantity[0]}</span></div>
                  <Slider value={cfg.quantity} onValueChange={(quantity) => setCfg({ ...cfg, quantity })} min={10} max={500} step={10} />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs"><span>Win at score</span><span className="font-semibold">{cfg.win[0]}+</span></div>
                  <Slider value={cfg.win} onValueChange={(win) => setCfg({ ...cfg, win })} min={0} max={100} step={5} />
                </div>
              </>
            )}
          </div>
        </CardContent>
        {!locked && (
          <CardFooter className="px-4">
            <Button className="h-11 w-full rounded-xl" onClick={onGenerate}>
              <Sparkles /> Build my game
            </Button>
          </CardFooter>
        )}
      </Card>
    </CardShell>
  )
}

/* ---------- generating (inline result of /generate) ---------- */

const genSteps = ["Configure template", "Apply product assets", "Test gameplay"]

function GeneratingCard() {
  const [done, setDone] = useState(0)
  useEffect(() => {
    if (done >= genSteps.length) return
    const t = setTimeout(() => setDone((d) => d + 1), 1100)
    return () => clearTimeout(t)
  }, [done])
  return (
    <span className="block w-56 space-y-2">
      <span className="block font-medium">Building your game...</span>
      {genSteps.map((s, i) => (
        <span key={s} className="flex items-center gap-2 text-xs">
          {i < done ? (
            <span className="flex size-4 items-center justify-center rounded-full bg-success text-white"><Check className="size-3" /></span>
          ) : i === done ? (
            <span className="size-4 animate-spin rounded-full border-2 border-sky-100 border-t-sky-500" />
          ) : (
            <span className="size-4 rounded-full border-2" />
          )}
          <span className={cn(i > done && "text-muted-foreground")}>{s}</span>
        </span>
      ))}
    </span>
  )
}

/* ---------- publish decision card (-> /publish) ---------- */

function PublishCard({
  run,
  setRun,
  cfg,
  locked,
  onPublish,
  onTweak,
}: {
  run: string
  setRun: (r: string) => void
  cfg: Cfg
  locked: boolean
  onPublish: () => void
  onTweak: () => void
}) {
  const [shop, setShop] = useState(true)
  return (
    <CardShell>
      <Card className={cn("gap-3 rounded-2xl py-4", locked && "pointer-events-none opacity-70")}>
        <CardHeader className="px-4">
          <CardTitle className="flex items-center gap-2 text-base">
            <Rocket className="size-4 text-primary" /> Ready to publish?
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 px-4 text-sm">
          <div className="space-y-1.5">
            <Label className="text-xs">Run for</Label>
            <ToggleGroup type="single" variant="outline" size="sm" value={run} onValueChange={(v) => v && setRun(v)} className="w-full">
              {["3", "7", "14"].map((d) => (
                <ToggleGroupItem key={d} value={d} className="flex-1 data-[state=on]:border-primary data-[state=on]:bg-accent data-[state=on]:text-primary">{d} days</ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <div className="space-y-2">
            <Label className="text-xs">Show it in</Label>
            <div className="flex items-center justify-between"><span className="flex items-center gap-2"><Play className="size-4" /> Playable feed</span><Switch checked disabled aria-label="Playable feed" /></div>
            <div className="flex items-center justify-between"><span className="flex items-center gap-2"><Store className="size-4" /> My shop page</span><Switch checked={shop} onCheckedChange={setShop} aria-label="My shop page" /></div>
            <div className="flex items-center justify-between text-muted-foreground"><span className="flex items-center gap-2"><Radio className="size-4" /> Live sessions <Badge variant="outline" className="text-[10px]">Future</Badge></span><Switch disabled aria-label="Live sessions" /></div>
          </div>
          {cfg.reward && (
            <p className="rounded-lg bg-muted px-3 py-2 text-xs">
              RM{cfg.value} × {cfg.quantity[0]} vouchers, win at {cfg.win[0]}+, 1 per shopper. Max spend{" "}
              <b>RM{Number(cfg.value) * cfg.quantity[0]}</b>. Simulated.
            </p>
          )}
        </CardContent>
        {!locked && (
          <CardFooter className="gap-2 px-4">
            <Button variant="outline" className="flex-1 rounded-xl" onClick={onTweak}>
              <Pencil /> Tweak
            </Button>
            <Button className="flex-1 rounded-xl" onClick={onPublish}>
              <Rocket /> Publish
            </Button>
          </CardFooter>
        )}
      </Card>
    </CardShell>
  )
}
