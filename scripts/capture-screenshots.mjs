import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = path.resolve(import.meta.dirname, '..');
const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const OUT_DIR = path.join(ROOT, 'docs', 'screenshots');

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

async function gameState(page) {
  return page.evaluate(() => window.__VALLEY_GAME__.getState());
}

async function clearToasts(page) {
  await page.evaluate(() => window.__VALLEY_GAME__.setState({ toasts: [] }));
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
    viewport: { width: 1440, height: 900 },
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
  await page.waitForFunction(
    () => window.__VALLEY_MENU__?.ready === true,
    undefined,
    { timeout: 45_000 },
  );
  await page.evaluate(() => window.__VALLEY_MENU__.seek(1.2));
  await page.waitForTimeout(500);
  await shot(page, '01-main-menu');
  await page.evaluate(() => window.__VALLEY_MENU__.seek(42));
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT_DIR, '19-menu-sunset.png') });
  console.log('  ✓ 19-menu-sunset.png');
  await page.evaluate(() => window.__VALLEY_MENU__.seek(57));
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT_DIR, '20-menu-night.png') });
  console.log('  ✓ 20-menu-night.png');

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
  await shot(page, '02-village-hud');

  await page.evaluate(() => {
    window.__VALLEY_GAME__.getState().closeOverlay();
    window.__VALLEY_GAME__.getState().setNearby({ kind: 'nikita' });
    window.__VALLEY_GAME__.getState().interact();
    let guard = 0;
    while (guard < 20) {
      const state = window.__VALLEY_GAME__.getState();
      if (
        !state.dialogue ||
        state.dialogue.lineIndex >= state.dialogue.lines.length - 1
      ) {
        break;
      }
      state.advanceDialogue();
      guard += 1;
    }
  });
  await page.waitForSelector('.dialogue-panel');
  await clearToasts(page);
  await shot(page, '03-nikita-dialogue');

  await page.evaluate(() => {
    window.__VALLEY_GAME__.getState().chooseDialogue('quest1');
    window.__VALLEY_GAME__.getState().closeOverlay();
    window.__VALLEY_GAME__.getState().setNearby({ kind: 'workshop' });
    window.__VALLEY_GAME__.getState().interact();
    let guard = 0;
    while (guard < 20) {
      const state = window.__VALLEY_GAME__.getState();
      if (
        !state.dialogue ||
        state.dialogue.lineIndex >= state.dialogue.lines.length - 1
      ) {
        break;
      }
      state.advanceDialogue();
      guard += 1;
    }
  });
  await page.waitForSelector('.dialogue-panel');
  await clearToasts(page);
  await shot(page, '04-workshop-choice');

  await page.evaluate(() => {
    window.__VALLEY_GAME__.getState().chooseDialogue('workshop-restore');
    window.__VALLEY_GAME__.getState().closeOverlay();
    window.__VALLEY_GAME__.getState().inspectPlot('p0');
  });
  await page.waitForSelector('.buy-layout');
  await clearToasts(page);
  await shot(page, '05-plot-purchase');

  await page.getByRole('button', { name: 'Купить участок · 1 ОД' }).click();
  await page.getByRole('button', { name: 'Подтвердить покупку' }).click();
  await page.waitForSelector('.build-grid');
  await clearToasts(page);
  await shot(page, '06-build-options');

  // 1.1: бесплатную лицензию за «Первую сделку» выдаёт Марина на площади.
  await page.evaluate(() => {
    window.__VALLEY_GAME__.getState().closeOverlay();
    window.__VALLEY_GAME__.getState().setNearby({ kind: 'marina' });
    window.__VALLEY_GAME__.getState().interact();
    let guard = 0;
    while (guard < 20) {
      const current = window.__VALLEY_GAME__.getState();
      if (
        !current.dialogue ||
        current.dialogue.lineIndex >= current.dialogue.lines.length - 1
      ) {
        break;
      }
      current.advanceDialogue();
      guard += 1;
    }
  });
  await page
    .getByRole('button', { name: 'Получить бесплатную лицензию' })
    .click();
  await page.evaluate(() => {
    window.__VALLEY_GAME__.getState().closeOverlay();
    window.__VALLEY_GAME__.getState().inspectPlot('p0');
  });
  await page.waitForSelector('.build-grid');

  await page.getByRole('button', { name: 'Строить · $2 000' }).click();
  await page.waitForTimeout(400);

  await page.evaluate(() => {
    window.__VALLEY_GAME__.getState().finishMonth(true, 100);
  });
  await page.waitForSelector('.summary-panel');
  await clearToasts(page);
  await shot(page, '07-month-summary');

  await page.getByRole('button', { name: 'Продолжить' }).click();
  await page.waitForSelector('.hud');
  await page.waitForFunction(
    () => (window.__VALLEY_SCENE__?.getStats().assetsLoaded ?? 0) > 0,
    undefined,
    { timeout: 30_000 },
  );
  await page.evaluate(() => {
    window.__VALLEY_GAME__.getState().inspectPlot('p0');
  });
  await page.waitForSelector('.business-panel');
  await clearToasts(page);
  await shot(page, '08-business-panel');

  await page.evaluate(() => {
    const state = window.__VALLEY_GAME__.getState();
    state.closeOverlay();
    state.openOverlay('map');
  });
  await page.waitForSelector('.map-layout');
  await clearToasts(page);
  await shot(page, '09-map');

  await page.evaluate(() => {
    const state = window.__VALLEY_GAME__.getState();
    state.closeOverlay();
    state.openOverlay('journal');
  });
  await page.waitForSelector('.journal-list');
  await clearToasts(page);
  await shot(page, '10-journal');

  await page.evaluate(() => {
    const state = window.__VALLEY_GAME__.getState();
    state.closeOverlay();
    state.openOverlay('leaders');
  });
  await page.waitForSelector('.leader-row');
  await clearToasts(page);
  await shot(page, '11-leaderboard');

  // Чистые кадры визуала: без HUD и подсказок взаимодействия.
  await page.evaluate(() => {
    const state = window.__VALLEY_GAME__.getState();
    state.closeOverlay();
    document.querySelector('.hud')?.style.setProperty('display', 'none');
    document
      .querySelector('.interaction-hint')
      ?.style.setProperty('display', 'none');
    window.__VALLEY_GAME__.setState({ cycleTime: 80, toasts: [] });
    window.__VALLEY_SCENE__.teleport(0, -55, Math.PI);
  });
  await page.waitForTimeout(1200);
  await shot(page, '13-cartoon-square');

  await page.evaluate(() => {
    window.__VALLEY_SCENE__.teleport(32, -16, (5 * Math.PI) / 4);
  });
  await page.waitForTimeout(1000);
  await shot(page, '14-cartoon-street');

  await page.evaluate(() => {
    window.__VALLEY_GAME__.setState({ cycleTime: 360 });
    window.__VALLEY_SCENE__.teleport(0, -55, Math.PI);
  });
  await page.waitForTimeout(1800);
  await shot(page, '15-cartoon-night');

  await page.evaluate(() => {
    window.__VALLEY_GAME__.setState({ cycleTime: 80 });
    window.__VALLEY_SCENE__.teleport(0, -52, 0);
  });
  await page.waitForTimeout(1200);
  await page.mouse.move(900, 450);
  await page.mouse.down();
  await page.mouse.move(200, 460, { steps: 20 });
  await page.mouse.up();
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, -2200);
  await page.waitForTimeout(900);
  await shot(page, '16-cartoon-character');

  // 17. Именной NPC на площади: облачко реплики и живой мир.
  await page.evaluate(() => {
    window.__VALLEY_GAME__.setState({ cycleTime: 80, toasts: [] });
    window.__VALLEY_SCENE__.teleport(-11.2, -74.2, Math.PI);
  });
  await page.waitForTimeout(900);
  await page.keyboard.press('KeyE');
  await page.waitForSelector('.ambient-speech');
  await page.waitForTimeout(350);
  await shot(page, '17-ambient-npc');

  await page.evaluate(() => {
    document.querySelector('.hud')?.style.removeProperty('display');
    document
      .querySelector('.interaction-hint')
      ?.style.removeProperty('display');
    window.__VALLEY_GAME__.getState().dismissAmbientSpeech();
  });

  // 21–22. Сценки еды и ночёвки (1.0).
  await page.evaluate(() => {
    const store = window.__VALLEY_GAME__;
    store.getState().closeOverlay();
    store.getState().updateSettings({ cutscenes: true });
    const cur = store.getState();
    store.setState({
      player: { ...cur.player, hunger: 40, cash: 900, energy: 40 },
    });
    store.getState().openOverlay('cafe');
  });
  await page.getByRole('button', { name: /Обед/ }).click();
  await page.waitForFunction(
    () => {
      const cut = window.__VALLEY_SCENE__?.getCutscene();
      return cut?.kind === 'eat' && cut.phase === 'scene' && cut.elapsed >= 2.4;
    },
    undefined,
    { timeout: 30_000 },
  );
  await clearToasts(page);
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(OUT_DIR, '21-cutscene-eat.png') });
  console.log('  ✓ 21-cutscene-eat.png');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);

  await page.evaluate(() => {
    const store = window.__VALLEY_GAME__;
    const cur = store.getState();
    store.setState({
      player: { ...cur.player, hunger: 100, cash: 900, energy: 40 },
    });
    store.getState().openOverlay('hotel');
  });
  await page.getByRole('button', { name: /Снять комнату и лечь спать/ }).click();
  // Ждём середину сценки по часам режиссёра (elapsed/phase), а не по
  // настенным таймерам: в headless первый кадр компилирует шейдеры, но
  // затемнение оверлея синхронизировано с режиссёром, поэтому к этому
  // моменту phase === 'scene' и чёрный слой уже скрыт.
  await page.waitForFunction(
    () => {
      const cut = window.__VALLEY_SCENE__?.getCutscene();
      return cut?.kind === 'sleep' && cut.phase === 'scene' && cut.elapsed >= 3;
    },
    undefined,
    { timeout: 30_000 },
  );
  await clearToasts(page);
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(OUT_DIR, '22-cutscene-sleep.png') });
  console.log('  ✓ 22-cutscene-sleep.png');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);

  // 23. Финал партии (1.1): сводка последнего месяца → экран «Партия завершена».
  await page.evaluate(() => {
    const store = window.__VALLEY_GAME__;
    const current = store.getState();
    store.setState({
      cycle: current.maxCycles,
      cycleTime: 0,
      overlay: null,
      summary: null,
    });
    store.getState().finishMonth(true, 100);
  });
  await page.getByRole('button', { name: 'К итогам партии' }).click();
  await page.waitForSelector('.finale-panel');
  await clearToasts(page);
  await shot(page, '23-finale');
  await page.evaluate(() => {
    window.__VALLEY_GAME__.getState().extendParty('endless');
  });
  await page.waitForTimeout(400);

  await page.evaluate(() => {
    const state = window.__VALLEY_GAME__.getState();
    state.closeOverlay();
    state.triggerDeath();
  });
  await page.waitForSelector('.death-screen');
  await clearToasts(page);
  await shot(page, '12-death');

  const state = await gameState(page);
  console.log(
    `Готово. Снимков: 23 · цикл ${state.cycle} · наличные $${state.player.cash}`,
  );
  await browser.close();
} finally {
  if (server) {
    server.kill();
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}
