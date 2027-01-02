import { test, expect, Page } from '@playwright/test';

const MOCK_WORDS = [
  {
    id: 'aaaaaaaaaaaaaaaa',
    word: 'ܫܠܵܡܵܐ',
    canonical_form: 'ܫܠܵܡܵܐ',
    canonical_phonetic: 'shlama',
    canonical_latin: 'šlāmā',
    pos: 'noun',
    roots: ['ܫ ܠ ܡ'],
    ipa: ['/ʃlɑːmɑː/'],
    senses: [
      {
        id: 's1',
        glosses: ['peace', 'hello'],
      },
    ],
  },
  {
    id: 'bbbbbbbbbbbbbbbb',
    word: 'ܟܲܠܒܵܐ',
    canonical_form: 'ܟܲܠܒܵܐ',
    canonical_phonetic: 'kalba',
    canonical_latin: 'kalbā',
    pos: 'noun',
    roots: ['ܟ ܠ ܒ'],
    ipa: ['/kalbɑː/'],
    senses: [
      {
        id: 's2',
        glosses: ['dog'],
      },
    ],
  },
];

async function mockTypesense(page: Page) {
  await page.route('**/multi_search**', async (route) => {
    const body = route.request().postDataJSON() as {
      searches?: Array<{ q?: string }>;
    };
    const searches = body?.searches ?? [{}];
    const results = searches.map((req) => {
      const q = (req.q ?? '').trim().toLowerCase();
      const matched =
        !q || q === '*'
          ? MOCK_WORDS
          : MOCK_WORDS.filter(
              (w) =>
                w.canonical_phonetic.toLowerCase().includes(q) ||
                w.canonical_form.includes(q) ||
                w.senses.some((s) =>
                  s.glosses.some((g) => g.toLowerCase().includes(q))
                )
            );
      return {
        facet_counts: [],
        found: matched.length,
        hits: matched.map((doc) => ({
          document: doc,
          highlight: {},
          highlights: [],
          text_match: 100,
        })),
        out_of: MOCK_WORDS.length,
        page: 1,
        request_params: {
          collection_name: 'assyrian_dictionary',
          per_page: 10,
          q: req.q ?? '',
        },
        search_time_ms: 1,
      };
    });

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ results }),
    });
  });

  await page.route('**/collections/*/documents/search**', async (route) => {
    const url = new URL(route.request().url());
    const filterBy = url.searchParams.get('filter_by') ?? '';
    const match = filterBy.match(/id:=([a-zA-Z0-9]+)/);
    const id = match?.[1];
    const doc = MOCK_WORDS.find((w) => w.id === id);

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

function trackRuntimeErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    const text = msg.text();
    if (
      msg.type() === 'error' ||
      /hydration|did not match/i.test(text)
    ) {
      errors.push(`console.${msg.type()}: ${text}`);
    }
  });
  return errors;
}

// Use DOM click to avoid headless Chromium stability hang on Syriac webfont
// (matches tests/search.spec.ts).
async function domClick(locator: ReturnType<Page['locator']>) {
  await expect(locator).toBeVisible();
  await locator.evaluate((el) => (el as HTMLElement).click());
}

