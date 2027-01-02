import { test, expect, Page } from '@playwright/test';

interface MockDoc {
  id: string;
  pos: string;
  word: string;
  word_unvocalized: string;
  canonical_form: string;
  canonical_form_unvocalized: string;
  canonical_phonetic: string;
  senses: Array<{ glosses: string[] }>;
  topics: string[];
  categories: string[];
}

const MOCK_DOCS: MockDoc[] = [
  {
    id: 'doc-water-noun',
    pos: 'noun',
    word: 'ܡܲܝ̈ܵܐ',
    word_unvocalized: 'ܡܝܐ',
    canonical_form: 'ܡܲܝ̈ܵܐ',
    canonical_form_unvocalized: 'ܡܝܐ',
    canonical_phonetic: 'maya',
    senses: [{ glosses: ['water'] }],
    topics: ['sciences', 'natural-sciences'],
    categories: [
      'Assyrian Neo-Aramaic entries with incorrect language header',
      'Pages with entries',
      'Water',
    ],
  },
  {
    id: 'doc-water-verb',
    pos: 'verb',
    word: 'ܡܲܫܩܹܐ',
    word_unvocalized: 'ܡܫܩܐ',
    canonical_form: 'ܡܲܫܩܹܐ',
    canonical_form_unvocalized: 'ܡܫܩܐ',
    canonical_phonetic: 'mashqe',
    senses: [{ glosses: ['to water, to give something to drink'] }],
    topics: ['lifestyle'],
    categories: ['Pages with entries'],
  },
  {
    id: 'doc-water-adj',
    pos: 'adj',
    word: 'ܡܲܝܵܢܵܝܵܐ',
    word_unvocalized: 'ܡܝܢܝܐ',
    canonical_form: 'ܡܲܝܵܢܵܝܵܐ',
    canonical_form_unvocalized: 'ܡܝܢܝܐ',
    canonical_phonetic: 'mayanaya',
    senses: [{ glosses: ['watery, aquatic'] }],
    topics: ['sciences'],
    categories: ['Assyrian Neo-Aramaic terms with non-redundant manual transliterations'],
  },
  {
    id: 'doc-kalba-noun',
    pos: 'noun',
    word: 'ܟܲܠܒܵܐ',
    word_unvocalized: 'ܟܠܒܐ',
    canonical_form: 'ܟܲܠܒܵܐ',
    canonical_form_unvocalized: 'ܟܠܒܐ',
    canonical_phonetic: 'kalba',
    senses: [{ glosses: ['dog'] }],
    topics: ['natural-sciences'],
    categories: ['Animals', 'Pages with entries'],
  },
  {
    id: 'doc-doctor-noun',
    pos: 'noun',
    word: 'ܐܵܣܝܵܐ',
    word_unvocalized: 'ܐܣܝܐ',
    canonical_form: 'ܐܵܣܝܵܐ',
    canonical_form_unvocalized: 'ܐܣܝܐ',
    canonical_phonetic: 'asya',
    senses: [{ glosses: ['doctor, physician'] }],
    topics: ['medicine'],
    categories: ['Occupations', 'Medicine', 'Pages with entries'],
  },
  {
    id: 'doc-greet-phrase',
    pos: 'phrase',
    word: 'ܫܠܵܡܵܐ ܥܲܠܘܼܟ݂',
    word_unvocalized: 'ܫܠܡܐ ܥܠܘܟ',
    canonical_form: 'ܫܠܵܡܵܐ ܥܲܠܘܼܟ݂',
    canonical_form_unvocalized: 'ܫܠܡܐ ܥܠܘܟ',
    canonical_phonetic: 'shlama alokh',
    senses: [{ glosses: ['peace be upon you'] }],
    topics: ['religion'],
    categories: ['Greetings', 'Pages with 1 entry'],
  },
];

interface RecordedSearch {
  q: string;
  query_by: string;
  filter_by: string;
  facet_by: string;
}

