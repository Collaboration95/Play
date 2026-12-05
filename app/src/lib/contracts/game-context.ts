// Game context contract v1 (draft, 2026-12-05). Owner of runtime events: game layer (Guru).
// Plain JSON only: the same types travel in-process today and over postMessage later.

export const CONTRACT_VERSION = 1 as const;

// ---------- Static context ----------
// Campaign config is Raqmi's existing GamePackage (seller-harness/src/types.ts on feat/seller-harness),
// served by GET /api/feed. Games read it; they never define it. Per-template params live in
// GamePackage.gameConfig.templateParams, rules in seller-harness/src/templates.ts (paramRules).
import type { GamePackage, GameTemplate } from "./harness-types";

/** Published by the game layer, one per template. Used by Seller Studio, AI config and chat. */
export interface TemplateDescriptor {
  id: GameTemplate;
  version: string;                 // semver of the template code
  mechanic: string;                // one line, e.g. "Tap to stop the water at the target line"
  inputs: Array<"tap" | "drag" | "swipe" | "hold">;
  scoring: string;                 // plain words; must map to 0-100 (validator contract)
  deterministic: boolean;          // true if score = f(seed, templateParams, difficulty, inputs). Needed for server replay.
}

// ---------- Play session (server-issued, one per play; NOT the seller studio sessionId) ----------

export interface PlaySession {
  playId: string;                  // single use; same name as simulateGameplay(playId) in validator.ts
  packageId: string;               // GamePackage.id
  seed: number;                    // drives any randomness, so the server can replay
  issuedAt: string;                // ISO
  expiresAt: string;               // ISO, e.g. issuedAt + durationSeconds + 60s
  pkg: GamePackage;
}

// ---------- Runtime events (game -> host) ----------

export interface Envelope<T extends string, P> {
  v: typeof CONTRACT_VERSION;
  type: T;
  playId: string;
  seq: number;                     // 0,1,2... per session; host drops gaps/dupes
  t: number;                       // ms since game.started (0 before start)
  payload: P;
}

export type InputEvent = { t: number; kind: "tap" | "down" | "up" | "move"; x?: number; y?: number };

export type GameEvent =
  | Envelope<"game.ready", { template: GameTemplate; templateVersion: string }>
  | Envelope<"game.started", {}>
  | Envelope<"game.progress", { checkpoint: string; value?: number; label?: string }> // e.g. {checkpoint:"fill", value:610, label:"610ml"}; max ~4/sec
  | Envelope<"game.paused", { reason: "host" | "visibility" }>
  | Envelope<"game.resumed", {}>
  | Envelope<"game.ended", {
      outcome: "completed" | "timeout" | "quit"; // win is decided server-side: score >= reward.minScoreToWin
      score: number;                      // 0-100 integer, CLAIM only
      metrics: Record<string, number>;   // Perfect Fill: { stopValue, targetValue, errorPct }
      inputs: InputEvent[];               // full input log for server replay
      durationMs: number;
    }>
  | Envelope<"game.error", { code: string; message: string; fatal: boolean }>;

// ---------- Host commands (host -> game) ----------

export type HostCommand =
  | { v: 1; type: "host.init"; session: PlaySession }
  | { v: 1; type: "host.start" }
  | { v: 1; type: "host.pause" }
  | { v: 1; type: "host.resume" }
  | { v: 1; type: "host.reset"; session: PlaySession } // replay = new session
  | { v: 1; type: "host.hint"; hint: { id: string; label: string } } // from Decisions API, optional
  | { v: 1; type: "host.destroy" };

// ---------- What a template module implements (in-process transport) ----------

export interface GameModule {
  descriptor: TemplateDescriptor;
  mount(el: HTMLElement, emit: (e: GameEvent) => void): { send(cmd: HostCommand): void };
}

// ---------- Server verdict (the only source of truth for rewards) ----------

export interface CompleteRequest {
  playId: string;
  ended: Extract<GameEvent, { type: "game.ended" }>["payload"];
}

export interface CompleteResponse {
  playId: string;
  verifiedOutcome: "win" | "lose" | "rejected";
  verifiedScore: number;
  rejectReason?: "replay_mismatch" | "play_used" | "play_expired" | "too_fast" | "budget_exhausted" | "already_rewarded";
  reward?: { status: "issued" | "none"; voucherCode?: string; label?: string; simulated: true };
  tries?: { used: number; max: number; left: number };              // per buyer + package, after this verdict
  consolation?: { available: boolean; label: string; value: number }; // RM1 off after a miss; taking it ends the tries
}

// ---------- Snapshot for the chat layer (Raqmi) ----------

export interface GameContextSnapshot {
  v: typeof CONTRACT_VERSION;
  packageId: string;
  playId?: string;
  product: Pick<GamePackage, "productId" | "productName" | "productFeatures" | "price" | "currency" | "storefrontUrl">;
  game: { template: GameTemplate; mechanic: string; cueText: string; targetLabel: string; durationSeconds: number; minScoreToWin: number };
  phase: "idle" | "playing" | "paused" | "ended";
  live?: { elapsedMs: number; lastCheckpoint?: string; lastLabel?: string };
  result?: { claimedScore: number; verifiedScore?: number; metrics: Record<string, number> };
  reward?: { label: string; status: "pending" | "issued" | "none"; simulated: boolean }; // from CompleteResponse only
}
