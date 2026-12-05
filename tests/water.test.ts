import { Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createWater } from '../src/game/scene/water';

describe('Вода', () => {
  it('лента реки обращена вверх и видна с берега', () => {
    const water = createWater();
    const river = water.group.getObjectByName('river-water');
    expect(river).toBeInstanceOf(Mesh);

    const normals = (river as Mesh).geometry.getAttribute('normal');
    expect(normals).toBeDefined();
    const normal = new Vector3(
      normals.getX(0),
      normals.getY(0),
      normals.getZ(0),
    );
    expect(normal.y).toBeGreaterThan(0.9);
  });
});
