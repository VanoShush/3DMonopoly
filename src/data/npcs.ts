import type { Character } from './types';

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

export const NPCS: NpcDef[] = [
  {
    id: 'nikita',
    name: 'Никита',
    role: 'Сторож мастерской',
    character: 'male',
    x: -9,
    z: -76,
    yaw: Math.PI * 0.15,
    shirt: 0x6f7f5f,
    hair: 0xb8b8b8,
  },
  {
    id: 'marina',
    name: 'Марина',
    role: 'Помощница мэра',
    character: 'female',
    x: 12,
    z: -101,
    yaw: Math.PI,
    shirt: 0xa84f3d,
    hair: 0x4a2f22,
  },
  {
    id: 'cafe_clerk',
    name: 'Ольга',
    role: 'Клерк кафе',
    character: 'female',
    x: 20,
    z: -84,
    yaw: Math.PI * 0.8,
    shirt: 0xd7a24a,
    hair: 0x6b4428,
  },
  {
    id: 'hotel_clerk',
    name: 'Пётр',
    role: 'Клерк отеля',
    character: 'male',
    x: 4,
    z: -78,
    yaw: Math.PI * 1.15,
    shirt: 0x3f5f79,
    hair: 0x3b2a20,
  },
];
