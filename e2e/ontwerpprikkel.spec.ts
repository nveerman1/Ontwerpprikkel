import {
  productForms,
  audiences,
  problems,
  markets,
  constraints,
} from "../src/data/generatorData";
import { directionOptions } from "../src/data/directions";
import { formatIdeaSentence, ideaSignature } from "../src/lib/formatIdea";
import { expect, test, type Page } from "@playwright/test";

const challengeHeading = (page: Page) =>
  page.getByRole("heading", { level: 1 });

async function openHome(page: Page) {
  await page.goto("/");
  await expect(challengeHeading(page)).toContainText("Ontwerp een");
}

test.beforeEach(async ({ page }) => {
  await openHome(page);
});

test("basispagina laadt met kernonderdelen", async ({ page }) => {
  await expect(page.getByText("OntwerpPrikkel")).toBeVisible();
  await expect(page.getByRole("button", { name: /Type:/ })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "↻ Nieuwe uitdaging" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Kies werkvorm/ }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { level: 3 })).toBeVisible();
});

test("nieuwe uitdaging blijft bruikbare ontwerpzin tonen", async ({ page }) => {
  const initial = (await challengeHeading(page).innerText()).trim();
  let latest = initial;

  for (let attempt = 0; attempt < 3; attempt++) {
    await page.getByRole("button", { name: "↻ Nieuwe uitdaging" }).click();
    await expect(challengeHeading(page)).toContainText("Ontwerp een");
    latest = (await challengeHeading(page).innerText()).trim();
    if (latest && latest !== initial) {
      break;
    }
  }

  await expect(challengeHeading(page)).toContainText("Ontwerp een");
  expect(initial.length).toBeGreaterThan(0);
  expect(latest).not.toBe(initial);
});

test("filters kunnen worden aangepast en generatie blijft werken", async ({
  page,
}) => {
  await page.getByRole("checkbox", { name: "Beperking", exact: true }).check();
  await page.getByRole("button", { name: /Type:/ }).click();
  await page.getByRole("option", { name: "Systeem" }).click();

  await page.getByRole("button", { name: /Richting:/ }).click();
  await page.getByRole("option", { name: "Schoolomgeving" }).click();

  await page.getByRole("button", { name: /Randvoorwaarde:/ }).click();
  await page.getByRole("option", { name: "Zonder stroom" }).click();

  await page.getByRole("button", { name: "↻ Nieuwe uitdaging" }).click();
  await expect(challengeHeading(page)).toContainText("Ontwerp een");
  await expect(
    page.getByRole("alert").filter({ hasText: "Geen goede combinatie" }),
  ).toHaveCount(0);
});

test("segment lock blijft klikbaar en app blijft genereren", async ({
  page,
}) => {
  const lockButton = page.locator('button[title="Vastzetten"]').first();
  await lockButton.click();
  await expect(
    page.getByRole("button", { name: "Segment ontgrendelen" }).first(),
  ).toBeVisible();

  await page.getByRole("button", { name: "↻ Nieuwe uitdaging" }).click();
  await expect(challengeHeading(page)).toContainText("Ontwerp een");
});

test("werkvorm kiezen wijzigt werkvormpaneel", async ({ page }) => {
  await expect(page.getByRole("heading", { level: 3 })).toHaveText("Crazy 8");

  await page.getByRole("button", { name: /Kies werkvorm/ }).click();
  await page.getByRole("option", { name: "SCAMPER" }).click();

  await expect(page.getByRole("heading", { level: 3 })).toHaveText("SCAMPER");
  await expect(
    page.getByText("Een eerste idee verbeteren via vaste denkstappen."),
  ).toBeVisible();
});

test("idee opslaan, opnieuw gebruiken en verwijderen", async ({ page }) => {
  await page.getByRole("button", { name: "★ Bewaar" }).click();
  await expect(page.getByRole("status")).toContainText("Idee opgeslagen");

  await page
    .getByRole("button", { name: "Opgeslagen ideeën", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { level: 2, name: "Opgeslagen ideeën" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Gebruik opnieuw" }),
  ).toHaveCount(1);

  await page.getByRole("button", { name: "Gebruik opnieuw" }).first().click();
  await expect(challengeHeading(page)).toContainText("Ontwerp een");

  await page
    .getByRole("button", { name: "Opgeslagen ideeën", exact: true })
    .click();
  await page.getByRole("button", { name: "Verwijder" }).first().click();

  await expect(
    page.getByText("Je hebt nog geen ideeën opgeslagen."),
  ).toBeVisible();
});

test("kopieer toont succes bij werkend clipboard", async ({
  page,
  context,
}) => {
  await page.getByRole("checkbox", { name: "Beperking", exact: true }).check();
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          (window as Window & { __copiedText?: string }).__copiedText = text;
        },
      },
    });
  });

  await page.getByRole("button", { name: "📋 Kopieer" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Gekopieerd naar klembord",
  );

  const copiedText = await page.evaluate(
    () => (window as Window & { __copiedText?: string }).__copiedText,
  );
  expect(copiedText).toMatch(
    /aan te pakken[\s\S]*\.\n\nRandvoorwaarde: [^\n]+\.\n\nWerkvorm: /,
  );
  expect(copiedText).toContain("\nDoel: ");
});