function parseFilterValues(filterBy: string, field: string): string[] {
  const re = new RegExp(`${field}:=\\[([^\\]]+)\\]|${field}:=\`([^\`]+)\`|${field}:=([^\\s&]+)`);
  const match = filterBy.match(re);
  if (!match) return [];
  if (match[1]) {
    return match[1]
      .split(',')
      .map((s) => s.trim().replace(/^`|`$/g, ''))
      .filter(Boolean);
  }
  return [(match[2] || match[3] || '').trim()].filter(Boolean);
}

function matchesQuery(doc: MockDoc, q: string): boolean {
  const query = q.trim().toLowerCase();
  if (!query || query === '*') return true;
  if (query === 'something to drink') {
    return doc.id === 'doc-water-noun' || doc.id === 'doc-water-verb';
  }
  const haystack = [
    doc.word,
    doc.word_unvocalized,
    doc.canonical_form,
    doc.canonical_form_unvocalized,
    doc.canonical_phonetic,
    ...doc.senses.flatMap((s) => s.glosses),
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(query);
}

function buildFacetCounts(docs: MockDoc[], field: 'pos' | 'topics' | 'categories') {
  const map = new Map<string, number>();
  for (const doc of docs) {
    const raw = doc[field];
    const values = Array.isArray(raw) ? raw : [raw];
    for (const val of values) {
      map.set(val, (map.get(val) || 0) + 1);
    }
  }
  return {
    field_name: field,
    counts: Array.from(map.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([value, count]) => ({ value, count, highlighted: value })),
    stats: { total_values: map.size },
  };
}

async function setupMockTypesense(page: Page): Promise<RecordedSearch[]> {
  const recorded: RecordedSearch[] = [];

  await page.route('**/multi_search*', async (route) => {
    const body = route.request().postDataJSON() as {
      searches: Array<Record<string, string | number | undefined>>;
    };

    const results = body.searches.map((search) => {
      const q = String(search.q ?? '*');
      const queryBy = String(search.query_by ?? '');
      const filterBy = String(search.filter_by ?? '');
      const facetBy = String(search.facet_by ?? '');
      const perPage = Number(search.per_page ?? 10);
      const pageNum = Number(search.page ?? 1);

      recorded.push({ q, query_by: queryBy, filter_by: filterBy, facet_by: facetBy });

      const queryMatched = MOCK_DOCS.filter((doc) => matchesQuery(doc, q));
      const posFilter = parseFilterValues(filterBy, 'pos');
      const topicFilter = parseFilterValues(filterBy, 'topics');
      const categoryFilter = parseFilterValues(filterBy, 'categories');

      const filtered = queryMatched.filter((doc) => {
        if (posFilter.length > 0 && !posFilter.includes(doc.pos)) return false;
        if (topicFilter.length > 0 && !topicFilter.some((t) => doc.topics.includes(t))) {
          return false;
        }
        if (
          categoryFilter.length > 0 &&
          !categoryFilter.some((c) => doc.categories.includes(c))
        ) {
          return false;
        }
        return true;
      });

      const requestedFacets = facetBy
        .split(',')
        .map((f) => f.trim())
        .filter((f): f is 'pos' | 'topics' | 'categories' =>
          f === 'pos' || f === 'topics' || f === 'categories'
        );

      const facetCounts = requestedFacets.map((field) => buildFacetCounts(filtered, field));
      const start = (pageNum - 1) * perPage;
      const slice = filtered.slice(start, start + perPage);

      return {
        facet_counts: facetCounts,
        found: filtered.length,
        out_of: MOCK_DOCS.length,
        page: pageNum,
        request_params: { per_page: perPage, q },
        search_time_ms: 1,
        hits: slice.map((doc) => ({
          document: doc,
          highlights: [],
          text_match: 100,
        })),
      };
    });

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ results }),
    });
  });

  await page.route('**/documents/search*', async (route) => {
    const url = new URL(route.request().url());
    const filterBy = url.searchParams.get('filter_by') || '';
    const idMatch = filterBy.match(/id:=([^\s&]+)/);
    const id = idMatch?.[1] || '';
    const doc = MOCK_DOCS.find((d) => d.id === id);

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        hits: doc ? [{ document: doc }] : [],
      }),
    });
  });

  return recorded;
}

