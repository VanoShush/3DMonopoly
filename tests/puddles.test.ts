import { Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createPuddles, isInsidePuddle } from '../src/game/scene/puddles';
import { createRoads, roadTopOffsetAt } from '../src/game/scene/roads';
import { ROADS } from '../src/data/world';
import { groundHeightAt } from '../src/game/world/heightfield';

describe('лужи и дорожное полотно', () => {
  it('roadTopOffsetAt различает полотно, обочину и грунт', () => {
    const road = ROADS[0];
    const [ax, az] = road.points[1];
    const [bx, bz] = road.points[2];
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    expect(roadTopOffsetAt(mx, mz)).toBeCloseTo(0.06, 6);
    expect(roadTopOffsetAt(mx + 200, mz + 200)).toBe(0);
  });

  it('полотно дороги обращено нормалью вверх и склеено по видам покрытия', () => {
    const roads = createRoads();
    const names = roads.group.children.map((child) => child.name);
    expect(names).toEqual(
      expect.arrayContaining(['road-road', 'road-road-shoulder', 'road-lane', 'road-dirt']),
    );
    const dirt = roads.group.getObjectByName('road-dirt') as Mesh;
    const normal = dirt.geometry.getAttribute('normal');
    const n = new Vector3(normal.getX(0), normal.getY(0), normal.getZ(0));
    expect(n.y).toBeGreaterThan(0.5);
    expect((dirt.material as MeshStandardMaterial).roughnessMap).toBeTruthy();
    expect((dirt.material as MeshStandardMaterial).normalMap).toBeTruthy();
  });

  it('лужи собраны в один меш с низкой шероховатостью и нормалью вверх', () => {
    const puddles = createPuddles();
    const mesh = puddles.group.getObjectByName('puddles-mesh') as Mesh;
    expect(mesh).toBeInstanceOf(Mesh);
    expect(puddles.group.children.length).toBe(1);
    const material = mesh.material as MeshStandardMaterial;
    expect(material.roughness).toBeLessThan(0.15);
    expect(material.normalMap).toBeTruthy();
    expect(material.metalness).toBeGreaterThan(0.5);
    expect(material.userData.envIntensity).toBeGreaterThan(0);
    expect(material.transparent).toBe(true);
    expect(puddles.spots.length).toBeGreaterThanOrEqual(10);

    // Первый треугольник смотрит вверх (нормаль +Y).
    const normal = mesh.geometry.getAttribute('normal');
    const n = new Vector3(normal.getX(0), normal.getY(0), normal.getZ(0));
    expect(n.y).toBeGreaterThan(0.5);
    // Все вершины лежат выше рельефа, но не выше 10 см над ним.
    const position = mesh.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i += 7) {
      const x = position.getX(i);
      const y = position.getY(i);
      const z = position.getZ(i);
      expect(y).toBeGreaterThan(groundHeightAt(x, z) - 0.001);
      expect(y - groundHeightAt(x, z)).toBeLessThan(0.1);
    }
    puddles.update(0.016);
    expect(material.normalMap!.offset.x).toBeGreaterThan(0);
  });

  it('isInsidePuddle определяет попадание в эллипс', () => {
    // При rotation = 0 длинная полуось rx направлена вдоль +Z.
    const spot = { x: 10, z: 20, y: 0, rx: 2, rz: 1, rotation: 0 };
    expect(isInsidePuddle(spot, 10, 20)).toBe(0);
    expect(isInsidePuddle(spot, 10, 21.5)).toBeLessThan(1);
    expect(isInsidePuddle(spot, 10, 22.5)).toBeGreaterThan(1);
    expect(isInsidePuddle(spot, 11.5, 20)).toBeGreaterThan(1);
    // Поворот на 90° разворачивает длинную полуось вдоль +X.
    expect(isInsidePuddle({ ...spot, rotation: Math.PI / 2 }, 11.5, 20)).toBeCloseTo(0.5625, 5);
    expect(isInsidePuddle({ ...spot, rotation: Math.PI / 2 }, 10, 21.5)).toBeGreaterThan(1);
  });
});
