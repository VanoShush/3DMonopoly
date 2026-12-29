import { describe, expect, it } from 'vitest';
import { BoxGeometry, Texture } from 'three';
import {
  brickTexture,
  cobbleRoughnessTexture,
  cobbleTexture,
  detailTexture,
  doorTexture,
  fitShapeUv,
  hash2d,
  mudNormalTexture,
  mudRoughnessTexture,
  mudTexture,
  normalOf,
  plasterTexture,
  puddleNormalTexture,
  roofTexture,
  woodTexture,
} from '../src/game/scene/textures';

describe('texture noise', () => {
  it('is deterministic and stays in [0, 1]', () => {
    expect(hash2d(10, 20, 7)).toBe(hash2d(10, 20, 7));
    expect(hash2d(10, 20, 7)).not.toBe(hash2d(11, 20, 7));
    for (let i = 0; i < 100; i += 1) {
      const value = hash2d(i, i * 3, 11);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });
});

describe('процедурные текстуры мира', () => {
  it('кешируются и различаются по параметрам повтора', () => {
    expect(detailTexture()).toBe(detailTexture());
    expect(plasterTexture()).toBe(plasterTexture());
    expect(plasterTexture(4, 2)).not.toBe(plasterTexture());
    expect(brickTexture(4, 1)).toBe(brickTexture(4, 1));
    expect(brickTexture(4, 1)).not.toBe(brickTexture(6, 1));
    expect(doorTexture()).toBe(doorTexture());
    expect(roofTexture()).toBe(roofTexture());
    expect(woodTexture()).toBe(woodTexture());
    expect(woodTexture(6, 1)).not.toBe(woodTexture());
    expect(mudTexture()).toBe(mudTexture());
    expect(mudNormalTexture()).toBe(mudNormalTexture());
    expect(mudRoughnessTexture()).toBe(mudRoughnessTexture());
    expect(cobbleTexture()).toBe(cobbleTexture());
    expect(cobbleRoughnessTexture()).toBe(cobbleRoughnessTexture());
    expect(puddleNormalTexture()).toBe(puddleNormalTexture());
    expect(normalOf(roofTexture())).toBe(normalOf(roofTexture()));
    expect(normalOf(roofTexture(), 3)).not.toBe(normalOf(roofTexture(), 2));
    for (const texture of [
      detailTexture(),
      plasterTexture(),
      brickTexture(),
      doorTexture(),
      roofTexture(),
      woodTexture(),
    ]) {
      expect(texture).toBeInstanceOf(Texture);
      expect(texture.userData.shared).toBe(true);
    }
  });

  it('fitShapeUv нормирует UV фронтона в диапазон 0…1', () => {
    const geometry = new BoxGeometry(8, 2, 1);
    const position = geometry.getAttribute('position');
    const before = geometry.getAttribute('uv');
    // Эмулируем ShapeGeometry: UV равны локальным координатам вершины в метрах.
    for (let i = 0; i < before.count; i += 1) {
      before.setXY(i, position.getX(i), position.getY(i));
    }
    fitShapeUv(geometry);
    const uv = geometry.getAttribute('uv');
    let minU = Number.POSITIVE_INFINITY;
    let maxU = Number.NEGATIVE_INFINITY;
    let minV = Number.POSITIVE_INFINITY;
    let maxV = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < uv.count; i += 1) {
      minU = Math.min(minU, uv.getX(i));
      maxU = Math.max(maxU, uv.getX(i));
      minV = Math.min(minV, uv.getY(i));
      maxV = Math.max(maxV, uv.getY(i));
    }
    expect(minU).toBeCloseTo(0, 5);
    expect(maxU).toBeCloseTo(1, 5);
    expect(minV).toBeCloseTo(0, 5);
    expect(maxV).toBeCloseTo(1, 5);
  });
});
