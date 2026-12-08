import type {
  CategoryItem,
  GeneratorInput,
  Idea,
  IdeaSegmentKey,
  IdeaSegments,
} from "@/types/generator";
import { formatIdeaSentence, ideaSignature } from "./formatIdea";
import {
  acceptsMarket,
  acceptsProduct,
  buildPools,
  enabled,
  validAlternatives,
  type Locks,
  type Pools,
} from "./candidatePools";
import {
  emptyHistory,
  preferred,
  recencyWeight,
  segmentKeys,
  type GenerationHistory,
} from "./generationHistory";
import { scoreCombination, selectCandidate, semanticWeight } from "./coherence";
import { weightedRandom } from "./weightedRandom";
import { createId } from "./utils";

function ideaFields(segments: IdeaSegments, input: GeneratorInput) {
  return {
    segments,
    input,
    sentence: formatIdeaSentence(segments),
    signature: ideaSignature(segments),
  };
}

interface Branch {
  products: CategoryItem[];
  audiences: CategoryItem[];
  problems: CategoryItem[];
  markets: (CategoryItem | undefined)[];
  constraint?: CategoryItem;
  cost: number;
}

function branches(
  pools: Pools,
  input: GeneratorInput,
  current: Idea | null,
  history: GenerationHistory,
  useHistory: boolean,
): Branch[] {
  const choose = (items: CategoryItem[], key: IdeaSegmentKey) =>
    useHistory
      ? preferred(items, key, history, current?.segments[key]?.id)
      : { pool: items, count: 0 };
  const audience = choose(pools.audience, "audience");
  const problem = choose(pools.problem, "problem");
  const result: Branch[] = [];
  for (const constraint of input.constraintEnabled
    ? pools.constraint
    : [undefined]) {
    const products = choose(
      constraint
        ? pools.productForm.filter((i) => acceptsProduct(constraint, i))
        : pools.productForm,
      "productForm",
    );
    const market = choose(
      constraint
        ? pools.market.filter((i) => acceptsMarket(constraint, i))
        : pools.market,
      "market",
    );
    if (!products.pool.length || (input.contextEnabled && !market.pool.length))
      continue;
    const constraintCount = constraint
      ? (history.segments.constraint?.get(constraint.id)?.count ?? 0)
      : 0;
    result.push({
      products: products.pool,
      audiences: audience.pool,
      problems: problem.pool,
      markets: input.contextEnabled ? market.pool : [undefined],
      constraint,
      cost: useHistory
        ? products.count +
          (input.contextEnabled ? market.count : 0) +
          constraintCount
        : 0,
    });
  }
  if (!useHistory) return result;
  const best = Math.min(...result.map((b) => b.cost));
  const cheapest = result.filter((b) => b.cost === best);
  const changed = cheapest.filter(
    (b) => b.constraint?.id !== current?.segments.constraint?.id,
  );
  return changed.length ? changed : cheapest;
}

// Sample distinct indices without expanding the Cartesian product. Even a
// constant RNG visits different signatures; tiny pools are examined in full.
function sample(branches: Branch[], random: () => number, limit: number) {
  const size = (b: Branch) =>
    b.products.length *
    b.audiences.length *
    b.problems.length *
    b.markets.length;
  const sizes = branches.map(size);
  const total = sizes.reduce((a, b) => a + b, 0);
  const swaps = new Map<number, number>();
  const result: { segments: IdeaSegments; signature: string; score: number }[] =
    [];
  for (let i = 0; i < Math.min(limit, total); i++) {
    const j = i + Math.floor(random() * (total - i));
    let index = swaps.get(j) ?? j;
    swaps.set(j, swaps.get(i) ?? i);
    let branchIndex = 0;
    while (index >= sizes[branchIndex]) {
      index -= sizes[branchIndex];
      branchIndex++;
    }
    const b = branches[branchIndex];
    const take = <T>(pool: T[]) => {
      const item = pool[index % pool.length];
      index = Math.floor(index / pool.length);
      return item;
    };
    const segments: IdeaSegments = {
      productForm: take(b.products),
      audience: take(b.audiences),
      problem: take(b.problems),
    };
    const market = take(b.markets);
    if (market) segments.market = market;
    if (b.constraint) segments.constraint = b.constraint;
    result.push({
      segments,
      signature: ideaSignature(segments),
      score: scoreCombination(segments),
    });
  }
  return result;
}

