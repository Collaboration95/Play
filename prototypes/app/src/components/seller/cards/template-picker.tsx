"use client"

import { motion } from "motion/react"
import { Check, Star } from "lucide-react"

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
    <div className="no-scrollbar -mr-3 ml-10 flex snap-x snap-mandatory gap-2 overflow-x-auto pr-3 pb-1" role="list" aria-label={card.title}>
      {card.options.map((t, i) => {
        const best = !!t.recommended
        const isSel = selected === t.value
        // The recommended card already wears "Best fit" on its art, so its badge line says why.
        const badge = best && /best fit/i.test(t.previewBadge) ? "Recommended" : t.previewBadge
        return (
          <motion.div
            key={t.value}
            role="listitem"
            className="w-44 shrink-0 snap-start"
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: selected && !isSel ? 0.5 : 1, y: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 380, damping: 32, delay: 0.06 + i * 0.07 }}
          >
            <Card
              className={cn(
                "h-full gap-0 overflow-hidden rounded-2xl py-0 shadow-sm",
                best && "border-primary ring-1 ring-primary/30",
                isSel && "ring-2 ring-primary"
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
              <CardContent className="flex-1 space-y-1 px-3 pt-2.5">
                <p className="truncate text-sm font-bold">{t.label}</p>
                <p
                  className={cn(
                    "flex items-center gap-1 truncate text-[11px] font-semibold",
                    best ? "text-primary" : "text-muted-foreground"
                  )}
                  title={badge}
                >
                  {best && <Star className="size-3 shrink-0 fill-current" />}
                  <span className="truncate">{badge}</span>
                </p>
                <p className="line-clamp-3 text-xs text-muted-foreground">{t.hint ?? t.mechanic}</p>
              </CardContent>
              <CardFooter className="mt-auto px-3 pt-2 pb-3">
                <Button
                  size="sm"
                  variant={best ? "default" : "outline"}
                  className="w-full rounded-full"
                  disabled={!!selected || disabled}
                  aria-label={`Choose ${t.label}`}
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
          </motion.div>
        )
      })}
    </div>
  )
}
