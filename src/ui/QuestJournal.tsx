import { QUESTS } from '../data/quests';
import { useGame } from '../store/gameStore';
import { Overlay } from './Overlay';

const QUEST_PLACES = [
  'Никита · площадь',
  'Мастерская деда · запад площади',
  'Любой свободный участок · карта',
  'Марина на площади → свой участок',
  'Мост через реку · восточная дорога',
  'Семён · причал у озера',
  'Тихон · загон на дальних лугах',
  'Ветряная мельница · западный холм',
  'Смотровая площадка · западный холм',
  'Фёдор · западный холм',
  'Свой участок · второй бизнес',
  'Долина · капитал $10 000',
];

export function QuestJournal() {
  const player = useGame((state) => state.player);
  const closeOverlay = useGame((state) => state.closeOverlay);
  const workshop = player.questFlags.workshop;

  return (
    <Overlay
      title="Журнал заданий"
      subtitle="Личная история в Тихом Ключе. Квесты выстроены линейно."
      wide
      footer={
        <div className="journal-footer">
          <span className="muted">
            Выполнено: {Math.min(player.questStage, QUESTS.length)} из {QUESTS.length}
          </span>
          <button type="button" className="button button--primary" onClick={closeOverlay}>
            Закрыть
          </button>
        </div>
      }
    >
      <div className="journal-list">
        {QUESTS.map((quest, index) => {
          const done = index < player.questStage;
          const active = index === player.questStage;
          return (
            <article
              className={`journal-quest ${done ? 'is-done' : ''} ${active ? 'is-active' : ''}`}
              key={quest.id}
            >
              <div className="journal-quest__marker">
                <span>{done ? '✓' : index + 1}</span>
                {index < QUESTS.length - 1 && <i />}
              </div>
              <div className="journal-quest__body">
                <div className="journal-quest__head">
                  <div>
                    <p className="eyebrow">
                      {done ? 'Выполнено' : active ? 'Текущее задание' : 'Закрыто до времени'}
                    </p>
                    <h3>{quest.title}</h3>
                  </div>
                  <span className={`quest-badge ${done ? 'quest-badge--done' : active ? 'quest-badge--active' : ''}`}>
                    {done ? 'готово' : active ? 'в работе' : 'позже'}
                  </span>
                </div>
                <p className="muted">{quest.description}</p>
                <div className="journal-quest__meta">
                  <div>
                    <span>Цель</span>
                    <strong>{quest.objective}</strong>
                  </div>
                  <div>
                    <span>Награда</span>
                    <strong>{quest.rewardText}</strong>
                  </div>
                  <div>
                    <span>Где</span>
                    <strong>{QUEST_PLACES[index]}</strong>
                  </div>
                </div>

                {quest.id === 'inheritance' && done && (
                  <div className={`journal-choice ${workshop === 'restore' ? 'is-restored' : 'is-sold'}`}>
                    {workshop === 'restore'
                      ? 'Мастерская восстановлена: бесплатный сон, перекус раз в месяц, скидка 10% на ремонт.'
                      : 'Материалы мастерской проданы. Комнаты для сна нет.'}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {player.questStage >= QUESTS.length && (
        <div className="journal-finale">
          <p className="eyebrow">Сюжет завершён</p>
          <h3>Долина теперь ваша</h3>
          <p className="muted">
            Личная история закончена, но экономика продолжается. Стройте новые
            бизнесы, повышайте уровень и попробуйте обогнать соседей-магнатов в
            рейтинге капитала.
          </p>
        </div>
      )}

      <div className="journal-tips">
        <span><b>E</b> — начать диалог</span>
        <span><b>Tab</b> — найти маркер на карте</span>
        <span><b>L</b> — посмотреть рейтинг</span>
      </div>
    </Overlay>
  );
}
