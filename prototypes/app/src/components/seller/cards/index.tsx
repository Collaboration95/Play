"use client"

import type { ChatCard } from "@/lib/contracts/chat-cards"

import type { Plan } from "../plan"
import { CustomiseCard } from "./customise"
import { DecisionCard } from "./decision"
import { FormCard } from "./form"
import { McqCard } from "./mcq"
import { PlanCard } from "./plan-card"
import { PreviewCard } from "./preview"
import { ProgressCard } from "./progress"
import { QuestionnaireCard } from "./questionnaire"
import { SurveyCard } from "./survey"
import { TemplatePickerCard } from "./template-picker"
import type { CardProps } from "./types"

/** Renders any ChatCard by kind. */
export function ChatCardView(
  props: CardProps<ChatCard> & { latestPlan?: Plan | null; onEdit?: (text: string) => void; stale?: boolean }
) {
  const { card, onEdit, stale, ...rest } = props
  switch (card.kind) {
    case "survey":
      return <SurveyCard card={card} {...rest} />
    case "template_picker":
      return <TemplatePickerCard card={card} {...rest} />
    case "customise":
      return <CustomiseCard card={card} {...rest} />
    case "decision":
      return <DecisionCard card={card} {...rest} />
    case "mcq":
      return <McqCard card={card} {...rest} />
    case "questionnaire":
      return <QuestionnaireCard card={card} {...rest} />
    case "form":
      return <FormCard card={card} {...rest} />
    case "plan":
      return <PlanCard card={card} {...rest} />
    case "progress":
      return <ProgressCard card={card} />
    case "preview":
      return (
        <PreviewCard
          gamePackage={card.gamePackage}
          title={card.title}
          onEdit={onEdit}
          editDisabled={rest.disabled}
          stale={stale}
        />
      )
  }
}

export type { CardProps }
