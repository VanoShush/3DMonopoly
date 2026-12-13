import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    __VALLEY_GAME__?: {
      getState: () => {
        updateSettings: (patch: {
          quality?: 'low' | 'medium' | 'high';
        }) => void;
      };
    };
  }
}

async function start(page: Page) {
  await page.goto('/');
  await page.evaluate(async () => {
    localStorage.clear();
    await new Promise<void>((resolve) => {
      const request = indexedDB.deleteDatabase('valley-of-tycoons');
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
      request.onblocked = () => resolve();
    });
  });
  await page.reload();
  await page.getByRole('button', { name: 'Новая игра' }).click();
  await page.getByLabel('Имя персонажа').fill('Тестер');
  await page.getByRole('button', { name: 'Приехать в деревню' }).click();
  await expect(page.locator('.game-canvas-element')).toBeVisible();
}

test('мультяшный рендер запускается без ошибок', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await start(page);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'test-results/visual-day.png' });

  await page.evaluate(() => {
    window.__VALLEY_GAME__?.getState().updateSettings({ quality: 'low' });
  });
  await expect(page.locator('html')).toHaveAttribute('data-quality', 'low');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/visual-low.png' });

  expect(errors).toEqual([]);
});
