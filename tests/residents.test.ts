import { describe, expect, it } from 'vitest';
import { BOARD_DEFS } from '../src/data/boards';
import {
  DISTRICTS,
  DISTRICT_DEFS,
  INVITE_NPCS,
  RESIDENTS,
  RESIDENT_NAMES,
  inviteNpcById,
  residentsOfDistrict,
} from '../src/data/residents';
import { WORLD_BOUNDS } from '../src/data/world';

describe('жители и районы 1.2', () => {
  it('27 фоновых жителей, по районам 11/8/8, имена уникальны', () => {
    expect(RESIDENTS).toHaveLength(27);
    expect(residentsOfDistrict('square')).toHaveLength(11);
    expect(residentsOfDistrict('west')).toHaveLength(8);
    expect(residentsOfDistrict('river')).toHaveLength(8);
    expect(new Set(RESIDENT_NAMES).size).toBe(27);
    expect(new Set(RESIDENTS.map((r) => r.id)).size).toBe(27);
    for (const resident of RESIDENTS) {
      expect(resident.wander.length).toBeGreaterThan(1);
      expect(resident.home.x).toBeGreaterThan(WORLD_BOUNDS.minX);
      expect(resident.home.x).toBeLessThan(WORLD_BOUNDS.maxX);
      expect(resident.home.z).toBeGreaterThan(WORLD_BOUNDS.minZ);
      expect(resident.home.z).toBeLessThan(WORLD_BOUNDS.maxZ);
    }
  });

  it('реестр приглашаемых: 6 именных + 27 фоновых = 33', () => {
    expect(INVITE_NPCS).toHaveLength(33);
    expect(INVITE_NPCS.filter((npc) => npc.kind === 'named')).toHaveLength(6);
    expect(INVITE_NPCS.filter((npc) => npc.kind === 'resident')).toHaveLength(27);
    expect(inviteNpcById('klava')?.name).toBe('Клава');
    expect(inviteNpcById('res-0')?.kind).toBe('resident');
    expect(inviteNpcById('nope')).toBeUndefined();
    expect(new Set(INVITE_NPCS.map((npc) => npc.name)).size).toBe(33);
  });

  it('у каждого района есть маршруты, домики, доска и жители', () => {
    for (const district of DISTRICTS) {
      const def = DISTRICT_DEFS[district];
      expect(def.routes.length).toBeGreaterThan(0);
      expect(def.routes.every((route) => route.length > 1)).toBe(true);
      expect(def.houses.length).toBeGreaterThanOrEqual(2);
      expect(def.residentIds.length).toBeGreaterThan(0);
      expect(BOARD_DEFS[def.boardId].id).toBe(def.boardId);
    }
  });
});
