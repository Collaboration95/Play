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
} from "lucide-react"

import { BottleFill, GameStage } from "@/components/game-visual"
import { PhoneFrame } from "@/components/phone-frame"
import { StudioHeader, Stepper } from "@/components/studio-chrome"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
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
import { Progress } from "@/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { formatPrice, products } from "@/lib/mock-data"
import { cn } from "@/lib/utils"

const STEPS = ["Product & idea", "Customise", "Generate", "Publish"] as const

const durations = [15, 20, 30]
const difficulties = ["Easy", "Medium", "Hard"]

export default function SellerStudioPage() {
  const [step, setStep] = useState(0)
  const [goal, setGoal] = useState("Help shoppers discover its 750ml capacity.")
  const [duration, setDuration] = useState(20)
  const [difficulty, setDifficulty] = useState("Easy")
  const [rewardOn, setRewardOn] = useState(true)
  const [genReady, setGenReady] = useState(false)
  const product = products[0]

  return (
    <PhoneFrame>
      <StudioHeader
        backHref={step === 0 ? "/" : undefined}
        onBack={() => setStep((s) => Math.max(0, s - 1))}
      />
      <Stepper steps={STEPS} current={step} />

      <main className="no-scrollbar flex-1 overflow-y-auto px-4 pb-4">
        {step === 0 && <ProductAndIdea goal={goal} setGoal={setGoal} />}
        {step === 1 && (
          <Customise
            duration={duration}
            difficulty={difficulty}
            rewardOn={rewardOn}
            cycleDuration={() => setDuration((d) => durations[(durations.indexOf(d) + 1) % durations.length])}
            cycleDifficulty={() =>
              setDifficulty((d) => difficulties[(difficulties.indexOf(d) + 1) % difficulties.length])
            }
            toggleReward={() => setRewardOn((r) => !r)}
          />
        )}
        {step === 2 && <GenerateAndPreview duration={duration} onReady={() => setGenReady(true)} />}
        {step === 3 && <PublishSettings productName={product.productName} />}
      </main>

      {step < 3 && !(step === 2 && !genReady) && (
        <footer className="space-y-2 px-4 pt-2 pb-4">
          {step === 0 && (
            <Button size="lg" className="h-12 w-full rounded-xl text-base" onClick={() => setStep(1)}>
              Use this template <ArrowRight />
            </Button>
          )}
          {step === 1 && (
            <Button size="lg" className="h-12 w-full rounded-xl text-base" onClick={() => { setGenReady(false); setStep(2) }}>
              <Sparkles /> Create game
            </Button>
          )}
          {step === 2 && (
            <>
              <Button size="lg" className="h-12 w-full rounded-xl text-base" onClick={() => setStep(3)}>
                Looks good, set up publishing <ArrowRight />
              </Button>
              <Button variant="outline" size="lg" className="h-11 w-full rounded-xl" onClick={() => setStep(0)}>
                <Pencil /> Edit prompt
              </Button>
            </>
          )}
        </footer>
      )}
    </PhoneFrame>
  )
}

/* ---------- Step 1: product + one AI prompt ---------- */

