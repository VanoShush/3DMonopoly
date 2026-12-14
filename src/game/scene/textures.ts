import {
  CanvasTexture,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
} from 'three';
import { PALETTE } from './palette';

export function hash2d(x: number, y: number, seed: number): number {
  let h =
    Math.imul(x | 0, 374761393) ^
    Math.imul(y | 0, 668265263) ^
    Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const cache = new Map<string, Texture>();

function makeTexture(
  key: string,
  size: number,
  repeat: [number, number],
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
): Texture {
  const cached = cache.get(key);
  if (cached) return cached;
  // Юнит-тесты создают сцену в Node без DOM — там текстуры не нужны.
  if (typeof document === 'undefined') {
    const fallback = new Texture();
    fallback.userData.shared = true;
    cache.set(key, fallback);
    return fallback;
  }
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D недоступен');
  draw(ctx, size);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(repeat[0], repeat[1]);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  // Текстуры кешируются на уровне модуля и переживают пересборку зданий.
  texture.userData.shared = true;
  cache.set(key, texture);
  return texture;
}

function rgb(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

export function detailTexture(): Texture {
  return makeTexture('detail', 128, [1, 1], (ctx, size) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 2600; i += 1) {
      const x = hash2d(i, 1, 3) * size;
      const y = hash2d(i, 2, 3) * size;
      const shade = 220 + Math.floor(hash2d(i, 3, 3) * 35);
      ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade}, 0.5)`;
      ctx.fillRect(x, y, 1.2, 1.2);
    }
  });
}

export function grassTexture(): Texture {
  return makeTexture('grass', 256, [40, 40], (ctx, size) => {
    ctx.fillStyle = rgb(PALETTE.grass);
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1800; i += 1) {
      const x = hash2d(i, 11, 5) * size;
      const y = hash2d(i, 12, 5) * size;
      const light = hash2d(i, 13, 5) > 0.5;
      ctx.strokeStyle = light
        ? rgb(PALETTE.grassLight)
        : rgb(PALETTE.grassDark);
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 1.5, y - 3.5);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
}

export function cobbleTexture(): Texture {
  return makeTexture('cobble', 256, [8, 8], (ctx, size) => {
    ctx.fillStyle = rgb(PALETTE.stoneDark);
    ctx.fillRect(0, 0, size, size);
    const cell = 32;
    for (let gy = 0; gy < size; gy += cell) {
      for (let gx = 0; gx < size; gx += cell) {
        const jitterX = (hash2d(gx, gy, 9) - 0.5) * 4;
        const jitterY = (hash2d(gx, gy, 10) - 0.5) * 4;
        ctx.fillStyle = rgb(PALETTE.stone);
        ctx.beginPath();
        ctx.roundRect(
          gx + 2 + jitterX,
          gy + 2 + jitterY,
          cell - 5,
          cell - 5,
          5,
        );
        ctx.fill();
      }
    }
  });
}

export function dirtTexture(): Texture {
  return makeTexture('dirt', 256, [1, 1], (ctx, size) => {
    ctx.fillStyle = rgb(PALETTE.dirt);
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1400; i += 1) {
      const x = hash2d(i, 21, 13) * size;
      const y = hash2d(i, 22, 13) * size;
      const dark = hash2d(i, 23, 13) > 0.5;
      ctx.fillStyle = dark ? rgb(PALETTE.dirtDark) : '#e0b77f';
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(x, y, 0.8 + hash2d(i, 24, 13) * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  });
}

export function woodTexture(): Texture {
  return makeTexture('wood', 128, [1, 1], (ctx, size) => {
    ctx.fillStyle = rgb(PALETTE.wood);
    ctx.fillRect(0, 0, size, size);
    for (let y = 8; y < size; y += 16) {
      ctx.strokeStyle = rgb(PALETTE.woodDark);
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y + 1.5);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
}

export function roofTexture(): Texture {
  return makeTexture('roof', 256, [4, 2], (ctx, size) => {
    ctx.fillStyle = rgb(PALETTE.roofDark);
    ctx.fillRect(0, 0, size, size);
    const row = 32;
    for (let y = 0; y < size; y += row) {
      for (let x = 0; x < size; x += 32) {
        ctx.fillStyle = rgb(PALETTE.roof);
        ctx.beginPath();
        ctx.roundRect(x + 1, y + 1, 30, 26, 4);
        ctx.fill();
      }
    }
  });
}

export function foamTexture(): Texture {
  return makeTexture('foam', 128, [8, 1], (ctx, size) => {
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = rgb(PALETTE.foam);
    ctx.lineWidth = 3;
    for (let x = 0; x < size; x += 24) {
      ctx.beginPath();
      ctx.arc(x + 12, size / 2, 7, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }
  });
}
