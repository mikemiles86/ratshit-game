export type DieValue = 1 | 2 | 3 | 4 | 5 | 6;

export type PlayerKind = "human" | "npc";

export type NpcProfile = "conservative" | "balanced" | "aggressive";

export interface PlayerState {
  id: string;
  name: string;
  kind: PlayerKind;
  npcProfile?: NpcProfile;
  totalScore: number;
  onBoard: boolean;
  connected: boolean;
  ready: boolean;
}

export interface TurnState {
  diceToRoll: number;
  lastRoll: DieValue[] | null;
  keptDice: DieValue[];
  turnScore: number;
  statusMessage: string | null;
}

export interface FinalRoundState {
  active: boolean;
  triggerPlayerId: string | null;
  completedPlayerIds: string[];
}

export interface GameLogEntry {
  id: string;
  at: number;
  message: string;
}

export interface MatchState {
  id: string;
  mode: "single" | "multiplayer";
  phase: "active" | "completed";
  players: PlayerState[];
  currentPlayerIndex: number;
  turn: TurnState;
  finalRound: FinalRoundState;
  winnerIds: string[];
  log: GameLogEntry[];
}

export interface ScoringSelection {
  indices: number[];
  dice: DieValue[];
  score: number;
}

export interface RollAnalysis {
  dice: DieValue[];
  hasScoringDice: boolean;
  validSelections: ScoringSelection[];
}

export interface ActionResult {
  ok: boolean;
  state: MatchState;
  error?: string;
}

export interface CreateMatchPlayer {
  id: string;
  name: string;
  kind: PlayerKind;
  npcProfile?: NpcProfile;
  connected?: boolean;
}

export interface RandomSource {
  next(): number;
}

export interface RulesAssumptions {
  // Ambiguity resolution: if a player selects >=3 of a kind, the score for that
  // value uses the "extended-of-a-kind" rule and does not downscore as singles.
  // Example: 4x1 scores 2000, not 1100.
  extendedOfKindIsMandatoryForSelectedCountAtLeastThree: true;
  // Ambiguity resolution: only listed combinations score; no bonus patterns.
  unlistedPatternsDisabledByDefault: true;
}

export const RULES_ASSUMPTIONS: RulesAssumptions = {
  extendedOfKindIsMandatoryForSelectedCountAtLeastThree: true,
  unlistedPatternsDisabledByDefault: true,
};
