"use client"

import { useEffect, useRef, useState } from "react"
import { Check, ShoppingBag } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import type { FormCard as FormCardT, FormField } from "@/lib/contracts/chat-cards"
import type { ProductsResponse, UIProduct } from "@/lib/contracts/api"
import { formatPrice } from "@/lib/mock-data"
import { cn } from "@/lib/utils"

import { CardShell } from "../chat-primitives"
import { AnsweredSummary, Segmented } from "./shared"
import type { CardProps } from "./types"

type Field = FormCardT["fields"][number]
type Val = string | number | boolean | string[]
type Values = Record<string, Val | undefined>

const SWATCHES = ["#EE4D2D", "#F7A400", "#26AA99", "#0EA5E9", "#6366F1", "#EC4899", "#111827", "#FFFFFF"]
const HEX = /^#[0-9a-fA-F]{6}$/

function initial(fields: Field[]): Values {
  const v: Values = {}
  for (const f of fields) {
    switch (f.type) {
      case "slider":
        v[f.key] = f.value ?? f.min
        break
      case "toggle":
        v[f.key] = f.value ?? false
        break
      case "product":
        v[f.key] = f.value ?? []
        break
      case "color":
        v[f.key] = f.value ?? "#EE4D2D"
        break
      default:
        v[f.key] = f.value
    }
  }
  return v
}

/** Returns an error message, or undefined when the field's value is acceptable. */
function check(f: Field, v: Val | undefined): string | undefined {
  const required = f.required ?? false
  const empty = v === undefined || v === "" || (Array.isArray(v) && v.length === 0)
  if (empty) return required ? "Required" : undefined
  if (f.type === "number" && typeof v === "number") {
    if (Number.isNaN(v)) return "Enter a number"
    if (f.min !== undefined && v < f.min) return `Min ${f.min}`
    if (f.max !== undefined && v > f.max) return `Max ${f.max}`
  }
  if (f.type === "color" && typeof v === "string" && !HEX.test(v)) return "Use a hex colour like #EE4D2D"
  if (f.type === "text" && typeof v === "string" && f.maxLength && v.length > f.maxLength) return `Max ${f.maxLength} characters`
  return undefined
}

function show(f: Field, v: Val | undefined, products: UIProduct[]): string {
  if (v === undefined || v === "") return "-"
  switch (f.type) {
    case "toggle":
      return v ? "On" : "Off"
    case "segmented":
      return f.options.find((o) => o.value === v)?.label ?? String(v)
    case "product":
      return (v as string[]).map((id) => products.find((p) => p.productId === id)?.productName ?? id).join(", ") || "-"
    case "number":
    case "slider":
      return `${v}${f.unit ? ` ${f.unit}` : ""}`
    default:
      return String(v)
  }
}

let productsCache: Promise<UIProduct[]> | null = null
function useProducts(needed: boolean) {
  const [list, setList] = useState<UIProduct[]>([])
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!needed) return
    let alive = true
    productsCache ??= fetch("/api/products").then((r) =>
      r.ok ? (r.json() as Promise<ProductsResponse>) : Promise.reject(new Error(String(r.status)))
    )
    productsCache
      .then((l) => alive && setList(l))
      .catch(() => {
        productsCache = null
        if (alive) setFailed(true)
      })
    return () => {
      alive = false
    }
  }, [needed])
  return { list, failed }
}

