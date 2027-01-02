import { test, expect, Page } from '@playwright/test';

const FORBIDDEN_STRINGS = [
  'no-table-tags',
  'table-tags',
  'inflection-template',
  'aii-conj',
  'aii-infl-noun',
  'error-unrecognized-form',
];

const MOCK_ENTRIES = [
  {
    id: 'verb_akhel_00001',
    word: 'ܐܟܠ',
    canonical_form: 'ܐܵܟ݂ܹܠ',
    canonical_phonetic: 'akhel',
    canonical_latin: 'āḵēl',
    pos: 'verb',
    roots: ['ܐ ܟ ܠ'],
    senses: [{ id: 's1', glosses: ['to eat'] }],
    forms: [
      { form: 'ܐܵܟ݂ܹܠ', tags: ['canonical'] },
      { form: 'āḵēl', tags: ['romanization'] },
      { form: 'no-table-tags', tags: ['table-tags'] },
      { form: 'aii-conj', tags: ['inflection-template'] },
      { form: 'ܒܹܐ݇ܟ݂ܵܠܵܐ', phonetic: 'bekhala', roman: 'bēḵālā', tags: ['gerund'] },
      { form: 'ܐ݇ܟ݂ܵܠܵܐ', phonetic: 'khala', roman: 'ḵālā', tags: ['noun-from-verb'] },
      { form: 'ܐ݇ܟ݂ܝܼܠܵܐ', phonetic: 'khila', roman: 'ḵīlā', tags: ['masculine', 'participle', 'passive', 'singular'] },
      { form: 'ܐܵܟ݂ܘܿܠܵܐ', phonetic: 'akhola', roman: 'āḵōlā', tags: ['error-unrecognized-form', 'masculine', 'singular'] },
      { form: 'ܐ݇ܟ݂ܵܠܬܵܐ', phonetic: 'khalta', roman: 'ḵāltā', tags: ['error-unrecognized-form', 'singular'] },
      { form: 'ܐ݇ܟ݂ܝܼܠ ܠܝܼ', phonetic: 'khil li', roman: 'ḵīl lī', tags: ['first-person', 'masculine', 'past', 'singular'] },
      { form: 'ܐ݇ܟ݂ܝܼܠ ܠܵܗ̇', phonetic: 'khil lah', roman: 'ḵīl lāh', tags: ['feminine', 'past', 'singular', 'third-person'] },
      { form: 'ܐܵܟ݂ܠܹܢ', phonetic: 'akhlen', roman: 'āḵlēn', tags: ['error-unrecognized-form', 'first-person', 'masculine', 'singular'] },
      { form: 'ܐܵܟ݂ܠܵܢ', phonetic: 'akhlan', roman: 'āḵlān', tags: ['error-unrecognized-form', 'feminine', 'first-person', 'singular'] },
      { form: 'ܐܵܟ݂ܠܝܼ', phonetic: 'akhli', roman: 'āḵlī', tags: ['error-unrecognized-form', 'masculine', 'plural', 'third-person'] },
      { form: 'ܐ݇ܟ݂ܝܼܠܸܢ', phonetic: 'khilin', roman: 'ḵīlin', tags: ['error-unrecognized-form', 'first-person', 'masculine', 'singular'] },
      { form: 'ܐ݇ܟ݂ܝܼܠܵܐ', phonetic: 'khila', roman: 'ḵīlā', tags: ['error-unrecognized-form', 'feminine', 'singular', 'third-person'] },
      { form: 'ܐ݇ܟ݂ܘܿܠ', phonetic: 'khol', roman: 'ḵōl', tags: ['imperative', 'masculine', 'second-person', 'singular'] },
      { form: 'ܐ݇ܟ݂ܘܿܠܘܼܢ', phonetic: 'kholun', roman: 'ḵōlūn', tags: ['imperative', 'masculine', 'plural', 'second-person'] },
    ],
  },
  {
    id: 'noun_kalba_00001',
    word: 'ܟܠܒܐ',
    canonical_form: 'ܟܲܠܒܵܐ',
    canonical_phonetic: 'kalba',
    canonical_latin: 'kalbā',
    pos: 'noun',
    roots: ['ܟ ܠ ܒ'],
    senses: [{ id: 's2', glosses: ['dog'] }],
    forms: [
      { form: 'ܟܲܠܒܵܐ', tags: ['canonical', 'masculine'] },
      { form: 'kalbā', tags: ['romanization'] },
      { form: 'ܟܲܠܒ݂ܹ̈ܐ', phonetic: 'kalve', roman: 'kalḇē', tags: ['plural'] },
      { form: 'ܟܲܠܒܬ݂ܵܐ', phonetic: 'kalbtha', roman: 'kalbṯā', tags: ['feminine'] },
      { form: 'no-table-tags', tags: ['table-tags'] },
      { form: 'aii-infl-noun/m', tags: ['inflection-template'] },
      { form: 'ܟܠܲܒ݂', phonetic: 'klav', roman: 'klaḇ', tags: ['absolute', 'singular'] },
      { form: 'ܟܲܠܒܝܼ', phonetic: 'kalbi', roman: 'kalbī', tags: ['first-person', 'possessed-form', 'singular'] },
      { form: 'ܟܲܠܒܲܢ', phonetic: 'kalban', roman: 'kalban', tags: ['first-person', 'plural', 'possessed-form'] },
      { form: 'ܟܠܲܒ݂', phonetic: 'klav', roman: 'klaḇ', tags: ['construct', 'singular'] },
      { form: 'ܟܲܠܒܵܐ', phonetic: 'kalba', roman: 'kalbā', tags: ['emphatic', 'singular'] },
      { form: 'ܟܲܠܒ݂ܝܼ̈ܢ', phonetic: 'kalvin', roman: 'kalḇīn', tags: ['absolute', 'plural'] },
      { form: 'ܟܲܠܒ݂ܝܼ̈', phonetic: 'kalvi', roman: 'kalḇī', tags: ['first-person', 'possessed-form', 'singular'] },
      { form: 'ܟܲܠܒ݂ܲܢ̈', phonetic: 'kalvan', roman: 'kalḇan', tags: ['first-person', 'plural', 'possessed-form'] },
      { form: 'ܟܲܠܒ݂ܲܝ̈', phonetic: 'kalvay', roman: 'kalḇay', tags: ['construct', 'plural'] },
      { form: 'ܟܲܠܒ݂ܹ̈ܐ', phonetic: 'kalve', roman: 'kalḇē', tags: ['emphatic', 'plural'] },
    ],
  },
  {
    id: 'adj_tava_000001',
    word: 'ܛܒܐ',
    canonical_form: 'ܛܵܒ݂ܵܐ',
    canonical_phonetic: 'tava',
    canonical_latin: 'ṭāḇā',
    pos: 'adj',
    senses: [{ id: 's3', glosses: ['good'] }],
    forms: [
      { form: 'ܛܵܒ݂ܵܐ', tags: ['canonical'] },
      { form: 'ṭāḇā', tags: ['romanization'] },
      { form: 'ܛܵܒ݂ܬܵܐ', phonetic: 'tavta', roman: 'ṭāḇtā', tags: ['feminine'] },
      { form: 'ܛܵܒ݂ܹ̈ܐ', phonetic: 'tave', roman: 'ṭāḇē', tags: ['plural'] },
    ],
  },
  {
    id: 'prep_khlap_0001',
    word: 'ܚܠܦ',
    canonical_form: 'ܚܠܵܦ',
    canonical_phonetic: 'khlap',
    canonical_latin: 'ḥlāp',
    pos: 'prep',
    senses: [{ id: 's4', glosses: ['instead of'] }],
    forms: [
      { form: 'ܚܠܵܦ', tags: ['canonical'] },
      { form: 'ḥlāp', tags: ['romanization'] },
      { form: 'no-table-tags', tags: ['table-tags'] },
      { form: 'aii-infl-prep/2', tags: ['inflection-template'] },
      { form: 'ܚܠܵܦܝܼ', phonetic: 'khlapi', roman: 'ḥlāpī', tags: ['first-person', 'singular', 'stem'] },
      { form: 'ܚܠܵܦܲܢ', phonetic: 'khlapan', roman: 'ḥlāpan', tags: ['first-person', 'plural'] },
    ],
  },
];