test("kopieer toont fallback bij clipboard-fout", async ({ page }) => {
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error("blocked");
        },
      },
    });
  });

  await page.getByRole("button", { name: "📋 Kopieer" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Kopiëren faalde: kopieer handmatig uit het tekstvak",
  );

  const manualTextarea = page.getByRole("textbox", {
    name: "Tekst om handmatig te kopiëren",
  });
  await expect(manualTextarea).toBeVisible();
  await expect(manualTextarea).not.toHaveValue("");
});

test("slotjes wissen en filters resetten houdt app bruikbaar", async ({
  page,
}) => {
  await page.getByRole("button", { name: /Type:/ }).click();
  await page.getByRole("option", { name: "Systeem" }).click();

  const lockButton = page.locator('button[title="Vastzetten"]').first();
  await lockButton.click();
  await expect(
    page.getByRole("button", { name: "Segment ontgrendelen" }).first(),
  ).toBeVisible();

  await page.getByRole("button", { name: "🔓 Slotjes wissen" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Alle slotjes zijn gewist",
  );
  await expect(
    page.getByRole("button", { name: "Segment ontgrendelen" }),
  ).toHaveCount(0);

  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(page.getByRole("status")).toContainText("Filters zijn gereset");
  await expect(page.getByRole("button", { name: /Type:/ })).toContainText(
    "Product",
  );
  await expect(challengeHeading(page)).toContainText("Ontwerp een");
});

test("mobiele basisweergave blijft bruikbaar zonder horizontale overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openHome(page);

  await expect(
    page.getByRole("button", { name: "↻ Nieuwe uitdaging" }),
  ).toBeVisible();
  await expect(challengeHeading(page)).toContainText("Ontwerp een");
  await expect(
    page.getByRole("button", { name: /Kies werkvorm/ }),
  ).toBeVisible();

  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  expect(hasHorizontalOverflow).toBe(false);
});

test("defaults bij openen, herladen en resetten", async ({ page }) => {
  const defaults = async () => {
    for (const [label, text] of [
      ["Type", "Product"],
      ["Richting", "Alle richtingen"],
      ["Randvoorwaarde", "Alle randvoorwaarden"],
      ["Verrassing", "Prikkelend"],
    ]) {
      await expect(
        page.getByRole("button", { name: new RegExp(label + ":") }),
      ).toContainText(text);
    }
    for (const name of ["Context", "Beperking"])
      await expect(
        page.getByRole("checkbox", { name, exact: true }),
      ).not.toBeChecked();
    await expect(
      page.getByRole("button", { name: /Randvoorwaarde:/ }),
    ).toBeDisabled();
    await expect(challengeHeading(page).getByTitle("Vastzetten")).toHaveCount(
      3,
    );
    await expect(page.getByTestId("constraint")).toHaveCount(0);
  };
  await defaults();
  await page.getByLabel("Context", { exact: true }).check();
  await page.reload();
  await defaults();
  await page.getByLabel("Beperking", { exact: true }).check();
  await page.getByRole("button", { name: /Verrassing:/ }).click();
  await page.getByRole("option", { name: "Gek", exact: true }).click();
  await page.getByRole("button", { name: "Reset filters" }).click();
  await defaults();
});

