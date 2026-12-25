import { describe, expect, it } from 'vitest';
import { Box3, Group, Mesh } from 'three';
import { AMBIENT_NPCS } from '../src/data/ambientNpcs';
import {
  createAmbientNpcModel,
  npcIdlePose,
} from '../src/game/scene/ambientNpcs';

describe('модели именных NPC', () => {
  it('npcIdlePose возвращает конечные значения в допустимых диапазонах', () => {
    for (let t = 0; t < 24; t += 0.37) {
      for (const phase of [0, 1.1, 2.5, 4.2]) {
        const pose = npcIdlePose(t, phase);
        expect(Number.isFinite(pose.bob)).toBe(true);
        expect(pose.bob).toBeGreaterThanOrEqual(0);
        expect(pose.bob).toBeLessThanOrEqual(1);
        expect(Math.abs(pose.headYaw)).toBeLessThan(0.6);
        expect(pose.gesture).toBeGreaterThanOrEqual(0);
        expect(pose.gesture).toBeLessThanOrEqual(1);
      }
    }
  });

  it('каждый NPC собирается в группу с мешами, вершинными цветами и ростом ~2 м', () => {
    for (const def of AMBIENT_NPCS) {
      const model = createAmbientNpcModel(def);
      expect(model).toBeInstanceOf(Group);
      const meshes: Mesh[] = [];
      model.traverse((object) => {
        if ((object as Mesh).isMesh) meshes.push(object as Mesh);
      });
      expect(meshes.length, def.id).toBeGreaterThanOrEqual(4);
      for (const mesh of meshes) {
        expect(mesh.geometry.getAttribute('color'), def.id).toBeTruthy();
      }
      model.updateMatrixWorld(true);
      const box = new Box3().setFromObject(model);
      const height = box.max.y - box.min.y;
      expect(height, def.id).toBeGreaterThan(1.9);
      expect(height, def.id).toBeLessThan(3.2);
      expect(Math.abs(box.min.y), def.id).toBeLessThan(0.4);
    }
  });

  it('у всех шести NPC разные аксессуары ремесла', () => {
    expect(new Set(AMBIENT_NPCS.map((npc) => npc.look.accessory)).size).toBe(6);
  });
});