function ProductAndIdea({ goal, setGoal }: { goal: string; setGoal: (g: string) => void }) {
  const p = products[0]
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold">What are you promoting?</h2>
        <p className="text-sm text-muted-foreground">Pick a product and tell AI your goal.</p>
      </div>

      <Item variant="outline" className="rounded-2xl border-2 border-primary p-3">
        <ItemMedia variant="image" className="size-20 items-center justify-center rounded-xl bg-gradient-to-b from-sky-50 to-sky-200">
          <BottleFill level={70} size="xs" />
        </ItemMedia>
        <ItemContent>
          <ItemTitle className="text-base leading-tight font-bold">{p.productName}</ItemTitle>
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
        <Label htmlFor="goal" className="text-base font-bold">What&apos;s your goal?</Label>
        <InputGroup className="rounded-xl">
          <InputGroupTextarea
            id="goal"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            className="min-h-16 text-[15px]"
          />
          <InputGroupAddon align="block-end">
            <InputGroupButton variant="ghost" size="icon-xs" aria-label="Speak">
              <Mic />
            </InputGroupButton>
            <span className="ml-auto text-xs text-muted-foreground">{goal.length}/200</span>
          </InputGroupAddon>
        </InputGroup>
      </div>

      <div className="flex gap-2">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
          <Sparkles className="size-4" />
        </div>
        <div className="flex-1 space-y-2">
          <p className="text-sm font-medium">Here is a game idea for you:</p>
          <div className="relative rounded-2xl rounded-tl-sm bg-accent p-3 pr-9 text-sm">
            Create a 20-second timing game. Tap to stop the water at 750ml.
            <Button variant="ghost" size="icon" className="absolute top-1 right-1 size-7" aria-label="Edit idea">
              <Pencil className="size-3.5" />
            </Button>
          </div>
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
            <ItemTitle className="text-base font-bold">Perfect Fill</ItemTitle>
            <ItemDescription>A simple timing challenge to showcase capacity.</ItemDescription>
          </ItemContent>
          <ItemActions className="self-start">
            <span className="flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Check className="size-3.5" />
            </span>
          </ItemActions>
        </Item>
        <div className="flex gap-2">
          <Badge variant="outline">Fit 92%</Badge>
          <Badge variant="outline">One tap</Badge>
          <Badge variant="outline">Shows 750ml</Badge>
        </div>
      </div>
    </div>
  )
}

/* ---------- Step 2: choose & customise ---------- */

function Customise({
  duration,
  difficulty,
  rewardOn,
  cycleDuration,
  cycleDifficulty,
  toggleReward,
}: {
  duration: number
  difficulty: string
  rewardOn: boolean
  cycleDuration: () => void
  cycleDifficulty: () => void
  toggleReward: () => void
}) {
  const rows = [
    { icon: Clock, label: "Duration", value: `${duration} seconds`, onClick: cycleDuration },
    { icon: BarChart3, label: "Difficulty", value: difficulty, onClick: cycleDifficulty },
    { icon: ImageIcon, label: "Product", value: "750ml Water Bottle" },
    {
      icon: Ticket,
      label: "Reward",
      hint: "(optional)",
      value: rewardOn ? (
        <Badge className="bg-accent text-primary">RM5 off voucher</Badge>
      ) : (
        "None"
      ),
      onClick: toggleReward,
    },
  ]
  return (
    <div className="space-y-5">
      <GameStage className="h-56 rounded-2xl">
        <Badge className="absolute top-3 left-3 z-10 rounded-full bg-white px-3 text-sm font-extrabold text-primary shadow">
          Perfect Fill
        </Badge>
        <div className="flex h-full flex-col items-center justify-center pt-6">
          <BottleFill level={60} size="sm" />
          <Button
            size="icon"
            aria-label="Play template demo"
            className="absolute top-1/2 left-1/2 size-14 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-900/70 hover:bg-sky-900/80"
          >
            <Play className="size-6 fill-white" />
          </Button>
        </div>
      </GameStage>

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
                    <ItemTitle className="font-semibold">
                      {r.label}
                      {r.hint && <span className="font-normal text-muted-foreground">{r.hint}</span>}
                    </ItemTitle>
                  </ItemContent>
                  <ItemActions className="text-sm">
                    {r.value}
                    <ChevronRight className="size-4 text-muted-foreground" />
                  </ItemActions>
                </button>
              </Item>
            </div>
          ))}
        </ItemGroup>
      </div>
    </div>
  )
}

/* ---------- Step 3: generate (loading) -> playable preview ---------- */

const genTasks = [
  { title: "Configure template", desc: "Set duration, difficulty and rules" },
  { title: "Apply product assets", desc: "Use your product image and branding" },
  { title: "Test gameplay", desc: "Ensure it is fun and ready to publish" },
]