/** ask_customise: generic form. One submit sends every filled field as CardAnswer{kind:'form', values}. */
export function FormCard({ card, answered, disabled, onAnswer }: CardProps<FormCardT>) {
  const [values, setValues] = useState<Values>(() => initial(card.fields))
  const [tried, setTried] = useState(false)
  const sent = useRef(false)
  const { list: products, failed } = useProducts(card.fields.some((f) => f.type === "product"))

  if (answered && answered.kind === "form") {
    return (
      <AnsweredSummary
        title={card.title}
        rows={card.fields.map((f) => ({ label: f.label, value: show(f, answered.values[f.key], products) }))}
      />
    )
  }

  const errors = Object.fromEntries(card.fields.map((f) => [f.key, check(f, values[f.key])]))
  const invalid = Object.values(errors).some(Boolean)
  const set = (k: string, v: Val | undefined) => setValues((s) => ({ ...s, [k]: v }))

  const submit = () => {
    setTried(true)
    if (invalid || sent.current) return
    sent.current = true
    const out: Record<string, Val> = {}
    for (const f of card.fields) {
      let v = values[f.key]
      if (typeof v === "string") v = v.trim()
      if (v === undefined || v === "") continue
      out[f.key] = v
    }
    const label = card.fields
      .filter((f) => out[f.key] !== undefined)
      .map((f) => `${f.label}: ${show(f, out[f.key], products)}`)
      .join(" · ")
    onAnswer({ cardId: card.cardId, kind: "form", values: out }, label || card.submitLabel || "Done")
  }

  return (
    <CardShell>
      <Card className={cn("gap-3 rounded-2xl py-4 shadow-sm", disabled && "pointer-events-none opacity-70")}>
        <CardHeader className="px-4">
          <Badge variant="secondary" className="w-fit text-[10px]">
            Customise
          </Badge>
          <CardTitle className="pt-1 text-base">{card.title}</CardTitle>
          {card.body && <p className="text-xs text-muted-foreground">{card.body}</p>}
        </CardHeader>
        <CardContent className="space-y-4 px-4">
          {card.fields.map((f) => {
            const err = tried ? errors[f.key] : undefined
            return (
              <div key={f.key} className="space-y-2">
                {f.type !== "toggle" && (
                  <p className="flex items-baseline justify-between gap-2 text-xs font-medium">
                    <span>
                      {f.label}
                      {f.required && <span className="text-primary"> *</span>}
                    </span>
                    {f.type === "slider" && (
                      <span className="font-semibold tabular-nums">
                        {String(values[f.key])}
                        {f.unit ? ` ${f.unit}` : ""}
                      </span>
                    )}
                  </p>
                )}
                <FieldInput
                  cardId={card.cardId}
                  field={f}
                  value={values[f.key]}
                  onChange={(v) => set(f.key, v)}
                  products={products}
                  productsFailed={failed}
                  invalid={!!err}
                />
                {f.hint && !err && <p className="text-[11px] text-muted-foreground">{f.hint}</p>}
                {err && <p className="text-[11px] text-destructive">{err}</p>}
              </div>
            )
          })}
        </CardContent>
        <CardFooter className="px-4">
          <Button className="h-10 w-full rounded-xl" onClick={submit} disabled={tried && invalid}>
            {card.submitLabel ?? "Save"}
          </Button>
        </CardFooter>
      </Card>
    </CardShell>
  )
}

function FieldInput({
  cardId,
  field: f,
  value,
  onChange,
  products,
  productsFailed,
  invalid,
}: {
  cardId: string
  field: Field
  value: Val | undefined
  onChange: (v: Val | undefined) => void
  products: UIProduct[]
  productsFailed: boolean
  invalid: boolean
}) {
  switch (f.type) {
    case "text":
      return (
        <Input
          aria-label={f.label}
          aria-invalid={invalid || undefined}
          placeholder={f.placeholder}
          maxLength={f.maxLength}
          value={(value as string | undefined) ?? ""}
          onChange={(e) => onChange(e.target.value)}
          className="h-10 rounded-xl"
        />
      )
    case "number":
      return (
        <div className="flex items-center gap-2">
          <Input
            type="number"
            inputMode="decimal"
            aria-label={f.label}
            aria-invalid={invalid || undefined}
            min={f.min}
            max={f.max}
            step={f.step}
            value={value === undefined ? "" : String(value)}
            onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
            className="h-10 flex-1 rounded-xl"
          />
          {f.unit && <span className="text-xs text-muted-foreground">{f.unit}</span>}
        </div>
      )
    case "slider":
      return (
        <div className="space-y-1">
          <Slider
            value={[(value as number | undefined) ?? f.min]}
            min={f.min}
            max={f.max}
            step={f.step ?? 1}
            onValueChange={(a) => onChange(a[0])}
            aria-label={f.label}
          />
          <p className="flex justify-between text-[10px] text-muted-foreground tabular-nums">
            <span>
              {f.min}
              {f.unit ? ` ${f.unit}` : ""}
            </span>
            <span>
              {f.max}
              {f.unit ? ` ${f.unit}` : ""}
            </span>
          </p>
        </div>
      )
    case "segmented":
      return (
        <Segmented
          id={`${cardId}-${f.key}`}
          label={f.label}
          options={f.options}
          value={value as string | undefined}
          onChange={onChange}
        />
      )
    case "color":
      return <ColorPicker label={f.label} value={(value as string | undefined) ?? ""} onChange={onChange} invalid={invalid} />
    case "product":
      return (
        <ProductPicker
          field={f}
          value={(value as string[] | undefined) ?? []}
          onChange={onChange}
          products={products}
          failed={productsFailed}
        />
      )
    case "toggle":
      return (
        <label className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium">
            {f.label}
            {f.required && <span className="text-primary"> *</span>}
          </span>
          <Switch checked={!!value} onCheckedChange={(c) => onChange(c)} aria-label={f.label} />
        </label>
      )
  }
}

