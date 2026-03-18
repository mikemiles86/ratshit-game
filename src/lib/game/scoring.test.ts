import { describe, expect, it } from "vitest";

import { analyzeRoll, scoreDiceExact, scoreSelectedIndices } from "@/lib/game/scoring";

describe("scoring engine", () => {
  it("scores singles and straights correctly", () => {
    expect(scoreDiceExact([1])).toBe(100);
    expect(scoreDiceExact([5])).toBe(50);
    expect(scoreDiceExact([1, 2, 3, 4, 5, 6])).toBe(1000);
  });

  it("scores three-of-a-kind and extended kinds", () => {
    expect(scoreDiceExact([1, 1, 1])).toBe(1000);
    expect(scoreDiceExact([2, 2, 2])).toBe(200);
    expect(scoreDiceExact([2, 2, 2, 2])).toBe(400);
    expect(scoreDiceExact([2, 2, 2, 2, 2])).toBe(600);
    expect(scoreDiceExact([2, 2, 2, 2, 2, 2])).toBe(800);
    expect(scoreDiceExact([1, 1, 1, 1])).toBe(2000);
  });

  it("rejects non-scoring selections", () => {
    expect(scoreDiceExact([2])).toBeNull();
    expect(scoreDiceExact([2, 3, 4])).toBeNull();
    expect(scoreSelectedIndices([1, 2, 3], [1])).toBeNull();
  });

  it("supports manual subset scoring choices", () => {
    const roll: Array<1 | 2 | 3 | 4 | 5 | 6> = [1, 1, 5, 2, 3, 6];
    expect(scoreSelectedIndices(roll, [0])).toBe(100);
    expect(scoreSelectedIndices(roll, [0, 1])).toBe(200);
    expect(scoreSelectedIndices(roll, [2])).toBe(50);
    expect(scoreSelectedIndices(roll, [0, 1, 2])).toBe(250);
    expect(scoreSelectedIndices(roll, [3])).toBeNull();

    const analysis = analyzeRoll(roll);
    expect(analysis.hasScoringDice).toBe(true);
    expect(analysis.validSelections.length).toBeGreaterThan(0);
  });
});
