import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { deflateRawSync } from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'dist');
const RELEASE_DIR = path.join(ROOT, 'release');
const ARCHIVE_PATH = path.join(RELEASE_DIR, 'valley-of-tycoons-yandex.zip');
const MAX_BYTES = 20 * 1024 * 1024;
const SDK_TAG = '<script src="/sdk.js"></script>';

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

function fail(message) {
  throw new Error(message);
}

async function collectFiles(dir) {
  const result = [];
  const entries = await readdir(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      result.push(...(await collectFiles(abs)));
    } else if (entry.isFile()) {
      const data = await readFile(abs);
      result.push({
        rel: path.relative(dir, abs),
        archiveName: path.relative(DIST, abs).split(path.sep).join('/'),
        data,
      });
    }
  }
  return result;
}

// --- Минимальный ZIP-писатель (без внешних зависимостей) ---

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

// Фиксированная дата 21.12.2026 12:00 — архив воспроизводим между сборками.
const DOS_TIME = (12 << 11) | (0 << 5) | 0;
const DOS_DATE = ((2026 - 1980) << 9) | (12 << 5) | 21;
const UTF8_FLAG = 0x0800;

function buildZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = Buffer.from(entry.archiveName, 'utf8');
    const raw = entry.data;
    const crc = crc32(raw);
    const deflated = deflateRawSync(raw, { level: 9 });
    const useDeflate = deflated.length < raw.length;
    const method = useDeflate ? 8 : 0;
    const payload = useDeflate ? deflated : raw;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(UTF8_FLAG, 6); // flags
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(DOS_TIME, 10);
    localHeader.writeUInt16LE(DOS_DATE, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBytes.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra length
    localParts.push(localHeader, nameBytes, payload);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // signature
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(UTF8_FLAG, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(DOS_TIME, 12);
    centralHeader.writeUInt16LE(DOS_DATE, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBytes.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra length
    centralHeader.writeUInt16LE(0, 32); // comment length
    centralHeader.writeUInt16LE(0, 34); // disk number start
    centralHeader.writeUInt16LE(0, 36); // internal attributes
    centralHeader.writeUInt32LE(0, 38); // external attributes
    centralHeader.writeUInt32LE(offset, 42);
    centralParts.push(centralHeader, nameBytes);

    offset += localHeader.length + nameBytes.length + payload.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4); // disk number
  eocd.writeUInt16LE(0, 6); // central directory disk
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20); // comment length

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

async function run() {
  console.log('Сборка для Яндекс.Игр (VITE_PLATFORM=yandex)…');
  const build = spawnSync('npm run build', {
    cwd: ROOT,
    env: { ...process.env, VITE_PLATFORM: 'yandex' },
    stdio: 'inherit',
    shell: true,
  });
  if (build.status !== 0) {
    fail('Сборка завершилась с ошибкой. Релизный архив не создан.');
  }

  // 1. Проверки index.html
  const indexPath = path.join(DIST, 'index.html');
  if (!existsSync(indexPath)) fail('В dist нет index.html.');
  const html = await readFile(indexPath, 'utf8');
  const sdkPos = html.indexOf(SDK_TAG);
  if (sdkPos === -1) {
    fail(`В dist/index.html нет подключения SDK: ожидается ${SDK_TAG}.`);
  }
  const headOpen = html.search(/<head[^>]*>/i);
  const headClose = html.search(/<\/head>/i);
  const moduleMatch = /<script\b[^>]*\btype="module"/i.exec(html);
  if (headOpen === -1 || headClose === -1 || sdkPos < headOpen || sdkPos > headClose) {
    fail('Тег /sdk.js должен находиться внутри <head>.');
  }
  if (!moduleMatch) fail('В dist/index.html не найден собранный модуль (<script type="module">).');
  if (sdkPos > moduleMatch.index) {
    fail('Тег /sdk.js должен идти перед <script type="module">.');
  }
  if (!/src="\.\/assets\//.test(html)) {
    fail('В dist/index.html нет ссылки на собранные ассеты ./assets/.');
  }
  for (const forbidden of ['127.0.0.1', 'localhost', '/src/main.tsx']) {
    if (html.includes(forbidden)) {
      fail(`В dist/index.html найдена dev-ссылка «${forbidden}».`);
    }
  }

  // 2. Проверки файлов dist
  const files = await collectFiles(DIST);
  const archiveNames = new Set(files.map((file) => file.archiveName));
  if (!archiveNames.has('index.html')) fail('В dist нет index.html.');
  if (!archiveNames.has('favicon.svg')) fail('В dist нет favicon.svg.');

  let totalBytes = 0;
  for (const file of files) {
    const name = file.archiveName;
    if (/(^|\/)sdk\.js$/i.test(name)) {
      fail('В dist не должно быть файла sdk.js — SDK отдаёт платформа.');
    }
    if (/\s/.test(name)) {
      fail(`Недопустимый путь с пробелом: ${name}`);
    }
    if (/[А-Яа-яЁё]/.test(name)) {
      fail(`Недопустимый путь с кириллицей: ${name}`);
    }
    if (name.startsWith('/') || name.includes('\\') || name.split('/').includes('..')) {
      fail(`Некорректный относительный путь в архиве: ${name}`);
    }
    totalBytes += file.data.length;
  }
  if (totalBytes > MAX_BYTES) {
    fail(
      `Распакованный размер ${formatSize(totalBytes)} превышает лимит ${formatSize(MAX_BYTES)}.`,
    );
  }

  // 3. Сборка архива
  await mkdir(RELEASE_DIR, { recursive: true });
  await rm(ARCHIVE_PATH, { force: true });
  const zipEntries = files
    .map((file) => ({ archiveName: file.archiveName, data: file.data }))
    .sort((a, b) => a.archiveName.localeCompare(b.archiveName));
  const zipBuffer = buildZip(zipEntries);
  if (zipBuffer.length > MAX_BYTES) {
    fail(`Архив ${formatSize(zipBuffer.length)} превышает лимит ${formatSize(MAX_BYTES)}.`);
  }
  await writeFile(ARCHIVE_PATH, zipBuffer);

  console.log('');
  console.log('Проверки пройдены:');
  console.log(`  ✓ index.html подключает ${SDK_TAG} перед модулем`);
  console.log('  ✓ файла sdk.js нет, пути без пробелов и кириллицы');
  console.log(`  ✓ распакованный размер ${formatSize(totalBytes)} ≤ ${formatSize(MAX_BYTES)}`);
  console.log(`Файлов: ${files.length}`);
  console.log(`Архив: ${path.relative(ROOT, ARCHIVE_PATH)} (${formatSize(zipBuffer.length)})`);
}

run().catch((error) => {
  console.error(`\n✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
