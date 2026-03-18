import { describe, expect, it } from "vitest";

import { applyBank, applyKeepDice, applyRoll, createMatch } from "@/lib/game/engine";
import { RandomSource } from "@/lib/game/types";

const scriptedRandom = (values: number[]): RandomSource => {
  let idx = 0;
  return {
    next: () => {
      const value = values[idx] ?? values[values.length - 1] ?? 0;
      idx += 1;
      return value;
    },
  };
};

const dieToRand = (die: number) => (die - 0.01) / 6;

describe("match engine", () => {
  it("enforces opening 750 rule", () => {
    const match = createMatch("m1", "single", [
      { id: "a", name: "A", kind: "human" },
      { id: "b", name: "B", kind: "human" },
    ]);

    // Force turn score to 300 via three 3s.
    const rollRand = scriptedRandom([dieToRand(3), dieToRand(3), dieToRand(3), dieToRand(2), dieToRand(4), dieToRand(6)]);
    const r1 = applyRoll(match, match.players[match.currentPlayerIndex].id, rollRand);
    expect(r1.ok).toBe(true);
    const k1 = applyKeepDice(r1.state, r1.state.players[r1.state.currentPlayerIndex].id, [0, 1, 2]);
    expect(k1.ok).toBe(true);
    const b1 = applyBank(k1.state, k1.state.players[k1.state.currentPlayerIndex].id);
    expect(b1.ok).toBe(true);

    const player = b1.state.players.find((p) => p.id === match.players[match.currentPlayerIndex].id)!;
    expect(player.totalScore).toBe(0);
    expect(player.onBoard).toBe(false);
  });

  it("triggers final round and determines winner", () => {
    const match = createMatch("m2", "single", [
      { id: "a", name: "A", kind: "human" },
      { id: "b", name: "B", kind: "human" },
    ]);

    const currentId = match.players[match.currentPlayerIndex].id;
    const currentPlayer = match.players.find((p) => p.id === currentId)!;
    currentPlayer.onBoard = true;
    currentPlayer.totalScore = 9800;

    const rollRand = scriptedRandom([dieToRand(1), dieToRand(1), dieToRand(1), dieToRand(5), dieToRand(2), dieToRand(3)]);
    const r1 = applyRoll(match, currentId, rollRand);
    const k1 = applyKeepDice(r1.state, currentId, [0, 1, 2, 3]); // 1050
    const b1 = applyBank(k1.state, currentId);

    expect(b1.state.finalRound.active).toBe(true);
    expect(b1.state.phase).toBe("active");

    // Other player's final turn: immediate bust.
    const otherId = b1.state.players[b1.state.currentPlayerIndex].id;
    const bustRand = scriptedRandom([dieToRand(2), dieToRand(2), dieToRand(3), dieToRand(3), dieToRand(4), dieToRand(6)]);
    const r2 = applyRoll(b1.state, otherId, bustRand);

    expect(r2.state.phase).toBe("completed");
    expect(r2.state.winnerIds.length).toBeGreaterThanOrEqual(1);
  });

  it("supports hot dice reset to six dice", () => {
    const match = createMatch("m3", "single", [
      { id: "a", name: "A", kind: "human" },
      { id: "b", name: "B", kind: "human" },
    ]);

    const currentId = match.players[match.currentPlayerIndex].id;
    const rollRand = scriptedRandom([
      dieToRand(1),
      dieToRand(2),
      dieToRand(3),
      dieToRand(4),
      dieToRand(5),
      dieToRand(6),
    ]);

    const r1 = applyRoll(match, currentId, rollRand);
    const k1 = applyKeepDice(r1.state, currentId, [0, 1, 2, 3, 4, 5]);
    expect(k1.state.turn.diceToRoll).toBe(6);
  });
});
