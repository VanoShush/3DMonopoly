import { describe, expect, it } from 'vitest';
import {
  MODEL_ASSETS,
  MODEL_BY_ID,
  SPRITE_ASSETS,
  assetUrl,
} from '../src/game/assets/manifest';

const files = import.meta.glob('/public/world/**/*');
const existing = new Set(
  Object.keys(files).map((key) => key.replace(/^\/public\//, '')),
);

describe('манифест мировых ассетов', () => {
  it('содержит 30 моделей KayKit, 69 Kenney и 12 спрайтов', () => {
    const kaykit = MODEL_ASSETS.filter((item) => item.path.includes('/kaykit/'));
    const kenney = MODEL_ASSETS.filter((item) => item.path.includes('/kenney/'));
    expect(kaykit.length).toBe(30);
    expect(kenney.length).toBe(69);
    expect(SPRITE_ASSETS.length).toBe(12);
  });

  it('id уникальны, пути локальные и без пробелов/кириллицы', () => {
    expect(MODEL_BY_ID.size).toBe(MODEL_ASSETS.length);
    const paths = [
      ...MODEL_ASSETS.map((item) => item.path),
      ...SPRITE_ASSETS.map((item) => item.path),
    ];
    for (const path of paths) {
      expect(path).toMatch(/^world\/[a-z0-9/_.-]+$/i);
      expect(path).not.toMatch(/^https?:\/\//);
      expect(path).not.toMatch(/[\sА-Яа-яЁё]/);
    }
    for (const item of MODEL_ASSETS) {
      expect(item.scale).toBeGreaterThan(0);
      expect(MODEL_BY_ID.get(item.id)).toBe(item);
    }
  });

  it('все файлы манифеста и лицензии существуют в public/world', () => {
    for (const item of MODEL_ASSETS) {
      expect(existing.has(item.path), item.path).toBe(true);
      if (item.path.endsWith('.gltf')) {
        expect(existing.has(item.path.replace(/\.gltf$/, '.bin'))).toBe(true);
      }
    }
    for (const sprite of SPRITE_ASSETS) {
      expect(existing.has(sprite.path), sprite.path).toBe(true);
    }
    for (const license of [
      'world/licenses/kaykit-forest.txt',
      'world/licenses/kenney-nature-kit.txt',
      'world/licenses/kenney-foliage-sprites.txt',
      'world/models/kaykit/forest_texture.png',
    ]) {
      expect(existing.has(license), license).toBe(true);
    }
  });

  it('assetUrl склеивает base и путь без двойных слэшей', () => {
    expect(assetUrl('world/models/kenney/sign.glb', '/')).toBe(
      '/world/models/kenney/sign.glb',
    );
    expect(assetUrl('world/models/kenney/sign.glb', './')).toBe(
      './world/models/kenney/sign.glb',
    );
    expect(assetUrl('world/licenses/kaykit-forest.txt', '')).toBe(
      'world/licenses/kaykit-forest.txt',
    );
  });
});
