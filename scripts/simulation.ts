import { semanticWeight } from "../src/lib/coherence";
import { weightedRandom } from "../src/lib/weightedRandom";
import { test, vi } from "vitest";
import { writeFileSync } from "node:fs";
import os from "node:os";
import { generateIdea, refreshIdeaSegment } from "@/lib/generator";
import { formatIdeaSentence, ideaSignature } from "@/lib/formatIdea";
import { scoreCombination } from "@/lib/coherence";
import { itemMatchesFilters, isCompatibleCombination } from "@/lib/rules";
import {
  productForms,
  audiences,
  problems,
  markets,
  constraints,
} from "@/data/generatorData";
import { directionOptions } from "@/data/directions";
import type {
  Idea,
  IdeaSegmentKey,
  GeneratorInput,
  AssignmentType,
} from "@/types/generator";
import {
  emptyHistory,
  recordShown,
  segmentKeys,
} from "../src/lib/generationHistory";
import type { Locks } from "../src/lib/candidatePools";

const catalog = {
  productForm: productForms,
  audience: audiences,
  problem: problems,
  market: markets,
  constraint: constraints,
};
const types: AssignmentType[] = [
  "product",
  "system",
  "space",
  "technicalDesign",
  "researchIdea",
];
const before = !!process.env.BASELINE_SRC;
const seed = 20261208;
const both: GeneratorInput = {
  type: "product",
  contextEnabled: true,
  constraintEnabled: true,
};
function valid(idea: Idea, input: GeneratorInput) {
  const s = idea.segments;
  const modes = s.constraint?.constraintModes;
  return (
    Object.values(s).every((i) =>
      itemMatchesFilters(
        i,
        input.direction,
        input.type,
        input.constraintEnabled ? input.constraintMode : undefined,
      ),
    ) &&
    !!s.market === !!input.contextEnabled &&
    !!s.constraint === !!input.constraintEnabled &&
    (!input.constraintEnabled ||
      !input.constraintMode ||
      input.constraintMode === "random" ||
      !!modes?.includes(input.constraintMode)) &&
    (!modes ||
      ((!s.productForm.constraintModes?.length ||
        modes.some((m) => s.productForm.constraintModes!.includes(m))) &&
        modes.every((m) => isCompatibleCombination(s, m))))
  );
}
function measure(
  name: string,
  input: GeneratorInput,
  steps: number,
  locks: Locks = {},
  refresh?: IdeaSegmentKey,
) {
  let state = seed;
  const rng = () =>
    (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  if (before)
    vi.stubGlobal("Math", Object.create(Math, { random: { value: rng } }));
  let recent: string[] = [];
  let history = emptyHistory();
  let idea: Idea | null = null;
  const stats = Object.fromEntries(
    segmentKeys.map((k) => [
      k,
      {
        frequency: {} as Record<string, number>,
        last: new Map<string, number>(),
        gaps: 0,
        repeats: 0,
        direct: 0,
        early: 0,
      },
    ]),
  ) as Record<
    IdeaSegmentKey,
    {
      frequency: Record<string, number>;
      last: Map<string, number>;
      gaps: number;
      repeats: number;
      direct: number;
      early: number;
    }
  >;
  const signatures = new Set<string>(),
    histogram = [0, 0, 0, 0, 0],
    examples: string[] = [];
  let score = 0,
    failures = 0,
    invalid = 0,
    lockChanges = 0,
    totalMs = 0,
    maxMs = 0,
    identical = 0;
  // A refresh scenario starts from a displayed compatible challenge with at least one alternative.
  if (refresh) {
    const segments = {
      productForm: productForms[0],
      audience: audiences[0],
      problem: problems[0],
      market: markets[0],
      constraint: constraints[1],
    };
    idea = {
      segments,
      input,
      id: "fixture",
      createdAt: "",
      signature: ideaSignature(segments),
      sentence: formatIdeaSentence(segments),
    };
    history = recordShown(history, idea, null);
    stats[refresh].frequency[idea.segments[refresh]!.id] = 1;
    stats[refresh].last.set(idea.segments[refresh]!.id, -1);
  }
  // The valid pool is fixed when all other parts are kept in place.
  const legal =
    refresh && idea
      ? catalog[refresh].filter((i) =>
          valid(
            { ...idea!, segments: { ...idea!.segments, [refresh]: i } },
            input,
          ),
        )
      : [];
  for (let i = 0; i < steps; i++) {
    const prev: Idea | null = idea;
    const start = performance.now();
    const next: Idea | null =
      refresh && prev
        ? refreshIdeaSegment(refresh, input, prev, locks, history, rng)
        : before
          ? generateIdea(input, locks, prev, recent)
          : generateIdea(input, locks, prev, history, rng);
    const elapsed = performance.now() - start;
    totalMs += elapsed;
    maxMs = Math.max(maxMs, elapsed);
    if (!next) {
      failures++;
      continue;
    }
    if (!valid(next, input)) invalid++;
    if (prev?.signature === next.signature) identical++;
    signatures.add(next.signature);
    const value = scoreCombination(next.segments);
    score += value;
    histogram[Math.min(4, Math.floor(value * 5))]++;
    if (examples.length < 3)
      examples.push(
        next.sentence +
          (next.segments.constraint
            ? " Randvoorwaarde: " + next.segments.constraint.text + "."
            : ""),
      );
    for (const k of segmentKeys) {
      const id = next.segments[k]?.id;
      if (!id) continue;
      if (
        prev &&
        (locks[k] || (refresh && k !== refresh)) &&
        id !== prev.segments[k]?.id
      )
        lockChanges++;
      if (refresh && k !== refresh) continue;
      const st = stats[k];
      if (
        refresh &&
        legal.some((j) => (st.frequency[j.id] ?? 0) < (st.frequency[id] ?? 0))
      )
        st.early++;
      const last = st.last.get(id);
      if (last !== undefined) {
        st.repeats++;
        st.gaps += i - last;
        if (i - last === 1) st.direct++;
      }
      st.frequency[id] = (st.frequency[id] ?? 0) + 1;
      st.last.set(id, i);
    }
    if (before) recent = [next.signature, ...recent].slice(0, 10);
    history = recordShown(history, next, prev);
    idea = next;
  }
  if (before) vi.unstubAllGlobals();
  const segments = Object.fromEntries(
    segmentKeys.map((k) => {
      const s = stats[k];
      return [
        k,
        {
          unique: Object.keys(s.frequency).length,
          frequency: s.frequency,
          direct: s.direct,
          early: refresh === k ? s.early : null,
          meanGap: s.repeats ? s.gaps / s.repeats : null,
        },
      ];
    }),
  );
  return {
    name,
    steps,
    unique: signatures.size,
    segments,
    identical,
    failures,
    invalid,
    lockChanges,
    score: score / (steps - failures),
    histogram,
    meanMs: totalMs / steps,
    maxMs,
    legal: legal.length,
    examples,
  };
}
// Compare two weight curves on the same 1,000 lists of 32 real triples.
// Reusing the draw within each list isolates the effect of the weights.
function calibrate() {
  let state = seed;
  const random = () =>
    (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)];
  const products = productForms.filter((p) =>
    itemMatchesFilters(p, undefined, "product"),
  );
  const curves = {
    proposedLogical: (s: number) => 0.05 + 10 * s ** 3,
    logical: (s: number) => semanticWeight(s, "logical"),
    proposedBalanced: (s: number) => 0.7 + 1.5 * s,
    balanced: (s: number) => semanticWeight(s, "balanced"),
    wild: () => 1,
  };
  const means: Record<string, number> = {};
  for (let i = 0; i < 1000; i++) {
    const scores = Array.from({ length: 32 }, () =>
      scoreCombination({
        productForm: pick(products),
        audience: pick(audiences),
        problem: pick(problems),
      }),
    );
    const draw = random();
    for (const [name, weight] of Object.entries(curves)) {
      const score = weightedRandom(scores, weight, () => draw)!;
      means[name] = (means[name] ?? 0) + score / 1000;
    }
  }
  return means;
}

