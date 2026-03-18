import { nanoid } from "nanoid";

import {
  ActionResult,
  CreateMatchPlayer,
  DieValue,
  MatchState,
  PlayerState,
  RandomSource,
  TurnState,
} from "@/lib/game/types";
import { analyzeRoll, scoreSelectedIndices } from "@/lib/game/scoring";

const MIN_TO_GET_ON_BOARD = 750;
const FINAL_ROUND_TARGET = 10_000;

const defaultRandom: RandomSource = {
  next: () => Math.random(),
};

const dieFromRandom = (random: RandomSource): DieValue => {
  return (Math.floor(random.next() * 6) + 1) as DieValue;
};

export const rollDice = (count: number, random: RandomSource = defaultRandom): DieValue[] => {
  const out: DieValue[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(dieFromRandom(random));
  }
  return out;
};

const emptyTurn = (): TurnState => ({
  diceToRoll: 6,
  lastRoll: null,
  keptDice: [],
  turnScore: 0,
  statusMessage: null,
});

const cloneState = (state: MatchState): MatchState => structuredClone(state);

const addLog = (state: MatchState, message: string): void => {
  state.log.unshift({
    id: nanoid(10),
    at: Date.now(),
    message,
  });

  if (state.log.length > 80) {
    state.log = state.log.slice(0, 80);
  }
};

const activePlayer = (state: MatchState): PlayerState => state.players[state.currentPlayerIndex];

const resolveFirstPlayerIndex = (
  players: CreateMatchPlayer[],
  random: RandomSource,
): number => {
  // Ambiguity resolution: players roll one die; highest starts. Ties reroll among tied players.
  let candidates = players.map((_, index) => index);

  while (candidates.length > 1) {
    let highest = 0;
    const nextRound: number[] = [];

    for (const idx of candidates) {
      const roll = dieFromRandom(random);
      if (roll > highest) {
        highest = roll;
        nextRound.length = 0;
        nextRound.push(idx);
      } else if (roll === highest) {
        nextRound.push(idx);
      }
    }

    candidates = nextRound;
  }

  return candidates[0] ?? 0;
};

export const createMatch = (
  id: string,
  mode: MatchState["mode"],
  players: CreateMatchPlayer[],
  random: RandomSource = defaultRandom,
): MatchState => {
  const firstPlayerIndex = resolveFirstPlayerIndex(players, random);
  const ordered = players.map((player): PlayerState => ({
    id: player.id,
    name: player.name,
    kind: player.kind,
    npcProfile: player.npcProfile,
    totalScore: 0,
    onBoard: false,
    connected: player.connected ?? true,
    ready: true,
  }));

  const state: MatchState = {
    id,
    mode,
    phase: "active",
    players: ordered,
    currentPlayerIndex: firstPlayerIndex,
    turn: emptyTurn(),
    finalRound: {
      active: false,
      triggerPlayerId: null,
      completedPlayerIds: [],
    },
    winnerIds: [],
    log: [],
  };

  addLog(state, `${activePlayer(state).name} won the opening roll and starts.`);
  return state;
};

const completeMatchIfFinalRoundDone = (state: MatchState, finishingPlayerId: string): boolean => {
  if (!state.finalRound.active || state.finalRound.triggerPlayerId === null) {
    return false;
  }

  if (
    finishingPlayerId !== state.finalRound.triggerPlayerId &&
    !state.finalRound.completedPlayerIds.includes(finishingPlayerId)
  ) {
    state.finalRound.completedPlayerIds.push(finishingPlayerId);
  }

  if (state.finalRound.completedPlayerIds.length < state.players.length - 1) {
    return false;
  }

  const highScore = Math.max(...state.players.map((player) => player.totalScore));
  const winnerIds = state.players
    .filter((player) => player.totalScore === highScore)
    .map((player) => player.id);

  state.phase = "completed";
  state.winnerIds = winnerIds;
  addLog(
    state,
    winnerIds.length === 1
      ? `${state.players.find((p) => p.id === winnerIds[0])?.name ?? "Unknown"} wins with ${highScore} points.`
      : `Tie game at ${highScore} points between ${winnerIds.length} players.`,
  );

  return true;
};

const advanceTurn = (state: MatchState): void => {
  state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
  state.turn = emptyTurn();
  addLog(state, `Turn: ${activePlayer(state).name}`);
};

const finishTurn = (state: MatchState, player: PlayerState, message: string): void => {
  addLog(state, message);

  if (completeMatchIfFinalRoundDone(state, player.id)) {
    return;
  }

  advanceTurn(state);
};

const ensurePlayerTurn = (state: MatchState, playerId: string): string | null => {
  if (state.phase !== "active") {
    return "Game is already complete.";
  }

  if (activePlayer(state).id !== playerId) {
    return "It is not your turn.";
  }

  return null;
};

