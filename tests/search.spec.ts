import { test, expect } from '@playwright/test';

test.describe('Search Functionality', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('should display centered search box and example chips on empty home', async ({ page }) => {
    const searchInput = page.locator('input[placeholder*="Search"]');
    await expect(searchInput).toBeVisible();

    const main = page.locator('main');
    const mainBox = await main.boundingBox();
    const inputBox = await searchInput.boundingBox();
    expect(mainBox).not.toBeNull();
    expect(inputBox).not.toBeNull();

    // Horizontally and vertically centered on empty state
    const viewport = page.viewportSize()!;
    const inputCenterX = inputBox!.x + inputBox!.width / 2;
    const inputCenterY = inputBox!.y + inputBox!.height / 2;
    expect(Math.abs(inputCenterX - viewport.width / 2)).toBeLessThan(8);
    expect(Math.abs(inputCenterY - viewport.height / 2)).toBeLessThan(120);

    // Quick example chip triggers search (use DOM click to avoid headless Chromium stability hang on Syriac webfont)
    await page.getByRole('button', { name: 'peace' }).evaluate((el) => (el as HTMLElement).click());
    await expect(page.locator('a[href*="/word/"]').first()).toContainText('shlama', { timeout: 10000 });
  });

  test('should search in English and display linked results', async ({ page }) => {
    const searchInput = page.locator('input[placeholder*="Search"]');
    await searchInput.fill('dog');

    const results = page.locator('a[href*="/word/"]');
    await expect(results.first()).toBeVisible({ timeout: 10000 });
    await expect(results.first()).toContainText('kalba');
    await expect(page).toHaveURL(/\?q=dog/);
  });

  test('should search in unvocalized Syriac and find vocalized entry', async ({ page }) => {
    const searchInput = page.locator('input[placeholder*="Search"]');
    await searchInput.fill('ܟܠܒܐ');

    const results = page.locator('a[href*="/word/"]');
    await expect(results.first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator('a[href*="/word/"]', { hasText: 'kalba' }).first()).toBeVisible({ timeout: 10000 });
  });

  test('should clear search and show empty state', async ({ page }) => {
    const searchInput = page.locator('input[placeholder*="Search"]');
    await searchInput.fill('dog');
    await expect(page.locator('a[href*="/word/"]').first()).toBeVisible({ timeout: 10000 });

    await page.getByRole('button', { name: 'Clear search' }).evaluate((el) => (el as HTMLElement).click());
    await expect(page.locator('text=Start typing to search')).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  });

  test('should restore previous search when clicking Back to search', async ({ page }) => {
    const searchInput = page.locator('input[placeholder*="Search"]');
    await searchInput.fill('peace');

    const firstResult = page.locator('a[href*="/word/"]').first();
    await expect(firstResult).toBeVisible({ timeout: 10000 });
    await expect(firstResult).toContainText('shlama');
    const href = await firstResult.getAttribute('href');
    expect(href).toMatch(/^\/word\/[a-zA-Z0-9]+$/);
    await firstResult.evaluate((el) => (el as HTMLAnchorElement).click());

    await expect(page).toHaveURL(/\/word\/[a-zA-Z0-9]+/);
    await expect(page.locator('h1')).toContainText('ܫܠܵܡܵܐ', { timeout: 10000 });
    await expect(page.locator('h2', { hasText: 'Definitions' })).toBeVisible({ timeout: 10000 });

    await page.getByRole('link', { name: 'Back to search' }).evaluate((el) => (el as HTMLElement).click());
    await expect(page).toHaveURL(/\?q=peace/);
    await expect(page.locator('input[placeholder*="Search"]')).toHaveValue('peace');
    await expect(page.locator('a[href*="/word/"]').first()).toContainText('shlama', { timeout: 10000 });
  });

  test('should navigate to Syriac search results when clicking synonym or antonym', async ({ page }) => {
    // ܓܲܒ݂ܪܵܝܵܐ has synonym ܕܸܟ݂ܪܵܢܵܝܵܐ and antonym ܢܸܫܵܝܵܐ
    await page.goto('/word/7a8741e99f32b1e6');
    await expect(page.locator('h1')).toContainText('ܓܲܒ݂ܪܵܝܵܐ', { timeout: 10000 });

    const synLink = page.locator('section a', { hasText: 'ܕܸܟ݂ܪܵܢܵܝܵܐ' }).first();
    await expect(synLink).toBeVisible();
    await synLink.evaluate((el) => (el as HTMLAnchorElement).click());

    await expect(page).toHaveURL(/\?q=/);
    await expect(page.locator('input[placeholder*="Search"]')).toHaveValue('ܕܸܟ݂ܪܵܢܵܝܵܐ', { timeout: 10000 });
    await expect(page.locator('a[href*="/word/"]').first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator('a[href*="/word/"]').first()).toContainText('ܕܸܟ݂ܪܵܢܵܝܵܐ', { timeout: 10000 });
  });

  test('should load additional results with Show more button', async ({ page }) => {
    const searchInput = page.locator('input[placeholder*="Search"]');
    await searchInput.fill('water');

    const results = page.locator('a[href*="/word/"]');
    await expect(results).toHaveCount(10, { timeout: 10000 });

    const showMore = page.locator('button.ais-InfiniteHits-loadMore');
    await expect(showMore).toBeVisible();
    await expect(showMore).not.toHaveCSS('touch-action', 'none');
    await showMore.evaluate((el) => (el as HTMLElement).click());

    await expect.poll(async () => results.count(), { timeout: 10000 }).toBeGreaterThan(10);
  });

  test('should support legacy assyrian_dictionary[query] URLs', async ({ page }) => {
    await page.goto('/?assyrian_dictionary%5Bquery%5D=dog');
    await expect(page.locator('input[placeholder*="Search"]')).toHaveValue('dog', { timeout: 10000 });
    await expect(page.locator('a[href*="/word/"]').first()).toContainText('kalba', { timeout: 10000 });
  });

  test('should render cleanly without horizontal overflow on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    const searchInput = page.locator('input[placeholder*="Search"]');
    await expect(searchInput).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(0);

    // Search box centered on mobile
    const box = await searchInput.boundingBox();
    expect(box).not.toBeNull();
    expect(Math.abs(box!.x + box!.width / 2 - 195)).toBeLessThan(4);
  });
});
