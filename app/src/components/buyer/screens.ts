export const SCREENS = ["home", "feed", "feed-next", "peek", "rules", "playing", "win", "miss", "pdp"] as const
export type Screen = (typeof SCREENS)[number]
export const isScreen = (s: string): s is Screen => (SCREENS as readonly string[]).includes(s)
