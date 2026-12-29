import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = path.resolve(import.meta.dirname, '..');
const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const OUT_DIR = path.join(ROOT, 'store', 'screenshots');

async function serverReady() {
  try {
    const response = await fetch(BASE_URL);
    return response.ok;
  } catch {
    return false;
  }
}

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (await serverReady()) return true;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

async function clearToasts(page) {
  await page.evaluate(() => {
    window.__VALLEY_GAME__.setState({ toasts: [] });
  });
}

async function settleFrames(page, frames = 36) {
  // В headless-режиме requestAnimationFrame может засыпать между действиями;
  // явно прокручиваем кадры, чтобы камера и частицы догнали новое состояние.
  await page.evaluate(
    (count) =>
      new Promise((resolve) => {
        let left = count;
        const tick = () => {
          left -= 1;
          if (left <= 0) resolve(true);
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    frames,
  );
}

async function shot(page, name) {
  await settleFrames(page);
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(OUT_DIR, `${name}.png`) });
  console.log(`  ✓ ${name}.png`);
}

let server = null;

try {
  await mkdir(OUT_DIR, { recursive: true });

  if (!(await serverReady())) {
    console.log('Запускаю dev-сервер…');
    const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
    server = spawn(
      process.execPath,
      [viteBin, '--host', '127.0.0.1', '--port', '5173'],
      { cwd: ROOT, stdio: 'ignore' },
    );
    if (!(await waitForServer())) {
      throw new Error(`Dev-сервер не поднялся на ${BASE_URL}`);
    }
  }

  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  });

  await page.goto(BASE_URL);
  await page.evaluate(async () => {
    localStorage.clear();
    await new Promise((resolve) => {
      const request = indexedDB.deleteDatabase('valley-of-tycoons');
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
      request.onblocked = () => resolve();
    });
  });
  await page.reload();
  await page.waitForSelector('.menu-screen');

  await page.getByRole('button', { name: 'Новая игра' }).click();
  await page.getByLabel('Имя персонажа').fill('Иван');
  await page.getByRole('button', { name: 'Приехать в деревню' }).click();
  await page.waitForSelector('.hud');
  await page.waitForFunction(
    () => (window.__VALLEY_SCENE__?.getStats().assetsLoaded ?? 0) > 0,
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(1200);

  // Богатая долина: пять бизнесов разных типов и один купленный пустой участок.
  await page.evaluate(() => {
    const store = window.__VALLEY_GAME__;
    const state = store.getState();
    const business = (type, income, condition = 96) => ({
      type,
      level: 1,
      condition,
      employee: type !== 'bar',
      priceLevel: 'normal',
      open: true,
      constructionEndsCycle: null,
      revenueLastCycle: income,
      expensesLastCycle: 60,
      pendingRevenue: 0,
      priceChangedCycle: null,
      shiftBonus: false,
    });
    const plots = { ...state.plots };
    const own = (plotId, built) => {
      plots[plotId] = {
        ...plots[plotId],
        ownerId: state.player.id,
        business: built,
      };
    };
    own('p0', business('bakery', 520));
    own('p2', business('bar', 780));
    own('p4', null);
    own('p5', business('hotel', 1150, 92));
    store.setState({
      player: {
        ...state.player,
        cash: 7450,
        ap: 2,
        questStage: 5,
        tutorialStep: 7,
        health: 100,
        hunger: 92,
        energy: 88,
      },
      plots,
      villageScore: 34,
      toasts: [],
    });
  });

  // 01. Пекарня и бар на западной стороне площади, день.
  await page.evaluate(() => {
    window.__VALLEY_SCENE__.teleport(-15, -68, -1.84);
  });
  await page.waitForTimeout(1400);
  await clearToasts(page);
  await shot(page, '01-bakery-bar');

  // 02. Панель строительства на свободном участке.
  await page.evaluate(() => {
    window.__VALLEY_SCENE__.teleport(-29, -46, -0.9);
  });
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    window.__VALLEY_GAME__.getState().inspectPlot('p4');
  });
  await page.waitForSelector('.build-grid');
  await clearToasts(page);
  // Чуть уменьшаем масштаб панели и снимаем ограничение высоты,
  // чтобы все пять карточек бизнеса поместились на кадре без прокрутки.
  await page.addStyleTag({
    content: '.overlay-panel:has(.build-grid) { zoom: 0.9; max-height: 100vh; }',
  });
  await page.waitForTimeout(300);
  await shot(page, '02-construction');

  // 03. Карта деревни с владениями.
  await page.evaluate(() => {
    const store = window.__VALLEY_GAME__;
    store.getState().closeOverlay();
    store.getState().openOverlay('map');
  });
  await page.waitForSelector('.map-layout');
  await clearToasts(page);
  await shot(page, '03-map');

  // 04. Ночная площадь: фонари, окна и факел в руках героя.
  await page.evaluate(() => {
    const store = window.__VALLEY_GAME__;
    store.getState().closeOverlay();
    store.setState({ cycleTime: 360, toasts: [] });
    window.__VALLEY_SCENE__.teleport(0, -55, Math.PI);
  });
  await page.waitForFunction(() => window.__VALLEY_SCENE__?.isNight() === true);
  await page.waitForTimeout(1600);
  await clearToasts(page);
  await shot(page, '04-night');

  await browser.close();
  console.log(`Готово. Скриншоты: ${OUT_DIR}`);
} finally {
  if (server) {
    server.kill();
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}
