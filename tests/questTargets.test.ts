import { describe, expect, it } from 'vitest';
import { AMBIENT_NPC_BY_ID } from '../src/data/ambientNpcs';
import { NPCS } from '../src/data/npcs';
import { WORKSHOP_POSITION } from '../src/data/plots';
import { QUEST_LANDMARKS, questTarget } from '../src/data/questTargets';
import { BRIDGE, VIEWPOINT_POSITION, WINDMILL_POSITION } from '../src/data/world';

describe('цели квестов', () => {
  it('ведёт к Никите и мастерской на первых квестах', () => {
    const nikita = NPCS.find((npc) => npc.id === 'nikita')!;
    expect(questTarget('letter')).toMatchObject({
      kind: 'npc',
      id: 'nikita',
      x: nikita.x,
      z: nikita.z,
      markerHeight: 3.15,
    });
    expect(questTarget('inheritance')).toMatchObject({
      kind: 'workshop',
      x: WORKSHOP_POSITION.x,
      z: WORKSHOP_POSITION.z,
      markerHeight: 9.2,
    });
  });

  it('ведёт к именным NPC путешествий', () => {
    const semyon = AMBIENT_NPC_BY_ID.get('semyon')!;
    expect(questTarget('fisherman')).toMatchObject({
      kind: 'ambientNpc',
      id: 'semyon',
      x: semyon.x,
      z: semyon.z,
      interactLabel: 'рассказать о заведении',
    });
    expect(questTarget('shepherd')).toMatchObject({ kind: 'ambientNpc', id: 'tikhon' });
    expect(questTarget('handyman')).toMatchObject({
      kind: 'ambientNpc',
      id: 'fedor',
      interactLabel: 'спросить совета',
    });
  });

  it('ставит ориентиры на мост, мельницу и смотровую площадку', () => {
    expect(questTarget('bridge')).toMatchObject({
      kind: 'landmark',
      id: 'bridge',
      x: BRIDGE.x,
      z: BRIDGE.z,
    });
    expect(questTarget('mill')).toMatchObject({
      kind: 'landmark',
      id: 'mill',
      x: WINDMILL_POSITION.x,
      z: WINDMILL_POSITION.z,
    });
    expect(questTarget('lookout')).toMatchObject({
      kind: 'landmark',
      id: 'lookout',
      x: VIEWPOINT_POSITION.x,
      z: VIEWPOINT_POSITION.z,
    });
    expect(QUEST_LANDMARKS.mill.x).toBe(-112);
    expect(QUEST_LANDMARKS.lookout.radius).toBe(6);
  });

  it('не ставит маркер для участков и капитала', () => {
    for (const id of ['first_deal', 'specialty', 'second_business', 'tycoon']) {
      const target = questTarget(id);
      expect(target?.x).toBeUndefined();
      expect(['plot', 'none']).toContain(target?.kind);
    }
    expect(questTarget(undefined)).toBeNull();
    expect(questTarget('unknown')).toBeNull();
  });
});
