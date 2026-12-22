import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = path.resolve(import.meta.dirname, '..');
const ART_DIR = path.join(ROOT, 'scripts', 'store-art');
const FONT_DIR = path.join(ROOT, 'node_modules', '@fontsource', 'rubik', 'files');
const OUT_DIR = path.join(ROOT, 'store');

const TARGETS = [
  { svg: 'icon.svg', out: 'icon-512.png', width: 512, height: 512, text: false },
  { svg: 'cover.svg', out: 'cover-800x470.png', width: 800, height: 470, text: true },
];

async function fontFace(weight, file) {
  const data = await readFile(path.join(FONT_DIR, file));
  return `@font-face{font-family:'Rubik';font-style:normal;font-weight:${weight};src:url(data:font/woff2;base64,${data.toString('base64')}) format('woff2');}`;
}

async function fontStyles() {
  const faces = await Promise.all([
    fontFace(600, 'rubik-cyrillic-600-normal.woff2'),
    fontFace(700, 'rubik-cyrillic-700-normal.woff2'),
    fontFace(800, 'rubik-cyrillic-800-normal.woff2'),
    fontFace(900, 'rubik-cyrillic-900-normal.woff2'),
  ]);
  return faces.join('\n');
}

await mkdir(OUT_DIR, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
const faces = await fontStyles();

try {
  for (const target of TARGETS) {
    const svg = await readFile(path.join(ART_DIR, target.svg), 'utf8');
    const page = await browser.newPage({
      viewport: { width: target.width, height: target.height },
      deviceScaleFactor: 1,
    });
    await page.setContent(
      `<!doctype html><html><head><meta charset="utf-8"><style>${target.text ? faces : ''}
        html,body{margin:0;padding:0;overflow:hidden;background:#16291f}
        svg{display:block;width:${target.width}px;height:${target.height}px}
      </style></head><body>${svg}</body></html>`,
      { waitUntil: 'load' },
    );
    if (target.text) {
      await page.evaluate(() => document.fonts.ready);
    }
    await page.screenshot({
      path: path.join(OUT_DIR, target.out),
      clip: { x: 0, y: 0, width: target.width, height: target.height },
    });
    await page.close();
    console.log(`  ✓ store/${target.out} (${target.width}×${target.height})`);
  }
} finally {
  await browser.close();
}
