import { expect, Page, test } from "@playwright/test";

const MOCK_ENTRY = {
  id: "w_shlama",
  pos: "noun",
  word: "ܫܠܡܐ",
  canonical_form: "ܫܠܵܡܵܐ",
  canonical_phonetic: "shlama",
  canonical_latin: "šlāmā",
  senses_count: 1,
  roots: ["ܫ ܠ ܡ"],
  senses: [{ glosses: ["peace", "hello"] }],
  sounds: [{ tags: ["Standard"], ipa: "[ʃlɑːmɑː]" }],
};

const EXPECTED_LINKS = [
  { name: "Wiktionary contributors", href: "https://en.wiktionary.org/" },
  { name: "Kaikki.org", href: "https://kaikki.org/" },
  { name: "CC BY-SA 4.0", href: "https://creativecommons.org/licenses/by-sa/4.0/" },
];

async function mockTypesense(page: Page) {
  await page.route("**/collections/*/documents/search*", async (route) => {
    const url = new URL(route.request().url());
    const filterBy = url.searchParams.get("filter_by") || "";
    const idMatch = filterBy.match(/^id:=(.+)$/);
    if (idMatch) {
      const targetId = decodeURIComponent(idMatch[1]);
      const found = targetId === MOCK_ENTRY.id ? MOCK_ENTRY : null;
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
      body: JSON.stringify({
        found: 1,
        hits: [{ document: MOCK_ENTRY }],
      }),
    });
  });

  await page.route("**/multi_search*", async (route) => {
    const body = route.request().postDataJSON() as { searches?: unknown[] } | null;
    const count = body?.searches?.length ?? 1;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        results: Array.from({ length: count }, () => ({
          found: 1,
          hits: [{ document: MOCK_ENTRY }],
          facet_counts: [],
          page: 1,
          out_of: 1,
          request_params: { collection_name: "assyrian_dictionary", per_page: 10 },
          search_time_ms: 1,
        })),
      }),
    });
  });
}

async function assertAttributionFooter(
  page: Page,
  expectedVariant: "default" | "compact"
) {
  const footer = page.locator('footer[aria-label="Data attribution and license"]');
  await expect(footer).toBeVisible();
  await expect(footer).toHaveAttribute("data-attribution-variant", expectedVariant);

  await expect(footer).toContainText("Tatu Ylönen");
  await expect(footer).toContainText("Wiktextract");
  await expect(footer).toContainText("AIITranslit.py");
  await expect(footer).toContainText(/normalization/i);
  await expect(footer).toContainText(/deduplication/i);

  for (const expected of EXPECTED_LINKS) {
    const link = footer.getByRole("link", { name: expected.name });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", expected.href);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }
}

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth);
}

test.describe("Wiktionary & Kaikki CC BY-SA 4.0 attribution", () => {
  test.beforeEach(async ({ page }) => {
    await mockTypesense(page);
  });

  test("renders default attribution on empty home while keeping hero centered (desktop)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/");

    await assertAttributionFooter(page, "default");
    await assertNoHorizontalOverflow(page);

    // Verify empty-home hero block stays dead-center vertically & horizontally
    const mainBox = await page.locator("main").boundingBox();
    const footerBox = await page
      .locator('footer[aria-label="Data attribution and license"]')
      .boundingBox();
    expect(mainBox).not.toBeNull();
    expect(footerBox).not.toBeNull();

    const mainCenterX = mainBox!.x + mainBox!.width / 2;
    const mainCenterY = mainBox!.y + mainBox!.height / 2;
    expect(Math.abs(mainCenterX - 1280 / 2)).toBeLessThan(8);
    expect(Math.abs(mainCenterY - 720 / 2)).toBeLessThan(16);

    // Footer sits cleanly below hero with no overlap
    expect(footerBox!.y).toBeGreaterThanOrEqual(mainBox!.y + mainBox!.height);
  });

  test("renders default attribution cleanly on empty home on 390x844 mobile", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    await assertAttributionFooter(page, "default");
    await assertNoHorizontalOverflow(page);

    const mainBox = await page.locator("main").boundingBox();
    const footerBox = await page
      .locator('footer[aria-label="Data attribution and license"]')
      .boundingBox();
    expect(mainBox).not.toBeNull();
    expect(footerBox).not.toBeNull();
    expect(Math.abs(mainBox!.y + mainBox!.height / 2 - 844 / 2)).toBeLessThan(16);
    expect(footerBox!.y).toBeGreaterThanOrEqual(mainBox!.y + mainBox!.height);
  });

  test("renders compact attribution in /word/[id] card footer (desktop & 390x844 mobile)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/word/w_shlama");

    await expect(page.getByRole("heading", { name: "ܫܠܵܡܵܐ" })).toBeVisible();
    const articleFooter = page
      .locator("article")
      .locator('footer[aria-label="Data attribution and license"]');
    await expect(articleFooter).toBeVisible();
    await assertAttributionFooter(page, "compact");
    await assertNoHorizontalOverflow(page);

    await page.setViewportSize({ width: 390, height: 844 });
    await assertAttributionFooter(page, "compact");
    await assertNoHorizontalOverflow(page);
  });

  test("renders default attribution on /saved (390x844 mobile)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/saved");

    await expect(
      page.getByRole("heading", { name: /Saved & Review/i })
    ).toBeVisible();
    await assertAttributionFooter(page, "default");
    await assertNoHorizontalOverflow(page);
  });

  test("renders default attribution on /root/[root] (390x844 mobile)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/root/${encodeURIComponent("ܫ ܠ ܡ")}`);

    await expect(page.getByRole("heading", { name: "ܫ ܠ ܡ" })).toBeVisible();
    await assertAttributionFooter(page, "default");
    await assertNoHorizontalOverflow(page);
  });
});
