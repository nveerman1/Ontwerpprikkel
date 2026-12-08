import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { catalog } from "@/lib/candidatePools";
import { segmentKeys } from "@/lib/generationHistory";
import { generateIdea } from "@/lib/generator";
import { directionOptions } from "./directions";
import { constraintOptions } from "./constraints";
import { semanticTags } from "./semanticTags";

const types = [
  "product",
  "system",
  "space",
  "technicalDesign",
  "researchIdea",
] as const;
const legacy = {
  audience:
    "au-brugklassers au-docenten au-ouderen au-sporters au-forenzen au-makerspace au-gezinnen au-festival au-basisschool au-buurt",
  problem:
    "pr-vergeten pr-restafval pr-drukte pr-beweging pr-verspilling pr-routes pr-voedsel pr-overprikkeling pr-onderdelen pr-zicht",
  market:
    "ma-aula ma-fietsenstalling ma-verzorgingshuis ma-sportclub ma-station ma-makerspace ma-badkamer ma-festival ma-schoolplein ma-wateroverlast",
  constraint:
    "co-zonder-app co-lesuur co-restmateriaal co-zonder-stroom co-budget co-inklapbaar co-waterbestendig co-aanpasbaar co-lowtech co-schaalmodel",
};
it("retains the original IDs in all five lists", () => {
  const productIds = catalog.productForm
    .map((p) => p.id)
    .sort()
    .join("\n");
  expect(createHash("sha256").update(productIds).digest("hex")).toBe(
    "7ea2f62b280503c7eaea3a01154f76906e7296482d64c9f93e4a936dc69bb0ba",
  );
  for (const [key, ids] of Object.entries(legacy))
    expect(catalog[key as keyof typeof legacy].map((i) => i.id)).toEqual(
      expect.arrayContaining(ids.split(" ")),
    );
});
it("validates the live catalog and flags near-identical wording", () => {
  const allIds = new Set<string>();
  const minimum = {
    productForm: 285,
    audience: 80,
    problem: 100,
    market: 60,
    constraint: 40,
  };
  for (const key of segmentKeys) {
    const pool = catalog[key],
      normalized = new Set<string>();
    expect(pool.length).toBeGreaterThanOrEqual(minimum[key]);
    for (const i of pool) {
      expect(i.id).toMatch(/^[a-z0-9-]+$/);
      expect(allIds.has(i.id), i.id).toBe(false);
      allIds.add(i.id);
      // Catch variants differing only in articles, accent, punctuation or word order.
      const text = (i.contextPhrase ?? i.text)
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .replace(/\b(de|het|een)\b/g, "")
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean)
        .sort()
        .join(" ");
      expect(text).toBeTruthy();
      expect(normalized.has(text), i.id).toBe(false);
      normalized.add(text);
      expect(i.text.trim()).toBeTruthy();
      expect(i.directions.length).toBeGreaterThan(0);
      for (const d of i.directions)
        expect(directionOptions.some((o) => o.value === d)).toBe(true);
      if (key === "productForm")
        expect(i.typeCompatibility?.length).toBeGreaterThan(0);
      for (const t of i.typeCompatibility ?? []) expect(types).toContain(t);
      if (key === "constraint")
        expect(i.constraintModes?.length).toBeGreaterThan(0);
      else expect(i.semanticTags?.length, i.id).toBeGreaterThan(0);
      for (const m of i.constraintModes ?? [])
        expect(constraintOptions.some((o) => o.value === m)).toBe(true);
      for (const t of i.semanticTags ?? []) expect(semanticTags).toContain(t);
      if (key === "market") {
        expect(i.contextPhrase).toMatch(
          /^(in|op|bij|achter|tijdens|onder|langs|aan|tussen) /,
        );
        expect(i.contextPhrase).not.toMatch(/^(in|op|bij) (in|op|bij) /);
      }
    }
  }
});
it.each(directionOptions)(
  "supports all types in $value with five enabled segments",
  ({ value: direction }) => {
    for (const key of segmentKeys)
      expect(
        catalog[key].filter((i) => i.directions.includes(direction)).length,
      ).toBeGreaterThanOrEqual(4);
    for (const type of types)
      expect(
        generateIdea(
          { direction, type, contextEnabled: true, constraintEnabled: true },
          {},
          null,
          [],
        ),
        type,
      ).not.toBeNull();
  },
);
it.each(constraintOptions)(
  "supports explicit $value in an unrestricted direction",
  ({ value: constraintMode }) => {
    expect(
      generateIdea({ constraintMode, constraintEnabled: true }, {}, null, []),
    ).not.toBeNull();
  },
);
