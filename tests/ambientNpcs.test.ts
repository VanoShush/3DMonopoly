import { describe, expect, it } from 'vitest';
import {
  AMBIENT_NPCS,
  AMBIENT_NPC_BY_ID,
  nextAmbientLine,
} from '../src/data/ambientNpcs';
import { NPCS } from '../src/data/npcs';
import { PLOT_DEFS, plotAabb } from '../src/data/plots';

describe('именные NPC', () => {
  it('шесть уникальных NPC с 2–3 непустыми репликами', () => {
    expect(AMBIENT_NPCS.map((npc) => npc.id).sort()).toEqual([
      'egor', 'fedor', 'klava', 'liza', 'semyon', 'tikhon',
    ]);
    expect(AMBIENT_NPC_BY_ID.size).toBe(6);
    for (const npc of AMBIENT_NPCS) {
      expect(npc.name.length).toBeGreaterThan(1);
      expect(npc.role.length).toBeGreaterThan(2);
      expect(npc.lines.length).toBeGreaterThanOrEqual(2);
      expect(npc.lines.length).toBeLessThanOrEqual(3);
      for (const line of npc.lines) {
        expect(line.trim().length).toBeGreaterThan(8);
        expect(line.length).toBeLessThanOrEqual(140);
      }
      expect(npc.radius).toBeGreaterThanOrEqual(2.4);
      expect(npc.radius).toBeLessThanOrEqual(3);
    }
  });

  it('реплики листаются по кругу, без текущей — с нулевой', () => {
    expect(nextAmbientLine(undefined, 3)).toBe(0);
    expect(nextAmbientLine(null, 3)).toBe(0);
    expect(nextAmbientLine(0, 3)).toBe(1);
    expect(nextAmbientLine(1, 3)).toBe(2);
    expect(nextAmbientLine(2, 3)).toBe(0);
    expect(nextAmbientLine(0, 0)).toBe(0);
  });

  it('стоят в деревне, вне участков и не наезжают на сюжетных NPC', () => {
    for (const npc of AMBIENT_NPCS) {
      expect(npc.x).toBeGreaterThan(-112);
      expect(npc.x).toBeLessThan(60);
      expect(npc.z).toBeGreaterThan(-100);
      expect(npc.z).toBeLessThan(100);
      for (const plot of PLOT_DEFS) {
        const box = plotAabb(plot);
        const inside =
          npc.x > box.minX - 0.4 &&
          npc.x < box.maxX + 0.4 &&
          npc.z > box.minZ - 0.4 &&
          npc.z < box.maxZ + 0.4;
        expect(inside, `${npc.id} внутри участка ${plot.id}`).toBe(false);
      }
    }
    for (const npc of AMBIENT_NPCS) {
      for (const other of AMBIENT_NPCS) {
        if (npc === other) continue;
        const distance = Math.hypot(npc.x - other.x, npc.z - other.z);
        expect(distance).toBeGreaterThan((npc.radius + other.radius) * 0.75);
      }
      for (const story of NPCS) {
        const distance = Math.hypot(npc.x - story.x, npc.z - story.z);
        expect(distance, `${npc.id} ↔ ${story.id}`).toBeGreaterThan(4.5);
      }
    }
  });
});
