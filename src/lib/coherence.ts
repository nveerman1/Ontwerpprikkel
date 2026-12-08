import type {
  CategoryItem,
  IdeaSegments,
  SurpriseLevel,
} from "@/types/generator";
import { weightedRandom } from "./weightedRandom";

export function scoreCombination(s: IdeaSegments): number {
  let total = 0;
  let weights = 0;
  function compare(a: CategoryItem, b: CategoryItem, weight: number) {
    const left = a.semanticTags;
    const right = b.semanticTags;
    if (!left?.length || !right?.length) return;
    const shared = left.filter((tag) => right.includes(tag)).length;
    total += (weight * 2 * shared) / (left.length + right.length);
    weights += weight;
  }
  compare(s.productForm, s.problem, 3);
  compare(s.audience, s.problem, 2);
  compare(s.productForm, s.audience, 1);
  if (s.market) {
    compare(s.problem, s.market, 2);
    compare(s.productForm, s.market, 1);
  }
  return weights ? total / weights : 0;
}

export const semanticWeight = (score: number, level: SurpriseLevel) =>
  level === "logical"
    ? 0.02 + 16 * score ** 2
    : level === "balanced"
      ? 0.7 + 2 * score
      : 1;

export const selectCandidate = <T extends { score: number }>(
  candidates: T[],
  level: SurpriseLevel,
  random = Math.random,
) => weightedRandom(candidates, (c) => semanticWeight(c.score, level), random);
