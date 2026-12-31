import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    __VALLEY_GAME__?: { getState: () => any; setState: (partial: any) => void };
    __VALLEY_SCENE__?: {
      getStats: () => { assetsLoaded: number };
      getCutscene: () => {
        kind: string;
        place: string;
        elapsed: number;
        duration: number;
        phase: string;
      } | null;
      skipCutscene: () => void;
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

async function startNewGame(page: Page) {
  await page.getByRole('button', { name: 'Новая игра' }).click();
  await page.getByLabel('Имя персонажа').fill('Тестер');
  await page.getByRole('button', { name: 'Приехать в деревню' }).click();
  await expect(page.locator('.hud')).toBeVisible();
}

async function waitForScene(page: Page) {
  await page.waitForFunction(
    () => (window.__VALLEY_SCENE__?.getStats().assetsLoaded ?? 0) > 0,
    undefined,
    { timeout: 30_000 },
  );
}

test.describe('Сценки и панель бизнеса 1.0', () => {
  test('панель бизнеса: прогноз, причины недоступности, сотрудник и цена', async ({ page }) => {
    await resetStorage(page);
    await startNewGame(page);
    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      const cur = store.getState();
      const business = {
        type: 'cafe',
        level: 1,
        condition: 80,
        employee: false,
        priceLevel: 'normal',
        open: true,
        constructionEndsCycle: null,
        revenueLastCycle: 420,
        expensesLastCycle: 180,
        pendingRevenue: 0,
        priceChangedCycle: null,
        shiftBonus: false,
        promoter: null,
        invitedVisits: 0,
        invitedNames: [],
        lastClients: null,
      };
      store.setState({
        player: { ...cur.player, cash: 800, ap: 0, hunger: 15, energy: 100 },
        plots: {
          ...cur.plots,
          p0: { ...cur.plots.p0, ownerId: cur.player.id, business },
        },
        villageScore: 2,
      });
      store.getState().inspectPlot('p0');
    });
    const panel = page.locator('.overlay-panel');
    await expect(panel).toBeVisible();
    await expect(
      panel.getByRole('heading', { name: /Кофейня · участок №1/ }),
    ).toBeVisible();
    await expect(panel.getByText('Прогноз на конец месяца')).toBeVisible();
    await expect(panel.getByText('Бонус от партнёра')).toBeVisible();
    await expect(
      panel.getByText('Работает вполсилы: без сотрудника примет до 4 гостей в месяц.'),
    ).toBeVisible();
    await expect(panel.getByText(/Голод ниже 20/)).toBeVisible();

    const upgrade = panel.getByRole('button', { name: /Улучшить до уровня 2/ });
    await expect(upgrade).toBeDisabled();
    await expect(panel.getByText(/Не хватает ОД/).first()).toBeVisible();

    await panel.getByRole('button', { name: /Нанять сотрудника/ }).click();
    await expect(
      panel.getByText('Работает полный день: примет до 8 гостей в месяц.'),
    ).toBeVisible();

    await panel.getByRole('button', { name: /Высокая/ }).click();
    await expect(
      panel.getByText('Цены уже меняли в этом месяце. Следующее изменение — после итогов.'),
    ).toBeVisible();

    const business = await page.evaluate(
      () => window.__VALLEY_GAME__!.getState().plots.p0.business,
    );
    expect(business.employee).toBe(true);
    expect(business.priceLevel).toBe('high');
  });

  test('сценка еды: запускается, пропускается с Esc, эффект сохраняется', async ({ page }) => {
    await resetStorage(page);
    await startNewGame(page);
    await waitForScene(page);
    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      const cur = store.getState();
      store.setState({ player: { ...cur.player, hunger: 40, cash: 500 } });
      store.getState().openOverlay('cafe');
    });
    await page.getByRole('button', { name: /Обед/ }).click();
    const overlay = page.locator('.cutscene-overlay[data-cutscene="eat"]');
    await expect(overlay).toBeVisible();
    await expect(page.locator('.hud')).toHaveCount(0);
    await expect(overlay).toContainText('Обед в кафе «Ключ»');
    await expect(overlay).toContainText('Голод +100');
    const mid = await page.evaluate(() => window.__VALLEY_SCENE__!.getCutscene());
    expect(mid?.kind).toBe('eat');
    expect(mid?.place).toBe('npc-cafe');

    await page.keyboard.press('Escape');
    await expect
      .poll(() => page.evaluate(() => window.__VALLEY_SCENE__!.getCutscene()), {
        timeout: 1500,
      })
      .toBeNull();
    await expect(overlay).toHaveCount(0);
    await expect(page.locator('.hud')).toBeVisible();
    const state = await page.evaluate(() => {
      const s = window.__VALLEY_GAME__!.getState();
      return {
        hunger: s.player.hunger,
        cash: s.player.cash,
        cutscene: s.cutscene,
        overlay: s.overlay,
      };
    });
    expect(state.hunger).toBe(100);
    expect(state.cash).toBe(460);
    expect(state.cutscene).toBeNull();
    expect(state.overlay).toBeNull();

    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      store.getState().updateSettings({ cutscenes: false });
      const cur = store.getState();
      store.setState({ player: { ...cur.player, hunger: 40, cash: 500 } });
      store.getState().openOverlay('cafe');
    });
    await page.getByRole('button', { name: /Перекус/ }).click();
    await expect(page.locator('.cutscene-overlay')).toHaveCount(0);
    await expect(page.locator('.overlay-panel')).toBeVisible();
    const hunger = await page.evaluate(
      () => window.__VALLEY_GAME__!.getState().player.hunger,
    );
    expect(hunger).toBe(90);
  });

  test('сценка ночёвки: доходит до конца и открывает сводку месяца', async ({ page }) => {
    test.setTimeout(120_000);
    await resetStorage(page);
    await startNewGame(page);
    await waitForScene(page);
    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      const cur = store.getState();
      store.setState({ player: { ...cur.player, cash: 500, energy: 35 } });
      store.getState().openOverlay('hotel');
    });
    await page.getByRole('button', { name: /Снять комнату и лечь спать/ }).click();
    const overlay = page.locator('.cutscene-overlay[data-cutscene="sleep"]');
    await expect(overlay).toBeVisible();
    await expect(overlay).toContainText('Ночь в отеле «Тихий»');
    await expect(page.getByRole('dialog', { name: /Итоги месяца 1/ })).toHaveCount(0);
    const mid = await page.evaluate(() => window.__VALLEY_SCENE__!.getCutscene());
    expect(mid?.kind).toBe('sleep');
    expect(mid?.place).toBe('npc-hotel');

    // Досматриваем сценку без пропуска: сводка появляется сама.
    await expect(page.getByRole('dialog', { name: /Итоги месяца 1/ })).toBeVisible({
      timeout: 20_000,
    });
    await expect(overlay).toHaveCount(0);
    const state = await page.evaluate(() => {
      const s = window.__VALLEY_GAME__!.getState();
      return {
        cycle: s.cycle,
        ap: s.player.ap,
        energy: s.player.energy,
        cash: s.player.cash,
        cutscene: s.cutscene,
      };
    });
    expect(state.cycle).toBe(2);
    expect(state.ap).toBe(2);
    expect(state.energy).toBe(100);
    expect(state.cash).toBe(640);
    expect(state.cutscene).toBeNull();
  });
});
