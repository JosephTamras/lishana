import { test, expect, Page } from '@playwright/test';

const SHLM_ENTRIES = [
  {
    id: 'w_shlama',
    pos: 'noun',
    word: 'ܫܠܵܡܵܐ',
    canonical_form: 'ܫܠܵܡܵܐ',
    canonical_phonetic: 'shlama',
    canonical_latin: 'šlāmā',
    senses_count: 4,
    roots: ['ܫ ܠ ܡ'],
    senses: [
      { glosses: ['peace', 'harmony'] },
      { glosses: ['greeting', 'hello'] },
      { glosses: ['safety'] },
      { glosses: ['well-being'] },
    ],
  },
  {
    id: 'w_shlem',
    pos: 'verb',
    word: 'ܫܵܠܹܡ',
    canonical_form: 'ܫܵܠܹܡ',
    canonical_phonetic: 'shalem',
    canonical_latin: 'šālēm',
    senses_count: 3,
    roots: ['ܫ ܠ ܡ'],
    senses: [
      { glosses: ['to be complete'] },
      { glosses: ['to agree'] },
      { glosses: ['to make peace'] },
    ],
  },
  {
    id: 'w_mashlem',
    pos: 'verb',
    word: 'ܡܲܫܠܸܡ',
    canonical_form: 'ܡܲܫܠܸܡ',
    canonical_phonetic: 'mashlem',
    canonical_latin: 'mašlim',
    senses_count: 5,
    roots: ['ܫ ܠ ܡ'],
    senses: [
      { glosses: ['to deliver', 'to hand over'] },
      { glosses: ['to complete', 'to finish'] },
      { glosses: ['to betray'] },
      { glosses: ['to greet'] },
      { glosses: ['to surrender'] },
    ],
  },
  {
    id: 'w_shalim',
    pos: 'verb',
    word: 'ܡܫܲܠܸܡ',
    canonical_form: 'ܡܫܲܠܸܡ',
    canonical_phonetic: 'mshalem',
    canonical_latin: 'mšallim',
    senses_count: 3,
    roots: ['ܫ ܠ ܡ'],
    senses: [
      { glosses: ['to finish'] },
      { glosses: ['to pay in full'] },
      { glosses: ['to fulfill'] },
    ],
  },
  {
    id: 'w_shlamuta',
    pos: 'noun',
    word: 'ܫܲܠܡܘܼܬ݂ܵܐ',
    canonical_form: 'ܫܲܠܡܘܼܬ݂ܵܐ',
    canonical_phonetic: 'shalmutha',
    senses_count: 2,
    roots: ['ܫ ܠ ܡ'],
    senses: [{ glosses: ['completeness'] }, { glosses: ['perfection'] }],
  },
  {
    id: 'w_shulama',
    pos: 'noun',
    word: 'ܫܘܼܠܵܡܵܐ',
    canonical_form: 'ܫܘܼܠܵܡܵܐ',
    canonical_phonetic: 'shulama',
    senses_count: 1,
    roots: ['ܫ ܠ ܡ'],
    senses: [{ glosses: ['end', 'conclusion'] }],
  },
  {
    id: 'w_shlima',
    pos: 'adj',
    word: 'ܫܠܝܼܡܵܐ',
    canonical_form: 'ܫܠܝܼܡܵܐ',
    canonical_phonetic: 'shlima',
    senses_count: 2,
    roots: ['ܫ ܠ ܡ'],
    senses: [{ glosses: ['complete', 'whole'] }, { glosses: ['peaceful'] }],
  },
  {
    id: 'w_mshulma',
    pos: 'adj',
    word: 'ܡܫܘܼܠܡܵܐ',
    canonical_form: 'ܡܫܘܼܠܡܵܐ',
    canonical_phonetic: 'mshulma',
    senses_count: 1,
    roots: ['ܫ ܠ ܡ'],
    senses: [{ glosses: ['finished', 'completed'] }],
  },
  {
    id: 'w_bshlama',
    pos: 'intj',
    word: 'ܒܫܠܵܡܵܐ',
    canonical_form: 'ܒܫܠܵܡܵܐ',
    canonical_phonetic: 'bshlama',
    senses_count: 1,
    roots: ['ܫ ܠ ܡ'],
    senses: [{ glosses: ['in peace', 'farewell'] }],
  },
];