test("onmogelijke filters geven een expliciete melding", async ({ page }) => {
  const form = await challengeHeading(page)
    .locator(".group > .text-white")
    .first()
    .innerText();
  const product = productForms.find((i) => i.text === form)!;
  const direction = directionOptions.find(
    (d) => !product.directions.includes(d.value),
  )!;
  await challengeHeading(page).getByTitle("Vastzetten").first().click();
  const previous = await challengeHeading(page).innerText();
  await page.getByRole("button", { name: /Richting:/ }).click();
  await page.getByRole("option", { name: direction.label }).click();
  await page.getByLabel("Context", { exact: true }).click();
  await expect(page.getByLabel("Context", { exact: true })).not.toBeChecked();
  await expect(page.getByRole("status")).toContainText(
    "Geen passende wijziging",
  );
  await page.getByRole("button", { name: "↻ Nieuwe uitdaging" }).click();
  await expect(
    page.getByText(/Geen goede combinatie gevonden met deze filters/),
  ).toBeVisible();
  await expect(
    page.getByRole("alert").filter({ hasText: "Geen goede combinatie" }),
  ).toContainText("De vorige uitdaging is behouden");
  await page.getByRole("button", { name: "↻ Nieuwe uitdaging" }).click();
  await expect(challengeHeading(page)).toHaveText(previous, {
    useInnerText: true,
  });
  await expect(
    challengeHeading(page).getByRole("button", {
      name: "Segment ontgrendelen",
    }),
  ).toHaveCount(1);
  await page.getByRole("button", { name: /Richting:/ }).click();
  await expect(
    page.getByRole("option", { name: direction.label }),
  ).toHaveAttribute("aria-selected", "true");
});

for (const active of [false, true])
  test(`optionele segmenten bewaren en opnieuw laden (actief: ${active})`, async ({
    page,
  }) => {
    await page
      .getByRole("checkbox", { name: "Beperking", exact: true })
      .setChecked(active);
    await page
      .getByRole("checkbox", { name: "Context", exact: true })
      .setChecked(active);
    await page.getByRole("button", { name: "★ Bewaar" }).click();
    await page.reload();
    await page
      .getByRole("button", { name: "Opgeslagen ideeën", exact: true })
      .click();
    await page.getByRole("button", { name: "Gebruik opnieuw" }).click();
    await expect(
      page.getByRole("checkbox", { name: "Context", exact: true }),
    ).toBeChecked({ checked: active });
    await expect(
      page.getByRole("checkbox", { name: "Beperking", exact: true }),
    ).toBeChecked({ checked: active });
    await expect(page.getByTestId("constraint")).toHaveCount(active ? 1 : 0);
    await expect(challengeHeading(page).getByTitle("Vastzetten")).toHaveCount(
      active ? 4 : 3,
    );
  });

test("maak beter verschijnt naast de ontwerpzin", async ({ page }) => {
  await page.getByRole("button", { name: /Maak beter/ }).click();
  await page
    .getByRole("option", { name: "Maak duurzamer", exact: true })
    .click();
  await expect(
    page.getByText(
      "Gebruik herbruikbare materialen en ontwerp voor reparatie.",
    ),
  ).toBeVisible();
});

test("mobiele dropdown blijft bereikbaar en lange filterlabels passen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const name of ["📋 Kopieer", "★ Bewaar", "Opgeslagen ideeën"]) {
    const bounds = await page
      .getByRole("button", { name, exact: true })
      .boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
  }
  await page.getByLabel("Beperking", { exact: true }).check();
  await page.getByRole("button", { name: /Randvoorwaarde:/ }).click();
  await page
    .getByRole("option", {
      name: "Veilig te testen met schaalmodel",
      exact: true,
    })
    .click();
  const filter = page.getByRole("button", { name: /Randvoorwaarde:/ });
  await expect(filter).toContainText("Veilig te testen met schaalmodel");
  const bounds = await filter.boundingBox();
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: /Kies werkvorm/ }).click();
  await page.getByRole("option", { name: "SCAMPER", exact: true }).click();
  await expect(page.getByRole("heading", { level: 3 })).toHaveText("SCAMPER");
});

test("onafhankelijke toggles, herhaalde verversing en slotjes", async ({
  page,
}) => {
  const heading = challengeHeading(page);
  const texts = () => heading.locator(".group > .text-white").allTextContents();
  const core = await texts();
  await page.getByRole("button", { name: /Kies werkvorm/ }).click();
  await page.getByRole("option", { name: "SCAMPER", exact: true }).click();
  await heading.getByTitle("Vastzetten").first().click();
  await page.getByLabel("Beperking", { exact: true }).check();
  const restriction = await page.getByTestId("constraint").innerText();
  expect(await texts()).toEqual(core);
  await page.getByLabel("Context", { exact: true }).check();
  expect((await texts()).slice(0, 3)).toEqual(core);
  await expect(page.getByTestId("constraint")).toHaveText(restriction, {
    useInnerText: true,
  });
  await page.getByTestId("constraint").getByTitle("Vastzetten").click();
  await page.getByLabel("Beperking", { exact: true }).click();
  await expect(page.getByLabel("Beperking", { exact: true })).toBeChecked();
  await expect(page.getByRole("status")).toContainText("Ontgrendel");
  await page.getByTestId("constraint").getByTitle("Vastzetten").click();
  const context = (await texts())[3];
  await page.getByLabel("Beperking", { exact: true }).uncheck();
  expect(await texts()).toEqual([...core, context]);
  await page.getByLabel("Context", { exact: true }).uncheck();
  expect(await texts()).toEqual(core);
  const seen = new Set([core[2]]);
  for (let i = 0; i < 5; i++) {
    await heading.getByTitle("Alleen dit segment verversen").nth(2).click();
    const parts = await texts();
    expect(parts.slice(0, 2)).toEqual(core.slice(0, 2));
    expect(seen.has(parts[2])).toBe(false);
    seen.add(parts[2]);
  }
  await expect(
    heading.getByTitle("Alleen dit segment verversen").first(),
  ).toBeDisabled();
  await expect(page.getByRole("heading", { level: 3 })).toHaveText("SCAMPER");
});

