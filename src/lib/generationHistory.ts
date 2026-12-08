import type { CategoryItem, Idea, IdeaSegmentKey } from "@/types/generator";

export const segmentKeys = [
  "productForm",
  "audience",
  "problem",
  "market",
  "constraint",
] as const;
type Visit = { count: number; last: number };
export interface GenerationHistory {
  segments: Partial<Record<IdeaSegmentKey, ReadonlyMap<string, Visit>>>;
  signatures: string[];
  turn: number;
}
export const emptyHistory = (): GenerationHistory => ({
  segments: {},
  signatures: [],
  turn: 0,
});

export function recordShown(
  history: GenerationHistory,
  next: Idea,
  previous: Idea | null,
): GenerationHistory {
  const segments = { ...history.segments };
  const turn = history.turn + 1;
  for (const key of segmentKeys) {
    const id = next.segments[key]?.id;
    if (!id || id === previous?.segments[key]?.id) continue;
    const visits = new Map(segments[key]);
    visits.set(id, { count: (visits.get(id)?.count ?? 0) + 1, last: turn });
    segments[key] = visits;
  }
  return {
    segments,
    turn,
    signatures: [
      next.signature,
      ...history.signatures.filter((s) => s !== next.signature),
    ].slice(0, 10),
  };
}

// Counts implement a bag without clearing unrelated items when filters change.
export function preferred(
  items: CategoryItem[],
  key: IdeaSegmentKey,
  history: GenerationHistory,
  current?: string,
) {
  const visits = history.segments[key];
  const alternatives =
    items.length > 1 ? items.filter((i) => i.id !== current) : items;
  let count = Infinity;
  let pool: CategoryItem[] = [];
  for (const item of alternatives) {
    const used = visits?.get(item.id)?.count ?? 0;
    if (used < count) {
      pool = [];
      count = used;
    }
    if (used === count) pool.push(item);
  }
  return { pool, count };
}
export function recencyWeight(
  history: GenerationHistory,
  key: IdeaSegmentKey,
  id: string,
) {
  const last = history.segments[key]?.get(id)?.last;
  return last === undefined
    ? 1
    : 1 + (history.turn - last) / Math.max(1, history.turn);
}