export const applyRoll = (
  input: MatchState,
  playerId: string,
  random: RandomSource = defaultRandom,
): ActionResult => {
  const state = cloneState(input);
  const turnError = ensurePlayerTurn(state, playerId);
  if (turnError) {
    return { ok: false, state: input, error: turnError };
  }

  if (state.turn.lastRoll) {
    return {
      ok: false,
      state: input,
      error: "Keep at least one scoring die from the current roll before rolling again.",
    };
  }

  const roll = rollDice(state.turn.diceToRoll, random);
  const analysis = analyzeRoll(roll);

  if (!analysis.hasScoringDice) {
    state.turn.statusMessage = "Bust! You lose the turn's points.";
    finishTurn(state, activePlayer(state), `${activePlayer(state).name} busted and lost the turn subtotal.`);
    return { ok: true, state };
  }

  state.turn.lastRoll = roll;
  state.turn.statusMessage = `Rolled ${roll.join(", ")}. Choose scoring dice to keep.`;
  return { ok: true, state };
};

export const applyKeepDice = (
  input: MatchState,
  playerId: string,
  selectedIndices: number[],
): ActionResult => {
  const state = cloneState(input);
  const turnError = ensurePlayerTurn(state, playerId);
  if (turnError) {
    return { ok: false, state: input, error: turnError };
  }

  const lastRoll = state.turn.lastRoll;
  if (!lastRoll) {
    return { ok: false, state: input, error: "Roll before keeping dice." };
  }

  const score = scoreSelectedIndices(lastRoll, selectedIndices);
  if (score === null) {
    return {
      ok: false,
      state: input,
      error: "Invalid selection. Keep only valid scoring dice combinations.",
    };
  }

  const kept = selectedIndices.map((idx) => lastRoll[idx]);
  const remainingDice = lastRoll.filter((_, index) => !selectedIndices.includes(index));

  state.turn.keptDice.push(...kept);
  state.turn.turnScore += score;
  state.turn.lastRoll = null;
  state.turn.diceToRoll = remainingDice.length === 0 ? 6 : remainingDice.length;
  state.turn.statusMessage =
    remainingDice.length === 0
      ? `Hot dice! You can roll all 6 again. Turn subtotal: ${state.turn.turnScore}.`
      : `Kept ${kept.join(", ")} for ${score}. Turn subtotal: ${state.turn.turnScore}.`;

  return { ok: true, state };
};

export const applyBank = (input: MatchState, playerId: string): ActionResult => {
  const state = cloneState(input);
  const turnError = ensurePlayerTurn(state, playerId);
  if (turnError) {
    return { ok: false, state: input, error: turnError };
  }

  if (state.turn.lastRoll) {
    return {
      ok: false,
      state: input,
      error: "Select scoring dice from your current roll before banking.",
    };
  }

  const player = activePlayer(state);
  const turnScore = state.turn.turnScore;

  if (turnScore <= 0) {
    return { ok: false, state: input, error: "No turn points to bank yet." };
  }

  if (!player.onBoard && turnScore < MIN_TO_GET_ON_BOARD) {
    const msg = `${player.name} banked ${turnScore}, but needs 750 in one turn to get on the board.`;
    state.turn.statusMessage = "You need 750 in one turn to get on the board.";
    finishTurn(state, player, msg);
    return { ok: true, state };
  }

  player.totalScore += turnScore;
  if (!player.onBoard) {
    player.onBoard = true;
  }

  const scoreMsg = `${player.name} banked ${turnScore}. Total: ${player.totalScore}.`;
  addLog(state, scoreMsg);

  if (!state.finalRound.active && player.totalScore >= FINAL_ROUND_TARGET) {
    state.finalRound.active = true;
    state.finalRound.triggerPlayerId = player.id;
    state.finalRound.completedPlayerIds = [];
    addLog(state, `Final round begins! Everyone gets one final turn.`);
  }

  if (completeMatchIfFinalRoundDone(state, player.id)) {
    return { ok: true, state };
  }

  advanceTurn(state);
  return { ok: true, state };
};

export const canBank = (state: MatchState, playerId: string): { allowed: boolean; reason?: string } => {
  if (state.phase !== "active") {
    return { allowed: false, reason: "Game has ended." };
  }

  if (activePlayer(state).id !== playerId) {
    return { allowed: false, reason: "Not your turn." };
  }

  if (state.turn.lastRoll) {
    return { allowed: false, reason: "Keep scoring dice first." };
  }

  if (state.turn.turnScore <= 0) {
    return { allowed: false, reason: "Roll and keep scoring dice first." };
  }

  const player = activePlayer(state);
  if (!player.onBoard && state.turn.turnScore < MIN_TO_GET_ON_BOARD) {
    return { allowed: true, reason: "Will end turn, but still not on board (need 750 in one turn)." };
  }

  return { allowed: true };
};

export const getCurrentPlayer = (state: MatchState): PlayerState => activePlayer(state);

export const getScoreTally = (state: MatchState): string =>
  state.players
    .map((player) => `${player.name}: ${player.totalScore}${player.onBoard ? "" : " (not on board)"}`)
    .join(" | ");