function ColorPicker({
  label,
  value,
  onChange,
  invalid,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  invalid: boolean
}) {
  const lower = value.toLowerCase()
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
        {SWATCHES.map((c) => {
          const on = c.toLowerCase() === lower
          return (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={c}
              onClick={() => onChange(c)}
              className={cn(
                "flex size-8 items-center justify-center rounded-full border shadow-xs transition-transform active:scale-90",
                on && "ring-2 ring-primary ring-offset-2"
              )}
              style={{ backgroundColor: c }}
            >
              {on && <Check className={cn("size-4", c === "#FFFFFF" ? "text-foreground" : "text-white")} />}
            </button>
          )
        })}
      </div>
      <div className="flex items-center gap-2">
        <span
          className="size-10 shrink-0 rounded-xl border"
          style={{ backgroundColor: HEX.test(value) ? value : "transparent" }}
          aria-hidden
        />
        <Input
          aria-label={`${label} hex`}
          aria-invalid={invalid || undefined}
          placeholder="#EE4D2D"
          value={value}
          maxLength={7}
          onChange={(e) => {
            const raw = e.target.value.trim()
            onChange(raw && !raw.startsWith("#") ? `#${raw}` : raw)
          }}
          className="h-10 flex-1 rounded-xl font-mono uppercase"
        />
      </div>
    </div>
  )
}

function ProductPicker({
  field,
  value,
  onChange,
  products,
  failed,
}: {
  field: Extract<FormField, { type: "product" }>
  value: string[]
  onChange: (v: string[]) => void
  products: UIProduct[]
  failed: boolean
}) {
  const list = field.productIds?.length ? products.filter((p) => field.productIds!.includes(p.productId)) : products
  if (failed) return <p className="text-xs text-destructive">Could not load products.</p>
  if (!products.length) return <p className="text-xs text-muted-foreground">Loading products...</p>
  if (!list.length) return <p className="text-xs text-muted-foreground">No matching products.</p>
  return (
    <div className="grid gap-2" role={field.multi ? "group" : "radiogroup"} aria-label={field.label}>
      {list.map((p) => {
        const on = value.includes(p.productId)
        return (
          <button
            key={p.productId}
            type="button"
            role={field.multi ? "checkbox" : "radio"}
            aria-checked={on}
            onClick={() =>
              onChange(
                field.multi ? (on ? value.filter((v) => v !== p.productId) : [...value, p.productId]) : [p.productId]
              )
            }
            className={cn(
              "flex items-center gap-3 rounded-xl border px-3 py-2 text-left text-sm",
              on && "border-primary bg-accent"
            )}
          >
            <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-base">
              {p.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.imageUrl} alt="" className="size-full object-cover" />
              ) : (
                (p.emoji ?? <ShoppingBag className="size-4 text-muted-foreground" />)
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{p.productName}</span>
              <span className="block text-xs font-semibold text-primary">{formatPrice(p.price)}</span>
            </span>
            <span
              className={cn(
                "flex size-4 shrink-0 items-center justify-center border",
                field.multi ? "rounded" : "rounded-full",
                on && "border-primary bg-primary text-primary-foreground"
              )}
            >
              {on && <Check className="size-3" />}
            </span>
          </button>
        )
      })}
    </div>
  )
}