test.describe('POS and Topic Facet Filters', () => {
  test('filters English results by POS and topic, hides noisy categories, and clears cleanly', async ({ page }) => {
    const recorded = await setupMockTypesense(page);
    await page.goto('/');

    const searchInput = page.locator('input[placeholder*="Search"]');
    await searchInput.fill('water');

    const hits = page.locator('a[href*="/word/"]');
    await expect(hits).toHaveCount(3, { timeout: 10000 });

    // Clean POS chips appear below search box
    const posGroup = page.getByRole('group', { name: 'Filter by part of speech' });
    await expect(posGroup).toBeVisible();
    await expect(posGroup.locator('button[data-facet="pos"][data-value="noun"]')).toContainText('Noun');
    await expect(posGroup.locator('button[data-facet="pos"][data-value="verb"]')).toContainText('Verb');
    await expect(posGroup.locator('button[data-facet="pos"][data-value="adj"]')).toContainText('Adjective');

    // Clean topics & semantic categories appear; Wiktionary meta-categories are hidden
    const topicGroup = page.getByRole('group', { name: 'Filter by topic or category' });
    await expect(topicGroup).toBeVisible();
    await expect(topicGroup).toContainText('Sciences');
    await expect(topicGroup).toContainText('Water');
    await expect(topicGroup).not.toContainText('incorrect language header');
    await expect(topicGroup).not.toContainText('Pages with entries');
    await expect(topicGroup).not.toContainText('non-redundant manual');

    // Filter by POS: Noun
    const nounChip = posGroup.locator('button[data-value="noun"]');
    await nounChip.evaluate((el) => (el as HTMLElement).click());
    await expect(nounChip).toHaveAttribute('aria-pressed', 'true');
    await expect(hits).toHaveCount(1, { timeout: 10000 });
    await expect(hits.first()).toContainText('maya');
    await expect(page).toHaveURL(/\?q=water&pos=noun$/);

    expect(
      recorded.some(
        (r) => r.q === 'water' && r.filter_by.includes('pos:=[`noun`]')
      )
    ).toBe(true);

    // Combine with topic filter: Sciences
    const sciencesChip = topicGroup.locator('button[data-facet="topics"][data-value="sciences"]');
    await sciencesChip.evaluate((el) => (el as HTMLElement).click());
    await expect(sciencesChip).toHaveAttribute('aria-pressed', 'true');
    await expect(hits).toHaveCount(1, { timeout: 10000 });
    await expect(page).toHaveURL(/\?q=water&pos=noun&topic=sciences$/);

    // Clear all filters
    await page.getByRole('button', { name: 'Clear all filters' }).evaluate((el) => (el as HTMLElement).click());
    await expect(page).toHaveURL(/\?q=water$/);
    await expect(hits).toHaveCount(3, { timeout: 10000 });
  });

  test('deduplicates categories matching topic labels case-insensitively', async ({ page }) => {
    await setupMockTypesense(page);
    await page.goto('/?q=doctor');

    const topicGroup = page.getByRole('group', { name: 'Filter by topic or category' });
    await expect(topicGroup).toBeVisible({ timeout: 10000 });
    await expect(topicGroup.getByRole('button', { name: /^Medicine/ })).toHaveCount(1);
    await expect(topicGroup.getByRole('button', { name: /^Occupations/ })).toHaveCount(1);
  });

  test('works alongside phonetic, unvocalized Syriac, and 3+ word semantic queries', async ({ page }) => {
    const recorded = await setupMockTypesense(page);

    // Phonetic query + POS filter
    await page.goto('/?q=kalba&pos=noun');
    await expect(page.locator('a[href*="/word/"]')).toHaveCount(1, { timeout: 10000 });
    await expect(page.locator('a[href*="/word/"]').first()).toContainText('kalba');

    // Unvocalized Syriac query + POS filter keeps Syriac query_by routing
    await page.goto('/?q=' + encodeURIComponent('ܟܠܒܐ') + '&pos=noun');
    await expect(page.locator('a[href*="/word/"]')).toHaveCount(1, { timeout: 10000 });
    await expect(page.locator('a[href*="/word/"]').first()).toContainText('kalba');
    expect(
      recorded.some(
        (r) =>
          r.q === 'ܟܠܒܐ' &&
          r.query_by.includes('canonical_form_unvocalized') &&
          r.filter_by.includes('pos:=[`noun`]')
      )
    ).toBe(true);

    // 3+ word semantic query + POS filter keeps vector query_by routing
    await page.goto('/?q=something+to+drink&pos=verb');
    await expect(page.locator('a[href*="/word/"]')).toHaveCount(1, { timeout: 10000 });
    await expect(page.locator('a[href*="/word/"]').first()).toContainText('mashqe');
    expect(
      recorded.some(
        (r) =>
          r.q === 'something to drink' &&
          r.query_by.includes('glosses_embedding') &&
          r.filter_by.includes('pos:=[`verb`]')
      )
    ).toBe(true);
  });

  test('shows helpful empty state when filters exclude all hits and recovers on clear', async ({ page }) => {
    await setupMockTypesense(page);
    await page.goto('/?q=kalba&pos=verb');

    await expect(
      page.getByText(/No entries found for .kalba. with the selected filters/)
    ).toBeVisible({ timeout: 10000 });

    await page.getByRole('button', { name: 'Clear filters' }).first().evaluate((el) => (el as HTMLElement).click());
    await expect(page).toHaveURL(/\?q=kalba$/);
    await expect(page.locator('a[href*="/word/"]').first()).toContainText('kalba', { timeout: 10000 });
  });

  test('restores query and active facet filters when clicking Back to search', async ({ page }) => {
    await setupMockTypesense(page);
    await page.goto('/?q=water&pos=noun&topic=sciences');

    const firstHit = page.locator('a[href*="/word/"]').first();
    await expect(firstHit).toContainText('maya', { timeout: 10000 });
    await firstHit.evaluate((el) => (el as HTMLAnchorElement).click());

    await expect(page).toHaveURL(/\/word\/doc-water-noun/);
    await expect(page.locator('h1')).toContainText('ܡܲܝ̈ܵܐ', { timeout: 10000 });

    await page.getByRole('link', { name: 'Back to search' }).evaluate((el) => (el as HTMLElement).click());
    await expect(page).toHaveURL(/\?q=water&pos=noun&topic=sciences$/);
    await expect(page.locator('input[placeholder*="Search"]')).toHaveValue('water');
    await expect(
      page.locator('button[data-facet="pos"][data-value="noun"]')
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      page.locator('button[data-facet="topics"][data-value="sciences"]')
    ).toHaveAttribute('aria-pressed', 'true');
  });

  test('keeps empty home centered and supports mobile browsing without overflow', async ({ page }) => {
    await setupMockTypesense(page);

    // Desktop centering check with minimal empty-home POS row
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    const searchInput = page.locator('input[placeholder*="Search"]');
    await expect(searchInput).toBeVisible();
    await expect(page.locator('button[data-facet="pos"][data-value="noun"]')).toBeVisible({
      timeout: 10000,
    });

    const inputBox = await searchInput.boundingBox();
    expect(inputBox).not.toBeNull();
    expect(Math.abs(inputBox!.x + inputBox!.width / 2 - 640)).toBeLessThan(8);
    expect(Math.abs(inputBox!.y + inputBox!.height / 2 - 360)).toBeLessThan(120);

    // Clicking a POS chip from empty home browses filtered results
    await page
      .locator('button[data-facet="pos"][data-value="phrase"]')
      .evaluate((el) => (el as HTMLElement).click());
    await expect(page).toHaveURL(/\?pos=phrase$/);
    await expect(page.locator('a[href*="/word/"]').first()).toContainText('shlama alokh', {
      timeout: 10000,
    });

    // Clicking header logo resets both query and filters
    await page.locator('header button').evaluate((el) => (el as HTMLElement).click());
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByText('Start typing to search the dictionary')).toBeVisible();

    // Mobile 390px overflow check with active chips
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?q=water');
    await expect(page.getByRole('group', { name: 'Filter by topic or category' })).toBeVisible({
      timeout: 10000,
    });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