export function generateIdea(
  input: GeneratorInput,
  locks: Locks,
  current: Idea | null,
  session: GenerationHistory | string[] = emptyHistory(),
  random = Math.random,
): Idea | null {
  const history = Array.isArray(session)
    ? { ...emptyHistory(), signatures: session }
    : session;
  const pools = buildPools(input, locks, current);
  if (segmentKeys.some((k) => enabled(k, input) && !pools[k].length))
    return null;
  const avoid = new Set(history.signatures);
  if (current) avoid.add(current.signature);
  const limit = Math.max(32, avoid.size + 1);
  const candidates = sample(
    branches(pools, input, current, history, true),
    random,
    limit,
  );
  if (!candidates.length) return null;
  let fresh = candidates.filter((c) => !avoid.has(c.signature));
  if (!fresh.length && avoid.size) {
    const fallback = sample(
      branches(pools, input, current, history, false),
      random,
      limit,
    );
    fresh = fallback.filter((c) => !avoid.has(c.signature));
    if (!fresh.length)
      fresh = candidates.filter((c) => c.signature !== current?.signature);
    if (!fresh.length)
      fresh = fallback.filter((c) => c.signature !== current?.signature);
  }
  const chosen = selectCandidate(
    fresh.length ? fresh : candidates,
    input.surpriseLevel ?? "balanced",
    random,
  )!;
  return {
    id: createId(),
    createdAt: new Date().toISOString(),
    ...ideaFields(chosen.segments, input),
  };
}

export function refreshIdeaSegment(
  key: IdeaSegmentKey,
  input: GeneratorInput,
  idea: Idea,
  locks: Locks = {},
  history = emptyHistory(),
  random = Math.random,
): Idea | null {
  if (locks[key] || !enabled(key, input)) return idea;
  const { pool } = preferred(validAlternatives(key, input, idea), key, history);
  const level = input.surpriseLevel ?? "balanced";
  const recent = new Set(history.signatures);
  const fresh = pool.filter(
    (candidate) =>
      !recent.has(ideaSignature({ ...idea.segments, [key]: candidate })),
  );
  const item = weightedRandom(
    fresh.length ? fresh : pool,
    (i) =>
      semanticWeight(scoreCombination({ ...idea.segments, [key]: i }), level) *
      recencyWeight(history, key, i.id),
    random,
  );
  if (!item) return null;
  return {
    ...idea,
    ...ideaFields({ ...idea.segments, [key]: item }, input),
    improvements: undefined,
  };
}

export function changeOptional(
  key: "market" | "constraint",
  active: boolean,
  input: GeneratorInput,
  idea: Idea,
  locks: Locks = {},
  history = emptyHistory(),
  random = Math.random,
): Idea | null {
  if (active === !!idea.segments[key]) return idea;
  if (locks[key]) return null;
  const nextInput = {
    ...input,
    [key === "market" ? "contextEnabled" : "constraintEnabled"]: active,
  };
  if (active)
    return refreshIdeaSegment(key, nextInput, idea, locks, history, random);
  const segments = { ...idea.segments };
  delete segments[key];
  const fixed = Object.fromEntries(segmentKeys.map((k) => [k, true]));
  const pools = buildPools(nextInput, fixed, idea);
  if (segmentKeys.some((k) => enabled(k, nextInput) && !pools[k].length))
    return null;
  return {
    ...idea,
    ...ideaFields(segments, nextInput),
    improvements: undefined,
  };
}
