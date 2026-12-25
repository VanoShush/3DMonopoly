import { spawn } from 'node:child_process';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = path.resolve(import.meta.dirname, '..');
const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const LIMITS = {
  drawCalls: 360,
  triangles: 500_000,
  avgFps: 45,
  p95FrameMs: 34,
};
const SEGMENT_MS = 4000;
const ROUTE = [
  { x: 0, z: -55, yaw: Math.PI },
  { x: 0, z: -55, yaw: 0 },
  { x: 14, z: -66, yaw: Math.atan2(4, 5) },
];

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

function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))];
}

let server = null;

try {
  if (!(await serverReady())) {
    console.log('Запускаю dev-сервер…');
    const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
    server = spawn(
      process.execPath,
      [viteBin, '--host', '127.0.0.1', '--port', '5173'],
      { cwd: ROOT, stdio: 'ignore' },
    );
    if (!(await waitForServer())) throw new Error(`Dev-сервер не поднялся на ${BASE_URL}`);
  }

  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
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
  await page.getByRole('button', { name: 'Новая игра' }).click();
  await page.getByLabel('Имя персонажа').fill('Бенчмарк');
  await page.getByRole('button', { name: 'Приехать в деревню' }).click();
  await page.waitForSelector('.hud');
  await page.waitForFunction(
    () => (window.__VALLEY_SCENE__?.getStats().assetsLoaded ?? 0) > 0,
    undefined,
    { timeout: 20_000 },
  );
  await page.evaluate(() => {
    window.__VALLEY_GAME__.getState().updateSettings({ quality: 'medium' });
  });
  await page.waitForTimeout(600);

  await page.evaluate(() => {
    const collector = { frames: [], stats: [], running: true, last: 0 };
    window.__PERF__ = collector;
    const tick = (now) => {
      if (!collector.running) return;
      if (collector.last > 0) collector.frames.push(now - collector.last);
      collector.last = now;
      const stats = window.__VALLEY_SCENE__?.getStats();
      if (stats) collector.stats.push(stats);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  await page.keyboard.down('KeyW');
  for (const waypoint of ROUTE) {
    await page.evaluate(
      ({ x, z, yaw }) => window.__VALLEY_SCENE__.teleport(x, z, yaw),
      waypoint,
    );
    await page.waitForTimeout(SEGMENT_MS);
  }
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(200);

  const samples = await page.evaluate(() => {
    const collector = window.__PERF__;
    collector.running = false;
    return { frames: collector.frames, stats: collector.stats };
  });
  await browser.close();

  const frames = samples.frames.filter((ms) => Number.isFinite(ms) && ms > 0);
  const avgFrameMs = frames.reduce((sum, ms) => sum + ms, 0) / Math.max(1, frames.length);
  const avgFps = 1000 / Math.max(0.001, avgFrameMs);
  const p95FrameMs = percentile(frames, 0.95);
  const maxDrawCalls = Math.max(0, ...samples.stats.map((item) => item.drawCalls));
  const maxTriangles = Math.max(0, ...samples.stats.map((item) => item.triangles));
  const peak = samples.stats.reduce(
    (acc, item) => ({
      built: Math.max(acc.built, item.chunks.built),
      near: Math.max(acc.near, item.chunks.near),
      far: Math.max(acc.far, item.chunks.far),
      culled: Math.max(acc.culled, item.chunks.culled),
    }),
    { built: 0, near: 0, far: 0, culled: 0 },
  );
  const last = samples.stats[samples.stats.length - 1] ?? null;

  const problems = [];
  if (!last || last.assetsLoaded <= 0) problems.push('ассеты не загружены (assetsLoaded = 0)');
  if (last?.fallback) problems.push('включён процедурный fallback ассетов');
  if (maxDrawCalls > LIMITS.drawCalls) {
    problems.push(`draw calls ${maxDrawCalls} > ${LIMITS.drawCalls}`);
  }
  if (maxTriangles > LIMITS.triangles) {
    problems.push(`треугольники ${Math.round(maxTriangles)} > ${LIMITS.triangles}`);
  }
  if (avgFps < LIMITS.avgFps) {
    problems.push(`средний FPS ${avgFps.toFixed(1)} < ${LIMITS.avgFps}`);
  }
  if (p95FrameMs > LIMITS.p95FrameMs) {
    problems.push(`p95 кадра ${p95FrameMs.toFixed(1)} мс > ${LIMITS.p95FrameMs}`);
  }
  if (errors.length > 0) problems.push(`ошибки консоли: ${errors.join(' | ')}`);

  console.log('Сводка производительности (1920×1080, Medium, движение ~12 с):');
  console.log(
    `  FPS: средний ${avgFps.toFixed(1)}, p95 кадра ${p95FrameMs.toFixed(1)} мс, кадров ${frames.length}`,
  );
  console.log(`  Draw calls: максимум ${maxDrawCalls} (порог ${LIMITS.drawCalls})`);
  console.log(
    `  Треугольники: максимум ${Math.round(maxTriangles)} (порог ${LIMITS.triangles})`,
  );
  console.log(
    `  Чанки (пик): built ${peak.built}, near ${peak.near}, far ${peak.far}, culled ${peak.culled}`,
  );
  console.log(
    `  Ассеты: загружено ${last?.assetsLoaded ?? 0}, fallback: ${last?.fallback ? 'да' : 'нет'}`,
  );
  if (problems.length > 0) {
    console.error('\n✗ Превышены пороги:');
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exitCode = 1;
  } else {
    console.log('\n✓ Все пороги соблюдены.');
  }
} finally {
  if (server) {
    server.kill();
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}
