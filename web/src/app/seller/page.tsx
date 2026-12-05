"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  Check,
  ChevronRight,
  Clock,
  Gift,
  Image as ImageIcon,
  Mic,
  Pencil,
  Play,
  Plus,
  Radio,
  Send,
  Sparkles,
  Store,
  Ticket,
  Timer,
  Hand,
  LayoutGrid,
  SlidersHorizontal,
  X,
} from "lucide-react"

import { BottleFill, GameStage, GameVisual } from "@/components/game-visual"
import { PhoneFrame } from "@/components/phone-frame"
import { StudioHeader, Stepper } from "@/components/studio-chrome"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupTextarea,
} from "@/components/ui/input-group"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "@/components/ui/item"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { formatPrice, products, templates, type TemplateId } from "@/lib/mock-data"
import { cn } from "@/lib/utils"

const STEPS = ["Product & goal", "Create with AI", "Customise", "Generating", "Ready"] as const

const durations = [15, 20, 30]
const difficulties = ["Easy", "Medium", "Hard"]

// Screens and field names follow seller-harness/API_CONTRACT.md (5-screen Seller Game Studio).
export default function SellerStudioPage() {
  const [step, setStep] = useState(0)
  const [goal, setGoal] = useState("Help shoppers discover its 750ml capacity.")
  const [prompt, setPrompt] = useState("Create a 20-second timing game. Tap to stop the water at 750ml.")
  const [duration, setDuration] = useState(20)
  const [difficulty, setDifficulty] = useState("Easy")
  const [reward, setReward] = useState({ on: true, value: "5", quantity: [100], minScore: [70] })
  const [failed, setFailed] = useState(false)
  const [genReady, setGenReady] = useState(false)
  const product = products[0]
  const back = () => setStep((s) => (s === 4 ? 2 : Math.max(0, s - 1)))

  const generate = () => {
    // Demo hook: /seller?demo=fail shows the API's valid:false path.
    setFailed(new URLSearchParams(window.location.search).get("demo") === "fail")
    setGenReady(false)
    setStep(3)
  }

  return (
    <PhoneFrame>
      <StudioHeader backHref={step === 0 ? "/seller/library" : undefined} onBack={back} />
      <Stepper steps={STEPS} current={step} />

      <main className="no-scrollbar flex-1 overflow-y-auto px-4 pb-4">
        {step === 0 && <ProductAndGoal goal={goal} setGoal={setGoal} />}
        {step === 1 && <CreateWithAI goal={goal} prompt={prompt} setPrompt={setPrompt} />}
        {step === 2 && (
          <Customise
            duration={duration}
            difficulty={difficulty}
            reward={reward}
            setReward={setReward}
            cycleDuration={() => setDuration((d) => durations[(durations.indexOf(d) + 1) % durations.length])}
            cycleDifficulty={() =>
              setDifficulty((d) => difficulties[(difficulties.indexOf(d) + 1) % difficulties.length])
            }
          />
        )}
        {step === 3 && (
          <Generating
            failed={failed}
            onDone={() => (failed ? setGenReady(true) : setStep(4))}
          />
        )}
        {step === 4 && (
          <Ready duration={duration} productName={product.productName} reward={reward} />
        )}
      </main>

      {step !== 4 && !(step === 3 && !genReady) && (
        <footer className="space-y-2 px-4 pt-2 pb-4">
          {step === 0 && (
            <Button size="lg" className="h-12 w-full rounded-xl text-base" onClick={() => setStep(1)}>
              Continue <ArrowRight />
            </Button>
          )}
          {step === 1 && (
            <Button size="lg" className="h-12 w-full rounded-xl text-base" onClick={() => setStep(2)}>
              Use this template <ArrowRight />
            </Button>
          )}
          {step === 2 && (
            <Button size="lg" className="h-12 w-full rounded-xl text-base" onClick={generate}>
              <Sparkles /> Create game
            </Button>
          )}
          {step === 3 && (
            <Button size="lg" className="h-12 w-full rounded-xl text-base" onClick={() => setStep(2)}>
              <Pencil /> Fix settings
            </Button>
          )}
        </footer>
      )}
    </PhoneFrame>
  )
}