async function mockTypesense(page: Page) {
  await page.route('**/collections/*/documents/search**', async (route) => {
    const url = new URL(route.request().url());
    const filterBy = url.searchParams.get('filter_by') ?? '';
    const match = filterBy.match(/id:=([a-zA-Z0-9_]+)/);
    const id = match?.[1];
    const doc = MOCK_ENTRIES.find((w) => w.id === id);

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        found: doc ? 1 : 0,
        hits: doc ? [{ document: doc }] : [],
      }),
    });
  });
}

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    const text = msg.text();
    if (msg.type() === 'error' || /hydration|did not match/i.test(text)) {
      errors.push(`console.${msg.type()}: ${text}`);
    }
  });
  return errors;
}

// Use DOM click to avoid headless Chromium stability hang on Syriac webfont
// (matches tests/saved.spec.ts and tests/search.spec.ts).
async function domClick(locator: ReturnType<Page['locator']>) {
  await expect(locator).toBeVisible();
  await locator.evaluate((el) => (el as HTMLElement).click());
}

async function assertNoForbiddenVisibleText(page: Page) {
  // Check only visible rendered text inside <article> excluding the raw JSON <details> block.
  const text = await page.evaluate(() => {
    const article = document.querySelector('article');
    if (!article) return '';
    const clone = article.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('pre').forEach((el) => el.remove());
    return clone.innerText || '';
  });
  for (const token of FORBIDDEN_STRINGS) {
    expect(text.toLowerCase()).not.toContain(token);
  }
}

