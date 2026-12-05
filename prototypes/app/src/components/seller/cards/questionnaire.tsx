"use client"

import { useRef, useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import type { QuestionnaireCard as QuestionnaireCardT, QuestionnaireQuestion } from "@/lib/contracts/chat-cards"
import { cn } from "@/lib/utils"

import { CardShell } from "../chat-primitives"
import { AnsweredSummary, labelsOf, OptionList } from "./shared"
import type { CardProps } from "./types"

type QAnswer = { values?: string[]; other?: string; text?: string }

function isFilled(q: QuestionnaireQuestion, a: QAnswer | undefined) {
  if (q.type === "text") return !!a?.text?.trim()
  return (a?.values?.length ?? 0) > 0 || !!a?.other?.trim()
}

function display(q: QuestionnaireQuestion, a: QAnswer | undefined) {
  if (!a) return ""
  if (q.type === "text") return a.text?.trim() ?? ""
  return [...labelsOf(q.options, a.values ?? []), ...(a.other?.trim() ? [a.other.trim()] : [])].join(", ")
}

/** ask_survey: several questions in one card, one submit. Required questions (default) must be answered. */
export function QuestionnaireCard({ card, answered, disabled, onAnswer }: CardProps<QuestionnaireCardT>) {
  const [answers, setAnswers] = useState<Record<string, QAnswer>>({})
  const [tried, setTried] = useState(false)
  const sent = useRef(false)

  if (answered && answered.kind === "questionnaire") {
    return (
      <AnsweredSummary
        title={card.title}
        rows={card.questions.map((q) => ({ label: q.label, value: display(q, answered.answers[q.id]) }))}
      />
    )
  }

  const missing = card.questions.filter((q) => (q.required ?? true) && !isFilled(q, answers[q.id]))
  const set = (id: string, patch: QAnswer) => setAnswers((a) => ({ ...a, [id]: { ...a[id], ...patch } }))

  const submit = () => {
    setTried(true)
    if (missing.length || sent.current) return
    sent.current = true
    const out: Record<string, QAnswer> = {}
    for (const q of card.questions) {
      const a = answers[q.id]
      if (!a || !isFilled(q, a)) continue
      if (q.type === "text") out[q.id] = { text: a.text!.trim() }
      else out[q.id] = { values: a.values ?? [], ...(a.other?.trim() ? { other: a.other.trim() } : {}) }
    }
    const label = card.questions
      .map((q) => display(q, out[q.id]))
      .filter(Boolean)
      .join(" · ")
    onAnswer({ cardId: card.cardId, kind: "questionnaire", answers: out }, label || "Done")
  }

  return (
    <CardShell>
      <Card className={cn("gap-3 rounded-2xl py-4 shadow-sm", disabled && "pointer-events-none opacity-70")}>
        <CardHeader className="px-4">
          <Badge variant="secondary" className="w-fit text-[10px]">
            {card.questions.length} quick questions
          </Badge>
          <CardTitle className="pt-1 text-base">{card.title}</CardTitle>
          {card.body && <p className="text-xs text-muted-foreground">{card.body}</p>}
        </CardHeader>
        <CardContent className="space-y-4 px-4">
          {card.questions.map((q, i) => {
            const a = answers[q.id] ?? {}
            const required = q.required ?? true
            const bad = tried && required && !isFilled(q, a)
            return (
              <fieldset key={q.id} className="space-y-2">
                <legend className="mb-2 text-sm font-medium">
                  <span className="text-primary">{i + 1}.</span> {q.label}
                  {!required && <span className="font-normal text-muted-foreground"> (optional)</span>}
                </legend>
                {q.type === "text" ? (
                  <Textarea
                    aria-label={q.label}
                    aria-invalid={bad || undefined}
                    placeholder={q.placeholder ?? "Type your answer..."}
                    value={a.text ?? ""}
                    onChange={(e) => set(q.id, { text: e.target.value })}
                    className="min-h-12 rounded-xl"
                  />
                ) : (
                  <>
                    <OptionList
                      id={`${card.cardId}-${q.id}`}
                      options={q.options ?? []}
                      mode={q.type}
                      value={a.values ?? []}
                      onChange={(v) => set(q.id, q.type === "single" ? { values: v, other: "" } : { values: v })}
                    />
                    {q.allowOther && (
                      <Input
                        aria-label={`${q.label}: other`}
                        placeholder="Something else..."
                        value={a.other ?? ""}
                        onChange={(e) =>
                          set(q.id, q.type === "single" && e.target.value.trim() ? { other: e.target.value, values: [] } : { other: e.target.value })
                        }
                        className="h-10 rounded-xl"
                      />
                    )}
                  </>
                )}
                {bad && <p className="text-[11px] text-destructive">Please answer this one.</p>}
              </fieldset>
            )
          })}
        </CardContent>
        <CardFooter className="flex-col gap-2 px-4">
          <Button className="h-10 w-full rounded-xl" onClick={submit} disabled={tried && missing.length > 0}>
            {card.submitLabel ?? "Submit"}
          </Button>
          {tried && missing.length > 0 && (
            <p className="text-[11px] text-muted-foreground">
              {missing.length} required {missing.length === 1 ? "question" : "questions"} left
            </p>
          )}
        </CardFooter>
      </Card>
    </CardShell>
  )
}