function GenerateAndPreview({ duration, onReady }: { duration: number; onReady: () => void }) {
  const [done, setDone] = useState(0)
  const ready = done >= genTasks.length

  useEffect(() => {
    if (ready) {
      onReady()
      return
    }
    const t = setTimeout(() => setDone((d) => d + 1), 1100)
    return () => clearTimeout(t)
  }, [done, ready, onReady])

  if (!ready) {
    return (
      <div className="space-y-5 pt-2">
        <div className="relative mx-auto flex size-52 items-center justify-center rounded-full bg-gradient-to-b from-sky-50 to-violet-50">
          <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
            <circle cx="50" cy="50" r="46" className="fill-none stroke-sky-100" strokeWidth="3" />
            <circle
              cx="50"
              cy="50"
              r="46"
              pathLength={100}
              strokeDasharray={`${((done + 0.5) / genTasks.length) * 100} 100`}
              className="fill-none stroke-sky-500 transition-all duration-700"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
          <BottleFill level={30 + done * 20} size="sm" />
        </div>
        <div className="text-center">
          <h2 className="text-xl font-bold">Generating your game...</h2>
          <p className="text-sm text-muted-foreground">
            Creating a playable experience for your 750ml Water Bottle.
          </p>
        </div>
        <Progress value={((done + 0.5) / genTasks.length) * 100} />
        <ItemGroup className="rounded-2xl border">
          {genTasks.map((t, i) => (
            <div key={t.title}>
              {i > 0 && <ItemSeparator />}
              <Item size="sm" className="px-4">
                <ItemMedia>
                  {i < done ? (
                    <span className="flex size-6 items-center justify-center rounded-full bg-success text-white">
                      <Check className="size-4" />
                    </span>
                  ) : i === done ? (
                    <span className="size-6 animate-spin rounded-full border-[3px] border-sky-100 border-t-sky-500" />
                  ) : (
                    <span className="size-6 rounded-full border-2" />
                  )}
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>{t.title}</ItemTitle>
                  <ItemDescription>{t.desc}</ItemDescription>
                </ItemContent>
              </Item>
            </div>
          ))}
        </ItemGroup>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold">Your game is ready!</h2>
        <p className="text-sm text-muted-foreground">Play it below before publishing.</p>
      </div>
      <PlayablePreview duration={duration} />
      <div className="flex flex-wrap gap-2">
        <Badge variant="outline" className="gap-1 text-success"><Check className="size-3" /> 12/12 tests passed</Badge>
        <Badge variant="outline">Touch</Badge>
        <Badge variant="outline">Timer</Badge>
        <Badge variant="outline">Scoring</Badge>
      </div>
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

/* ---------- Step 4: publish settings ---------- */

function PublishSettings({ productName }: { productName: string }) {
  const [run, setRun] = useState("7")
  const [vouchers, setVouchers] = useState([100])
  const [value, setValue] = useState("5")
  const [perShopper, setPerShopper] = useState("1")
  const [daily, setDaily] = useState("25")
  const [placements, setPlacements] = useState({ feed: true, shop: true, live: false })
  const [published, setPublished] = useState(false)
  const budget = Number(value) * vouchers[0]

  if (published) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 pt-10 text-center">
        <div className="flex size-20 items-center justify-center rounded-full bg-accent text-primary">
          <Send className="size-9" />
        </div>
        <div>
          <h2 className="text-xl font-bold">Published to the playable feed</h2>
          <p className="text-sm text-muted-foreground">
            Perfect Fill for {productName} is live for {run} days.
          </p>
        </div>
        <Card className="w-full gap-2 py-4">
          <CardContent className="space-y-2 px-4 text-sm">
            <SummaryRow k="Placements" v={Object.entries(placements).filter(([, v]) => v).length + " surfaces"} />
            <SummaryRow k="Reward budget" v={`RM${budget} max (sample)`} />
            <SummaryRow k="Caps" v={`${perShopper}/shopper · ${daily}/day`} />
          </CardContent>
        </Card>
        <Button asChild size="lg" className="h-12 w-full rounded-xl">
          <Link href="/buyer">Open buyer feed <ArrowRight /></Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold">Publish settings</h2>
        <p className="text-sm text-muted-foreground">Decide where it runs and how much you spend.</p>
      </div>

      <Card className="gap-3 rounded-2xl py-4">
        <CardHeader className="px-4">
          <CardTitle className="flex items-center gap-2 text-sm"><CalendarDays className="size-4 text-primary" /> Campaign run</CardTitle>
        </CardHeader>
        <CardContent className="px-4">
          <ToggleGroup
            type="single"
            variant="outline"
            value={run}
            onValueChange={(v) => v && setRun(v)}
            className="w-full"
          >
            {["3", "7", "14"].map((d) => (
              <ToggleGroupItem
                key={d}
                value={d}
                className="flex-1 data-[state=on]:border-primary data-[state=on]:bg-accent data-[state=on]:text-primary"
              >
                {d} days
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <p className="mt-2 text-xs text-muted-foreground">Starts today, ends automatically.</p>
        </CardContent>
      </Card>

      <Card className="gap-1 rounded-2xl py-3">
        <CardHeader className="px-4">
          <CardTitle className="flex items-center gap-2 text-sm"><LayoutGrid className="size-4 text-primary" /> Placement</CardTitle>
        </CardHeader>
        <CardContent className="px-1">
          {[
            { key: "feed" as const, icon: Play, title: "Playable feed", desc: "Required for this demo", locked: true },
            { key: "shop" as const, icon: Store, title: "My shop page", desc: "Pinned game banner" },
            { key: "live" as const, icon: Radio, title: "Live sessions", desc: "Host-triggered moment", soon: true },
          ].map((p) => (
            <Item key={p.key} size="sm" className="py-2">
              <ItemMedia variant="icon"><p.icon /></ItemMedia>
              <ItemContent>
                <ItemTitle>
                  {p.title}
                  {p.soon && <Badge variant="outline" className="text-[10px]">Future</Badge>}
                </ItemTitle>
                <ItemDescription>{p.desc}</ItemDescription>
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
        </CardContent>
      </Card>

      <Card className="gap-3 rounded-2xl py-4">
        <CardHeader className="px-4">
          <CardTitle className="flex items-center gap-2 text-sm"><Gift className="size-4 text-primary" /> Voucher budget and caps</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 px-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Voucher value</Label>
              <Select value={value} onValueChange={setValue}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["3", "5", "10"].map((v) => <SelectItem key={v} value={v}>RM{v} off</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Per shopper</Label>
              <Select value={perShopper} onValueChange={setPerShopper}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["1", "2", "3"].map((v) => <SelectItem key={v} value={v}>{v} max</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <Label className="text-xs">Total vouchers</Label>
              <span className="font-semibold">{vouchers[0]}</span>
            </div>
            <Slider value={vouchers} onValueChange={setVouchers} min={20} max={500} step={10} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Daily cap</Label>
            <Select value={daily} onValueChange={setDaily}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {["10", "25", "50", "No cap"].map((v) => <SelectItem key={v} value={v}>{v === "No cap" ? v : `${v} per day`}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-accent px-3 py-2.5">
            <span className="text-sm text-accent-foreground">Max reward spend</span>
            <span className="text-lg font-bold text-primary">RM{budget}</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Game stays playable after vouchers run out. Simulated vouchers, demo only.
          </p>
        </CardContent>
      </Card>

      <Button size="lg" className="h-12 w-full rounded-xl text-base" onClick={() => setPublished(true)}>
        <Send /> Publish to playable feed
      </Button>
    </div>
  )
}

function SummaryRow({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground">{k}</span>
      <span className={cn("text-right font-medium")}>{v}</span>
    </div>
  )
}
