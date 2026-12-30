export const QUEST_STAGE_TALK_NIKITA = 0;
export const QUEST_STAGE_WORKSHOP = 1;
export const QUEST_STAGE_BUY_PLOT = 2;
export const QUEST_STAGE_SPECIALTY = 3;
export const QUEST_STAGE_BRIDGE = 4;
export const QUEST_STAGE_FISHERMAN = 5;
export const QUEST_STAGE_SHEPHERD = 6;
export const QUEST_STAGE_MILL = 7;
export const QUEST_STAGE_LOOKOUT = 8;
export const QUEST_STAGE_HANDYMAN = 9;
export const QUEST_STAGE_SECOND_BUSINESS = 10;
export const QUEST_STAGE_CAPITAL = 11;
export const QUEST_STAGE_DONE = 12;

export interface QuestDef {
  id: string;
  title: string;
  description: string;
  objective: string;
  rewardText: string;
}

export const QUESTS: QuestDef[] = [
  {
    id: 'letter',
    title: 'Письмо из Тихого Ключа',
    description: 'Поговорите с Никитой на центральной площади.',
    objective: 'Найдите Никиту у площади',
    rewardText: '$1 000',
  },
  {
    id: 'inheritance',
    title: 'Наследство',
    description: 'Осмотрите мастерскую деда и решите, что с ней делать.',
    objective: 'Подойдите к мастерской',
    rewardText: 'Комната или $800',
  },
  {
    id: 'first_deal',
    title: 'Первая сделка',
    description: 'Купите любой участок у деревни.',
    objective: 'Купите участок',
    rewardText: '$700 + бесплатная лицензия у Марины',
  },
  {
    id: 'specialty',
    title: 'Свежий хлеб или вечерний свет',
    description:
      'Марина на площади выдаст лицензию, а на своём участке постройте пекарню или бар — деревне нужна новая точка притяжения.',
    objective: 'Получите лицензию у Марины и постройте пекарню или бар',
    rewardText: '$1 200',
  },
  {
    id: 'bridge',
    title: 'На тот берег',
    description: 'За рекой тоже живут люди. Перейдите мост и посмотрите, чем живёт восточная улица.',
    objective: 'Перейдите мост через реку',
    rewardText: '$350',
  },
  {
    id: 'fisherman',
    title: 'Рыбацкий причал',
    description: 'Рыбаки с озера ещё не знают о вашем заведении. Навестите Семёна на причале.',
    objective: 'Навестите Семёна на причале у озера',
    rewardText: '$400',
  },
  {
    id: 'shepherd',
    title: 'Пастуший совет',
    description: 'Тихон пасёт овец на дальних лугах. Расскажите ему о новой точке в деревне.',
    objective: 'Поговорите с Тихоном у загона на лугах',
    rewardText: '$400',
  },
  {
    id: 'mill',
    title: 'Крылья старой мельницы',
    description: 'На западном холме всё ещё машет крыльями старая мельница. Дойдите до неё и осмотритесь.',
    objective: 'Дойдите до ветряной мельницы на западном холме',
    rewardText: '$400',
  },
  {
    id: 'lookout',
    title: 'Вид с холма',
    description: 'Говорят, со смотровой площадки видна вся долина. Поднимитесь и проверьте сами.',
    objective: 'Поднимитесь на смотровую площадку',
    rewardText: '$450',
  },
  {
    id: 'handyman',
    title: 'Слово мастера',
    description: 'Фёдор, мастеровой с западного холма, плохого не посоветует. Загляните к нему.',
    objective: 'Зайдите к Фёдору на западном холме',
    rewardText: '$350',
  },
  {
    id: 'second_business',
    title: 'Вторая точка',
    description:
      'Постройте второй из двух новых бизнесов: пекарню после бара или бар после пекарни.',
    objective: 'Постройте второй новый бизнес',
    rewardText: '$1 500',
  },
  {
    id: 'tycoon',
    title: 'Хозяин долины',
    description: 'Достигните капитала $10 000 и закрепите успех.',
    objective: 'Достигните капитала $10 000',
    rewardText: '$2 500',
  },
];

export const QUEST_IDS = QUESTS.map((quest) => quest.id);

export const LEGACY_QUEST_STAGE_MAP: Record<number, number> = {
  0: 0,
  1: 1,
  2: 2,
  3: 3,
  4: 10,
  5: 11,
  6: 12,
};

export function activeQuest(stage: number): QuestDef | null {
  return QUESTS[stage] ?? null;
}

export function questTitle(stage: number): string {
  return activeQuest(stage)?.title ?? 'Все квесты выполнены';
}

export function questObjective(stage: number): string {
  return activeQuest(stage)?.objective ?? 'Стройте долину и зарабатывайте капитал';
}

export function questStageFromId(id: string | undefined): number | null {
  if (!id) return null;
  if (id === 'done') return QUESTS.length;
  const index = QUESTS.findIndex((quest) => quest.id === id);
  return index >= 0 ? index : null;
}

export function questIdForStage(stage: number): string {
  return QUESTS[stage]?.id ?? 'done';
}

export function resolveQuestStage(
  stageId: string | undefined,
  legacyStage: number | undefined,
): number {
  const byId = questStageFromId(stageId);
  if (byId !== null) return byId;
  const legacy =
    typeof legacyStage === 'number' && Number.isFinite(legacyStage)
      ? Math.trunc(legacyStage)
      : 0;
  if (legacy in LEGACY_QUEST_STAGE_MAP) return LEGACY_QUEST_STAGE_MAP[legacy];
  return Math.max(0, Math.min(QUESTS.length, legacy));
}

export const NIKITA_LINES = [
  'Здравствуй. Ты внук Михаила? Он оставил тебе мастерскую и это письмо.',
  'Деревня у нас тихая, но земля хорошая. Если возьмёшься за дело — здесь можно подняться.',
  'Начни с малого: купи участок да поставь кафе. Люди ходят голодные, а кормить их некому.',
];

export const WORKSHOP_LINES = [
  'Старая мастерская деда. Пахнет стружкой и пылью.',
  'Можно восстановить: $300, зато будет где спать и чинить вещи со скидкой.',
  'Или продать материалы: $800 сразу, но комнаты не будет.',
];

export const MARINA_LINES = [
  'Я Марина, помощница мэра. Слежу за лицензиями и участками.',
  'Купишь участок — получишь бесплатную лицензию на первый бизнес, заберёшь её у меня.',
  'Дальше лицензии дорожают: $150 × (бизнесов + лицензий в запасе + 1). Одна лицензия — один бизнес.',
  'Пекарня снабжает кофейни свежей выпечкой: их выручка растёт на 10%.',
  'Бар собирает вечерних гостей, а отели рядом получают +10% выручки.',
];