test.describe('Saved Words, Recent Lookups & Flashcards', () => {
  test.beforeEach(async ({ page }) => {
    await mockTypesense(page);
  });

  test('stars from search result without navigating, updates header badge, and persists across reload', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    await page.goto('/?q=peace');
    const cardLink = page.locator('a[href="/word/aaaaaaaaaaaaaaaa"]');
    await expect(cardLink).toBeVisible({ timeout: 10000 });

    const starBtn = page.getByRole('button', {
      name: /Save .* to saved words/i,
    });
    await expect(starBtn).toHaveAttribute('aria-pressed', 'false');
    await domClick(starBtn);

    // Did NOT navigate away from search
    await expect(page).toHaveURL(/\?q=peace/);
    const unsaveBtn = page.getByRole('button', {
      name: /Remove .* from saved words/i,
    });
    await expect(unsaveBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(
      page.getByRole('link', { name: 'Saved words (1)' })
    ).toBeVisible();

    // Reload persistence
    await page.reload();
    await expect(
      page.getByRole('link', { name: 'Saved words (1)' })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /Remove .* from saved words/i })
    ).toHaveAttribute('aria-pressed', 'true');

    expect(errors).toEqual([]);
  });

  test('records recent lookups and saves word from /word/[id]', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    await page.goto('/word/bbbbbbbbbbbbbbbb');
    await expect(page.locator('h1')).toContainText('ܟܲܠܒܵܐ');

    const saveBtn = page.getByRole('button', {
      name: /Save .* to saved words/i,
    });
    await domClick(saveBtn);
    const savedBtn = page.getByRole('button', {
      name: /Remove .* from saved words/i,
    });
    await expect(savedBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(savedBtn).toContainText('Saved');

    // Navigate to /saved via header link
    await domClick(page.getByRole('link', { name: 'Saved words (1)' }));
    await expect(page).toHaveURL(/\/saved/);
    await expect(page.locator('#panel-saved')).toContainText('kalba');
    await expect(page.locator('#panel-saved')).toContainText('dog');

    // Check Recent tab recorded the lookup
    await domClick(page.getByRole('tab', { name: /Recent/i }));
    await expect(page.locator('#panel-recent')).toContainText('kalba');
    await expect(page.locator('#panel-recent')).toContainText('ܟܲܠܒܵܐ');

    // Reload and verify recent persists
    await page.reload();
    await domClick(page.getByRole('tab', { name: /Recent/i }));
    await expect(page.locator('#panel-recent')).toContainText('kalba');

    // Clear history works
    await domClick(page.getByRole('button', { name: 'Clear history' }));
    await expect(page.locator('#panel-recent')).toContainText(
      'No recent lookups yet'
    );

    expect(errors).toEqual([]);
  });

  test('reviews flashcards with flip, keyboard shortcuts, and Leitner Again/Got it progression', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    await page.goto('/');
    await page.evaluate(() => {
      const store = {
        version: 1,
        savedWords: {
          aaaaaaaaaaaaaaaa: {
            id: 'aaaaaaaaaaaaaaaa',
            canonicalForm: 'ܫܠܵܡܵܐ',
            phonetic: 'shlama',
            primaryGloss: 'peace; hello',
            pos: 'noun',
            savedAt: '2026-12-30T10:00:00.000Z',
          },
          bbbbbbbbbbbbbbbb: {
            id: 'bbbbbbbbbbbbbbbb',
            canonicalForm: 'ܟܲܠܒܵܐ',
            phonetic: 'kalba',
            primaryGloss: 'dog',
            pos: 'noun',
            savedAt: '2026-12-30T11:00:00.000Z',
          },
        },
        recentLookups: [],
        reviewProgress: {},
      };
      window.localStorage.setItem('lishana.learner.v1', JSON.stringify(store));
    });

    await page.goto('/saved?tab=review');
    await expect(page.locator('#panel-review')).toContainText('2 due');
    await expect(page.locator('#panel-review')).toContainText('Box 1/5');
    await expect(page.locator('#panel-review')).toContainText('ܫܠܵܡܵܐ');
    await expect(page.locator('#panel-review')).not.toContainText('shlama');

    // Reveal with Space key
    await page.keyboard.press('Space');
    await expect(page.locator('#panel-review')).toContainText('shlama');
    await expect(page.locator('#panel-review')).toContainText('peace; hello');
    await expect(page.locator('#panel-review')).toContainText('noun');
    await expect(
      page.getByRole('link', { name: /View full entry/i })
    ).toHaveAttribute('href', '/word/aaaaaaaaaaaaaaaa');

    // Grade Again via button: resets to Box 1, increments lapses, re-queues behind kalba
    await domClick(page.getByRole('button', { name: /Again/i }));
    await expect(page.locator('#panel-review')).toContainText('2 due');
    await expect(page.locator('#panel-review')).toContainText('ܟܲܠܒܵܐ');

    // Verify lapse recorded for ܫܠܵܡܵܐ in localStorage
    const afterAgain = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('lishana.learner.v1') || '{}')
    );
    expect(afterAgain.reviewProgress.aaaaaaaaaaaaaaaa.box).toBe(1);
    expect(afterAgain.reviewProgress.aaaaaaaaaaaaaaaa.lapses).toBe(1);
    expect(afterAgain.reviewProgress.aaaaaaaaaaaaaaaa.reviews).toBe(1);

    // Reveal and grade kalba "Got it" via keyboard shortcut "2"
    await domClick(page.getByRole('button', { name: 'Show answer' }));
    await expect(page.locator('#panel-review')).toContainText('kalba');
    await page.keyboard.press('2');
    await expect(page.locator('#panel-review')).toContainText('1 due');
    await expect(page.locator('#panel-review')).toContainText('ܫܠܵܡܵܐ');

    // Reveal and grade ܫܠܵܡܵܐ "Got it" -> All caught up!
    await domClick(page.getByRole('button', { name: 'Show answer' }));
    await domClick(page.getByRole('button', { name: /Got it/i }));
    await expect(page.locator('#panel-review')).toContainText('All caught up!');

    const afterAll = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('lishana.learner.v1') || '{}')
    );
    expect(afterAll.reviewProgress.aaaaaaaaaaaaaaaa.box).toBe(2);
    expect(afterAll.reviewProgress.bbbbbbbbbbbbbbbb.box).toBe(2);

    // Reload keeps All caught up! state
    await page.reload();
    await expect(page.locator('#panel-review')).toContainText('All caught up!');
    await domClick(
      page.getByRole('button', { name: /Practice all saved cards \(2\)/i })
    );
    await expect(page.locator('#panel-review')).toContainText('Practice 1 of 2');

    expect(errors).toEqual([]);
  });

  test('exports and imports JSON with validation error handling', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    await page.goto('/saved');

    // Import malformed JSON -> error alert
    const fileInput = page.getByTestId('import-json-input');
    await fileInput.setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{not valid json'),
    });
    await expect(page.locator('main [role="alert"]')).toContainText('not valid JSON');

    // Import wrong schema version -> error alert
    await fileInput.setInputFiles({
      name: 'wrong-version.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({
          version: 99,
          savedWords: {},
          recentLookups: [],
          reviewProgress: {},
        })
      ),
    });
    await expect(page.locator('main [role="alert"]')).toContainText(
      'Unsupported schema version'
    );

    // Import valid JSON in Merge mode
    const validPayload = {
      version: 1,
      savedWords: {
        aaaaaaaaaaaaaaaa: {
          id: 'aaaaaaaaaaaaaaaa',
          canonicalForm: 'ܫܠܵܡܵܐ',
          phonetic: 'shlama',
          primaryGloss: 'peace',
          pos: 'noun',
          savedAt: '2026-12-30T10:00:00.000Z',
        },
      },
      recentLookups: [
        {
          id: 'bbbbbbbbbbbbbbbb',
          canonicalForm: 'ܟܲܠܒܵܐ',
          phonetic: 'kalba',
          primaryGloss: 'dog',
          pos: 'noun',
          viewedAt: '2026-12-30T11:00:00.000Z',
        },
      ],
      reviewProgress: {
        aaaaaaaaaaaaaaaa: {
          box: 3,
          nextReviewAt: '2027-01-10T10:00:00.000Z',
          lastReviewedAt: '2027-01-01T10:00:00.000Z',
          reviews: 2,
          lapses: 0,
        },
      },
      streak: { current: 2, longest: 4, lastActiveDate: '2027-01-01' },
    };

    await fileInput.setInputFiles({
      name: 'lishana-backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(validPayload)),
    });
    await expect(page.getByRole('status')).toContainText(
      'Merged data: 1 saved word, 1 recent lookup.'
    );
    await expect(page.locator('#panel-saved')).toContainText('shlama');
    await expect(page.locator('#panel-saved')).toContainText('Box 3');

    // Trigger export and verify downloaded JSON matches schema
    const downloadPromise = page.waitForEvent('download');
    await domClick(page.getByRole('button', { name: 'Export JSON' }));
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^lishana-saved-\d{4}-\d{2}-\d{2}\.json$/);
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.from(chunk));
    }
    const exported = JSON.parse(Buffer.concat(chunks).toString('utf-8'));
    expect(exported.version).toBe(1);
    expect(exported.savedWords.aaaaaaaaaaaaaaaa.phonetic).toBe('shlama');
    expect(exported.reviewProgress.aaaaaaaaaaaaaaaa.box).toBe(3);

    // Replace mode overwrites cleanly
    await domClick(page.getByRole('button', { name: 'Replace' }));
    await fileInput.setInputFiles({
      name: 'replace.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({
          version: 1,
          savedWords: {
            bbbbbbbbbbbbbbbb: {
              id: 'bbbbbbbbbbbbbbbb',
              canonicalForm: 'ܟܲܠܒܵܐ',
              phonetic: 'kalba',
              primaryGloss: 'dog',
              savedAt: '2026-12-31T10:00:00.000Z',
            },
          },
          recentLookups: [],
          reviewProgress: {},
        })
      ),
    });
    await expect(page.locator('#panel-saved')).toContainText('kalba');
    await expect(page.locator('#panel-saved')).not.toContainText('shlama');

    expect(errors).toEqual([]);
  });

  test('does not crash when localStorage throws', async ({ page }) => {
    const errors = trackRuntimeErrors(page);

    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });

    await page.goto('/saved');
    await expect(page.locator('h1')).toContainText('Saved & Review');
    await expect(page.locator('#panel-saved')).toContainText(
      'No saved words yet'
    );

    expect(errors).toEqual([]);
  });

  test('renders cleanly without horizontal overflow on 390x844 mobile viewport', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.setViewportSize({ width: 390, height: 844 });

    for (const url of ['/', '/?q=peace', '/word/aaaaaaaaaaaaaaaa', '/saved', '/saved?tab=review']) {
      await page.goto(url);
      await page.waitForLoadState('networkidle');
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth
      );
      expect(overflow, `horizontal overflow on ${url}`).toBeLessThanOrEqual(0);
    }

    expect(errors).toEqual([]);
  });
});
