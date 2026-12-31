import type { DialogueState } from './types';

export const CHIEF_PROMOTER_ID = 'promoter_chief';
export const CHIEF_PROMOTER_NAME = 'Гоша';

interface ChiefTopic {
  id: string;
  label: string;
  lines: string[];
}

const INTRO =
  'Здорово! Я Гоша, старший промоутер. Мои ребята обходят жителей и уговаривают их заглянуть в твоё заведение. Спрашивай, что интересно.';

const TOPICS: ChiefTopic[] = [
  {
    id: 'about',
    label: 'Кто такие промоутеры?',
    lines: [
      'Мои ребята ходят по деревне и агитируют жителей зайти в твоё заведение. Один промоутер — один бизнес.',
      'Найми его в панели бизнеса, раздел «Промоутер», — и он появится на улице. Обойдёт 6 жителей за месяц, каждый согласится с шансом 75%.',
    ],
  },
  {
    id: 'pay',
    label: 'Как нанять и сколько платить?',
    lines: [
      'В панели бизнеса, раздел «Промоутер». Фиксированная ЗП — $150 в месяц, платишь всегда, даже если гостей не было.',
      'Или 12% от выручки: при нуле гостей — ноль, зато при выручке больше ~$1250 зарплата выгоднее. Выбирай по деньгам.',
    ],
  },
  {
    id: 'invite',
    label: 'А сам я могу приглашать?',
    lines: [
      'Конечно! Подойди к любому жителю, нажми E и пригласи в свой бизнес: до пяти приглашений в месяц, шанс 45%.',
      'Житель сразу скажет, придёт или нет. Если согласится — придёт в этом месяце и принесёт доход.',
    ],
  },
  {
    id: 'ads',
    label: 'Что ещё помогает?',
    lines: [
      'Доски объявлений! Плакат на доске добавит процент к потоку гостей в следующем месяце: площадь — +35%, западная и речная улицы — по +20%.',
      'Купить плакат можно прямо у доски. Жители читают объявления и идут в отрекламированный бизнес.',
    ],
  },
];

export function chiefPromoterDialogue(topic?: string): DialogueState {
  if (!topic || !TOPICS.some((item) => item.id === topic)) {
    return {
      speaker: CHIEF_PROMOTER_NAME,
      lines: [INTRO],
      lineIndex: 0,
      choices: [
        ...TOPICS.map((item) => ({ id: `chief:${item.id}`, label: item.label })),
        { id: 'chief:bye', label: 'Спасибо' },
      ],
    };
  }
  const found = TOPICS.find((item) => item.id === topic)!;
  return {
    speaker: CHIEF_PROMOTER_NAME,
    lines: found.lines,
    lineIndex: 0,
    choices: [
      { id: 'chief:menu', label: 'Назад к вопросам' },
      { id: 'chief:bye', label: 'Спасибо' },
    ],
  };
}