test('verb page renders keyboard-accessible paradigm tabs with zero garbage labels', async ({ page }) => {
  const errors = trackErrors(page);
  await mockTypesense(page);
  await page.goto('/word/verb_akhel_00001');

  await expect(page.getByRole('heading', { name: 'Conjugation' })).toBeVisible();
  const tablist = page.getByRole('tablist', { name: 'Verb conjugation tenses' });
  await expect(tablist).toBeVisible();

  const nonPastTab = page.getByRole('tab', { name: 'Present / Non-past' });
  await expect(nonPastTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel')).toContainText('ܐܵܟ݂ܠܹܢ');

  // Keyboard arrow navigation to Past (Preterite)
  await nonPastTab.focus();
  await page.keyboard.press('ArrowRight');
  const pastTab = page.getByRole('tab', { name: 'Past (Preterite)' });
  await expect(pastTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel')).toContainText('ܐ݇ܟ݂ܝܼܠ ܠܝܼ');

  // Switch to Resultative via keyboard
  await page.keyboard.press('ArrowRight');
  const resultativeTab = page.getByRole('tab', { name: 'Resultative' });
  await expect(resultativeTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel')).toContainText('ܐ݇ܟ݂ܝܼܠܸܢ');

  // Switch to Imperative via click
  await domClick(page.getByRole('tab', { name: 'Imperative' }));
  await expect(page.getByRole('tabpanel')).toContainText('ܐ݇ܟ݂ܘܿܠ');

  // Switch to Participles & Verbal Nouns
  await domClick(page.getByRole('tab', { name: 'Participles & Verbal Nouns' }));
  const panel = page.getByRole('tabpanel');
  await expect(panel).toContainText('ܒܹܐ݇ܟ݂ܵܠܵܐ');
  await expect(panel).toContainText('ܐܵܟ݂ܘܿܠܵܐ');
  await expect(panel).toContainText('ܐ݇ܟ݂ܵܠܬܵܐ');

  await assertNoForbiddenVisibleText(page);
  expect(errors).toEqual([]);
});

test('noun page separates singular vs plural possessed suffixes cleanly', async ({ page }) => {
  const errors = trackErrors(page);
  await mockTypesense(page);
  await page.goto('/word/noun_kalba_00001');

  await expect(page.getByRole('heading', { name: 'Inflection' })).toBeVisible();
  await expect(page.getByText('Core forms')).toBeVisible();
  await expect(page.getByText('States (Emphatic / Construct / Absolute)')).toBeVisible();
  await expect(page.getByText('Possessed suffixes')).toBeVisible();

  const possTable = page.locator('table').filter({ hasText: 'Possessor' });
  await expect(possTable).toContainText('Singular noun');
  await expect(possTable).toContainText('Plural nouns');
  const firstSgRow = possTable.locator('tbody tr').first();
  await expect(firstSgRow.locator('td').nth(0)).toContainText('ܟܲܠܒܝܼ');
  await expect(firstSgRow.locator('td').nth(1)).toContainText('ܟܲܠܒ݂ܝܼ̈');

  await assertNoForbiddenVisibleText(page);
  expect(errors).toEqual([]);
});

test('adjective page renders 3-cell strip and prep renders clean fallback pills', async ({ page }) => {
  const errors = trackErrors(page);
  await mockTypesense(page);

  await page.goto('/word/adj_tava_000001');
  await expect(page.getByRole('heading', { name: 'Inflection' })).toBeVisible();
  const section = page.getByRole('region', { name: 'Inflection' });
  await expect(section).toContainText('Masculine');
  await expect(section).toContainText('Feminine');
  await expect(section).toContainText('Plural');
  await expect(section).toContainText('ܛܵܒ݂ܬܵܐ');
  await expect(section).toContainText('ܛܵܒ݂ܹ̈ܐ');
  await assertNoForbiddenVisibleText(page);

  await page.goto('/word/prep_khlap_0001');
  await expect(page.getByRole('heading', { name: 'Other Forms' })).toBeVisible();
  await expect(page.getByText('1st person · sg. · Stem')).toBeVisible();
  await assertNoForbiddenVisibleText(page);

  expect(errors).toEqual([]);
});

test('390x844 mobile layout has no horizontal page overflow and keeps 44px tab targets', async ({ page }) => {
  const errors = trackErrors(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await mockTypesense(page);

  for (const id of ['verb_akhel_00001', 'noun_kalba_00001', 'adj_tava_000001']) {
    await page.goto(`/word/${id}`);
    await page.waitForSelector('article h1');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow, `mobile overflow on ${id}`).toBeLessThanOrEqual(1);
    await assertNoForbiddenVisibleText(page);
  }

  await page.goto('/word/verb_akhel_00001');
  const firstTabBox = await page.getByRole('tab', { name: 'Present / Non-past' }).boundingBox();
  expect(firstTabBox).not.toBeNull();
  expect(firstTabBox!.height).toBeGreaterThanOrEqual(44);

  expect(errors).toEqual([]);
});
