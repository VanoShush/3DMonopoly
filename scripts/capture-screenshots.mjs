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

  // Месяц стройки: кофейня на p0 открывается в следующем месяце.
  await page.evaluate(() => {
    window.__VALLEY_GAME__.getState().finishMonth(true, 100);
  });
  await page.waitForSelector('.summary-panel');
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await page.waitForSelector('.hud');
  await page.waitForFunction(
    () => (window.__VALLEY_SCENE__?.getStats().assetsLoaded ?? 0) > 0,
    undefined,
    { timeout: 30_000 },
  );

  // 1.2: второй бизнес — бар 2 уровня на p30 у площади: сотрудник, промоутер
  // за ЗП, приглашённый житель и плакат на доске площади. Месяц 2 → сводка с
  // расшифровкой клиентов (включая добавочных гостей от рекламы).
  await page.evaluate(() => {
    const store = window.__VALLEY_GAME__;
    const state = store.getState();
    store.setState({
      player: { ...state.player, cash: 3000, ap: 2 },
      plots: {
        ...state.plots,
        p30: {
          ...state.plots.p30,
          ownerId: state.player.id,
          business: {
            type: 'bar',
            level: 2,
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
            promoter: 'salary',
            invitedVisits: 1,
            invitedNames: ['Аня'],
            lastClients: null,
          },
        },
      },
      boards: {
        square: {
          current: { plotId: 'p30', type: 'bar', name: 'Бар', bonus: 0.35 },
          next: null,
        },
        west: {
          current: null,
          next: { plotId: 'p30', type: 'bar', name: 'Бар', bonus: 0.2 },
        },
        river: { current: null, next: null },
      },
    });
  });
  await page.waitForTimeout(500);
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

  // Месяц 3: плакат с западной улицы стал текущим (+20%), на площади снова
  // висит плакат бара (+35%), а на следующий месяц на площади заказан ещё
  // один — в панели бизнеса видны «Сейчас» и «На следующий месяц».
  await page.evaluate(() => {
    const store = window.__VALLEY_GAME__;
    const state = store.getState();
    store.setState({
      boards: {
        ...state.boards,
        square: {
          current: { plotId: 'p30', type: 'bar', name: 'Бар', bonus: 0.35 },
          next: null,
        },
      },
    });
    store.getState().openBoard('square');
    store.getState().buyBoardAd('p30');
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    window.__VALLEY_GAME__.getState().inspectPlot('p30');
  });
  await page.waitForSelector('.business-panel');
  await clearToasts(page);
  await shot(page, '08-business-panel');

  // Нижние блоки панели: «Промоутер» и «Реклама».
  await page.evaluate(() => {
    document.querySelector('.overlay-body')?.scrollTo({ top: 520 });
  });
  await page.waitForTimeout(250);
  await shot(page, '24-business-promoter-ads');
  await page.evaluate(() => {
    const store = window.__VALLEY_GAME__;
    store.getState().closeOverlay();
    // До кадра с промоутером в мире убираем его из сцены, чтобы ранние
    // снимки и таймеры месяца не запускали его поход раньше времени.
    store.getState().dismissPromoter('p30');
    store.setState({ toasts: [] });
  });
  await page.waitForTimeout(250);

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
  // 1.2: при открытом бизнесе именной NPC сначала открывает диалог с выбором
  // «Пригласить в бизнес / Просто поговорить / Уйти»; облачко реплики
  // показывается после «Просто поговорить».
  await page.waitForSelector('.dialogue-panel, .ambient-speech');
  if ((await page.locator('.dialogue-panel').count()) > 0) {
    await page.getByRole('button', { name: /Просто поговорить/ }).click();
  }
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

  // 25–26. Доска на западной улице с плакатом бара (+20%) и панель доски:
  // плакат уже висит, можно заказать следующий на любой из бизнесов.
  await page.evaluate(async () => {
    const { BOARD_DEFS } = await import('/src/data/boards.ts');
    const { DISTRICT_DEFS } = await import('/src/data/residents.ts');
    const board = BOARD_DEFS.west;
    const approach = DISTRICT_DEFS.west.boardApproach;
    const dx = approach.x - board.x;
    const dz = approach.z - board.z;
    const length = Math.hypot(dx, dz);
    const px = board.x + (dx / length) * 2.4;
    const pz = board.z + (dz / length) * 2.4;
    const store = window.__VALLEY_GAME__;
    store.getState().updateSettings({ tutorialEnabled: false });
    store.setState({ cycleTime: 80, toasts: [] });
    window.__VALLEY_SCENE__.teleport(px, pz, Math.atan2(board.x - px, board.z - pz));
  });
  await page.waitForFunction(
    () => window.__VALLEY_GAME__.getState().nearby?.kind === 'board',
    undefined,
    { timeout: 5_000 },
  );
  await page.waitForTimeout(600);
  await shot(page, '25-board-poster');
  await page.evaluate(() => {
    window.__VALLEY_GAME__.getState().openBoard('west');
  });
  await page.waitForSelector('.board-panel');
  await clearToasts(page);
  await shot(page, '26-board-panel');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelectorAll('.overlay-panel').length === 0);

  // 27–28. Приглашение фонового жителя: список бизнесов и результат.
  const invite = await page.evaluate(async () => {
    const demand = await import('/src/systems/demand.ts');
    const residents = await import('/src/data/residents.ts');
    const balance = await import('/src/data/balance.ts');
    const store = window.__VALLEY_GAME__;
    const state = store.getState();
    const options = [
      { plotId: 'p0', plotNumber: 1, businessName: balance.BUSINESS_DEFS.cafe.name },
      { plotId: 'p30', plotNumber: 31, businessName: balance.BUSINESS_DEFS.bar.name },
    ];
    for (const resident of residents.RESIDENTS) {
      for (const option of options) {
        if (demand.inviteRoll(state.cycle, resident.id, option.plotId)) {
          store.getState().openInvite(resident.id);
          return { npcId: resident.id, name: resident.name, ...option };
        }
      }
    }
    throw new Error('Не найден житель для успешного приглашения');
  });
  await page.waitForSelector('.invite-panel');
  await clearToasts(page);
  await shot(page, '27-invite-panel');
  await page
    .locator('.invite-option', {
      hasText: `${invite.businessName} · участок №${invite.plotNumber}`,
    })
    .click();
  await page.waitForSelector('.invite-result');
  await clearToasts(page);
  await shot(page, '28-invite-result');
  await page.getByRole('button', { name: 'Готово' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.overlay-panel').length === 0);

  // 29. Промоутер бара на p30 в мире: агитирует жителя (первая цель плана
  // промоутера — именно к ней он подходит первой, независимо от исхода;
  // у жителя облачко «?» и промоутер рядом).
  await page.evaluate(() => {
    const store = window.__VALLEY_GAME__;
    document.querySelector('.hud')?.style.setProperty('display', 'none');
    document
      .querySelector('.interaction-hint')
      ?.style.setProperty('display', 'none');
    store.setState({ cycleTime: 0, toasts: [] });
    store.getState().hirePromoter('p30', 'salary');
    store.setState({ toasts: [] });
  });
  const promoterInfo = await page.evaluate(async () => {
    const demand = await import('/src/systems/demand.ts');
    const state = window.__VALLEY_GAME__.getState();
    const first = demand.promoterPlan(state.cycle, 'p30')[0];
    return { cycle: state.cycle, targetId: first ? first.npcId : null };
  });
  if (!promoterInfo.targetId) throw new Error('В плане промоутера нет целей');
  await page.evaluate((id) => {
    const hide = () => {
      document.querySelector('.hud')?.style.setProperty('display', 'none');
      document
        .querySelector('.interaction-hint')
        ?.style.setProperty('display', 'none');
    };
    hide();
    if (window.__PROMO_WATCH__) clearInterval(window.__PROMO_WATCH__);
    const timer = setInterval(() => {
      hide();
      const pos = window.__VALLEY_SCENE__
        .getLifeStats()
        .residentPositions.find((resident) => resident.id === id);
      if (!pos) return;
      // Встаём сбоку от дороги (восточнее жителя) и смотрим на запад: дорога
      // идёт с севера на юг, поэтому промоутер, подходящий по ней, виден
      // рядом с жителем, а не за ним.
      const px = pos.x + 5.2;
      const pz = pos.z + 1.5;
      window.__VALLEY_SCENE__.teleport(px, pz, Math.atan2(pos.x - px, pos.z - pz));
    }, 150);
    window.__PROMO_WATCH__ = timer;
  }, promoterInfo.targetId);
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, -1200);
  await page.evaluate(() => {
    window.__VALLEY_GAME__.setState({ cycleTime: 44, toasts: [] });
  });
  await page.waitForFunction(
    () => window.__VALLEY_SCENE__.getLifeStats().promoters.pitching >= 1,
    undefined,
    { timeout: 90_000 },
  );
  // Во время агитации (2 с) промоутер стоит в ~2 м от жителя; камера уже
  // сбоку от дороги, поэтому оба в кадре. Снимаем сразу после начала
  // агитации, не дожидаясь конца окна.
  await page.waitForTimeout(180);
  await settleFrames(page, 2);
  await page.screenshot({ path: path.join(OUT_DIR, '29-promoter-world.png') });
  console.log('  ✓ 29-promoter-world.png');
  await page.evaluate(() => {
    if (window.__PROMO_WATCH__) clearInterval(window.__PROMO_WATCH__);
  });

  // 30. Гоша на площади: диалог о промоутерах, оплате, приглашениях и досках.
  await page.evaluate(() => {
    document.querySelector('.hud')?.style.removeProperty('display');
    document
      .querySelector('.interaction-hint')
      ?.style.removeProperty('display');
    window.__VALLEY_GAME__.setState({ cycleTime: 80, toasts: [] });
    window.__VALLEY_SCENE__.teleport(6.0, -70.3, 0);
  });
  await page.waitForFunction(
    () => window.__VALLEY_GAME__.getState().nearby?.kind === 'promoterChief',
    undefined,
    { timeout: 5_000 },
  );
  await page.keyboard.press('KeyE');
  await page.waitForSelector('.dialogue-panel');
  await clearToasts(page);
  await shot(page, '30-gosha-dialogue');
  await page.getByRole('button', { name: 'Спасибо' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.overlay-panel').length === 0);

  // 31. Район Речной улицы: домики жителей и гуляющие жители. Ждём, пока
  // кто-то из жителей Речной улицы (res-19…res-26) подойдёт к домикам, и
  // встаём так, чтобы в кадр попали и житель, и его домик.
  await page.evaluate(() => {
    window.__VALLEY_GAME__.setState({ cycleTime: 80, toasts: [] });
    window.__VALLEY_SCENE__.teleport(108.8, 4, Math.PI / 2);
  });
  await page.waitForFunction(
    () => {
      const river = new Set([
        'res-19', 'res-20', 'res-21', 'res-22', 'res-23', 'res-24', 'res-25', 'res-26',
      ]);
      return window.__VALLEY_SCENE__
        .getLifeStats()
        .residentPositions.some(
          (resident) => river.has(resident.id) && resident.x > 105.5 && resident.z > -12 && resident.z < 14,
        );
    },
    undefined,
    { timeout: 30_000 },
  );
  await page.evaluate(async () => {
    const { DISTRICT_DEFS } = await import('/src/data/residents.ts');
    const river = new Set([
      'res-19', 'res-20', 'res-21', 'res-22', 'res-23', 'res-24', 'res-25', 'res-26',
    ]);
    const candidates = window.__VALLEY_SCENE__
      .getLifeStats()
      .residentPositions.filter(
        (resident) =>
          river.has(resident.id) && resident.x > 105.5 && resident.z > -12 && resident.z < 14,
      )
      .sort((a, b) => Math.abs(a.z - 2) - Math.abs(b.z - 2));
    const resident = candidates[0];
    const houses = DISTRICT_DEFS.river.houses;
    const house = houses.reduce((best, item) =>
      Math.abs(item.z - resident.z) < Math.abs(best.z - resident.z) ? item : best,
    );
    const px = resident.x - 2.2;
    const pz = resident.z + 0.8;
    const aimX = (resident.x + house.x) / 2 + 1;
    const aimZ = (resident.z + house.z) / 2;
    window.__VALLEY_SCENE__.teleport(px, pz, Math.atan2(aimX - px, aimZ - pz));
  });
  await settleFrames(page, 24);
  await page.evaluate(() => {
    document.querySelector('.hud')?.style.setProperty('display', 'none');
    document
      .querySelector('.interaction-hint')
      ?.style.setProperty('display', 'none');
  });
  await page.screenshot({ path: path.join(OUT_DIR, '31-district-houses.png') });
  console.log('  ✓ 31-district-houses.png');
  await page.evaluate(() => {
    document.querySelector('.hud')?.style.removeProperty('display');
    document
      .querySelector('.interaction-hint')
      ?.style.removeProperty('display');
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
    `Готово. Снимков: 30 (+ 18-village-plan.png) · цикл ${state.cycle} · наличные $${state.player.cash}`,
  );
  await browser.close();
} finally {
  if (server) {
    server.kill();
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}
