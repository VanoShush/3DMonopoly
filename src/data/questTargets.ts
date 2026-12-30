import { AMBIENT_NPC_BY_ID } from './ambientNpcs';
import { NPCS } from './npcs';
import { WORKSHOP_POSITION } from './plots';
import { BRIDGE, VIEWPOINT_POSITION, WINDMILL_POSITION } from './world';

export type QuestTargetKind =
  | 'npc'
  | 'ambientNpc'
  | 'landmark'
  | 'workshop'
  | 'plot'
  | 'none';

export interface QuestTarget {
  kind: QuestTargetKind;
  id?: string;
  x?: number;
  z?: number;
  markerHeight?: number;
  title?: string;
  /** Для ambientNpc — продолжение подписи после «Имя · »; для landmark — полная подпись. */
  interactLabel?: string;
}

export interface QuestLandmarkDef {
  id: 'bridge' | 'mill' | 'lookout';
  title: string;
  x: number;
  z: number;
  radius: number;
  markerHeight: number;
  interactLabel: string;
  flavor: string;
}

export const QUEST_LANDMARKS: Record<'bridge' | 'mill' | 'lookout', QuestLandmarkDef> = {
  bridge: {
    id: 'bridge',
    title: 'Мост через реку',
    x: BRIDGE.x,
    z: BRIDGE.z,
    radius: 8,
    markerHeight: 6.5,
    interactLabel: 'Мост через реку · перейти',
    flavor:
      'Широкий настил моста чуть покачивается, под ним шумит река. За переправой начинается восточная улица.',
  },
  mill: {
    id: 'mill',
    title: 'Ветряная мельница',
    x: WINDMILL_POSITION.x,
    z: WINDMILL_POSITION.z,
    radius: 8,
    markerHeight: 11.5,
    interactLabel: 'Ветряная мельница · осмотреть',
    flavor:
      'Старые крылья мельницы мерно скрипят на ветру. Отсюда видно полдеревни — и ваши будущие владения.',
  },
  lookout: {
    id: 'lookout',
    title: 'Смотровая площадка',
    x: VIEWPOINT_POSITION.x,
    z: VIEWPOINT_POSITION.z,
    radius: 6,
    markerHeight: 5.5,
    interactLabel: 'Смотровая площадка · полюбоваться видом',
    flavor:
      'С холма открывается вся долина: озеро, река, черепичные крыши и площадь с ратушей.',
  },
};

const QUEST_TARGETS: Record<string, QuestTarget> = (() => {
  const targets: Record<string, QuestTarget> = {};
  const nikita = NPCS.find((npc) => npc.id === 'nikita');
  if (nikita) {
    targets.letter = {
      kind: 'npc',
      id: 'nikita',
      x: nikita.x,
      z: nikita.z,
      markerHeight: 3.15,
      title: 'Никита',
    };
  }
  targets.inheritance = {
    kind: 'workshop',
    x: WORKSHOP_POSITION.x,
    z: WORKSHOP_POSITION.z,
    markerHeight: 9.2,
    title: 'Мастерская',
  };
  const npcTargets: Array<[string, string, string]> = [
    ['fisherman', 'semyon', 'рассказать о заведении'],
    ['shepherd', 'tikhon', 'рассказать о заведении'],
    ['handyman', 'fedor', 'спросить совета'],
  ];
  for (const [questId, npcId, interactLabel] of npcTargets) {
    const npc = AMBIENT_NPC_BY_ID.get(npcId);
    if (!npc) continue;
    targets[questId] = {
      kind: 'ambientNpc',
      id: npcId,
      x: npc.x,
      z: npc.z,
      markerHeight: 3.2,
      title: npc.name,
      interactLabel,
    };
  }
  for (const landmark of Object.values(QUEST_LANDMARKS)) {
    targets[landmark.id] = {
      kind: 'landmark',
      id: landmark.id,
      x: landmark.x,
      z: landmark.z,
      markerHeight: landmark.markerHeight,
      title: landmark.title,
      interactLabel: landmark.interactLabel,
    };
  }
  targets.first_deal = { kind: 'plot' };
  targets.specialty = { kind: 'plot' };
  targets.second_business = { kind: 'plot' };
  targets.tycoon = { kind: 'none' };
  return targets;
})();

export function questTarget(questId: string | undefined): QuestTarget | null {
  if (!questId) return null;
  return QUEST_TARGETS[questId] ?? null;
}
