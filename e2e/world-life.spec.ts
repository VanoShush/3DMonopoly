import { expect, test, type Page } from '@playwright/test';
import { AMBIENT_NPCS } from '../src/data/ambientNpcs';
import { chunkCenter, chunkCoordOf } from '../src/game/world/placement';

interface SceneStats {
  drawCalls: number;
  triangles: number;
  chunks: { total: number; built: number; near: number; far: number; culled: number };
  assetsLoaded: number;
  fallback: boolean;
  ambient: {
    residents: number;
    animals: number;
    birds: number;
    butterflies: number;
    fireflies: number;
    leaves: number;
    smoke: number;
    npcs: number;
  };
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
      getStats: () => SceneStats;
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

async function startNewGame(page: Page, name = 'Тестер') {
  await page.getByRole('button', { name: 'Новая игра' }).click();
  const dialog = page.getByRole('dialog', { name: 'Новая игра' });
  await expect(dialog).toBeVisible();
  await page.getByLabel('Имя персонажа').fill(name);
  await page.getByRole('button', { name: 'Приехать в деревню' }).click();
  await expect(page.locator('.hud')).toBeVisible();
  await expect(page.locator('.game-canvas-element')).toBeVisible();
  await page.waitForFunction(
    () => (window.__VALLEY_SCENE__?.getStats().assetsLoaded ?? 0) > 0,
    undefined,
    { timeout: 20_000 },
  );
}

async function readStats(page: Page): Promise<SceneStats> {
  return page.evaluate(() => window.__VALLEY_SCENE__!.getStats());
}

function countChunksWithin(x: number, z: number, radius: number): number {
  let count = 0;
  for (let index = 0; index < 49; index += 1) {
    const coord = chunkCoordOf(index);
    const center = chunkCenter(coord.cx, coord.cz);
    if (Math.hypot(center.x - x, center.z - z) <= radius) count += 1;
  }
  return count;
}

test.describe('Жизнь мира 0.7.0', () => {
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

  test('мир загружается с ассетами и укладывается в бюджеты Medium', async ({ page }) => {
    await resetStorage(page);
    await startNewGame(page);

    const stats = await readStats(page);
    expect(stats.assetsLoaded).toBe(111);
    expect(stats.fallback).toBe(false);
    expect(stats.chunks.total).toBe(49);
    expect(stats.chunks.built).toBeGreaterThan(0);
    expect(stats.chunks.near + stats.chunks.far + stats.chunks.culled).toBe(49);
    expect(stats.ambient.npcs).toBe(6);
    expect(stats.ambient.residents).toBe(27);
    expect(stats.ambient.animals).toBeGreaterThanOrEqual(12);
    expect(stats.ambient.birds).toBeGreaterThanOrEqual(8);
    expect(stats.ambient.butterflies).toBeGreaterThanOrEqual(10);
    expect(stats.ambient.fireflies).toBeGreaterThanOrEqual(20);
    expect(stats.ambient.leaves).toBeGreaterThanOrEqual(8);
    expect(stats.ambient.smoke).toBeGreaterThanOrEqual(5);

    await page.evaluate(() => window.__VALLEY_SCENE__!.teleport(0, -55, Math.PI));
    await page.waitForTimeout(900);
    const budget = await page.evaluate(async () => {
      const scene = window.__VALLEY_SCENE__!;
      let maxDrawCalls = 0;
      let maxTriangles = 0;
      const started = performance.now();
      await new Promise<void>((resolve) => {
        const tick = () => {
          const current = scene.getStats();
          maxDrawCalls = Math.max(maxDrawCalls, current.drawCalls);
          maxTriangles = Math.max(maxTriangles, current.triangles);
          if (performance.now() - started >= 1500) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      return { maxDrawCalls, maxTriangles };
    });
    expect(budget.maxDrawCalls).toBeGreaterThan(0);
    expect(budget.maxTriangles).toBeGreaterThan(0);
    expect(budget.maxDrawCalls).toBeLessThanOrEqual(360);
    expect(budget.maxTriangles).toBeLessThanOrEqual(500_000);
  });

  test('именной NPC: реплики по E, Esc и движение; прогресс и сейв не меняются', async ({ page }) => {
    await resetStorage(page);
    await startNewGame(page);
    const klava = AMBIENT_NPCS.find((npc) => npc.id === 'klava')!;

    await page.evaluate(
      ({ x, z }) => window.__VALLEY_SCENE__!.teleport(x + 0.5, z + 0.2, 0),
      { x: klava.x, z: klava.z },
    );
    await expect(page.locator('.interaction-hint')).toContainText('Клава · поговорить');

    const before = await page.evaluate(() => {
      const state = window.__VALLEY_GAME__!.getState();
      return {
        cash: state.player.cash,
        ap: state.player.ap,
        questStage: state.player.questStage,
        tutorialStep: state.player.tutorialStep,
        cycle: state.cycle,
      };
    });

    await page.keyboard.press('KeyE');
    const speech = page.locator('.ambient-speech');
    await expect(speech).toBeVisible();
    await expect(speech.locator('.ambient-speech__name')).toHaveText('Клава');
    await expect(speech.locator('.ambient-speech__text')).toHaveText(klava.lines[0]);
    expect(await page.evaluate(() => window.__VALLEY_GAME__!.getState().overlay)).toBeNull();
    await expect(page.locator('.overlay-panel')).toHaveCount(0);

    await page.keyboard.press('KeyE');
    await expect(speech.locator('.ambient-speech__text')).toHaveText(klava.lines[1]);
    await page.keyboard.press('KeyE');
    await expect(speech.locator('.ambient-speech__text')).toHaveText(klava.lines[2]);
    await page.keyboard.press('KeyE');
    await expect(speech.locator('.ambient-speech__text')).toHaveText(klava.lines[0]);

    await page.keyboard.press('Escape');
    await expect(speech).toHaveCount(0);
    expect(
      await page.evaluate(() => {
        const state = window.__VALLEY_GAME__!.getState();
        return { overlay: state.overlay, screen: state.screen, ambientSpeech: state.ambientSpeech };
      }),
    ).toEqual({ overlay: null, screen: 'game', ambientSpeech: null });

    await page.keyboard.press('KeyE');
    await expect(speech).toBeVisible();
    await expect(speech.locator('.ambient-speech__text')).toHaveText(klava.lines[0]);

    await page.keyboard.down('KeyW');
    await page.waitForTimeout(400);
    await page.keyboard.up('KeyW');
    await expect(speech).toHaveCount(0);

    await page.evaluate(
      ({ x, z }) => window.__VALLEY_SCENE__!.teleport(x + 0.5, z + 0.2, 0),
      { x: klava.x, z: klava.z },
    );
    await expect(page.locator('.interaction-hint')).toContainText('Клава · поговорить');
    await page.keyboard.press('KeyE');
    await expect(speech).toBeVisible();

    await page.keyboard.press('KeyJ');
    await expect(page.locator('.overlay-panel')).toBeVisible();
    await expect(speech).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.locator('.overlay-panel')).toHaveCount(0);

    const after = await page.evaluate(() => {
      const state = window.__VALLEY_GAME__!.getState();
      return {
        cash: state.player.cash,
        ap: state.player.ap,
        questStage: state.player.questStage,
        tutorialStep: state.player.tutorialStep,
        cycle: state.cycle,
      };
    });
    expect(after).toEqual(before);

    await page.evaluate(
      ({ x, z }) => window.__VALLEY_SCENE__!.teleport(x + 0.5, z + 0.2, 0),
      { x: klava.x, z: klava.z },
    );
    await expect(page.locator('.interaction-hint')).toContainText('Клава · поговорить');
    await page.keyboard.press('KeyE');
    await expect(speech).toBeVisible();
    await page.evaluate(() => window.__VALLEY_GAME__!.getState().saveNow());
    const saved = await page.evaluate(() => {
      const raw = localStorage.getItem('valley-of-tycoons-save-v1');
      return raw ? JSON.parse(raw) : null;
    });
    expect(saved).not.toBeNull();
    expect(saved.snapshot).not.toHaveProperty('ambientSpeech');
    expect(JSON.stringify(saved.snapshot)).not.toContain(klava.lines[0]);
    expect(saved.snapshot.player.cash).toBe(before.cash);
    expect(saved.snapshot.player.questStage).toBe(before.questStage);
  });

  test('стриминг и LOD: телепорт между удалёнными точками меняет распределение чанков', async ({ page }) => {
    await resetStorage(page);
    await startNewGame(page);

    // Пока читаем статистику, стример уже успевает догрузить ближние чанки,
    // поэтому проверяем нижнюю границу prefetch и точный near у точки спавна.
    const spawn = await readStats(page);
    expect(spawn.chunks.built).toBeGreaterThanOrEqual(countChunksWithin(0, -46, 55));
    expect(spawn.chunks.near).toBe(countChunksWithin(0, -46, 48));
    expect(spawn.chunks.near + spawn.chunks.far + spawn.chunks.culled).toBe(49);

    await page.evaluate(() => window.__VALLEY_SCENE__!.teleport(96, 92, 0));
    await page.waitForTimeout(2000);
    const east = await readStats(page);
    expect(east.chunks.built).toBeGreaterThan(spawn.chunks.built);
    expect(east.chunks.near).toBeGreaterThan(0);
    expect(east.chunks.near).toBeLessThanOrEqual(8);
    expect(east.chunks.culled).toBeGreaterThan(10);
    expect(east.chunks.near + east.chunks.far + east.chunks.culled).toBe(49);
    expect(east.chunks.built).toBeGreaterThanOrEqual(east.chunks.near + east.chunks.far);

    await page.evaluate(() => window.__VALLEY_SCENE__!.teleport(-100, -118, Math.PI));
    await page.waitForTimeout(2000);
    const west = await readStats(page);
    expect(west.chunks.built).toBeGreaterThanOrEqual(east.chunks.built);
    expect(west.chunks.near).toBeGreaterThan(0);
    expect(west.chunks.near).toBeLessThanOrEqual(8);
    expect(west.chunks.culled).toBeGreaterThan(10);
    expect(west.chunks.near + west.chunks.far + west.chunks.culled).toBe(49);
    expect(west.chunks.built).toBeGreaterThanOrEqual(west.chunks.near + west.chunks.far);
  });
});
