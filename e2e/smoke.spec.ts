import { expect, test, type Page } from '@playwright/test';
import { BUSINESS_DEFS, MONTHLY_ALLOWANCE, NPC_HOTEL_PRICE } from '../src/data/balance';
import { PLOT_BY_ID } from '../src/data/plots';
import { propertyTaxForPlot } from '../src/systems/economy';
import type { BusinessState } from '../src/data/types';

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
      isNight: () => boolean;
      isTorchOut: () => boolean;
    };
  }
}

interface GameState {
  screen: string;
  overlay: string | null;
  cycle: number;
  cash: number;
  ap: number;
  x: number;
  z: number;
  hunger: number;
  energy: number;
  health: number;
  deaths: number;
  questStage: number;
  licenses: number;
  ownedPlots: number;
  cafeLevel: number | null;
  cafeEmployee: boolean;
  cafeCondition: number | null;
  summaryNet: number | null;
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

async function startNewGame(page: Page, name = 'Тестер', hardcore = false) {
  await page.getByRole('button', { name: 'Новая игра' }).click();
  const dialog = page.getByRole('dialog', { name: 'Новая игра' });
  await expect(dialog).toBeVisible();
  await page.getByLabel('Имя персонажа').fill(name);
  if (hardcore) {
    await dialog.getByRole('button', { name: /Хардкор/ }).click();
  }
  await page.getByRole('button', { name: 'Приехать в деревню' }).click();
  await expect(page.locator('.hud')).toBeVisible();
  await expect(page.locator('.game-canvas-element')).toBeVisible();
}

async function readState(page: Page): Promise<GameState> {
  return page.evaluate(() => {
    const state = window.__VALLEY_GAME__!.getState();
    const cafe = state.plots.p0?.business;
    return {
      screen: state.screen,
      overlay: state.overlay,
      cycle: state.cycle,
      cash: state.player.cash,
      ap: state.player.ap,
      x: state.player.x,
      z: state.player.z,
      hunger: state.player.hunger,
      energy: state.player.energy,
      health: state.player.health,
      deaths: state.player.deaths,
      questStage: state.player.questStage,
      licenses: state.player.licenses,
      ownedPlots: Object.values(state.plots).filter(
        (plot: { ownerId: string | null }) => plot.ownerId === state.player.id,
      ).length,
      cafeLevel: cafe?.type === 'cafe' ? cafe.level : null,
      cafeEmployee: Boolean(cafe?.employee),
      cafeCondition: cafe?.condition ?? null,
      summaryNet: state.summary?.net ?? null,
    };
  });
}

async function openNearby(page: Page, kind: string) {
  await page.evaluate((nearbyKind) => {
    const state = window.__VALLEY_GAME__!.getState();
    state.closeOverlay();
    state.setNearby({ kind: nearbyKind });
    state.interact();
  }, kind);
  await expect(page.locator('.overlay-panel')).toBeVisible();
}

async function openNpc(page: Page, kind: string) {
  await openNearby(page, kind);
  await expect(page.locator('.dialogue-panel')).toBeVisible();
}

async function clickNextUntilChoice(page: Page, choicePattern: RegExp) {
  const choice = page.getByRole('button', { name: choicePattern });
  for (let step = 0; step < 12; step += 1) {
    if (await choice.isVisible().catch(() => false)) {
      await choice.click();
      return;
    }
    const next = page.getByRole('button', { name: /Далее/ });
    if (!(await next.isVisible().catch(() => false))) break;
    await next.click();
  }
  throw new Error(`Choice ${choicePattern} was not found in dialogue`);
}

async function closeDialogue(page: Page) {
  const close = page.getByRole('button', { name: 'Закрыть разговор' });
  if (await close.isVisible().catch(() => false)) {
    await close.click();
  }
}

test.describe('Долина Магнатов — вертикальный срез', () => {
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

  test('проходит путь: квесты, участок, кофейня, месяц и продолжение сохранения', async ({
    page,
  }) => {
    await resetStorage(page);
    await startNewGame(page);

    let state = await readState(page);
    expect(state.cash).toBe(1500);
    expect(state.ap).toBe(2);
    expect(state.cycle).toBe(1);
    expect(state.questStage).toBe(0);

    const beforeWalk = await readState(page);
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(600);
    await page.keyboard.up('KeyW');
    const afterWalk = await readState(page);
    expect(
      Math.hypot(afterWalk.x - beforeWalk.x, afterWalk.z - beforeWalk.z),
    ).toBeGreaterThan(0.1);

    await openNpc(page, 'nikita');
    await clickNextUntilChoice(page, /Взять письмо и задаток/);
    await closeDialogue(page);

    state = await readState(page);
    expect(state.cash).toBe(2500);
    expect(state.questStage).toBe(1);

    await openNpc(page, 'workshop');
    await clickNextUntilChoice(page, /Продать материалы/);
    await closeDialogue(page);

    state = await readState(page);
    expect(state.cash).toBe(3300);
    expect(state.questStage).toBe(2);

    await page.evaluate(() => {
      window.__VALLEY_GAME__!.getState().inspectPlot('p0');
    });
    await expect(page.getByRole('heading', { name: 'Участок №1' })).toBeVisible();
    await page.getByRole('button', { name: 'Купить участок · 1 ОД' }).click();
    await page.getByRole('button', { name: 'Подтвердить покупку' }).click();

    state = await readState(page);
    expect(state.ownedPlots).toBe(1);
    expect(state.questStage).toBe(3);
    expect(state.cash).toBe(3500);

    await openNpc(page, 'marina');
    await clickNextUntilChoice(page, /Получить бесплатную лицензию/);
    await closeDialogue(page);
    state = await readState(page);
    expect(state.licenses).toBe(1);

    await page.evaluate(() => {
      window.__VALLEY_GAME__!.getState().inspectPlot('p0');
    });
    await expect(page.getByRole('heading', { name: 'Участок №1' })).toBeVisible();
    await page.getByRole('button', { name: 'Строить · $2 000' }).click();
    await expect(page.getByRole('heading', { name: 'Стройка идёт' })).toBeVisible();

    state = await readState(page);
    expect(state.cafeLevel).toBe(1);
    expect(state.cash).toBe(1500);
    expect(state.ap).toBe(0);
    expect(state.licenses).toBe(0);

    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      const current = store.getState();
      store.setState({
        player: { ...current.player, hunger: 40, energy: 40 },
      });
    });
    await openNearby(page, 'npc_cafe');
    await page.getByRole('button', { name: /Обед/ }).click();
    await expect(page.locator('.cutscene-overlay[data-cutscene="eat"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.cutscene-overlay')).toHaveCount(0);

    state = await readState(page);
    expect(state.hunger).toBeGreaterThan(99.5);
    expect(state.cash).toBe(1460);

    await openNearby(page, 'npc_hotel');
    await page.getByRole('button', { name: /Снять комнату и лечь спать/ }).click();
    await expect(page.locator('.cutscene-overlay[data-cutscene="sleep"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: /Итоги месяца 1/ })).toBeVisible();

    // В первом месяце стройка завершается, но доход пойдёт со следующего:
    // в итогах только содержание и налог кофейни против пособия деревни.
    const cafeAtLevelOne = { type: 'cafe', level: 1 } as BusinessState;
    const firstMonthUpkeep =
      BUSINESS_DEFS.cafe.upkeep + propertyTaxForPlot(PLOT_BY_ID.p0, cafeAtLevelOne);
    const expectedNet = MONTHLY_ALLOWANCE - firstMonthUpkeep;
    // 1460 — наличные после обеда в NPC-кафе (проверено выше), ночь в отеле −$60.
    const expectedCash = 1460 - NPC_HOTEL_PRICE + expectedNet;

    state = await readState(page);
    expect(state.cycle).toBe(2);
    expect(state.ap).toBe(2);
    expect(state.energy).toBe(100);
    expect(state.summaryNet).toBe(expectedNet);
    expect(state.cash).toBe(expectedCash);

    await page.getByRole('button', { name: 'Продолжить' }).click();
    await expect(page.locator('.hud')).toBeVisible();
    await page.getByRole('button', { name: /Пауза/ }).click();
    await expect(page.locator('.pause-actions')).toBeVisible();
    await page.getByRole('button', { name: 'Сохранить сейчас' }).click();

    const saved = await page.evaluate(() => {
      const raw = localStorage.getItem('valley-of-tycoons-save-v1');
      if (!raw) return null;
      const record = JSON.parse(raw);
      return {
        cycle: record.snapshot.cycle,
        cash: record.snapshot.player.cash,
        questStage: record.snapshot.player.questStage,
        business: record.snapshot.plots.p0.business?.type,
      };
    });
    expect(saved).toEqual({
      cycle: 2,
      cash: expectedCash,
      questStage: 3,
      business: 'cafe',
    });

    await page.reload();
    await expect(page.getByRole('button', { name: /Продолжить/ })).toBeVisible();
    await page.getByRole('button', { name: /Продолжить/ }).click();
    await expect(page.locator('.hud')).toBeVisible();

    state = await readState(page);
    expect(state.cycle).toBe(2);
    expect(state.cash).toBe(expectedCash);
    expect(state.questStage).toBe(3);
    expect(state.cafeLevel).toBe(1);
    expect(state.cafeEmployee).toBe(false);
    expect(state.cafeCondition).toBe(98);
  });

  test('клик захватывает мышь, Esc освобождает её и ставит паузу', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => false });
    });
    await resetStorage(page);
    await startNewGame(page);

    await page.locator('.game-canvas-element').click({
      position: { x: 700, y: 460 },
    });
    await expect
      .poll(() => page.evaluate(() => Boolean(document.pointerLockElement)))
      .toBe(true);

    await page.keyboard.press('Escape');
    await expect
      .poll(() => page.evaluate(() => Boolean(document.pointerLockElement)))
      .toBe(false);
    await expect(page.locator('.pause-actions')).toBeVisible();
  });

  test('стройка под игроком выталкивает его из пятна застройки', async ({
    page,
  }) => {
    await resetStorage(page);
    await startNewGame(page, 'Строитель');

    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      const state = store.getState();
      store.setState({
        player: { ...state.player, cash: 5000, questStage: 3, licenses: 1 },
      });
    });
    await page.evaluate(() => {
      window.__VALLEY_GAME__!.getState().inspectPlot('p0');
    });
    await page.getByRole('button', { name: 'Купить участок · 1 ОД' }).click();
    await page.getByRole('button', { name: 'Подтвердить покупку' }).click();

    await page.evaluate(() => {
      window.__VALLEY_SCENE__!.teleport(-38, -98);
    });
    await page.getByRole('button', { name: /^Строить · / }).first().click();
    await expect(page.getByRole('heading', { name: 'Стройка идёт' })).toBeVisible();
    await page.evaluate(() => {
      window.__VALLEY_GAME__!.getState().closeOverlay();
    });

    await expect
      .poll(() =>
        page.evaluate(() => {
          const position = window.__VALLEY_SCENE__!.getPosition();
          return Math.hypot(position.x + 38, position.z + 98);
        }),
      )
      .toBeGreaterThan(6.8);

    const beforeWalk = await page.evaluate(() =>
      window.__VALLEY_SCENE__!.getPosition(),
    );
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(500);
    await page.keyboard.up('KeyW');
    const afterWalk = await page.evaluate(() =>
      window.__VALLEY_SCENE__!.getPosition(),
    );
    expect(
      Math.hypot(afterWalk.x - beforeWalk.x, afterWalk.z - beforeWalk.z),
    ).toBeGreaterThan(0.3);
  });

  test('прыжок поднимает игрока и возвращает на землю', async ({ page }) => {
    await resetStorage(page);
    await startNewGame(page);

    const start = await page.evaluate(() =>
      window.__VALLEY_SCENE__!.getPosition(),
    );
    await page.keyboard.press('Space');
    await page.waitForTimeout(200);
    const airborne = await page.evaluate(() =>
      window.__VALLEY_SCENE__!.getPosition(),
    );
    expect(airborne.y).toBeGreaterThan(start.y + 0.4);

    await page.waitForTimeout(1000);
    const landed = await page.evaluate(() =>
      window.__VALLEY_SCENE__!.getPosition(),
    );
    expect(Math.abs(landed.y - start.y)).toBeLessThan(0.05);
    expect(landed.x).toBeCloseTo(start.x, 3);
    expect(landed.z).toBeCloseTo(start.z, 3);
  });

  test('мягкая смерть: пробуждение в клинике сохраняет недвижимость', async ({
    page,
  }) => {
    await resetStorage(page);
    await startNewGame(page, 'Мягкий');

    await page.evaluate(() => {
      window.__VALLEY_GAME__!.getState().triggerDeath();
    });
    await expect(
      page.getByRole('dialog', { name: 'Смерть персонажа' }),
    ).toBeVisible();
    await page.getByRole('button', { name: /Очнуться в клинике/ }).click();
    await expect(page.locator('.hud')).toBeVisible();

    const state = await readState(page);
    expect(state.screen).toBe('game');
    expect(state.cash).toBe(0);
    expect(state.health).toBe(50);
    expect(state.deaths).toBe(1);
  });

  test('удаление сохранения из главного меню', async ({ page }) => {
    await resetStorage(page);
    await startNewGame(page, 'Удаляемый');

    await page.getByRole('button', { name: /Пауза/ }).click();
    await page.getByRole('button', { name: 'Сохранить сейчас' }).click();
    await page.getByRole('button', { name: 'В меню' }).click();
    await page.getByRole('button', { name: 'Точно выйти?' }).click();
    await expect(page.getByRole('button', { name: /Продолжить/ })).toBeVisible();

    await page.getByRole('button', { name: 'Удалить сохранение' }).click();
    await page
      .getByRole('button', { name: 'Нажмите ещё раз, чтобы удалить сохранение' })
      .click();

    await expect(page.getByRole('button', { name: /Продолжить/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Новая игра' })).toBeVisible();
    const stored = await page.evaluate(() =>
      localStorage.getItem('valley-of-tycoons-save-v1'),
    );
    expect(stored).toBeNull();
  });

  test('клавиша B открывает меню своего участка', async ({ page }) => {
    await resetStorage(page);
    await startNewGame(page, 'Клавиша');

    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      const state = store.getState();
      store.setState({
        player: {
          ...state.player,
          cash: 5000,
          questStage: 3,
          questStageId: 'specialty',
        },
      });
      state.inspectPlot('p0');
    });
    await page.getByRole('button', { name: 'Купить участок · 1 ОД' }).click();
    await page.getByRole('button', { name: 'Подтвердить покупку' }).click();
    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      store.getState().closeOverlay();
      window.__VALLEY_SCENE__?.teleport(-38, -96, 0);
    });
    await expect
      .poll(() => page.evaluate(() => window.__VALLEY_GAME__!.getState().nearby))
      .toMatchObject({ kind: 'plot', plotId: 'p0' });

    await page.keyboard.press('KeyB');
    await expect(
      page.getByRole('heading', { name: 'Участок №1' }),
    ).toBeVisible();
  });

  test('ночью появляется факел, F убирает и возвращает его', async ({
    page,
  }) => {
    await resetStorage(page);
    await startNewGame(page, 'Факел');

    await page.evaluate(() => {
      window.__VALLEY_GAME__!.setState({ cycleTime: 300 });
    });
    await page.waitForFunction(
      () => window.__VALLEY_SCENE__?.isNight() === true,
    );
    await page.waitForFunction(
      () => window.__VALLEY_SCENE__?.isTorchOut() === true,
    );

    await page.keyboard.press('KeyF');
    await page.waitForFunction(
      () => window.__VALLEY_SCENE__?.isTorchOut() === false,
    );

    await page.keyboard.press('KeyF');
    await page.waitForFunction(
      () => window.__VALLEY_SCENE__?.isTorchOut() === true,
    );
  });

  test('хардкор: полный вайп после ввода ПОТЕРЯТЬ', async ({ page }) => {
    await resetStorage(page);
    await startNewGame(page, 'Хардкор', true);

    await page.evaluate(() => {
      window.__VALLEY_GAME__!.getState().triggerDeath();
    });
    await expect(
      page.getByRole('dialog', { name: 'Смерть персонажа' }),
    ).toBeVisible();
    await expect(page.getByText('Хардкорный режим: смерть окончательна.')).toBeVisible();

    await page.getByLabel('Слово подтверждения').fill('потерять');
    await page.getByRole('button', { name: 'Стереть партию' }).click();
    await expect(page.locator('.hud')).toBeVisible();

    const state = await readState(page);
    expect(state.screen).toBe('game');
    expect(state.cash).toBe(1500);
    expect(state.ownedPlots).toBe(0);
    expect(state.questStage).toBe(0);
    expect(state.deaths).toBe(1);
  });

  test('строит пекарню и бар, получает награды и завершает квест на капитал', async ({
    page,
  }) => {
    await resetStorage(page);
    await startNewGame(page);

    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      const current = store.getState();
      store.setState({
        player: {
          ...current.player,
          cash: 9000,
          ap: 2,
          questStage: 3,
          questStageId: 'specialty',
          licenses: 4,
        },
        plots: {
          ...current.plots,
          p0: { ...current.plots.p0, ownerId: current.player.id },
          p2: { ...current.plots.p2, ownerId: current.player.id },
        },
      });
    });

    await page.evaluate(() => {
      window.__VALLEY_GAME__!.getState().inspectPlot('p0');
    });
    await page.getByRole('button', { name: 'Строить · $2 600' }).click();
    await expect(
      page.getByRole('heading', { name: 'Стройка идёт' }),
    ).toBeVisible();

    let result = await page.evaluate(() => {
      const state = window.__VALLEY_GAME__!.getState();
      return {
        stage: state.player.questStage,
        cash: state.player.cash,
        business: state.plots.p0.business?.type,
        licenses: state.player.licenses,
      };
    });
    expect(result).toEqual({
      stage: 4,
      cash: 7600,
      business: 'bakery',
      licenses: 3,
    });

    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      const current = store.getState();
      store.setState({
        player: {
          ...current.player,
          ap: 2,
          questStage: 10,
          questStageId: 'second_business',
          questFlags: { ...current.player.questFlags, specialty: 'bakery' },
        },
      });
      store.getState().inspectPlot('p2');
    });
    await page.getByRole('button', { name: 'Строить · $3 400' }).click();

    result = await page.evaluate(() => {
      const state = window.__VALLEY_GAME__!.getState();
      return {
        stage: state.player.questStage,
        cash: state.player.cash,
        business: state.plots.p2.business?.type,
        licenses: state.player.licenses,
      };
    });
    expect(result).toEqual({
      stage: 11,
      cash: 5700,
      business: 'bar',
      licenses: 2,
    });

    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      const current = store.getState();
      store.setState({
        player: { ...current.player, cash: 10000 },
      });
      store.getState().finishMonth(true, 100);
    });

    await expect(
      page.getByRole('dialog', { name: /Итоги месяца/ }),
    ).toBeVisible();
    await expect(
      page.getByRole('cell', { name: /Хозяин долины/ }),
    ).toBeVisible();

    const summary = await page.evaluate(() => {
      const state = window.__VALLEY_GAME__!.getState();
      return {
        stage: state.player.questStage,
        reward: state.summary?.lines.find((line: { name: string }) =>
          line.name.includes('Хозяин долины'),
        ),
      };
    });
    expect(summary.stage).toBe(12);
    expect(summary.reward).toEqual({
      name: 'Квест «Хозяин долины» — награда',
      revenue: 2500,
      expenses: 0,
      net: 2500,
    });

    await page.getByRole('button', { name: 'Продолжить' }).click();
  });

  test('меню, карта и журнал показывают новый объём', async ({ page }) => {
    await resetStorage(page);
    await expect(page.locator('.menu-tags')).toContainText('40 участков');
    await expect(page.locator('.menu-tags')).toContainText('5 бизнесов');
    await startNewGame(page);

    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      const current = store.getState();
      store.setState({
        plots: {
          ...current.plots,
          p0: { ...current.plots.p0, ownerId: current.player.id },
        },
      });
    });

    await page.getByRole('button', { name: /Карта/ }).click();
    await expect(page.locator('.map-stats')).toContainText('1 / 40');
    await expect(page.getByText(/Phase 1 · 40 участков/)).toBeVisible();
    await page.getByRole('button', { name: /Вернуться в деревню/ }).click();

    await page.getByRole('button', { name: /Журнал/ }).click();
    await expect(page.getByText('Выполнено: 0 из 12')).toBeVisible();
    await expect(page.getByText('Хозяин долины')).toBeVisible();
  });
});
