import { Group, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ContactShadows } from '../src/game/scene/contactShadows';
import { SQUARE } from '../src/data/plots';
import { groundHeightAt, terrainHeightAt } from '../src/game/world/heightfield';

function instancePosition(mesh: ContactShadows, index: number): Vector3 {
  const matrix = new Matrix4();
  mesh.mesh.getMatrixAt(index, matrix);
  return new Vector3().setFromMatrixPosition(matrix);
}

function instanceScale(mesh: ContactShadows, index: number): number {
  const matrix = new Matrix4();
  mesh.mesh.getMatrixAt(index, matrix);
  return new Vector3().setFromMatrixScale(matrix).x;
}

describe('контактные тени', () => {
  it('ставят пятно на землю под персонажем и приземляют его на площади', () => {
    const actor = new Group();
    actor.position.set(SQUARE.x, groundHeightAt(SQUARE.x, SQUARE.z), SQUARE.z);
    const shadows = new ContactShadows([{ object: actor, radius: 0.5 }]);
    expect(shadows.mesh.count).toBe(1);
    const position = instancePosition(shadows, 0);
    expect(position.x).toBeCloseTo(SQUARE.x, 5);
    expect(position.z).toBeCloseTo(SQUARE.z, 5);
    expect(position.y).toBeGreaterThan(terrainHeightAt(SQUARE.x, SQUARE.z) + 0.08);
    expect(position.y).toBeLessThan(groundHeightAt(SQUARE.x, SQUARE.z) + 0.12);
    expect(instanceScale(shadows, 0)).toBeGreaterThan(0.5);
    shadows.dispose();
  });

  it('прячет пятно в прыжке и обновляет его при движении', () => {
    const actor = new Group();
    actor.position.set(10, groundHeightAt(10, -40), -40);
    const shadows = new ContactShadows([{ object: actor, radius: 0.6 }]);
    const before = instanceScale(shadows, 0);
    actor.position.set(12, groundHeightAt(12, -44) + 1.4, -44);
    shadows.update();
    expect(instanceScale(shadows, 0)).toBe(0);
    actor.position.set(12, groundHeightAt(12, -44), -44);
    shadows.update();
    expect(instancePosition(shadows, 0).x).toBeCloseTo(12, 5);
    expect(instanceScale(shadows, 0)).toBeCloseTo(before, 2);
    shadows.dispose();
  });
});
