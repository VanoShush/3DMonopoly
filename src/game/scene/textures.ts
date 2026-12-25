import {
  BufferGeometry,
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
  ctx.clearRect(0, 0, size, size);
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

/**
 * Рисует элемент с обёрткой по всем четырём краям тайла, чтобы текстура
 * бесшовно повторялась. Колбэк рисует вокруг начала координат (0, 0).
 */
function wrap(
  ctx: CanvasRenderingContext2D,
  size: number,
  x: number,
  y: number,
  draw: () => void,
): void {
  for (let ox = -1; ox <= 1; ox += 1) {
    for (let oy = -1; oy <= 1; oy += 1) {
      ctx.save();
      ctx.translate(x + ox * size, y + oy * size);
      draw();
      ctx.restore();
    }
  }
}

function rgb(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

/**
 * ShapeGeometry задаёт UV в метрах, а коробки — в диапазоне 0…1.
 * Нормируем UV фронтонов/педиментов, чтобы карта стены ложилась как на коробке.
 */
export function fitShapeUv(geometry: BufferGeometry): BufferGeometry {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const uv = geometry.getAttribute('uv');
  if (!box || !uv) return geometry;
  const width = Math.max(1e-5, box.max.x - box.min.x);
  const height = Math.max(1e-5, box.max.y - box.min.y);
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(
      i,
      (uv.getX(i) - box.min.x) / width,
      (uv.getY(i) - box.min.y) / height,
    );
  }
  uv.needsUpdate = true;
  return geometry;
}

/**
 * Земляная трава: светлая нейтральная карта, умножается на вершинные цвета
 * рельефа. Травинки и пятна дают читаемую фактуру по всей земле.
 */
export function detailTexture(): Texture {
  return makeTexture('detail', 256, [1, 1], (ctx, size) => {
    ctx.fillStyle = '#dfe5d2';
    ctx.fillRect(0, 0, size, size);

    // Мягкие светлые и тёмные пятна, чтобы ковёр не был однородным.
    for (let i = 0; i < 46; i += 1) {
      const x = hash2d(i, 1, 17) * size;
      const y = hash2d(i, 2, 17) * size;
      const radius = 16 + hash2d(i, 3, 17) * 38;
      const light = hash2d(i, 4, 17) > 0.45;
      wrap(ctx, size, x, y, () => {
        const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
        if (light) {
          gradient.addColorStop(0, 'rgba(247, 251, 229, 0.36)');
          gradient.addColorStop(1, 'rgba(247, 251, 229, 0)');
        } else {
          gradient.addColorStop(0, 'rgba(134, 154, 104, 0.32)');
          gradient.addColorStop(1, 'rgba(134, 154, 104, 0)');
        }
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Травинки: короткие изогнутые штрихи в тёмных и светлых тонах.
    for (let i = 0; i < 1150; i += 1) {
      const x = hash2d(i, 11, 17) * size;
      const y = hash2d(i, 12, 17) * size;
      const length = 6 + hash2d(i, 13, 17) * 10;
      const lean = (hash2d(i, 14, 17) - 0.5) * 1.6;
      const light = hash2d(i, 15, 17) > 0.56;
      const width = 1.1 + hash2d(i, 16, 17) * 1.3;
      const alpha = 0.5 + hash2d(i, 17, 17) * 0.4;
      wrap(ctx, size, x, y, () => {
        ctx.strokeStyle = light
          ? `rgba(252, 255, 234, ${alpha})`
          : `rgba(112, 138, 86, ${alpha})`;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(lean * 2.6, -length * 0.55, lean * 5.5, -length);
        ctx.stroke();
      });
    }

    // Мелкие точки-клевер и семена.
    for (let i = 0; i < 170; i += 1) {
      const x = hash2d(i, 31, 17) * size;
      const y = hash2d(i, 32, 17) * size;
      const r = 1 + hash2d(i, 33, 17) * 1.7;
      const light = hash2d(i, 34, 17) > 0.5;
      const rotate = hash2d(i, 35, 17) * Math.PI;
      wrap(ctx, size, x, y, () => {
        ctx.fillStyle = light
          ? 'rgba(253, 255, 238, 0.55)'
          : 'rgba(104, 130, 80, 0.5)';
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * 0.65, rotate, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  });
}

/**
 * Штукатурка для стен домов: нейтральная светло-серая карта с пятнами и
 * шпательными мазками, умножается на цвет стены.
 */
export function plasterTexture(repeatX = 2, repeatY = 2): Texture {
  return makeTexture(
    `plaster-${repeatX}x${repeatY}`,
    128,
    [repeatX, repeatY],
    (ctx, size) => {
      ctx.fillStyle = '#e9e7e0';
      ctx.fillRect(0, 0, size, size);

      for (let i = 0; i < 34; i += 1) {
        const x = hash2d(i, 41, 23) * size;
        const y = hash2d(i, 42, 23) * size;
        const radius = 8 + hash2d(i, 43, 23) * 26;
        const light = hash2d(i, 44, 23) > 0.5;
        wrap(ctx, size, x, y, () => {
          const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
          gradient.addColorStop(
            0,
            light ? 'rgba(255, 253, 247, 0.5)' : 'rgba(168, 161, 148, 0.32)',
          );
          gradient.addColorStop(
            1,
            light ? 'rgba(255, 253, 247, 0)' : 'rgba(168, 161, 148, 0)',
          );
          ctx.fillStyle = gradient;
          ctx.beginPath();
          ctx.arc(0, 0, radius, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // Шпательные мазки.
      for (let i = 0; i < 84; i += 1) {
        const x = hash2d(i, 51, 23) * size;
        const y = hash2d(i, 52, 23) * size;
        const length = 16 + hash2d(i, 53, 23) * 34;
        const angle = -0.5 + hash2d(i, 54, 23);
        const light = hash2d(i, 55, 23) > 0.5;
        const alpha = 0.09 + hash2d(i, 56, 23) * 0.09;
        const lineWidth = 3 + hash2d(i, 57, 23) * 4;
        wrap(ctx, size, x, y, () => {
          ctx.rotate(angle);
          ctx.strokeStyle = light
            ? `rgba(255, 255, 250, ${alpha})`
            : `rgba(146, 139, 126, ${alpha})`;
          ctx.lineWidth = lineWidth;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-length / 2, 0);
          ctx.lineTo(length / 2, 0);
          ctx.stroke();
        });
      }

      // Мелкие крапинки.
      for (let i = 0; i < 70; i += 1) {
        const x = hash2d(i, 61, 23) * size;
        const y = hash2d(i, 62, 23) * size;
        const r = 0.8 + hash2d(i, 63, 23) * 1.1;
        wrap(ctx, size, x, y, () => {
          ctx.fillStyle = 'rgba(128, 120, 108, 0.2)';
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
        });
      }
    },
  );
}

/**
 * Кирпичная/каменная кладка для цоколей, труб и опор: нейтральная карта,
 * умножается на цвет материала. Повтор по X подбирается под ширину стены.
 */
export function brickTexture(repeatX = 4, repeatY = 1): Texture {
  return makeTexture(
    `brick-${repeatX}x${repeatY}`,
    128,
    [repeatX, repeatY],
    (ctx, size) => {
      ctx.fillStyle = '#b3ada0';
      ctx.fillRect(0, 0, size, size);
      const rows = 4;
      const rowHeight = size / rows;
      const brickWidth = size / 2;
      for (let row = 0; row < rows; row += 1) {
        const offset = row % 2 === 0 ? 0 : brickWidth / 2;
        const y = row * rowHeight;
        for (let col = -1; col < 3; col += 1) {
          const x = col * brickWidth + offset;
          const id = row * 7 + col + 3;
          const shade = 224 + Math.floor(hash2d(id, 71, 29) * 28);
          const warm = Math.floor(hash2d(id, 72, 29) * 10);
          const w = brickWidth - 5;
          const h = rowHeight - 5;
          wrap(ctx, size, x + 2.5, y + 2.5, () => {
            ctx.fillStyle = `rgb(${shade}, ${shade - 3}, ${shade - 9 - warm})`;
            ctx.beginPath();
            ctx.roundRect(0, 0, w, h, 4);
            ctx.fill();
            ctx.fillStyle = 'rgba(255, 252, 242, 0.34)';
            ctx.fillRect(2.5, 1.5, w - 5, 2.6);
            ctx.fillStyle = 'rgba(88, 80, 66, 0.24)';
            ctx.fillRect(2.5, h - 3.4, w - 5, 3);
          });
        }
      }
      for (let i = 0; i < 90; i += 1) {
        const x = hash2d(i, 81, 29) * size;
        const y = hash2d(i, 82, 29) * size;
        const r = 0.8 + hash2d(i, 83, 29) * 1.2;
        wrap(ctx, size, x, y, () => {
          ctx.fillStyle = 'rgba(90, 82, 70, 0.16)';
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
        });
      }
    },
  );
}

/**
 * Вертикальные доски дверей: нейтральная карта волокон и швов, умножается
 * на цвет двери.
 */
export function doorTexture(): Texture {
  return makeTexture('door', 128, [1, 1], (ctx, size) => {
    ctx.fillStyle = '#e0ddd4';
    ctx.fillRect(0, 0, size, size);
    const planks = 4;
    const plankWidth = size / planks;
    for (let plank = 0; plank < planks; plank += 1) {
      const x = plank * plankWidth;
      const tone = 224 + Math.floor(hash2d(plank, 91, 31) * 22);
      ctx.fillStyle = `rgb(${tone}, ${tone - 3}, ${tone - 9})`;
      ctx.fillRect(x + 1.5, 0, plankWidth - 3, size);
      for (let g = 0; g < 7; g += 1) {
        const gx = x + 6 + hash2d(plank * 13 + g, 92, 31) * (plankWidth - 12);
        const y0 = hash2d(plank * 13 + g, 93, 31) * size * 0.7;
        const length = 24 + hash2d(plank * 13 + g, 94, 31) * 42;
        ctx.strokeStyle =
          g % 2 ? 'rgba(118, 96, 70, 0.24)' : 'rgba(255, 250, 236, 0.26)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(gx, y0);
        ctx.quadraticCurveTo(gx + 2.2, y0 + length / 2, gx, y0 + length);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(66, 50, 36, 0.45)';
      ctx.fillRect(x - 1.2, 0, 2.6, size);
    }
    ctx.fillStyle = 'rgba(66, 50, 36, 0.18)';
    ctx.fillRect(0, 0, size, 6);
    ctx.fillRect(0, size - 8, size, 8);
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

/**
 * Доски: нейтральная карта горизонтальных досок с волокнами, сучками и
 * гвоздями. Умножается на цвет материала (например, PALETTE.wood).
 */
export function woodTexture(repeatX = 4, repeatY = 2): Texture {
  return makeTexture(
    `wood-${repeatX}x${repeatY}`,
    128,
    [repeatX, repeatY],
    (ctx, size) => {
      ctx.fillStyle = '#dfdcd3';
      ctx.fillRect(0, 0, size, size);
      const planks = 4;
      const plankHeight = size / planks;
      for (let plank = 0; plank < planks; plank += 1) {
        const y = plank * plankHeight;
        const tone = 222 + Math.floor(hash2d(plank, 101, 41) * 22);
        ctx.fillStyle = `rgb(${tone}, ${tone - 2}, ${tone - 7})`;
        ctx.fillRect(0, y + 1.5, size, plankHeight - 3);
        for (let g = 0; g < 6; g += 1) {
          const grainY =
            y + 6 + hash2d(plank * 11 + g, 102, 41) * (plankHeight - 12);
          const x0 = hash2d(plank * 11 + g, 103, 41) * size * 0.55;
          const length = 34 + hash2d(plank * 11 + g, 104, 41) * 62;
          ctx.strokeStyle =
            g % 2 ? 'rgba(118, 90, 62, 0.24)' : 'rgba(255, 250, 238, 0.26)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x0, grainY);
          ctx.quadraticCurveTo(
            x0 + length / 2,
            grainY + 2.6,
            Math.min(size, x0 + length),
            grainY,
          );
          ctx.stroke();
        }
        // Сучок.
        if (plank % 2 === 0) {
          const knotX = 24 + hash2d(plank, 105, 41) * (size - 48);
          const knotY = y + plankHeight * 0.5;
          ctx.strokeStyle = 'rgba(112, 84, 58, 0.32)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(knotX, knotY, 4.2, 2.6, 0.3, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Шов между досками.
        ctx.fillStyle = 'rgba(76, 54, 36, 0.42)';
        ctx.fillRect(0, y - 1, size, 2.2);
        ctx.fillStyle = 'rgba(76, 54, 36, 0.22)';
        ctx.fillRect(0, y + 1.2, size, 1.6);
        for (const nailX of [10, size - 10]) {
          ctx.fillStyle = 'rgba(60, 46, 34, 0.5)';
          ctx.beginPath();
          ctx.arc(nailX, y + plankHeight / 2, 1.7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
  );
}

/**
 * Черепица: нейтральная карта рядов черепицы, умножается на цвет крыши —
 * так одна текстура подходит и для красных, и для бирюзовых, и для синих крыш.
 */
export function roofTexture(): Texture {
  return makeTexture('roof', 256, [3, 3], (ctx, size) => {
    ctx.fillStyle = '#9d9d97';
    ctx.fillRect(0, 0, size, size);
    const rows = 6;
    const rowHeight = size / rows;
    const tileWidth = 48;
    for (let row = 0; row < rows; row += 1) {
      const y = row * rowHeight;
      const offset = row % 2 === 0 ? 0 : tileWidth / 2;
      for (let col = -1; col < size / tileWidth + 1; col += 1) {
        const x = col * tileWidth + offset;
        const id = row * 11 + col + 4;
        const shade = 220 + Math.floor(hash2d(id, 111, 43) * 30);
        const w = tileWidth - 4;
        const h = rowHeight - 5;
        wrap(ctx, size, x + 2, y + 2, () => {
          ctx.fillStyle = `rgb(${shade}, ${shade - 2}, ${shade - 6})`;
          ctx.beginPath();
          ctx.roundRect(0, 0, w, h, [3, 3, 8, 8]);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 252, 244, 0.32)';
          ctx.fillRect(2.5, 1.5, w - 5, 3);
          ctx.fillStyle = 'rgba(54, 50, 44, 0.24)';
          ctx.fillRect(1.5, h - 3.6, w - 3, 3.4);
        });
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
