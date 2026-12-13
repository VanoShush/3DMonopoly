import { NearestFilter } from 'three';
import { describe, expect, it } from 'vitest';
import { toonGradient } from '../src/game/scene/materials';

describe('toon materials', () => {
  it('builds a three-step gradient texture', () => {
    const texture = toonGradient();
    expect(texture.image.width).toBe(3);
    expect(texture.image.height).toBe(1);
    expect(Array.from(texture.image.data as Uint8Array)).toEqual([
      90, 170, 255,
    ]);
    expect(texture.magFilter).toBe(NearestFilter);
    expect(texture.minFilter).toBe(NearestFilter);
    expect(texture.generateMipmaps).toBe(false);
  });
});
