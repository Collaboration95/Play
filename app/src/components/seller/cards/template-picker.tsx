"use client"

import { Check } from "lucide-react"

import { BottleFill, GameStage, GameVisual } from "@/components/game-visual"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import type { TemplatePickerCard as TemplatePickerCardT } from "@/lib/contracts/chat-cards"
import type { GameTemplate } from "@/lib/contracts/harness-types"
import { cn } from "@/lib/utils"

import type { CardProps } from "./types"

export const templateTone: Record<GameTemplate, "sky" | "sunset" | "lilac"> = {
  "perfect-fill": "sky",
  "cap-toss": "sunset",
  "case-match": "lilac",
}

export function TemplatePickerCard({ card, answered, disabled, onAnswer }: CardProps<TemplatePickerCardT>) {
  const selected = answered?.kind === "template_picker" ? answered.value : null
  return (
    <div className="no-scrollbar -mr-3 ml-10 flex snap-x gap-2 overflow-x-auto pr-3 pb-1">
      {card.options.map((t) => {
        const best = !!t.recommended
        const isSel = selected === t.value
        return (
          <Card
            key={t.value}
            className={cn(
              "w-44 shrink-0 snap-start gap-0 overflow-hidden rounded-2xl py-0",
              best && "border-primary",
              selected && !isSel && "opacity-50"
            )}
          >
            <GameStage tone={templateTone[t.value]} className="h-28">
              {best && <Badge className="absolute top-2 left-2 z-10 text-[10px]">Best fit</Badge>}
              <div className="flex h-full items-center justify-center">
                {t.value === "perfect-fill" ? (
                  <BottleFill level={55} size="xs" />
                ) : (
                  <div className="origin-center scale-[0.4]">
                    <GameVisual template={t.value} />
                  </div>
                )}
              </div>
            </GameStage>
            <CardContent className="space-y-1 px-3 pt-2">
              <div className="flex items-center justify-between gap-1">
                <p className="text-sm font-bold">{t.label}</p>
                <span className={cn("shrink-0 text-xs font-semibold", best ? "text-primary" : "text-muted-foreground")}>
                  {t.previewBadge}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">{t.hint ?? t.mechanic}</p>
            </CardContent>
            <CardFooter className="mt-auto px-3 pt-2 pb-3">
              <Button
                size="sm"
                variant={best ? "default" : "outline"}
                className="w-full rounded-full"
                disabled={!!selected || disabled}
                onClick={() =>
                  onAnswer(
                    { cardId: card.cardId, kind: "template_picker", value: t.value },
                    `Let's go with ${t.label}`
                  )
                }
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
