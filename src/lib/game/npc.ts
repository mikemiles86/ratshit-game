import { analyzeRoll } from "@/lib/game/scoring";
import { applyBank, applyKeepDice, applyRoll, canBank, getCurrentPlayer } from "@/lib/game/engine";
import { MatchState, NpcProfile } from "@/lib/game/types";

const bustRiskByDiceCount: Record<number, number> = {
  1: 0.666,
  2: 0.444,
  3: 0.278,
  4: 0.157,
  5: 0.077,
  6: 0.023,
};

const profileThresholds: Record<NpcProfile, number> = {
  conservative: 300,
  balanced: 500,
  aggressive: 800,
};

const chooseSelection = (state: MatchState, profile: NpcProfile): number[] => {
  const roll = state.turn.lastRoll;
  if (!roll) {
    return [];
  }

  const options = analyzeRoll(roll).validSelections;
  if (options.length === 0) {
    return [];
  }

  const bankBias =
    profile === "conservative" ? 1.15 : profile === "aggressive" ? 0.92 : 1;

  const scored = options
    .map((option) => {
      const remaining = roll.length - option.indices.length;
      const rerollCount = remaining === 0 ? 6 : remaining;
      const bustRisk = bustRiskByDiceCount[rerollCount] ?? 0.35;
      const estimatedContinuation = option.score * (1 - bustRisk);

      return {
        option,
        score: option.score * bankBias + estimatedContinuation,
      };
    })
    .sort((a, b) => b.score - a.score);

  return scored[0]?.option.indices ?? options[0].indices;
};

const shouldBank = (state: MatchState, profile: NpcProfile): boolean => {
  const player = getCurrentPlayer(state);
  const thresholdBase = profileThresholds[profile];

  let threshold = thresholdBase;
  if (!player.onBoard) {
    threshold = Math.max(threshold, 750);
  }

  const leaderScore = Math.max(...state.players.map((p) => p.totalScore));
  const behindBy = leaderScore - player.totalScore;

  if (behindBy > 2000) {
    threshold += 250;
  }

  if (state.finalRound.active) {
    threshold = Math.max(threshold - 200, 300);
  }

  const bustRisk = bustRiskByDiceCount[state.turn.diceToRoll] ?? 0.3;
  const riskAdjustedTarget = threshold * (1 - bustRisk * 0.4);

  return state.turn.turnScore >= riskAdjustedTarget;
};

export const runSingleNpcAction = (state: MatchState): MatchState => {
  const player = getCurrentPlayer(state);
  if (player.kind !== "npc") {
    return state;
  }

  const profile: NpcProfile = player.npcProfile ?? "balanced";

  if (!state.turn.lastRoll) {
    const rollResult = applyRoll(state, player.id);
    return rollResult.state;
  }

  const selected = chooseSelection(state, profile);
  if (selected.length === 0) {
    return applyBank(state, player.id).state;
  }

  const keptState = applyKeepDice(state, player.id, selected).state;
  const bankState = canBank(keptState, player.id);
  if (bankState.allowed && shouldBank(keptState, profile)) {
    return applyBank(keptState, player.id).state;
  }

  return keptState;
};