/* ---------- Screen 1: product & goal (GET /api/products) ---------- */

function ProductAndGoal({ goal, setGoal }: { goal: string; setGoal: (g: string) => void }) {
  const p = products[0]
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold">What are you promoting?</h2>
        <p className="text-sm text-muted-foreground">Select a product and tell us your goal.</p>
      </div>

      <Item variant="outline" className="rounded-2xl border-2 border-primary p-3">
        <ItemMedia variant="image" className="size-24 items-center justify-center rounded-xl bg-gradient-to-b from-sky-50 to-sky-200">
          <BottleFill level={70} size="xs" />
        </ItemMedia>
        <ItemContent>
          <ItemTitle className="text-lg leading-tight font-bold">{p.productName}</ItemTitle>
          <p className="text-lg font-bold text-primary">{formatPrice(p.price)}</p>
          <Badge variant="secondary" className="bg-emerald-50 text-emerald-700">In my shop</Badge>
        </ItemContent>
        <ItemActions className="self-start">
          <span className="flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Check className="size-3.5" />
          </span>
        </ItemActions>
      </Item>
      <Button variant="outline" className="-mt-2 w-full rounded-xl">
        <Plus /> Choose another product
      </Button>

      <div className="space-y-2">
        <Label htmlFor="goal" className="text-lg font-bold">What is your goal?</Label>
        <InputGroup className="rounded-xl">
          <InputGroupTextarea
            id="goal"
            value={goal}
            maxLength={200}
            onChange={(e) => setGoal(e.target.value)}
            className="min-h-24 text-[15px]"
          />
          <InputGroupAddon align="block-end">
            <InputGroupButton variant="ghost" size="icon-xs" aria-label="Speak your goal">
              <Mic />
            </InputGroupButton>
            <span className="ml-auto text-xs text-muted-foreground">{goal.length}/200</span>
          </InputGroupAddon>
        </InputGroup>
        <div className="flex flex-wrap gap-2 pt-1">
          {["Show the 750ml capacity", "Drive sales this week", "Clear stock"].map((g) => (
            <Button key={g} variant="outline" size="sm" className="rounded-full" onClick={() => setGoal(g + ".")}>
              {g}
            </Button>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ---------- Screen 2: create with AI (POST /suggest, /refine) ---------- */

function CreateWithAI({
  goal,
  prompt,
  setPrompt,
}: {
  goal: string
  prompt: string
  setPrompt: (p: string) => void
}) {
  const p = products[0]
  const [editing, setEditing] = useState(false)
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold">Create with AI</h2>
        <p className="text-sm text-muted-foreground">Tell me the kind of game you want.</p>
      </div>

      <Card className="gap-0 overflow-hidden rounded-2xl py-0">
        <Item size="sm" className="rounded-none bg-muted/60 px-3">
          <ItemMedia variant="image" className="size-12 items-center justify-center rounded-lg bg-gradient-to-b from-sky-50 to-sky-200">
            <BottleFill level={70} size="xs" />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>{p.productName}</ItemTitle>
            <p className="text-sm font-semibold text-primary">{formatPrice(p.price)}</p>
          </ItemContent>
        </Item>
        <p className="bg-sky-50 px-4 py-3 text-sm text-sky-950">{goal}</p>
      </Card>

      <div className="flex gap-2">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
          <Sparkles className="size-4" />
        </div>
        <div className="flex-1 space-y-2">
          <p className="text-sm font-medium">Here is a game idea for you:</p>
          {editing ? (
            <InputGroup className="rounded-2xl">
              <InputGroupTextarea value={prompt} onChange={(e) => setPrompt(e.target.value)} className="min-h-20" />
              <InputGroupAddon align="block-end">
                <InputGroupButton size="xs" className="ml-auto" onClick={() => setEditing(false)}>
                  Save
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
          ) : (
            <div className="relative rounded-2xl rounded-tl-sm bg-accent p-3 pr-9 text-sm">
              {prompt}
              <Button
                variant="ghost"
                size="icon"
                className="absolute top-1 right-1 size-7"
                aria-label="Edit prompt"
                onClick={() => setEditing(true)}
              >
                <Pencil className="size-3.5" />
              </Button>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-semibold">Recommended template</p>
        <Item variant="outline" className="rounded-2xl border-primary/40 bg-accent/40 p-3">
          <ItemMedia variant="image" className="size-16 overflow-hidden rounded-xl">
            <GameStage className="size-16">
              <div className="flex h-full items-center justify-center">
                <BottleFill level={55} size="xs" />
              </div>
            </GameStage>
          </ItemMedia>
          <ItemContent>
            <ItemTitle className="text-base font-bold">
              Perfect Fill <Badge variant="outline" className="text-[10px]">750ml</Badge>
            </ItemTitle>
            <ItemDescription>A simple timing challenge to showcase capacity.</ItemDescription>
          </ItemContent>
          <ItemActions className="self-start">
            <span className="flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Check className="size-3.5" />
            </span>
          </ItemActions>
        </Item>
      </div>

      <InputGroup className="h-11 rounded-full">
        <InputGroupAddon>
          <Sparkles className="text-primary" />
        </InputGroupAddon>
        <InputGroupInput placeholder="Modify or add details..." />
        <InputGroupAddon align="inline-end">
          <InputGroupButton size="icon-xs" variant="ghost" aria-label="Speak">
            <Mic />
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      <p className="-mt-3 text-center text-xs text-muted-foreground">
        Try &ldquo;Switch to Cap Toss&rdquo; or &ldquo;make it 15 seconds&rdquo;
      </p>
    </div>
  )
}

/* ---------- Screen 3: choose & customise (POST /generate overrides + reward) ---------- */

type RewardState = { on: boolean; value: string; quantity: number[]; minScore: number[] }

function Customise({
  duration,
  difficulty,
  reward,
  setReward,
  cycleDuration,
  cycleDifficulty,
}: {
  duration: number
  difficulty: string
  reward: RewardState
  setReward: (r: RewardState) => void
  cycleDuration: () => void
  cycleDifficulty: () => void
}) {
  const [template, setTemplate] = useState<TemplateId>("perfect-fill")
  const rows = [
    { icon: Clock, label: "Duration", value: `${duration} seconds`, onClick: cycleDuration },
    { icon: BarChart3, label: "Difficulty", value: difficulty, onClick: cycleDifficulty },
    { icon: ImageIcon, label: "Product", value: "750ml Water Bottle" },
  ]
  const maxSubsidy = Number(reward.value) * reward.quantity[0]
  return (
    <div className="space-y-5">
      <GameStage className="h-48 rounded-2xl">
        <Badge className="absolute top-3 left-3 z-10 rounded-full bg-white px-3 text-sm font-extrabold text-primary shadow">
          {templates.find((t) => t.id === template)!.name}
        </Badge>
        <div className="flex h-full flex-col items-center justify-center pt-4">
          {template === "perfect-fill" ? <BottleFill level={60} size="sm" /> : <div className="scale-75"><GameVisual template={template} /></div>}
          <Button
            size="icon"
            aria-label="Play template demo"
            className="absolute top-1/2 left-1/2 size-14 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-900/70 hover:bg-sky-900/80"
          >
            <Play className="size-6 fill-white" />
          </Button>
        </div>
      </GameStage>

      <ToggleGroup
        type="single"
        variant="outline"
        value={template}
        onValueChange={(v) => v && setTemplate(v as TemplateId)}
        className="w-full"
      >
        {templates.map((t) => (
          <ToggleGroupItem
            key={t.id}
            value={t.id}
            className="flex-1 text-xs data-[state=on]:border-primary data-[state=on]:bg-accent data-[state=on]:text-primary"
          >
            {t.name}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <div className="space-y-2">
        <h2 className="text-xl font-bold">Customise your game</h2>
        <ItemGroup className="rounded-2xl border">
          {rows.map((r, i) => (
            <div key={r.label}>
              {i > 0 && <ItemSeparator />}
              <Item asChild size="sm" className="rounded-none px-4 py-3">
                <button onClick={r.onClick} className="w-full text-left">
                  <ItemMedia variant="icon" className="border-0 bg-transparent">
                    <r.icon className="size-5" />
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle className="font-semibold">{r.label}</ItemTitle>
                  </ItemContent>
                  <ItemActions className="text-sm">
                    {r.value}
                    <ChevronRight className="size-4 text-muted-foreground" />
                  </ItemActions>
                </button>
              </Item>
            </div>
          ))}
          <ItemSeparator />
          <Item size="sm" className="rounded-none px-4 py-3">
            <ItemMedia variant="icon" className="border-0 bg-transparent">
              <Ticket className="size-5" />
            </ItemMedia>
            <ItemContent>
              <ItemTitle className="font-semibold">
                Reward <span className="font-normal text-muted-foreground">(optional)</span>
              </ItemTitle>
            </ItemContent>
            <ItemActions>
              <Switch
                aria-label="Attach voucher"
                checked={reward.on}
                onCheckedChange={(on) => setReward({ ...reward, on })}
              />
            </ItemActions>
          </Item>
          {reward.on && (
            <div className="space-y-4 border-t bg-accent/30 px-4 py-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Voucher</Label>
                  <Select value={reward.value} onValueChange={(value) => setReward({ ...reward, value })}>
                    <SelectTrigger className="w-full bg-background"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {["3", "5", "10"].map((v) => <SelectItem key={v} value={v}>RM{v} off</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Max spend</Label>
                  <div className="flex h-9 items-center rounded-md border bg-background px-3 text-sm font-bold text-primary">
                    RM{maxSubsidy}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <Label className="text-xs">Quantity</Label>
                  <span className="font-semibold">{reward.quantity[0]} vouchers</span>
                </div>
                <Slider value={reward.quantity} onValueChange={(quantity) => setReward({ ...reward, quantity })} min={10} max={500} step={10} />
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <Label className="text-xs">Win at score</Label>
                  <span className="font-semibold">{reward.minScore[0]}+ / 100</span>
                </div>
                <Slider value={reward.minScore} onValueChange={(minScore) => setReward({ ...reward, minScore })} min={0} max={100} step={5} />
              </div>
              <p className="text-xs text-muted-foreground">Simulated voucher, shown to shoppers before they play.</p>
            </div>
          )}
        </ItemGroup>
      </div>
    </div>
  )
}

/* ---------- Screen 4: generating (POST /generate -> GenerationResult) ---------- */

const genTasks = [
  { title: "Configure template", desc: "Set duration, difficulty and rules" },
  { title: "Apply product assets", desc: "Use your product image and branding" },
  { title: "Test gameplay", desc: "Ensure it is fun and ready to publish" },
]

function Generating({ failed, onDone }: { failed: boolean; onDone: () => void }) {
  const [done, setDone] = useState(0)
  const failAt = failed ? 1 : -1
  const finished = done >= genTasks.length || (failed && done > failAt)

  useEffect(() => {
    if (finished) {
      const t = setTimeout(onDone, failed ? 0 : 700)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => setDone((d) => d + 1), 1100)
    return () => clearTimeout(t)
  }, [done, finished, failed, onDone])

  const status = (i: number) =>
    failed && i >= failAt && done > failAt ? "failed" : i < done ? "passed" : i === done ? "running" : "pending"

  return (
    <div className="space-y-5 pt-2">
      <div className="relative mx-auto flex size-48 items-center justify-center rounded-full bg-gradient-to-b from-sky-50 to-violet-50">
        <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="50" cy="50" r="46" className="fill-none stroke-sky-100" strokeWidth="3" />
          <circle
            cx="50"
            cy="50"
            r="46"
            pathLength={100}
            strokeDasharray={`${(Math.min(done + 0.5, 3) / 3) * 100} 100`}
            className={cn("fill-none transition-all duration-700", finished && failed ? "stroke-destructive" : "stroke-sky-500")}
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
        <BottleFill level={30 + done * 20} size="sm" />
      </div>
      <div className="text-center">
        <h2 className="text-xl font-bold">{finished && failed ? "We couldn't finish your game" : "Generating your game..."}</h2>
        <p className="text-sm text-muted-foreground">
          {finished && failed
            ? "A check failed. Fix the setting below and try again."
            : "Creating a playable experience for your 750ml Water Bottle."}
        </p>
      </div>
      <ItemGroup className="rounded-2xl border">
        {genTasks.map((t, i) => {
          const st = status(i)
          return (
            <div key={t.title}>
              {i > 0 && <ItemSeparator />}
              <Item size="sm" className="px-4">
                <ItemMedia>
                  {st === "passed" ? (
                    <span className="flex size-6 items-center justify-center rounded-full bg-success text-white"><Check className="size-4" /></span>
                  ) : st === "failed" ? (
                    <span className="flex size-6 items-center justify-center rounded-full bg-destructive text-white"><X className="size-4" /></span>
                  ) : st === "running" ? (
                    <span className="size-6 animate-spin rounded-full border-[3px] border-sky-100 border-t-sky-500" />
                  ) : (
                    <span className="size-6 rounded-full border-2" />
                  )}
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>{t.title}</ItemTitle>
                  <ItemDescription>
                    {st === "failed" && i === failAt
                      ? "Invalid simulated reward value, quantity or score threshold."
                      : st === "failed"
                        ? "Blocked by failed configuration or asset checks."
                        : t.desc}
                  </ItemDescription>
                </ItemContent>
              </Item>
            </div>
          )
        })}
      </ItemGroup>
    </div>
  )
}

/* ---------- Screen 5: ready (preview, POST /publish, Edit prompt -> /refine) ---------- */

function Ready({
  duration,
  productName,
  reward,
}: {
  duration: number
  productName: string
  reward: RewardState
}) {
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [run, setRun] = useState("7")
  const [placements, setPlacements] = useState({ feed: true, shop: true, live: false })
  const [perShopper, setPerShopper] = useState("1")
  const [daily, setDaily] = useState("25")
  const [published, setPublished] = useState(false)

  if (published) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 pt-10 text-center">
        <div className="flex size-20 items-center justify-center rounded-full bg-accent text-primary">
          <Send className="size-9" />
        </div>
        <div>
          <h2 className="text-xl font-bold">Published to the playable feed</h2>
          <p className="text-sm text-muted-foreground">Perfect Fill for {productName} is live for {run} days.</p>
        </div>
        <Button asChild size="lg" className="h-12 w-full rounded-xl">
          <Link href="/buyer">Open buyer feed <ArrowRight /></Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-xl font-bold">Your game is ready!</h2>
        <p className="text-sm text-muted-foreground">Test it below before publishing.</p>
      </div>
      <PlayablePreview duration={duration} />
      <button
        onClick={() => setOptionsOpen(true)}
        className="flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left"
      >
        <SlidersHorizontal className="size-5 text-primary" />
        <div className="flex-1 text-sm">
          <p className="font-semibold">Publish options</p>
          <p className="text-xs text-muted-foreground">
            {run} days · feed + shop · {reward.on ? `RM${reward.value} × ${reward.quantity[0]}, win at ${reward.minScore[0]}+` : "no reward"}
          </p>
        </div>
        <ChevronRight className="size-4 text-muted-foreground" />
      </button>
      <Button size="lg" className="h-12 w-full rounded-xl text-base" onClick={() => setPublished(true)}>
        <Send /> Publish to playable feed
      </Button>
      <Button variant="outline" size="lg" className="h-11 w-full rounded-xl">
        <Pencil /> Edit prompt
      </Button>

      <Sheet open={optionsOpen} onOpenChange={setOptionsOpen}>
        <SheetContent side="bottom" className="mx-auto max-w-[390px] gap-0 rounded-t-3xl">
          <SheetHeader>
            <SheetTitle>Publish options</SheetTitle>
            <SheetDescription>Where it runs and how vouchers are capped.</SheetDescription>
          </SheetHeader>
          <div className="space-y-5 px-4 pb-6">
            <div className="space-y-2">
              <Label className="flex items-center gap-2"><CalendarDays className="size-4 text-primary" /> Campaign run</Label>
              <ToggleGroup type="single" variant="outline" value={run} onValueChange={(v) => v && setRun(v)} className="w-full">
                {["3", "7", "14"].map((d) => (
                  <ToggleGroupItem key={d} value={d} className="flex-1 data-[state=on]:border-primary data-[state=on]:bg-accent data-[state=on]:text-primary">
                    {d} days
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
            <div className="space-y-1">
              <Label className="flex items-center gap-2"><LayoutGrid className="size-4 text-primary" /> Placement</Label>
              {[
                { key: "feed" as const, icon: Play, title: "Playable feed", locked: true },
                { key: "shop" as const, icon: Store, title: "My shop page" },
                { key: "live" as const, icon: Radio, title: "Live sessions", soon: true },
              ].map((p) => (
                <Item key={p.key} size="sm" className="px-0 py-1.5">
                  <ItemMedia variant="icon"><p.icon /></ItemMedia>
                  <ItemContent>
                    <ItemTitle>
                      {p.title}
                      {p.soon && <Badge variant="outline" className="text-[10px]">Future</Badge>}
                    </ItemTitle>
                  </ItemContent>
                  <ItemActions>
                    <Switch
                      aria-label={p.title}
                      checked={placements[p.key]}
                      disabled={p.locked || p.soon}
                      onCheckedChange={(v) => setPlacements((s) => ({ ...s, [p.key]: v }))}
                    />
                  </ItemActions>
                </Item>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="flex items-center gap-1 text-xs"><Gift className="size-3.5 text-primary" /> Per shopper</Label>
                <Select value={perShopper} onValueChange={setPerShopper}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>{["1", "2", "3"].map((v) => <SelectItem key={v} value={v}>{v} max</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Daily cap</Label>
                <Select value={daily} onValueChange={setDaily}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>{["10", "25", "50"].map((v) => <SelectItem key={v} value={v}>{v} per day</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <Button className="h-11 w-full rounded-xl" onClick={() => setOptionsOpen(false)}>Done</Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}

function PlayablePreview({ duration }: { duration: number }) {
  const TARGET = 75
  const [level, setLevel] = useState(0)
  const [state, setState] = useState<"idle" | "filling" | "stopped">("idle")
  const [score, setScore] = useState(0)
  const raf = useRef(0)
  const levelRef = useRef(0)

  const stop = useCallback(() => {
    cancelAnimationFrame(raf.current)
    setState("stopped")
    setScore(Math.round(Math.max(0, 100 - Math.abs(levelRef.current - TARGET) * 4)))
  }, [])

  useEffect(() => {
    if (state !== "filling") return
    const start = performance.now()
    const tick = (t: number) => {
      const next = Math.min(100, ((t - start) / 2600) * 100)
      levelRef.current = next
      setLevel(next)
      if (next >= 100) return stop()
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [state, stop])

  const onTap = () => {
    if (state === "idle") setState("filling")
    else if (state === "filling") stop()
    else {
      setLevel(0)
      setScore(0)
      setState("idle")
    }
  }

  return (
    <GameStage className="h-[380px] rounded-2xl">
      <div className="flex items-center justify-between p-3">
        <Badge className="h-8 rounded-full bg-sky-900/75 px-3 text-sm">Score <b className="ml-1 text-base">{score}</b></Badge>
        <Badge className="h-8 gap-1 rounded-full bg-sky-900/75 px-3 text-sm"><Timer className="size-4" /> {duration}s</Badge>
      </div>
      <div className="flex justify-center pt-2">
        <BottleFill level={level} target={TARGET} />
      </div>
      <Button
        onClick={onTap}
        size="lg"
        className="absolute bottom-4 left-1/2 h-12 -translate-x-1/2 rounded-full border-4 border-white bg-sky-700 px-6 text-base font-bold shadow-lg hover:bg-sky-800"
      >
        <Hand className="size-5" />
        {state === "idle" ? "Tap to start" : state === "filling" ? "Tap to stop!" : "Play again"}
      </Button>
    </GameStage>
  )
}