const PIE_ENTRIES = [
  {
    id: 'w_zurna',
    pos: 'noun',
    word: 'ܙܘܼܪܢܵܐ',
    canonical_form: 'ܙܘܼܪܢܵܐ',
    canonical_phonetic: 'zurna',
    senses_count: 1,
    roots: ['*kerh₂-'],
    senses: [{ glosses: ['horn', 'zurna'] }],
  },
];

function extractFilterValues(filterBy: string): string[] {
  const match = filterBy.match(/^roots:=\[(.*)\]$/);
  if (!match) return [];
  const inner = match[1];
  const values: string[] = [];
  const re = /`([^`]*)`/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(inner)) !== null) {
    values.push(m[1]);
  }
  return values;
}

async function mockTypesense(
  page: Page,
  options?: {
    onFilter?: (filterBy: string) => void;
    failRootRequests?: boolean;
  }
) {
  const allEntries = [...SHLM_ENTRIES, ...PIE_ENTRIES];
  await page.route('**/collections/*/documents/search*', async (route) => {
    const url = new URL(route.request().url());
    const filterBy = url.searchParams.get('filter_by') || '';

    if (filterBy.startsWith('id:=')) {
      const id = filterBy.slice('id:='.length);
      const found = allEntries.filter((e) => e.id === id);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          found: found.length,
          hits: found.map((document) => ({ document })),
        }),
      });
      return;
    }

    if (filterBy.startsWith('roots:=')) {
      options?.onFilter?.(filterBy);
      if (options?.failRootRequests) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Internal error' }),
        });
        return;
      }

      const candidates = extractFilterValues(filterBy);
      const found = allEntries.filter((entry) =>
        entry.roots.some((r) => candidates.includes(r))
      );
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          found: found.length,
          hits: found.map((document) => ({ document })),
        }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ found: 0, hits: [] }),
    });
  });
}

test.describe('Semitic Root Explorer (/root/[root])', () => {
  test('displays root header, POS groups sorted by senses_count desc, and links to words', async ({
    page,
  }) => {
    await mockTypesense(page);
    await page.goto('/root/' + encodeURIComponent('ܫ-ܠ-ܡ'));

    await expect(page.locator('h1')).toContainText('ܫ ܠ ܡ');
    await expect(page.getByText('9 entries')).toBeVisible();

    // POS jump pills appear in canonical order
    const jumpNav = page.locator('[aria-label="Jump to part of speech"]');
    await expect(jumpNav.getByRole('link', { name: /Verbs\s*3/ })).toBeVisible();
    await expect(jumpNav.getByRole('link', { name: /Nouns\s*3/ })).toBeVisible();
    await expect(jumpNav.getByRole('link', { name: /Adjectives\s*2/ })).toBeVisible();
    await expect(jumpNav.getByRole('link', { name: /Interjections\s*1/ })).toBeVisible();

    // Group order: Verbs -> Nouns -> Adjectives -> Interjections
    const sectionHeadings = await page.locator('main section h2').allTextContents();
    expect(sectionHeadings).toEqual(['Verbs', 'Nouns', 'Adjectives', 'Interjections']);

    // Within Verbs: mashlem (5) -> mshalem (3, alpha) -> shalem (3, alpha)
    const verbCards = page.locator('#pos-verb a[href^="/word/"]');
    await expect(verbCards).toHaveCount(3);
    await expect(verbCards.nth(0)).toContainText('mashlem');
    await expect(verbCards.nth(0)).toContainText('5 senses');
    await expect(verbCards.nth(1)).toContainText('mshalem');
    await expect(verbCards.nth(2)).toContainText('shalem');

    // Within Nouns: shlama (4) -> shalmutha (2) -> shulama (1)
    const nounCards = page.locator('#pos-noun a[href^="/word/"]');
    await expect(nounCards).toHaveCount(3);
    await expect(nounCards.nth(0)).toContainText('shlama');
    await expect(nounCards.nth(1)).toContainText('shalmutha');
    await expect(nounCards.nth(2)).toContainText('shulama');

    // Clicking an entry navigates to /word/[id]
    await nounCards.nth(0).evaluate((el) => (el as HTMLAnchorElement).click());
    await expect(page).toHaveURL(/\/word\/w_shlama$/);
    await expect(page.locator('h1')).toContainText('ܫܠܵܡܵܐ');
  });

  test('normalizes compact, spaced, and vocalized URL variants to query the same root', async ({
    page,
  }) => {
    const seenFilters: string[] = [];
    await mockTypesense(page, { onFilter: (f) => seenFilters.push(f) });

    for (const variant of ['ܫܠܡ', 'ܫ ܠ ܡ', 'ܫܲ-ܠܸ-ܡ']) {
      seenFilters.length = 0;
      await page.goto('/root/' + encodeURIComponent(variant));
      await expect(page.locator('h1')).toContainText('ܫ ܠ ܡ');
      await expect(page.getByText('9 entries')).toBeVisible();
      expect(seenFilters.length).toBeGreaterThan(0);
      expect(extractFilterValues(seenFilters[0])).toContain('ܫ ܠ ܡ');
    }
  });

  test('cross-links clickable root badge and related words preview from /word/[id]', async ({
    page,
  }) => {
    await mockTypesense(page);
    await page.goto('/word/w_shlama');

    await expect(page.locator('h1')).toContainText('ܫܠܵܡܵܐ');

    // Clickable root badge in header points to canonical hyphenated slug
    const rootBadge = page.locator('header a[href*="/root/"]').first();
    await expect(rootBadge).toBeVisible();
    await expect(rootBadge).toContainText('ܫ ܠ ܡ');
    const expectedPath = '/root/' + encodeURIComponent('ܫ-ܠ-ܡ');
    await expect(rootBadge).toHaveAttribute('href', expectedPath);

    // Related words preview shows top 6 entries excluding current word (w_shlama)
    const relatedSection = page.locator('section[aria-label="Related words from this root"]');
    await expect(relatedSection).toBeVisible();
    const previewCards = relatedSection.locator('a[href^="/word/"]');
    await expect(previewCards).toHaveCount(6);
    await expect(relatedSection.locator('a[href="/word/w_shlama"]')).toHaveCount(0);
    // Highest frequency related word (mashlem, 5 senses) appears first
    await expect(previewCards.first()).toContainText('mashlem');

    // View all link navigates to /root/ܫ-ܠ-ܡ
    const viewAll = relatedSection.getByRole('link', { name: /View all \(9\)/ });
    await expect(viewAll).toHaveAttribute('href', expectedPath);
    await viewAll.evaluate((el) => (el as HTMLAnchorElement).click());
    await expect(page).toHaveURL(new RegExp(expectedPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'));
    await expect(page.locator('h1')).toContainText('ܫ ܠ ܡ');
  });

  test('shows empty state when no words match a root', async ({ page }) => {
    await mockTypesense(page);
    await page.goto('/root/' + encodeURIComponent('ܙ-ܙ-ܙ'));

    await expect(page.getByText(/No words found for root/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to search' }).last()).toBeVisible();
  });

  test('shows error state and recovers on retry', async ({ page }) => {
    let shouldFail = true;
    await page.route('**/collections/*/documents/search*', async (route) => {
      if (shouldFail) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Server error' }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          found: SHLM_ENTRIES.length,
          hits: SHLM_ENTRIES.map((document) => ({ document })),
        }),
      });
    });

    await page.goto('/root/' + encodeURIComponent('ܫ-ܠ-ܡ'));
    await expect(page.getByText('Unable to load entries for this root right now.')).toBeVisible();

    shouldFail = false;
    await page.getByRole('button', { name: 'Try again' }).evaluate((el) => (el as HTMLElement).click());
    await expect(page.getByText('9 entries')).toBeVisible();
  });

  test('handles non-Syriac root values safely with LTR layout', async ({ page }) => {
    await mockTypesense(page);
    await page.goto('/root/' + encodeURIComponent('*kerh₂-'));

    const heading = page.locator('h1');
    await expect(heading).toContainText('*kerh₂-');
    await expect(heading).toHaveAttribute('dir', 'ltr');
    await expect(page.getByText('1 entry')).toBeVisible();
    await expect(page.locator('#pos-noun a[href="/word/w_zurna"]')).toContainText('zurna');
  });

  test('renders cleanly without horizontal overflow on 390px mobile viewport', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockTypesense(page);

    await page.goto('/root/' + encodeURIComponent('ܫ-ܠ-ܡ'));
    await expect(page.locator('h1')).toContainText('ܫ ܠ ܡ');
    await expect(page.getByText('9 entries')).toBeVisible();
    const rootOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(rootOverflow).toBeLessThanOrEqual(0);

    await page.goto('/word/w_shlama');
    await expect(page.locator('section[aria-label="Related words from this root"]')).toBeVisible();
    const wordOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(wordOverflow).toBeLessThanOrEqual(0);
  });
});