test("generator simulation", () => {
  const results = [];
  for (const level of ["logical", "balanced", "wild"] as const) {
    for (const optional of [false, true])
      results.push(
        measure(
          level + (optional ? "-5" : "-3"),
          {
            type: "product",
            surpriseLevel: level,
            contextEnabled: optional,
            constraintEnabled: optional,
          },
          1000,
        ),
      );
  }
  results.push(
    measure(
      "filtered-locks",
      {
        ...both,
        direction: "schoolEnvironment",
        constraintMode: "fastPrototype",
      },
      250,
      { productForm: true, market: true },
    ),
  );
  results.push(
    measure(
      "small",
      {
        type: "space",
        direction: "bikeStorage",
        contextEnabled: false,
        constraintEnabled: false,
      },
      100,
      { productForm: true, audience: true },
    ),
  );
  for (const key of segmentKeys)
    results.push(measure("refresh-" + key, both, 100, {}, key));
  const inventory = Object.fromEntries(
    [undefined, ...directionOptions.map((d) => d.value)].map((dir) => [
      dir ?? "all",
      [
        ...types.map(
          (t) =>
            productForms.filter((p) => itemMatchesFilters(p, dir, t)).length,
        ),
        ...[audiences, problems, markets, constraints].map(
          (pool) => pool.filter((p) => itemMatchesFilters(p, dir)).length,
        ),
      ],
    ]),
  );
  console.table(
    results.map((r) => ({
      name: r.name,
      unique: r.unique,
      segments: segmentKeys.map((k) => r.segments[k].unique).join("/"),
      score: r.score.toFixed(3),
      failures: r.failures,
      invalid: r.invalid,
      locks: r.lockChanges,
      ms: r.meanMs.toFixed(2),
      max: r.maxMs.toFixed(2),
    })),
  );
  const calibration = before ? undefined : calibrate();
  if (calibration) console.table(calibration);
  const report = {
    calibration,
    seed,
    node: process.version,
    cpu: os.cpus()[0].model,
    os: os.release(),
    inventory,
    results,
  };
  if (process.env.SIMULATION_JSON)
    writeFileSync(process.env.SIMULATION_JSON, JSON.stringify(report, null, 2));
});
