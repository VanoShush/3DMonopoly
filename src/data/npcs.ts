import { CHIEF_PROMOTER_ID } from './promoterTalk';
import type { Character } from './types';
import { STORY_NPC_ANCHORS } from './villageLayout';

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  character: Character;
  x: number;
  z: number;
  yaw: number;
  shirt: number;
  hair: number;
}

const ANCHORS = STORY_NPC_ANCHORS;

export const NPCS: NpcDef[] = [
  {
    id: 'nikita',
    name: 'Никита',
    role: 'Сторож мастерской',
    character: 'male',
    x: ANCHORS.nikita.x,
    z: ANCHORS.nikita.z,
    yaw: ANCHORS.nikita.yaw,
    shirt: 0x6f7f5f,
    hair: 0xb8b8b8,
  },
  {
    id: 'marina',
    name: 'Марина',
    role: 'Помощница мэра',
    character: 'female',
    x: ANCHORS.marina.x,
    z: ANCHORS.marina.z,
    yaw: ANCHORS.marina.yaw,
    shirt: 0xa84f3d,
    hair: 0x4a2f22,
  },
  {
    id: 'cafe_clerk',
    name: 'Ольга',
    role: 'Клерк кафе',
    character: 'female',
    x: ANCHORS.cafe_clerk.x,
    z: ANCHORS.cafe_clerk.z,
    yaw: ANCHORS.cafe_clerk.yaw,
    shirt: 0xd7a24a,
    hair: 0x6b4428,
  },
  {
    id: 'hotel_clerk',
    name: 'Пётр',
    role: 'Клерк отеля',
    character: 'male',
    x: ANCHORS.hotel_clerk.x,
    z: ANCHORS.hotel_clerk.z,
    yaw: ANCHORS.hotel_clerk.yaw,
    shirt: 0x3f5f79,
    hair: 0x3b2a20,
  },
  {
    id: CHIEF_PROMOTER_ID,
    name: 'Гоша',
    role: 'Главный промоутер',
    character: 'male',
    x: ANCHORS.promoter_chief.x,
    z: ANCHORS.promoter_chief.z,
    yaw: ANCHORS.promoter_chief.yaw,
    shirt: 0x3d8b8a,
    hair: 0x3a2a20,
  },
];
