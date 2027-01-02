import { test, expect, Page } from "@playwright/test";

const MOCK_ENTRIES = {
  kalba: {
    id: "w_kalba",
    pos: "noun",
    word: "ܟܠܒܐ",
    canonical_form: "ܟܲܠܒܵܐ",
    canonical_phonetic: "kalba",
    senses_count: 2,
    senses: [{ glosses: ["dog"] }],
    sounds: [
      { tags: ["Standard"], ipa: "[kal.bɑː]" },
      { note: "Nineveh Plains", ipa: "[kal.bɑː]" },
      { note: "Tyari", ipa: "[kæl.bɑː]" },
      { note: "Urmia", ipa: "[t͡ʃæl.bɑː]" },
      { note: "Urmia", ipa: "[t͡ʃæl.vɑː]" },
    ],
  },
  emma: {
    id: "w_emma",
    pos: "noun",
    word: "ܐܡܐ",
    canonical_form: "ܐܸܡܵܐ",
    canonical_phonetic: "emma",
    senses_count: 2,
    senses: [{ glosses: ["mother"] }],
    sounds: [
      { tags: ["Standard"], ipa: "[ˈʔɪm.mɑː]" },
      { note: "Nineveh Plains", ipa: "[ʔɪmma]" },
      { note: "Nineveh Plains", ipa: "[jɪmma]" },
      { note: "Urmia", ipa: "[jɪmma]" },
    ],
  },
  qadem: {
    id: "w_qadem",
    pos: "verb",
    word: "ܩܕܡ",
    canonical_form: "ܩܵܕ݂ܹܡ",
    canonical_phonetic: "qadem",
    senses_count: 1,
    senses: [{ glosses: ["to advance", "to go forward"] }],
    sounds: [
      { tags: ["Standard"], ipa: "[qɑːðeːm]" },
      { note: "Nineveh Plains", ipa: "[qɑːðɪmː]" },
      { note: "Urmia", ipa: "[qɑːdɪmː]" },
    ],
  },
  shlama: {
    id: "w_shlama",
    pos: "noun",
    word: "ܫܠܡܐ",
    canonical_form: "ܫܠܵܡܵܐ",
    canonical_phonetic: "shlama",
    senses_count: 1,
    senses: [{ glosses: ["peace", "hello"] }],
    sounds: [{ tags: ["Standard"], ipa: "[ʃlɑːmɑː]" }],
  },
  pnita: {
    id: "w_pnita",
    pos: "noun",
    word: "ܦܢܝܬܐ",
    canonical_form: "ܦܢܝܼܬ݂ܵܐ",
    canonical_phonetic: "pnitha",
    senses_count: 1,
    senses: [{ glosses: ["region", "direction"] }],
    sounds: [
      { tags: ["Standard", "singular"], ipa: "[pəniːθɑː]" },
      { tags: ["plural"], ipa: "[pɪn.jɑːθɑː]" },
    ],
  },
};

const ALL_ENTRIES = Object.values(MOCK_ENTRIES);

async function mockTypesense(page: Page) {
  await page.route("**/collections/*/documents/search*", async (route) => {
    const url = new URL(route.request().url());
    const filterBy = url.searchParams.get("filter_by") || "";
    const idMatch = filterBy.match(/^id:=(.+)$/);
    if (idMatch) {
      const targetId = decodeURIComponent(idMatch[1]);
      const found = ALL_ENTRIES.find((entry) => entry.id === targetId);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          found: found ? 1 : 0,
          hits: found ? [{ document: found }] : [],
        }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ found: 0, hits: [] }),
    });
  });
}

