import { DieValue, RollAnalysis, ScoringSelection } from "@/lib/game/types";

const FACE_VALUES: DieValue[] = [1, 2, 3, 4, 5, 6];

const threeOfKindBase = (face: DieValue): number => {
  if (face === 1) {
    return 1000;
  }

  return face * 100;
};

const countFaces = (dice: DieValue[]): Record<DieValue, number> => {
  const counts: Record<DieValue, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };

  for (const die of dice) {
    counts[die] += 1;
  }

  return counts;
};

const keyFromCounts = (counts: Record<DieValue, number>): string =>
  `${counts[1]}|${counts[2]}|${counts[3]}|${counts[4]}|${counts[5]}|${counts[6]}`;

const canBeStraight = (counts: Record<DieValue, number>): boolean =>
  FACE_VALUES.every((face) => counts[face] === 1);

const cloneCounts = (counts: Record<DieValue, number>): Record<DieValue, number> => ({
  1: counts[1],
  2: counts[2],
  3: counts[3],
  4: counts[4],
  5: counts[5],
  6: counts[6],
});

const allZero = (counts: Record<DieValue, number>): boolean =>
  FACE_VALUES.every((face) => counts[face] === 0);

const scoreCountsExact = (
  counts: Record<DieValue, number>,
  memo: Map<string, number | null>,
): number | null => {
  const key = keyFromCounts(counts);
  if (memo.has(key)) {
    return memo.get(key)!;
  }

  if (allZero(counts)) {
    memo.set(key, 0);
    return 0;
  }

  let best: number | null = null;

  // Straight is only valid for exactly one of each face.
  if (canBeStraight(counts)) {
    best = Math.max(best ?? 0, 1000);
  }

  for (const face of FACE_VALUES) {
    const count = counts[face];
    if (count === 0) {
      continue;
    }

    // Singles only for 1 and 5.
    if (face === 1 || face === 5) {
      const nextCounts = cloneCounts(counts);
      nextCounts[face] -= 1;
      const tail = scoreCountsExact(nextCounts, memo);
      if (tail !== null) {
        const singleScore = face === 1 ? 100 : 50;
        best = Math.max(best ?? 0, singleScore + tail);
      }
    }

    // Three or more of a kind. Each additional die adds the same base value.
    if (count >= 3) {
      const base = threeOfKindBase(face);
      for (let n = 3; n <= count; n += 1) {
        const nextCounts = cloneCounts(counts);
        nextCounts[face] -= n;
        const tail = scoreCountsExact(nextCounts, memo);
        if (tail !== null) {
          const kindScore = base * (n - 2);
          best = Math.max(best ?? 0, kindScore + tail);
        }
      }
    }
  }

  memo.set(key, best);
  return best;
};

export const scoreDiceExact = (dice: DieValue[]): number | null => {
  if (dice.length === 0) {
    return null;
  }

  const counts = countFaces(dice);
  return scoreCountsExact(counts, new Map());
};

export const scoreSelectedIndices = (
  fullRoll: DieValue[],
  selectedIndices: number[],
): number | null => {
  if (selectedIndices.length === 0) {
    return null;
  }

  const seen = new Set<number>();
  const selection: DieValue[] = [];

  for (const idx of selectedIndices) {
    if (idx < 0 || idx >= fullRoll.length || seen.has(idx)) {
      return null;
    }

    seen.add(idx);
    selection.push(fullRoll[idx]);
  }

  return scoreDiceExact(selection);
};

export const getValidScoringSelections = (roll: DieValue[]): ScoringSelection[] => {
  const total = roll.length;
  const maxMask = 1 << total;
  const out: ScoringSelection[] = [];

  for (let mask = 1; mask < maxMask; mask += 1) {
    const indices: number[] = [];
    const dice: DieValue[] = [];

    for (let i = 0; i < total; i += 1) {
      if ((mask & (1 << i)) !== 0) {
        indices.push(i);
        dice.push(roll[i]);
      }
    }

    const score = scoreDiceExact(dice);
    if (score !== null) {
      out.push({ indices, dice, score });
    }
  }

  out.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }

    return b.indices.length - a.indices.length;
  });

  return out;
};

export const analyzeRoll = (dice: DieValue[]): RollAnalysis => {
  const validSelections = getValidScoringSelections(dice);
  return {
    dice,
    validSelections,
    hasScoringDice: validSelections.length > 0,
  };
};

export const getScoringDieIndices = (dice: DieValue[]): Set<number> => {
  const scoringIndices = new Set<number>();
  const validSelections = getValidScoringSelections(dice);

  for (const selection of validSelections) {
    for (const index of selection.indices) {
      scoringIndices.add(index);
    }
  }

  return scoringIndices;
};
