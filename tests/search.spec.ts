import { test, expect } from '@playwright/test';

test.describe('Search Functionality', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('should display search box on page load', async ({ page }) => {
    const searchInput = page.locator('input[placeholder*="Search"]');
    await expect(searchInput).toBeVisible();
  });

  test('should search in English and display linked results', async ({ page }) => {
    const searchInput = page.locator('input[placeholder*="Search"]');
    await searchInput.fill('dog');

    const results = page.locator('a[href*="/word/"]');
    await expect(results.first()).toBeVisible({ timeout: 10000 });
    await expect(results.first()).toContainText('kalba');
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

    await searchInput.clear();
    await expect(page.locator('text=Start typing to search')).toBeVisible();
  });

  test('should navigate to word detail page and load entry', async ({ page }) => {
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
  });
});