test.describe("Dialect IPA comparison table", () => {
  test.beforeEach(async ({ page }) => {
    await mockTypesense(page);
  });

  test("renders regional dialect rows for ܟܲܠܒܵܐ in canonical order", async ({
    page,
  }) => {
    await page.goto("/word/w_kalba");
    const section = page.getByRole("region", { name: "Pronunciation" });
    await expect(section).toBeVisible();

    const table = section.getByRole("table");
    await expect(table).toBeVisible();

    const rows = section.locator("[data-dialect-row]");
    await expect(rows).toHaveCount(4);

    const rowOrder = await rows.evaluateAll((els) =>
      els.map((el) => el.getAttribute("data-dialect-row"))
    );
    expect(rowOrder).toEqual(["Standard", "Urmia", "Nineveh Plains", "Tyari"]);

    await expect(
      section.locator('[data-dialect-row="Urmia"]')
    ).toContainText("[t͡ʃæl.bɑː]");
    await expect(
      section.locator('[data-dialect-row="Urmia"]')
    ).toContainText("[t͡ʃæl.vɑː]");
    await expect(
      section.locator('[data-dialect-row="Tyari"]')
    ).toContainText("[kæl.bɑː]");
    await expect(section).toContainText("Showing pronunciation across 4 dialects.");
  });

  test("renders distinct regional rows for ܐܸܡܵܐ", async ({ page }) => {
    await page.goto("/word/w_emma");
    const section = page.getByRole("region", { name: "Pronunciation" });
    await expect(section.getByRole("table")).toBeVisible();

    const rows = section.locator("[data-dialect-row]");
    await expect(rows).toHaveCount(3);
    await expect(
      section.locator('[data-dialect-row="Standard"]')
    ).toContainText("[ˈʔɪm.mɑː]");
    await expect(
      section.locator('[data-dialect-row="Nineveh Plains"]')
    ).toContainText("[ʔɪmma]");
    await expect(
      section.locator('[data-dialect-row="Nineveh Plains"]')
    ).toContainText("[jɪmma]");
    await expect(
      section.locator('[data-dialect-row="Urmia"]')
    ).toContainText("[jɪmma]");
  });

  test("renders distinct regional rows for ܩܵܕ݂ܹܡ", async ({ page }) => {
    await page.goto("/word/w_qadem");
    const section = page.getByRole("region", { name: "Pronunciation" });
    await expect(section.getByRole("table")).toBeVisible();

    const rows = section.locator("[data-dialect-row]");
    await expect(rows).toHaveCount(3);
    await expect(
      section.locator('[data-dialect-row="Standard"]')
    ).toContainText("[qɑːðeːm]");
    await expect(
      section.locator('[data-dialect-row="Urmia"]')
    ).toContainText("[qɑːdɪmː]");
    await expect(
      section.locator('[data-dialect-row="Nineveh Plains"]')
    ).toContainText("[qɑːðɪmː]");
  });

  test("renders compact layout without a table for Standard-only entries", async ({
    page,
  }) => {
    await page.goto("/word/w_shlama");
    const section = page.getByRole("region", { name: "Pronunciation" });
    await expect(section).toBeVisible();
    await expect(
      section.locator('[data-pronunciation-layout="compact"]')
    ).toBeVisible();
    await expect(section.getByRole("table")).toHaveCount(0);
    await expect(section).toContainText("Standard");
    await expect(section).toContainText("[ʃlɑːmɑː]");
    await expect(section).toContainText(
      "Only Standard IPA is available for this entry."
    );
  });

  test("keeps grammatical qualifiers separate from dialect labels", async ({
    page,
  }) => {
    await page.goto("/word/w_pnita");
    const section = page.getByRole("region", { name: "Pronunciation" });
    await expect(section.getByRole("table")).toBeVisible();

    const standardRow = section.locator('[data-dialect-row="Standard"]');
    await expect(standardRow.getByRole("rowheader")).toHaveText("Standard");
    await expect(standardRow).toContainText("singular");
    await expect(standardRow).toContainText("[pəniːθɑː]");

    const generalRow = section.locator('[data-dialect-row="General"]');
    await expect(generalRow.getByRole("rowheader")).toHaveText("General");
    await expect(generalRow).toContainText("plural");
    await expect(generalRow).toContainText("[pɪn.jɑːθɑː]");
  });

  test("renders without horizontal overflow on 390x844 mobile", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    for (const id of ["w_kalba", "w_emma", "w_qadem", "w_shlama"]) {
      await page.goto(`/word/${id}`);
      const section = page.getByRole("region", { name: "Pronunciation" });
      await expect(section).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(overflow, `horizontal overflow on /word/${id}`).toBeLessThanOrEqual(
        0
      );
    }
  });
});
