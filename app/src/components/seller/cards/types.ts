import type { CardAnswer, ChatCard } from "@/lib/contracts/chat-cards"

/** Shared props for every inline card. `onAnswer` sends the CardAnswer plus a human label for the seller bubble. */
export interface CardProps<C extends ChatCard> {
  card: C
  /** Set when the card was answered (locally or replayed by the server): render collapsed. */
  answered?: CardAnswer
  /** True for stale cards (not in the latest assistant turn) or while a turn is streaming. */
  disabled?: boolean
  onAnswer: (answer: CardAnswer, label: string) => void
}