for (const [width, height] of [
  [390, 844],
  [1024, 768],
  [1440, 900],
  [1920, 1080],
]) {
  test(`lange opgeslagen uitdaging en typografie op ${width} × ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const segments = {
      productForm: productForms.find(
        (i) => i.id === "pf-compacte-gereedschapsorganizer",
      )!,
      audience: audiences.find(
        (i) => i.text === "mensen die met krukken lopen",
      )!,
      problem: problems.find((i) => i.text === "schade aan breekbare spullen")!,
      market: markets.find(
        (i) => i.contextPhrase === "in een leslokaal met verrijdbare tafels",
      )!,
      constraint: constraints.find(
        (i) => i.text === "met standaardgereedschap te repareren",
      )!,
    };
    const time = new Date().toISOString();
    const saved = {
      segments,
      id: "oud",
      sentence: formatIdeaSentence(segments),
      signature: ideaSignature(segments),
      createdAt: time,
      savedAt: time,
      input: { type: "product" },
    };
    await page.evaluate(
      (idea) =>
        localStorage.setItem(
          "ontwerpprikkel.savedIdeas.v5",
          JSON.stringify([idea]),
        ),
      saved,
    );
    await page.reload();
    await page
      .getByRole("button", { name: "Opgeslagen ideeën", exact: true })
      .click();
    await page.getByRole("button", { name: "Gebruik opnieuw" }).click();
    await expect(page.getByLabel("Context", { exact: true })).toBeChecked();
    await expect(page.getByLabel("Beperking", { exact: true })).toBeChecked();
    const layout = await page.evaluate(() => {
      const heading = document.querySelector("h1")!,
        constraint = document.querySelector('[data-testid="constraint"]')!;
      const typography = (el: Element) => {
        const s = getComputedStyle(el);
        return [
          s.fontSize,
          s.fontWeight,
          s.lineHeight,
          s.letterSpacing,
          s.textAlign,
          ...Array.from(
            el.querySelectorAll(
              ":scope > span:first-child,.group > .text-white",
            ),
          )
            .map((n) => getComputedStyle(n).color)
            .slice(0, 2),
        ];
      };
      const a = constraint.getBoundingClientRect(),
        b = document.querySelector("aside")!.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(constraint);
      return {
        heading: typography(heading),
        constraint: typography(constraint),
        overlap:
          a.left < b.right &&
          a.right > b.left &&
          a.top < b.bottom &&
          a.bottom > b.top,
        fits: Array.from(range.getClientRects()).every(
          (r) => r.left >= 0 && r.right <= innerWidth + 1,
        ),
        overflow: document.documentElement.scrollWidth > innerWidth,
      };
    });
    expect(layout.heading).toEqual(layout.constraint);
    expect(layout.overlap).toBe(false);
    expect(layout.fits).toBe(true);
    expect(layout.overflow).toBe(false);
  });
}

test("verversen met één geldige productvorm behoudt de opdracht", async ({
  page,
}) => {
  await page.getByRole("button", { name: /Type:/ }).click();
  await page.getByRole("option", { name: "Ruimte", exact: true }).click();
  await page.getByRole("button", { name: /Richting:/ }).click();
  await page.getByRole("option", { name: /Fietsenstalling/ }).click();
  await page.getByRole("button", { name: /Nieuwe uitdaging/ }).click();
  const heading = challengeHeading(page);
  const text = await heading.innerText();
  await heading.getByTitle("Alleen dit segment verversen").first().click();
  await expect(page.getByRole("status")).toContainText(
    "Geen ander passend onderdeel",
  );
  await expect(heading).toHaveText(text, { useInnerText: true });
});
