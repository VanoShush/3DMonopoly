export const QUEST_STAGE_TALK_NIKITA = 0;
export const QUEST_STAGE_WORKSHOP = 1;
export const QUEST_STAGE_BUY_PLOT = 2;
export const QUEST_STAGE_DONE = 3;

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
    rewardText: '$700 + бесплатная лицензия',
  },
];

export function activeQuest(stage: number): QuestDef | null {
  return QUESTS[stage] ?? null;
}

export function questTitle(stage: number): string {
  return activeQuest(stage)?.title ?? 'Все квесты выполнены';
}

export function questObjective(stage: number): string {
  return activeQuest(stage)?.objective ?? 'Стройте долину и зарабатывайте капитал';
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
  'Купишь участок — получишь лицензию на первый бизнес бесплатно. Дальше лицензии дорожают.',
  'Если построишь кофейню, люди потянутся. Ну а отель — это уже серьёзно.',
];
