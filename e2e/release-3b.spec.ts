import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    __VALLEY_GAME__?: {
      getState: () => any;
      setState: (partial: any) => void;
    };
    __VALLEY_PLATFORM__?: {
      getCalls: () => { method: string; at: number; args?: unknown }[];
      clearCalls: () => void;
      simulatePause: () => void;
      simulateResume: () => void;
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

async function startNewGame(page: Page, name = 'Тестер 3B') {
  await page.getByRole('button', { name: 'Новая игра' }).click();
  const dialog = page.getByRole('dialog', { name: 'Новая игра' });
  await expect(dialog).toBeVisible();
  await page.getByLabel('Имя персонажа').fill(name);
  await page.getByRole('button', { name: 'Приехать в деревню' }).click();
  await expect(page.locator('.hud')).toBeVisible();
  await expect(page.locator('.game-canvas-element')).toBeVisible();
}

async function readPlatformCalls(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    (window.__VALLEY_PLATFORM__?.getCalls() ?? []).map((call) => call.method),
  );
}

test.describe('Релизный пакет 3B — обучение, реклама, настройки и платформа', () => {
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

  test('обучение: карточка, «Понятно», отключение и возврат в настройках', async ({
    page,
  }) => {
    await resetStorage(page);
    await startNewGame(page, 'Ученик');

    const card = page.locator('.tutorial-card');
    await expect(card).toBeVisible();
    await expect(card.getByRole('heading')).toHaveText('Осмотритесь');
    await expect(card).toContainText('шаг 1 из 7');

    await card.getByRole('button', { name: 'Понятно' }).click();
    await expect(card.getByRole('heading')).toHaveText('Найдите Никиту');
    await expect(card).toContainText('шаг 2 из 7');

    await card.getByRole('button', { name: 'Отключить подсказки' }).click();
    await expect(card).toHaveCount(0);

    const disabledSettings = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('valley-of-tycoons-settings') ?? '{}'),
    );
    expect(disabledSettings.tutorialEnabled).toBe(false);

    await page.getByRole('button', { name: /Пауза/ }).click();
    await expect(page.locator('.pause-actions')).toBeVisible();
    await page.getByRole('button', { name: 'Настройки' }).click();

    const dialog = page.getByRole('dialog', { name: 'Настройки' });
    await expect(dialog).toBeVisible();
    const toggle = dialog
      .locator('.setting-row', { hasText: 'Обучающие подсказки' })
      .locator('input[type="checkbox"]');
    await expect(toggle).not.toBeChecked();
    await toggle.check();
    await expect(toggle).toBeChecked();

    await dialog.getByRole('button', { name: 'Готово' }).click();
    await expect(page.locator('.pause-actions')).toBeVisible();
    await page.getByRole('button', { name: /Продолжить игру/ }).click();
    await expect(page.locator('.overlay-panel')).toHaveCount(0);

    await expect(card).toBeVisible();
    await expect(card.getByRole('heading')).toHaveText('Найдите Никиту');

    const enabledSettings = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('valley-of-tycoons-settings') ?? '{}'),
    );
    expect(enabledSettings.tutorialEnabled).toBe(true);
  });

  test('обучение: ходьба автоматически переводит первый шаг', async ({ page }) => {
    await resetStorage(page);
    await startNewGame(page, 'Ходок');

    const card = page.locator('.tutorial-card');
    await expect(card.getByRole('heading')).toHaveText('Осмотритесь');

    await page.keyboard.down('KeyW');
    await expect(card.getByRole('heading')).toHaveText('Найдите Никиту', {
      timeout: 8000,
    });
    await page.keyboard.up('KeyW');

    const step = await page.evaluate(
      () => window.__VALLEY_GAME__!.getState().player.tutorialStep as number,
    );
    expect(step).toBeGreaterThanOrEqual(1);
  });

  test('старый сейв без обучения загружается без подсказок и с миграцией настроек', async ({
    page,
  }) => {
    await resetStorage(page);
    await startNewGame(page, 'Ветеран');

    await page.evaluate(async () => {
      await window.__VALLEY_GAME__!.getState().saveNow();
      // Возвращаемся в меню, чтобы beforeunload при перезагрузке не перезаписал сейв.
      window.__VALLEY_GAME__!.setState({ screen: 'menu', overlay: null });
      const raw = localStorage.getItem('valley-of-tycoons-save-v1');
      if (!raw) throw new Error('Сохранение не найдено');
      const record = JSON.parse(raw);
      delete record.snapshot.player.tutorialStep;
      delete record.snapshot.player.rewardedAdCycle;
      delete record.snapshot.settings.musicVolume;
      delete record.snapshot.settings.tutorialEnabled;
      localStorage.removeItem('valley-of-tycoons-settings');
      localStorage.setItem('valley-of-tycoons-save-v1', JSON.stringify(record));
      await new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('valley-of-tycoons');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('saves', 'readwrite');
          tx.objectStore('saves').put(record);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      });
    });

    await page.reload();
    const continueButton = page.getByRole('button', { name: /Продолжить/ });
    await expect(continueButton).toBeVisible();
    await continueButton.click();

    await expect(page.locator('.hud')).toBeVisible();
    await expect(page.locator('.tutorial-card')).toHaveCount(0);

    const migrated = await page.evaluate(() => {
      const state = window.__VALLEY_GAME__!.getState();
      return {
        tutorialStep: state.player.tutorialStep as number,
        rewardedAdCycle: state.player.rewardedAdCycle as number | null,
        settings: state.settings as {
          volume: number;
          musicVolume: number;
          tutorialEnabled: boolean;
        },
      };
    });
    expect(migrated.tutorialStep).toBe(7);
    expect(migrated.rewardedAdCycle).toBeNull();
    expect(migrated.settings.volume).toBe(0.45);
    expect(migrated.settings.musicVolume).toBe(0.4);
    expect(migrated.settings.tutorialEnabled).toBe(true);
  });

  test('rewarded-реклама в паузе даёт +1 ОД раз в игровой месяц', async ({ page }) => {
    await resetStorage(page);
    await startNewGame(page, 'Реклама');

    await page.getByRole('button', { name: /Пауза/ }).click();
    await expect(page.locator('.pause-actions')).toBeVisible();

    const adButton = page.locator('.pause-actions .button--ad');
    await expect(adButton).toHaveText('Смотреть рекламу: +1 ОД');
    await expect(adButton).toBeEnabled();

    const apBefore = await page.evaluate(
      () => window.__VALLEY_GAME__!.getState().player.ap as number,
    );
    expect(apBefore).toBe(2);

    await adButton.click();
    await expect(adButton).toHaveText('Награда за рекламу уже получена');
    await expect(adButton).toBeDisabled();

    const afterAd = await page.evaluate(() => {
      const state = window.__VALLEY_GAME__!.getState();
      return {
        ap: state.player.ap as number,
        rewardedAdCycle: state.player.rewardedAdCycle as number | null,
      };
    });
    expect(afterAd.ap).toBe(3);
    expect(afterAd.rewardedAdCycle).toBe(1);
    expect(await readPlatformCalls(page)).toContain('showRewardedVideo');

    await page.getByRole('button', { name: 'Вернуться в деревню' }).click();
    await expect(page.locator('.overlay-panel')).toHaveCount(0);

    await page.evaluate(() => {
      window.__VALLEY_GAME__!.getState().finishMonth(true, 100);
    });
    const summary = page.getByRole('dialog', { name: /Итоги месяца 1/ });
    await expect(summary).toBeVisible();
    await summary.getByRole('button', { name: 'Продолжить' }).click();
    await expect(summary).toHaveCount(0);

    const cycle = await page.evaluate(
      () => window.__VALLEY_GAME__!.getState().cycle as number,
    );
    expect(cycle).toBe(2);

    await page.getByRole('button', { name: /Пауза/ }).click();
    await expect(page.locator('.pause-actions')).toBeVisible();
    const nextAdButton = page.locator('.pause-actions .button--ad');
    await expect(nextAdButton).toHaveText('Смотреть рекламу: +1 ОД');
    await expect(nextAdButton).toBeEnabled();
  });

  test('fullscreen-реклама: нет на 1-м месяце, есть на 3-м, нет в финале', async ({
    page,
  }) => {
    await resetStorage(page);
    await startNewGame(page, 'Полноэкранный');
    await page.evaluate(() => window.__VALLEY_PLATFORM__!.clearCalls());

    await page.evaluate(() => {
      window.__VALLEY_GAME__!.getState().finishMonth(true, 100);
    });
    const firstSummary = page.getByRole('dialog', { name: /Итоги месяца 1/ });
    await expect(firstSummary).toBeVisible();
    await firstSummary.getByRole('button', { name: 'Продолжить' }).click();
    await expect(page.locator('.overlay-panel')).toHaveCount(0);

    expect(await readPlatformCalls(page)).not.toContain('showFullscreenAdv');

    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      store.setState({ cycle: 3, cycleTime: 0, overlay: null, summary: null });
      store.getState().finishMonth(true, 100);
    });
    const thirdSummary = page.getByRole('dialog', { name: /Итоги месяца 3/ });
    await expect(thirdSummary).toBeVisible();
    await thirdSummary.getByRole('button', { name: 'Продолжить' }).click();
    await expect(page.locator('.overlay-panel')).toHaveCount(0);

    await expect
      .poll(async () =>
        (await readPlatformCalls(page)).filter((method) => method === 'showFullscreenAdv')
          .length,
      )
      .toBe(1);

    const afterThird = await page.evaluate(() => {
      const state = window.__VALLEY_GAME__!.getState();
      return {
        overlay: state.overlay as string | null,
        adBusy: state.adBusy as boolean,
        cycle: state.cycle as number,
        history: JSON.parse(
          localStorage.getItem('valley-of-tycoons-ads') ?? 'null',
        ) as { lastShownCycle: number | null } | null,
      };
    });
    expect(afterThird.overlay).toBeNull();
    expect(afterThird.adBusy).toBe(false);
    expect(afterThird.cycle).toBe(4);
    expect(afterThird.history?.lastShownCycle).toBe(3);

    await page.evaluate(() => {
      window.__VALLEY_PLATFORM__!.clearCalls();
      const store = window.__VALLEY_GAME__!;
      store.setState({ cycle: 24, cycleTime: 0, overlay: null, summary: null });
      store.getState().finishMonth(true, 100);
    });
    const finalSummary = page.getByRole('dialog', { name: 'Итоги последнего месяца' });
    await expect(finalSummary).toBeVisible();
    await finalSummary.getByRole('button', { name: 'К итогам партии' }).click();
    const finale = page.getByRole('dialog', { name: 'Партия завершена' });
    await expect(finale).toBeVisible();
    await finale.getByRole('button', { name: 'Сохранить и выйти в меню' }).click();
    await expect(page.getByRole('button', { name: /Продолжить/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Продолжить/ })).toContainText('Партия завершена');

    expect(await readPlatformCalls(page)).not.toContain('showFullscreenAdv');
  });

  test('лидерборд открывается и показывает офлайн-таблицу', async ({ page }) => {
    await resetStorage(page);
    await startNewGame(page, 'Рейтинг');

    await page.getByRole('button', { name: /Лидеры/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Лидеры долины' });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('.leader-row')).toHaveCount(4);
    await expect(dialog.locator('.leader-row.is-player')).toContainText('Рейтинг');
    await expect(dialog.locator('.leader-row.is-player')).toContainText('вы');
    await expect(dialog).toContainText('Аристарх Громов');
    await expect(dialog).toContainText('Условный рейтинг');

    await dialog.locator('.overlay-footer').getByRole('button', { name: 'Закрыть' }).click();
    await expect(dialog).toHaveCount(0);
  });

  test('настройки: громкость музыки, звуков и обучение сохраняются', async ({ page }) => {
    await resetStorage(page);
    await page.getByRole('button', { name: 'Настройки' }).click();
    const dialog = page.getByRole('dialog', { name: 'Настройки' });
    await expect(dialog).toBeVisible();

    const sfxSlider = dialog
      .locator('.setting-row', { hasText: 'Громкость звуков' })
      .locator('input[type="range"]');
    const musicSlider = dialog
      .locator('.setting-row', { hasText: 'Громкость музыки' })
      .locator('input[type="range"]');
    const toggle = dialog
      .locator('.setting-row', { hasText: 'Обучающие подсказки' })
      .locator('input[type="checkbox"]');

    await expect(sfxSlider).toHaveValue('0.45');
    await expect(musicSlider).toHaveValue('0.4');
    await expect(toggle).toBeChecked();

    await sfxSlider.fill('0.6');
    await musicSlider.fill('0.75');
    await toggle.uncheck();

    const stored = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('valley-of-tycoons-settings') ?? 'null'),
    );
    expect(stored.volume).toBe(0.6);
    expect(stored.musicVolume).toBe(0.75);
    expect(stored.tutorialEnabled).toBe(false);

    await dialog.getByRole('button', { name: 'Готово' }).click();
    await expect(page.getByRole('button', { name: 'Новая игра' })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('button', { name: 'Новая игра' })).toBeVisible();
    const afterReload = await page.evaluate(() => {
      const settings = window.__VALLEY_GAME__!.getState().settings;
      return {
        volume: settings.volume as number,
        musicVolume: settings.musicVolume as number,
        tutorialEnabled: settings.tutorialEnabled as boolean,
      };
    });
    expect(afterReload.volume).toBe(0.6);
    expect(afterReload.musicVolume).toBe(0.75);
    expect(afterReload.tutorialEnabled).toBe(false);
  });

  test('платформенная пауза глушит звук, открывает паузу и управляет GameplayAPI', async ({
    page,
  }) => {
    await resetStorage(page);
    await startNewGame(page, 'Пауза');
    await expect(page.locator('.overlay-panel')).toHaveCount(0);
    await expect.poll(async () => (await readPlatformCalls(page)).includes('gameplayStart')).toBe(
      true,
    );

    await page.evaluate(() => window.__VALLEY_PLATFORM__!.simulatePause());
    await expect(page.locator('.pause-actions')).toBeVisible();

    const paused = await page.evaluate(() => {
      const state = window.__VALLEY_GAME__!.getState();
      return {
        overlay: state.overlay as string | null,
        audioMuted: state.audioMuted as boolean,
      };
    });
    expect(paused.overlay).toBe('pause');
    expect(paused.audioMuted).toBe(true);
    expect(await readPlatformCalls(page)).toContain('gameplayStop');

    await page.evaluate(() => window.__VALLEY_PLATFORM__!.simulateResume());
    const resumed = await page.evaluate(() => {
      const state = window.__VALLEY_GAME__!.getState();
      return {
        overlay: state.overlay as string | null,
        audioMuted: state.audioMuted as boolean,
      };
    });
    expect(resumed.overlay).toBe('pause');
    expect(resumed.audioMuted).toBe(false);

    await page.getByRole('button', { name: /Продолжить игру/ }).click();
    await expect(page.locator('.overlay-panel')).toHaveCount(0);

    const calls = await readPlatformCalls(page);
    expect(calls).toContain('init');
    expect(calls).toContain('ready');
    const lastStart = calls.lastIndexOf('gameplayStart');
    const lastStop = calls.lastIndexOf('gameplayStop');
    expect(lastStart).toBeGreaterThan(lastStop);
  });
});
