export const TUTORIAL_START = 0;
export const TUTORIAL_COMPLETE = 7;
export const TUTORIAL_WALK_DISTANCE = 5;

export type TutorialStepId =
  | 'move'
  | 'talk_nikita'
  | 'workshop'
  | 'first_plot'
  | 'first_business'
  | 'second_business'
  | 'capital';

export interface TutorialStepDef {
  id: TutorialStepId;
  title: string;
  text: string;
}

export const TUTORIAL_STEPS: TutorialStepDef[] = [
  {
    id: 'move',
    title: 'Осмотритесь',
    text: 'WASD — движение, Shift — бег, Space — прыжок, мышь — камера. Пройдитесь по площади.',
  },
  {
    id: 'talk_nikita',
    title: 'Найдите Никиту',
    text: 'Никита ждёт на площади. Подойдите и нажмите E, чтобы поговорить.',
  },
  {
    id: 'workshop',
    title: 'Мастерская деда',
    text: 'Она у площади. Осмотрите её: восстановите или продайте материалы.',
  },
  {
    id: 'first_plot',
    title: 'Первый участок',
    text: 'Подойдите к свободному участку, нажмите E и купите его за 1 ОД. ОД (очки действия) дают 2 в месяц — на покупку, стройку, улучшение, ремонт и смену.',
  },
  {
    id: 'first_business',
    title: 'Постройте бизнес',
    text: 'Лицензию на первый бизнес бесплатно выдаёт Марина на площади. Получите её, затем на своём участке нажмите B и выберите бизнес. Кофейня — самый доступный старт.',
  },
  {
    id: 'second_business',
    title: 'Вторая точка и синергия',
    text: 'Постройте второй бизнес. Открытая пекарня даёт +10% выручке кофеен, бар — +10% отелям. Гостей приводят приглашения жителей, промоутер и плакаты на досках объявлений.',
  },
  {
    id: 'capital',
    title: 'Путь к $10 000',
    text: 'Наращивайте капитал и завершайте месяцы. Следите за голодом и энергией: сон и еда защищают доход.',
  },
];
