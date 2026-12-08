/** Draw from positive weights, without sorting or changing the input. */
export function weightedRandom<T>(
  items: readonly T[],
  weight: (item: T) => number,
  random = Math.random,
): T | null {
  const weights = items.map(weight);
  const total = weights.reduce((sum, value) => sum + value, 0);
  if (!total) return null;
  let ticket = random() * total;
  for (const [index, value] of weights.entries()) {
    ticket -= value;
    if (ticket < 0) return items[index];
  }
  return items[items.length - 1];
}
