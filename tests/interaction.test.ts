import { describe, expect, it } from 'vitest';
import { AMBIENT_NPCS } from '../src/data/ambientNpcs';
import { NPCS } from '../src/data/npcs';
import { PLOT_DEFS, SQUARE, SPAWN_POSITION } from '../src/data/plots';
import { QUEST_LANDMARKS } from '../src/data/questTargets';
import type { PlotState } from '../src/data/types';
import { BRIDGE } from '../src/data/world';
import { computeNearby, sameNearby } from '../src/systems/interaction';

function emptyPlots(): Record<string, PlotState> {
  const plots: Record<string, PlotState> = {};
  for (const plot of PLOT_DEFS) {
    plots[plot.id] = {
      id: plot.id,
      ownerId: null,
      business: null,
      listedPrice: null,
    };
  }
  return plots;
}

function near(x: number, z: number, stage = 3): ReturnType<typeof computeNearby> {
  return computeNearby({
    x,
    z,
    plots: emptyPlots(),
    questStage: stage,
    workshopChoice: 'restore',
  });
}

describe('computeNearby с именными NPC', () => {
  it('выбирает ближайшего именного NPC с подписью «поговорить»', () => {
    for (const npc of AMBIENT_NPCS) {
      const result = near(npc.x + 0.6, npc.z);
      expect(result?.kind).toBe('ambientNpc');
      expect(result?.npcId).toBe(npc.id);
      expect(result?.label).toBe(`${npc.name} · поговорить`);
    }
  });

  it('sameNearby учитывает npcId', () => {
    const klava = { kind: 'ambientNpc' as const, npcId: 'klava', label: 'Клава · поговорить' };
    const egor = { kind: 'ambientNpc' as const, npcId: 'egor', label: 'Егор · поговорить' };
    expect(sameNearby(klava, { ...klava })).toBe(true);
    expect(sameNearby(klava, { ...egor, label: klava.label })).toBe(false);
    expect(sameNearby(klava, egor)).toBe(false);
    expect(sameNearby(klava, null)).toBe(false);
  });

  it('сюжетные кандидаты и спавн не сломаны', () => {
    const nikita = NPCS.find((npc) => npc.id === 'nikita')!;
    expect(near(nikita.x, nikita.z, 0)).toMatchObject({ kind: 'nikita' });
    const marina = NPCS.find((npc) => npc.id === 'marina')!;
    expect(near(marina.x + 1, marina.z)).toMatchObject({ kind: 'marina' });
    const spawn = near(SPAWN_POSITION.x, SPAWN_POSITION.z);
    expect(spawn === null || spawn.kind !== 'ambientNpc').toBe(true);
  });
});

describe('цели квестов-путешествий', () => {
  it('меняет подпись именного NPC для активного квеста', () => {
    const semyon = AMBIENT_NPCS.find((npc) => npc.id === 'semyon')!;
    expect(near(semyon.x + 0.5, semyon.z, 5)).toMatchObject({
      kind: 'ambientNpc',
      npcId: 'semyon',
      label: 'Семён · рассказать о заведении',
    });
    expect(near(semyon.x + 0.5, semyon.z, 6)?.label).toBe('Семён · поговорить');
    const fedor = AMBIENT_NPCS.find((npc) => npc.id === 'fedor')!;
    expect(near(fedor.x, fedor.z + 0.5, 9)?.label).toBe('Фёдор · спросить совета');
  });

  it('добавляет ориентир только для активного квеста', () => {
    expect(near(BRIDGE.x, BRIDGE.z, 4)).toMatchObject({
      kind: 'landmark',
      landmarkId: 'bridge',
      label: 'Мост через реку · перейти',
    });
    expect(near(BRIDGE.x, BRIDGE.z, 5)).toBeNull();
    expect(near(QUEST_LANDMARKS.mill.x, QUEST_LANDMARKS.mill.z, 7)).toMatchObject({
      kind: 'landmark',
      landmarkId: 'mill',
    });
    expect(near(QUEST_LANDMARKS.lookout.x, QUEST_LANDMARKS.lookout.z, 8)).toMatchObject({
      kind: 'landmark',
      landmarkId: 'lookout',
    });
  });

  it('sameNearby учитывает landmarkId', () => {
    const bridge = { kind: 'landmark' as const, landmarkId: 'bridge', label: 'Мост через реку · перейти' };
    const mill = { kind: 'landmark' as const, landmarkId: 'mill', label: bridge.label };
    expect(sameNearby(bridge, { ...bridge })).toBe(true);
    expect(sameNearby(bridge, mill)).toBe(false);
  });
});
