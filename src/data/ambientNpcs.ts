export type AmbientNpcId = 'klava' | 'egor' | 'semyon' | 'tikhon' | 'liza' | 'fedor';

export type AmbientAccessory =
  | 'kerchief'
  | 'beard'
  | 'rod'
  | 'staff'
  | 'strawHat'
  | 'apron';

export interface AmbientLook {
  build: 'slim' | 'stout' | 'tall';
  shirt: number;
  pants: number;
  hair: number;
  skin: number;
  accessory: AmbientAccessory;
}

export interface AmbientNpcDef {
  id: AmbientNpcId;
  name: string;
  role: string;
  x: number;
  z: number;
  yaw: number;
  radius: number;
  look: AmbientLook;
  lines: string[];
}

export const AMBIENT_NPCS: AmbientNpcDef[] = [
  {
    id: 'klava',
    name: 'Клава',
    role: 'торговка',
    x: -9.4,
    z: -74.4,
    yaw: 2.35,
    radius: 2.9,
    look: {
      build: 'stout',
      shirt: 0xef7d6a,
      pants: 0x6e452c,
      hair: 0x6b3b22,
      skin: 0xf2c9a0,
      accessory: 'kerchief',
    },
    lines: [
      'Овощи свежие, с грядки! Покупатели нынче привередливые, но берут.',
      'Слышала, на западной улице новый дом ставят. Деревня растёт!',
      'К обеду всё разберут, так что выбирайте, пока есть.',
    ],
  },
  {
    id: 'egor',
    name: 'Егор',
    role: 'староста',
    x: -2.2,
    z: -80.4,
    yaw: 0.15,
    radius: 2.8,
    look: {
      build: 'tall',
      shirt: 0x2fa7a0,
      pants: 0x3d3a35,
      hair: 0x8d8d8d,
      skin: 0xe8b98d,
      accessory: 'beard',
    },
    lines: [
      'Порядок в деревне — прежде всего. Доска объявлений всегда актуальна.',
      'Налоги собираем вовремя, зато и дороги чинятся, и фонари горят.',
      'Ты, я вижу, человек хозяйственный. Держи площадь в чистоте.',
    ],
  },
  {
    id: 'semyon',
    name: 'Семён',
    role: 'рыбак',
    x: -36.4,
    z: 94.1,
    yaw: 1.2,
    radius: 2.8,
    look: {
      build: 'slim',
      shirt: 0x4f7fa8,
      pants: 0x4a5a66,
      hair: 0x4c4038,
      skin: 0xe3b185,
      accessory: 'rod',
    },
    lines: [
      'Клёв сегодня вялый. То ли дело к вечеру — поплавок так и пляшет.',
      'Озеро кормит и деревню, и уток. Главное — сетей лишних не ставить.',
      'Погода шепчет: к утру туман с воды поднимется.',
    ],
  },
  {
    id: 'tikhon',
    name: 'Тихон',
    role: 'пастух',
    x: -88.2,
    z: 34.4,
    yaw: 0.4,
    radius: 3,
    look: {
      build: 'stout',
      shirt: 0xd9c08c,
      pants: 0x5b4a36,
      hair: 0x9a8f7a,
      skin: 0xdfae82,
      accessory: 'staff',
    },
    lines: [
      'Овечки — народ спокойный, лишь бы трава была сочная да загон крепкий.',
      'На дальних лугах трава по пояс. Самое время стадо перегонять.',
      'Пёс мой двор сторожит, а я за стадом приглядываю.',
    ],
  },
  {
    id: 'liza',
    name: 'Лиза',
    role: 'садовница',
    x: -16.4,
    z: -43.8,
    yaw: 1.55,
    radius: 2.6,
    look: {
      build: 'slim',
      shirt: 0x8fbf6a,
      pants: 0x7a5c3e,
      hair: 0x9e5a2a,
      skin: 0xf4d0aa,
      accessory: 'strawHat',
    },
    lines: [
      'Клумбы любят руки, а не спешку. Поливаю утром и вечером.',
      'В этом сезоне бархатцы удались на славу — смотрите, какие яркие!',
      'Если увидите бабочек, знайте: это мои цветы их приманили.',
    ],
  },
  {
    id: 'fedor',
    name: 'Фёдор',
    role: 'мастеровой',
    x: -65.8,
    z: -81.8,
    yaw: 1.05,
    radius: 2.9,
    look: {
      build: 'tall',
      shirt: 0xa86b42,
      pants: 0x4e3b2b,
      hair: 0x3a2c22,
      skin: 0xddab7c,
      accessory: 'apron',
    },
    lines: [
      'Инструмент любит порядок. Молоток, пила, рубанок — всё под рукой.',
      'Мастерскую деда подлатать — святое дело, тут каждая доска помнит хозяина.',
      'Стройка спорится, когда доски сухие, а руки твёрдые.',
    ],
  },
];

export const AMBIENT_NPC_BY_ID: Map<string, AmbientNpcDef> = new Map(
  AMBIENT_NPCS.map((npc) => [npc.id, npc]),
);

export function nextAmbientLine(
  current: number | null | undefined,
  count: number,
): number {
  if (count <= 0) return 0;
  if (typeof current !== 'number' || current < 0) return 0;
  return (Math.floor(current) + 1) % count;
}
