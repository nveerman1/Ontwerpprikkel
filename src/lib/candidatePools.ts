import {
  productForms,
  audiences,
  problems,
  markets,
  constraints,
} from "@/data/generatorData";
import { itemMatchesFilters, isCompatibleCombination } from "./rules";
import { segmentKeys } from "./generationHistory";
import type {
  CategoryItem,
  GeneratorInput,
  Idea,
  IdeaSegmentKey,
} from "@/types/generator";

export type Locks = Partial<Record<IdeaSegmentKey, boolean>>;
export const catalog = {
  productForm: productForms,
  audience: audiences,
  problem: problems,
  market: markets,
  constraint: constraints,
};
export type Pools = typeof catalog;
export const enabled = (key: IdeaSegmentKey, input: GeneratorInput) =>
  (key !== "market" || !!input.contextEnabled) &&
  (key !== "constraint" || !!input.constraintEnabled);

export function buildPools(
  input: GeneratorInput,
  locks: Locks,
  current: Idea | null,
): Pools {
  const pools: Pools = {
    productForm: [],
    audience: [],
    problem: [],
    market: [],
    constraint: [],
  };
  const mode = input.constraintEnabled ? input.constraintMode : undefined;
  for (const key of segmentKeys) {
    if (!enabled(key, input)) continue;
    const fixed = locks[key] && current?.segments[key];
    pools[key] = (fixed ? [fixed] : catalog[key]).filter(
      (item) =>
        itemMatchesFilters(
          item,
          input.direction,
          input.type ?? "product",
          mode,
        ) &&
        (key !== "constraint" ||
          !mode ||
          mode === "random" ||
          item.constraintModes?.includes(mode)),
    );
  }
  return pools;
}

// Each branch is a Cartesian product of already compatible lists. The hard
// rules couple a constraint to its product and location independently.
export function acceptsProduct(
  constraint: CategoryItem,
  productForm: CategoryItem,
) {
  const modes = constraint.constraintModes;
  return (
    !!modes?.length &&
    (!productForm.constraintModes?.length ||
      modes.some((m) => productForm.constraintModes!.includes(m))) &&
    modes.every((mode) => isCompatibleCombination({ productForm }, mode))
  );
}
export function acceptsMarket(constraint: CategoryItem, market: CategoryItem) {
  return constraint.constraintModes?.every((mode) =>
    isCompatibleCombination({ market }, mode),
  );
}

export function validAlternatives(
  key: IdeaSegmentKey,
  input: GeneratorInput,
  idea: Idea,
) {
  const fixed = Object.fromEntries(segmentKeys.map((k) => [k, k !== key]));
  const pools = buildPools(input, fixed, idea);
  if (
    segmentKeys.some(
      (k) =>
        k !== key &&
        enabled(k, input) &&
        (!idea.segments[k] || !pools[k].length),
    )
  )
    return [];
  return pools[key].filter((item) => {
    if (item.id === idea.segments[key]?.id) return false;
    const s = { ...idea.segments, [key]: item };
    return (
      !s.constraint ||
      (acceptsProduct(s.constraint, s.productForm) &&
        (!s.market || acceptsMarket(s.constraint, s.market)))
    );
  });
}
