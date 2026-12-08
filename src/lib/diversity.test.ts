import { expect, it } from "vitest";
import { catalog, validAlternatives } from "./candidatePools";
import { generateIdea, refreshIdeaSegment, changeOptional } from "./generator";
import { emptyHistory, recordShown, segmentKeys } from "./generationHistory";
import { formatIdeaSentence, ideaSignature } from "./formatIdea";
import { scoreCombination } from "./coherence";
import type { Idea } from "@/types/generator";

function fixture(): Idea {
  const segments = {
    productForm: catalog.productForm[0],
    audience: catalog.audience[0],
    problem: catalog.problem[0],
    market: catalog.market[0],
    constraint: catalog.constraint[1],
  };
  return {
    segments,
    input: { type: "product", contextEnabled: true, constraintEnabled: true },
    id: "saved",
    createdAt: "yesterday",
    selectedWorkformId: "scamper",
    signature: ideaSignature(segments),
    sentence: formatIdeaSentence(segments),
    improvements: ["Oud advies"],
  };
}
it.each(segmentKeys)(
  "refresh %s traverses the entire legal bag and retains metadata",
  (key) => {
    let idea = fixture();
    const poolSize = 1 + validAlternatives(key, idea.input, idea).length;
    expect(poolSize).toBeGreaterThan(1);
    let history = recordShown(emptyHistory(), idea, null);
    let cycle = new Set([idea.segments[key]!.id]);
    for (let i = 1; i < 2 * poolSize; i++) {
      if (i === poolSize) cycle = new Set();
      const previous = idea;
      idea = refreshIdeaSegment(key, idea.input, idea, {}, history, () => 0.3)!;
      const id = idea.segments[key]!.id;
      expect(cycle.has(id)).toBe(false);
      cycle.add(id);
      expect(id).not.toBe(previous.segments[key]!.id);
      expect(idea).toMatchObject({
        id: previous.id,
        createdAt: previous.createdAt,
        selectedWorkformId: previous.selectedWorkformId,
        signature: ideaSignature(idea.segments),
      });
      expect(idea.improvements).toBeUndefined();
      const nextHistory = recordShown(history, idea, previous);
      for (const k of segmentKeys.filter((k) => k !== key)) {
        expect(idea.segments[k]).toBe(previous.segments[k]);
        expect(nextHistory.segments[k]).toBe(history.segments[k]);
      }
      history = nextHistory;
    }
  },
);
it.each(["constraint", "market"] as const)(
  "changes only optional %s and rejects lock conflicts",
  (key) => {
    const original = fixture();
    const history = recordShown(emptyHistory(), original, null);
    expect(
      changeOptional(
        key,
        false,
        original.input,
        original,
        { [key]: true },
        history,
      ),
    ).toBeNull();
    const removed = changeOptional(
      key,
      false,
      original.input,
      original,
      { problem: true },
      history,
    )!;
    expect(removed.segments[key]).toBeUndefined();
    const enabled = changeOptional(
      key,
      true,
      removed.input,
      removed,
      { problem: true },
      history,
    )!;
    expect(enabled.segments[key]).toBeDefined();
    for (const idea of [removed, enabled]) {
      for (const k of segmentKeys.filter((k) => k !== key))
        expect(idea.segments[k]).toBe(original.segments[k]);
      expect(idea.signature).toBe(ideaSignature(idea.segments));
      expect(idea.sentence).toBe(formatIdeaSentence(idea.segments));
      expect(idea.selectedWorkformId).toBe(original.selectedWorkformId);
      expect(idea.improvements).toBeUndefined();
    }
    expect(
      changeOptional(
        key,
        true,
        { ...removed.input, direction: "foodNature" },
        removed,
        {},
        history,
      ),
    ).toBeNull();
    expect(history.turn).toBe(1);
    expect(original.improvements).toEqual(["Oud advies"]);
  },
);
it("shares the segment bag across full and partial generation and retains visits outside a filter", () => {
  let idea = generateIdea({}, {}, null, emptyHistory(), () => 0)!;
  let history = recordShown(emptyHistory(), idea, null);
  const original = idea;
  for (let i = 0; i < catalog.audience.length - 1; i++) {
    const prev = idea;
    idea =
      i % 2 === 0
        ? refreshIdeaSegment("audience", {}, idea, {}, history, () => 0)!
        : generateIdea(
            {},
            { productForm: true, problem: true },
            idea,
            history,
            () => 0,
          )!;
    expect(history.segments.audience?.has(idea.segments.audience.id)).toBe(
      false,
    );
    history = recordShown(history, idea, prev);
  }
  const filtered = generateIdea(
    { direction: "bikeStorage" },
    {},
    idea,
    history,
    () => 0,
  )!;
  expect(filtered.segments.audience.directions).toContain("bikeStorage");
  expect(history.segments.audience?.size).toBe(catalog.audience.length);
  expect(
    history.segments.productForm?.get(original.segments.productForm.id)?.count,
  ).toBe(1);
});
it("weights the full list on repeated independent refresh draws", () => {
  const idea = fixture();
  let state = 17;
  const rng = () =>
    (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const means = (["logical", "balanced", "wild"] as const).map(
    (surpriseLevel) => {
      const input = { ...idea.input, surpriseLevel };
      let sum = 0;
      for (let i = 0; i < 800; i++)
        sum += scoreCombination(
          refreshIdeaSegment("problem", input, idea, {}, emptyHistory(), rng)!
            .segments,
        );
      return sum / 800;
    },
  );
  expect(means[0]).toBeGreaterThan(means[1]);
  expect(means[1]).toBeGreaterThan(means[2]);
});
