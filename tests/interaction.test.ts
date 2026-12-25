import { describe, expect, it } from 'vitest';
import { AMBIENT_NPCS } from '../src/data/ambientNpcs';
import { NPCS } from '../src/data/npcs';
import { PLOT_DEFS, SQUARE, SPAWN_POSITION } from '../src/data/plots';
import type { PlotState } from '../src/data/types';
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
