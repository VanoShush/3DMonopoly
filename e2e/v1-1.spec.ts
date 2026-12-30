import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    __VALLEY_GAME__?: {
      getState: () => any;
      setState: (partial: any) => void;
    };
    __VALLEY_SCENE__?: {
      getPosition: () => { x: number; y: number; z: number };
      teleport: (x: number, z: number, yaw?: number) => void;
      jump: () => void;
      getStats: () => { assetsLoaded: number };
      getPrograms: () => number;
      getPointLights: () => number;
      isNight: () => boolean;
      isTorchOut: () => boolean;
    };
  }
}

async function resolveStorage(page: Page) {
  await page.evaluate(async () => {
    localStorage.clear();
    await new Promise<void>((resolve) => {
      const request = indexedDB.deleteDatabase('valley-of-tycoons');
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
      request.onblocked = () => resolve();
    });
  });
}

async function resetStorage(page: Page) {
  await page.goto('/');
  await resolveStorage(page);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Новая игра' })).toBeVisible();
}

async function startNewGame(page: Page, name = 'Тестер') {
  await page.getByRole('button', { name: 'Новая игра' }).click();
  const dialog = page.getByRole('dialog', { name: 'Новая игра' });
  await expect(dialog).toBeVisible();
  await page.getByLabel('Имя персонажа').fill(name);
  await page.getByRole('button', { name: 'Приехать в деревню' }).click();
  await expect(page.locator('.hud')).toBeVisible();
  await expect(page.locator('.game-canvas-element')).toBeVisible();
}

test.describe('release 1.1', () => {
  let browserErrors: string[] = [];

  test.beforeEach(({ page }) => {
    browserErrors = [];
    page.on('pageerror', (error) => browserErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') browserErrors.push(message.text());
    });
  });

  test.afterEach(() => {
    expect(browserErrors, 'Ошибки в консоли браузера').toEqual([]);
  });

  test('карточка «Личный сюжет» скрывается крестиком и возвращается чипом', async ({
    page,
  }) => {
    await resetStorage(page);
    await startNewGame(page, 'Сюжет');

    const card = page.locator('.quest-card');
    await expect(card).toBeVisible();
    await card.getByRole('button', { name: 'Скрыть личный сюжет' }).click();
    await expect(page.locator('.quest-card')).toHaveCount(0);
    await expect(page.locator('.quest-chip')).toBeVisible();
    await expect(page.locator('.quest-chip')).toContainText('Личный сюжет');

    await page.reload();
    await expect(page.getByRole('button', { name: /Продолжить/ })).toBeVisible();
    await page.getByRole('button', { name: /Продолжить/ }).click();
    await expect(page.locator('.hud')).toBeVisible();
    await expect(page.locator('.quest-card')).toHaveCount(0);
    await expect(page.locator('.quest-chip')).toBeVisible();

    await page.locator('.quest-chip').click();
    await expect(page.locator('.quest-card')).toBeVisible();
  });

  test('факел ночью не вызывает перекомпиляцию шейдеров', async ({ page }) => {
    await resetStorage(page);
    await startNewGame(page, 'Факел');
    await page.waitForFunction(() => typeof window.__VALLEY_SCENE__?.getPrograms === 'function');

    const before = await page.evaluate(() => ({
      programs: window.__VALLEY_SCENE__!.getPrograms(),
      lights: window.__VALLEY_SCENE__!.getPointLights(),
    }));
    expect(before.programs).toBeGreaterThan(0);
    expect(before.lights).toBeGreaterThanOrEqual(14);

    await page.evaluate(() => {
      window.__VALLEY_GAME__!.setState({ cycleTime: 199.4 });
    });
    await page.waitForFunction(() => window.__VALLEY_SCENE__?.isTorchOut() === true, null, {
      timeout: 15000,
    });
    const after = await page.evaluate(() => ({
      programs: window.__VALLEY_SCENE__!.getPrograms(),
      lights: window.__VALLEY_SCENE__!.getPointLights(),
      night: window.__VALLEY_SCENE__!.isNight(),
    }));
    expect(after.night).toBe(true);
    expect(after.programs).toBe(before.programs);
    expect(after.lights).toBe(before.lights);

    await page.keyboard.press('KeyF');
    await page.waitForFunction(() => window.__VALLEY_SCENE__?.isTorchOut() === false);
    await page.keyboard.press('KeyF');
    await page.waitForFunction(() => window.__VALLEY_SCENE__?.isTorchOut() === true);
    const afterToggle = await page.evaluate(() => ({
      programs: window.__VALLEY_SCENE__!.getPrograms(),
      lights: window.__VALLEY_SCENE__!.getPointLights(),
    }));
    expect(afterToggle.programs).toBe(before.programs);
    expect(afterToggle.lights).toBe(before.lights);
  });

  test('финал партии: итоги, продление, сохранение завершённого мира и удаление', async ({ page }) => {
    await resetStorage(page);
    await startNewGame(page, 'Финалист');

    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      store.setState({ cycle: 24, cycleTime: 0, overlay: null, summary: null });
      store.getState().finishMonth(true, 100);
    });
    const summary = page.getByRole('dialog', { name: 'Итоги последнего месяца' });
    await expect(summary).toBeVisible();
    await summary.getByRole('button', { name: 'К итогам партии' }).click();

    let finale = page.getByRole('dialog', { name: 'Партия завершена' });
    await expect(finale).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(finale).toBeVisible();

    await expect
      .poll(() =>
        page.evaluate(() => {
          const raw = localStorage.getItem('valley-of-tycoons-save-v1');
          return raw ? JSON.parse(raw).snapshot.partyCompleted : null;
        }),
      )
      .toBe(true);

    await finale.getByRole('button', { name: /До 5 лет/ }).click();
    await expect(page.locator('.overlay-panel')).toHaveCount(0);
    let state = await page.evaluate(() => {
      const current = window.__VALLEY_GAME__!.getState();
      return {
        cycle: current.cycle,
        maxCycles: current.maxCycles,
        durationYears: current.durationYears,
        partyCompleted: current.partyCompleted,
        overlay: current.overlay,
      };
    });
    expect(state).toMatchObject({
      cycle: 25,
      maxCycles: 60,
      durationYears: 5,
      partyCompleted: false,
      overlay: null,
    });

    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      store.setState({ cycle: 60, cycleTime: 0, overlay: null, summary: null });
      store.getState().finishMonth(true, 100);
    });
    await page.getByRole('dialog', { name: 'Итоги последнего месяца' })
      .getByRole('button', { name: 'К итогам партии' })
      .click();
    finale = page.getByRole('dialog', { name: 'Партия завершена' });
    await expect(finale).toBeVisible();
    await finale.getByRole('button', { name: 'Сохранить и выйти в меню' }).click();

    const continueButton = page.getByRole('button', { name: /Продолжить/ });
    await expect(continueButton).toBeVisible();
    await expect(continueButton).toContainText('Партия завершена');
    await continueButton.click();
    finale = page.getByRole('dialog', { name: 'Партия завершена' });
    await expect(finale).toBeVisible();

    await finale.getByRole('button', { name: 'Удалить сохранение' }).click();
    await finale.getByRole('button', { name: 'Точно удалить?' }).click();
    await expect(page.getByRole('button', { name: /Продолжить/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Новая игра' })).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('valley-of-tycoons-save-v1')))
      .toBeNull();
  });
});
