import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    __VALLEY_GAME__?: { getState: () => any; setState: (partial: any) => void };
    __VALLEY_SCENE__?: { getStats: () => { assetsLoaded: number } };
    __VALLEY_MENU__?: {
      ready: boolean;
      seek: (seconds: number) => void;
      getState: () => {
        elapsed: number;
        dayPhase: number;
        waypointId: string;
        waypointTitle: string;
        live: boolean;
      };
    };
  }
}

async function resetStorage(page: Page) {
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
  await expect(page.getByRole('button', { name: 'Новая игра' })).toBeVisible();
}

test.describe('Главное меню 1.0', () => {
  test('3D-пролёт оживает, фазы переключаются, «Как играть» работает', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await resetStorage(page);
    await page.waitForFunction(() => window.__VALLEY_MENU__?.ready === true, undefined, {
      timeout: 45_000,
    });
    await expect(page.locator('.menu-backdrop.is-live')).toBeVisible();
    await expect(page.locator('.menu-backdrop canvas')).toBeVisible();
    await page.waitForFunction(() => window.__VALLEY_MENU__?.getState().live === true);

    const morning = await page.evaluate(() => {
      window.__VALLEY_MENU__!.seek(3);
      return window.__VALLEY_MENU__!.getState();
    });
    expect(morning.waypointId).toBe('workshop');

    const sunset = await page.evaluate(() => {
      window.__VALLEY_MENU__!.seek(42);
      return window.__VALLEY_MENU__!.getState();
    });
    expect(sunset.waypointId).toBe('lake-sunset');
    expect(sunset.dayPhase).toBeGreaterThan(0.3);

    const night = await page.evaluate(() => {
      window.__VALLEY_MENU__!.seek(57);
      return window.__VALLEY_MENU__!.getState();
    });
    expect(night.waypointId).toBe('square-night');
    expect(night.dayPhase).toBeGreaterThan(0.55);

    await page.getByRole('button', { name: 'Как играть' }).click();
    const dialog = page.getByRole('dialog', { name: 'Как играть' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Найдите Никиту');
    await dialog.getByRole('button', { name: 'Понятно' }).click();
    await expect(dialog).toHaveCount(0);

    await page.getByRole('button', { name: 'Новая игра' }).click();
    await expect(page.getByRole('dialog', { name: 'Новая игра' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('из меню можно начать игру, а сцена меню освобождается', async ({ page }) => {
    await resetStorage(page);
    await page.waitForFunction(() => window.__VALLEY_MENU__?.ready === true, undefined, {
      timeout: 45_000,
    });
    await page.getByRole('button', { name: 'Новая игра' }).click();
    await page.getByLabel('Имя персонажа').fill('Тестер');
    await page.getByRole('button', { name: 'Приехать в деревню' }).click();
    await expect(page.locator('.hud')).toBeVisible();
    await expect(page.locator('.menu-backdrop')).toHaveCount(0);
    await page.waitForFunction(
      () => (window.__VALLEY_SCENE__?.getStats().assetsLoaded ?? 0) > 0,
      undefined,
      { timeout: 30_000 },
    );
    expect(await page.evaluate(() => window.__VALLEY_MENU__?.ready)).toBe(false);
  });
});
