import { expect, test, type Page } from '@playwright/test';
import { AMBIENT_NPCS } from '../src/data/ambientNpcs';
import { BOARD_DEFS } from '../src/data/boards';
import { DISTRICT_DEFS, inviteNpcById } from '../src/data/residents';
import { STORY_NPC_ANCHORS } from '../src/data/villageLayout';
import { inviteRoll, passByPlan, promoterPlan } from '../src/systems/demand';

interface LifeStats {
  residentPositions: Array<{ id: string; x: number; z: number }>;
  boards: { activePosters: number };
  promoters: { visible: number; total: number; pitching: number; walking: number };
}

declare global {
  interface Window {
    __VALLEY_GAME__?: {
      getState: () => any;
      setState: (partial: any) => void;
    };
    __VALLEY_SCENE__?: {
      getPosition: () => { x: number; y: number; z: number };
      teleport: (x: number, z: number, yaw?: number) => void;
      getStats: () => { assetsLoaded: number };
      getLifeStats: () => LifeStats;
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

async function startNewGame(page: Page, name = 'Тестер 1.2') {
  await page.getByRole('button', { name: 'Новая игра' }).click();
  const dialog = page.getByRole('dialog', { name: 'Новая игра' });
  await expect(dialog).toBeVisible();
  await page.getByLabel('Имя персонажа').fill(name);
  await page.getByRole('button', { name: 'Приехать в деревню' }).click();
  await expect(page.locator('.hud')).toBeVisible();
  await expect(page.locator('.game-canvas-element')).toBeVisible();
}

async function waitForScene(page: Page) {
  await page.waitForFunction(
    () => typeof window.__VALLEY_SCENE__?.getLifeStats === 'function',
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForFunction(
    () => (window.__VALLEY_SCENE__?.getStats().assetsLoaded ?? 0) > 0,
    undefined,
    { timeout: 30_000 },
  );
}

async function seedBusiness(page: Page, patch: Record<string, unknown> = {}) {
  await page.evaluate((patch) => {
    const game = window.__VALLEY_GAME__!;
    const state = game.getState();
    const plot = state.plots.p30;
    game.setState({
      player: { ...state.player, ap: 2, cash: 2000 },
      plots: {
        ...state.plots,
        p30: {
          ...plot,
          ownerId: state.player.id,
          business: {
            type: 'cafe',
            level: 1,
            condition: 100,
            employee: true,
            priceLevel: 'normal',
            open: true,
            constructionEndsCycle: null,
            revenueLastCycle: 0,
            expensesLastCycle: 0,
            pendingRevenue: 0,
            priceChangedCycle: null,
            shiftBonus: false,
            promoter: null,
            invitedVisits: 0,
            invitedNames: [],
            lastClients: null,
            ...patch,
          },
        },
      },
    });
  }, patch);
}

function findZeroClientCycle(plotId: string): number {
  for (let cycle = 1; cycle < 200000; cycle += 1) {
    if (
      passByPlan(cycle, plotId).every((entry) => !entry.success) &&
      promoterPlan(cycle, plotId).every((entry) => !entry.success)
    ) {
      return cycle;
    }
  }
  throw new Error('Не найден цикл без гостей и промоутера');
}

test.describe('release 1.2 — Живой бизнес', () => {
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

  test('промоутер нанимается в панели, переключается и увольняется; виден в мире', async ({
    page,
  }) => {
    await resetStorage(page);
    await startNewGame(page, 'Промоутер');
    await waitForScene(page);
    await seedBusiness(page);

    await page.evaluate(() => {
      window.__VALLEY_GAME__!.getState().inspectPlot('p30');
    });
    const promoter = page.locator('.biz-promoter');
    await expect(promoter).toBeVisible();
    await expect(page.getByRole('dialog', { name: /Кофейня · участок №31/ })).toBeVisible();

    await promoter.getByRole('button', { name: 'Нанять за ЗП $150/мес' }).click();
    const hired = await page.evaluate(() => {
      const state = window.__VALLEY_GAME__!.getState();
      return {
        promoter: state.plots.p30.business.promoter as string | null,
        ap: state.player.ap as number,
      };
    });
    expect(hired).toEqual({ promoter: 'salary', ap: 2 });
    await expect(promoter).toContainText('Промоутер работает:');
    await expect(promoter).toContainText('ЗП $150/мес');
    await expect
      .poll(() =>
        page.evaluate(() => window.__VALLEY_SCENE__!.getLifeStats().promoters.visible),
      )
      .toBe(1);
    expect(
      await page.evaluate(() => window.__VALLEY_SCENE__!.getLifeStats().promoters.total),
    ).toBe(1);

    await promoter.getByRole('button', { name: 'Перейти на 12%' }).click();
    expect(
      await page.evaluate(
        () => window.__VALLEY_GAME__!.getState().plots.p30.business.promoter as string | null,
      ),
    ).toBe('share');
    await expect(promoter).toContainText('12% выручки');

    await promoter.getByRole('button', { name: 'Уволить' }).click();
    expect(
      await page.evaluate(
        () => window.__VALLEY_GAME__!.getState().plots.p30.business.promoter as string | null,
      ),
    ).toBeNull();
    await expect
      .poll(() =>
        page.evaluate(() => window.__VALLEY_SCENE__!.getLifeStats().promoters.visible),
      )
      .toBe(0);
    expect(
      await page.evaluate(() => window.__VALLEY_SCENE__!.getLifeStats().promoters.total),
    ).toBe(0);
    await expect(promoter.getByRole('button', { name: 'Нанять за ЗП $150/мес' })).toBeVisible();
    expect(
      await page.evaluate(() => window.__VALLEY_GAME__!.getState().player.ap as number),
    ).toBe(2);

    await page.keyboard.press('Escape');
    await expect(page.locator('.overlay-panel')).toHaveCount(0);
  });

  test('приглашение фонового жителя через E: панель, результат и запись в состоянии', async ({
    page,
  }) => {
    await resetStorage(page);
    await startNewGame(page, 'Приглашение');
    await waitForScene(page);
    await seedBusiness(page);

    const setup = await page.evaluate(() => {
      const state = window.__VALLEY_GAME__!.getState();
      return {
        cycle: state.cycle as number,
        positions: window.__VALLEY_SCENE__!.getLifeStats().residentPositions,
      };
    });
    expect(setup.positions.length).toBeGreaterThan(0);
    const acceptedIds = setup.positions
      .map((resident) => resident.id)
      .filter((id) => inviteRoll(setup.cycle, id, 'p30'));
    expect(acceptedIds.length).toBeGreaterThan(0);

    let chosen: { id: string; x: number; z: number } | null = null;
    for (let attempt = 0; attempt < 3 && !chosen; attempt += 1) {
      for (const id of acceptedIds) {
        // Пока подходили к предыдущим кандидатам, житель мог уйти или
        // зайти внутрь — перед телепортом читаем его позицию заново.
        const fresh = await page.evaluate((npcId) => {
          return (
            window.__VALLEY_SCENE__!.getLifeStats().residentPositions.find(
              (position) => position.id === npcId,
            ) ?? null
          );
        }, id);
        if (!fresh) continue;
        await page.evaluate(
          ({ x, z }) => window.__VALLEY_SCENE__!.teleport(x, z + 0.2),
          fresh,
        );
        const ok = await page
          .waitForFunction(
            (npcId) => {
              const nearby = window.__VALLEY_GAME__!.getState().nearby;
              return (
                nearby?.kind === 'ambientNpc' &&
                nearby.npcId === npcId &&
                String(nearby.label).includes('пригласить')
              );
            },
            id,
            { timeout: 900 },
          )
          .then(() => true)
          .catch(() => false);
        if (ok) {
          chosen = fresh;
          break;
        }
      }
    }
    if (!chosen) {
      throw new Error(
        `Не удалось подойти к жителю с inviteRoll === true для приглашения (кандидаты: ${acceptedIds.join(', ')})`,
      );
    }

    const npc = inviteNpcById(chosen.id)!;
    const hint = page.locator('.interaction-hint');
    await expect(hint).toContainText('пригласить');
    await expect(hint).toContainText(npc.name);

    await page.keyboard.press('KeyE');
    const panel = page.locator('.invite-panel');
    await expect(panel).toBeVisible();
    await expect(page.getByRole('dialog', { name: `Пригласить: ${npc.name}` })).toBeVisible();
    const option = panel.locator('.invite-option');
    await expect(option).toHaveCount(1);
    await expect(option).toContainText('Кофейня · участок №31');
    await expect(option).toContainText('шанс 45%');

    await option.click();
    const result = panel.locator('.invite-result');
    await expect(result).toBeVisible();
    await expect(result).toHaveAttribute('role', 'status');
    const expectedAccepted = inviteRoll(setup.cycle, chosen.id, 'p30');
    expect(expectedAccepted).toBe(true);
    await expect(result).toContainText('Приглашение принято!');
    await expect(result).toContainText(
      `${npc.name} зайдёт в «Кофейня» в этом месяце: +1 гость уже в прогнозе.`,
    );
    await expect(result).toContainText('Приглашений осталось: 4 из 5.');

    const afterInvite = await page.evaluate(() => {
      const state = window.__VALLEY_GAME__!.getState();
      const business = state.plots.p30.business;
      return {
        overlay: state.overlay as string | null,
        invites: state.player.invites as { cycle: number; npcIds: string[] },
        invitedVisits: business.invitedVisits as number,
        invitedNames: business.invitedNames as string[],
        trip: state.inviteTrip as { npcId: string; plotId: string } | null,
        result: state.inviteResult as { accepted: boolean; counted: boolean } | null,
      };
    });
    expect(afterInvite.overlay).toBe('invite');
    expect(afterInvite.invites.cycle).toBe(setup.cycle);
    expect(afterInvite.invites.npcIds).toContain(chosen.id);
    expect(afterInvite.invitedVisits).toBe(1);
    expect(afterInvite.invitedNames).toEqual([npc.name]);
    expect(afterInvite.result).toMatchObject({ accepted: true, counted: true });
    expect(afterInvite.trip).toMatchObject({ npcId: chosen.id, plotId: 'p30' });

    await panel.getByRole('button', { name: 'Готово' }).click();
    const closed = await page.evaluate(() => {
      const state = window.__VALLEY_GAME__!.getState();
      return {
        overlay: state.overlay as string | null,
        inviteNpcId: state.inviteNpcId,
        inviteResult: state.inviteResult,
      };
    });
    expect(closed).toEqual({ overlay: null, inviteNpcId: null, inviteResult: null });
    await expect(page.locator('.overlay-panel')).toHaveCount(0);
  });

  test('именной NPC при открытом бизнесе: диалог с выбором и приглашение', async ({ page }) => {
    await resetStorage(page);
    await startNewGame(page, 'Клава');
    await waitForScene(page);
    await seedBusiness(page);

    const klava = AMBIENT_NPCS.find((npc) => npc.id === 'klava')!;
    await page.evaluate(
      ({ x, z }) => window.__VALLEY_SCENE__!.teleport(x + 0.5, z + 0.2, 0),
      { x: klava.x, z: klava.z },
    );
    await expect(page.locator('.interaction-hint')).toContainText('Клава · поговорить');
    await page.keyboard.press('KeyE');

    const dialogue = page.locator('.dialogue-panel');
    await expect(dialogue).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Клава' })).toBeVisible();
    const choices = dialogue.locator('.dialogue-choice');
    await expect(choices).toHaveCount(3);
    await expect(choices.nth(0)).toContainText('Пригласить в бизнес');
    await expect(choices.nth(1)).toContainText('Просто поговорить');
    await expect(choices.nth(2)).toContainText('Уйти');

    await dialogue.getByRole('button', { name: /Просто поговорить/ }).click();
    const speech = page.locator('.ambient-speech');
    await expect(speech).toBeVisible();
    await expect(speech.locator('.ambient-speech__name')).toHaveText('Клава');

    await page.keyboard.press('KeyE');
    await expect(page.locator('.dialogue-panel')).toBeVisible();
    await page.locator('.dialogue-panel .dialogue-choice').first().click();

    const invite = page.locator('.invite-panel');
    await expect(invite).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Пригласить: Клава' })).toBeVisible();
    expect(await page.evaluate(() => window.__VALLEY_GAME__!.getState().inviteNpcId)).toBe(
      'klava',
    );
    await expect(invite.locator('.invite-option')).toHaveCount(1);

    await invite.getByRole('button', { name: 'Уйти' }).click();
    await expect(page.locator('.overlay-panel')).toHaveCount(0);
    expect(await page.evaluate(() => window.__VALLEY_GAME__!.getState().overlay)).toBeNull();
  });

  test('доска объявлений: заказ плаката, перенос на следующий месяц и +20% в панели', async ({
    page,
  }) => {
    await resetStorage(page);
    await startNewGame(page, 'Доска');
    await waitForScene(page);
    await seedBusiness(page);

    const west = BOARD_DEFS.west;
    const approach = DISTRICT_DEFS.west.boardApproach;
    const dx = approach.x - west.x;
    const dz = approach.z - west.z;
    const length = Math.hypot(dx, dz);
    await page.evaluate(
      ({ x, z }) => window.__VALLEY_SCENE__!.teleport(x, z),
      { x: west.x + (dx / length) * 2.4, z: west.z + (dz / length) * 2.4 },
    );
    await expect(page.locator('.interaction-hint')).toContainText('реклама');
    await expect(page.locator('.interaction-hint')).toContainText(west.name);
    await page.keyboard.press('KeyE');

    const panel = page.locator('.board-panel');
    await expect(panel).toBeVisible();
    await expect(page.getByRole('dialog', { name: west.name })).toBeVisible();
    const radio = panel.locator('input[type="radio"][value="p30"]');
    await expect(radio).toBeChecked();
    const orderButton = panel.getByRole('button', { name: 'Заказать плакат · $100 (+20%)' });
    await orderButton.click();

    const ordered = await page.evaluate(() => {
      const state = window.__VALLEY_GAME__!.getState();
      return {
        cash: state.player.cash as number,
        next: state.boards.west.next,
      };
    });
    expect(ordered.cash).toBe(1900);
    expect(ordered.next).toEqual({
      plotId: 'p30',
      type: 'cafe',
      name: 'Кофейня',
      bonus: 0.2,
    });
    await expect(panel).toContainText('Заказано:');
    await expect(panel).toContainText('«Кофейня» · участок №31 · +20% к потоку');
    await expect(panel.getByText('На следующий месяц плакат уже заказан.')).toBeVisible();
    await expect(orderButton).toBeDisabled();

    await panel.locator('.overlay-footer').getByRole('button', { name: 'Закрыть' }).click();
    await expect(page.locator('.overlay-panel')).toHaveCount(0);

    await page.evaluate(() => {
      window.__VALLEY_GAME__!.getState().finishMonth(true, 100);
    });
    const summary = page.getByRole('dialog', { name: 'Итоги месяца 1' });
    await expect(summary).toBeVisible();
    await summary.getByRole('button', { name: 'Продолжить' }).click();
    await expect(page.locator('.overlay-panel')).toHaveCount(0);

    const nextMonth = await page.evaluate(() => {
      const state = window.__VALLEY_GAME__!.getState();
      return {
        cycle: state.cycle as number,
        current: state.boards.west.current,
        next: state.boards.west.next,
      };
    });
    expect(nextMonth.cycle).toBe(2);
    expect(nextMonth.current).toEqual({
      plotId: 'p30',
      type: 'cafe',
      name: 'Кофейня',
      bonus: 0.2,
    });
    expect(nextMonth.next).toBeNull();
    await expect
      .poll(() =>
        page.evaluate(() => window.__VALLEY_SCENE__!.getLifeStats().boards.activePosters),
      )
      .toBe(1);

    await page.evaluate(() => {
      window.__VALLEY_GAME__!.getState().inspectPlot('p30');
    });
    const businessPanel = page.locator('.overlay-panel');
    const ads = businessPanel.locator('.biz-ads');
    await expect(ads).toContainText('Сейчас: «Кофейня» на доске «на западной улице» (+20%)');
    await expect(ads).toContainText('На следующий месяц: не заказано');
    await expect(businessPanel.locator('.biz-forecast')).toContainText('реклама +20%');
    await expect(businessPanel.locator('.biz-forecast')).toContainText(
      'Поправки к потоку: реклама +20%',
    );
  });

  test('убыток при нуле гостей и банкротство: увольнение, закрытие и сообщение в итогах', async ({
    page,
  }) => {
    await resetStorage(page);
    await startNewGame(page, 'Банкрот');
    await seedBusiness(page, {
      employee: true,
      promoter: 'salary',
      invitedVisits: 0,
      invitedNames: [],
      open: true,
      condition: 100,
    });

    const zeroCycle = findZeroClientCycle('p30');
    await page.evaluate((cycle) => {
      const store = window.__VALLEY_GAME__!;
      const state = store.getState();
      store.setState({
        cycle,
        cycleTime: 0,
        endless: true,
        maxCycles: cycle + 10,
        player: { ...state.player, cash: 0, hunger: 100, energy: 100 },
      });
      store.getState().finishMonth(true, 100);
    }, zeroCycle);

    const summary = page.getByRole('dialog', { name: `Итоги месяца ${zeroCycle}` });
    await expect(summary).toBeVisible();
    await expect(summary).toContainText('Сотрудники и промоутеры уволились');
    await expect(summary.locator('.summary-line-note')).toContainText(
      '0 гостей: прохожие 0 · приглашения 0 · промоутер 0',
    );

    const after = await page.evaluate(() => {
      const state = window.__VALLEY_GAME__!.getState();
      const business = state.plots.p30.business;
      return {
        cash: state.player.cash as number,
        employee: business.employee as boolean,
        promoter: business.promoter as string | null,
        open: business.open as boolean,
        condition: business.condition as number,
      };
    });
    expect(after).toEqual({
      cash: 0,
      employee: false,
      promoter: null,
      open: false,
      condition: 88,
    });

    await summary.getByRole('button', { name: 'Продолжить' }).click();
    await expect(page.locator('.overlay-panel')).toHaveCount(0);
  });

  test('сохранение досок и промоутера переживает перезагрузку и «Продолжить»', async ({
    page,
  }) => {
    await resetStorage(page);
    await startNewGame(page, 'Сохранение');
    await waitForScene(page);
    await seedBusiness(page);

    const saved = await page.evaluate(async () => {
      const store = window.__VALLEY_GAME__!;
      store.getState().hirePromoter('p30', 'salary');
      store.getState().openBoard('west');
      store.getState().buyBoardAd('p30');
      await store.getState().saveNow();
      const state = store.getState();
      return {
        cash: state.player.cash as number,
        promoter: state.plots.p30.business.promoter as string | null,
        next: state.boards.west.next,
      };
    });
    expect(saved).toMatchObject({
      cash: 1900,
      promoter: 'salary',
      next: { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.2 },
    });

    await page.reload();
    const continueButton = page.getByRole('button', { name: /Продолжить/ });
    await expect(continueButton).toBeVisible();
    await continueButton.click();
    await expect(page.locator('.hud')).toBeVisible();
    await waitForScene(page);

    const restored = await page.evaluate(() => {
      const state = window.__VALLEY_GAME__!.getState();
      return {
        cash: state.player.cash as number,
        promoter: state.plots.p30.business.promoter as string | null,
        next: state.boards.west.next,
      };
    });
    expect(restored).toEqual(saved);
    await expect
      .poll(() => page.evaluate(() => window.__VALLEY_SCENE__!.getLifeStats().promoters.total))
      .toBe(1);
    await expect
      .poll(() => page.evaluate(() => window.__VALLEY_SCENE__!.getLifeStats().promoters.visible))
      .toBe(1);
  });

  test('Гоша: подсказка, диалог, тема про оплату и возврат к вопросам', async ({ page }) => {
    await resetStorage(page);
    await startNewGame(page, 'Гоша');
    await waitForScene(page);

    const anchor = STORY_NPC_ANCHORS.promoter_chief;
    await page.evaluate(
      ({ x, z }) => window.__VALLEY_SCENE__!.teleport(x + 0.4, z + 0.2, 0),
      { x: anchor.x, z: anchor.z },
    );
    await expect(page.locator('.interaction-hint')).toContainText('Гоша · о промоутерах');
    await page.keyboard.press('KeyE');

    const dialogue = page.locator('.dialogue-panel');
    await expect(dialogue).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Гоша' })).toBeVisible();
    await expect(dialogue.locator('.dialogue-text')).toContainText('старший промоутер');
    const mainChoices = dialogue.locator('.dialogue-choice');
    await expect(mainChoices).toHaveCount(5);
    await expect(dialogue).toContainText('Кто такие промоутеры?');
    await expect(dialogue).toContainText('Как нанять и сколько платить?');
    await expect(dialogue).toContainText('А сам я могу приглашать?');
    await expect(dialogue).toContainText('Что ещё помогает?');
    await expect(dialogue).toContainText('Спасибо');

    await dialogue.getByRole('button', { name: /Как нанять и сколько платить/ }).click();
    await expect(dialogue.locator('.dialogue-text')).toContainText('$150');
    await dialogue.getByRole('button', { name: /Далее/ }).click();
    await expect(dialogue.locator('.dialogue-text')).toContainText('12%');

    await dialogue.getByRole('button', { name: 'Назад к вопросам' }).click();
    await expect(dialogue.locator('.dialogue-choice')).toHaveCount(5);
    await expect(dialogue).toContainText('Кто такие промоутеры?');

    await dialogue.getByRole('button', { name: 'Спасибо' }).click();
    await expect(page.locator('.overlay-panel')).toHaveCount(0);
    expect(await page.evaluate(() => window.__VALLEY_GAME__!.getState().overlay)).toBeNull();
  });

  test('оживлённость места в стройке и прогноз клиентов в панели бизнеса', async ({ page }) => {
    await resetStorage(page);
    await startNewGame(page, 'Оживлённость');

    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      const state = store.getState();
      store.setState({
        plots: {
          ...state.plots,
          p30: { ...state.plots.p30, ownerId: state.player.id, business: null },
        },
      });
      store.getState().inspectPlot('p30');
    });
    const build = page.locator('.build-panel');
    await expect(build).toBeVisible();
    await expect(build).toContainText('Оживлённое место (площадь)');
    await expect(build).toContainText(
      '10 проходов мимо в месяц · шанс зайти 25% · в среднем ~2,5 визита',
    );

    await page.keyboard.press('Escape');
    await expect(page.locator('.overlay-panel')).toHaveCount(0);

    await seedBusiness(page);
    await page.evaluate(() => {
      window.__VALLEY_GAME__!.getState().inspectPlot('p30');
    });
    await expect(page.getByRole('dialog', { name: /Кофейня · участок №31/ })).toBeVisible();
    const forecast = page.locator('.biz-forecast');
    await expect(forecast).toContainText('Прогноз на конец месяца');
    await expect(forecast).toContainText('Клиенты');
    await expect(forecast).toContainText('Средний чек');
    await expect(forecast).toContainText('Расходы');
    await expect(forecast).toContainText('Содержание и налоги');
    await expect(page.locator('.biz-facts')).toContainText('Оживлённое место (площадь)');
    await expect(page.locator('.biz-facts')).toContainText('10 проходов мимо в месяц');
  });
});
