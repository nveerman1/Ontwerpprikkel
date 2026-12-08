import { describe, it, expect } from "vitest";
import { scoreCombination, selectCandidate } from "@/lib/coherence";
import {
  productForms,
  audiences,
  markets,
  problems,
} from "@/data/generatorData";
import { CategoryItem, IdeaSegments } from "@/types/generator";
const item = (items: CategoryItem[], id: string) =>
  items.find((i) => i.id === id)!;
const coherent: IdeaSegments = {
  productForm: item(productForms, "pf-protobot-voetbal"),
  audience: item(audiences, "au-basisschool"),
  problem: item(problems, "pr-beweging"),
  market: item(markets, "ma-schoolplein"),
};
describe("semantic coherence", () => {
  it("scores football, children, movement and playground above disconnected items", () => {
    const disconnected = {
      ...coherent,
      audience: item(audiences, "au-ouderen"),
      problem: item(problems, "pr-voedsel"),
      market: item(markets, "ma-badkamer"),
    };
    expect(scoreCombination(coherent)).toBeGreaterThan(
      scoreCombination(disconnected),
    );
  });
  it("recognizes the creative anchor in football, food waste and playground", () => {
    const surprising = { ...coherent, problem: item(problems, "pr-voedsel") };
    expect(scoreCombination(surprising)).toBeGreaterThan(0);
    expect(scoreCombination(surprising)).toBeLessThan(
      scoreCombination(coherent),
    );
  });
  it("missing tags are neutral and do not crash", () => {
    const unknown: CategoryItem = {
      id: "unknown",
      text: "unknown",
      directions: [],
    };
    expect(
      scoreCombination({
        productForm: unknown,
        audience: unknown,
        problem: unknown,
      }),
    ).toBe(0);
  });
  it("constraint does not change the score and omitted context normalizes active weights", () => {
    expect(
      scoreCombination({ ...coherent, constraint: coherent.audience }),
    ).toBe(scoreCombination(coherent));
    expect(scoreCombination({ ...coherent, market: undefined })).toBeCloseTo(
      (3 * (2 / 5) + 2 / 7) / 6,
    );
  });
  it("all curated data has tags and all contexts have phrases", () => {
    for (const i of [
      ...productForms.filter((p) => !p.tags?.includes("protobot")),
      ...audiences,
      ...markets,
      ...problems,
    ])
      expect(i.semanticTags?.length).toBeGreaterThan(0);
    for (const m of markets) expect(m.contextPhrase).toBeTruthy();
    expect(
      productForms.filter(
        (p) => p.tags?.includes("protobot") && p.semanticTags?.length,
      ).length,
    ).toBeGreaterThanOrEqual(12);
  });
});
describe("surprise selection", () => {
  const candidates = Array.from({ length: 40 }, (_, i) => ({
    score: (i + 1) / 40,
  }));
  it("orders mean scores over equally spaced draws while keeping every candidate reachable", () => {
    const pool = [{ score: 0 }, ...candidates];
    const means = (["logical", "balanced", "wild"] as const).map((level) => {
      const selected = Array.from(
        { length: 20000 },
        (_, i) => selectCandidate(pool, level, () => (i + 0.5) / 20000)!.score,
      );
      expect(new Set(selected).size).toBe(pool.length);
      return selected.reduce((a, b) => a + b) / selected.length;
    });
    expect(means[0]).toBeGreaterThan(means[1]);
    expect(means[1]).toBeGreaterThan(means[2]);
    expect(means[2]).toBeCloseTo(0.5);
  });
  it("assigns equal intervals to tied candidates", () => {
    const tied = Array.from({ length: 4 }, (_, id) => ({ score: 0, id }));
    expect(
      [0.125, 0.375, 0.625, 0.875].map(
        (value) => selectCandidate(tied, "logical", () => value)?.id,
      ),
    ).toEqual([0, 1, 2, 3]);
  });
  it("handles empty and tied pools", () => {
    expect(selectCandidate([], "wild")).toBeNull();
    expect(selectCandidate([{ score: 0.5 }], "logical")).toEqual({
      score: 0.5,
    });
  });
  it("allows zero even when other candidates have connections", () => {
    expect(
      selectCandidate([{ score: 0 }, { score: 0.2 }], "wild", () => 0)?.score,
    ).toBe(0);
  });
});

it("excludes unknown relationships from both the sum and normalization", () => {
  const same: CategoryItem = {
    id: "known",
    text: "bekend",
    directions: [],
    semanticTags: ["water"],
  };
  const unknown: CategoryItem = { id: "old", text: "oud", directions: [] };
  expect(
    scoreCombination({ productForm: unknown, problem: same, audience: same }),
  ).toBe(1);
  expect(
    scoreCombination({
      productForm: unknown,
      problem: same,
      audience: { ...same, semanticTags: ["play"] },
    }),
  ).toBe(0);
});
